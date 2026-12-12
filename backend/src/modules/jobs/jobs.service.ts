import prisma from '../../config/database';
import * as redis from '../../services/redis.service';
import { AppError } from '../../middleware/error.middleware';
import { uploadFile, deleteFile, resolveFileUrl } from '../../services/storage.service';
import { detectFileSignature } from '../../services/private-storage.service';

const ALLOWED_JOB_FIELDS = [
  'company',
  'role',
  'jobUrl',
  'status',
  'appliedDate',
  'location',
  'salary',
  'notes',
  'description',
  'employmentType',
  'experienceMin',
  'experienceMax',
  'salaryMin',
  'salaryMax',
  'skills',
  'education',
  'source',
  'sourceUrl',
  'contactId',
  'resumeId',
  'extractionStatus',
] as const;

function sanitizeJobPayload(data: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {};
  for (const key of ALLOWED_JOB_FIELDS) {
    if (key in data && data[key] !== undefined) {
      sanitized[key] = data[key];
    }
  }
  return sanitized;
}

async function assertJobRelationsOwned(userId: string, payload: Record<string, any>) {
  if (payload.contactId) {
    const contact = await prisma.contact.findFirst({
      where: { id: String(payload.contactId), userId },
      select: { id: true },
    });
    if (!contact) throw new AppError('Referenced contact not found.', 404);
  }
  if (payload.resumeId) {
    const resume = await prisma.resume.findFirst({
      where: { id: String(payload.resumeId), userId },
      select: { id: true },
    });
    if (!resume) throw new AppError('Referenced resume not found.', 404);
  }
}

export const create = async (userId: string, data: any) => {
  const clean = sanitizeJobPayload(data || {});
  await assertJobRelationsOwned(userId, clean);
  if (clean.status === 'EXPIRED') {
    clean.expiredAt = new Date();
  }
  const created = await prisma.job.create({ data: { ...(clean as any), userId } });
  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});
  return created;
};

export const list = async (userId: string, q: any) => {
  const where: any = { userId };
  if (q.status) where.status = q.status;
  const [jobs, total] = await Promise.all([
    prisma.job.findMany({ 
      where, 
      orderBy: { appliedDate: 'desc' }, 
      skip: (Number(q.page || 1) - 1) * Number(q.limit || 100), 
      take: Number(q.limit || 100),
      include: {
        contact: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            company: true,
            relation: true,
          },
        },
        resume: true,
        sourceEnquiry: {
          select: {
            id: true,
            companyName: true,
            hrEmail: true,
            dateSent: true,
            status: true,
          },
        },
      },
    }),
    prisma.job.count({ where }),
  ]);

  // Resolve provider-tagged URLs before returning to client
  const resolvedJobs = jobs.map((job) => ({
    ...job,
    resumePath: job.resumePath ? resolveFileUrl(job.resumePath) : null,
    resume: job.resume
      ? { ...job.resume, fileUrl: resolveFileUrl(job.resume.fileUrl) }
      : null,
  }));

  return { jobs: resolvedJobs, total };
};


export const getOne = async (userId: string, id: string) => {
  const job = await prisma.job.findFirst({ 
    where: { id, userId },
    include: {
      contact: {
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          linkedinUrl: true,
          whatsappNumber: true,
          role: true,
          company: true,
          relation: true,
        },
      },
      resume: true,
      sourceEnquiry: {
        select: {
          id: true,
          companyName: true,
          hrEmail: true,
          dateSent: true,
          status: true,
        },
      },
    },
  });
  if (!job) throw new AppError('Job application not found.', 404);
  return {
    ...job,
    resumePath: job.resumePath ? resolveFileUrl(job.resumePath) : null,
    resume: job.resume
      ? { ...job.resume, fileUrl: resolveFileUrl(job.resume.fileUrl) }
      : null,
  };
};


export const update = async (userId: string, id: string, data: any) => {
  const job = await prisma.job.findFirst({ where: { id, userId } });
  if (!job) throw new AppError('Job not found.', 404);
  const clean = sanitizeJobPayload(data || {});
  await assertJobRelationsOwned(userId, clean);
  if (clean.status === 'EXPIRED' && job.status !== 'EXPIRED') {
    clean.expiredAt = new Date();
  } else if (clean.status && clean.status !== 'EXPIRED' && job.status === 'EXPIRED') {
    clean.expiredAt = null;
  }
  const updated = await prisma.job.update({ where: { id }, data: clean });
  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});
  return updated;
};

export const remove = async (userId: string, id: string) => {
  const job = await prisma.job.findFirst({ where: { id, userId } });
  if (!job) throw new AppError('Job not found.', 404);

  // Transactional storage cleanup: Delete associated resume & screenshot files if present
  if (job.resumePath) {
    try {
      await deleteFile(job.resumePath);
    } catch (err) {
      console.error('Failed to clean up resume file on job deletion:', err);
    }
  }
  if (job.screenshotUrl) {
    try {
      await deleteFile(job.screenshotUrl);
    } catch (err) {
      console.error('Failed to clean up screenshot file on job deletion:', err);
    }
  }

  await prisma.job.delete({ where: { id } });
  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});
};

export const uploadJobResume = async (userId: string, jobId: string, file: Express.Multer.File) => {
  const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
  if (!job) throw new AppError('Job application not found.', 404);

  // Validation: Only genuine PDF files allowed (MIME + extension + magic bytes)
  const detected = detectFileSignature(file.buffer);
  if (
    !detected ||
    detected.mimeType !== 'application/pdf' ||
    file.mimetype !== 'application/pdf' ||
    !file.originalname.toLowerCase().endsWith('.pdf')
  ) {
    throw new AppError('Only valid PDF files are allowed for resumes.', 400);
  }

  // Validation: Maximum size 5MB
  const maxSizeBytes = 5 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    throw new AppError('Resume file size cannot exceed 5MB.', 400);
  }

  // If previous resume exists, delete old resume file from storage
  if (job.resumePath) {
    try {
      await deleteFile(job.resumePath);
    } catch (err) {
      console.error('Failed to delete old resume file:', err);
    }
  }

  // Upload new resume file
  const resumePath = await uploadFile(file, 'job-resumes');

  // Update job record
  return prisma.job.update({
    where: { id: jobId },
    data: {
      resumeFileName: file.originalname,
      resumePath,          // raw tagged value stored in DB
      resumeSize: file.size,
      resumeUploadedAt: new Date(),
    },
  });
};


export const deleteJobResume = async (userId: string, jobId: string) => {
  const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
  if (!job) throw new AppError('Job application not found.', 404);

  if (job.resumePath) {
    await deleteFile(job.resumePath);
  }

  return prisma.job.update({
    where: { id: jobId },
    data: {
      resumeFileName: null,
      resumePath: null,
      resumeSize: null,
      resumeUploadedAt: null,
    },
  });
};

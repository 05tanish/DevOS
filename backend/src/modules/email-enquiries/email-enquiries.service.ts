import { EmailEnquiryStatus, Prisma } from '@prisma/client';
import prisma from '../../config/database';
import * as redis from '../../services/redis.service';
import { AppError } from '../../middleware/error.middleware';
import type {
  ConvertEnquiryInput,
  CreateEnquiryInput,
  ListEnquiriesQuery,
  UpdateEnquiryInput,
} from './email-enquiries.schema';

const CONVERTED_JOB_SELECT = {
  id: true,
  company: true,
  role: true,
  status: true,
  appliedDate: true,
} as const;

async function invalidateDashboardStatsCache(userId: string) {
  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});
}

function getStartOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export const create = async (userId: string, data: CreateEnquiryInput) => {
  const enquiry = await prisma.emailEnquiry.create({
    data: {
      userId,
      companyName: data.companyName,
      companyWebsite: data.companyWebsite ?? null,
      hrEmail: data.hrEmail,
      dateSent: data.dateSent ?? new Date(),
      resumeAttached: data.resumeAttached ?? false,
      resumeVersion: data.resumeVersion ?? null,
      status: data.status ?? 'SENT',
      followUpDate: data.followUpDate ?? null,
      notes: data.notes ?? null,
    },
    include: {
      convertedJob: { select: CONVERTED_JOB_SELECT },
    },
  });

  await invalidateDashboardStatsCache(userId);
  return enquiry;
};

export const list = async (userId: string, query: ListEnquiriesQuery) => {
  const where: Prisma.EmailEnquiryWhereInput = { userId };

  if (query.status) {
    where.status = query.status as EmailEnquiryStatus;
  }

  if (query.overdue === 'true') {
    where.followUpDate = { lt: getStartOfToday() };
    where.status = query.status
      ? (query.status as EmailEnquiryStatus)
      : { notIn: ['REJECTED', 'CONVERTED_TO_APPLICATION'] };
  }

  if (query.search) {
    where.OR = [
      { companyName: { contains: query.search, mode: 'insensitive' } },
      { hrEmail: { contains: query.search, mode: 'insensitive' } },
      { resumeVersion: { contains: query.search, mode: 'insensitive' } },
      { notes: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const orderByField = query.sortBy || 'dateSent';
  const orderDirection = query.sortOrder || 'desc';
  const orderBy: Prisma.EmailEnquiryOrderByWithRelationInput[] =
    orderByField === 'followUpDate'
      ? [{ followUpDate: { sort: orderDirection, nulls: 'last' } }, { dateSent: 'desc' }]
      : [{ [orderByField]: orderDirection }];

  const skip = (query.page - 1) * query.limit;

  const [enquiries, total, allStatuses] = await Promise.all([
    prisma.emailEnquiry.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        convertedJob: { select: CONVERTED_JOB_SELECT },
      },
    }),
    prisma.emailEnquiry.count({ where }),
    prisma.emailEnquiry.findMany({
      where: { userId },
      select: { status: true, followUpDate: true },
    }),
  ]);

  const startOfToday = getStartOfToday();
  let repliesReceived = 0;
  let followUpsRequired = 0;
  let overdueFollowUps = 0;

  for (const row of allStatuses) {
    if (row.status === 'REPLIED') repliesReceived += 1;
    if (row.status === 'FOLLOW_UP_REQUIRED') followUpsRequired += 1;
    if (
      row.followUpDate &&
      row.followUpDate < startOfToday &&
      row.status !== 'REJECTED' &&
      row.status !== 'CONVERTED_TO_APPLICATION'
    ) {
      overdueFollowUps += 1;
    }
  }

  return {
    enquiries,
    total,
    summary: {
      total: allStatuses.length,
      repliesReceived,
      followUpsRequired,
      overdueFollowUps,
    },
  };
};

export const getOne = async (userId: string, id: string) => {
  const enquiry = await prisma.emailEnquiry.findFirst({
    where: { id, userId },
    include: {
      convertedJob: { select: CONVERTED_JOB_SELECT },
    },
  });

  if (!enquiry) {
    throw new AppError('Email enquiry not found.', 404);
  }

  return enquiry;
};

export const update = async (userId: string, id: string, data: UpdateEnquiryInput) => {
  const existing = await prisma.emailEnquiry.findFirst({
    where: { id, userId },
  });

  if (!existing) {
    throw new AppError('Email enquiry not found.', 404);
  }

  if (existing.convertedJobId && data.status && data.status !== 'CONVERTED_TO_APPLICATION') {
    throw new AppError(
      'Cannot change status away from Converted to Application while linked to a job application.',
      400
    );
  }

  const updated = await prisma.emailEnquiry.update({
    where: { id },
    data: {
      ...(data.companyName !== undefined ? { companyName: data.companyName } : {}),
      ...(data.companyWebsite !== undefined ? { companyWebsite: data.companyWebsite } : {}),
      ...(data.hrEmail !== undefined ? { hrEmail: data.hrEmail } : {}),
      ...(data.dateSent !== undefined ? { dateSent: data.dateSent } : {}),
      ...(data.resumeAttached !== undefined ? { resumeAttached: data.resumeAttached } : {}),
      ...(data.resumeVersion !== undefined ? { resumeVersion: data.resumeVersion } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.followUpDate !== undefined ? { followUpDate: data.followUpDate } : {}),
      ...(data.notes !== undefined ? { notes: data.notes } : {}),
    },
    include: {
      convertedJob: { select: CONVERTED_JOB_SELECT },
    },
  });

  await invalidateDashboardStatsCache(userId);
  return updated;
};

export const remove = async (userId: string, id: string) => {
  const existing = await prisma.emailEnquiry.findFirst({
    where: { id, userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('Email enquiry not found.', 404);
  }

  await prisma.emailEnquiry.delete({ where: { id } });
  await invalidateDashboardStatsCache(userId);
};

export const convertToJob = async (userId: string, id: string, data: ConvertEnquiryInput) => {
  const result = await prisma.$transaction(async (tx) => {
    const enquiry = await tx.emailEnquiry.findFirst({
      where: { id, userId },
    });

    if (!enquiry) {
      throw new AppError('Email enquiry not found.', 404);
    }

    if (enquiry.convertedJobId || enquiry.status === 'CONVERTED_TO_APPLICATION') {
      throw new AppError('This email enquiry has already been converted to a job application.', 409);
    }

    if (data.contactId) {
      const contact = await tx.contact.findFirst({
        where: { id: data.contactId, userId },
        select: { id: true },
      });
      if (!contact) throw new AppError('Referenced contact not found.', 404);
    }

    if (data.resumeId) {
      const resume = await tx.resume.findFirst({
        where: { id: data.resumeId, userId },
        select: { id: true },
      });
      if (!resume) throw new AppError('Referenced resume not found.', 404);
    }

    const createdJob = await tx.job.create({
      data: {
        userId,
        company: data.company?.trim() || enquiry.companyName,
        role: data.role.trim(),
        jobUrl: data.jobUrl !== undefined ? data.jobUrl : enquiry.companyWebsite,
        status: data.status ?? 'APPLIED',
        appliedDate: data.appliedDate ?? new Date(),
        location: data.location ?? null,
        salary: data.salary ?? null,
        notes: data.notes ?? null,
        contactId: data.contactId ?? null,
        resumeId: data.resumeId ?? null,
        source: 'email_enquiry',
      },
      include: {
        resume: true,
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
      },
    });

    const updatedEnquiry = await tx.emailEnquiry.update({
      where: { id: enquiry.id },
      data: {
        status: 'CONVERTED_TO_APPLICATION',
        convertedJobId: createdJob.id,
      },
      include: {
        convertedJob: { select: CONVERTED_JOB_SELECT },
      },
    });

    return { enquiry: updatedEnquiry, job: createdJob };
  });

  await invalidateDashboardStatsCache(userId);
  return result;
};

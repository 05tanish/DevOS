import prisma from '../../config/database';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import {
  deletePrivateCaptureFile,
  readPrivateCaptureFile,
  storePrivateCaptureFile,
} from '../../services/private-storage.service';
import { recordAuditEvent } from '../../services/audit.service';
import { extractCaptureContent } from './capture.extractor.service';
import {
  CaptureCategoryInput,
  ConfirmCaptureSaveInput,
} from './capture.schema';
import * as jobsService from '../jobs/jobs.service';
import * as dsaService from '../dsa/dsa.service';
import * as notesService from '../notes/notes.service';
import * as plannerService from '../planner/planner.service';
import * as redis from '../../services/redis.service';
import { Prisma } from '@prisma/client';

const ALLOWED_CAPTURE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

export async function createCaptureAndExtract(params: {
  userId: string;
  file: Express.Multer.File;
  category: CaptureCategoryInput;
  aiConsentGranted: boolean;
  documentType?: 'RESUME' | 'CERTIFICATE' | 'REFERENCE' | 'STUDY_MATERIAL' | 'GENERAL';
  ip?: string;
  userAgent?: string;
}) {
  const { userId, file, category, aiConsentGranted, documentType, ip, userAgent } = params;

  const maxQuota = env.MAX_USER_CAPTURE_QUOTA_BYTES || 262144000;
  const stored = await storePrivateCaptureFile(userId, file, ALLOWED_CAPTURE_MIMES);

  let capture;
  try {
    capture = await prisma.$transaction(async (tx) => {
      // Serialize quota checks per user across all API replicas.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('devos.capture-quota'), hashtext(${userId}))`;
      const usage = await tx.captureAttachment.aggregate({
        where: { userId },
        _sum: { size: true },
      });
      const currentBytes = usage._sum.size ?? 0;
      if (currentBytes + stored.size > maxQuota) {
        throw new AppError('Capture storage quota exceeded. Delete old captures to free space.', 413);
      }

      return tx.capture.create({
        data: {
          userId,
          category,
          documentType: documentType ?? null,
          status: 'PROCESSING',
          aiConsentGranted,
          attachments: {
            create: {
              userId,
              storageProvider: stored.storageProvider,
              storageKey: stored.storageKey,
              originalName: stored.originalName,
              mimeType: stored.mimeType,
              size: stored.size,
              sha256: stored.sha256,
            },
          },
        },
        include: { attachments: true },
      });
    });
  } catch (error) {
    await deletePrivateCaptureFile(stored.storageProvider, stored.storageKey).catch(() => {
      console.error('Could not remove private capture after database write failure');
    });
    throw error;
  }

  try {
    // Privacy guard: NEVER send any user upload (DOCUMENT, AUTO, or explicit category)
    // to external AI providers unless explicit AI consent has been granted.
    if (!aiConsentGranted) {
      const safeFallbackCategory = category === 'AUTO' ? 'DOCUMENT' : category;
      const privatePayload: Record<string, unknown> = {
        detectedCategory: safeFallbackCategory,
        confidence: 1,
        title: stored.originalName,
        summary: 'Stored privately without external AI processing (consent not granted).',
      };

      if (safeFallbackCategory === 'DOCUMENT') {
        privatePayload.document = {
          title: stored.originalName,
          classification: documentType ?? 'GENERAL',
          summary: null,
          tags: [],
        };
      } else if (safeFallbackCategory === 'NOTE') {
        privatePayload.note = { title: stored.originalName, content: '', category: null, tags: [] };
      } else if (safeFallbackCategory === 'TASK') {
        privatePayload.task = { title: stored.originalName, description: null, dueDate: null, priority: 'MEDIUM', projectName: null };
      } else if (safeFallbackCategory === 'JOB') {
        privatePayload.job = { company: null, role: null, description: null, location: null, workMode: 'UNKNOWN', salary: null, skills: [], experienceRequirements: null, applicationUrl: null, deadline: null };
      } else if (safeFallbackCategory === 'DSA') {
        privatePayload.dsa = { problemTitle: stored.originalName, problemStatement: null, platform: null, topic: null, difficulty: null, sourceUrl: null, notes: null };
      }

      capture = await prisma.capture.update({
        where: { id: capture.id },
        data: {
          status: 'DRAFT',
          detectedCategory: safeFallbackCategory,
          title: stored.originalName,
          rawSummary: 'Stored privately without external AI processing (consent not granted).',
          provider: 'private_only',
          extractedData: privatePayload as Prisma.InputJsonValue,
        },
        include: { attachments: true },
      });

      await recordAuditEvent({
        userId,
        action: 'capture.created_private_only',
        resourceType: 'capture',
        resourceId: capture.id,
        metadata: { requestedCategory: category, aiConsentGranted: false },
        ip,
        userAgent,
      });

      return capture;
    }

    const extraction = await extractCaptureContent(file.buffer, stored.mimeType, category);

    if (extraction.success && extraction.envelope) {
      const envData = extraction.envelope;
      capture = await prisma.capture.update({
        where: { id: capture.id },
        data: {
          status: 'DRAFT',
          detectedCategory: envData.detectedCategory,
          title: envData.title || stored.originalName,
          rawSummary: envData.summary,
          provider: extraction.provider,
          extractedData: envData as unknown as Prisma.InputJsonValue,
        },
        include: { attachments: true },
      });
    } else {
      // Preserve uploaded capture as editable manual draft even if AI provider failed/unconfigured
      capture = await prisma.capture.update({
        where: { id: capture.id },
        data: {
          status: 'FAILED',
          detectedCategory: category === 'AUTO' ? 'NOTE' : category,
          title: stored.originalName,
          errorMessage: extraction.error || 'Extraction failed',
          provider: extraction.provider,
        },
        include: { attachments: true },
      });
    }

    await recordAuditEvent({
      userId,
      action: 'capture.extracted',
      resourceType: 'capture',
      resourceId: capture.id,
      status: extraction.success ? 'SUCCESS' : 'FAILED',
      metadata: {
        category,
        detectedCategory: capture.detectedCategory,
        provider: extraction.provider,
      },
      ip,
      userAgent,
    });

    return capture;
  } catch (err) {
    await prisma.capture.update({
      where: { id: capture.id },
      data: {
        status: 'FAILED',
        errorMessage: 'Capture processing failed. The file remains available for manual review.',
      },
    });
    throw err;
  }
}

export async function retryCaptureExtraction(userId: string, captureId: string, aiConsentGranted?: boolean) {
  const capture = await prisma.capture.findFirst({
    where: { id: captureId, userId },
    include: { attachments: true },
  });
  if (!capture) throw new AppError('Capture not found', 404);
  const attachment = capture.attachments[0];
  if (!attachment) throw new AppError('No attachment found for capture', 404);

  // Consent must be explicitly granted (never inferred from a prior false or missing consent flag)
  const consent = aiConsentGranted !== undefined ? aiConsentGranted === true : capture.aiConsentGranted === true;
  if (!consent) {
    await recordAuditEvent({
      userId,
      action: 'capture.retry_blocked_no_consent',
      resourceType: 'capture',
      resourceId: capture.id,
      status: 'DENIED',
      metadata: { category: capture.category },
    });
    throw new AppError('Explicit AI consent is required before sending captures to an external AI provider.', 400);
  }

  const buffer = await readPrivateCaptureFile(attachment.storageProvider, attachment.storageKey);
  const extraction = await extractCaptureContent(buffer, attachment.mimeType, capture.category);

  await recordAuditEvent({
    userId,
    action: 'capture.retried',
    resourceType: 'capture',
    resourceId: capture.id,
    status: extraction.success ? 'SUCCESS' : 'FAILED',
    metadata: { category: capture.category, provider: extraction.provider },
  });

  if (!extraction.success || !extraction.envelope) {
    const failed = await prisma.capture.update({
      where: { id: capture.id },
      data: {
        status: 'FAILED',
        aiConsentGranted: consent,
        errorMessage: extraction.error || 'Extraction retry failed',
        provider: extraction.provider,
      },
      include: { attachments: true },
    });
    return failed;
  }

  return prisma.capture.update({
    where: { id: capture.id },
    data: {
      status: 'DRAFT',
      aiConsentGranted: consent,
      detectedCategory: extraction.envelope.detectedCategory,
      title: extraction.envelope.title || capture.title,
      rawSummary: extraction.envelope.summary,
      provider: extraction.provider,
      errorMessage: null,
      extractedData: extraction.envelope as unknown as Prisma.InputJsonValue,
    },
    include: { attachments: true },
  });
}

export async function confirmAndSaveCapture(
  userId: string,
  captureId: string,
  payload: ConfirmCaptureSaveInput,
  ip?: string,
  userAgent?: string
) {
  const capture = await prisma.capture.findFirst({
    where: { id: captureId, userId },
    include: { attachments: true },
  });
  if (!capture) throw new AppError('Capture not found', 404);

  let targetModule = '';
  let targetRecordId = '';

  if (payload.targetType === 'JOB') {
    const createdJob = await jobsService.create(userId, {
      company: payload.company,
      role: payload.role,
      description: payload.description || undefined,
      location: payload.location || undefined,
      employmentType: payload.workMode || undefined,
      salary: payload.salary || undefined,
      skills: payload.skills,
      jobUrl: payload.applicationUrl || undefined,
      notes: [
        payload.experienceRequirements ? `Experience: ${payload.experienceRequirements}` : null,
        payload.deadline ? `Deadline: ${payload.deadline}` : null,
      ]
        .filter(Boolean)
        .join('\n') || undefined,
      status: 'WISHLIST',
      extractionStatus: 'AI_EXTRACTED',
      extractionMethod: 'camera_capture',
      capturedAt: capture.createdAt,
    });
    targetModule = 'jobs';
    targetRecordId = createdJob.id;
  } else if (payload.targetType === 'DSA') {
    const createdProblem = await dsaService.createProblem(userId, {
      name: payload.problemTitle,
      platform: payload.platform,
      difficulty: payload.difficulty,
      topics: [payload.topic],
      problemUrl: payload.sourceUrl || undefined,
      notes: [payload.problemStatement, payload.notes].filter(Boolean).join('\n\n') || undefined,
      tags: ['camera-capture'],
      videoLinks: [],
    });
    targetModule = 'dsa';
    targetRecordId = createdProblem!.id;
  } else if (payload.targetType === 'NOTE') {
    const createdNote = await notesService.create(userId, {
      title: payload.title,
      content: payload.content,
      category: payload.category || 'Captured',
      ...(payload.tags.length > 0
        ? { tags: { createMany: { data: payload.tags.map((tag) => ({ tag })) } } }
        : {}),
    });
    targetModule = 'notes';
    targetRecordId = createdNote.id;
  } else if (payload.targetType === 'TASK') {
    const parsedDueDate =
      payload.dueDate && !Number.isNaN(Date.parse(payload.dueDate))
        ? new Date(payload.dueDate)
        : undefined;
    const createdTask = await plannerService.createTask(userId, {
      title: payload.title,
      description: payload.description || undefined,
      priority: payload.priority,
      scope: 'DAILY',
      category: payload.category || 'Captured',
      ...(parsedDueDate ? { dueDate: parsedDueDate } : {}),
    });
    targetModule = 'planner';
    targetRecordId = createdTask.id;
  } else if (payload.targetType === 'DOCUMENT') {
    const createdResource = await prisma.resource.create({
      data: {
        userId,
        title: payload.title,
        type: 'PDF',
        description: payload.summary || `Private document (${payload.classification})`,
        tags: Array.from(new Set([payload.classification.toLowerCase(), ...payload.tags])),
        fileUrl: `/api/capture/${capture.id}/media`,
      },
    });
    targetModule = 'resources';
    targetRecordId = createdResource.id;
  }

  const updated = await prisma.capture.update({
    where: { id: capture.id },
    data: {
      status: 'SAVED',
      detectedCategory: payload.targetType,
      documentType: payload.targetType === 'DOCUMENT' ? payload.classification : capture.documentType,
      title:
        payload.targetType === 'JOB'
          ? `${payload.company} — ${payload.role}`
          : payload.targetType === 'DSA'
          ? payload.problemTitle
          : payload.title,
      targetModule,
      targetRecordId,
    },
    include: { attachments: true },
  });

  await recordAuditEvent({
    userId,
    action: 'capture.saved',
    resourceType: targetModule,
    resourceId: targetRecordId,
    metadata: { captureId: capture.id, targetType: payload.targetType },
    ip,
    userAgent,
  });

  await redis.del(`cache:dashboard:stats:${userId}`).catch(() => {});

  return updated;
}

export async function listCaptures(userId: string, page = 1, limit = 20, status?: string) {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const safePage = Math.max(page, 1);
  const where: Prisma.CaptureWhereInput = { userId };
  if (status && ['PROCESSING', 'DRAFT', 'SAVED', 'FAILED'].includes(status)) {
    where.status = status as any;
  }

  const [captures, total] = await Promise.all([
    prisma.capture.findMany({
      where,
      include: {
        attachments: {
          select: {
            id: true,
            originalName: true,
            mimeType: true,
            size: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    }),
    prisma.capture.count({ where }),
  ]);

  return { captures, total, page: safePage, limit: safeLimit };
}

export async function getCaptureById(userId: string, id: string) {
  const capture = await prisma.capture.findFirst({
    where: { id, userId },
    include: {
      attachments: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          size: true,
          createdAt: true,
        },
      },
    },
  });
  if (!capture) throw new AppError('Capture not found', 404);
  return capture;
}

export async function getCaptureMedia(userId: string, captureId: string) {
  const capture = await prisma.capture.findFirst({
    where: { id: captureId, userId },
    include: { attachments: true },
  });
  if (!capture) throw new AppError('Capture not found', 404);
  const attachment = capture.attachments[0];
  if (!attachment) throw new AppError('Media attachment not found', 404);

  const buffer = await readPrivateCaptureFile(attachment.storageProvider, attachment.storageKey);
  return {
    buffer,
    mimeType: attachment.mimeType,
    originalName: attachment.originalName,
  };
}

export async function deleteCapture(userId: string, captureId: string) {
  const capture = await prisma.capture.findFirst({
    where: { id: captureId, userId },
    include: { attachments: true },
  });
  if (!capture) throw new AppError('Capture not found', 404);

  for (const attachment of capture.attachments) {
    await deletePrivateCaptureFile(attachment.storageProvider, attachment.storageKey);
  }

  await prisma.capture.delete({ where: { id: capture.id } });
  await recordAuditEvent({
    userId,
    action: 'capture.deleted',
    resourceType: 'capture',
    resourceId: capture.id,
  });
}

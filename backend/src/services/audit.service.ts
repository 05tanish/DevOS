import prisma from '../config/database';
import { Prisma } from '@prisma/client';

export interface AuditInput {
  userId: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  status?: 'SUCCESS' | 'DENIED' | 'FAILED';
  metadata?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
}

export async function recordAuditEvent(input: AuditInput): Promise<void> {
  try {
    await prisma.auditEvent.create({
      data: {
        userId: input.userId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId ?? null,
        status: input.status ?? 'SUCCESS',
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: input.ip ?? null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 300) : null,
      },
    });
  } catch (err) {
    console.error('Failed to record AuditEvent:', err);
  }
}

export async function listAuditEvents(userId: string, limit = 50) {
  return prisma.auditEvent.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: Math.min(limit, 100),
  });
}

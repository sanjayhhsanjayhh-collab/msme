import { AuditStatus, Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma';

export interface AuditParams {
  userId?: string | null;
  businessId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  status?: AuditStatus;
  metadata?: Record<string, unknown>;
}

export async function logAudit(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        businessId: params.businessId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        status: params.status ?? AuditStatus.SUCCESS,
        metadataJson: params.metadata ? (params.metadata as Prisma.InputJsonValue) : undefined,
      },
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit event:', err);
  }
}


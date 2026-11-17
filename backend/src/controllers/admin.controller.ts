import { Request, Response } from 'express';
import { AuditStatus } from '@prisma/client';
import { logAudit } from '../services/audit.service';
import { AppError } from '../utils/errors';
import { paramStr } from '../utils/params';
import { prisma } from '../utils/prisma';
import {
  adminCategorySchema,
  adminComplianceRuleSchema,
  adminUserStatusSchema,
} from '../validators/schemas';

export async function adminListUsers(req: Request, res: Response): Promise<void> {
  const search = (req.query.search as string | undefined)?.trim();

  const users = await prisma.user.findMany({
    where: search
      ? {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : undefined,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      ownedBusinesses: {
        select: {
          id: true,
          name: true,
          businessType: true,
          categoryName: true,
          state: true,
          gstin: true,
          _count: {
            select: {
              invoices: true,
              expenses: true,
              complianceTasks: true,
              documents: true,
            },
          },
        },
      },
    },
  });

  res.json({ success: true, data: users });
}

export async function adminUpdateUserStatus(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const id = paramStr(req.params.id);
  const input = adminUserStatusSchema.parse(req.body);

  if (id === admin.userId) {
    throw new AppError(400, 'CANNOT_MODIFY_SELF', 'Administrators cannot suspend their own active account.');
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  const updated = await prisma.user.update({
    where: { id },
    data: { status: input.status },
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
      status: true,
    },
  });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_USER_STATUS_UPDATED',
    entityType: 'User',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: {
      newStatus: input.status,
      reason: input.reason || null,
    },
  });

  res.json({ success: true, data: updated });
}

export async function adminPlatformAnalytics(_req: Request, res: Response): Promise<void> {
  const [
    totalUsers,
    activeUsers,
    suspendedUsers,
    totalBusinesses,
    totalInvoices,
    totalExpenses,
    totalDocuments,
    totalComplianceTasks,
    totalAiMessages,
    recentErrors,
    recentAuditEvents,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { status: 'SUSPENDED' } }),
    prisma.business.count(),
    prisma.invoice.count(),
    prisma.expense.count(),
    prisma.document.count(),
    prisma.complianceTask.count(),
    prisma.aIConversationHistory.count({ where: { role: 'USER' } }),
    prisma.auditLog.findMany({
      where: { status: AuditStatus.FAILURE },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        action: true,
        entityType: true,
        status: true,
        metadataJson: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: {
        id: true,
        userId: true,
        businessId: true,
        action: true,
        entityType: true,
        entityId: true,
        status: true,
        metadataJson: true,
        createdAt: true,
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      stats: {
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalBusinesses,
        totalInvoices,
        totalExpenses,
        totalDocuments,
        totalComplianceTasks,
        totalAiQueries: totalAiMessages,
      },
      recentErrors,
      recentAuditEvents,
    },
  });
}

export async function adminListCategories(_req: Request, res: Response): Promise<void> {
  const categories = await prisma.businessCategory.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { businesses: true } } },
  });
  res.json({ success: true, data: categories });
}

export async function adminCreateCategory(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const input = adminCategorySchema.parse(req.body);

  const created = await prisma.businessCategory.create({
    data: {
      name: input.name,
      description: input.description || null,
      isActive: input.isActive ?? true,
    },
  });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_CATEGORY_CREATED',
    entityType: 'BusinessCategory',
    entityId: created.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.status(201).json({ success: true, data: created });
}

export async function adminUpdateCategory(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const id = paramStr(req.params.id);
  const input = adminCategorySchema.parse(req.body);

  const updated = await prisma.businessCategory.update({
    where: { id },
    data: {
      name: input.name,
      description: input.description || null,
      isActive: input.isActive ?? true,
    },
  });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_CATEGORY_UPDATED',
    entityType: 'BusinessCategory',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: updated });
}

export async function adminListComplianceRules(_req: Request, res: Response): Promise<void> {
  const rules = await prisma.complianceRule.findMany({
    orderBy: { createdAt: 'desc' },
  });
  res.json({ success: true, data: rules });
}

export async function adminCreateComplianceRule(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const input = adminComplianceRuleSchema.parse(req.body);

  const created = await prisma.complianceRule.create({
    data: {
      title: input.title,
      category: input.category,
      description: input.description,
      frequency: input.frequency,
      defaultDueDay: input.defaultDueDay ?? null,
      applicableTo: input.applicableTo,
      sourceName: input.sourceName,
      sourceUrl: input.sourceUrl || null,
      lastUpdatedDate: new Date(input.lastUpdatedDate),
      disclaimer: input.disclaimer,
      isActive: input.isActive ?? true,
    },
  });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_COMPLIANCE_RULE_CREATED',
    entityType: 'ComplianceRule',
    entityId: created.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.status(201).json({ success: true, data: created });
}

export async function adminUpdateComplianceRule(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const id = paramStr(req.params.id);
  const input = adminComplianceRuleSchema.parse(req.body);

  const updated = await prisma.complianceRule.update({
    where: { id },
    data: {
      title: input.title,
      category: input.category,
      description: input.description,
      frequency: input.frequency,
      defaultDueDay: input.defaultDueDay ?? null,
      applicableTo: input.applicableTo,
      sourceName: input.sourceName,
      sourceUrl: input.sourceUrl || null,
      lastUpdatedDate: new Date(input.lastUpdatedDate),
      disclaimer: input.disclaimer,
      isActive: input.isActive ?? true,
    },
  });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_COMPLIANCE_RULE_UPDATED',
    entityType: 'ComplianceRule',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: updated });
}

export async function adminDeleteComplianceRule(req: Request, res: Response): Promise<void> {
  const admin = req.auth!;
  const id = paramStr(req.params.id);

  await prisma.complianceRule.delete({ where: { id } });

  await logAudit({
    userId: admin.userId,
    action: 'ADMIN_COMPLIANCE_RULE_DELETED',
    entityType: 'ComplianceRule',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: { deleted: true, id } });
}

export async function adminListAuditLogs(req: Request, res: Response): Promise<void> {
  const status = req.query.status as string | undefined;
  const logs = await prisma.auditLog.findMany({
    where:
      status && Object.values(AuditStatus).includes(status as AuditStatus)
        ? { status: status as AuditStatus }
        : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      user: { select: { email: true, fullName: true, role: true } },
    },
  });
  res.json({ success: true, data: logs });
}

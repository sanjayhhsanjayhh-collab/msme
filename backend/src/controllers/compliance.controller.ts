import fs from 'fs';
import { Request, Response } from 'express';
import { DocumentCategory, OcrStatus, Prisma, SupplierMatchStatus, TaskStatus } from '@prisma/client';
import {
  safeDeleteFile,
  validateUploadedFileMagicBytes,
} from '../middleware/upload.middleware';
import { logAudit } from '../services/audit.service';
import {
  evaluateSupplierMatch,
  generateComplianceSummaryPdf,
  getComplianceChecklistAlerts,
} from '../services/compliance.service';
import { syncOverdueStatuses } from '../services/dashboard.service';
import { round2 } from '../services/invoice.service';
import { AppError } from '../utils/errors';
import { paramStr } from '../utils/params';
import { prisma } from '../utils/prisma';
import {
  complianceTaskPayloadSchema,
  documentCategorySchema,
  resolveSupplierRecordSchema,
  supplierRecordPayloadSchema,
} from '../validators/schemas';

export async function listComplianceTasks(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  await syncOverdueStatuses(businessId);

  const { status, category } = req.query as Record<string, string | undefined>;
  const where: Prisma.ComplianceTaskWhereInput = { businessId };

  if (status && Object.values(TaskStatus).includes(status as TaskStatus)) {
    where.status = status as TaskStatus;
  }
  if (category && category.trim()) {
    where.category = { contains: category.trim(), mode: 'insensitive' };
  }

  const tasks = await prisma.complianceTask.findMany({
    where,
    include: {
      rule: {
        select: { id: true, title: true, sourceName: true, lastUpdatedDate: true },
      },
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
  });

  res.json({ success: true, data: tasks });
}

export async function createComplianceTask(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const input = complianceTaskPayloadSchema.parse(req.body);

  const dueDate = new Date(input.dueDate);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const effectiveStatus =
    input.status !== TaskStatus.COMPLETED && dueDate < startOfToday
      ? TaskStatus.OVERDUE
      : input.status;

  const task = await prisma.complianceTask.create({
    data: {
      businessId,
      createdById: auth.userId,
      title: input.title,
      description: input.description || null,
      category: input.category,
      dueDate,
      priority: input.priority,
      status: effectiveStatus,
      notes: input.notes || null,
      ruleId: input.ruleId || null,
      completedAt: effectiveStatus === TaskStatus.COMPLETED ? new Date() : null,
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'COMPLIANCE_TASK_CREATED',
    entityType: 'ComplianceTask',
    entityId: task.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.status(201).json({ success: true, data: task });
}

export async function updateComplianceTask(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.complianceTask.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Compliance task not found.');
  }

  const input = complianceTaskPayloadSchema.parse(req.body);
  const dueDate = new Date(input.dueDate);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const effectiveStatus =
    input.status !== TaskStatus.COMPLETED && dueDate < startOfToday
      ? TaskStatus.OVERDUE
      : input.status;

  const updated = await prisma.complianceTask.update({
    where: { id },
    data: {
      title: input.title,
      description: input.description || null,
      category: input.category,
      dueDate,
      priority: input.priority,
      status: effectiveStatus,
      notes: input.notes || null,
      ruleId: input.ruleId === undefined ? existing.ruleId : input.ruleId,
      completedAt:
        effectiveStatus === TaskStatus.COMPLETED
          ? existing.completedAt || new Date()
          : null,
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'COMPLIANCE_TASK_UPDATED',
    entityType: 'ComplianceTask',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: updated });
}

export async function deleteComplianceTask(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.complianceTask.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Compliance task not found.');
  }

  await prisma.complianceTask.delete({ where: { id } });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'COMPLIANCE_TASK_DELETED',
    entityType: 'ComplianceTask',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: { deleted: true, id } });
}

export async function getComplianceCalendar(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  await syncOverdueStatuses(businessId);

  const now = new Date();
  const month = Number.parseInt((req.query.month as string) || String(now.getMonth() + 1), 10);
  const year = Number.parseInt((req.query.year as string) || String(now.getFullYear()), 10);

  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);

  const [tasks, rules] = await Promise.all([
    prisma.complianceTask.findMany({
      where: {
        businessId,
        dueDate: { gte: start, lte: end },
      },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.complianceRule.findMany({
      where: { isActive: true },
      orderBy: { defaultDueDay: 'asc' },
    }),
  ]);

  res.json({
    success: true,
    data: {
      month,
      year,
      tasks,
      referenceRules: rules,
      disclaimer:
        'MSME SMARTFIN AI is a compliance assistance tool. Reference dates do not constitute statutory tax advice or automated GST filing.',
    },
  });
}

export async function getComplianceRules(_req: Request, res: Response): Promise<void> {
  const rules = await prisma.complianceRule.findMany({
    where: { isActive: true },
    orderBy: [{ category: 'asc' }, { defaultDueDay: 'asc' }],
  });
  res.json({ success: true, data: rules });
}

export async function getComplianceAlerts(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const alerts = await getComplianceChecklistAlerts(businessId);
  res.json({ success: true, data: alerts });
}

export async function listSupplierMatches(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const status = req.query.status as string | undefined;

  const where: Prisma.SupplierRecordWhereInput = { businessId };
  if (status && Object.values(SupplierMatchStatus).includes(status as SupplierMatchStatus)) {
    where.matchStatus = status as SupplierMatchStatus;
  }

  const records = await prisma.supplierRecord.findMany({
    where,
    include: {
      document: { select: { id: true, originalName: true, mimeType: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    success: true,
    data: records.map((r) => ({
      ...r,
      taxableValue: Number(r.taxableValue),
      taxAmount: Number(r.taxAmount),
      totalAmount: Number(r.totalAmount),
      purchaseTaxableValue: r.purchaseTaxableValue !== null ? Number(r.purchaseTaxableValue) : null,
      purchaseTaxAmount: r.purchaseTaxAmount !== null ? Number(r.purchaseTaxAmount) : null,
    })),
  });
}

export async function createSupplierMatch(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const input = supplierRecordPayloadSchema.parse(req.body);

  if (input.documentId) {
    const doc = await prisma.document.findFirst({ where: { id: input.documentId, businessId } });
    if (!doc) {
      throw new AppError(400, 'INVALID_DOCUMENT', 'Referenced document does not belong to your business.');
    }
  }

  const invoiceDate = new Date(input.invoiceDate);
  const purchaseInvoiceDate = input.purchaseInvoiceDate
    ? new Date(input.purchaseInvoiceDate)
    : null;

  const evaluation = evaluateSupplierMatch({
    invoiceNumber: input.invoiceNumber,
    supplierGstin: input.supplierGstin,
    invoiceDate,
    taxableValue: input.taxableValue,
    taxAmount: input.taxAmount,
    purchaseInvoiceNumber: input.purchaseInvoiceNumber,
    purchaseSupplierGstin: input.purchaseSupplierGstin,
    purchaseInvoiceDate,
    purchaseTaxableValue: input.purchaseTaxableValue,
    purchaseTaxAmount: input.purchaseTaxAmount,
  });

  const record = await prisma.supplierRecord.create({
    data: {
      businessId,
      createdById: auth.userId,
      invoiceNumber: input.invoiceNumber,
      supplierName: input.supplierName,
      supplierGstin: input.supplierGstin || null,
      invoiceDate,
      taxableValue: round2(input.taxableValue),
      taxAmount: round2(input.taxAmount),
      totalAmount: round2(input.taxableValue + input.taxAmount),
      purchaseInvoiceNumber: input.purchaseInvoiceNumber || null,
      purchaseSupplierGstin: input.purchaseSupplierGstin || null,
      purchaseInvoiceDate,
      purchaseTaxableValue:
        input.purchaseTaxableValue !== undefined && input.purchaseTaxableValue !== null
          ? round2(input.purchaseTaxableValue)
          : null,
      purchaseTaxAmount:
        input.purchaseTaxAmount !== undefined && input.purchaseTaxAmount !== null
          ? round2(input.purchaseTaxAmount)
          : null,
      matchStatus: evaluation.matchStatus,
      discrepanciesJson: evaluation.discrepancies as unknown as Prisma.InputJsonValue,
      documentId: input.documentId || null,
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'SUPPLIER_MATCH_CREATED',
    entityType: 'SupplierRecord',
    entityId: record.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: { matchStatus: record.matchStatus },
  });

  res.status(201).json({
    success: true,
    data: {
      ...record,
      taxableValue: Number(record.taxableValue),
      taxAmount: Number(record.taxAmount),
      totalAmount: Number(record.totalAmount),
      purchaseTaxableValue:
        record.purchaseTaxableValue !== null ? Number(record.purchaseTaxableValue) : null,
      purchaseTaxAmount:
        record.purchaseTaxAmount !== null ? Number(record.purchaseTaxAmount) : null,
    },
  });
}

export async function resolveSupplierMatch(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.supplierRecord.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'RECORD_NOT_FOUND', 'Supplier reconciliation record not found.');
  }

  const input = resolveSupplierRecordSchema.parse(req.body);

  const updated = await prisma.supplierRecord.update({
    where: { id },
    data: {
      matchStatus: input.matchStatus,
      resolutionNotes: input.resolutionNotes,
      resolvedAt: new Date(),
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'SUPPLIER_MATCH_RESOLVED',
    entityType: 'SupplierRecord',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    data: {
      ...updated,
      taxableValue: Number(updated.taxableValue),
      taxAmount: Number(updated.taxAmount),
      totalAmount: Number(updated.totalAmount),
      purchaseTaxableValue:
        updated.purchaseTaxableValue !== null ? Number(updated.purchaseTaxableValue) : null,
      purchaseTaxAmount:
        updated.purchaseTaxAmount !== null ? Number(updated.purchaseTaxAmount) : null,
    },
  });
}

export async function deleteSupplierMatch(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.supplierRecord.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'RECORD_NOT_FOUND', 'Supplier record not found.');
  }

  await prisma.supplierRecord.delete({ where: { id } });
  res.json({ success: true, data: { deleted: true, id } });
}

export async function listComplianceDocuments(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const category = req.query.category as string | undefined;

  const where: Prisma.DocumentWhereInput = { businessId };
  if (category && Object.values(DocumentCategory).includes(category as DocumentCategory)) {
    where.category = category as DocumentCategory;
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      category: true,
      ocrStatus: true,
      createdAt: true,
    },
  });

  res.json({ success: true, data: docs });
}

export async function uploadComplianceDocument(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const file = req.file;
  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please choose a file to upload.');
  }

  const valid = await validateUploadedFileMagicBytes(file.path, file.mimetype);
  if (!valid) {
    safeDeleteFile(file.path);
    throw new AppError(400, 'INVALID_FILE_SIGNATURE', 'Invalid file signature.');
  }

  const category = documentCategorySchema.parse(req.body?.category || DocumentCategory.GST_RECORD);

  const doc = await prisma.document.create({
    data: {
      businessId,
      uploadedById: auth.userId,
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storagePath: file.path,
      category,
      ocrStatus: OcrStatus.NOT_RUN,
    },
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      category: true,
      ocrStatus: true,
      createdAt: true,
    },
  });

  res.status(201).json({ success: true, data: doc });
}

export async function downloadPrivateDocument(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const id = paramStr(req.params.id);

  const doc = await prisma.document.findFirst({
    where: { id, businessId },
  });
  if (!doc) {
    throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
  }
  if (!fs.existsSync(doc.storagePath)) {
    throw new AppError(404, 'FILE_MISSING', 'Stored document file is unavailable.');
  }

  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(doc.originalName)}"`
  );
  fs.createReadStream(doc.storagePath).pipe(res);
}

export async function exportComplianceSummary(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const pdf = await generateComplianceSummaryPdf(businessId);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="Compliance-Summary.pdf"');
  res.send(pdf);
}

import fs from 'fs';
import { Request, Response } from 'express';
import { DocumentCategory, ExpenseCategory, OcrStatus, Prisma } from '@prisma/client';
import {
  safeDeleteFile,
  validateUploadedFileMagicBytes,
} from '../middleware/upload.middleware';
import { logAudit } from '../services/audit.service';
import { round2 } from '../services/invoice.service';
import { AppError } from '../utils/errors';
import { paramStr } from '../utils/params';
import { prisma } from '../utils/prisma';
import { expensePayloadSchema } from '../validators/schemas';

export async function listExpenses(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const {
    search,
    category,
    startDate,
    endDate,
    page = '1',
    limit = '25',
  } = req.query as Record<string, string | undefined>;

  const pageNum = Math.max(1, Number.parseInt(page || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(limit || '25', 10) || 25));

  const where: Prisma.ExpenseWhereInput = { businessId };

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { vendorName: { contains: q, mode: 'insensitive' } },
      { notes: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (category && Object.values(ExpenseCategory).includes(category as ExpenseCategory)) {
    where.category = category as ExpenseCategory;
  }

  if (startDate || endDate) {
    where.expenseDate = {};
    if (startDate) where.expenseDate.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.expenseDate.lte = end;
    }
  }

  const [total, expenses, allMatchingForTotals] = await Promise.all([
    prisma.expense.count({ where }),
    prisma.expense.findMany({
      where,
      include: {
        document: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      },
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      skip: (pageNum - 1) * pageSize,
      take: pageSize,
    }),
    prisma.expense.findMany({
      where,
      select: { amount: true, taxAmount: true, category: true },
    }),
  ]);

  let filteredTotal = 0;
  let filteredTaxTotal = 0;
  const byCategory: Record<string, number> = {};

  for (const row of allMatchingForTotals) {
    const amt = Number(row.amount);
    const tax = Number(row.taxAmount);
    filteredTotal = round2(filteredTotal + amt);
    filteredTaxTotal = round2(filteredTaxTotal + tax);
    byCategory[row.category] = round2((byCategory[row.category] || 0) + amt);
  }

  res.json({
    success: true,
    data: {
      expenses: expenses.map((e) => ({
        ...e,
        amount: Number(e.amount),
        taxAmount: Number(e.taxAmount),
      })),
      summary: {
        filteredTotal,
        filteredTaxTotal,
        count: total,
        byCategory,
      },
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    },
  });
}

export async function createExpense(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const input = expensePayloadSchema.parse(req.body);

  if (input.documentId) {
    const doc = await prisma.document.findFirst({ where: { id: input.documentId, businessId } });
    if (!doc) {
      throw new AppError(400, 'INVALID_DOCUMENT', 'Receipt document does not belong to your business.');
    }
  }

  const created = await prisma.expense.create({
    data: {
      businessId,
      createdById: auth.userId,
      title: input.title,
      vendorName: input.vendorName || null,
      expenseDate: new Date(input.expenseDate),
      category: input.category,
      amount: round2(input.amount),
      taxAmount: round2(input.taxAmount ?? 0),
      notes: input.notes || null,
      documentId: input.documentId || null,
    },
    include: {
      document: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'EXPENSE_CREATED',
    entityType: 'Expense',
    entityId: created.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: { category: created.category, amount: Number(created.amount) },
  });

  res.status(201).json({
    success: true,
    data: {
      ...created,
      amount: Number(created.amount),
      taxAmount: Number(created.taxAmount),
    },
  });
}

export async function updateExpense(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.expense.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'EXPENSE_NOT_FOUND', 'Expense record not found.');
  }

  const input = expensePayloadSchema.parse(req.body);
  if (input.documentId) {
    const doc = await prisma.document.findFirst({ where: { id: input.documentId, businessId } });
    if (!doc) {
      throw new AppError(400, 'INVALID_DOCUMENT', 'Receipt document does not belong to your business.');
    }
  }

  const updated = await prisma.expense.update({
    where: { id },
    data: {
      title: input.title,
      vendorName: input.vendorName || null,
      expenseDate: new Date(input.expenseDate),
      category: input.category,
      amount: round2(input.amount),
      taxAmount: round2(input.taxAmount ?? 0),
      notes: input.notes || null,
      documentId: input.documentId === undefined ? existing.documentId : input.documentId,
    },
    include: {
      document: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'EXPENSE_UPDATED',
    entityType: 'Expense',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    data: {
      ...updated,
      amount: Number(updated.amount),
      taxAmount: Number(updated.taxAmount),
    },
  });
}

export async function deleteExpense(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.expense.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'EXPENSE_NOT_FOUND', 'Expense record not found.');
  }

  await prisma.expense.delete({ where: { id } });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'EXPENSE_DELETED',
    entityType: 'Expense',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: { deleted: true, id } });
}

export async function uploadExpenseReceipt(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const file = req.file;

  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please choose a PDF or image receipt file.');
  }

  const valid = await validateUploadedFileMagicBytes(file.path, file.mimetype);
  if (!valid) {
    safeDeleteFile(file.path);
    throw new AppError(400, 'INVALID_FILE_SIGNATURE', 'Invalid receipt file content.');
  }

  const document = await prisma.document.create({
    data: {
      businessId,
      uploadedById: auth.userId,
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storagePath: file.path,
      category: DocumentCategory.EXPENSE_RECEIPT,
      ocrStatus: OcrStatus.NOT_RUN,
    },
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      category: true,
      createdAt: true,
    },
  });

  res.status(201).json({ success: true, data: document });
}

export async function downloadExpenseReceipt(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const id = paramStr(req.params.id);

  const expense = await prisma.expense.findFirst({
    where: { id, businessId },
    include: { document: true },
  });

  if (!expense || !expense.document) {
    throw new AppError(404, 'RECEIPT_NOT_FOUND', 'Receipt not found for this expense.');
  }

  if (!fs.existsSync(expense.document.storagePath)) {
    throw new AppError(404, 'FILE_MISSING', 'Stored receipt file is unavailable.');
  }

  res.setHeader('Content-Type', expense.document.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(expense.document.originalName)}"`
  );
  fs.createReadStream(expense.document.storagePath).pipe(res);
}

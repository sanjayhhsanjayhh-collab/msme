import fs from 'fs';
import { Request, Response } from 'express';
import { DocumentCategory, InvoiceSourceType, InvoiceStatus, Prisma } from '@prisma/client';
import {
  safeDeleteFile,
  validateUploadedFileMagicBytes,
} from '../middleware/upload.middleware';
import { logAudit } from '../services/audit.service';
import { syncOverdueStatuses } from '../services/dashboard.service';
import {
  computeInvoiceTotals,
  generateInvoicePdfBuffer,
  normalizePaymentState,
} from '../services/invoice.service';
import { extractStructuredInvoice, runOcrOnDocument } from '../services/ocr.service';
import { AppError } from '../utils/errors';
import { paramStr } from '../utils/params';
import { prisma } from '../utils/prisma';
import { invoicePayloadSchema } from '../validators/schemas';

function serializeInvoice(inv: {
  subtotal: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  items?: Array<{
    quantity: Prisma.Decimal;
    unitPrice: Prisma.Decimal;
    taxableValue: Prisma.Decimal;
    taxRate: Prisma.Decimal;
    taxAmount: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}) {
  return {
    ...inv,
    subtotal: Number(inv.subtotal),
    taxAmount: Number(inv.taxAmount),
    totalAmount: Number(inv.totalAmount),
    paidAmount: Number(inv.paidAmount),
    items: inv.items?.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      taxableValue: Number(item.taxableValue),
      taxRate: Number(item.taxRate),
      taxAmount: Number(item.taxAmount),
      lineTotal: Number(item.lineTotal),
    })),
  };
}

export async function listInvoices(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  await syncOverdueStatuses(businessId);

  const {
    search,
    status,
    startDate,
    endDate,
    page = '1',
    limit = '20',
  } = req.query as Record<string, string | undefined>;

  const pageNum = Math.max(1, Number.parseInt(page || '1', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(limit || '20', 10) || 20));

  const where: Prisma.InvoiceWhereInput = { businessId };

  if (search && search.trim()) {
    const q = search.trim();
    where.OR = [
      { invoiceNumber: { contains: q, mode: 'insensitive' } },
      { customerName: { contains: q, mode: 'insensitive' } },
      { customerGstin: { contains: q, mode: 'insensitive' } },
    ];
  }

  if (status && Object.values(InvoiceStatus).includes(status as InvoiceStatus)) {
    where.paymentStatus = status as InvoiceStatus;
  }

  if (startDate || endDate) {
    where.invoiceDate = {};
    if (startDate) where.invoiceDate.gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.invoiceDate.lte = end;
    }
  }

  const [total, items] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      include: {
        items: true,
        document: {
          select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
        },
      },
      orderBy: [{ invoiceDate: 'desc' }, { createdAt: 'desc' }],
      skip: (pageNum - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  res.json({
    success: true,
    data: {
      invoices: items.map((i) => serializeInvoice(i)),
      pagination: {
        page: pageNum,
        limit: pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    },
  });
}

export async function getInvoiceById(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const id = paramStr(req.params.id);

  const invoice = await prisma.invoice.findFirst({
    where: { id, businessId },
    include: {
      items: true,
      document: {
        select: { id: true, originalName: true, mimeType: true, sizeBytes: true, ocrStatus: true },
      },
    },
  });

  if (!invoice) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
  }

  res.json({ success: true, data: serializeInvoice(invoice) });
}

export async function createInvoice(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const input = invoicePayloadSchema.parse(req.body);

  if (input.documentId) {
    const doc = await prisma.document.findFirst({
      where: { id: input.documentId, businessId },
    });
    if (!doc) {
      throw new AppError(400, 'INVALID_DOCUMENT', 'Referenced document does not belong to your business.');
    }
  }

  const invoiceDate = new Date(input.invoiceDate);
  const dueDate = new Date(input.dueDate);
  const totals = computeInvoiceTotals(input.items);
  const paymentState = normalizePaymentState({
    requestedStatus: input.paymentStatus,
    paidAmountInput: input.paidAmount,
    totalAmount: totals.totalAmount,
    dueDate,
  });

  const created = await prisma.invoice.create({
    data: {
      businessId,
      createdById: auth.userId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate,
      dueDate,
      customerName: input.customerName,
      customerGstin: input.customerGstin || null,
      customerAddress: input.customerAddress,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      paidAmount: paymentState.paidAmount,
      paymentStatus: paymentState.paymentStatus,
      notes: input.notes || null,
      sourceType: input.sourceType || InvoiceSourceType.MANUAL,
      documentId: input.documentId || null,
      items: {
        create: totals.lines.map((line) => ({
          description: line.description,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          taxableValue: line.taxableValue,
          taxRate: line.taxRate,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
        })),
      },
    },
    include: { items: true, document: true },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'INVOICE_CREATED',
    entityType: 'Invoice',
    entityId: created.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: {
      invoiceNumber: created.invoiceNumber,
      totalAmount: Number(created.totalAmount),
      sourceType: created.sourceType,
    },
  });

  res.status(201).json({ success: true, data: serializeInvoice(created) });
}

export async function updateInvoice(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.invoice.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
  }

  const input = invoicePayloadSchema.parse(req.body);

  if (input.documentId) {
    const doc = await prisma.document.findFirst({
      where: { id: input.documentId, businessId },
    });
    if (!doc) {
      throw new AppError(400, 'INVALID_DOCUMENT', 'Referenced document does not belong to your business.');
    }
  }

  const invoiceDate = new Date(input.invoiceDate);
  const dueDate = new Date(input.dueDate);
  const totals = computeInvoiceTotals(input.items);
  const paymentState = normalizePaymentState({
    requestedStatus: input.paymentStatus,
    paidAmountInput: input.paidAmount,
    totalAmount: totals.totalAmount,
    dueDate,
  });

  const updated = await prisma.$transaction(async (tx) => {
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
    return tx.invoice.update({
      where: { id },
      data: {
        invoiceNumber: input.invoiceNumber,
        invoiceDate,
        dueDate,
        customerName: input.customerName,
        customerGstin: input.customerGstin || null,
        customerAddress: input.customerAddress,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        paidAmount: paymentState.paidAmount,
        paymentStatus: paymentState.paymentStatus,
        notes: input.notes || null,
        documentId: input.documentId === undefined ? existing.documentId : input.documentId,
        items: {
          create: totals.lines.map((line) => ({
            description: line.description,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            taxableValue: line.taxableValue,
            taxRate: line.taxRate,
            taxAmount: line.taxAmount,
            lineTotal: line.lineTotal,
          })),
        },
      },
      include: { items: true, document: true },
    });
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'INVOICE_UPDATED',
    entityType: 'Invoice',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: { invoiceNumber: updated.invoiceNumber, paymentStatus: updated.paymentStatus },
  });

  res.json({ success: true, data: serializeInvoice(updated) });
}

export async function deleteInvoice(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);

  const existing = await prisma.invoice.findFirst({ where: { id, businessId } });
  if (!existing) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
  }

  await prisma.invoice.delete({ where: { id } });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'INVOICE_DELETED',
    entityType: 'Invoice',
    entityId: id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: { invoiceNumber: existing.invoiceNumber },
  });

  res.json({ success: true, data: { deleted: true, id } });
}

export async function uploadInvoiceDocument(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const file = req.file;

  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please upload a PDF or image invoice file.');
  }

  const validSignature = await validateUploadedFileMagicBytes(file.path, file.mimetype);
  if (!validSignature) {
    safeDeleteFile(file.path);
    throw new AppError(
      400,
      'INVALID_FILE_SIGNATURE',
      'Uploaded file contents do not match an allowed PDF or image format.'
    );
  }

  const docCategoryParam = req.body?.category;
  const category =
    docCategoryParam &&
    Object.values(DocumentCategory).includes(docCategoryParam as DocumentCategory)
      ? (docCategoryParam as DocumentCategory)
      : DocumentCategory.SALES_INVOICE;

  const ocrResult = await runOcrOnDocument(file.path, file.mimetype);
  const extractedDraft = await extractStructuredInvoice(
    ocrResult.rawText,
    ocrResult.ocrMessage
  );

  const document = await prisma.document.create({
    data: {
      businessId,
      uploadedById: auth.userId,
      originalName: file.originalname,
      storedName: file.filename,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      storagePath: file.path,
      category,
      ocrStatus: ocrResult.ocrStatus,
      extractedText: ocrResult.rawText || null,
      extractedJson: extractedDraft as unknown as Prisma.InputJsonValue,
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'INVOICE_DOCUMENT_UPLOADED',
    entityType: 'Document',
    entityId: document.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: {
      originalName: document.originalName,
      ocrStatus: document.ocrStatus,
      extractionMode: extractedDraft.extractionMode,
    },
  });

  res.status(201).json({
    success: true,
    data: {
      document: {
        id: document.id,
        originalName: document.originalName,
        mimeType: document.mimeType,
        sizeBytes: document.sizeBytes,
        ocrStatus: document.ocrStatus,
        ocrEngine: ocrResult.ocrEngine,
        ocrMessage: ocrResult.ocrMessage,
      },
      extractedDraft,
    },
  });
}

export async function downloadInvoice(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const id = paramStr(req.params.id);
  const source = req.query.source as string | undefined;

  const invoice = await prisma.invoice.findFirst({
    where: { id, businessId },
    include: { items: true, business: true, document: true },
  });

  if (!invoice) {
    throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found.');
  }

  if (source === 'original' && invoice.document) {
    if (!fs.existsSync(invoice.document.storagePath)) {
      throw new AppError(404, 'FILE_MISSING', 'Stored document file could not be found.');
    }
    res.setHeader('Content-Type', invoice.document.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(invoice.document.originalName)}"`
    );
    fs.createReadStream(invoice.document.storagePath).pipe(res);
    return;
  }

  const pdfBuffer = await generateInvoicePdfBuffer(invoice, invoice.business);
  const safeInvNo = invoice.invoiceNumber.replace(/[^A-Za-z0-9\-_]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Invoice-${safeInvNo}.pdf"`);
  res.send(pdfBuffer);
}

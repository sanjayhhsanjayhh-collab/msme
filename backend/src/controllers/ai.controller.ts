import { Request, Response } from 'express';
import { DocumentCategory, Prisma } from '@prisma/client';
import {
  safeDeleteFile,
  validateUploadedFileMagicBytes,
} from '../middleware/upload.middleware';
import { handleAiAssistantQuery } from '../services/aiAssistant.service';
import { logAudit } from '../services/audit.service';
import { extractStructuredInvoice, runOcrOnDocument } from '../services/ocr.service';
import { AppError } from '../utils/errors';
import { prisma } from '../utils/prisma';
import { aiAssistantQuerySchema } from '../validators/schemas';

export async function aiInvoiceExtract(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;

  // Option 1: Multipart file upload directly to /api/ai/invoice-extract
  if (req.file) {
    const file = req.file;
    const valid = await validateUploadedFileMagicBytes(file.path, file.mimetype);
    if (!valid) {
      safeDeleteFile(file.path);
      throw new AppError(400, 'INVALID_FILE_SIGNATURE', 'Invalid file signature.');
    }

    const ocrResult = await runOcrOnDocument(file.path, file.mimetype);
    const extractedDraft = await extractStructuredInvoice(ocrResult.rawText, ocrResult.ocrMessage);

    const document = await prisma.document.create({
      data: {
        businessId,
        uploadedById: auth.userId,
        originalName: file.originalname,
        storedName: file.filename,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storagePath: file.path,
        category: DocumentCategory.SALES_INVOICE,
        ocrStatus: ocrResult.ocrStatus,
        extractedText: ocrResult.rawText || null,
        extractedJson: extractedDraft as unknown as Prisma.InputJsonValue,
      },
    });

    res.json({
      success: true,
      data: {
        documentId: document.id,
        originalName: document.originalName,
        ocrStatus: document.ocrStatus,
        ocrEngine: ocrResult.ocrEngine,
        ocrMessage: ocrResult.ocrMessage,
        extractedDraft,
      },
    });
    return;
  }

  // Option 2: Re-extract from an existing business-owned documentId or rawText
  const { documentId, rawText } = req.body as { documentId?: string; rawText?: string };

  if (documentId) {
    const doc = await prisma.document.findFirst({ where: { id: documentId, businessId } });
    if (!doc) {
      throw new AppError(404, 'DOCUMENT_NOT_FOUND', 'Document not found.');
    }
    let text = doc.extractedText || '';
    let ocrMessage = 'Re-used stored OCR text.';
    let ocrStatus = doc.ocrStatus;

    if (!text) {
      const ocrResult = await runOcrOnDocument(doc.storagePath, doc.mimeType);
      text = ocrResult.rawText;
      ocrMessage = ocrResult.ocrMessage;
      ocrStatus = ocrResult.ocrStatus;
    }

    const extractedDraft = await extractStructuredInvoice(text, ocrMessage);
    await prisma.document.update({
      where: { id: doc.id },
      data: {
        ocrStatus,
        extractedText: text || null,
        extractedJson: extractedDraft as unknown as Prisma.InputJsonValue,
      },
    });

    res.json({
      success: true,
      data: {
        documentId: doc.id,
        originalName: doc.originalName,
        ocrStatus,
        ocrMessage,
        extractedDraft,
      },
    });
    return;
  }

  if (typeof rawText === 'string' && rawText.trim().length > 0) {
    const extractedDraft = await extractStructuredInvoice(
      rawText.trim(),
      'Extracted from submitted invoice text.'
    );
    res.json({
      success: true,
      data: { extractedDraft },
    });
    return;
  }

  throw new AppError(
    400,
    'EXTRACTION_INPUT_REQUIRED',
    'Upload a file or provide documentId/rawText to extract invoice fields.'
  );
}

export async function aiAssistantChat(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const input = aiAssistantQuerySchema.parse(req.body);

  const response = await handleAiAssistantQuery({
    userId: auth.userId,
    businessId,
    message: input.message,
    sessionId: input.sessionId,
    preset: input.preset,
    startDate: input.startDate,
    endDate: input.endDate,
  });

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'AI_ASSISTANT_QUERY',
    entityType: 'AIConversationHistory',
    entityId: response.messageId,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: {
      providerUsed: response.providerUsed,
      isFallback: response.isFallback,
      dataPeriod: response.dataPeriod,
    },
  });

  res.json({ success: true, data: response });
}

export async function getAiHistory(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const sessionId = (req.query.sessionId as string) || 'default';

  const history = await prisma.aIConversationHistory.findMany({
    where: {
      userId: auth.userId,
      businessId,
      sessionId,
    },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });

  res.json({ success: true, data: history });
}

export async function clearAiHistory(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const sessionId = (req.query.sessionId as string) || 'default';

  await prisma.aIConversationHistory.deleteMany({
    where: {
      userId: auth.userId,
      businessId,
      sessionId,
    },
  });

  res.json({ success: true, data: { cleared: true } });
}


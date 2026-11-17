import fs from 'fs';
import { OcrStatus } from '@prisma/client';
import { PDFParse } from 'pdf-parse';
import { createWorker } from 'tesseract.js';
import { env, isAiConfigured } from '../config/env';

export interface OcrExtractionResult {
  rawText: string;
  ocrEngine: string;
  ocrStatus: OcrStatus;
  ocrMessage: string;
}

export interface ExtractedLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
}

export interface StructuredInvoiceDraft {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  supplierName: string | null;
  supplierGstin: string | null;
  customerName: string | null;
  customerGstin: string | null;
  taxableAmount: number | null;
  taxAmount: number | null;
  totalAmount: number | null;
  lineItems: ExtractedLineItem[];
  confidenceByField: Record<string, 'high' | 'medium' | 'low' | 'missing'>;
  uncertainFields: string[];
  requiresReview: true;
  aiConfigured: boolean;
  extractionMode: 'gemini' | 'openai' | 'rule-based-fallback' | 'manual-fallback';
  configMessage: string;
}

export async function runOcrOnDocument(
  filePath: string,
  mimeType: string
): Promise<OcrExtractionResult> {
  if (env.ocrProvider === 'none') {
    return {
      rawText: '',
      ocrEngine: 'disabled',
      ocrStatus: OcrStatus.MANUAL_FALLBACK,
      ocrMessage:
        'OCR service is disabled (OCR_PROVIDER=none). Enter invoice values manually in the review form.',
    };
  }

  if (env.ocrProvider === 'ocr_space') {
    if (!env.ocrSpaceApiKey) {
      return {
        rawText: '',
        ocrEngine: 'ocr_space_unconfigured',
        ocrStatus: OcrStatus.MANUAL_FALLBACK,
        ocrMessage:
          'OCR_SPACE_API_KEY is missing. Falling back to manual invoice entry.',
      };
    }

    try {
      const fileBytes = await fs.promises.readFile(filePath);
      const form = new FormData();
      form.append('file', new Blob([fileBytes], { type: mimeType }), 'invoice-document');
      form.append('language', 'eng');
      form.append('isOverlayRequired', 'false');

      const response = await fetch('https://api.ocr.space/parse/image', {
        method: 'POST',
        headers: { apikey: env.ocrSpaceApiKey },
        body: form,
      });

      if (!response.ok) {
        throw new Error(`OCR.space returned HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        ParsedResults?: Array<{ ParsedText?: string }>;
        IsErroredOnProcessing?: boolean;
      };
      const parsedText =
        data.ParsedResults?.map((r) => r.ParsedText || '').join('\n').trim() || '';

      if (!parsedText || data.IsErroredOnProcessing) {
        return {
          rawText: '',
          ocrEngine: 'ocr_space',
          ocrStatus: OcrStatus.FAILED,
          ocrMessage:
            'External OCR could not detect readable text. Please review and fill fields manually.',
        };
      }

      return {
        rawText: parsedText,
        ocrEngine: 'ocr_space',
        ocrStatus: OcrStatus.EXTRACTED,
        ocrMessage: 'Text extracted using configured OCR.space provider.',
      };
    } catch (err) {
      console.error('[OCR] OCR.space failed:', err);
      return {
        rawText: '',
        ocrEngine: 'ocr_space_error',
        ocrStatus: OcrStatus.FAILED,
        ocrMessage:
          'External OCR request failed. Falling back to manual review.',
      };
    }
  }

  // Default: local OCR (pdf-parse for text PDFs, tesseract.js for images)
  const lowerMime = mimeType.toLowerCase();
  if (lowerMime === 'application/pdf') {
    let parser: PDFParse | null = null;
    try {
      const buffer = await fs.promises.readFile(filePath);
      parser = new PDFParse({ data: buffer });
      const parsed = await parser.getText();
      const text = (parsed.text || '').trim();
      if (!text) {
        return {
          rawText: '',
          ocrEngine: 'local-pdf-parse',
          ocrStatus: OcrStatus.MANUAL_FALLBACK,
          ocrMessage:
            'No embedded text found in this PDF (it may be a scanned image PDF). Enter values manually or configure a cloud vision OCR provider.',
        };
      }
      return {
        rawText: text,
        ocrEngine: 'local-pdf-parse',
        ocrStatus: OcrStatus.EXTRACTED,
        ocrMessage: 'Text extracted locally from PDF.',
      };
    } catch (err) {
      console.error('[OCR] pdf-parse failed:', err);
      return {
        rawText: '',
        ocrEngine: 'local-pdf-parse',
        ocrStatus: OcrStatus.FAILED,
        ocrMessage: 'Failed to parse PDF text. Please enter invoice fields manually.',
      };
    } finally {
      if (parser) {
        await parser.destroy().catch(() => {});
      }
    }
  }

  // Image OCR using tesseract.js
  try {
    const worker = await createWorker('eng');
    try {
      const result = await worker.recognize(filePath);
      const text = (result.data.text || '').trim();
      if (!text) {
        return {
          rawText: '',
          ocrEngine: 'local-tesseract',
          ocrStatus: OcrStatus.MANUAL_FALLBACK,
          ocrMessage:
            'No readable text detected in the image. Please enter invoice details manually.',
        };
      }
      return {
        rawText: text,
        ocrEngine: 'local-tesseract',
        ocrStatus: OcrStatus.EXTRACTED,
        ocrMessage: 'Text extracted locally from image using Tesseract OCR.',
      };
    } finally {
      await worker.terminate();
    }
  } catch (err) {
    console.error('[OCR] Tesseract OCR failed:', err);
    return {
      rawText: '',
      ocrEngine: 'local-tesseract',
      ocrStatus: OcrStatus.MANUAL_FALLBACK,
      ocrMessage:
        'Local image OCR unavailable in current environment. Please review and enter fields manually.',
    };
  }
}

function parseNumberFromMatch(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[,₹\s]/g, '');
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
}

function normalizeDateString(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  // YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return trimmed;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

export function extractInvoiceWithRules(
  rawText: string,
  configMessage: string
): StructuredInvoiceDraft {
  const gstins = rawText.match(/[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}/g) || [];
  const invoiceNoMatch = rawText.match(
    /(?:Invoice\s*(?:No\.?|Number|#)|Inv\s*(?:No\.?|#)|Bill\s*No\.?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,30})/i
  );
  const invDateMatch = rawText.match(
    /(?:Invoice\s*Date|Date\s*of\s*Issue|Dated|Date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  const dueDateMatch = rawText.match(
    /(?:Due\s*Date|Payment\s*Due)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );
  const taxableMatch = rawText.match(
    /(?:Taxable\s*(?:Value|Amount)|Sub\s*Total|Subtotal)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i
  );
  const taxMatch = rawText.match(
    /(?:Total\s*(?:GST|Tax)|Tax\s*Amount|IGST|CGST\s*\+?\s*SGST|GST\s*(?:\(\d+%?\))?)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i
  );
  const totalMatch = rawText.match(
    /(?:Grand\s*Total|Total\s*(?:Invoice\s*)?Amount|Net\s*Payable|Invoice\s*Total)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i
  );
  const supplierMatch = rawText.match(
    /(?:Supplier|Vendor|Seller|From|Company)\s*[:\-]\s*([A-Za-z0-9 &.,'-]{3,80})/i
  );
  const customerMatch = rawText.match(
    /(?:Billed\s*To|Bill\s*To|Customer|Buyer)\s*[:\-]\s*([A-Za-z0-9 &.,'-]{3,80})/i
  );

  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const fallbackSupplier =
    supplierMatch?.[1]?.trim() ||
    (lines.find((l) => !/tax invoice|invoice|gstin|date/i.test(l)) ?? null);

  const invoiceNumber = invoiceNoMatch?.[1]?.trim() || null;
  const invoiceDate = normalizeDateString(invDateMatch?.[1] || null);
  const dueDate = normalizeDateString(dueDateMatch?.[1] || null);
  const supplierGstin = gstins[0] || null;
  const customerGstin = gstins[1] || null;
  const supplierName = fallbackSupplier ? fallbackSupplier.slice(0, 120) : null;
  const customerName = customerMatch?.[1]?.trim() || null;
  let taxableAmount = parseNumberFromMatch(taxableMatch?.[1]);
  let taxAmount = parseNumberFromMatch(taxMatch?.[1]);
  let totalAmount = parseNumberFromMatch(totalMatch?.[1]);

  if (taxableAmount === null && totalAmount !== null && taxAmount !== null) {
    taxableAmount = Math.max(0, Math.round((totalAmount - taxAmount) * 100) / 100);
  }
  if (totalAmount === null && taxableAmount !== null && taxAmount !== null) {
    totalAmount = Math.round((taxableAmount + taxAmount) * 100) / 100;
  }

  const inferredTaxRate =
    taxableAmount && taxableAmount > 0 && taxAmount !== null
      ? Math.round((taxAmount / taxableAmount) * 10000) / 100
      : 18;

  const lineItems: ExtractedLineItem[] =
    taxableAmount !== null
      ? [
          {
            description: 'Extracted Invoice Items (Verify & Edit Description)',
            quantity: 1,
            unitPrice: taxableAmount,
            taxRate: inferredTaxRate,
          },
        ]
      : [];

  const fields: Record<string, unknown> = {
    invoiceNumber,
    invoiceDate,
    dueDate,
    supplierName,
    supplierGstin,
    customerName,
    taxableAmount,
    taxAmount,
    totalAmount,
  };

  const confidenceByField: Record<string, 'high' | 'medium' | 'low' | 'missing'> = {};
  const uncertainFields: string[] = [];

  for (const [key, val] of Object.entries(fields)) {
    if (val === null || val === undefined || val === '') {
      confidenceByField[key] = 'missing';
      uncertainFields.push(key);
    } else if (key === 'supplierName' && !supplierMatch) {
      confidenceByField[key] = 'low';
      uncertainFields.push(key);
    } else {
      confidenceByField[key] = 'medium';
    }
  }

  return {
    invoiceNumber,
    invoiceDate,
    dueDate,
    supplierName,
    supplierGstin,
    customerName,
    customerGstin,
    taxableAmount,
    taxAmount,
    totalAmount,
    lineItems,
    confidenceByField,
    uncertainFields,
    requiresReview: true,
    aiConfigured: false,
    extractionMode: rawText ? 'rule-based-fallback' : 'manual-fallback',
    configMessage,
  };
}

async function callAiJsonExtractor(rawText: string): Promise<Partial<StructuredInvoiceDraft> | null> {
  const prompt = `Extract structured invoice fields from the OCR text below.
Return ONLY valid JSON with these exact keys (use null if uncertain or absent — NEVER fabricate values):
{
  "invoiceNumber": string | null,
  "invoiceDate": "YYYY-MM-DD" | null,
  "dueDate": "YYYY-MM-DD" | null,
  "supplierName": string | null,
  "supplierGstin": string | null,
  "customerName": string | null,
  "customerGstin": string | null,
  "taxableAmount": number | null,
  "taxAmount": number | null,
  "totalAmount": number | null,
  "lineItems": [{ "description": string, "quantity": number, "unitPrice": number, "taxRate": number }],
  "uncertainFields": string[]
}

OCR Text:
"""
${rawText.slice(0, 12000)}
"""`;

  if (env.aiProvider === 'gemini' && env.geminiApiKey) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiModel
    )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }),
    });
    if (!response.ok) {
      throw new Error(`Gemini API failed with status ${response.status}`);
    }
    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const jsonText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!jsonText) return null;
    return JSON.parse(jsonText);
  }

  if (env.aiProvider === 'openai' && env.openaiApiKey) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openaiApiKey}`,
      },
      body: JSON.stringify({
        model: env.openaiModel,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: 'You extract invoice fields accurately into strict JSON and never guess missing fields.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!response.ok) {
      throw new Error(`OpenAI API failed with status ${response.status}`);
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const jsonText = payload.choices?.[0]?.message?.content;
    if (!jsonText) return null;
    return JSON.parse(jsonText);
  }

  return null;
}

export async function extractStructuredInvoice(
  rawText: string,
  ocrMessage: string
): Promise<StructuredInvoiceDraft> {
  if (!rawText.trim()) {
    return extractInvoiceWithRules(
      '',
      `${ocrMessage} No text was available for automated extraction; please enter details manually.`
    );
  }

  if (!isAiConfigured()) {
    return extractInvoiceWithRules(
      rawText,
      `AI provider credentials are not configured (AI_PROVIDER=${env.aiProvider}). Used deterministic rule-based extraction fallback — please review and confirm every field before saving.`
    );
  }

  try {
    const aiParsed = await callAiJsonExtractor(rawText);
    if (!aiParsed) {
      throw new Error('AI returned an empty response');
    }

    const base = extractInvoiceWithRules(rawText, '');
    const merged: StructuredInvoiceDraft = {
      invoiceNumber: aiParsed.invoiceNumber ?? base.invoiceNumber,
      invoiceDate: normalizeDateString(aiParsed.invoiceDate as string | null) ?? base.invoiceDate,
      dueDate: normalizeDateString(aiParsed.dueDate as string | null) ?? base.dueDate,
      supplierName: aiParsed.supplierName ?? base.supplierName,
      supplierGstin: aiParsed.supplierGstin ?? base.supplierGstin,
      customerName: aiParsed.customerName ?? base.customerName,
      customerGstin: aiParsed.customerGstin ?? base.customerGstin,
      taxableAmount:
        typeof aiParsed.taxableAmount === 'number' ? aiParsed.taxableAmount : base.taxableAmount,
      taxAmount: typeof aiParsed.taxAmount === 'number' ? aiParsed.taxAmount : base.taxAmount,
      totalAmount:
        typeof aiParsed.totalAmount === 'number' ? aiParsed.totalAmount : base.totalAmount,
      lineItems:
        Array.isArray(aiParsed.lineItems) && aiParsed.lineItems.length > 0
          ? aiParsed.lineItems
          : base.lineItems,
      confidenceByField: {},
      uncertainFields: [],
      requiresReview: true,
      aiConfigured: true,
      extractionMode: env.aiProvider === 'gemini' ? 'gemini' : 'openai',
      configMessage: `Structured fields extracted via ${env.aiProvider.toUpperCase()} (${ocrMessage}). Please verify every field before saving.`,
    };

    const uncertain = new Set<string>(aiParsed.uncertainFields || []);
    const checkFields: Array<[string, unknown]> = [
      ['invoiceNumber', merged.invoiceNumber],
      ['invoiceDate', merged.invoiceDate],
      ['dueDate', merged.dueDate],
      ['supplierName', merged.supplierName],
      ['supplierGstin', merged.supplierGstin],
      ['customerName', merged.customerName],
      ['taxableAmount', merged.taxableAmount],
      ['taxAmount', merged.taxAmount],
      ['totalAmount', merged.totalAmount],
    ];

    for (const [field, val] of checkFields) {
      if (val === null || val === undefined || val === '') {
        merged.confidenceByField[field] = 'missing';
        uncertain.add(field);
      } else if (uncertain.has(field)) {
        merged.confidenceByField[field] = 'low';
      } else {
        merged.confidenceByField[field] = 'high';
      }
    }
    merged.uncertainFields = Array.from(uncertain);
    return merged;
  } catch (err) {
    console.error('[AI OCR] AI provider call failed, using rule-based fallback:', err);
    return extractInvoiceWithRules(
      rawText,
      `AI extraction failed (${err instanceof Error ? err.message : 'provider error'}). Used rule-based fallback instead — please review carefully before saving.`
    );
  }
}

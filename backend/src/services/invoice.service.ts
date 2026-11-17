import { Business, Invoice, InvoiceItem, InvoiceStatus } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { AppError } from '../utils/errors';

export interface InvoiceItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
}

export interface ComputedInvoiceLine extends InvoiceItemInput {
  taxableValue: number;
  taxAmount: number;
  lineTotal: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function computeInvoiceTotals(items: InvoiceItemInput[]): {
  lines: ComputedInvoiceLine[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
} {
  let subtotal = 0;
  let taxAmount = 0;

  const lines: ComputedInvoiceLine[] = items.map((item) => {
    const qty = round2(item.quantity);
    const price = round2(item.unitPrice);
    const rate = round2(item.taxRate);
    const taxableValue = round2(qty * price);
    const lineTax = round2(taxableValue * (rate / 100));
    const lineTotal = round2(taxableValue + lineTax);

    subtotal = round2(subtotal + taxableValue);
    taxAmount = round2(taxAmount + lineTax);

    return {
      description: item.description,
      quantity: qty,
      unitPrice: price,
      taxRate: rate,
      taxableValue,
      taxAmount: lineTax,
      lineTotal,
    };
  });

  const totalAmount = round2(subtotal + taxAmount);
  return { lines, subtotal, taxAmount, totalAmount };
}

export function normalizePaymentState(params: {
  requestedStatus: InvoiceStatus;
  paidAmountInput?: number;
  totalAmount: number;
  dueDate: Date;
}): { paymentStatus: InvoiceStatus; paidAmount: number } {
  const { requestedStatus, paidAmountInput, totalAmount, dueDate } = params;
  const now = new Date();
  const dueEnd = new Date(dueDate);
  dueEnd.setHours(23, 59, 59, 999);
  const isPastDue = dueEnd < now;

  if (requestedStatus === InvoiceStatus.DRAFT) {
    return { paymentStatus: InvoiceStatus.DRAFT, paidAmount: 0 };
  }

  if (requestedStatus === InvoiceStatus.PAID) {
    return { paymentStatus: InvoiceStatus.PAID, paidAmount: round2(totalAmount) };
  }

  const paid = round2(paidAmountInput ?? 0);
  if (paid > totalAmount) {
    throw new AppError(
      400,
      'INVALID_PAID_AMOUNT',
      'Paid amount cannot exceed total invoice amount.'
    );
  }

  if (requestedStatus === InvoiceStatus.PARTIALLY_PAID && paid <= 0) {
    throw new AppError(
      400,
      'INVALID_PAID_AMOUNT',
      'Partially paid invoices must have a paid amount greater than zero.'
    );
  }

  if (totalAmount > 0 && paid >= totalAmount) {
    return { paymentStatus: InvoiceStatus.PAID, paidAmount: round2(totalAmount) };
  }

  if (paid > 0) {
    return {
      paymentStatus:
        requestedStatus === InvoiceStatus.OVERDUE || isPastDue
          ? InvoiceStatus.OVERDUE
          : InvoiceStatus.PARTIALLY_PAID,
      paidAmount: paid,
    };
  }

  return {
    paymentStatus:
      requestedStatus === InvoiceStatus.OVERDUE || isPastDue
        ? InvoiceStatus.OVERDUE
        : InvoiceStatus.UNPAID,
    paidAmount: 0,
  };
}

export async function generateInvoicePdfBuffer(
  invoice: Invoice & { items: InvoiceItem[] },
  business: Business
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc.rect(0, 0, doc.page.width, 90).fill('#0B1528');
    doc
      .fillColor('#FFFFFF')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text(business.name, 45, 25);
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#CBD5E1')
      .text(`${business.address}, ${business.state}`, 45, 50)
      .text(
        business.gstin ? `GSTIN: ${business.gstin}` : 'GSTIN: Not Provided',
        45,
        64
      );

    doc
      .fillColor('#14B8A6')
      .fontSize(16)
      .font('Helvetica-Bold')
      .text('TAX INVOICE', 400, 28, { align: 'right', width: 150 });
    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica')
      .text(`#${invoice.invoiceNumber}`, 400, 50, { align: 'right', width: 150 })
      .text(`Status: ${invoice.paymentStatus}`, 400, 64, { align: 'right', width: 150 });

    // Customer & Meta
    doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('Billed To:', 45, 115);
    doc
      .font('Helvetica')
      .text(invoice.customerName, 45, 132)
      .text(invoice.customerAddress, 45, 146, { width: 250 })
      .text(
        invoice.customerGstin ? `Customer GSTIN: ${invoice.customerGstin}` : 'Customer GSTIN: N/A',
        45,
        175
      );

    doc.font('Helvetica-Bold').text('Invoice Details:', 360, 115);
    doc
      .font('Helvetica')
      .text(
        `Invoice Date: ${new Date(invoice.invoiceDate).toISOString().slice(0, 10)}`,
        360,
        132
      )
      .text(`Due Date: ${new Date(invoice.dueDate).toISOString().slice(0, 10)}`, 360, 147)
      .text(`Source: ${invoice.sourceType}`, 360, 162);

    // Table Header
    let y = 215;
    doc.rect(45, y, 505, 24).fill('#F1F5F9');
    doc.fillColor('#0F172A').fontSize(9).font('Helvetica-Bold');
    doc.text('Description', 52, y + 7, { width: 185 });
    doc.text('Qty', 242, y + 7, { width: 45, align: 'right' });
    doc.text('Unit Price', 292, y + 7, { width: 70, align: 'right' });
    doc.text('Tax %', 367, y + 7, { width: 45, align: 'right' });
    doc.text('Tax Amt', 417, y + 7, { width: 60, align: 'right' });
    doc.text('Total', 482, y + 7, { width: 62, align: 'right' });

    y += 30;
    doc.font('Helvetica').fontSize(9);

    for (const item of invoice.items) {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
      doc.fillColor('#1E293B');
      doc.text(item.description, 52, y, { width: 185 });
      doc.text(Number(item.quantity).toFixed(2), 242, y, { width: 45, align: 'right' });
      doc.text(Number(item.unitPrice).toFixed(2), 292, y, { width: 70, align: 'right' });
      doc.text(`${Number(item.taxRate).toFixed(1)}%`, 367, y, { width: 45, align: 'right' });
      doc.text(Number(item.taxAmount).toFixed(2), 417, y, { width: 60, align: 'right' });
      doc.text(Number(item.lineTotal).toFixed(2), 482, y, { width: 62, align: 'right' });
      y += 22;
      doc
        .moveTo(45, y - 4)
        .lineTo(550, y - 4)
        .strokeColor('#E2E8F0')
        .lineWidth(0.5)
        .stroke();
    }

    // Summary Box
    y += 15;
    const subtotal = Number(invoice.subtotal);
    const taxAmount = Number(invoice.taxAmount);
    const totalAmount = Number(invoice.totalAmount);
    const paidAmount = Number(invoice.paidAmount);
    const balance = Math.max(0, round2(totalAmount - paidAmount));

    doc.font('Helvetica').fontSize(10).fillColor('#334155');
    doc.text('Taxable Subtotal:', 350, y, { width: 110, align: 'right' });
    doc.text(`INR ${subtotal.toFixed(2)}`, 465, y, { width: 80, align: 'right' });

    y += 18;
    doc.text('Total Tax (GST):', 350, y, { width: 110, align: 'right' });
    doc.text(`INR ${taxAmount.toFixed(2)}`, 465, y, { width: 80, align: 'right' });

    y += 20;
    doc.rect(345, y - 4, 205, 24).fill('#0B1528');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(11);
    doc.text('Total Amount:', 350, y + 2, { width: 110, align: 'right' });
    doc.text(`INR ${totalAmount.toFixed(2)}`, 465, y + 2, { width: 80, align: 'right' });

    y += 30;
    doc.fillColor('#334155').font('Helvetica').fontSize(9);
    doc.text('Paid Amount:', 350, y, { width: 110, align: 'right' });
    doc.text(`INR ${paidAmount.toFixed(2)}`, 465, y, { width: 80, align: 'right' });
    y += 15;
    doc.font('Helvetica-Bold');
    doc.text('Balance Due:', 350, y, { width: 110, align: 'right' });
    doc.text(`INR ${balance.toFixed(2)}`, 465, y, { width: 80, align: 'right' });

    if (invoice.notes) {
      y += 35;
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text('Notes:', 45, y);
      doc.font('Helvetica').fillColor('#475569').text(invoice.notes, 45, y + 14, { width: 495 });
    }

    doc
      .fontSize(8)
      .fillColor('#64748B')
      .text(
        'Generated by MSME SMARTFIN AI — Financial & Compliance Assistance Record',
        45,
        doc.page.height - 50,
        { align: 'center', width: 505 }
      );

    doc.end();
  });
}


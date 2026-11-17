import { SupplierMatchStatus, TaskStatus } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { prisma } from '../utils/prisma';
import { round2 } from './invoice.service';

export interface DiscrepancyItem {
  field: string;
  supplierValue: string | number | null;
  purchaseValue: string | number | null;
  message: string;
}

export function evaluateSupplierMatch(input: {
  invoiceNumber: string;
  supplierGstin?: string | null;
  invoiceDate: Date;
  taxableValue: number;
  taxAmount: number;
  purchaseInvoiceNumber?: string | null;
  purchaseSupplierGstin?: string | null;
  purchaseInvoiceDate?: Date | null;
  purchaseTaxableValue?: number | null;
  purchaseTaxAmount?: number | null;
}): { matchStatus: SupplierMatchStatus; discrepancies: DiscrepancyItem[] } {
  const discrepancies: DiscrepancyItem[] = [];

  if (!input.purchaseInvoiceNumber && input.purchaseTaxableValue == null) {
    return {
      matchStatus: SupplierMatchStatus.MISSING_IN_PURCHASE,
      discrepancies: [
        {
          field: 'purchaseRecord',
          supplierValue: input.invoiceNumber,
          purchaseValue: null,
          message: 'No internal purchase entry provided to compare against supplier invoice.',
        },
      ],
    };
  }

  if (
    input.purchaseInvoiceNumber &&
    input.invoiceNumber.trim().toUpperCase() !== input.purchaseInvoiceNumber.trim().toUpperCase()
  ) {
    discrepancies.push({
      field: 'invoiceNumber',
      supplierValue: input.invoiceNumber,
      purchaseValue: input.purchaseInvoiceNumber,
      message: 'Invoice number does not match purchase record.',
    });
  }

  const supGstin = (input.supplierGstin || '').trim().toUpperCase();
  const purGstin = (input.purchaseSupplierGstin || '').trim().toUpperCase();
  if (supGstin || purGstin) {
    if (supGstin !== purGstin) {
      discrepancies.push({
        field: 'supplierGstin',
        supplierValue: supGstin || null,
        purchaseValue: purGstin || null,
        message: 'Supplier GSTIN mismatch or missing in one record.',
      });
    }
  }

  if (input.purchaseInvoiceDate) {
    const d1 = input.invoiceDate.toISOString().slice(0, 10);
    const d2 = input.purchaseInvoiceDate.toISOString().slice(0, 10);
    if (d1 !== d2) {
      discrepancies.push({
        field: 'invoiceDate',
        supplierValue: d1,
        purchaseValue: d2,
        message: 'Invoice date differs from purchase register date.',
      });
    }
  }

  if (input.purchaseTaxableValue != null) {
    const diff = Math.abs(round2(input.taxableValue - input.purchaseTaxableValue));
    if (diff > 1) {
      discrepancies.push({
        field: 'taxableValue',
        supplierValue: round2(input.taxableValue),
        purchaseValue: round2(input.purchaseTaxableValue),
        message: `Taxable value differs by INR ${diff.toFixed(2)}.`,
      });
    }
  }

  if (input.purchaseTaxAmount != null) {
    const diff = Math.abs(round2(input.taxAmount - input.purchaseTaxAmount));
    if (diff > 1) {
      discrepancies.push({
        field: 'taxAmount',
        supplierValue: round2(input.taxAmount),
        purchaseValue: round2(input.purchaseTaxAmount),
        message: `Tax amount differs by INR ${diff.toFixed(2)}.`,
      });
    }
  }

  return {
    matchStatus:
      discrepancies.length === 0 ? SupplierMatchStatus.MATCHED : SupplierMatchStatus.MISMATCH,
    discrepancies,
  };
}

export async function getComplianceChecklistAlerts(businessId: string) {
  const [invoicesWithoutDoc, invoicesMissingCustomerGstin, expensesWithoutReceipt, openMismatches, overdueTasks] =
    await Promise.all([
      prisma.invoice.findMany({
        where: { businessId, documentId: null },
        select: { id: true, invoiceNumber: true, customerName: true, totalAmount: true },
        take: 25,
      }),
      prisma.invoice.findMany({
        where: { businessId, customerGstin: null, totalAmount: { gte: 50000 } },
        select: { id: true, invoiceNumber: true, customerName: true, totalAmount: true },
        take: 25,
      }),
      prisma.expense.findMany({
        where: { businessId, documentId: null },
        select: { id: true, title: true, amount: true, expenseDate: true },
        take: 25,
      }),
      prisma.supplierRecord.count({
        where: {
          businessId,
          matchStatus: {
            in: [
              SupplierMatchStatus.MISMATCH,
              SupplierMatchStatus.MISSING_IN_PURCHASE,
              SupplierMatchStatus.MISSING_IN_SUPPLIER,
            ],
          },
        },
      }),
      prisma.complianceTask.count({
        where: { businessId, status: TaskStatus.OVERDUE },
      }),
    ]);

  return {
    missingDocumentAlerts: [
      ...invoicesWithoutDoc.map((inv) => ({
        entityType: 'INVOICE',
        entityId: inv.id,
        title: `Invoice ${inv.invoiceNumber} has no uploaded PDF/image attachment`,
        severity: 'MEDIUM',
      })),
      ...expensesWithoutReceipt.map((exp) => ({
        entityType: 'EXPENSE',
        entityId: exp.id,
        title: `Expense "${exp.title}" (INR ${Number(exp.amount).toFixed(2)}) has no uploaded receipt`,
        severity: 'MEDIUM',
      })),
    ],
    invoiceCheckAlerts: invoicesMissingCustomerGstin.map((inv) => ({
      entityType: 'INVOICE',
      entityId: inv.id,
      title: `High-value invoice ${inv.invoiceNumber} (INR ${Number(inv.totalAmount).toFixed(2)}) has no Customer GSTIN recorded`,
      severity: 'LOW',
    })),
    summaryCounts: {
      invoicesWithoutDocument: invoicesWithoutDoc.length,
      expensesWithoutReceipt: expensesWithoutReceipt.length,
      unresolvedSupplierMismatches: openMismatches,
      overdueComplianceTasks: overdueTasks,
    },
  };
}

export async function generateComplianceSummaryPdf(businessId: string): Promise<Buffer> {
  const [business, tasks, supplierRecords, alerts] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId } }),
    prisma.complianceTask.findMany({
      where: { businessId },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.supplierRecord.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
    }),
    getComplianceChecklistAlerts(businessId),
  ]);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 82).fill('#0B1528');
    doc
      .fillColor('#FFFFFF')
      .fontSize(18)
      .font('Helvetica-Bold')
      .text('MSME SMARTFIN AI — Compliance Assistance Summary', 45, 24);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#CBD5E1')
      .text(
        `${business?.name || 'Business'} | GSTIN: ${business?.gstin || 'Not Provided'} | Generated: ${new Date().toISOString().slice(0, 10)}`,
        45,
        50
      );

    let y = 105;
    doc
      .fillColor('#92400E')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text(
        'IMPORTANT DISCLAIMER: This summary is generated for internal organization and compliance preparation only. MSME SMARTFIN AI does not file returns automatically or integrate directly with the GST portal. Consult an authorized Chartered Accountant before filing.',
        45,
        y,
        { width: 505 }
      );

    y += 45;
    doc.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('Readiness Overview', 45, y);
    y += 20;
    doc.fontSize(10).font('Helvetica');
    doc.text(`• Total Compliance Tasks: ${tasks.length}`, 52, y);
    y += 16;
    doc.text(`• Overdue Tasks: ${alerts.summaryCounts.overdueComplianceTasks}`, 52, y);
    y += 16;
    doc.text(
      `• Unresolved Supplier Invoice Discrepancies: ${alerts.summaryCounts.unresolvedSupplierMismatches}`,
      52,
      y
    );
    y += 16;
    doc.text(
      `• Invoices Missing Supporting Attachment: ${alerts.summaryCounts.invoicesWithoutDocument}`,
      52,
      y
    );
    y += 16;
    doc.text(
      `• Expenses Missing Receipt Attachment: ${alerts.summaryCounts.expensesWithoutReceipt}`,
      52,
      y
    );

    y += 28;
    doc.fontSize(13).font('Helvetica-Bold').text('Compliance Tasks', 45, y);
    y += 20;
    doc.fontSize(9).font('Helvetica');
    if (tasks.length === 0) {
      doc.text('No compliance tasks recorded yet.', 52, y);
      y += 18;
    } else {
      for (const task of tasks.slice(0, 20)) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc
          .font('Helvetica-Bold')
          .text(
            `[${task.status}] ${task.title} (Due: ${new Date(task.dueDate).toISOString().slice(0, 10)})`,
            52,
            y,
            { width: 495 }
          );
        y += 14;
        doc
          .font('Helvetica')
          .fillColor('#475569')
          .text(`Category: ${task.category} | Priority: ${task.priority}`, 60, y, { width: 485 });
        doc.fillColor('#0F172A');
        y += 18;
      }
    }

    y += 16;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
    doc.fontSize(13).font('Helvetica-Bold').text('Supplier Reconciliation Records', 45, y);
    y += 20;
    doc.fontSize(9).font('Helvetica');
    if (supplierRecords.length === 0) {
      doc.text('No supplier reconciliation records added yet.', 52, y);
    } else {
      for (const rec of supplierRecords.slice(0, 20)) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.text(
          `• Inv #${rec.invoiceNumber} | ${rec.supplierName} | Total: INR ${Number(rec.totalAmount).toFixed(2)} | Status: ${rec.matchStatus}`,
          52,
          y,
          { width: 495 }
        );
        y += 16;
      }
    }

    doc.end();
  });
}


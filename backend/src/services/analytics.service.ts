import { InvoiceStatus } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { buildPrismaDateFilter, resolveDateRange } from '../utils/dateRange';
import { prisma } from '../utils/prisma';
import { round2 } from './invoice.service';

export function mapAnalyticsPeriodToPreset(period?: string): string {
  switch (period) {
    case 'monthly':
      return 'this_month';
    case 'last_month':
      return 'last_month';
    case 'quarterly':
      return 'last_3_months';
    case 'financial_year':
      return 'this_financial_year';
    case 'custom':
      return 'custom';
    case 'all':
      return 'all';
    default:
      return period || 'this_financial_year';
  }
}

export async function getAnalyticsReport(
  businessId: string,
  periodParam?: string,
  customStart?: string,
  customEnd?: string
) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { name: true, gstin: true, state: true, financialYearStartMonth: true },
  });

  const preset = mapAnalyticsPeriodToPreset(periodParam);
  const range = resolveDateRange(
    preset,
    customStart,
    customEnd,
    business?.financialYearStartMonth ?? 4
  );
  const dateFilter = buildPrismaDateFilter(range.startDate, range.endDate);

  const [invoices, expenses] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        businessId,
        paymentStatus: { not: InvoiceStatus.DRAFT },
        ...(dateFilter ? { invoiceDate: dateFilter } : {}),
      },
      orderBy: { invoiceDate: 'asc' },
    }),
    prisma.expense.findMany({
      where: {
        businessId,
        ...(dateFilter ? { expenseDate: dateFilter } : {}),
      },
      orderBy: { expenseDate: 'asc' },
    }),
  ]);

  let totalRevenueCollected = 0;
  let totalBilled = 0;
  let totalTaxCollected = 0;
  let outstandingAmount = 0;

  const monthlyMap = new Map<
    string,
    {
      monthKey: string;
      label: string;
      revenueCollected: number;
      billed: number;
      expenses: number;
      netOperatingResult: number;
      invoiceCount: number;
      expenseCount: number;
    }
  >();

  const customerMap = new Map<
    string,
    {
      customerName: string;
      invoiceCount: number;
      totalBilled: number;
      totalPaid: number;
      outstanding: number;
      paidInvoices: number;
      overdueInvoices: number;
    }
  >();

  const outstandingInvoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    invoiceDate: string;
    dueDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: InvoiceStatus;
  }> = [];

  const ensureMonth = (d: Date) => {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!monthlyMap.has(key)) {
      monthlyMap.set(key, {
        monthKey: key,
        label: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        revenueCollected: 0,
        billed: 0,
        expenses: 0,
        netOperatingResult: 0,
        invoiceCount: 0,
        expenseCount: 0,
      });
    }
    return monthlyMap.get(key)!;
  };

  for (const inv of invoices) {
    const total = Number(inv.totalAmount);
    const paid = Number(inv.paidAmount);
    const tax = Number(inv.taxAmount);
    const balance = Math.max(0, round2(total - paid));

    totalBilled = round2(totalBilled + total);
    totalRevenueCollected = round2(totalRevenueCollected + paid);
    totalTaxCollected = round2(totalTaxCollected + tax);
    outstandingAmount = round2(outstandingAmount + balance);

    const month = ensureMonth(new Date(inv.invoiceDate));
    month.revenueCollected = round2(month.revenueCollected + paid);
    month.billed = round2(month.billed + total);
    month.invoiceCount += 1;
    month.netOperatingResult = round2(month.revenueCollected - month.expenses);

    const cust = customerMap.get(inv.customerName) || {
      customerName: inv.customerName,
      invoiceCount: 0,
      totalBilled: 0,
      totalPaid: 0,
      outstanding: 0,
      paidInvoices: 0,
      overdueInvoices: 0,
    };
    cust.invoiceCount += 1;
    cust.totalBilled = round2(cust.totalBilled + total);
    cust.totalPaid = round2(cust.totalPaid + paid);
    cust.outstanding = round2(cust.outstanding + balance);
    if (inv.paymentStatus === InvoiceStatus.PAID) cust.paidInvoices += 1;
    if (inv.paymentStatus === InvoiceStatus.OVERDUE) cust.overdueInvoices += 1;
    customerMap.set(inv.customerName, cust);

    if (balance > 0) {
      outstandingInvoices.push({
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        customerName: inv.customerName,
        invoiceDate: new Date(inv.invoiceDate).toISOString().slice(0, 10),
        dueDate: new Date(inv.dueDate).toISOString().slice(0, 10),
        totalAmount: total,
        paidAmount: paid,
        balanceDue: balance,
        paymentStatus: inv.paymentStatus,
      });
    }
  }

  let totalExpenditure = 0;
  let totalInputTax = 0;
  const expenseCategoriesMap = new Map<string, { category: string; amount: number; count: number }>();

  for (const exp of expenses) {
    const amt = Number(exp.amount);
    const tax = Number(exp.taxAmount);
    totalExpenditure = round2(totalExpenditure + amt);
    totalInputTax = round2(totalInputTax + tax);

    const month = ensureMonth(new Date(exp.expenseDate));
    month.expenses = round2(month.expenses + amt);
    month.expenseCount += 1;
    month.netOperatingResult = round2(month.revenueCollected - month.expenses);

    const cat = expenseCategoriesMap.get(exp.category) || {
      category: exp.category,
      amount: 0,
      count: 0,
    };
    cat.amount = round2(cat.amount + amt);
    cat.count += 1;
    expenseCategoriesMap.set(exp.category, cat);
  }

  const netOperatingResult = round2(totalRevenueCollected - totalExpenditure);

  const monthlyComparisons = Array.from(monthlyMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const expenseCategories = Array.from(expenseCategoriesMap.values())
    .map((c) => ({
      ...c,
      percentage:
        totalExpenditure > 0 ? Math.round((c.amount / totalExpenditure) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const customerPaymentTrends = Array.from(customerMap.values())
    .map((c) => ({
      ...c,
      collectionRate:
        c.totalBilled > 0 ? Math.round((c.totalPaid / c.totalBilled) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalBilled - a.totalBilled);

  return {
    businessName: business?.name || 'Business',
    businessGstin: business?.gstin || null,
    period: {
      preset: range.preset,
      label: range.label,
      startDate: range.startDate?.toISOString().slice(0, 10) ?? null,
      endDate: range.endDate?.toISOString().slice(0, 10) ?? null,
    },
    overview: {
      totalRevenue: totalRevenueCollected,
      totalBilled,
      totalExpenditure,
      netOperatingResult,
      outstandingInvoicesTotal: outstandingAmount,
      outstandingInvoicesCount: outstandingInvoices.length,
      totalOutputTax: totalTaxCollected,
      totalInputTax,
      invoiceCount: invoices.length,
      expenseCount: expenses.length,
    },
    monthlyComparisons,
    expenseCategories,
    outstandingInvoices,
    customerPaymentTrends,
    cashFlowSummary: {
      totalInflow: totalRevenueCollected,
      totalOutflow: totalExpenditure,
      netCashFlow: netOperatingResult,
    },
  };
}

function escapeCsv(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatAnalyticsAsCsv(report: Awaited<ReturnType<typeof getAnalyticsReport>>): string {
  const lines: string[] = [];
  lines.push(`MSME SMARTFIN AI Financial Report,${escapeCsv(report.businessName)}`);
  lines.push(`Period,${escapeCsv(report.period.label)}`);
  lines.push(`Generated At,${new Date().toISOString()}`);
  lines.push('');

  lines.push('SUMMARY METRICS,VALUE (INR)');
  lines.push(`Total Revenue Collected,${report.overview.totalRevenue.toFixed(2)}`);
  lines.push(`Total Billed,${report.overview.totalBilled.toFixed(2)}`);
  lines.push(`Total Expenditure,${report.overview.totalExpenditure.toFixed(2)}`);
  lines.push(`Net Operating Result,${report.overview.netOperatingResult.toFixed(2)}`);
  lines.push(`Outstanding Invoices Total,${report.overview.outstandingInvoicesTotal.toFixed(2)}`);
  lines.push('');

  lines.push('MONTH,REVENUE COLLECTED,BILLED,EXPENSES,NET OPERATING RESULT,INVOICES,EXPENSES COUNT');
  for (const m of report.monthlyComparisons) {
    lines.push(
      [
        escapeCsv(m.label),
        m.revenueCollected.toFixed(2),
        m.billed.toFixed(2),
        m.expenses.toFixed(2),
        m.netOperatingResult.toFixed(2),
        m.invoiceCount,
        m.expenseCount,
      ].join(',')
    );
  }
  lines.push('');

  lines.push('EXPENSE CATEGORY,AMOUNT (INR),COUNT,SHARE (%)');
  for (const c of report.expenseCategories) {
    lines.push([escapeCsv(c.category), c.amount.toFixed(2), c.count, c.percentage].join(','));
  }
  lines.push('');

  lines.push('CUSTOMER,INVOICES,TOTAL BILLED,TOTAL PAID,OUTSTANDING,COLLECTION RATE (%)');
  for (const cust of report.customerPaymentTrends) {
    lines.push(
      [
        escapeCsv(cust.customerName),
        cust.invoiceCount,
        cust.totalBilled.toFixed(2),
        cust.totalPaid.toFixed(2),
        cust.outstanding.toFixed(2),
        cust.collectionRate,
      ].join(',')
    );
  }

  return lines.join('\n');
}

export async function generateAnalyticsPdfBuffer(
  report: Awaited<ReturnType<typeof getAnalyticsReport>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 84).fill('#0B1528');
    doc
      .fillColor('#FFFFFF')
      .fontSize(18)
      .font('Helvetica-Bold')
      .text('MSME SMARTFIN AI — Financial Analytics Report', 45, 22);
    doc
      .fontSize(10)
      .font('Helvetica')
      .fillColor('#CBD5E1')
      .text(
        `${report.businessName} | Period: ${report.period.label} | Generated: ${new Date().toISOString().slice(0, 10)}`,
        45,
        50
      );

    let y = 108;
    doc.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text('Executive Summary', 45, y);
    y += 20;
    doc.fontSize(10).font('Helvetica');
    const summaryRows = [
      ['Total Revenue Collected', `INR ${report.overview.totalRevenue.toFixed(2)}`],
      ['Total Invoiced (Billed)', `INR ${report.overview.totalBilled.toFixed(2)}`],
      ['Total Expenditure', `INR ${report.overview.totalExpenditure.toFixed(2)}`],
      ['Net Operating Result', `INR ${report.overview.netOperatingResult.toFixed(2)}`],
      [
        `Outstanding Invoices (${report.overview.outstandingInvoicesCount})`,
        `INR ${report.overview.outstandingInvoicesTotal.toFixed(2)}`,
      ],
    ];
    for (const [k, v] of summaryRows) {
      doc.font('Helvetica').text(k, 52, y);
      doc.font('Helvetica-Bold').text(v, 330, y, { width: 200, align: 'right' });
      y += 18;
    }

    y += 16;
    doc.fontSize(13).font('Helvetica-Bold').text('Monthly Comparison', 45, y);
    y += 18;
    doc.fontSize(9).font('Helvetica');
    if (report.monthlyComparisons.length === 0) {
      doc.text('No monthly transactions recorded in the selected period.', 52, y);
      y += 18;
    } else {
      for (const m of report.monthlyComparisons) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.text(
          `${m.label} — Collected: INR ${m.revenueCollected.toFixed(2)} | Expenses: INR ${m.expenses.toFixed(2)} | Net: INR ${m.netOperatingResult.toFixed(2)}`,
          52,
          y,
          { width: 495 }
        );
        y += 16;
      }
    }

    y += 14;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
    doc.fontSize(13).font('Helvetica-Bold').text('Expense Category Breakdown', 45, y);
    y += 18;
    doc.fontSize(9).font('Helvetica');
    if (report.expenseCategories.length === 0) {
      doc.text('No expenses recorded in the selected period.', 52, y);
      y += 18;
    } else {
      for (const c of report.expenseCategories) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.text(
          `${c.category}: INR ${c.amount.toFixed(2)} (${c.percentage}% across ${c.count} entry/entries)`,
          52,
          y
        );
        y += 16;
      }
    }

    y += 14;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
    doc.fontSize(13).font('Helvetica-Bold').text('Top Customer Payment Trends', 45, y);
    y += 18;
    doc.fontSize(9).font('Helvetica');
    if (report.customerPaymentTrends.length === 0) {
      doc.text('No customer invoices recorded in the selected period.', 52, y);
    } else {
      for (const cust of report.customerPaymentTrends.slice(0, 12)) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.text(
          `${cust.customerName} — Billed: INR ${cust.totalBilled.toFixed(2)} | Paid: INR ${cust.totalPaid.toFixed(2)} | Outstanding: INR ${cust.outstanding.toFixed(2)} (${cust.collectionRate}% collected)`,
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


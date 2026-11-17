import { InvoiceStatus, TaskStatus } from '@prisma/client';
import { buildPrismaDateFilter, resolveDateRange } from '../utils/dateRange';
import { prisma } from '../utils/prisma';
import { round2 } from './invoice.service';

export async function syncOverdueStatuses(businessId: string): Promise<void> {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  await Promise.all([
    prisma.invoice.updateMany({
      where: {
        businessId,
        paymentStatus: { in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] },
        dueDate: { lt: startOfToday },
      },
      data: { paymentStatus: InvoiceStatus.OVERDUE },
    }),
    prisma.complianceTask.updateMany({
      where: {
        businessId,
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
        dueDate: { lt: startOfToday },
      },
      data: { status: TaskStatus.OVERDUE },
    }),
  ]);
}

export async function getDashboardSummary(
  businessId: string,
  preset?: string,
  customStart?: string,
  customEnd?: string
) {
  await syncOverdueStatuses(businessId);

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { financialYearStartMonth: true },
  });

  const range = resolveDateRange(
    preset,
    customStart,
    customEnd,
    business?.financialYearStartMonth ?? 4
  );
  const dateFilter = buildPrismaDateFilter(range.startDate, range.endDate);

  const [invoicesInPeriod, expensesInPeriod, allOpenInvoices, upcomingTasks, overdueTasks] =
    await Promise.all([
      prisma.invoice.findMany({
        where: {
          businessId,
          ...(dateFilter ? { invoiceDate: dateFilter } : {}),
        },
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          paymentStatus: true,
        },
      }),
      prisma.expense.findMany({
        where: {
          businessId,
          ...(dateFilter ? { expenseDate: dateFilter } : {}),
        },
        select: {
          id: true,
          amount: true,
        },
      }),
      prisma.invoice.findMany({
        where: {
          businessId,
          paymentStatus: {
            in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE],
          },
        },
        select: {
          id: true,
          totalAmount: true,
          paidAmount: true,
          paymentStatus: true,
        },
      }),
      prisma.complianceTask.count({
        where: {
          businessId,
          status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS, TaskStatus.OVERDUE] },
        },
      }),
      prisma.complianceTask.count({
        where: {
          businessId,
          status: TaskStatus.OVERDUE,
        },
      }),
    ]);

  let totalIncome = 0;
  let totalBilled = 0;
  for (const inv of invoicesInPeriod) {
    if (inv.paymentStatus !== InvoiceStatus.DRAFT) {
      totalBilled = round2(totalBilled + Number(inv.totalAmount));
      totalIncome = round2(totalIncome + Number(inv.paidAmount));
    }
  }

  let totalExpenses = 0;
  for (const exp of expensesInPeriod) {
    totalExpenses = round2(totalExpenses + Number(exp.amount));
  }

  let outstandingPayments = 0;
  let overdueInvoicesCount = 0;
  for (const openInv of allOpenInvoices) {
    const due = Math.max(0, round2(Number(openInv.totalAmount) - Number(openInv.paidAmount)));
    outstandingPayments = round2(outstandingPayments + due);
    if (openInv.paymentStatus === InvoiceStatus.OVERDUE) {
      overdueInvoicesCount += 1;
    }
  }

  const netProfit = round2(totalIncome - totalExpenses);

  return {
    period: {
      preset: range.preset,
      label: range.label,
      startDate: range.startDate?.toISOString() ?? null,
      endDate: range.endDate?.toISOString() ?? null,
    },
    cards: {
      totalIncome,
      totalBilled,
      totalExpenses,
      netProfit,
      pendingInvoicesCount: allOpenInvoices.length,
      overdueInvoicesCount,
      outstandingPayments,
      upcomingComplianceTasksCount: upcomingTasks,
      overdueComplianceTasksCount: overdueTasks,
    },
  };
}

export async function getDashboardCharts(
  businessId: string,
  preset?: string,
  customStart?: string,
  customEnd?: string
) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { financialYearStartMonth: true },
  });
  const range = resolveDateRange(
    preset,
    customStart,
    customEnd,
    business?.financialYearStartMonth ?? 4
  );
  const dateFilter = buildPrismaDateFilter(range.startDate, range.endDate);

  const [invoices, expenses, allInvoicesForStatus] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        businessId,
        paymentStatus: { not: InvoiceStatus.DRAFT },
        ...(dateFilter ? { invoiceDate: dateFilter } : {}),
      },
      select: {
        invoiceDate: true,
        totalAmount: true,
        paidAmount: true,
      },
    }),
    prisma.expense.findMany({
      where: {
        businessId,
        ...(dateFilter ? { expenseDate: dateFilter } : {}),
      },
      select: {
        expenseDate: true,
        category: true,
        amount: true,
      },
    }),
    prisma.invoice.findMany({
      where: {
        businessId,
        ...(dateFilter ? { invoiceDate: dateFilter } : {}),
      },
      select: {
        paymentStatus: true,
        totalAmount: true,
      },
    }),
  ]);

  const monthMap = new Map<
    string,
    { monthKey: string; label: string; income: number; expenses: number; netCashFlow: number }
  >();

  const ensureMonth = (d: Date) => {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!monthMap.has(key)) {
      monthMap.set(key, {
        monthKey: key,
        label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
        income: 0,
        expenses: 0,
        netCashFlow: 0,
      });
    }
    return monthMap.get(key)!;
  };

  for (const inv of invoices) {
    const bucket = ensureMonth(new Date(inv.invoiceDate));
    bucket.income = round2(bucket.income + Number(inv.paidAmount));
    bucket.netCashFlow = round2(bucket.income - bucket.expenses);
  }

  const categoryTotals = new Map<string, number>();
  for (const exp of expenses) {
    const bucket = ensureMonth(new Date(exp.expenseDate));
    bucket.expenses = round2(bucket.expenses + Number(exp.amount));
    bucket.netCashFlow = round2(bucket.income - bucket.expenses);

    const prev = categoryTotals.get(exp.category) ?? 0;
    categoryTotals.set(exp.category, round2(prev + Number(exp.amount)));
  }

  const monthlySeries = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  const expenseCategoryBreakdown = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const statusMap = new Map<InvoiceStatus, { status: InvoiceStatus; count: number; amount: number }>([
    [InvoiceStatus.PAID, { status: InvoiceStatus.PAID, count: 0, amount: 0 }],
    [InvoiceStatus.PARTIALLY_PAID, { status: InvoiceStatus.PARTIALLY_PAID, count: 0, amount: 0 }],
    [InvoiceStatus.UNPAID, { status: InvoiceStatus.UNPAID, count: 0, amount: 0 }],
    [InvoiceStatus.OVERDUE, { status: InvoiceStatus.OVERDUE, count: 0, amount: 0 }],
    [InvoiceStatus.DRAFT, { status: InvoiceStatus.DRAFT, count: 0, amount: 0 }],
  ]);

  for (const inv of allInvoicesForStatus) {
    const entry = statusMap.get(inv.paymentStatus)!;
    entry.count += 1;
    entry.amount = round2(entry.amount + Number(inv.totalAmount));
  }

  return {
    period: {
      preset: range.preset,
      label: range.label,
    },
    monthlyIncomeVsExpenses: monthlySeries,
    cashFlowOverview: monthlySeries.map((m) => ({
      monthKey: m.monthKey,
      label: m.label,
      inflow: m.income,
      outflow: m.expenses,
      netCashFlow: m.netCashFlow,
    })),
    expenseCategoryBreakdown,
    invoiceStatusBreakdown: Array.from(statusMap.values()),
  };
}

export async function getDashboardActivity(businessId: string) {
  await syncOverdueStatuses(businessId);

  const [recentInvoices, recentExpenses, recentDocuments, upcomingDeadlines] = await Promise.all([
    prisma.invoice.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        invoiceNumber: true,
        customerName: true,
        invoiceDate: true,
        dueDate: true,
        totalAmount: true,
        paidAmount: true,
        paymentStatus: true,
      },
    }),
    prisma.expense.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        title: true,
        vendorName: true,
        category: true,
        expenseDate: true,
        amount: true,
      },
    }),
    prisma.document.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        originalName: true,
        category: true,
        ocrStatus: true,
        sizeBytes: true,
        createdAt: true,
      },
    }),
    prisma.complianceTask.findMany({
      where: {
        businessId,
        status: { not: TaskStatus.COMPLETED },
      },
      orderBy: { dueDate: 'asc' },
      take: 5,
      select: {
        id: true,
        title: true,
        category: true,
        dueDate: true,
        priority: true,
        status: true,
      },
    }),
  ]);

  return {
    recentInvoices: recentInvoices.map((inv) => ({
      ...inv,
      totalAmount: Number(inv.totalAmount),
      paidAmount: Number(inv.paidAmount),
    })),
    recentExpenses: recentExpenses.map((exp) => ({
      ...exp,
      amount: Number(exp.amount),
    })),
    recentDocuments,
    upcomingDeadlines,
  };
}


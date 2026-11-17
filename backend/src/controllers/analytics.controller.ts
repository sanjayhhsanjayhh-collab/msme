import { Request, Response } from 'express';
import {
  formatAnalyticsAsCsv,
  generateAnalyticsPdfBuffer,
  getAnalyticsReport,
} from '../services/analytics.service';
import { logAudit } from '../services/audit.service';

export async function analyticsOverview(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const { period, startDate, endDate } = req.query as Record<string, string | undefined>;
  const report = await getAnalyticsReport(businessId, period, startDate, endDate);
  res.json({ success: true, data: report });
}

export async function analyticsMonthly(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const { period, startDate, endDate } = req.query as Record<string, string | undefined>;
  const report = await getAnalyticsReport(businessId, period, startDate, endDate);
  res.json({
    success: true,
    data: {
      period: report.period,
      monthlyComparisons: report.monthlyComparisons,
      cashFlowSummary: report.cashFlowSummary,
    },
  });
}

export async function analyticsExpenses(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const { period, startDate, endDate } = req.query as Record<string, string | undefined>;
  const report = await getAnalyticsReport(businessId, period, startDate, endDate);
  res.json({
    success: true,
    data: {
      period: report.period,
      totalExpenditure: report.overview.totalExpenditure,
      expenseCategories: report.expenseCategories,
    },
  });
}

export async function analyticsExport(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const businessId = auth.businessId!;
  const {
    format = 'csv',
    period = 'financial_year',
    startDate,
    endDate,
  } = req.query as Record<string, string | undefined>;

  const report = await getAnalyticsReport(businessId, period, startDate, endDate);

  await logAudit({
    userId: auth.userId,
    businessId,
    action: 'ANALYTICS_REPORT_EXPORTED',
    entityType: 'AnalyticsReport',
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
    metadata: { format, period: report.period.label },
  });

  if (format.toLowerCase() === 'pdf') {
    const pdfBuffer = await generateAnalyticsPdfBuffer(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="SmartFin-Report-${report.period.preset}.pdf"`
    );
    res.send(pdfBuffer);
    return;
  }

  const csv = formatAnalyticsAsCsv(report);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="SmartFin-Report-${report.period.preset}.csv"`
  );
  res.send(csv);
}


import { Request, Response } from 'express';
import {
  getDashboardActivity,
  getDashboardCharts,
  getDashboardSummary,
} from '../services/dashboard.service';

export async function dashboardSummary(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await getDashboardSummary(businessId, preset, startDate, endDate);
  res.json({ success: true, data });
}

export async function dashboardCharts(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const { preset, startDate, endDate } = req.query as Record<string, string | undefined>;
  const data = await getDashboardCharts(businessId, preset, startDate, endDate);
  res.json({ success: true, data });
}

export async function dashboardActivity(req: Request, res: Response): Promise<void> {
  const businessId = req.auth!.businessId!;
  const data = await getDashboardActivity(businessId);
  res.json({ success: true, data });
}


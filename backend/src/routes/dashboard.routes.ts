import { Router } from 'express';
import {
  dashboardActivity,
  dashboardCharts,
  dashboardSummary,
} from '../controllers/dashboard.controller';
import { requireAuth, requireBusiness } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness);
router.get('/summary', asyncHandler(dashboardSummary));
router.get('/charts', asyncHandler(dashboardCharts));
router.get('/activity', asyncHandler(dashboardActivity));

export default router;


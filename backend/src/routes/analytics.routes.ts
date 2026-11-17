import { Router } from 'express';
import {
  analyticsExpenses,
  analyticsExport,
  analyticsMonthly,
  analyticsOverview,
} from '../controllers/analytics.controller';
import { requireAuth, requireBusiness } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness);
router.get('/overview', asyncHandler(analyticsOverview));
router.get('/monthly', asyncHandler(analyticsMonthly));
router.get('/expenses', asyncHandler(analyticsExpenses));
router.get('/export', asyncHandler(analyticsExport));

export default router;


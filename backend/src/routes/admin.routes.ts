import { Router } from 'express';
import { UserRole } from '@prisma/client';
import {
  adminCreateCategory,
  adminCreateComplianceRule,
  adminDeleteComplianceRule,
  adminListAuditLogs,
  adminListCategories,
  adminListComplianceRules,
  adminListUsers,
  adminPlatformAnalytics,
  adminUpdateCategory,
  adminUpdateComplianceRule,
  adminUpdateUserStatus,
} from '../controllers/admin.controller';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireRole(UserRole.ADMIN), requireCsrf);
router.get('/users', asyncHandler(adminListUsers));
router.put('/users/:id/status', asyncHandler(adminUpdateUserStatus));
router.get('/analytics', asyncHandler(adminPlatformAnalytics));
router.get('/categories', asyncHandler(adminListCategories));
router.post('/categories', asyncHandler(adminCreateCategory));
router.put('/categories/:id', asyncHandler(adminUpdateCategory));
router.get('/compliance-rules', asyncHandler(adminListComplianceRules));
router.post('/compliance-rules', asyncHandler(adminCreateComplianceRule));
router.put('/compliance-rules/:id', asyncHandler(adminUpdateComplianceRule));
router.delete('/compliance-rules/:id', asyncHandler(adminDeleteComplianceRule));
router.get('/audit-logs', asyncHandler(adminListAuditLogs));

export default router;


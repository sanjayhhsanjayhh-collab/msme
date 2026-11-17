import { Router } from 'express';
import {
  createComplianceTask,
  createSupplierMatch,
  deleteComplianceTask,
  deleteSupplierMatch,
  downloadPrivateDocument,
  exportComplianceSummary,
  getComplianceAlerts,
  getComplianceCalendar,
  getComplianceRules,
  listComplianceDocuments,
  listComplianceTasks,
  listSupplierMatches,
  resolveSupplierMatch,
  updateComplianceTask,
  uploadComplianceDocument,
} from '../controllers/compliance.controller';
import { requireAuth, requireBusiness, requireCsrf } from '../middleware/auth.middleware';
import { uploadDocumentMiddleware } from '../middleware/upload.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness, requireCsrf);
router.get('/tasks', asyncHandler(listComplianceTasks));
router.post('/tasks', asyncHandler(createComplianceTask));
router.put('/tasks/:id', asyncHandler(updateComplianceTask));
router.delete('/tasks/:id', asyncHandler(deleteComplianceTask));
router.get('/calendar', asyncHandler(getComplianceCalendar));
router.get('/rules', asyncHandler(getComplianceRules));
router.get('/alerts', asyncHandler(getComplianceAlerts));
router.get('/matches', asyncHandler(listSupplierMatches));
router.post('/matches', asyncHandler(createSupplierMatch));
router.put('/matches/:id/resolve', asyncHandler(resolveSupplierMatch));
router.delete('/matches/:id', asyncHandler(deleteSupplierMatch));
router.get('/documents', asyncHandler(listComplianceDocuments));
router.post('/documents', uploadDocumentMiddleware.single('file'), asyncHandler(uploadComplianceDocument));
router.get('/documents/:id/download', asyncHandler(downloadPrivateDocument));
router.get('/summary/export', asyncHandler(exportComplianceSummary));

export default router;


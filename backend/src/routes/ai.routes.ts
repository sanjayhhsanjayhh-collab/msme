import { Router } from 'express';
import {
  aiAssistantChat,
  aiInvoiceExtract,
  clearAiHistory,
  getAiHistory,
} from '../controllers/ai.controller';
import { requireAuth, requireBusiness, requireCsrf } from '../middleware/auth.middleware';
import { uploadDocumentMiddleware } from '../middleware/upload.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness, requireCsrf);
router.post('/invoice-extract', uploadDocumentMiddleware.single('file'), asyncHandler(aiInvoiceExtract));
router.post('/assistant', asyncHandler(aiAssistantChat));
router.get('/history', asyncHandler(getAiHistory));
router.delete('/history', asyncHandler(clearAiHistory));

export default router;


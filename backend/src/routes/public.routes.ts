import { Router } from 'express';
import {
  downloadIndexHtml,
  getPublicBusinessCategories,
  submitContactInquiry,
} from '../controllers/public.controller';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/business-categories', asyncHandler(getPublicBusinessCategories));
router.post('/contact', asyncHandler(submitContactInquiry));
router.get('/download-index', downloadIndexHtml);

export default router;


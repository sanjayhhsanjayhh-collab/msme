import { Router } from 'express';
import {
  createInvoice,
  deleteInvoice,
  downloadInvoice,
  getInvoiceById,
  listInvoices,
  updateInvoice,
  uploadInvoiceDocument,
} from '../controllers/invoice.controller';
import { requireAuth, requireBusiness, requireCsrf } from '../middleware/auth.middleware';
import { uploadDocumentMiddleware } from '../middleware/upload.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness, requireCsrf);
router.get('/', asyncHandler(listInvoices));
router.post('/', asyncHandler(createInvoice));
router.post('/upload', uploadDocumentMiddleware.single('file'), asyncHandler(uploadInvoiceDocument));
router.get('/:id', asyncHandler(getInvoiceById));
router.put('/:id', asyncHandler(updateInvoice));
router.delete('/:id', asyncHandler(deleteInvoice));
router.get('/:id/download', asyncHandler(downloadInvoice));

export default router;


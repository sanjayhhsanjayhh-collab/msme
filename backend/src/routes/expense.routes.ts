import { Router } from 'express';
import {
  createExpense,
  deleteExpense,
  downloadExpenseReceipt,
  listExpenses,
  updateExpense,
  uploadExpenseReceipt,
} from '../controllers/expense.controller';
import { requireAuth, requireBusiness, requireCsrf } from '../middleware/auth.middleware';
import { uploadDocumentMiddleware } from '../middleware/upload.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireBusiness, requireCsrf);
router.get('/', asyncHandler(listExpenses));
router.post('/', asyncHandler(createExpense));
router.post('/upload-receipt', uploadDocumentMiddleware.single('file'), asyncHandler(uploadExpenseReceipt));
router.put('/:id', asyncHandler(updateExpense));
router.delete('/:id', asyncHandler(deleteExpense));
router.get('/:id/receipt', asyncHandler(downloadExpenseReceipt));

export default router;


import { Router } from 'express';
import {
  forgotPassword,
  getCsrfToken,
  getMe,
  login,
  logout,
  register,
  resetPassword,
  updateBusinessProfile,
} from '../controllers/auth.controller';
import { requireAuth, requireCsrf } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/csrf', asyncHandler(getCsrfToken));
router.post('/register', asyncHandler(register));
router.post('/login', asyncHandler(login));
router.post('/logout', requireAuth, requireCsrf, asyncHandler(logout));
router.post('/forgot-password', asyncHandler(forgotPassword));
router.post('/reset-password', asyncHandler(resetPassword));
router.get('/me', requireAuth, asyncHandler(getMe));
router.put('/business', requireAuth, requireCsrf, asyncHandler(updateBusinessProfile));

export default router;


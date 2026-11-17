import { Router } from 'express';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences,
} from '../controllers/notification.controller';
import { requireAuth, requireCsrf } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.use(requireAuth, requireCsrf);
router.get('/', asyncHandler(listNotifications));
router.put('/read-all', asyncHandler(markAllNotificationsRead));
router.put('/preferences', asyncHandler(updateNotificationPreferences));
router.put('/:id/read', asyncHandler(markNotificationRead));

export default router;


import { Request, Response } from 'express';
import { isEmailConfigured } from '../config/env';
import { syncBusinessNotifications } from '../services/notification.service';
import { AppError } from '../utils/errors';
import { paramStr } from '../utils/params';
import { prisma } from '../utils/prisma';
import { notificationPreferencesSchema } from '../validators/schemas';

export async function listNotifications(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  if (auth.businessId) {
    await syncBusinessNotifications(auth.userId, auth.businessId);
  }

  const [notifications, unreadCount, userPrefs] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: auth.userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.notification.count({
      where: { userId: auth.userId, isRead: false },
    }),
    prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        emailNotifications: true,
        deadlineReminders: true,
        overdueAlerts: true,
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      notifications,
      unreadCount,
      preferences: userPrefs,
      emailConfigured: isEmailConfigured(),
    },
  });
}

export async function markNotificationRead(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const id = paramStr(req.params.id);

  const existing = await prisma.notification.findFirst({
    where: { id, userId: auth.userId },
  });
  if (!existing) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true, readAt: new Date() },
  });

  res.json({ success: true, data: updated });
}

export async function markAllNotificationsRead(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  await prisma.notification.updateMany({
    where: { userId: auth.userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
  res.json({ success: true, data: { updated: true } });
}

export async function updateNotificationPreferences(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const input = notificationPreferencesSchema.parse(req.body);

  const updated = await prisma.user.update({
    where: { id: auth.userId },
    data: {
      ...(input.emailNotifications !== undefined
        ? { emailNotifications: input.emailNotifications }
        : {}),
      ...(input.deadlineReminders !== undefined
        ? { deadlineReminders: input.deadlineReminders }
        : {}),
      ...(input.overdueAlerts !== undefined ? { overdueAlerts: input.overdueAlerts } : {}),
    },
    select: {
      emailNotifications: true,
      deadlineReminders: true,
      overdueAlerts: true,
    },
  });

  res.json({
    success: true,
    data: {
      preferences: updated,
      emailConfigured: isEmailConfigured(),
      notice:
        updated.emailNotifications && !isEmailConfigured()
          ? 'Preference saved, but SMTP email delivery is not configured on the server; notifications remain active in-app.'
          : null,
    },
  });
}

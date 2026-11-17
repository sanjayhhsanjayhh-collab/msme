import { InvoiceStatus, NotificationType, TaskStatus } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { syncOverdueStatuses } from './dashboard.service';
import { sendEmail } from './email.service';

export async function syncBusinessNotifications(userId: string, businessId: string) {
  await syncOverdueStatuses(businessId);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      emailNotifications: true,
      deadlineReminders: true,
      overdueAlerts: true,
    },
  });

  if (!user) return;

  const now = new Date();
  const sevenDaysLater = new Date(now);
  sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

  const candidates: Array<{
    type: NotificationType;
    title: string;
    message: string;
    dedupeKey: string;
    link: string;
  }> = [];

  if (user.deadlineReminders) {
    const tasks = await prisma.complianceTask.findMany({
      where: {
        businessId,
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS, TaskStatus.OVERDUE] },
        dueDate: { lte: sevenDaysLater },
      },
      take: 10,
    });

    for (const task of tasks) {
      const isOverdue = task.status === TaskStatus.OVERDUE;
      candidates.push({
        type: NotificationType.DEADLINE_REMINDER,
        title: isOverdue
          ? `Overdue compliance task: ${task.title}`
          : `Upcoming compliance deadline: ${task.title}`,
        message: `Category: ${task.category} — Due on ${new Date(task.dueDate).toISOString().slice(0, 10)}.`,
        dedupeKey: `task:${task.id}:${isOverdue ? 'overdue' : 'upcoming'}`,
        link: '/app/compliance',
      });
    }
  }

  if (user.overdueAlerts) {
    const overdueInvoices = await prisma.invoice.findMany({
      where: { businessId, paymentStatus: InvoiceStatus.OVERDUE },
      take: 10,
    });
    for (const inv of overdueInvoices) {
      const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
      candidates.push({
        type: NotificationType.OVERDUE_INVOICE,
        title: `Overdue invoice #${inv.invoiceNumber}`,
        message: `${inv.customerName} owes INR ${balance.toFixed(2)} (due ${new Date(inv.dueDate).toISOString().slice(0, 10)}).`,
        dedupeKey: `invoice-overdue:${inv.id}`,
        link: '/app/invoices',
      });
    }

    const pendingInvoices = await prisma.invoice.findMany({
      where: {
        businessId,
        paymentStatus: { in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] },
        dueDate: { gte: now, lte: sevenDaysLater },
      },
      take: 5,
    });
    for (const inv of pendingInvoices) {
      const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
      candidates.push({
        type: NotificationType.PENDING_PAYMENT,
        title: `Payment due soon for #${inv.invoiceNumber}`,
        message: `INR ${balance.toFixed(2)} from ${inv.customerName} is due on ${new Date(inv.dueDate).toISOString().slice(0, 10)}.`,
        dedupeKey: `invoice-due-soon:${inv.id}`,
        link: '/app/invoices',
      });
    }
  }

  const missingDocsCount = await prisma.invoice.count({
    where: { businessId, documentId: null },
  });
  if (missingDocsCount > 0) {
    candidates.push({
      type: NotificationType.MISSING_DOCUMENT,
      title: `${missingDocsCount} invoice(s) missing PDF/image attachment`,
      message: 'Attach supporting invoice files in Invoices or Compliance to keep audit-ready records.',
      dedupeKey: `missing-inv-docs:${missingDocsCount}`,
      link: '/app/compliance',
    });
  }

  for (const item of candidates) {
    const existing = await prisma.notification.findFirst({
      where: {
        userId: user.id,
        businessId,
        dedupeKey: item.dedupeKey,
      },
    });
    if (existing) continue;

    let emailSent = false;
    let emailStatus = 'IN_APP_ONLY';

    if (user.emailNotifications) {
      const emailResult = await sendEmail({
        to: user.email,
        subject: `[MSME SMARTFIN AI] ${item.title}`,
        text: `Hello ${user.fullName},\n\n${item.title}\n${item.message}\n\nLog in to MSME SMARTFIN AI to review.`,
      });
      emailSent = emailResult.sent;
      emailStatus = emailResult.status;
    }

    await prisma.notification.create({
      data: {
        userId: user.id,
        businessId,
        type: item.type,
        title: item.title,
        message: item.message,
        dedupeKey: item.dedupeKey,
        link: item.link,
        emailSent,
        emailStatus,
      },
    });
  }
}


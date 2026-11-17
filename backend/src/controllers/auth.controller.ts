import crypto from 'crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { AccountStatus, AuditStatus, BusinessMemberRole, UserRole } from '@prisma/client';
import { env, isAiConfigured, isEmailConfigured } from '../config/env';
import {
  clearAuthCookies,
  issueCsrfCookie,
  setAuthCookies,
  signAuthToken,
} from '../middleware/auth.middleware';
import { logAudit } from '../services/audit.service';
import { sendEmail } from '../services/email.service';
import { AppError } from '../utils/errors';
import { prisma } from '../utils/prisma';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateBusinessProfileSchema,
} from '../validators/schemas';

export async function getCsrfToken(req: Request, res: Response): Promise<void> {
  const csrfToken = issueCsrfCookie(req, res);
  res.json({ success: true, data: { csrfToken } });
}

export async function register(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const categoryRef = await prisma.businessCategory.findFirst({
    where: {
      name: { equals: input.businessCategory, mode: 'insensitive' },
      isActive: true,
    },
  });

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: UserRole.USER,
        status: AccountStatus.ACTIVE,
        lastLoginAt: new Date(),
      },
    });

    const business = await tx.business.create({
      data: {
        ownerId: user.id,
        name: input.businessName,
        businessType: input.businessType,
        address: input.businessAddress,
        gstin: input.gstin || null,
        state: input.state,
        categoryId: categoryRef?.id ?? null,
        categoryName: categoryRef?.name || input.businessCategory,
      },
    });

    await tx.businessMember.create({
      data: {
        businessId: business.id,
        userId: user.id,
        memberRole: BusinessMemberRole.OWNER,
      },
    });

    return { user, business };
  });

  const token = signAuthToken({
    sub: result.user.id,
    role: result.user.role,
    businessId: result.business.id,
  });
  const csrfToken = setAuthCookies(res, token);

  await logAudit({
    userId: result.user.id,
    businessId: result.business.id,
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: result.user.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.status(201).json({
    success: true,
    data: {
      user: {
        id: result.user.id,
        fullName: result.user.fullName,
        email: result.user.email,
        phone: result.user.phone,
        role: result.user.role,
        status: result.user.status,
      },
      business: result.business,
      csrfToken,
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = loginSchema.parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      ownedBusinesses: { orderBy: { createdAt: 'asc' }, take: 1 },
      memberships: {
        orderBy: { createdAt: 'asc' },
        take: 1,
        include: { business: true },
      },
    },
  });

  if (!user) {
    await logAudit({
      action: 'USER_LOGIN_FAILED',
      entityType: 'User',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      status: AuditStatus.FAILURE,
      metadata: { reason: 'UNKNOWN_EMAIL' },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const passwordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordValid) {
    await logAudit({
      userId: user.id,
      action: 'USER_LOGIN_FAILED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      status: AuditStatus.FAILURE,
      metadata: { reason: 'WRONG_PASSWORD' },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  if (user.status === AccountStatus.SUSPENDED) {
    await logAudit({
      userId: user.id,
      action: 'USER_LOGIN_BLOCKED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      status: AuditStatus.FAILURE,
      metadata: { reason: 'ACCOUNT_SUSPENDED' },
    });
    throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator.');
  }

  const business = user.memberships[0]?.business ?? user.ownedBusinesses[0] ?? null;

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signAuthToken({
    sub: user.id,
    role: user.role,
    businessId: business?.id ?? null,
  });
  const csrfToken = setAuthCookies(res, token);

  await logAudit({
    userId: user.id,
    businessId: business?.id ?? null,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        emailNotifications: user.emailNotifications,
        deadlineReminders: user.deadlineReminders,
        overdueAlerts: user.overdueAlerts,
      },
      business,
      csrfToken,
    },
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  if (req.auth) {
    await logAudit({
      userId: req.auth.userId,
      businessId: req.auth.businessId,
      action: 'USER_LOGOUT',
      entityType: 'User',
      entityId: req.auth.userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
  clearAuthCookies(res);
  res.json({ success: true, data: { message: 'Logged out successfully.' } });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const input = forgotPasswordSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const emailConfigured = isEmailConfigured();

  if (user && user.status === AccountStatus.ACTIVE) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const resetLink = `${env.frontendUrl}/reset-password?token=${rawToken}`;
    const mailResult = await sendEmail({
      to: user.email,
      subject: 'MSME SMARTFIN AI — Password Reset Instructions',
      text: `Hello ${user.fullName},\n\nUse the link below within 1 hour to reset your password:\n${resetLink}\n\nIf you did not request this, please ignore this email.`,
    });

    await logAudit({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { emailSent: mailResult.sent, emailStatus: mailResult.status },
    });
  }

  res.json({
    success: true,
    data: {
      message: emailConfigured
        ? 'If an active account exists for that email address, password reset instructions have been sent.'
        : 'Password reset token generated, but outbound SMTP email delivery is not configured in this environment. Contact your administrator or configure SMTP credentials in .env.',
      emailConfigured,
    },
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  const input = resetPasswordSchema.parse(req.body);
  const tokenHash = crypto.createHash('sha256').update(input.token).digest('hex');

  const tokenRecord = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
    throw new AppError(400, 'INVALID_OR_EXPIRED_TOKEN', 'This password reset link is invalid or has expired.');
  }

  const newHash = await bcrypt.hash(input.newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: tokenRecord.userId },
      data: { passwordHash: newHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: tokenRecord.id },
      data: { usedAt: new Date() },
    }),
  ]);

  await logAudit({
    userId: tokenRecord.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: tokenRecord.userId,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({
    success: true,
    data: { message: 'Password has been reset successfully. You can now log in.' },
  });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      emailNotifications: true,
      deadlineReminders: true,
      overdueAlerts: true,
      lastLoginAt: true,
      createdAt: true,
    },
  });

  const business = auth.businessId
    ? await prisma.business.findUnique({ where: { id: auth.businessId } })
    : null;

  const csrfToken = issueCsrfCookie(req, res);

  res.json({
    success: true,
    data: {
      user,
      business,
      csrfToken,
      capabilities: {
        aiConfigured: isAiConfigured(),
        aiProvider: env.aiProvider,
        ocrProvider: env.ocrProvider,
        emailConfigured: isEmailConfigured(),
      },
    },
  });
}

export async function updateBusinessProfile(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  if (!auth.businessId) {
    throw new AppError(400, 'NO_BUSINESS', 'No business profile associated with this user.');
  }

  const input = updateBusinessProfileSchema.parse(req.body);
  const categoryRef = await prisma.businessCategory.findFirst({
    where: { name: { equals: input.categoryName, mode: 'insensitive' } },
  });

  const updated = await prisma.business.update({
    where: { id: auth.businessId },
    data: {
      name: input.name,
      businessType: input.businessType,
      address: input.address,
      gstin: input.gstin || null,
      state: input.state,
      categoryId: categoryRef?.id ?? null,
      categoryName: categoryRef?.name || input.categoryName,
      ...(input.financialYearStartMonth
        ? { financialYearStartMonth: input.financialYearStartMonth }
        : {}),
    },
  });

  await logAudit({
    userId: auth.userId,
    businessId: auth.businessId,
    action: 'BUSINESS_PROFILE_UPDATED',
    entityType: 'Business',
    entityId: updated.id,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  res.json({ success: true, data: updated });
}


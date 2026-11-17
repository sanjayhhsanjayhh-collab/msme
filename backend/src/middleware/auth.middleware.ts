import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AccountStatus, BusinessMemberRole, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { prisma } from '../utils/prisma';

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  businessId: string | null;
  memberRole: BusinessMemberRole | null;
  authViaCookie: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export const AUTH_COOKIE_NAME = 'smartfin_token';
export const CSRF_COOKIE_NAME = 'smartfin_csrf';

export interface JwtPayload {
  sub: string;
  role: UserRole;
  businessId?: string | null;
}

export function signAuthToken(payload: JwtPayload): string {
  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookies(res: Response, token: string): string {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const commonOptions = {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax' as const,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };

  res.cookie(AUTH_COOKIE_NAME, token, commonOptions);
  // CSRF double-submit cookie is readable by same-origin frontend JS to copy into X-CSRF-Token header
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.isProduction,
    sameSite: 'lax' as const,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });

  return csrfToken;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export function issueCsrfCookie(req: Request, res: Response): string {
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  if (existing && typeof existing === 'string' && existing.length >= 16) {
    return existing;
  }
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false,
    secure: env.isProduction,
    sameSite: 'lax' as const,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    const token = cookieToken || bearerToken;
    const authViaCookie = Boolean(cookieToken && !bearerToken);

    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.jwtSecret) as JwtPayload;
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired or is invalid.');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        memberships: {
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: {
            businessId: true,
            memberRole: true,
          },
        },
        ownedBusinesses: {
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { id: true },
        },
      },
    });

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists.');
    }

    if (user.status === AccountStatus.SUSPENDED) {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account has been suspended by an administrator.');
    }

    const primaryMembership = user.memberships[0];
    const businessId = primaryMembership?.businessId ?? user.ownedBusinesses[0]?.id ?? null;

    req.auth = {
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      businessId,
      memberRole: primaryMembership?.memberRole ?? (businessId ? BusinessMemberRole.OWNER : null),
      authViaCookie,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method.toUpperCase())) {
    return next();
  }

  // Only enforce double-submit CSRF when authenticating via cookies
  if (!req.auth?.authViaCookie) {
    return next();
  }

  const cookieCsrf = req.cookies?.[CSRF_COOKIE_NAME];
  const headerCsrf = req.headers['x-csrf-token'];

  if (!cookieCsrf || !headerCsrf || typeof headerCsrf !== 'string') {
    return next(new AppError(403, 'CSRF_INVALID', 'Missing or invalid CSRF token.'));
  }

  const a = Buffer.from(cookieCsrf);
  const b = Buffer.from(headerCsrf);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(new AppError(403, 'CSRF_INVALID', 'CSRF token validation failed.'));
  }

  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }
    if (!roles.includes(req.auth.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
    }
    next();
  };
}

export function requireBusiness(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
  }
  if (!req.auth.businessId) {
    return next(
      new AppError(
        400,
        'BUSINESS_PROFILE_REQUIRED',
        'Please complete your business profile before accessing financial workflows.'
      )
    );
  }
  next();
}


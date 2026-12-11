import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/connection.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || 'sylvaeval-dev-secret-change-in-prod-2026';
export const SESSION_COOKIE_NAME = 'te_session';

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  username: string;
  role: string;
  active: boolean;
  avatarInitials: string;
  phone: string;
  timezone: string;
  mfaEnabled: boolean;
  evaluatorId: string | null;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthSessionUser;
    }
  }
}

interface TokenPayload {
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(userId: string, role: string, ttlMs = 1000 * 60 * 60 * 12): string {
  const payload: TokenPayload = {
    uid: userId,
    role,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key === SESSION_COOKIE_NAME) {
        return decodeURIComponent(val);
      }
    }
  }
  return null;
}

export function loadUserForSession(userId: string): AuthSessionUser | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.username, u.role, u.active, u.avatar_initials,
           u.phone, u.timezone, u.mfa_enabled, ep.id as evaluator_id
    FROM users u
    LEFT JOIN evaluator_profiles ep ON ep.user_id = u.id
    WHERE u.id = ?
  `).get(userId) as Record<string, unknown> | undefined;

  if (!row || !row.active) return null;

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    username: String(row.username),
    role: String(row.role),
    active: Boolean(row.active),
    avatarInitials: String(row.avatar_initials),
    phone: String(row.phone || ''),
    timezone: String(row.timezone || 'Asia/Kolkata'),
    mfaEnabled: Boolean(row.mfa_enabled),
    evaluatorId: row.evaluator_id ? String(row.evaluator_id) : null,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }
  const user = loadUserForSession(payload.uid);
  if (!user) {
    res.status(401).json({ error: 'Account inactive or not found' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Forbidden: role ${req.authUser.role} does not have permission for this resource`,
      });
      return;
    }
    next();
  };
}

export function isAdminRole(role?: string): boolean {
  return role === 'EVALUATOR_ADMIN' || role === 'MAIN_ADMIN';
}

export function assertEvaluatorOwnershipOrAdmin(req: Request, targetEvaluatorId: string): boolean {
  const user = req.authUser;
  if (!user) return false;
  if (isAdminRole(user.role)) return true;
  return user.role === 'EVALUATOR' && user.evaluatorId === targetEvaluatorId;
}

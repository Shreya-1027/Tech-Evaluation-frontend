import express from 'express';
import { getDb } from '../db/connection.ts';
import {
  loadUserForSession,
  requireAuth,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { verifyPassword } from '../utils/crypto.ts';

export const authRouter = express.Router();

function setSessionCookie(res: express.Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 1000 * 60 * 60 * 12,
  });
}

authRouter.post('/login', (req, res) => {
  const { identifier, password } = req.body as { identifier?: string; password?: string };
  if (!identifier?.trim() || !password?.trim()) {
    res.status(400).json({ error: 'Identifier and password are required.' });
    return;
  }
  const db = getDb();
  const normalized = identifier.trim().toLowerCase();
  const userRow = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')
    .get(normalized, normalized) as Record<string, unknown> | undefined;

  if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  if (!userRow.active) {
    res.status(403).json({ error: 'Account is deactivated.' });
    return;
  }

  const userId = String(userRow.id);
  const role = String(userRow.role);
  const token = signSessionToken(userId, role);
  setSessionCookie(res, token);

  const sessionUser = loadUserForSession(userId);
  recordAudit({
    userId,
    userName: String(userRow.name),
    userRole: role,
    action: 'User Signed In',
    module: 'Authentication',
    recordReference: userId,
    previousValue: 'Signed Out',
    updatedValue: 'Active Session',
    details: `${String(userRow.name)} (${role}) authenticated via /api/v1/auth/login`,
    ipAddress: req.ip,
  });

  res.json({ user: sessionUser, token, requiresMfa: false });
});

authRouter.post('/demo-switch', (req, res) => {
  const { username, role } = req.body as { username?: string; role?: string };
  const db = getDb();
  let userRow: Record<string, unknown> | undefined;

  if (username) {
    userRow = db
      .prepare('SELECT * FROM users WHERE LOWER(username) = ? AND active = 1')
      .get(username.trim().toLowerCase()) as Record<string, unknown> | undefined;
  } else if (role) {
    userRow = db
      .prepare('SELECT * FROM users WHERE role = ? AND active = 1 LIMIT 1')
      .get(role) as Record<string, unknown> | undefined;
  }

  if (!userRow) {
    res.status(404).json({ error: 'Demo user not found.' });
    return;
  }

  const userId = String(userRow.id);
  const token = signSessionToken(userId, String(userRow.role));
  setSessionCookie(res, token);
  const sessionUser = loadUserForSession(userId);
  res.json({ user: sessionUser, token });
});

authRouter.post('/logout', (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.authUser });
});

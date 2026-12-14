import express from 'express';
import { getDb } from '../db/connection.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { generateId } from '../utils/crypto.ts';

export const clientRouter = express.Router();

clientRouter.get('/', requireAuth, (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT cl.*,
              (SELECT COUNT(*) FROM candidates c WHERE c.client_id = cl.id) as candidate_count,
              (SELECT COUNT(*) FROM interview_schedules i WHERE i.client_id = cl.id) as interview_count
       FROM clients cl
       ORDER BY cl.name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    clients: rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      market: String(r.market),
      industry: String(r.industry),
      accountManager: String(r.account_manager),
      contactEmail: String(r.contact_email || ''),
      active: Boolean(r.active),
      activeRoles: Number(r.active_roles),
      candidateCount: Number(r.candidate_count),
      interviewCount: Number(r.interview_count),
      displayColor: String(r.display_color || '#64748B'),
    })),
  });
});

clientRouter.post('/', requireAuth, requireRole('MAIN_ADMIN'), (req, res) => {
  const { name, market, industry, accountManager, contactEmail, activeRoles } = req.body as {
    name?: string;
    market?: string;
    industry?: string;
    accountManager?: string;
    contactEmail?: string;
    activeRoles?: number;
  };
  if (!name?.trim()) {
    res.status(400).json({ error: 'Client name is required.' });
    return;
  }
  const db = getDb();
  const now = new Date().toISOString();
  const id = generateId('CL');
  try {
    db.prepare(`
      INSERT INTO clients (id, name, market, industry, account_manager, contact_email, active, active_roles, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      id,
      name.trim(),
      market || 'Domestic',
      industry?.trim() || 'Technology',
      accountManager?.trim() || req.authUser!.name,
      contactEmail?.trim() || '',
      Number(activeRoles ?? 1),
      now,
      now
    );

    recordAudit({
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      action: 'Client Created',
      module: 'Masters',
      recordReference: id,
      previousValue: '—',
      updatedValue: name.trim(),
      details: `Added client ${name.trim()}`,
    });

    res.status(201).json({
      client: {
        id,
        name: name.trim(),
        market: market || 'Domestic',
        industry: industry?.trim() || 'Technology',
        accountManager: accountManager?.trim() || req.authUser!.name,
        contactEmail: contactEmail?.trim() || '',
        active: true,
        activeRoles: Number(activeRoles ?? 1),
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create client.' });
  }
});

clientRouter.patch('/:id', requireAuth, requireRole('MAIN_ADMIN'), (req, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Client not found.' });
    return;
  }

  const { name, market, industry, accountManager, contactEmail, active, activeRoles } = req.body as Partial<{
    name: string;
    market: string;
    industry: string;
    accountManager: string;
    contactEmail: string;
    active: boolean;
    activeRoles: number;
  }>;

  const now = new Date().toISOString();
  const nextName = name?.trim() || String(existing.name);
  const nextActive = active !== undefined ? (active ? 1 : 0) : Number(existing.active);

  db.prepare(`
    UPDATE clients
    SET name = ?, market = ?, industry = ?, account_manager = ?, contact_email = ?, active = ?, active_roles = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextName,
    market || String(existing.market),
    industry !== undefined ? industry.trim() : String(existing.industry),
    accountManager !== undefined ? accountManager.trim() : String(existing.account_manager),
    contactEmail !== undefined ? contactEmail.trim() : String(existing.contact_email || ''),
    nextActive,
    activeRoles ?? Number(existing.active_roles),
    now,
    id
  );

  if (nextName !== String(existing.name)) {
    db.prepare('UPDATE candidates SET client_name = ? WHERE client_id = ?').run(nextName, id);
    db.prepare('UPDATE calendar_events SET client_name = ? WHERE client_id = ?').run(nextName, id);
  }

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: active !== undefined ? (active ? 'Client Activated' : 'Client Deactivated') : 'Client Updated',
    module: 'Masters',
    recordReference: id,
    previousValue: `${String(existing.name)} (${existing.active ? 'Active' : 'Inactive'})`,
    updatedValue: `${nextName} (${nextActive ? 'Active' : 'Inactive'})`,
    details: `Updated client ${nextName}`,
  });

  res.json({ ok: true });
});

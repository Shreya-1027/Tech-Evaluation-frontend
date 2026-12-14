import express from 'express';
import { getDb } from '../db/connection.ts';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { getMeetingIntegrationStatuses } from '../services/meetingService.ts';
import { getSchedulingConfig } from '../services/schedulingService.ts';
import { getSttProviderStatuses } from '../services/transcriptionService.ts';
import { generateId } from '../utils/crypto.ts';

export const adminRouter = express.Router();

adminRouter.get('/dashboard', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (_req, res) => {
  const db = getDb();

  const evalRows = db.prepare('SELECT availability_status FROM evaluator_profiles').all() as Array<{
    availability_status: string;
  }>;
  const intRows = db
    .prepare('SELECT status, scheduled_start, evaluator_id FROM interview_schedules')
    .all() as Array<{ status: string; scheduled_start: string | null; evaluator_id: string | null }>;
  const candRows = db.prepare('SELECT id, evaluation_status FROM candidates').all() as Array<{
    id: string;
    evaluation_status: string;
  }>;
  const calRows = db.prepare('SELECT event_type FROM calendar_events').all() as Array<{ event_type: string }>;

  const todayPrefix = new Date().toISOString().slice(0, 10);

  const evaluatorOverview = {
    totalEvaluators: evalRows.length,
    availableEvaluators: evalRows.filter((e) => e.availability_status === 'Available').length,
    unavailableEvaluators: evalRows.filter((e) => e.availability_status === 'Unavailable').length,
    currentlyInterviewing: intRows.filter((i) => i.status === 'In Progress').length,
    evaluatorsWithUpcoming: new Set(
      intRows.filter((i) => i.evaluator_id && ['Scheduled', 'Upcoming', 'Rescheduled'].includes(i.status)).map((i) => i.evaluator_id)
    ).size,
  };

  const interviewOverview = {
    totalScheduled: intRows.filter((i) => i.scheduled_start && i.status !== 'Cancelled').length,
    todaysInterviews: intRows.filter((i) => i.scheduled_start?.startsWith(todayPrefix) && i.status !== 'Cancelled').length,
    completedInterviews: intRows.filter((i) => i.status === 'Completed').length,
    upcomingInterviews: intRows.filter((i) => ['Scheduled', 'Upcoming', 'Rescheduled'].includes(i.status)).length,
    cancelledInterviews: intRows.filter((i) => i.status === 'Cancelled').length,
    requiringAssignment: intRows.filter((i) => ['Evaluation Requested', 'Pending Assignment'].includes(i.status)).length,
  };

  const awaitingCands = candRows.filter((c) => ['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(c.evaluation_status));
  const recRows = db
    .prepare('SELECT candidate_id, is_eligible FROM evaluator_recommendations')
    .all() as Array<{ candidate_id: string; is_eligible: number }>;
  const candsWithEligibleRecs = new Set(recRows.filter((r) => r.is_eligible === 1).map((r) => r.candidate_id));

  const matchingOverview = {
    awaitingAssignment: awaitingCands.length,
    recommendedCount: candsWithEligibleRecs.size,
    successfullyAssigned: intRows.filter((i) => Boolean(i.evaluator_id) && i.status !== 'Cancelled').length,
    withoutMatchingEvaluators: awaitingCands.filter((c) => !candsWithEligibleRecs.has(c.id)).length,
  };

  const calendarOverview = {
    totalEvents: calRows.length,
    availableSlots: calRows.filter((c) => c.event_type === 'available').length,
    occupiedSlots: calRows.filter((c) => c.event_type === 'interview').length,
    bufferPeriods: calRows.filter((c) => c.event_type === 'buffer').length,
    unavailableBlocks: calRows.filter((c) => ['unavailable', 'leave', 'holiday'].includes(c.event_type)).length,
  };

  res.json({
    evaluatorOverview,
    interviewOverview,
    matchingOverview,
    calendarOverview,
  });
});

adminRouter.get('/config', requireAuth, (req, res) => {
  const cfg = getSchedulingConfig();
  res.json({ config: cfg });
});

adminRouter.put('/config', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const body = req.body as Partial<{
    bufferMinutes: number;
    defaultInterviewDurationMins: number;
    skillWeight: number;
    experienceWeight: number;
    preferenceWeight: number;
    availabilityWeight: number;
    defaultMeetingPlatform: string;
    sttProvider: string;
    requireRecordingConsent: boolean;
    conflictLock: boolean;
    autoReminderHours: number;
  }>;

  const db = getDb();
  const prev = getSchedulingConfig(db);
  const next = {
    bufferMinutes: body.bufferMinutes ?? prev.bufferMinutes,
    defaultInterviewDurationMins: body.defaultInterviewDurationMins ?? prev.defaultInterviewDurationMins,
    skillWeight: body.skillWeight ?? prev.skillWeight,
    experienceWeight: body.experienceWeight ?? prev.experienceWeight,
    preferenceWeight: body.preferenceWeight ?? prev.preferenceWeight,
    availabilityWeight: body.availabilityWeight ?? prev.availabilityWeight,
    defaultMeetingPlatform: body.defaultMeetingPlatform || prev.defaultMeetingPlatform,
    sttProvider: body.sttProvider || prev.sttProvider,
    requireRecordingConsent: body.requireRecordingConsent ?? prev.requireRecordingConsent,
    conflictLock: body.conflictLock ?? prev.conflictLock,
    autoReminderHours: body.autoReminderHours ?? prev.autoReminderHours,
  };

  if (next.bufferMinutes < 0 || next.bufferMinutes > 120) {
    res.status(400).json({ error: 'bufferMinutes must be between 0 and 120.' });
    return;
  }
  if (next.skillWeight + next.experienceWeight + next.preferenceWeight + next.availabilityWeight !== 100) {
    res.status(400).json({ error: 'Matching weights must sum to 100%.' });
    return;
  }

  db.prepare(`
    UPDATE scheduling_configurations
    SET buffer_minutes = ?, default_interview_duration_mins = ?,
        skill_weight = ?, experience_weight = ?, preference_weight = ?, availability_weight = ?,
        default_meeting_platform = ?, stt_provider = ?, require_recording_consent = ?,
        conflict_lock = ?, auto_reminder_hours = ?, updated_by = ?, updated_at = ?
  `).run(
    next.bufferMinutes,
    next.defaultInterviewDurationMins,
    next.skillWeight,
    next.experienceWeight,
    next.preferenceWeight,
    next.availabilityWeight,
    next.defaultMeetingPlatform,
    next.sttProvider,
    next.requireRecordingConsent ? 1 : 0,
    next.conflictLock ? 1 : 0,
    next.autoReminderHours,
    req.authUser!.name,
    new Date().toISOString()
  );

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Scheduling Configuration Updated',
    module: 'Settings & RBAC',
    recordReference: 'CFG-DEFAULT',
    previousValue: `Buffer ${prev.bufferMinutes}m`,
    updatedValue: `Buffer ${next.bufferMinutes}m, Weights ${next.skillWeight}/${next.experienceWeight}/${next.preferenceWeight}/${next.availabilityWeight}`,
    details: `Updated scheduling & matching rules`,
  });

  res.json({ config: next });
});

adminRouter.get('/integrations/status', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (_req, res) => {
  res.json({
    meetingPlatforms: getMeetingIntegrationStatuses(),
    sttProviders: getSttProviderStatuses(),
  });
});

adminRouter.get('/skills-master', requireAuth, (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM skills_master WHERE active = 1 ORDER BY name ASC').all() as Array<
    Record<string, unknown>
  >;
  res.json({
    skills: rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: String(r.category),
      proficiencyLevels: JSON.parse(String(r.proficiency_levels_json || '[]')),
      active: Boolean(r.active),
    })),
  });
});

adminRouter.post('/skills-master', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const { name, category } = req.body as { name?: string; category?: string };
  if (!name?.trim()) {
    res.status(400).json({ error: 'Skill name is required.' });
    return;
  }
  const db = getDb();
  const id = generateId('SK');
  try {
    db.prepare('INSERT INTO skills_master (id, name, category, proficiency_levels_json, active) VALUES (?, ?, ?, ?, 1)').run(
      id,
      name.trim(),
      category || 'Backend',
      JSON.stringify(['Beginner', 'Intermediate', 'Advanced', 'Expert'])
    );
    res.status(201).json({ skill: { id, name: name.trim(), category: category || 'Backend', active: true } });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add skill.' });
  }
});

adminRouter.get('/audit-logs', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'FINANCE_AUDITOR'), (req, res) => {
  const db = getDb();
  const moduleFilter = typeof req.query.module === 'string' ? req.query.module : undefined;
  const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined;
  const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined;
  const userFilter = typeof req.query.user === 'string' ? req.query.user : undefined;
  const activityFilter = typeof req.query.activity === 'string' ? req.query.activity : undefined;
  let sql = 'SELECT * FROM audit_logs';
  const where: string[] = [];
  const params: string[] = [];
  if (moduleFilter && moduleFilter !== 'All') {
    where.push('module = ?');
    params.push(moduleFilter);
  }
  if (dateFrom) {
    where.push("substr(timestamp, 1, 10) >= ?");
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push("substr(timestamp, 1, 10) <= ?");
    params.push(dateTo);
  }
  if (userFilter) {
    where.push('user_name LIKE ?');
    params.push(`%${userFilter}%`);
  }
  if (activityFilter) {
    where.push('action LIKE ?');
    params.push(`%${activityFilter}%`);
  }
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  sql += ' ORDER BY timestamp DESC LIMIT 250';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    auditLogs: rows.map((r) => ({
      id: String(r.id),
      userName: String(r.user_name),
      userRole: String(r.user_role),
      action: String(r.action),
      module: String(r.module),
      recordReference: String(r.record_reference),
      previousValue: String(r.previous_value),
      updatedValue: String(r.updated_value),
      details: String(r.details),
      ipAddress: String(r.ip_address),
      timestamp: String(r.timestamp),
    })),
  });
});

adminRouter.get('/notifications', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const rows = db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100').all() as Array<
    Record<string, unknown>
  >;

  const filtered = rows
    .filter((n) => {
      const roles: string[] = JSON.parse(String(n.target_roles_json || '[]'));
      if (n.target_user_id && String(n.target_user_id) !== user.id && !isAdminRole(user.role)) {
        return false;
      }
      return roles.includes(user.role) || (n.target_user_id && String(n.target_user_id) === user.id);
    })
    .map((n) => ({
      id: String(n.id),
      title: String(n.title),
      message: String(n.message),
      category: String(n.category),
      targetRoles: JSON.parse(String(n.target_roles_json || '[]')),
      targetUserId: n.target_user_id ? String(n.target_user_id) : undefined,
      relatedPath: String(n.related_path),
      relatedRecordId: String(n.related_record_id),
      createdAt: String(n.created_at),
      read: Boolean(n.is_read),
      emailSimulatedStatus: String(n.email_status),
    }));

  res.json({ notifications: filtered });
});

adminRouter.post('/notifications/:id/read', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(String(req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/notifications/read-all', requireAuth, (_req, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1').run();
  res.json({ ok: true });
});

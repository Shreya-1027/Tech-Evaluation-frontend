import express from 'express';
import { getDb } from '../db/connection.ts';
import { isAdminRole, requireAuth } from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';

export const calendarRouter = express.Router();

/**
 * Strict Role-Based Calendar API (Section 11.3):
 * - Technical Evaluator: can ONLY access their own calendar. Any request for another evaluatorId returns 403 Forbidden.
 * - Technical Evaluator Admin / Main Admin: can view all evaluators or filter by evaluator, client, status, skillset, availability.
 * - Never includes client-based color coding; always returns clientName text and consistent status-driven event types.
 */
calendarRouter.get('/', requireAuth, (req, res) => {
  const user = req.authUser!;
  const db = getDb();

  const requestedEvaluatorId = typeof req.query.evaluatorId === 'string' ? req.query.evaluatorId : undefined;
  const clientFilter = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;
  const skillFilter = typeof req.query.skill === 'string' ? req.query.skill : undefined;
  const availabilityFilter = typeof req.query.availabilityStatus === 'string' ? req.query.availabilityStatus : undefined;
  const dateFilter = typeof req.query.date === 'string' ? req.query.date : undefined;

  let effectiveEvaluatorId: string | undefined;

  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.status(403).json({ error: 'Evaluator profile not linked to this user.' });
      return;
    }
    if (requestedEvaluatorId && requestedEvaluatorId !== 'All' && requestedEvaluatorId !== user.evaluatorId) {
      recordAudit({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: 'Unauthorized Calendar Access Blocked',
        module: 'Scheduling',
        recordReference: requestedEvaluatorId,
        previousValue: 'Denied',
        updatedValue: '403 Forbidden',
        details: `Evaluator ${user.name} (${user.evaluatorId}) attempted to access calendar of ${requestedEvaluatorId}`,
        ipAddress: req.ip,
      });
      res.status(403).json({
        error: 'Forbidden: Technical Evaluators can only view their own calendar.',
      });
      return;
    }
    effectiveEvaluatorId = user.evaluatorId;
  } else if (isAdminRole(user.role) || user.role === 'RECRUITER') {
    if (requestedEvaluatorId && requestedEvaluatorId !== 'All') {
      effectiveEvaluatorId = requestedEvaluatorId;
    }
  } else {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  let sql = `
    SELECT ce.*, ep.name as evaluator_name, ep.availability_status as evaluator_availability_status,
           ep.timezone as evaluator_timezone, i.applied_position, i.duration_mins, i.required_skills_json,
           c.name as candidate_name
    FROM calendar_events ce
    JOIN evaluator_profiles ep ON ep.id = ce.evaluator_id
    LEFT JOIN interview_schedules i ON i.id = ce.interview_id
    LEFT JOIN candidates c ON c.id = i.candidate_id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (effectiveEvaluatorId) {
    sql += ' AND ce.evaluator_id = ?';
    params.push(effectiveEvaluatorId);
  }
  if (clientFilter && clientFilter !== 'All') {
    sql += ' AND (ce.client_id = ? OR ce.client_name = ?)';
    params.push(clientFilter, clientFilter);
  }
  if (statusFilter && statusFilter !== 'All') {
    sql += ' AND ce.status = ?';
    params.push(statusFilter);
  }
  if (availabilityFilter && availabilityFilter !== 'All') {
    sql += ' AND ep.availability_status = ?';
    params.push(availabilityFilter);
  }
  if (dateFilter) {
    sql += ' AND substr(ce.start_iso, 1, 10) = ?';
    params.push(dateFilter);
  }

  sql += ' ORDER BY ce.start_iso ASC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;

  let events = rows.map((r) => {
    const reqSkills: string[] = r.required_skills_json ? JSON.parse(String(r.required_skills_json)) : [];
    return {
      id: String(r.id),
      interviewId: r.interview_id ? String(r.interview_id) : null,
      evaluatorId: String(r.evaluator_id),
      evaluatorName: String(r.evaluator_name),
      evaluatorAvailabilityStatus: String(r.evaluator_availability_status),
      evaluatorTimezone: String(r.evaluator_timezone),
      clientId: r.client_id ? String(r.client_id) : null,
      clientName: String(r.client_name || ''),
      candidateName: r.candidate_name ? String(r.candidate_name) : null,
      appliedPosition: r.applied_position ? String(r.applied_position) : null,
      durationMins: r.duration_mins ? Number(r.duration_mins) : null,
      requiredSkills: reqSkills,
      title: String(r.title),
      eventType: String(r.event_type),
      start: String(r.start_iso),
      end: String(r.end_iso),
      status: String(r.status),
      meetingPlatform: r.meeting_platform ? String(r.meeting_platform) : null,
      meetingLink: r.meeting_link ? String(r.meeting_link) : null,
    };
  });

  if (skillFilter && skillFilter !== 'All') {
    const needle = skillFilter.toLowerCase();
    events = events.filter(
      (ev) => ev.eventType !== 'interview' || ev.requiredSkills.some((s) => s.toLowerCase().includes(needle))
    );
  }

  // Also include evaluator working-day summaries for scoped evaluators
  const evalSql = effectiveEvaluatorId
    ? 'SELECT id, name, availability_status, working_days_json, working_hours_start, working_hours_end, timezone FROM evaluator_profiles WHERE id = ?'
    : 'SELECT id, name, availability_status, working_days_json, working_hours_start, working_hours_end, timezone FROM evaluator_profiles ORDER BY name ASC';

  const evalRows = (effectiveEvaluatorId
    ? db.prepare(evalSql).all(effectiveEvaluatorId)
    : db.prepare(evalSql).all()) as Array<Record<string, unknown>>;

  res.json({
    scope: user.role === 'EVALUATOR' ? 'self' : 'admin',
    evaluatorId: effectiveEvaluatorId || null,
    events,
    evaluators: evalRows.map((e) => ({
      id: String(e.id),
      name: String(e.name),
      availabilityStatus: String(e.availability_status),
      workingDays: JSON.parse(String(e.working_days_json || '[]')),
      workingHoursStart: String(e.working_hours_start),
      workingHoursEnd: String(e.working_hours_end),
      timezone: String(e.timezone),
    })),
  });
});

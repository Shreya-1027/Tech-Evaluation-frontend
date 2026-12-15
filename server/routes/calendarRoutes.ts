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
           i.instructions, i.meeting_link as interview_meeting_link, i.recruiter_invite_link,
           i.invite_sent_by, i.invite_forwarded_by, i.invite_forwarded_at,
           i.completion_outcome, i.candidate_decision, i.incomplete_reason,
           c.id as candidate_id, c.name as candidate_name, c.email as candidate_email, c.phone as candidate_phone,
           c.job_description, c.resume_name, c.resume_text, c.recruiter_name,
           c.recruiter_invite_link as cand_recruiter_invite_link,
           mi.join_url as mi_join_url
    FROM calendar_events ce
    JOIN evaluator_profiles ep ON ep.id = ce.evaluator_id
    LEFT JOIN interview_schedules i ON i.id = ce.interview_id
    LEFT JOIN candidates c ON c.id = i.candidate_id
    LEFT JOIN meeting_integrations mi ON mi.interview_id = i.id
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

  // Load latest swap requests indexed by interviewId
  const swapByInterview = new Map<string, Record<string, unknown>>();
  const interviewIds = Array.from(new Set(rows.map((r) => (r.interview_id ? String(r.interview_id) : '')).filter(Boolean)));
  if (interviewIds.length > 0) {
    const swapRows = db
      .prepare(
        `SELECT * FROM evaluator_swap_requests WHERE interview_id IN (${interviewIds.map(() => '?').join(',')}) ORDER BY created_at ASC`
      )
      .all(...interviewIds) as Array<Record<string, unknown>>;
    for (const sr of swapRows) {
      swapByInterview.set(String(sr.interview_id), sr);
    }
  }

  let events = rows.map((r) => {
    const reqSkills: string[] = r.required_skills_json ? JSON.parse(String(r.required_skills_json)) : [];
    const interviewId = r.interview_id ? String(r.interview_id) : null;
    const swapRow = interviewId ? swapByInterview.get(interviewId) : undefined;
    const effectiveMeetingLink =
      (r.meeting_link ? String(r.meeting_link) : null) ||
      (r.interview_meeting_link ? String(r.interview_meeting_link) : null) ||
      (r.mi_join_url ? String(r.mi_join_url) : null) ||
      (r.recruiter_invite_link ? String(r.recruiter_invite_link) : null) ||
      (r.cand_recruiter_invite_link ? String(r.cand_recruiter_invite_link) : null) ||
      null;

    return {
      id: String(r.id),
      interviewId,
      evaluatorId: String(r.evaluator_id),
      evaluatorName: String(r.evaluator_name),
      evaluatorAvailabilityStatus: String(r.evaluator_availability_status),
      evaluatorTimezone: String(r.evaluator_timezone),
      clientId: r.client_id ? String(r.client_id) : null,
      clientName: String(r.client_name || ''),
      candidateId: r.candidate_id ? String(r.candidate_id) : null,
      candidateName: r.candidate_name ? String(r.candidate_name) : null,
      candidateEmail: r.candidate_email ? String(r.candidate_email) : null,
      candidatePhone: r.candidate_phone ? String(r.candidate_phone) : null,
      appliedPosition: r.applied_position ? String(r.applied_position) : null,
      durationMins: r.duration_mins ? Number(r.duration_mins) : null,
      requiredSkills: reqSkills,
      jobDescription: r.job_description ? String(r.job_description) : '',
      resumeName: r.resume_name ? String(r.resume_name) : '',
      resumeText: r.resume_text ? String(r.resume_text) : '',
      instructions: r.instructions ? String(r.instructions) : '',
      title: String(r.title),
      eventType: String(r.event_type),
      start: String(r.start_iso),
      end: String(r.end_iso),
      status: String(r.status),
      meetingPlatform: r.meeting_platform ? String(r.meeting_platform) : null,
      meetingLink: effectiveMeetingLink,
      recruiterInviteLink:
        (r.recruiter_invite_link ? String(r.recruiter_invite_link) : null) ||
        (r.cand_recruiter_invite_link ? String(r.cand_recruiter_invite_link) : null) ||
        null,
      inviteSentBy: r.invite_sent_by ? String(r.invite_sent_by) : r.recruiter_name ? String(r.recruiter_name) : null,
      inviteForwardedBy: r.invite_forwarded_by ? String(r.invite_forwarded_by) : null,
      completionOutcome: r.completion_outcome ? String(r.completion_outcome) : null,
      candidateDecision: r.candidate_decision ? String(r.candidate_decision) : null,
      incompleteReason: r.incomplete_reason ? String(r.incomplete_reason) : null,
      swapRequest: swapRow
        ? {
            id: String(swapRow.id),
            reason: String(swapRow.reason),
            status: String(swapRow.status),
            createdAt: String(swapRow.created_at),
          }
        : null,
    };
  });

  if (skillFilter && skillFilter !== 'All') {
    const needle = skillFilter.toLowerCase();
    events = events.filter(
      (ev) => ev.eventType !== 'interview' || ev.requiredSkills.some((s) => s.toLowerCase().includes(needle))
    );
  }

  // Also include evaluator working-day summaries for scoped evaluators (live-synced with Main Admin Shift Master)
  const evalSql = effectiveEvaluatorId
    ? `SELECT ep.id, ep.name, ep.availability_status, ep.working_days_json, ep.working_hours_start, ep.working_hours_end,
              ep.shift_id, ep.shift_name, ep.break_times_json, ep.timezone,
              ws.name as ws_name, ws.working_days_json as ws_working_days_json,
              ws.start_time as ws_start_time, ws.end_time as ws_end_time, ws.break_times_json as ws_break_times_json
       FROM evaluator_profiles ep
       LEFT JOIN working_shifts ws ON ws.id = ep.shift_id
       WHERE ep.id = ?`
    : `SELECT ep.id, ep.name, ep.availability_status, ep.working_days_json, ep.working_hours_start, ep.working_hours_end,
              ep.shift_id, ep.shift_name, ep.break_times_json, ep.timezone,
              ws.name as ws_name, ws.working_days_json as ws_working_days_json,
              ws.start_time as ws_start_time, ws.end_time as ws_end_time, ws.break_times_json as ws_break_times_json
       FROM evaluator_profiles ep
       LEFT JOIN working_shifts ws ON ws.id = ep.shift_id
       ORDER BY ep.name ASC`;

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
      workingDays: JSON.parse(String(e.ws_working_days_json || e.working_days_json || '[]')),
      workingHoursStart: String(e.ws_start_time || e.working_hours_start),
      workingHoursEnd: String(e.ws_end_time || e.working_hours_end),
      shiftId: e.shift_id ? String(e.shift_id) : null,
      shiftName: String(e.ws_name || e.shift_name || 'Day Shift (IST Standard)'),
      breakTimes: JSON.parse(String(e.ws_break_times_json || e.break_times_json || '[]')),
      timezone: String(e.timezone),
    })),
  });
});

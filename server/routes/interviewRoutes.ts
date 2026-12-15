import express from 'express';
import { getDb } from '../db/connection.ts';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.ts';
import { createNotification, recordAudit } from '../services/auditService.ts';
import { isValidHttpsUrl, MeetingPlatform, upsertMeetingIntegrationRecord } from '../services/meetingService.ts';
import { assignAndScheduleInterview, cancelInterviewAndReleaseSlot, validateEvaluatorSlot } from '../services/schedulingService.ts';
import { generateId } from '../utils/crypto.ts';

export const interviewRouter = express.Router();

function ensureInterviewTranscript(interviewId: string, status: 'Pending' | 'In Progress' | 'Finalized' = 'Pending') {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM interview_transcripts WHERE interview_id = ?').get(interviewId) as
    | { id: string }
    | undefined;
  if (existing) {
    const now = new Date().toISOString();
    db.prepare('UPDATE interview_transcripts SET status = ?, updated_at = ? WHERE interview_id = ?').run(status, now, interviewId);
    return;
  }

  const meta = db
    .prepare(
      `SELECT i.candidate_id, i.evaluator_id
       FROM interview_schedules i
       WHERE i.id = ?`
    )
    .get(interviewId) as { candidate_id: string; evaluator_id: string | null } | undefined;
  if (!meta) return;

  const config = db.prepare('SELECT stt_provider FROM scheduling_configurations LIMIT 1').get() as
    | { stt_provider: string }
    | undefined;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO interview_transcripts (
      id, interview_id, candidate_id, evaluator_id, provider, status,
      consent_obtained, consent_timestamp, raw_utterances_json, summary_notes,
      edit_history_json, created_at, updated_at, finalized_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, NULL, '[]', '', '[]', ?, ?, NULL)
  `).run(
    generateId('TR'),
    interviewId,
    meta.candidate_id,
    meta.evaluator_id,
    config?.stt_provider || 'diarized-engine',
    status,
    now,
    now
  );
}

function hydrateInterview(interviewId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT i.*, c.name as candidate_name, c.email as candidate_email, c.phone as candidate_phone,
              c.resume_name, c.resume_text, c.job_description, c.department, c.market,
              c.recruiter_name, c.recruiter_invite_link as candidate_recruiter_invite_link,
              cl.name as client_name, cl.industry as client_industry,
              ep.name as evaluator_name, ep.employee_id as evaluator_employee_id, ep.timezone as evaluator_timezone,
              mi.provider_status as meeting_provider_status, mi.error_message as meeting_error_message,
              mi.is_manual_fallback as meeting_manual_fallback, mi.join_url as mi_join_url,
              t.id as transcript_id, t.status as transcript_status
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       JOIN clients cl ON cl.id = i.client_id
       LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
       LEFT JOIN meeting_integrations mi ON mi.interview_id = i.id
       LEFT JOIN interview_transcripts t ON t.interview_id = i.id
       WHERE i.id = ?`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const swapRow = db
    .prepare(
      `SELECT id, reason, status, admin_notes, resolved_by, resolved_at, created_at
       FROM evaluator_swap_requests
       WHERE interview_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  const effectiveMeetingLink =
    (row.meeting_link ? String(row.meeting_link) : null) ||
    (row.mi_join_url ? String(row.mi_join_url) : null) ||
    (row.recruiter_invite_link ? String(row.recruiter_invite_link) : null) ||
    (row.candidate_recruiter_invite_link ? String(row.candidate_recruiter_invite_link) : null) ||
    null;

  return {
    id: String(row.id),
    candidateId: String(row.candidate_id),
    candidateName: String(row.candidate_name),
    candidateEmail: String(row.candidate_email),
    candidatePhone: String(row.candidate_phone || ''),
    resumeName: String(row.resume_name || ''),
    resumeUrl: row.resume_url ? String(row.resume_url) : null,
    resumeText: String(row.resume_text || ''),
    jobDescription: String(row.job_description || ''),
    department: String(row.department || ''),
    market: String(row.market || 'Domestic'),
    evaluatorId: row.evaluator_id ? String(row.evaluator_id) : null,
    evaluatorName: row.evaluator_name ? String(row.evaluator_name) : null,
    evaluatorEmployeeId: row.evaluator_employee_id ? String(row.evaluator_employee_id) : null,
    clientId: String(row.client_id),
    clientName: String(row.client_name),
    clientIndustry: String(row.client_industry || ''),
    appliedPosition: String(row.applied_position),
    requiredSkills: JSON.parse(String(row.required_skills_json || '[]')),
    requiredExperienceYears: Number(row.required_experience_years),
    durationMins: Number(row.duration_mins),
    scheduledStart: row.scheduled_start ? String(row.scheduled_start) : null,
    scheduledEnd: row.scheduled_end ? String(row.scheduled_end) : null,
    bufferMins: Number(row.buffer_mins),
    bufferEnd: row.buffer_end ? String(row.buffer_end) : null,
    timezone: String(row.timezone),
    meetingPlatform: row.meeting_platform ? (String(row.meeting_platform) as MeetingPlatform) : null,
    meetingLink: effectiveMeetingLink,
    recruiterInviteLink:
      (row.recruiter_invite_link ? String(row.recruiter_invite_link) : null) ||
      (row.candidate_recruiter_invite_link ? String(row.candidate_recruiter_invite_link) : null) ||
      null,
    inviteSentBy: row.invite_sent_by ? String(row.invite_sent_by) : row.recruiter_name ? String(row.recruiter_name) : null,
    inviteForwardedBy: row.invite_forwarded_by ? String(row.invite_forwarded_by) : null,
    inviteForwardedAt: row.invite_forwarded_at ? String(row.invite_forwarded_at) : null,
    swapRequest: swapRow
      ? {
          id: String(swapRow.id),
          reason: String(swapRow.reason),
          status: String(swapRow.status),
          adminNotes: swapRow.admin_notes ? String(swapRow.admin_notes) : null,
          resolvedBy: swapRow.resolved_by ? String(swapRow.resolved_by) : null,
          resolvedAt: swapRow.resolved_at ? String(swapRow.resolved_at) : null,
          createdAt: String(swapRow.created_at),
        }
      : null,
    meetingProviderStatus: row.meeting_provider_status ? String(row.meeting_provider_status) : null,
    meetingErrorMessage: row.meeting_error_message ? String(row.meeting_error_message) : null,
    meetingManualFallback: Boolean(row.meeting_manual_fallback),
    status: String(row.status),
    instructions: String(row.instructions || ''),
    notes: String(row.notes || ''),
    cancellationReason: row.cancellation_reason ? String(row.cancellation_reason) : null,
    priority: String(row.priority),
    workflowStepIndex: Number(row.workflow_step_index),
    requestedAt: String(row.requested_at),
    startedAt: row.started_at ? String(row.started_at) : null,
    completedAt: row.completed_at ? String(row.completed_at) : null,
    completionOutcome: row.completion_outcome ? String(row.completion_outcome) : null,
    candidateDecision: row.candidate_decision ? String(row.candidate_decision) : null,
    incompleteReason: row.incomplete_reason ? String(row.incomplete_reason) : null,
    transcriptId: row.transcript_id ? String(row.transcript_id) : null,
    transcriptStatus: row.transcript_status ? String(row.transcript_status) : null,
  };
}

interviewRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const platform = typeof req.query.platform === 'string' ? req.query.platform : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : undefined;

  let sql = 'SELECT id FROM interview_schedules WHERE 1=1';
  const params: string[] = [];

  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.json({ interviews: [] });
      return;
    }
    sql += ' AND evaluator_id = ?';
    params.push(user.evaluatorId);
  } else if (!isAdminRole(user.role) && user.role !== 'RECRUITER') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  if (platform && platform !== 'All') {
    sql += ' AND meeting_platform = ?';
    params.push(platform);
  }
  if (status && status !== 'All') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (clientId && clientId !== 'All') {
    sql += ' AND client_id = ?';
    params.push(clientId);
  }

  sql += ' ORDER BY COALESCE(scheduled_start, requested_at) DESC';
  const rows = db.prepare(sql).all(...params) as Array<{ id: string }>;
  const interviews = rows.map((r) => hydrateInterview(r.id)).filter(Boolean);
  res.json({ interviews });
});

interviewRouter.get('/swap-requests', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;

  let sql = `
    SELECT sr.*, i.applied_position, i.scheduled_start, c.name as candidate_name,
           cl.name as client_name, ep.name as evaluator_name
    FROM evaluator_swap_requests sr
    JOIN interview_schedules i ON i.id = sr.interview_id
    JOIN candidates c ON c.id = sr.candidate_id
    JOIN clients cl ON cl.id = i.client_id
    LEFT JOIN evaluator_profiles ep ON ep.id = sr.requested_by_evaluator_id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.json({ swapRequests: [] });
      return;
    }
    sql += ' AND sr.requested_by_evaluator_id = ?';
    params.push(user.evaluatorId);
  } else if (!isAdminRole(user.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  sql += ' ORDER BY sr.created_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
  res.json({
    swapRequests: rows.map((r) => ({
      id: String(r.id),
      interviewId: String(r.interview_id),
      candidateId: String(r.candidate_id),
      candidateName: String(r.candidate_name),
      appliedPosition: String(r.applied_position),
      clientName: String(r.client_name),
      scheduledStart: r.scheduled_start ? String(r.scheduled_start) : null,
      requestedByEvaluatorId: String(r.requested_by_evaluator_id),
      requestedByEvaluatorName: r.evaluator_name ? String(r.evaluator_name) : '',
      reason: String(r.reason),
      status: String(r.status),
      adminNotes: r.admin_notes ? String(r.admin_notes) : null,
      resolvedBy: r.resolved_by ? String(r.resolved_by) : null,
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
      createdAt: String(r.created_at),
    })),
  });
});

interviewRouter.get('/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const interview = hydrateInterview(id);
  if (!interview) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const user = req.authUser!;
  if (user.role === 'EVALUATOR' && interview.evaluatorId !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden: you can only access interviews assigned to you.' });
    return;
  }
  res.json({ interview });
});

interviewRouter.post('/validate-slot', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const { evaluatorId, startIso, endIso, ignoreInterviewId, allowUnavailableOverride } = req.body as {
    evaluatorId?: string;
    startIso?: string;
    endIso?: string;
    ignoreInterviewId?: string;
    allowUnavailableOverride?: boolean;
  };

  if (!evaluatorId || !startIso || !endIso) {
    res.status(400).json({ error: 'evaluatorId, startIso, and endIso are required.' });
    return;
  }

  const check = validateEvaluatorSlot({
    evaluatorId,
    startIso,
    endIso,
    ignoreInterviewId,
    allowUnavailableOverride,
  });
  res.json(check);
});

interviewRouter.post('/:id/assign', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), async (req, res) => {
  const interviewId = String(req.params.id);
  const body = req.body as {
    evaluatorId?: string;
    startIso?: string;
    endIso?: string;
    timezone?: string;
    meetingPlatform?: MeetingPlatform;
    manualMeetingLink?: string;
    isManualOverride?: boolean;
    overrideReason?: string;
    recommendationScore?: number;
    allowUnavailableOverride?: boolean;
    skipWorkingHoursCheck?: boolean;
  };

  if (!body.evaluatorId || !body.startIso || !body.endIso) {
    res.status(400).json({ error: 'evaluatorId, startIso, and endIso are required.' });
    return;
  }

  const platform: MeetingPlatform = body.meetingPlatform || 'Zoom';
  if (!['Zoom', 'Microsoft Teams', 'Google Meet'].includes(platform)) {
    res.status(400).json({ error: 'meetingPlatform must be Zoom, Microsoft Teams, or Google Meet.' });
    return;
  }

  const result = await assignAndScheduleInterview({
    interviewId,
    evaluatorId: body.evaluatorId,
    startIso: body.startIso,
    endIso: body.endIso,
    timezone: body.timezone || 'UTC',
    meetingPlatform: platform,
    manualMeetingLink: body.manualMeetingLink,
    isManualOverride: body.isManualOverride,
    overrideReason: body.overrideReason,
    recommendationScore: body.recommendationScore ?? null,
    actor: {
      id: req.authUser!.id,
      name: req.authUser!.name,
      role: req.authUser!.role,
    },
    allowUnavailableOverride: body.allowUnavailableOverride,
    skipWorkingHoursCheck: body.skipWorkingHoursCheck,
  });

  if (!result.ok) {
    res.status(result.statusCode).json({ error: result.error });
    return;
  }

  res.json({
    interview: hydrateInterview(interviewId),
    meetingIntegration: result.meetingIntegration,
  });
});

interviewRouter.put('/:id/meeting-link', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const interviewId = String(req.params.id);
  const { meetingLink, meetingPlatform } = req.body as {
    meetingLink?: string;
    meetingPlatform?: MeetingPlatform;
  };

  if (!meetingLink?.trim() || !isValidHttpsUrl(meetingLink)) {
    res.status(400).json({ error: 'A valid http/https meeting URL is required.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT id, meeting_platform, meeting_link FROM interview_schedules WHERE id = ?').get(interviewId) as
    | { id: string; meeting_platform: string | null; meeting_link: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }

  const platform = meetingPlatform || (existing.meeting_platform as MeetingPlatform) || 'Zoom';
  const now = new Date().toISOString();

  db.prepare('UPDATE interview_schedules SET meeting_platform = ?, meeting_link = ?, updated_at = ? WHERE id = ?').run(
    platform,
    meetingLink.trim(),
    now,
    interviewId
  );
  db.prepare('UPDATE calendar_events SET meeting_platform = ?, meeting_link = ?, updated_at = ? WHERE interview_id = ? AND event_type = ?').run(
    platform,
    meetingLink.trim(),
    now,
    interviewId,
    'interview'
  );

  upsertMeetingIntegrationRecord({
    interviewId,
    createdBy: req.authUser!.name,
    result: {
      platform,
      providerStatus: 'Manual Fallback',
      externalMeetingId: null,
      joinUrl: meetingLink.trim(),
      hostUrl: meetingLink.trim(),
      passcode: null,
      isManualFallback: true,
      errorMessage: null,
    },
  });

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Manual Meeting Link Saved',
    module: 'Scheduling',
    recordReference: interviewId,
    previousValue: existing.meeting_link || 'None',
    updatedValue: meetingLink.trim(),
    details: `Admin saved manual fallback meeting link (${platform}) for interview ${interviewId}`,
  });

  res.json({ interview: hydrateInterview(interviewId) });
});

interviewRouter.post('/:id/start', requireAuth, requireRole('MAIN_ADMIN', 'EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM interview_schedules WHERE id = ?').get(interviewId) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const user = req.authUser!;
  if (user.role === 'EVALUATOR' && String(existing.evaluator_id) !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE interview_schedules
     SET status = 'In Progress', started_at = COALESCE(started_at, ?), workflow_step_index = 5, updated_at = ?
     WHERE id = ?`
  ).run(now, now, interviewId);
  db.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(
    'In Progress',
    now,
    String(existing.candidate_id)
  );
  db.prepare("UPDATE calendar_events SET status = 'In Progress', updated_at = ? WHERE interview_id = ? AND event_type = 'interview'").run(
    now,
    interviewId
  );
  db.prepare("UPDATE interview_transcripts SET status = 'In Progress', updated_at = ? WHERE interview_id = ? AND status = 'Pending'").run(
    now,
    interviewId
  );
  ensureInterviewTranscript(interviewId, 'In Progress');

  res.json({ interview: hydrateInterview(interviewId) });
});

interviewRouter.post('/:id/complete', requireAuth, requireRole('MAIN_ADMIN', 'EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const { notes, finalizeTranscript, completionOutcome, candidateDecision, incompleteReason } = req.body as {
    notes?: string;
    finalizeTranscript?: boolean;
    completionOutcome?: 'Completed Successfully' | 'Incomplete';
    candidateDecision?: 'Selected' | 'Rejected';
    incompleteReason?: string;
  };
  const db = getDb();
  const existing = db
    .prepare(
      `SELECT i.*, c.name as candidate_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       WHERE i.id = ?`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const user = req.authUser!;
  if (user.role === 'EVALUATOR' && String(existing.evaluator_id) !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const outcome = completionOutcome === 'Incomplete' ? 'Incomplete' : 'Completed Successfully';
  if (outcome === 'Incomplete' && !incompleteReason?.trim()) {
    res.status(400).json({ error: 'Please specify a reason when marking the interview as Incomplete.' });
    return;
  }
  if (outcome === 'Completed Successfully' && candidateDecision && !['Selected', 'Rejected'].includes(candidateDecision)) {
    res.status(400).json({ error: 'candidateDecision must be Selected or Rejected.' });
    return;
  }
  const cleanReason = outcome === 'Incomplete' ? incompleteReason!.trim() : null;
  const cleanDecision = outcome === 'Completed Successfully' && candidateDecision ? candidateDecision : null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE interview_schedules
     SET status = 'Completed',
         notes = COALESCE(?, notes),
         completed_at = ?,
         completion_outcome = ?,
         candidate_decision = ?,
         incomplete_reason = ?,
         workflow_step_index = 12,
         updated_at = ?
     WHERE id = ?`
  ).run(notes ?? null, now, outcome, cleanDecision, cleanReason, now, interviewId);

  db.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(
    'Completed',
    now,
    String(existing.candidate_id)
  );
  db.prepare("UPDATE calendar_events SET status = 'Completed', updated_at = ? WHERE interview_id = ? AND event_type = 'interview'").run(
    now,
    interviewId
  );

  if (finalizeTranscript) {
    ensureInterviewTranscript(interviewId, 'Finalized');
    db.prepare("UPDATE interview_transcripts SET status = 'Finalized', finalized_at = ?, updated_at = ? WHERE interview_id = ?").run(
      now,
      now,
      interviewId
    );
  }

  createNotification({
    title: outcome === 'Incomplete' ? 'Interview Marked Incomplete' : 'Interview Completed',
    message:
      outcome === 'Incomplete'
        ? `${user.name} marked the interview for ${String(existing.candidate_name)} (${interviewId}) as Incomplete. Reason: ${cleanReason}`
        : `${user.name} completed the technical interview for ${String(existing.candidate_name)} (${interviewId}).`,
    category: 'Feedback',
    targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
    relatedPath: '/interviews',
    relatedRecordId: interviewId,
  });

  recordAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: outcome === 'Incomplete' ? 'Interview Marked Incomplete' : 'Interview Completed',
    module: 'Evaluations',
    recordReference: interviewId,
    previousValue: String(existing.status),
    updatedValue:
      outcome === 'Incomplete'
        ? `Completed (Incomplete: ${cleanReason})`
        : cleanDecision
        ? `Completed Successfully (${cleanDecision})`
        : 'Completed Successfully',
    details:
      outcome === 'Incomplete'
        ? `Marked interview ${interviewId} for ${String(existing.candidate_name)} as Incomplete (${cleanReason})`
        : `Completed interview ${interviewId} for ${String(existing.candidate_name)} successfully${cleanDecision ? ` — Decision: ${cleanDecision}` : ''}`,
  });

  res.json({ interview: hydrateInterview(interviewId) });
});

interviewRouter.post('/:id/incomplete', requireAuth, requireRole('MAIN_ADMIN', 'EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const body = req.body as { reason?: string; remarks?: string };
  const allowedReasons = [
    'Candidate did not join the meeting',
    'Candidate did not answer the call',
    'Evaluator waited, but candidate did not join',
    'Candidate was unavailable',
    'Interview was interrupted or could not be completed',
    'Other',
  ];
  if (!body.reason || !allowedReasons.includes(body.reason)) {
    res.status(400).json({ error: 'A valid incomplete interview reason is required.' });
    return;
  }
  if (body.reason === 'Other' && !body.remarks?.trim()) {
    res.status(400).json({ error: 'Remarks are mandatory when the reason is Other.' });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM interview_schedules WHERE id=?').get(interviewId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  if (req.authUser!.role === 'EVALUATOR' && String(existing.evaluator_id) !== req.authUser!.evaluatorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE interview_schedules
    SET status='Cancelled', cancellation_reason=?, incomplete_reason=?, incomplete_remarks=?, updated_at=?
    WHERE id=?
  `).run(
    body.reason,
    body.reason,
    body.remarks?.trim() || '',
    now,
    interviewId
  );
  db.prepare("UPDATE calendar_events SET status='Cancelled', updated_at=? WHERE interview_id=?").run(now, interviewId);
  db.prepare('UPDATE candidates SET evaluation_status=?, updated_at=? WHERE id=?')
    .run('Incomplete', now, String(existing.candidate_id));
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Interview Marked Incomplete',
    module: 'Evaluations',
    recordReference: interviewId,
    previousValue: String(existing.status),
    updatedValue: 'Incomplete',
    details: body.remarks?.trim() ? `${body.reason}: ${body.remarks.trim()}` : body.reason,
  });
  res.json({ interview: hydrateInterview(interviewId) });
});

interviewRouter.patch('/:id/notes', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const { notes } = req.body as { notes?: string };
  const db = getDb();
  const existing = db.prepare('SELECT evaluator_id FROM interview_schedules WHERE id = ?').get(interviewId) as
    | { evaluator_id: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const user = req.authUser!;
  if (user.role === 'EVALUATOR' && existing.evaluator_id !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  db.prepare('UPDATE interview_schedules SET notes = ?, updated_at = ? WHERE id = ?').run(
    notes || '',
    new Date().toISOString(),
    interviewId
  );
  res.json({ interview: hydrateInterview(interviewId) });
});

interviewRouter.post('/:id/cancel', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const interviewId = String(req.params.id);
  const { reason } = req.body as { reason?: string };
  if (!reason?.trim()) {
    res.status(400).json({ error: 'Cancellation reason is required.' });
    return;
  }
  const resCancel = cancelInterviewAndReleaseSlot({
    interviewId,
    reason: reason.trim(),
    actor: {
      id: req.authUser!.id,
      name: req.authUser!.name,
      role: req.authUser!.role,
    },
  });
  if (!resCancel.ok) {
    res.status(resCancel.statusCode).json({ error: resCancel.error });
    return;
  }
  res.json({ interview: hydrateInterview(interviewId) });
});

// Create standalone interview request for existing candidate
interviewRouter.post('/', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), async (req, res) => {
  const { candidateId, instructions, priority, durationMins, scheduledStart, scheduledEnd, evaluatorId, timezone, meetingLink } = req.body as {
    candidateId?: string;
    instructions?: string;
    priority?: 'Standard' | 'Priority' | 'Urgent';
    durationMins?: number;
    scheduledStart?: string;
    scheduledEnd?: string;
    evaluatorId?: string;
    timezone?: string;
    meetingLink?: string;
  };
  if (!candidateId) {
    res.status(400).json({ error: 'candidateId is required.' });
    return;
  }
  if (evaluatorId && (!scheduledStart || !scheduledEnd || !timezone)) {
    res.status(400).json({ error: 'Evaluator slot booking requires start, end, and timezone.' });
    return;
  }
  if (evaluatorId && (!Number.isFinite(new Date(scheduledStart!).getTime()) || !Number.isFinite(new Date(scheduledEnd!).getTime()) || new Date(scheduledEnd!).getTime() - new Date(scheduledStart!).getTime() !== 60 * 60 * 1000)) {
    res.status(400).json({ error: 'Evaluator availability bookings must be exactly 60 minutes.' });
    return;
  }
  const db = getDb();
  const cand = db.prepare('SELECT * FROM candidates WHERE id = ?').get(candidateId) as Record<string, unknown> | undefined;
  if (!cand) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }
  const activeRequest = db.prepare(`
    SELECT id FROM interview_schedules
    WHERE candidate_id = ? AND status NOT IN ('Cancelled', 'Completed', 'Report Generated', 'Approved')
    ORDER BY requested_at DESC
    LIMIT 1
  `).get(candidateId) as { id: string } | undefined;
  if (activeRequest) {
    if (evaluatorId) {
      res.status(409).json({ error: 'An active evaluation request already exists for this candidate. Refresh requests before selecting another slot.' });
      return;
    }
    res.status(201).json({ interview: hydrateInterview(activeRequest.id) });
    return;
  }
  const skills = db
    .prepare('SELECT skill_name FROM candidate_required_skillsets WHERE candidate_id = ?')
    .all(candidateId) as Array<{ skill_name: string }>;

  const intId = generateId('INT');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO interview_schedules (
      id, candidate_id, evaluator_id, client_id, applied_position, required_skills_json,
      required_experience_years, duration_mins, scheduled_start, timezone, meeting_link, status, instructions, priority,
      workflow_step_index, requested_at, updated_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 'Evaluation Requested', ?, ?, 1, ?, ?)
  `).run(
    intId,
    candidateId,
    String(cand.client_id),
    String(cand.applied_position),
    JSON.stringify(skills.map((s) => s.skill_name)),
    Number(cand.required_experience_years),
    durationMins || Number(cand.interview_duration_mins) || 60,
    scheduledStart || null,
    timezone || (String(cand.market) === 'US' ? 'America/New_York' : String(cand.market) === 'UK' ? 'Europe/London' : 'Asia/Kolkata'),
    meetingLink || null,
    instructions || `Technical interview for ${String(cand.applied_position)}`,
    priority || 'Standard',
    now,
    now
  );
  db.prepare("UPDATE candidates SET evaluation_status = 'Evaluation Requested', updated_at = ? WHERE id = ?").run(now, candidateId);
  if (evaluatorId) {
    try {
      const result = await assignAndScheduleInterview({
        interviewId: intId,
        evaluatorId,
        startIso: scheduledStart!,
        endIso: scheduledEnd!,
        timezone: timezone!,
        meetingPlatform: 'Zoom',
        manualMeetingLink: meetingLink,
        actor: { id: req.authUser!.id, name: req.authUser!.name, role: req.authUser!.role },
        // Recruiter slot choices come from the shift-aware availability grid. Legacy
        // evaluator_availability is stored in profile time, which may differ from the shift zone.
        skipWorkingHoursCheck: true,
      });
      if (!result.ok) {
        db.prepare('DELETE FROM interview_schedules WHERE id = ?').run(intId);
        db.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(String(cand.evaluation_status || 'Draft'), new Date().toISOString(), candidateId);
        res.status(result.statusCode).json({ error: result.error || 'Could not reserve the selected evaluator slot.' });
        return;
      }
    } catch (error) {
      db.prepare('DELETE FROM interview_schedules WHERE id = ?').run(intId);
      db.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(String(cand.evaluation_status || 'Draft'), new Date().toISOString(), candidateId);
      res.status(502).json({ error: error instanceof Error ? error.message : 'Could not reserve the selected evaluator slot.' });
      return;
    }
  }
  ensureInterviewTranscript(intId, 'Pending');

  res.status(201).json({ interview: hydrateInterview(intId) });
});

// Evaluator requests Tech Evaluator Admin to swap evaluator for an assigned interview
interviewRouter.post('/:id/request-swap', requireAuth, requireRole('EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const { reason } = req.body as { reason?: string };
  if (!reason?.trim()) {
    res.status(400).json({ error: 'Please provide a reason for requesting an evaluator swap.' });
    return;
  }

  const user = req.authUser!;
  if (!user.evaluatorId) {
    res.status(403).json({ error: 'Evaluator profile not linked to your account.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT i.*, c.name as candidate_name, cl.name as client_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       JOIN clients cl ON cl.id = i.client_id
       WHERE i.id = ?`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  if (String(row.evaluator_id || '') !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden: you can only request a swap for your own assigned interviews.' });
    return;
  }
  if (['Completed', 'Cancelled'].includes(String(row.status))) {
    res.status(400).json({ error: `Cannot request swap for an interview that is already ${String(row.status)}.` });
    return;
  }

  const existingPending = db
    .prepare(
      `SELECT id FROM evaluator_swap_requests
       WHERE interview_id = ? AND requested_by_evaluator_id = ? AND status = 'Pending Admin Review'`
    )
    .get(interviewId, user.evaluatorId) as { id: string } | undefined;

  if (existingPending) {
    res.status(409).json({ error: 'An evaluator swap request is already pending review by the Tech Evaluator Admin.' });
    return;
  }

  const reqId = generateId('SWP');
  const now = new Date().toISOString();
  const cleanReason = reason.trim();

  db.prepare(`
    INSERT INTO evaluator_swap_requests (
      id, interview_id, candidate_id, requested_by_evaluator_id, requested_by_user_id,
      reason, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'Pending Admin Review', ?, ?)
  `).run(reqId, interviewId, String(row.candidate_id), user.evaluatorId, user.id, cleanReason, now, now);

  createNotification({
    title: 'Evaluator Swap Requested',
    message: `${user.name} requested to swap evaluator for ${String(row.candidate_name)} (${String(row.client_name)} — ${String(row.applied_position)}). Reason: ${cleanReason}`,
    category: 'Assignment',
    targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
    relatedPath: '/assignments',
    relatedRecordId: interviewId,
  });

  recordAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'Evaluator Swap Requested',
    module: 'Scheduling',
    recordReference: interviewId,
    previousValue: user.name,
    updatedValue: 'Pending Admin Review',
    details: `Evaluator ${user.name} requested Tech Evaluator Admin to swap evaluator for ${String(row.candidate_name)} (${String(row.client_name)}). Reason: ${cleanReason}`,
  });

  res.status(201).json({
    interview: hydrateInterview(interviewId),
    swapRequest: {
      id: reqId,
      interviewId,
      reason: cleanReason,
      status: 'Pending Admin Review',
      createdAt: now,
    },
  });
});

// Evaluator requests Tech Evaluator Admin to reschedule an incomplete interview
interviewRouter.post('/:id/request-reschedule', requireAuth, requireRole('EVALUATOR'), (req, res) => {
  const interviewId = String(req.params.id);
  const { reason } = req.body as { reason?: string };
  const user = req.authUser!;
  if (!user.evaluatorId) {
    res.status(403).json({ error: 'Evaluator profile not linked to your account.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT i.*, c.name as candidate_name, cl.name as client_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       JOIN clients cl ON cl.id = i.client_id
       WHERE i.id = ?`
    )
    .get(interviewId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  if (String(row.evaluator_id || '') !== user.evaluatorId) {
    res.status(403).json({ error: 'Forbidden: you can only request reschedule for your own interviews.' });
    return;
  }

  const cleanReason = reason?.trim() || String(row.incomplete_reason || 'Technical interruption during interview');

  createNotification({
    title: 'Reschedule Requested for Incomplete Interview',
    message: `${user.name} requested rescheduling for ${String(row.candidate_name)} (${String(row.client_name)} — ${interviewId}). Reason: ${cleanReason}`,
    category: 'Rescheduled',
    targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
    relatedPath: '/assignments',
    relatedRecordId: interviewId,
  });

  recordAudit({
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: 'Interview Reschedule Requested',
    module: 'Scheduling',
    recordReference: interviewId,
    previousValue: String(row.incomplete_reason || row.status),
    updatedValue: 'Reschedule Requested',
    details: `Evaluator ${user.name} requested Tech Evaluator Admin to reschedule ${String(row.candidate_name)} (${interviewId}). Reason: ${cleanReason}`,
  });

  res.json({ ok: true, interview: hydrateInterview(interviewId) });
});

interviewRouter.post(
  '/:id/swap-requests/:requestId/resolve',
  requireAuth,
  requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'),
  (req, res) => {
    const interviewId = String(req.params.id);
    const requestId = String(req.params.requestId);
    const { status, adminNotes } = req.body as { status?: 'Approved' | 'Declined'; adminNotes?: string };
    if (!status || !['Approved', 'Declined'].includes(status)) {
      res.status(400).json({ error: 'status must be Approved or Declined.' });
      return;
    }

    const db = getDb();
    const sr = db
      .prepare('SELECT * FROM evaluator_swap_requests WHERE id = ? AND interview_id = ?')
      .get(requestId, interviewId) as Record<string, unknown> | undefined;
    if (!sr) {
      res.status(404).json({ error: 'Swap request not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE evaluator_swap_requests
      SET status = ?, admin_notes = ?, resolved_by = ?, resolved_at = ?, updated_at = ?
      WHERE id = ?
    `).run(status, adminNotes?.trim() || null, req.authUser!.name, now, now, requestId);

    createNotification({
      title: `Evaluator Swap ${status}`,
      message: `Your swap request (${requestId}) for interview ${interviewId} was ${status.toLowerCase()} by ${req.authUser!.name}.`,
      category: 'Assignment',
      targetRoles: ['EVALUATOR'],
      targetUserId: String(sr.requested_by_user_id),
      relatedPath: '/my-evaluations',
      relatedRecordId: interviewId,
    });

    res.json({ interview: hydrateInterview(interviewId) });
  }
);

import { DatabaseSync } from 'node:sqlite';
import { getDb, runInImmediateTransaction } from '../db/connection.ts';
import { generateId } from '../utils/crypto.ts';
import { createNotification, recordAudit } from './auditService.ts';
import {
  MeetingCreationResult,
  MeetingPlatform,
  provisionMeetingForInterview,
  upsertMeetingIntegrationRecord,
} from './meetingService.ts';

export interface SchedulingConfig {
  bufferMinutes: number;
  defaultInterviewDurationMins: number;
  skillWeight: number;
  experienceWeight: number;
  preferenceWeight: number;
  availabilityWeight: number;
  defaultMeetingPlatform: MeetingPlatform;
  sttProvider: string;
  requireRecordingConsent: boolean;
  conflictLock: boolean;
  autoReminderHours: number;
}

export function getSchedulingConfig(dbOverride?: DatabaseSync): SchedulingConfig {
  const db = dbOverride || getDb();
  const row = db.prepare('SELECT * FROM scheduling_configurations LIMIT 1').get() as Record<string, unknown> | undefined;
  if (!row) {
    return {
      bufferMinutes: 15,
      defaultInterviewDurationMins: 60,
      skillWeight: 40,
      experienceWeight: 25,
      preferenceWeight: 15,
      availabilityWeight: 20,
      defaultMeetingPlatform: 'Zoom',
      sttProvider: 'diarized-engine',
      requireRecordingConsent: true,
      conflictLock: true,
      autoReminderHours: 24,
    };
  }
  return {
    bufferMinutes: Number(row.buffer_minutes),
    defaultInterviewDurationMins: Number(row.default_interview_duration_mins),
    skillWeight: Number(row.skill_weight),
    experienceWeight: Number(row.experience_weight),
    preferenceWeight: Number(row.preference_weight),
    availabilityWeight: Number(row.availability_weight),
    defaultMeetingPlatform: String(row.default_meeting_platform) as MeetingPlatform,
    sttProvider: String(row.stt_provider),
    requireRecordingConsent: Boolean(row.require_recording_consent),
    conflictLock: Boolean(row.conflict_lock),
    autoReminderHours: Number(row.auto_reminder_hours),
  };
}

function getLocalDayAndMinutes(isoString: string, timeZone: string): { dayName: string; totalMinutes: number } {
  const date = new Date(isoString);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Monday';
  const hourStr = parts.find((p) => p.type === 'hour')?.value || '00';
  const minStr = parts.find((p) => p.type === 'minute')?.value || '00';
  const hour = Number(hourStr) === 24 ? 0 : Number(hourStr);
  return { dayName: weekday, totalMinutes: hour * 60 + Number(minStr) };
}

function parseHhMmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  return (h || 0) * 60 + (m || 0);
}

export interface SlotValidationResult {
  valid: boolean;
  conflictType?: 'invalid_range' | 'unavailable_status' | 'outside_working_hours' | 'blocked_slot' | 'overlap' | 'buffer_violation';
  reason?: string;
}

export function validateEvaluatorSlot(
  params: {
    evaluatorId: string;
    startIso: string;
    endIso: string;
    ignoreInterviewId?: string;
    allowUnavailableOverride?: boolean;
    skipWorkingHoursCheck?: boolean;
  },
  dbOverride?: DatabaseSync
): SlotValidationResult {
  const db = dbOverride || getDb();
  const startMs = new Date(params.startIso).getTime();
  const endMs = new Date(params.endIso).getTime();

  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return { valid: false, conflictType: 'invalid_range', reason: 'End time must be after start time.' };
  }

  const evaluator = db
    .prepare('SELECT ep.id, ep.name, ep.timezone, ep.availability_status, ep.break_times_json, u.active FROM evaluator_profiles ep JOIN users u ON u.id = ep.user_id WHERE ep.id = ?')
    .get(params.evaluatorId) as { id: string; name: string; timezone: string; availability_status: string; break_times_json: string; active: number } | undefined;

  if (!evaluator) {
    return { valid: false, conflictType: 'unavailable_status', reason: 'Evaluator profile not found.' };
  }

  if (!evaluator.active) {
    return { valid: false, conflictType: 'unavailable_status', reason: `${evaluator.name} is inactive.` };
  }

  if (evaluator.availability_status === 'Unavailable' && !params.allowUnavailableOverride) {
    return {
      valid: false,
      conflictType: 'unavailable_status',
      reason: `${evaluator.name} is currently marked Unavailable.`,
    };
  }

  const config = getSchedulingConfig(db);
  const bufferMs = config.bufferMinutes * 60 * 1000;

  // 1. Check blocked/unavailable/leave/holiday slots
  const blockedRows = db
    .prepare(
      `SELECT id, title, slot_type, start_iso, end_iso
       FROM evaluator_blocked_slots
       WHERE evaluator_id = ? AND slot_type IN ('unavailable', 'leave', 'holiday')`
    )
    .all(params.evaluatorId) as Array<{
    id: string;
    title: string;
    slot_type: string;
    start_iso: string;
    end_iso: string;
  }>;

  for (const b of blockedRows) {
    const bStart = new Date(b.start_iso).getTime();
    const bEnd = new Date(b.end_iso).getTime();
    if (startMs < bEnd && endMs > bStart) {
      return {
        valid: false,
        conflictType: 'blocked_slot',
        reason: `Conflicts with ${b.slot_type} block "${b.title}" (${b.start_iso} – ${b.end_iso}).`,
      };
    }
  }

  // 2. Check existing active interviews for direct overlap AND buffer violation
  const existingInterviews = db
    .prepare(
      `SELECT i.id, c.name as candidate_name, i.scheduled_start, i.scheduled_end, i.buffer_mins
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       WHERE i.evaluator_id = ?
         AND i.status NOT IN ('Cancelled', 'No Show')
         AND i.scheduled_start IS NOT NULL
         AND i.scheduled_end IS NOT NULL`
    )
    .all(params.evaluatorId) as Array<{
    id: string;
    candidate_name: string;
    scheduled_start: string;
    scheduled_end: string;
    buffer_mins: number;
  }>;

  for (const ex of existingInterviews) {
    if (params.ignoreInterviewId && ex.id === params.ignoreInterviewId) continue;
    const exStart = new Date(ex.scheduled_start).getTime();
    const exEnd = new Date(ex.scheduled_end).getTime();

    if (startMs < exEnd && endMs > exStart) {
      return {
        valid: false,
        conflictType: 'overlap',
        reason: `Overlaps with existing interview ${ex.id} (${ex.candidate_name}: ${ex.scheduled_start} – ${ex.scheduled_end}).`,
      };
    }

    const effectiveBufferMs = Math.max(bufferMs, (ex.buffer_mins ?? config.bufferMinutes) * 60 * 1000);
    if (startMs < exEnd + effectiveBufferMs && endMs + bufferMs > exStart) {
      return {
        valid: false,
        conflictType: 'buffer_violation',
        reason: `Back-to-back buffer violation (${config.bufferMinutes}-minute buffer required around ${ex.id} with ${ex.candidate_name}).`,
      };
    }
  }

  // 3. Check working hours / explicit open availability windows
  if (!params.skipWorkingHoursCheck) {
    const explicitOpenWindows = db
      .prepare(
        `SELECT start_iso, end_iso FROM evaluator_blocked_slots
         WHERE evaluator_id = ? AND slot_type = 'available'`
      )
      .all(params.evaluatorId) as Array<{ start_iso: string; end_iso: string }>;

    const fitsExplicitOpen = explicitOpenWindows.some((w) => {
      const wStart = new Date(w.start_iso).getTime();
      const wEnd = new Date(w.end_iso).getTime();
      return startMs >= wStart && endMs <= wEnd;
    });

    const localStart = getLocalDayAndMinutes(params.startIso, evaluator.timezone);
    const localEnd = getLocalDayAndMinutes(params.endIso, evaluator.timezone);
    const breakTimes: Array<{ label: string; startTime: string; endTime: string }> = JSON.parse(
      String(evaluator.break_times_json || '[]')
    );
    for (const brk of breakTimes) {
      const bStart = parseHhMmToMinutes(brk.startTime);
      const bEnd = parseHhMmToMinutes(brk.endTime);
      if (bEnd > bStart && localStart.totalMinutes < bEnd && localEnd.totalMinutes > bStart) {
        return {
          valid: false,
          conflictType: 'blocked_slot',
          reason: `Conflicts with ${evaluator.name}'s shift break "${brk.label}" (${brk.startTime} – ${brk.endTime} ${evaluator.timezone}).`,
        };
      }
    }

    if (!fitsExplicitOpen) {
      const dayRow = db
        .prepare(
          `SELECT start_time, end_time, is_available FROM evaluator_availability
           WHERE evaluator_id = ? AND day_of_week = ?`
        )
        .get(params.evaluatorId, localStart.dayName) as
        | { start_time: string; end_time: string; is_available: number }
        | undefined;

      if (dayRow) {
        if (!dayRow.is_available) {
          return {
            valid: false,
            conflictType: 'outside_working_hours',
            reason: `${evaluator.name} is not scheduled to work on ${localStart.dayName} (${evaluator.timezone}).`,
          };
        }
        const workStart = parseHhMmToMinutes(dayRow.start_time);
        const workEnd = parseHhMmToMinutes(dayRow.end_time);
        if (localStart.totalMinutes < workStart || localEnd.totalMinutes > workEnd || localStart.dayName !== localEnd.dayName) {
          return {
            valid: false,
            conflictType: 'outside_working_hours',
            reason: `Requested slot falls outside ${evaluator.name}'s ${localStart.dayName} working hours (${dayRow.start_time}–${dayRow.end_time} ${evaluator.timezone}).`,
          };
        }
      }
    }
  }

  return { valid: true };
}

export async function assignAndScheduleInterview(params: {
  interviewId: string;
  evaluatorId: string;
  startIso: string;
  endIso: string;
  timezone: string;
  meetingPlatform: MeetingPlatform;
  manualMeetingLink?: string;
  isManualOverride?: boolean;
  overrideReason?: string;
  recommendationScore?: number | null;
  actor: { id: string; name: string; role: string };
  allowUnavailableOverride?: boolean;
  skipWorkingHoursCheck?: boolean;
}): Promise<{
  ok: boolean;
  statusCode: number;
  error?: string;
  interview?: Record<string, unknown>;
  meetingIntegration?: MeetingCreationResult;
}> {
  const db = getDb();

  // Pre-fetch metadata for external meeting provisioning (we only call external OAuth API after validating slot!)
  const preCheck = db
    .prepare(
      `SELECT i.id, i.candidate_id, i.applied_position, i.recruiter_invite_link, i.invite_sent_by,
              c.name as candidate_name, c.email as candidate_email, c.recruiter_name,
              c.recruiter_invite_link as cand_recruiter_invite_link,
              c.client_id, cl.name as client_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       JOIN clients cl ON cl.id = i.client_id
       WHERE i.id = ?`
    )
    .get(params.interviewId) as
    | {
        id: string;
        candidate_id: string;
        applied_position: string;
        recruiter_invite_link: string | null;
        invite_sent_by: string | null;
        candidate_name: string;
        candidate_email: string;
        recruiter_name: string | null;
        cand_recruiter_invite_link: string | null;
        client_id: string;
        client_name: string;
      }
    | undefined;

  if (!preCheck) {
    return { ok: false, statusCode: 404, error: 'Interview record not found.' };
  }

  const evaluatorRow = db
    .prepare('SELECT id, user_id, name, email FROM evaluator_profiles WHERE id = ?')
    .get(params.evaluatorId) as { id: string; user_id: string; name: string; email: string } | undefined;
  if (!evaluatorRow) {
    return { ok: false, statusCode: 404, error: 'Evaluator profile not found.' };
  }

  // First validation pass before any external API call
  const initialValidation = validateEvaluatorSlot({
    evaluatorId: params.evaluatorId,
    startIso: params.startIso,
    endIso: params.endIso,
    ignoreInterviewId: params.interviewId,
    allowUnavailableOverride: params.allowUnavailableOverride,
    skipWorkingHoursCheck: params.skipWorkingHoursCheck,
  });
  if (!initialValidation.valid) {
    return { ok: false, statusCode: 409, error: initialValidation.reason };
  }

  const durationMins = Math.max(
    15,
    Math.round((new Date(params.endIso).getTime() - new Date(params.startIso).getTime()) / 60000)
  );

  // Provision meeting via official platform adapter (or manual fallback, NEVER fake URLs)
  const meetingResult = await provisionMeetingForInterview({
    interviewId: params.interviewId,
    platform: params.meetingPlatform,
    topic: `Technical Interview: ${preCheck.candidate_name} (${preCheck.applied_position}) — ${preCheck.client_name}`,
    startIso: params.startIso,
    endIso: params.endIso,
    durationMins,
    timezone: params.timezone,
    attendees: [evaluatorRow.email, preCheck.candidate_email],
    manualMeetingLink: params.manualMeetingLink,
  });

  if (params.manualMeetingLink && meetingResult.providerStatus === 'Error') {
    return { ok: false, statusCode: 400, error: meetingResult.errorMessage || 'Invalid manual meeting link.' };
  }

  // Atomic IMMEDIATE transaction: re-validate inside lock to guarantee zero double-bookings under concurrency!
  try {
    const result = runInImmediateTransaction((tx) => {
      const lockedValidation = validateEvaluatorSlot(
        {
          evaluatorId: params.evaluatorId,
          startIso: params.startIso,
          endIso: params.endIso,
          ignoreInterviewId: params.interviewId,
          allowUnavailableOverride: params.allowUnavailableOverride,
          skipWorkingHoursCheck: params.skipWorkingHoursCheck,
        },
        tx
      );

      if (!lockedValidation.valid) {
        return { ok: false as const, statusCode: 409, error: lockedValidation.reason };
      }

      const existing = tx
        .prepare('SELECT id, evaluator_id, status FROM interview_schedules WHERE id = ?')
        .get(params.interviewId) as { id: string; evaluator_id: string | null; status: string } | undefined;
      if (!existing) {
        return { ok: false as const, statusCode: 404, error: 'Interview record not found.' };
      }

      const config = getSchedulingConfig(tx);
      const now = new Date().toISOString();
      const startMs = new Date(params.startIso).getTime();
      const endMs = new Date(params.endIso).getTime();
      const bufferEndIso = new Date(endMs + config.bufferMinutes * 60 * 1000).toISOString();
      const isReschedule = Boolean(existing.evaluator_id && existing.status !== 'Evaluation Requested' && existing.status !== 'Pending Assignment');
      const nextStatus = isReschedule ? 'Rescheduled' : 'Scheduled';

      // Release prior reservations for this interview
      tx.prepare("DELETE FROM evaluator_blocked_slots WHERE evaluation_id = ? AND slot_type = 'booked'").run(
        params.interviewId
      );
      tx.prepare('DELETE FROM calendar_events WHERE interview_id = ?').run(params.interviewId);

      const forwardedInviteLink =
        meetingResult.joinUrl || preCheck.recruiter_invite_link || preCheck.cand_recruiter_invite_link || null;
      const inviteSentBy = preCheck.invite_sent_by || preCheck.recruiter_name || 'Recruiter';

      // Update interview schedule
      tx.prepare(`
        UPDATE interview_schedules
        SET evaluator_id = ?, duration_mins = ?, scheduled_start = ?, scheduled_end = ?,
            buffer_mins = ?, buffer_end = ?, timezone = ?, meeting_platform = ?,
            meeting_link = ?, meeting_external_id = ?,
            recruiter_invite_link = COALESCE(recruiter_invite_link, ?),
            invite_sent_by = COALESCE(invite_sent_by, ?),
            invite_forwarded_by = ?,
            invite_forwarded_at = ?,
            status = ?, workflow_step_index = 4, updated_at = ?
        WHERE id = ?
      `).run(
        params.evaluatorId,
        Math.round((endMs - startMs) / 60000),
        params.startIso,
        params.endIso,
        config.bufferMinutes,
        bufferEndIso,
        params.timezone,
        params.meetingPlatform,
        forwardedInviteLink,
        meetingResult.externalMeetingId,
        preCheck.cand_recruiter_invite_link,
        inviteSentBy,
        `${params.actor.name} (Tech Evaluator Admin)`,
        now,
        nextStatus,
        now,
        params.interviewId
      );

      // Update candidate status
      tx.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        now,
        preCheck.candidate_id
      );

      // Record assignment & override info
      tx.prepare(`
        INSERT INTO interview_assignments (
          id, interview_id, candidate_id, evaluator_id, assigned_by_user_id,
          recommendation_score, is_manual_override, override_reason, assigned_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateId('ASN'),
        params.interviewId,
        preCheck.candidate_id,
        params.evaluatorId,
        params.actor.id,
        params.recommendationScore ?? null,
        params.isManualOverride ? 1 : 0,
        params.overrideReason || null,
        now
      );

      // Reserve slot + buffer in evaluator_blocked_slots
      tx.prepare(`
        INSERT INTO evaluator_blocked_slots (
          id, evaluator_id, title, slot_type, start_iso, end_iso, recurring, timezone,
          evaluation_id, reason, created_by, created_at
        ) VALUES (?, ?, ?, 'booked', ?, ?, 'none', ?, ?, ?, ?, ?)
      `).run(
        generateId('BK'),
        params.evaluatorId,
        `Booked: ${preCheck.candidate_name} (${preCheck.client_name})`,
        params.startIso,
        bufferEndIso,
        params.timezone,
        params.interviewId,
        `Interview + ${config.bufferMinutes}m buffer`,
        params.actor.name,
        now
      );

      // Reserve interview & buffer calendar events (NEVER client-based color coding; client_name stored as text!)
      tx.prepare(`
        INSERT INTO calendar_events (
          id, interview_id, evaluator_id, client_id, client_name, title, event_type,
          start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'interview', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateId('CAL'),
        params.interviewId,
        params.evaluatorId,
        preCheck.client_id,
        preCheck.client_name,
        `${preCheck.candidate_name} — ${preCheck.client_name}`,
        params.startIso,
        params.endIso,
        nextStatus,
        params.meetingPlatform,
        forwardedInviteLink,
        now,
        now
      );

      if (config.bufferMinutes > 0) {
        tx.prepare(`
          INSERT INTO calendar_events (
            id, interview_id, evaluator_id, client_id, client_name, title, event_type,
            start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'buffer', ?, ?, 'Buffer', NULL, NULL, ?, ?)
        `).run(
          generateId('CAL'),
          params.interviewId,
          params.evaluatorId,
          preCheck.client_id,
          preCheck.client_name,
          `Buffer (${config.bufferMinutes}m) — ${preCheck.client_name}`,
          params.endIso,
          bufferEndIso,
          now,
          now
        );
      }

      // Ensure transcript record exists (Business Rule 14)
      const existingTranscript = tx
        .prepare('SELECT id FROM interview_transcripts WHERE interview_id = ?')
        .get(params.interviewId) as { id: string } | undefined;
      if (existingTranscript) {
        tx.prepare('UPDATE interview_transcripts SET evaluator_id = ?, updated_at = ? WHERE id = ?').run(
          params.evaluatorId,
          now,
          existingTranscript.id
        );
      } else {
        tx.prepare(`
          INSERT INTO interview_transcripts (
            id, interview_id, candidate_id, evaluator_id, provider, status,
            consent_obtained, raw_utterances_json, summary_notes, edit_history_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'Pending', 0, '[]', '', '[]', ?, ?)
        `).run(generateId('TR'), params.interviewId, preCheck.candidate_id, params.evaluatorId, config.sttProvider, now, now);
      }

      // Save meeting integration record
      upsertMeetingIntegrationRecord(
        { interviewId: params.interviewId, result: meetingResult, createdBy: params.actor.name },
        tx
      );

      // Update evaluator current load
      const activeCount = (
        tx
          .prepare(
            "SELECT COUNT(*) as cnt FROM interview_schedules WHERE evaluator_id = ? AND status IN ('Assigned','Scheduled','Rescheduled','Upcoming','In Progress')"
          )
          .get(params.evaluatorId) as { cnt: number }
      ).cnt;
      tx.prepare('UPDATE evaluator_profiles SET current_load = ?, updated_at = ? WHERE id = ?').run(
        activeCount,
        now,
        params.evaluatorId
      );

      // Notifications & Audit logs
      createNotification(
        {
          title: isReschedule ? 'Interview Rescheduled' : 'New Interview Assignment',
          message: `${preCheck.candidate_name} (${preCheck.client_name}) ${isReschedule ? 'rescheduled' : 'scheduled'} for ${params.startIso} via ${params.meetingPlatform}.`,
          category: isReschedule ? 'Rescheduled' : 'Assignment',
          targetRoles: ['EVALUATOR'],
          targetUserId: evaluatorRow.user_id,
          relatedPath: '/my-evaluations',
          relatedRecordId: params.interviewId,
        },
        tx
      );

      if (meetingResult.providerStatus === 'Not Configured' || meetingResult.providerStatus === 'Error') {
        createNotification(
          {
            title: 'Meeting Integration Action Required',
            message: `${params.meetingPlatform} link could not be auto-generated for ${params.interviewId}: ${meetingResult.errorMessage}`,
            category: 'Assignment',
            targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
            relatedPath: '/interviews',
            relatedRecordId: params.interviewId,
          },
          tx
        );
      }

      recordAudit(
        {
          userId: params.actor.id,
          userName: params.actor.name,
          userRole: params.actor.role,
          action: params.isManualOverride
            ? 'Manual Evaluator Override & Schedule'
            : isReschedule
            ? 'Interview Rescheduled'
            : 'Interview Assigned & Scheduled',
          module: 'Scheduling',
          recordReference: params.interviewId,
          previousValue: existing.status,
          updatedValue: `${nextStatus} (${evaluatorRow.name})`,
          details: `${isReschedule ? 'Rescheduled' : 'Scheduled'} ${preCheck.candidate_name} (${preCheck.client_name}) with ${evaluatorRow.name} from ${params.startIso} to ${params.endIso} + ${config.bufferMinutes}m buffer via ${params.meetingPlatform}.${params.isManualOverride && params.overrideReason ? ` Override reason: ${params.overrideReason}` : ''}`,
        },
        tx
      );

      const updatedInterview = tx.prepare('SELECT * FROM interview_schedules WHERE id = ?').get(params.interviewId) as Record<
        string,
        unknown
      >;
      return { ok: true as const, statusCode: 200, interview: updatedInterview };
    });

    if (!result.ok) {
      return result;
    }
    return {
      ok: true,
      statusCode: 200,
      interview: result.interview,
      meetingIntegration: meetingResult,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 500,
      error: err instanceof Error ? err.message : 'Failed to schedule interview.',
    };
  }
}

export function cancelInterviewAndReleaseSlot(params: {
  interviewId: string;
  reason: string;
  actor: { id: string; name: string; role: string };
}): { ok: boolean; statusCode: number; error?: string } {
  return runInImmediateTransaction((tx) => {
    const existing = tx
      .prepare(
        `SELECT i.*, c.name as candidate_name, cl.name as client_name, ep.user_id as evaluator_user_id, ep.name as evaluator_name
         FROM interview_schedules i
         JOIN candidates c ON c.id = i.candidate_id
         JOIN clients cl ON cl.id = i.client_id
         LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
         WHERE i.id = ?`
      )
      .get(params.interviewId) as Record<string, unknown> | undefined;

    if (!existing) {
      return { ok: false, statusCode: 404, error: 'Interview not found.' };
    }

    const now = new Date().toISOString();
    tx.prepare(
      `UPDATE interview_schedules
       SET status = 'Cancelled', cancellation_reason = ?, updated_at = ?
       WHERE id = ?`
    ).run(params.reason, now, params.interviewId);

    tx.prepare('UPDATE candidates SET evaluation_status = ?, updated_at = ? WHERE id = ?').run(
      'Cancelled',
      now,
      String(existing.candidate_id)
    );

    // Release booked slot & buffer event while marking interview calendar event Cancelled
    tx.prepare("DELETE FROM evaluator_blocked_slots WHERE evaluation_id = ? AND slot_type = 'booked'").run(
      params.interviewId
    );
    tx.prepare("DELETE FROM calendar_events WHERE interview_id = ? AND event_type = 'buffer'").run(params.interviewId);
    tx.prepare("UPDATE calendar_events SET status = 'Cancelled', updated_at = ? WHERE interview_id = ? AND event_type = 'interview'").run(
      now,
      params.interviewId
    );

    if (existing.evaluator_id) {
      const activeCount = (
        tx
          .prepare(
            "SELECT COUNT(*) as cnt FROM interview_schedules WHERE evaluator_id = ? AND status IN ('Assigned','Scheduled','Rescheduled','Upcoming','In Progress')"
          )
          .get(String(existing.evaluator_id)) as { cnt: number }
      ).cnt;
      tx.prepare('UPDATE evaluator_profiles SET current_load = ?, updated_at = ? WHERE id = ?').run(
        activeCount,
        now,
        String(existing.evaluator_id)
      );

      createNotification(
        {
          title: 'Interview Cancelled',
          message: `${String(existing.candidate_name)} (${String(existing.client_name)}) cancelled: ${params.reason}`,
          category: 'Rescheduled',
          targetRoles: ['EVALUATOR', 'EVALUATOR_ADMIN'],
          targetUserId: existing.evaluator_user_id ? String(existing.evaluator_user_id) : null,
          relatedPath: '/calendar',
          relatedRecordId: params.interviewId,
        },
        tx
      );
    }

    recordAudit(
      {
        userId: params.actor.id,
        userName: params.actor.name,
        userRole: params.actor.role,
        action: 'Interview Cancelled & Slot Released',
        module: 'Scheduling',
        recordReference: params.interviewId,
        previousValue: String(existing.status),
        updatedValue: 'Cancelled',
        details: `Cancelled ${String(existing.candidate_name)} and released reserved slot/buffer. Reason: ${params.reason}`,
      },
      tx
    );

    return { ok: true, statusCode: 200 };
  });
}

import express from 'express';
import { getDb, runInImmediateTransaction } from '../db/connection.ts';
import {
  assertEvaluatorOwnershipOrAdmin,
  isAdminRole,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { generateId, hashPassword } from '../utils/crypto.ts';
import { assignAndScheduleInterview, validateEvaluatorSlot } from '../services/schedulingService.ts';

export const evaluatorRouter = express.Router();

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

type ShiftDayTimingShape = { enabled: boolean; start: string; end: string; type: 'Full Day' | 'Half Day' };
type ShiftBreakShape = {
  id: string;
  label: string;
  name?: string;
  startTime: string;
  endTime: string;
  type?: 'Lunch' | 'Tea' | 'Other';
  days?: string[];
};

function buildDefaultDayTimings(
  workingDays: string[],
  startTime: string,
  endTime: string,
  existing?: Record<string, ShiftDayTimingShape>
): Record<string, ShiftDayTimingShape> {
  return Object.fromEntries(
    ALL_DAYS.map((day) => {
      const prev = existing?.[day];
      if (prev && typeof prev.start === 'string' && typeof prev.end === 'string') {
        return [
          day,
          {
            enabled: Boolean(prev.enabled),
            start: prev.start,
            end: prev.end,
            type: prev.type === 'Half Day' ? 'Half Day' : 'Full Day',
          },
        ];
      }
      return [
        day,
        {
          enabled: workingDays.includes(day),
          start: startTime || '09:30',
          end: endTime || '18:30',
          type: 'Full Day',
        },
      ];
    })
  );
}

function normalizeBreaks(raw: unknown, fallbackDays: string[]): ShiftBreakShape[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((b, idx) => {
    const item = b as Record<string, unknown>;
    const label = String(item.label || item.name || `Break ${idx + 1}`).trim();
    const startTime = String(item.startTime || item.start || '13:00');
    const endTime = String(item.endTime || item.end || '13:30');
    const type = item.type === 'Lunch' || item.type === 'Tea' || item.type === 'Other' ? item.type : 'Other';
    const days = Array.isArray(item.days) && item.days.length ? item.days.map(String) : fallbackDays;
    return {
      id: String(item.id || `BRK-${idx + 1}`),
      label,
      name: label,
      startTime,
      endTime,
      type,
      days,
    };
  });
}

function mapShiftRow(s: Record<string, unknown>) {
  const workingDays = JSON.parse(String(s.working_days_json || '[]')) as string[];
  const startTime = String(s.start_time || '09:30');
  const endTime = String(s.end_time || '18:30');
  const rawDayTimings = JSON.parse(String(s.day_timings_json || '{}')) as Record<string, ShiftDayTimingShape>;
  const dayTimings = buildDefaultDayTimings(workingDays, startTime, endTime, rawDayTimings);
  const rawBreaks = JSON.parse(String(s.break_times_json || '[]'));
  const breakTimes = normalizeBreaks(rawBreaks, workingDays);

  return {
    id: String(s.id),
    code: String(s.code || ''),
    name: String(s.name),
    market: String(s.market || 'Domestic'),
    startTime,
    endTime,
    workingDays,
    dayTimings,
    breakTimes,
    timezone: String(s.timezone || 'Asia/Kolkata'),
    active: Boolean(s.active ?? 1),
  };
}

function hydrateEvaluator(evaluatorId: string) {
  const db = getDb();
  const row = db.prepare('SELECT ep.*, u.active FROM evaluator_profiles ep JOIN users u ON u.id = ep.user_id WHERE ep.id = ?').get(evaluatorId) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;

  const shiftRow = row.shift_id
    ? (db.prepare('SELECT * FROM working_shifts WHERE id = ?').get(String(row.shift_id)) as Record<string, unknown> | undefined)
    : undefined;
  const liveShift = shiftRow ? mapShiftRow(shiftRow) : null;

  const skillsets = db
    .prepare(
      `SELECT es.id, es.evaluator_id, es.skill_name, es.category, es.experience_years,
              es.expertise_level, es.is_primary, COALESCE(sp.preference_rank, 99) as preference_rank,
              es.created_at, es.updated_at
       FROM evaluator_skillsets es
       LEFT JOIN skillset_preferences sp ON sp.skillset_id = es.id
       WHERE es.evaluator_id = ?
       ORDER BY preference_rank ASC, es.is_primary DESC, es.experience_years DESC`
    )
    .all(evaluatorId) as Array<Record<string, unknown>>;

  const weeklyAvailability = db
    .prepare('SELECT * FROM evaluator_availability WHERE evaluator_id = ?')
    .all(evaluatorId) as Array<Record<string, unknown>>;

  const blockedSlots = db
    .prepare('SELECT * FROM evaluator_blocked_slots WHERE evaluator_id = ? ORDER BY start_iso ASC')
    .all(evaluatorId) as Array<Record<string, unknown>>;

  const resolvedWorkingDays = liveShift ? liveShift.workingDays : (JSON.parse(String(row.working_days_json || '[]')) as string[]);
  const resolvedStart = liveShift ? liveShift.startTime : String(row.working_hours_start);
  const resolvedEnd = liveShift ? liveShift.endTime : String(row.working_hours_end);
  const resolvedBreaks = liveShift
    ? liveShift.breakTimes
    : normalizeBreaks(JSON.parse(String(row.break_times_json || '[]')), resolvedWorkingDays);

  return {
    id: String(row.id),
    createdAt: row.created_at ? String(row.created_at) : undefined,
    userId: String(row.user_id),
    active: Boolean(row.active),
    employeeId: String(row.employee_id),
    name: String(row.name),
    email: String(row.email),
    contactNumber: String(row.contact_number || ''),
    department: String(row.department),
    team: String(row.team),
    market: String(row.market),
    employmentType: String(row.employment_type || 'Full-Time'),
    workingShift: liveShift ? liveShift.name : String(row.working_shift || 'Domestic Day Shift'),
    highestQualification: String(row.highest_qualification || ''),
    specialization: String(row.specialization || ''),
    certifications: JSON.parse(String(row.certifications_json || '[]')),
    maxInterviewsPerDay: Number(row.max_interviews_per_day || 4),
    profileStatus: String(row.profile_status || 'Active'),
    timezone: String(row.timezone),
    overallExperienceYears: Number(row.overall_experience_years),
    expertiseLevel: String(row.expertise_level),
    workingDays: resolvedWorkingDays,
    workingHoursStart: resolvedStart,
    workingHoursEnd: resolvedEnd,
    shiftId: row.shift_id ? String(row.shift_id) : null,
    shiftCode: liveShift?.code || undefined,
    shiftName: liveShift ? liveShift.name : String(row.shift_name || 'Day Shift (IST Standard)'),
    dayTimings: liveShift?.dayTimings,
    breakTimes: resolvedBreaks,
    availabilityStatus: String(row.availability_status),
    maxWeeklyLoad: Number(row.max_weekly_load),
    currentLoad: Number(row.current_load),
    payrollType: String(row.payroll_type || 'Per Evaluation'),
    monthlySalary: Number(row.monthly_salary || 0),
    ratePerEvaluation: Number(row.rate_per_evaluation),
    currency: String(row.currency),
    rating: Number(row.rating),
    completedCount: Number(row.completed_count),
    candidateSwitchPermission: Boolean(
      (db.prepare('SELECT enabled FROM evaluator_candidate_switch_permissions WHERE evaluator_id=?').get(evaluatorId) as { enabled: number } | undefined)?.enabled ||
      row.candidate_switch_permission
    ),
    bio: String(row.bio || ''),
    timesheetAccess: String(row.timesheet_access),
    skillsets: skillsets.map((s) => ({
      id: String(s.id),
      evaluatorId: String(s.evaluator_id),
      skillName: String(s.skill_name),
      category: String(s.category),
      experienceYears: Number(s.experience_years),
      expertiseLevel: String(s.expertise_level),
      isPrimary: Boolean(s.is_primary),
      preferenceRank: Number(s.preference_rank),
    })),
    weeklyAvailability: weeklyAvailability.map((w) => ({
      id: String(w.id),
      dayOfWeek: String(w.day_of_week),
      startTime: String(w.start_time),
      endTime: String(w.end_time),
      isAvailable: Boolean(w.is_available),
      timezone: String(w.timezone),
    })),
    slots: blockedSlots.map((b) => ({
      id: String(b.id),
      evaluatorId: String(b.evaluator_id),
      title: String(b.title),
      slotType: String(b.slot_type),
      start: String(b.start_iso),
      end: String(b.end_iso),
      recurring: String(b.recurring),
      timezone: String(b.timezone),
      evaluationId: b.evaluation_id ? String(b.evaluation_id) : undefined,
      reason: b.reason ? String(b.reason) : undefined,
    })),
  };
}

evaluatorRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.json({ evaluators: [] });
      return;
    }
    const own = hydrateEvaluator(user.evaluatorId);
    res.json({ evaluators: own ? [own] : [] });
    return;
  }

  if (!isAdminRole(user.role) && user.role !== 'RECRUITER') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const rows = db.prepare('SELECT id FROM evaluator_profiles ORDER BY name ASC').all() as Array<{ id: string }>;
  const evaluators = rows.map((r) => hydrateEvaluator(r.id)).filter(Boolean);
  res.json({ evaluators });
});

// Shift presets managed by Main Admin (placed before /:id)
evaluatorRouter.get('/shifts', requireAuth, (req, res) => {
  const includeInactive = req.query.includeInactive === 'true';
  const db = getDb();
  const rows = (
    includeInactive
      ? db.prepare('SELECT * FROM working_shifts ORDER BY active DESC, start_time ASC').all()
      : db.prepare('SELECT * FROM working_shifts WHERE active = 1 ORDER BY start_time ASC').all()
  ) as Array<Record<string, unknown>>;
  res.json({
    shifts: rows.map(mapShiftRow),
  });
});

function parseShiftBody(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const market = typeof body.market === 'string' && body.market.trim() ? body.market.trim() : 'Domestic';
  const timezone = typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'Asia/Kolkata';
  const active = body.active !== undefined ? Boolean(body.active) : true;

  const rawDaysObj = (body.dayTimings || body.days) as Record<string, ShiftDayTimingShape> | undefined;
  let workingDays = Array.isArray(body.workingDays) ? body.workingDays.map(String) : [];
  if (rawDaysObj && typeof rawDaysObj === 'object' && !Array.isArray(rawDaysObj)) {
    workingDays = ALL_DAYS.filter((day) => Boolean(rawDaysObj[day]?.enabled));
  }
  if (!workingDays.length) {
    workingDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  }

  const firstWorkingDay = workingDays[0];
  const startTime =
    (typeof body.startTime === 'string' && body.startTime) ||
    (firstWorkingDay && rawDaysObj?.[firstWorkingDay]?.start) ||
    '09:30';
  const endTime =
    (typeof body.endTime === 'string' && body.endTime) ||
    (firstWorkingDay && rawDaysObj?.[firstWorkingDay]?.end) ||
    '18:30';
  const dayTimings = buildDefaultDayTimings(workingDays, startTime, endTime, rawDaysObj);
  const breakTimes = normalizeBreaks(body.breakTimes ?? body.breaks ?? [], workingDays);

  return { name, code, market, timezone, active, workingDays, startTime, endTime, dayTimings, breakTimes };
}

evaluatorRouter.post('/shifts', requireAuth, requireRole('MAIN_ADMIN'), (req, res) => {
  const parsed = parseShiftBody((req.body || {}) as Record<string, unknown>);
  if (!parsed.name || !parsed.startTime || !parsed.endTime) {
    res.status(400).json({ error: 'Shift name, startTime, and endTime are required.' });
    return;
  }
  const db = getDb();
  const id = generateId('SHF');
  const now = new Date().toISOString();
  const code = parsed.code || `SHF-${Date.now().toString().slice(-4)}`;

  db.prepare(`
    INSERT INTO working_shifts (
      id, code, name, market, start_time, end_time, working_days_json, day_timings_json, break_times_json, timezone, active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    code,
    parsed.name,
    parsed.market,
    parsed.startTime,
    parsed.endTime,
    JSON.stringify(parsed.workingDays),
    JSON.stringify(parsed.dayTimings),
    JSON.stringify(parsed.breakTimes),
    parsed.timezone,
    parsed.active ? 1 : 0,
    now,
    now
  );

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Working Shift Created',
    module: 'Evaluations',
    recordReference: id,
    previousValue: '—',
    updatedValue: `${parsed.name} (${parsed.startTime}–${parsed.endTime})`,
    details: `Main Admin created working shift ${parsed.name} (${code})`,
  });

  const saved = db.prepare('SELECT * FROM working_shifts WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ shift: mapShiftRow(saved) });
});

evaluatorRouter.put('/shifts/:shiftId', requireAuth, requireRole('MAIN_ADMIN'), (req, res) => {
  const shiftId = String(req.params.shiftId);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM working_shifts WHERE id = ?').get(shiftId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Working shift not found.' });
    return;
  }

  const parsed = parseShiftBody((req.body || {}) as Record<string, unknown>);
  if (!parsed.name || !parsed.startTime || !parsed.endTime) {
    res.status(400).json({ error: 'Shift name, startTime, and endTime are required.' });
    return;
  }

  const now = new Date().toISOString();
  const nextCode = parsed.code || String(existing.code || shiftId);

  runInImmediateTransaction((tx) => {
    tx.prepare(`
      UPDATE working_shifts
      SET code = ?, name = ?, market = ?, start_time = ?, end_time = ?,
          working_days_json = ?, day_timings_json = ?, break_times_json = ?, timezone = ?, active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextCode,
      parsed.name,
      parsed.market,
      parsed.startTime,
      parsed.endTime,
      JSON.stringify(parsed.workingDays),
      JSON.stringify(parsed.dayTimings),
      JSON.stringify(parsed.breakTimes),
      parsed.timezone,
      parsed.active ? 1 : 0,
      now,
      shiftId
    );

    // Propagate updated shift timings, working days, breaks & timezone to all assigned evaluators
    const assignedEvaluators = tx
      .prepare('SELECT id FROM evaluator_profiles WHERE shift_id = ?')
      .all(shiftId) as Array<{ id: string }>;

    tx.prepare(`
      UPDATE evaluator_profiles
      SET shift_name = ?,
          working_shift = ?,
          working_days_json = ?,
          working_hours_start = ?,
          working_hours_end = ?,
          break_times_json = ?,
          timezone = ?,
          updated_at = ?
      WHERE shift_id = ?
    `).run(
      parsed.name,
      parsed.name,
      JSON.stringify(parsed.workingDays),
      parsed.startTime,
      parsed.endTime,
      JSON.stringify(parsed.breakTimes),
      parsed.timezone,
      now,
      shiftId
    );

    for (const ev of assignedEvaluators) {
      for (const day of ALL_DAYS) {
        const dt = parsed.dayTimings[day];
        tx.prepare(`
          INSERT INTO evaluator_availability (id, evaluator_id, day_of_week, start_time, end_time, is_available, timezone, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(evaluator_id, day_of_week) DO UPDATE SET
            start_time = excluded.start_time,
            end_time = excluded.end_time,
            is_available = excluded.is_available,
            timezone = excluded.timezone,
            updated_at = excluded.updated_at
        `).run(
          generateId('WKD'),
          ev.id,
          day,
          dt?.start || parsed.startTime,
          dt?.end || parsed.endTime,
          dt?.enabled ? 1 : 0,
          parsed.timezone,
          now
        );
      }
    }

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Working Shift Updated',
        module: 'Evaluations',
        recordReference: shiftId,
        previousValue: `${String(existing.name)} (${String(existing.start_time)}–${String(existing.end_time)})`,
        updatedValue: `${parsed.name} (${parsed.startTime}–${parsed.endTime})`,
        details: `Main Admin updated working shift ${parsed.name} and synced ${assignedEvaluators.length} evaluator(s)`,
      },
      tx
    );
  });

  const updated = db.prepare('SELECT * FROM working_shifts WHERE id = ?').get(shiftId) as Record<string, unknown>;
  res.json({ shift: mapShiftRow(updated) });
});

evaluatorRouter.delete('/shifts/:shiftId', requireAuth, requireRole('MAIN_ADMIN'), (req, res) => {
  const shiftId = String(req.params.shiftId);
  const db = getDb();
  const existing = db.prepare('SELECT name FROM working_shifts WHERE id = ?').get(shiftId) as { name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Working shift not found.' });
    return;
  }
  const inUse = db.prepare('SELECT COUNT(*) as cnt FROM evaluator_profiles WHERE shift_id = ?').get(shiftId) as { cnt: number };
  if (inUse.cnt > 0) {
    db.prepare('UPDATE working_shifts SET active = 0, updated_at = ? WHERE id = ?').run(new Date().toISOString(), shiftId);
  } else {
    db.prepare('DELETE FROM working_shifts WHERE id = ?').run(shiftId);
  }
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Working Shift Removed',
    module: 'Evaluations',
    recordReference: shiftId,
    previousValue: existing.name,
    updatedValue: inUse.cnt > 0 ? 'Deactivated' : 'Deleted',
    details: `Main Admin removed shift ${existing.name}`,
  });
  res.json({ ok: true });
});

evaluatorRouter.get('/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, id)) {
    res.status(403).json({ error: 'Forbidden: you can only view your own evaluator profile.' });
    return;
  }
  const ev = hydrateEvaluator(id);
  if (!ev) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }
  res.json({ evaluator: ev });
});

evaluatorRouter.post('/', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const body = req.body as {
    name?: string;
    email?: string;
    employeeId?: string;
    contactNumber?: string;
    department?: string;
    team?: string;
    market?: string;
    employmentType?: 'Full-Time' | 'Freelance';
    workingShift?: 'Domestic Day Shift' | 'US/UK Night Shift' | 'Custom Shift';
    highestQualification?: string;
    specialization?: string;
    certifications?: string[];
    maxInterviewsPerDay?: number;
    profileStatus?: 'Active' | 'Inactive';
    timezone?: string;
    overallExperienceYears?: number;
    expertiseLevel?: string;
    workingDays?: string[];
    workingHoursStart?: string;
    workingHoursEnd?: string;
    shiftId?: string;
    shiftName?: string;
    breakTimes?: Array<{ id?: string; label: string; startTime: string; endTime: string }>;
    payrollType?: 'Per Evaluation' | 'Monthly Fixed' | 'Hybrid';
    monthlySalary?: number;
    ratePerEvaluation?: number;
    currency?: string;
    availabilityStatus?: string;
    bio?: string;
    skillsets?: Array<{
      skillName: string;
      category?: string;
      experienceYears: number;
      expertiseLevel: string;
      isPrimary?: boolean;
      preferenceRank?: number;
    }>;
  };

  if (!body.name?.trim() || !body.email?.includes('@')) {
    res.status(400).json({ error: 'Valid evaluator name and email are required.' });
    return;
  }

  const creatorIsMainAdmin = req.authUser!.role === 'MAIN_ADMIN';
  if (
    !creatorIsMainAdmin &&
    (body.shiftId !== undefined ||
      body.shiftName !== undefined ||
      body.breakTimes !== undefined ||
      body.workingDays !== undefined ||
      body.workingHoursStart !== undefined ||
      body.workingHoursEnd !== undefined ||
      body.payrollType !== undefined ||
      body.monthlySalary !== undefined ||
      body.ratePerEvaluation !== undefined ||
      body.currency !== undefined)
  ) {
    res.status(403).json({
      error: 'Forbidden: Only Main Admin can assign working shifts and payroll during evaluator creation.',
    });
    return;
  }

  const now = new Date().toISOString();
  const userId = generateId('USR');
  const evaluatorId = generateId('EV');
  const employeeId = body.employeeId?.trim() || `EMP-${Date.now().toString().slice(-5)}`;
  const username = body.email.split('@')[0].toLowerCase().replace(/[^a-z0-9.]/g, '') + '.' + Date.now().toString().slice(-3);
  const initials = body.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  try {
    runInImmediateTransaction((tx) => {
      const shiftRow = body.shiftId
        ? (tx.prepare('SELECT * FROM working_shifts WHERE id = ?').get(body.shiftId) as Record<string, unknown> | undefined)
        : !body.shiftName
        ? (tx.prepare("SELECT * FROM working_shifts WHERE id = 'SHF-DAY'").get() as Record<string, unknown> | undefined)
        : undefined;
      const mappedShift = shiftRow ? mapShiftRow(shiftRow) : null;

      tx.prepare(`
        INSERT INTO users (
          id, name, email, username, password_hash, role, active, avatar_initials,
          phone, timezone, assigned_departments_json, assigned_teams_json,
          assigned_clients_json, assigned_markets_json, mfa_enabled, last_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'EVALUATOR', 1, ?, ?, ?, ?, '[]', '[]', ?, 0, ?, ?, ?)
      `).run(
        userId,
        body.name!.trim(),
        body.email!.trim().toLowerCase(),
        username,
        hashPassword('demo1234'),
        initials || 'EV',
        body.contactNumber || '',
        body.timezone || mappedShift?.timezone || 'Asia/Kolkata',
        JSON.stringify([body.department || 'Backend Engineering']),
        JSON.stringify([body.market || 'Domestic']),
        now,
        now,
        now
      );

      const resolvedShiftId = mappedShift ? mappedShift.id : body.shiftId || null;
      const resolvedShiftName = body.shiftName?.trim() || mappedShift?.name || 'Custom Shift';
      const workingDays = body.workingDays?.length
        ? body.workingDays
        : mappedShift?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
      const resolvedStart = body.workingHoursStart || mappedShift?.startTime || '09:30';
      const resolvedEnd = body.workingHoursEnd || mappedShift?.endTime || '18:30';
      const resolvedBreaks =
        body.breakTimes !== undefined
          ? normalizeBreaks(body.breakTimes, workingDays)
          : mappedShift?.breakTimes || [];
      const payrollType = body.payrollType || 'Per Evaluation';
      const monthlySalary = Number(body.monthlySalary ?? 0);
      const ratePerEvaluation = Number(body.ratePerEvaluation ?? 3200);
      const currency = body.currency || (body.market === 'US' ? 'USD' : body.market === 'UK' ? 'GBP' : 'INR');

      tx.prepare(`
        INSERT INTO evaluator_profiles (
          id, user_id, employee_id, name, email, contact_number, department, team, market, timezone,
          overall_experience_years, expertise_level, working_days_json, working_hours_start, working_hours_end,
          shift_id, shift_name, break_times_json, payroll_type, monthly_salary, rate_per_evaluation, currency,
          availability_status, employment_type, working_shift, highest_qualification, specialization,
          certifications_json, max_interviews_per_day, profile_status, bio, timesheet_access, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'write', ?, ?)
      `).run(
        evaluatorId,
        userId,
        employeeId,
        body.name!.trim(),
        body.email!.trim().toLowerCase(),
        body.contactNumber || '',
        body.department || 'Backend Engineering',
        body.team || 'Core APIs',
        body.market || 'Domestic',
        body.timezone || mappedShift?.timezone || 'Asia/Kolkata',
        Number(body.overallExperienceYears ?? 5),
        body.expertiseLevel || 'Advanced',
        JSON.stringify(workingDays),
        resolvedStart,
        resolvedEnd,
        resolvedShiftId,
        resolvedShiftName,
        JSON.stringify(resolvedBreaks),
        payrollType,
        monthlySalary,
        ratePerEvaluation,
        currency,
        body.availabilityStatus || 'Available',
        body.employmentType || 'Full-Time',
        body.workingShift || (body.market === 'US' || body.market === 'UK' ? 'US/UK Night Shift' : 'Domestic Day Shift'),
        body.highestQualification || '',
        body.specialization || '',
        JSON.stringify(body.certifications || []),
        Number(body.maxInterviewsPerDay ?? 4),
        body.profileStatus || 'Active',
        body.bio || '',
        now,
        now
      );

      if (body.skillsets?.length) {
        let rank = 1;
        for (const sk of body.skillsets) {
          const skId = generateId('ES');
          tx.prepare(`
            INSERT INTO evaluator_skillsets (
              id, evaluator_id, skill_name, category, experience_years, expertise_level, is_primary, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            skId,
            evaluatorId,
            sk.skillName.trim(),
            sk.category || 'Backend',
            Number(sk.experienceYears ?? 1),
            sk.expertiseLevel || 'Intermediate',
            sk.isPrimary === false ? 0 : 1,
            now,
            now
          );
          tx.prepare(
            'INSERT INTO skillset_preferences (id, evaluator_id, skillset_id, preference_rank, updated_at) VALUES (?, ?, ?, ?, ?)'
          ).run(generateId('PREF'), evaluatorId, skId, sk.preferenceRank ?? rank, now);
          rank++;
        }
      }

      for (const day of ALL_DAYS) {
        const dt = mappedShift?.dayTimings?.[day];
        tx.prepare(`
          INSERT INTO evaluator_availability (id, evaluator_id, day_of_week, start_time, end_time, is_available, timezone, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          generateId('WKD'),
          evaluatorId,
          day,
          dt?.start || resolvedStart,
          dt?.end || resolvedEnd,
          (dt ? dt.enabled : workingDays.includes(day)) ? 1 : 0,
          body.timezone || mappedShift?.timezone || 'Asia/Kolkata',
          now
        );
      }

      recordAudit(
        {
          userId: req.authUser!.id,
          userName: req.authUser!.name,
          userRole: req.authUser!.role,
          action: 'Evaluator Created',
          module: 'Evaluations',
          recordReference: evaluatorId,
          previousValue: '—',
          updatedValue: body.name!.trim(),
          details: `Created evaluator profile ${body.name!.trim()} (${employeeId})`,
        },
        tx
      );
    });

    res.status(201).json({ evaluator: hydrateEvaluator(evaluatorId) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create evaluator.' });
  }
});

evaluatorRouter.patch('/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, id)) {
    res.status(403).json({ error: 'Forbidden: cannot modify another evaluator profile.' });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM evaluator_profiles WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }

  const body = req.body as Partial<{
    name: string;
    contactNumber: string;
    department: string;
    team: string;
    market: string;
    employmentType: 'Full-Time' | 'Freelance';
    workingShift: 'Domestic Day Shift' | 'US/UK Night Shift' | 'Custom Shift';
    highestQualification: string;
    specialization: string;
    certifications: string[];
    maxInterviewsPerDay: number;
    profileStatus: 'Active' | 'Inactive';
    timezone: string;
    overallExperienceYears: number;
    expertiseLevel: string;
    workingDays: string[];
    workingHoursStart: string;
    workingHoursEnd: string;
    shiftId: string;
    shiftName: string;
    breakTimes: Array<{ id?: string; label: string; startTime: string; endTime: string }>;
    payrollType: 'Per Evaluation' | 'Monthly Fixed' | 'Hybrid';
    monthlySalary: number;
    ratePerEvaluation: number;
    currency: string;
    availabilityStatus: string;
    bio: string;
  }>;

  const callerIsMainAdmin = req.authUser!.role === 'MAIN_ADMIN';
  if (
    !callerIsMainAdmin &&
    (body.shiftId !== undefined ||
      body.shiftName !== undefined ||
      body.breakTimes !== undefined ||
      body.workingDays !== undefined ||
      body.workingHoursStart !== undefined ||
      body.workingHoursEnd !== undefined ||
      body.payrollType !== undefined ||
      body.monthlySalary !== undefined ||
      body.ratePerEvaluation !== undefined ||
      body.currency !== undefined)
  ) {
    res.status(403).json({
      error: 'Forbidden: Only Main Admin can assign or modify working shifts and payroll.',
    });
    return;
  }

  const now = new Date().toISOString();
  const nextName = body.name?.trim() || String(existing.name);
  const nextPhone = body.contactNumber !== undefined ? body.contactNumber.trim() : String(existing.contact_number);
  const nextStatus = body.availabilityStatus || String(existing.availability_status);

  const shiftRow =
    callerIsMainAdmin && body.shiftId
      ? (db.prepare('SELECT * FROM working_shifts WHERE id = ?').get(body.shiftId) as Record<string, unknown> | undefined)
      : undefined;

  const nextTimezone = body.timezone || (shiftRow ? String(shiftRow.timezone) : String(existing.timezone));

  const nextShiftId = callerIsMainAdmin && body.shiftId !== undefined ? body.shiftId || null : existing.shift_id ? String(existing.shift_id) : null;
  const nextShiftName = callerIsMainAdmin
    ? body.shiftName?.trim() || (shiftRow ? String(shiftRow.name) : String(existing.shift_name || 'Day Shift (IST Standard)'))
    : String(existing.shift_name || 'Day Shift (IST Standard)');
  const nextWorkingDays: string[] = callerIsMainAdmin
    ? body.workingDays || (shiftRow ? (JSON.parse(String(shiftRow.working_days_json || '[]')) as string[]) : JSON.parse(String(existing.working_days_json || '[]')))
    : (JSON.parse(String(existing.working_days_json || '[]')) as string[]);
  const nextHoursStart = callerIsMainAdmin
    ? body.workingHoursStart || (shiftRow ? String(shiftRow.start_time) : String(existing.working_hours_start))
    : String(existing.working_hours_start);
  const nextHoursEnd = callerIsMainAdmin
    ? body.workingHoursEnd || (shiftRow ? String(shiftRow.end_time) : String(existing.working_hours_end))
    : String(existing.working_hours_end);
  const nextBreaks = callerIsMainAdmin
    ? body.breakTimes !== undefined
      ? normalizeBreaks(body.breakTimes, nextWorkingDays)
      : shiftRow
      ? normalizeBreaks(JSON.parse(String(shiftRow.break_times_json || '[]')), nextWorkingDays)
      : JSON.parse(String(existing.break_times_json || '[]'))
    : JSON.parse(String(existing.break_times_json || '[]'));

  const nextPayrollType = callerIsMainAdmin && body.payrollType ? body.payrollType : String(existing.payroll_type || 'Per Evaluation');
  const nextMonthlySalary = callerIsMainAdmin && body.monthlySalary !== undefined ? Number(body.monthlySalary) : Number(existing.monthly_salary || 0);
  const nextRatePerEval = callerIsMainAdmin && body.ratePerEvaluation !== undefined ? Number(body.ratePerEvaluation) : Number(existing.rate_per_evaluation || 3200);
  const nextCurrency = callerIsMainAdmin && body.currency ? body.currency : String(existing.currency || 'INR');

  runInImmediateTransaction((tx) => {
    tx.prepare(`
      UPDATE evaluator_profiles
      SET name = ?, contact_number = ?, department = ?, team = ?, market = ?, timezone = ?,
          overall_experience_years = ?, expertise_level = ?, working_days_json = ?,
          working_hours_start = ?, working_hours_end = ?, shift_id = ?, shift_name = ?,
          break_times_json = ?, payroll_type = ?, monthly_salary = ?, rate_per_evaluation = ?, currency = ?,
          availability_status = ?, employment_type = ?, working_shift = ?, highest_qualification = ?, specialization = ?,
          certifications_json = ?, max_interviews_per_day = ?, profile_status = ?, bio = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      nextPhone,
      body.department || String(existing.department),
      body.team || String(existing.team),
      body.market || String(existing.market),
      nextTimezone,
      body.overallExperienceYears ?? Number(existing.overall_experience_years),
      body.expertiseLevel || String(existing.expertise_level),
      JSON.stringify(nextWorkingDays),
      nextHoursStart,
      nextHoursEnd,
      nextShiftId,
      nextShiftName,
      JSON.stringify(nextBreaks),
      nextPayrollType,
      nextMonthlySalary,
      nextRatePerEval,
      nextCurrency,
      nextStatus,
      body.employmentType || String(existing.employment_type),
      body.workingShift || String(existing.working_shift),
      body.highestQualification !== undefined ? body.highestQualification : String(existing.highest_qualification),
      body.specialization !== undefined ? body.specialization : String(existing.specialization),
      body.certifications ? JSON.stringify(body.certifications) : String(existing.certifications_json),
      body.maxInterviewsPerDay ?? Number(existing.max_interviews_per_day),
      body.profileStatus || String(existing.profile_status),
      body.bio !== undefined ? body.bio : String(existing.bio),
      now,
      id
    );

    if (callerIsMainAdmin && (body.shiftId !== undefined || body.workingDays !== undefined || body.workingHoursStart !== undefined || body.workingHoursEnd !== undefined)) {
      for (const day of ALL_DAYS) {
        tx.prepare(`
          INSERT INTO evaluator_availability (id, evaluator_id, day_of_week, start_time, end_time, is_available, timezone, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(evaluator_id, day_of_week) DO UPDATE SET
            start_time = excluded.start_time,
            end_time = excluded.end_time,
            is_available = excluded.is_available,
            timezone = excluded.timezone,
            updated_at = excluded.updated_at
        `).run(generateId('WKD'), id, day, nextHoursStart, nextHoursEnd, nextWorkingDays.includes(day) ? 1 : 0, nextTimezone, now);
      }
    }

    tx.prepare('UPDATE users SET name = ?, phone = ?, timezone = ?, updated_at = ? WHERE id = ?').run(
      nextName,
      nextPhone,
      nextTimezone,
      now,
      String(existing.user_id)
    );

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Evaluator Profile Updated',
        module: 'Evaluations',
        recordReference: id,
        previousValue: `${String(existing.name)} (${String(existing.availability_status)})`,
        updatedValue: `${nextName} (${nextStatus})`,
        details: `Updated evaluator profile ${id}`,
      },
      tx
    );
  });

  res.json({ evaluator: hydrateEvaluator(id) });
});

evaluatorRouter.patch('/:id/active', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const id = String(req.params.id);
  const active = req.body?.active;
  if (typeof active !== 'boolean') {
    res.status(400).json({ error: 'Active must be a boolean.' });
    return;
  }

  const found = runInImmediateTransaction((tx) => {
    const account = tx.prepare('SELECT u.id, u.active FROM users u JOIN evaluator_profiles ep ON ep.user_id = u.id WHERE ep.id = ?')
      .get(id) as { id: string; active: number } | undefined;
    if (!account) return false;
    if (Boolean(account.active) === active) return true;

    tx.prepare('UPDATE users SET active = ?, updated_at = ? WHERE id = ?')
      .run(Number(active), new Date().toISOString(), account.id);
    const actor = req.authUser!;
    recordAudit({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      action: 'Evaluator Account Status Updated',
      module: 'Evaluations',
      recordReference: id,
      previousValue: account.active ? 'Active' : 'Inactive',
      updatedValue: active ? 'Active' : 'Inactive',
      details: `Updated account status for evaluator ${id}`,
    }, tx);
    return true;
  });

  if (!found) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }
  res.json({ evaluator: hydrateEvaluator(id) });
});

evaluatorRouter.delete('/:id', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT name FROM evaluator_profiles WHERE id = ?').get(id) as { name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }
  db.prepare('DELETE FROM evaluator_profiles WHERE id = ?').run(id);
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Evaluator Removed',
    module: 'Evaluations',
    recordReference: id,
    previousValue: existing.name,
    updatedValue: 'Deleted',
    details: `Removed evaluator ${existing.name}`,
  });
  res.json({ ok: true });
});

// ---------- Skillset & Preference Management ----------

evaluatorRouter.post('/:id/skillsets', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden: cannot modify another evaluator skillsets.' });
    return;
  }
  const { skillName, category, experienceYears, expertiseLevel, isPrimary, preferenceRank } = req.body as {
    skillName?: string;
    category?: string;
    experienceYears?: number;
    expertiseLevel?: string;
    isPrimary?: boolean;
    preferenceRank?: number;
  };

  if (!skillName?.trim() || experienceYears === undefined || experienceYears < 0) {
    res.status(400).json({ error: 'Valid skillName and non-negative experienceYears are required.' });
    return;
  }

  const now = new Date().toISOString();
  const skillId = generateId('ES');

  try {
    runInImmediateTransaction((tx) => {
      const existingMax = (
        tx
          .prepare('SELECT COALESCE(MAX(preference_rank), 0) as maxRank FROM skillset_preferences WHERE evaluator_id = ?')
          .get(evaluatorId) as { maxRank: number }
      ).maxRank;

      tx.prepare(`
        INSERT INTO evaluator_skillsets (
          id, evaluator_id, skill_name, category, experience_years, expertise_level, is_primary, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        skillId,
        evaluatorId,
        skillName.trim(),
        category || 'Backend',
        Number(experienceYears),
        expertiseLevel || 'Intermediate',
        isPrimary === false ? 0 : 1,
        now,
        now
      );

      const targetRank = preferenceRank && preferenceRank >= 1 ? Math.min(preferenceRank, existingMax + 1) : existingMax + 1;
      if (targetRank <= existingMax) {
        // Shift ranks >= targetRank up cleanly using negative temporary ranks
        const toShift = tx
          .prepare('SELECT id, preference_rank FROM skillset_preferences WHERE evaluator_id = ? AND preference_rank >= ? ORDER BY preference_rank DESC')
          .all(evaluatorId, targetRank) as Array<{ id: string; preference_rank: number }>;
        for (const r of toShift) {
          tx.prepare('UPDATE skillset_preferences SET preference_rank = ? WHERE id = ?').run(r.preference_rank + 1, r.id);
        }
      }

      tx.prepare(
        'INSERT INTO skillset_preferences (id, evaluator_id, skillset_id, preference_rank, updated_at) VALUES (?, ?, ?, ?, ?)'
      ).run(generateId('PREF'), evaluatorId, skillId, targetRank, now);

      recordAudit(
        {
          userId: req.authUser!.id,
          userName: req.authUser!.name,
          userRole: req.authUser!.role,
          action: 'Skillset Added',
          module: 'Evaluations',
          recordReference: evaluatorId,
          previousValue: '—',
          updatedValue: `${skillName.trim()} (${experienceYears}y, ${expertiseLevel || 'Intermediate'}, Rank #${targetRank})`,
          details: `Added skillset ${skillName.trim()} to evaluator ${evaluatorId}`,
        },
        tx
      );
    });

    res.status(201).json({ evaluator: hydrateEvaluator(evaluatorId), skillId });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to add skillset.' });
  }
});

evaluatorRouter.patch('/:id/skillsets/:skillId', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  const skillId = String(req.params.skillId);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM evaluator_skillsets WHERE id = ? AND evaluator_id = ?')
    .get(skillId, evaluatorId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Skillset not found.' });
    return;
  }

  const { skillName, category, experienceYears, expertiseLevel, isPrimary } = req.body as Partial<{
    skillName: string;
    category: string;
    experienceYears: number;
    expertiseLevel: string;
    isPrimary: boolean;
  }>;

  if (experienceYears !== undefined && experienceYears < 0) {
    res.status(400).json({ error: 'Experience years must be non-negative.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE evaluator_skillsets
    SET skill_name = ?, category = ?, experience_years = ?, expertise_level = ?, is_primary = ?, updated_at = ?
    WHERE id = ? AND evaluator_id = ?
  `).run(
    skillName?.trim() || String(existing.skill_name),
    category || String(existing.category),
    experienceYears ?? Number(existing.experience_years),
    expertiseLevel || String(existing.expertise_level),
    isPrimary !== undefined ? (isPrimary ? 1 : 0) : Number(existing.is_primary),
    now,
    skillId,
    evaluatorId
  );

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Skillset Updated',
    module: 'Evaluations',
    recordReference: evaluatorId,
    previousValue: `${String(existing.skill_name)} (${existing.experience_years}y ${existing.expertise_level})`,
    updatedValue: `${skillName?.trim() || String(existing.skill_name)} (${experienceYears ?? existing.experience_years}y ${expertiseLevel || existing.expertise_level})`,
    details: `Updated skillset ${skillId} for evaluator ${evaluatorId}`,
  });

  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

// Candidate switching permission and audited replacement workflow
evaluatorRouter.put('/:id/switch-permission', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const evaluatorId = String(req.params.id);
  const enabled = req.body?.enabled;
  if (typeof enabled !== 'boolean') {
    res.status(400).json({ error: 'enabled must be a boolean.' });
    return;
  }
  const db = getDb();
  const evaluator = db.prepare('SELECT name FROM evaluator_profiles WHERE id=?').get(evaluatorId) as { name: string } | undefined;
  if (!evaluator) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO evaluator_candidate_switch_permissions (evaluator_id, enabled, updated_by, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(evaluator_id) DO UPDATE SET enabled=excluded.enabled, updated_by=excluded.updated_by, updated_at=excluded.updated_at
  `).run(evaluatorId, enabled ? 1 : 0, req.authUser!.name, now);
  db.prepare('UPDATE evaluator_profiles SET candidate_switch_permission=?, updated_at=? WHERE id=?')
    .run(enabled ? 1 : 0, now, evaluatorId);
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Candidate Switching Permission Updated',
    module: 'Evaluations',
    recordReference: evaluatorId,
    previousValue: enabled ? 'Disabled' : 'Enabled',
    updatedValue: enabled ? 'Enabled' : 'Disabled',
    details: `${enabled ? 'Enabled' : 'Disabled'} candidate switching for ${evaluator.name}`,
  });
  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

evaluatorRouter.post('/switch-candidate', requireAuth, requireRole('EVALUATOR', 'EVALUATOR_ADMIN', 'MAIN_ADMIN'), async (req, res) => {
  const body = req.body as {
    interviewId?: string;
    replacementEvaluatorId?: string;
    reason?: string;
  };
  if (!body.interviewId || !body.replacementEvaluatorId || !body.reason?.trim()) {
    res.status(400).json({ error: 'interviewId, replacementEvaluatorId, and reason are required.' });
    return;
  }
  const db = getDb();
  const interview = db.prepare(`
    SELECT i.*, c.name as candidate_name
    FROM interview_schedules i JOIN candidates c ON c.id=i.candidate_id
    WHERE i.id=?
  `).get(body.interviewId) as Record<string, unknown> | undefined;
  if (!interview) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const originalEvaluatorId = interview.evaluator_id ? String(interview.evaluator_id) : '';
  if (req.authUser!.role === 'EVALUATOR') {
    if (!req.authUser!.evaluatorId || req.authUser!.evaluatorId !== originalEvaluatorId) {
      res.status(403).json({ error: 'You can only switch candidates assigned to you.' });
      return;
    }
    const permission = db.prepare(`
      SELECT enabled FROM evaluator_candidate_switch_permissions WHERE evaluator_id=? 
    `).get(originalEvaluatorId) as { enabled: number } | undefined;
    if (!permission?.enabled) {
      res.status(403).json({ error: 'Candidate switching permission is not enabled for this evaluator.' });
      return;
    }
  }
  if (!originalEvaluatorId || originalEvaluatorId === body.replacementEvaluatorId) {
    res.status(400).json({ error: 'Select a different eligible evaluator.' });
    return;
  }
  const replacement = db.prepare('SELECT id,name,availability_status FROM evaluator_profiles WHERE id=?')
    .get(body.replacementEvaluatorId) as { id: string; name: string; availability_status: string } | undefined;
  if (!replacement) {
    res.status(404).json({ error: 'Replacement evaluator not found.' });
    return;
  }
  if (replacement.availability_status !== 'Available') {
    res.status(409).json({ error: `${replacement.name} is not currently available.` });
    return;
  }
  if (!interview.scheduled_start || !interview.scheduled_end) {
    res.status(400).json({ error: 'The interview must already have a scheduled date and time.' });
    return;
  }
  const validation = validateEvaluatorSlot({
    evaluatorId: body.replacementEvaluatorId,
    startIso: String(interview.scheduled_start),
    endIso: String(interview.scheduled_end),
    ignoreInterviewId: body.interviewId,
  });
  if (!validation.valid) {
    res.status(409).json({ error: validation.reason || 'Replacement evaluator has a scheduling conflict.' });
    return;
  }
  const requiredSkills = JSON.parse(String(interview.required_skills_json || '[]')) as string[];
  const replacementSkills = db.prepare('SELECT skill_name FROM evaluator_skillsets WHERE evaluator_id=?')
    .all(body.replacementEvaluatorId) as Array<{ skill_name: string }>;
  const skillNames = new Set(replacementSkills.map((s) => s.skill_name));
  if (requiredSkills.some((skill) => !skillNames.has(skill))) {
    res.status(409).json({ error: 'Replacement evaluator does not match all required candidate skills.' });
    return;
  }

  const result = await assignAndScheduleInterview({
    interviewId: body.interviewId,
    evaluatorId: body.replacementEvaluatorId,
    startIso: String(interview.scheduled_start),
    endIso: String(interview.scheduled_end),
    timezone: String(interview.timezone || 'UTC'),
    meetingPlatform: interview.meeting_platform ? String(interview.meeting_platform) as 'Zoom' | 'Microsoft Teams' | 'Google Meet' : 'Zoom',
    isManualOverride: false,
    overrideReason: body.reason.trim(),
    actor: {
      id: req.authUser!.id,
      name: req.authUser!.name,
      role: req.authUser!.role,
    },
  });
  if (!result.ok) {
    res.status(result.statusCode).json({ error: result.error });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO evaluator_candidate_switch_history (
      id,candidate_id,interview_id,original_evaluator_id,replacement_evaluator_id,
      initiated_by_user_id,reason,switched_at,audit_details
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('SWH'), String(interview.candidate_id), body.interviewId,
    originalEvaluatorId, body.replacementEvaluatorId, req.authUser!.id,
    body.reason.trim(), now, `Switched ${String(interview.candidate_name)} after availability or scheduling review`
  );
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Candidate Evaluator Switched',
    module: 'Evaluations',
    recordReference: body.interviewId,
    previousValue: originalEvaluatorId,
    updatedValue: body.replacementEvaluatorId,
    details: body.reason.trim(),
  });
  res.json({
    ok: true,
    replacementEvaluatorId: body.replacementEvaluatorId,
    originalEvaluatorId,
  });
});

evaluatorRouter.get('/switch-history/list', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT h.*, c.name as candidate_name, i.applied_position,
           oe.name as original_evaluator_name, re.name as replacement_evaluator_name
    FROM evaluator_candidate_switch_history h
    JOIN candidates c ON c.id=h.candidate_id
    JOIN interview_schedules i ON i.id=h.interview_id
    JOIN evaluator_profiles oe ON oe.id=h.original_evaluator_id
    JOIN evaluator_profiles re ON re.id=h.replacement_evaluator_id
    ORDER BY h.switched_at DESC
  `).all() as Array<Record<string, unknown>>;
  res.json({
    history: rows.map((r) => ({
      id: String(r.id),
      candidateId: String(r.candidate_id),
      candidateName: String(r.candidate_name),
      interviewId: String(r.interview_id),
      appliedPosition: String(r.applied_position),
      originalEvaluatorId: String(r.original_evaluator_id),
      originalEvaluatorName: String(r.original_evaluator_name),
      replacementEvaluatorId: String(r.replacement_evaluator_id),
      replacementEvaluatorName: String(r.replacement_evaluator_name),
      reason: String(r.reason),
      switchedAt: String(r.switched_at),
      auditDetails: String(r.audit_details),
    })),
  });
});

evaluatorRouter.delete('/:id/skillsets/:skillId', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  const skillId = String(req.params.skillId);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const db = getDb();
  const existing = db
    .prepare('SELECT skill_name FROM evaluator_skillsets WHERE id = ? AND evaluator_id = ?')
    .get(skillId, evaluatorId) as { skill_name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Skillset not found.' });
    return;
  }

  const now = new Date().toISOString();
  runInImmediateTransaction((tx) => {
    tx.prepare('DELETE FROM evaluator_skillsets WHERE id = ? AND evaluator_id = ?').run(skillId, evaluatorId);
    // Re-number remaining preference ranks 1..N cleanly
    const remaining = tx
      .prepare('SELECT skillset_id FROM skillset_preferences WHERE evaluator_id = ? ORDER BY preference_rank ASC')
      .all(evaluatorId) as Array<{ skillset_id: string }>;
    tx.prepare('DELETE FROM skillset_preferences WHERE evaluator_id = ?').run(evaluatorId);
    const insPref = tx.prepare(
      'INSERT INTO skillset_preferences (id, evaluator_id, skillset_id, preference_rank, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    remaining.forEach((r, idx) => {
      insPref.run(generateId('PREF'), evaluatorId, r.skillset_id, idx + 1, now);
    });

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Skillset Removed',
        module: 'Evaluations',
        recordReference: evaluatorId,
        previousValue: existing.skill_name,
        updatedValue: 'Removed',
        details: `Removed skillset ${existing.skill_name} from evaluator ${evaluatorId}`,
      },
      tx
    );
  });

  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

evaluatorRouter.put('/:id/skillsets/preferences', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const { orderedSkillsetIds } = req.body as { orderedSkillsetIds?: string[] };
  if (!Array.isArray(orderedSkillsetIds) || orderedSkillsetIds.length === 0) {
    res.status(400).json({ error: 'orderedSkillsetIds array is required.' });
    return;
  }

  const now = new Date().toISOString();
  runInImmediateTransaction((tx) => {
    const owned = tx
      .prepare('SELECT id FROM evaluator_skillsets WHERE evaluator_id = ?')
      .all(evaluatorId) as Array<{ id: string }>;
    const ownedIds = new Set(owned.map((o) => o.id));
    for (const sid of orderedSkillsetIds) {
      if (!ownedIds.has(sid)) {
        throw new Error(`Skillset ${sid} does not belong to evaluator ${evaluatorId}`);
      }
    }

    // Include any unlisted skills at the end so uniqueness is never violated
    const fullOrder = [...orderedSkillsetIds, ...owned.map((o) => o.id).filter((id) => !orderedSkillsetIds.includes(id))];

    tx.prepare('DELETE FROM skillset_preferences WHERE evaluator_id = ?').run(evaluatorId);
    const ins = tx.prepare(
      'INSERT INTO skillset_preferences (id, evaluator_id, skillset_id, preference_rank, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    fullOrder.forEach((sid, idx) => {
      ins.run(generateId('PREF'), evaluatorId, sid, idx + 1, now);
    });

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Skillset Preferences Reordered',
        module: 'Evaluations',
        recordReference: evaluatorId,
        previousValue: 'Previous Priority Order',
        updatedValue: `Top #1: ${fullOrder[0]}`,
        details: `Updated skillset preference rankings for evaluator ${evaluatorId}`,
      },
      tx
    );
  });

  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

// ---------- Availability Management ----------

evaluatorRouter.get('/:id/availability', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden: cannot access another evaluator availability.' });
    return;
  }
  const ev = hydrateEvaluator(evaluatorId);
  if (!ev) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }
  res.json({
    evaluatorId: ev.id,
    availabilityStatus: ev.availabilityStatus,
    timezone: ev.timezone,
    weeklyAvailability: ev.weeklyAvailability,
    slots: ev.slots,
  });
});

evaluatorRouter.put('/:id/availability/weekly', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const { availabilityStatus, timezone, days } = req.body as {
    availabilityStatus?: 'Available' | 'Unavailable' | 'Busy';
    timezone?: string;
    days?: Array<{ dayOfWeek: string; startTime: string; endTime: string; isAvailable: boolean }>;
  };

  if (days && Array.isArray(days) && !isAdminRole(req.authUser!.role)) {
    res.status(403).json({
      error: 'Forbidden: Working shift days and hours are assigned by Technical Evaluator Admin.',
    });
    return;
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM evaluator_profiles WHERE id = ?').get(evaluatorId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Evaluator not found.' });
    return;
  }

  const now = new Date().toISOString();
  const nextTz = timezone || String(existing.timezone);
  const nextStatus = availabilityStatus || String(existing.availability_status);

  runInImmediateTransaction((tx) => {
    if (days && Array.isArray(days)) {
      const workingDays: string[] = [];
      for (const d of days) {
        if (!(ALL_DAYS as readonly string[]).includes(d.dayOfWeek)) continue;
        if (d.isAvailable) workingDays.push(d.dayOfWeek);
        tx.prepare(`
          INSERT INTO evaluator_availability (id, evaluator_id, day_of_week, start_time, end_time, is_available, timezone, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(evaluator_id, day_of_week) DO UPDATE SET
            start_time = excluded.start_time,
            end_time = excluded.end_time,
            is_available = excluded.is_available,
            timezone = excluded.timezone,
            updated_at = excluded.updated_at
        `).run(generateId('WKD'), evaluatorId, d.dayOfWeek, d.startTime, d.endTime, d.isAvailable ? 1 : 0, nextTz, now);
      }

      const firstAvail = days.find((d) => d.isAvailable);
      tx.prepare(`
        UPDATE evaluator_profiles
        SET availability_status = ?, timezone = ?, working_days_json = ?,
            working_hours_start = COALESCE(?, working_hours_start),
            working_hours_end = COALESCE(?, working_hours_end),
            updated_at = ?
        WHERE id = ?
      `).run(
        nextStatus,
        nextTz,
        JSON.stringify(workingDays),
        firstAvail?.startTime || null,
        firstAvail?.endTime || null,
        now,
        evaluatorId
      );
    } else {
      tx.prepare('UPDATE evaluator_profiles SET availability_status = ?, timezone = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        nextTz,
        now,
        evaluatorId
      );
    }

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: isAdminRole(req.authUser!.role) && req.authUser!.evaluatorId !== evaluatorId
          ? 'Admin Override: Evaluator Availability Updated'
          : 'Evaluator Availability Updated',
        module: 'Scheduling',
        recordReference: evaluatorId,
        previousValue: String(existing.availability_status),
        updatedValue: nextStatus,
        details: `Updated weekly working schedule & status (${nextStatus}) for evaluator ${evaluatorId}`,
      },
      tx
    );
  });

  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

evaluatorRouter.post('/:id/availability/slots', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const { title, slotType, start, end, recurring, timezone, reason } = req.body as {
    title?: string;
    slotType?: 'available' | 'unavailable' | 'leave' | 'holiday';
    start?: string;
    end?: string;
    recurring?: 'none' | 'weekly';
    timezone?: string;
    reason?: string;
  };

  if (!start || !end || new Date(end) <= new Date(start)) {
    res.status(400).json({ error: 'Valid start and end ISO timestamps (end > start) are required.' });
    return;
  }
  const type = slotType || 'available';
  if (!['available', 'unavailable', 'leave', 'holiday'].includes(type)) {
    res.status(400).json({ error: 'Invalid slotType.' });
    return;
  }

  const now = new Date().toISOString();
  const slotId = generateId('AV');
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();

  try {
    runInImmediateTransaction((tx) => {
      // Prevent silently blocking over an existing scheduled interview (Rule 5.3)
      if (type !== 'available') {
        const overlappingInterviews = tx
          .prepare(
            `SELECT i.id, c.name as candidate_name, i.scheduled_start, i.scheduled_end
             FROM interview_schedules i
             JOIN candidates c ON c.id = i.candidate_id
             WHERE i.evaluator_id = ? AND i.status NOT IN ('Cancelled', 'No Show')
               AND i.scheduled_start IS NOT NULL AND i.scheduled_end IS NOT NULL`
          )
          .all(evaluatorId) as Array<{ id: string; candidate_name: string; scheduled_start: string; scheduled_end: string }>;

        for (const iv of overlappingInterviews) {
          const ivStart = new Date(iv.scheduled_start).getTime();
          const ivEnd = new Date(iv.scheduled_end).getTime();
          if (startMs < ivEnd && endMs > ivStart) {
            throw new Error(
              `Cannot block time over scheduled interview ${iv.id} (${iv.candidate_name}). Reschedule or cancel the interview first.`
            );
          }
        }
      }

      tx.prepare(`
        INSERT INTO evaluator_blocked_slots (
          id, evaluator_id, title, slot_type, start_iso, end_iso, recurring, timezone,
          evaluation_id, reason, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
      `).run(
        slotId,
        evaluatorId,
        title?.trim() || (type === 'available' ? 'Available Slot' : `Blocked (${type})`),
        type,
        start,
        end,
        recurring || 'none',
        timezone || 'UTC',
        reason || '',
        req.authUser!.name,
        now
      );

      // Also mirror on calendar_events
      tx.prepare(`
        INSERT INTO calendar_events (
          id, interview_id, evaluator_id, client_id, client_name, title, event_type,
          start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
        ) VALUES (?, NULL, ?, NULL, '', ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
      `).run(
        `CAL-${slotId}`,
        evaluatorId,
        title?.trim() || type,
        type,
        start,
        end,
        type === 'available' ? 'Available' : 'Unavailable',
        now,
        now
      );

      recordAudit(
        {
          userId: req.authUser!.id,
          userName: req.authUser!.name,
          userRole: req.authUser!.role,
          action: `Availability Slot Added (${type})`,
          module: 'Scheduling',
          recordReference: slotId,
          previousValue: '—',
          updatedValue: `${start} -> ${end}`,
          details: `Added ${type} slot for evaluator ${evaluatorId}`,
        },
        tx
      );
    });

    res.status(201).json({ evaluator: hydrateEvaluator(evaluatorId), slotId });
  } catch (err) {
    res.status(409).json({ error: err instanceof Error ? err.message : 'Slot conflict detected.' });
  }
});

evaluatorRouter.delete('/:id/availability/slots/:slotId', requireAuth, (req, res) => {
  const evaluatorId = String(req.params.id);
  const slotId = String(req.params.slotId);
  if (!assertEvaluatorOwnershipOrAdmin(req, evaluatorId)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const db = getDb();
  const slot = db
    .prepare('SELECT * FROM evaluator_blocked_slots WHERE id = ? AND evaluator_id = ?')
    .get(slotId, evaluatorId) as { id: string; slot_type: string; title: string } | undefined;

  if (!slot) {
    res.status(404).json({ error: 'Slot not found.' });
    return;
  }
  if (slot.slot_type === 'booked') {
    res.status(409).json({ error: 'Booked interview reservations cannot be removed directly. Cancel or reschedule the interview.' });
    return;
  }

  db.prepare('DELETE FROM evaluator_blocked_slots WHERE id = ?').run(slotId);
  db.prepare('DELETE FROM calendar_events WHERE id = ?').run(`CAL-${slotId}`);

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Availability Slot Removed',
    module: 'Scheduling',
    recordReference: slotId,
    previousValue: slot.title,
    updatedValue: 'Removed',
    details: `Removed availability slot ${slotId} for evaluator ${evaluatorId}`,
  });

  res.json({ evaluator: hydrateEvaluator(evaluatorId) });
});

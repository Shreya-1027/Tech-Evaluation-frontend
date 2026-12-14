import express from 'express';
import { getDb, runInImmediateTransaction } from '../db/connection.ts';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.ts';
import { createNotification, recordAudit } from '../services/auditService.ts';
import { generateId } from '../utils/crypto.ts';

export const candidateRouter = express.Router();

const RESUME_CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function getSafeResumeFileName(name: string): string {
  return name.replace(/[\\/\r\n\0<>:"|?*]/g, '_').trim() || 'resume';
}

function getResumeContentDisposition(fileName: string): string {
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  const encodedName = encodeURIComponent(fileName).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`;
}

function isValidResume(data: unknown, name: unknown): data is string {
  const maxBytes = 10 * 1024 * 1024;
  return typeof data === 'string' && typeof name === 'string' &&
    /\.(pdf|docx?)$/i.test(name) && data.length <= 4 * Math.ceil(maxBytes / 3) &&
    data.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(data) &&
    Buffer.byteLength(data, 'base64') <= maxBytes;
}

function hydrateCandidate(candidateId: string) {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.id, c.name, c.email, c.phone, c.applied_position, c.client_id, c.client_name,
              c.department, c.team, c.market, c.required_experience_years, c.interview_duration_mins,
              c.preferred_date, c.preferred_time, c.job_description, c.resume_name, c.resume_text,
              c.evaluation_status, c.current_company, c.notice_period, c.location, c.summary,
              c.created_at, c.recruiter_name, c.recruiter_invite_link, c.recruiter_invite_platform,
              c.resume_file IS NOT NULL as has_resume_file,
              i.id as interview_id, i.evaluator_id, ep.name as evaluator_name,
              i.scheduled_start, i.scheduled_end, i.meeting_platform, i.meeting_link, i.status as interview_status
       FROM candidates c
       LEFT JOIN interview_schedules i ON i.candidate_id = c.id AND i.status != 'Cancelled'
       LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
       WHERE c.id = ?
       ORDER BY i.requested_at DESC
       LIMIT 1`
    )
    .get(candidateId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const reqSkills = db
    .prepare('SELECT skill_name, is_primary, min_experience_years FROM candidate_required_skillsets WHERE candidate_id = ?')
    .all(candidateId) as Array<{ skill_name: string; is_primary: number; min_experience_years: number }>;
  const holdHistory = db
    .prepare(
      'SELECT id, action, reason, performed_by_name, performed_at FROM candidate_submission_hold_history WHERE candidate_id = ? ORDER BY performed_at DESC'
    )
    .all(candidateId) as Array<{ id: string; action: 'Held' | 'Released'; reason: string; performed_by_name: string; performed_at: string }>;

  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone || ''),
    appliedPosition: String(row.applied_position),
    clientId: String(row.client_id),
    clientName: String(row.client_name),
    department: String(row.department),
    team: String(row.team),
    market: String(row.market),
    requiredExperienceYears: Number(row.required_experience_years),
    interviewDurationMins: Number(row.interview_duration_mins),
    preferredDate: row.preferred_date ? String(row.preferred_date) : '',
    preferredTime: row.preferred_time ? String(row.preferred_time) : '',
    jobDescription: String(row.job_description || ''),
    resumeName: String(row.resume_name || ''),
    resumeUrl: row.resume_url ? String(row.resume_url) : '',
    resumeText: String(row.resume_text || ''),
    hasResumeFile: Boolean(row.has_resume_file),
    recruiterName: String(row.recruiter_name || ''),
    evaluationStatus: String(row.evaluation_status),
    currentCompany: String(row.current_company || ''),
    noticePeriod: String(row.notice_period || ''),
    location: String(row.location || ''),
    summary: String(row.summary || ''),
    createdDate: String(row.created_at),
    interviewId: row.interview_id ? String(row.interview_id) : null,
    assignedEvaluatorId: row.evaluator_id ? String(row.evaluator_id) : null,
    assignedEvaluatorName: row.evaluator_name ? String(row.evaluator_name) : null,
    scheduledStart: row.scheduled_start ? String(row.scheduled_start) : null,
    meetingPlatform: row.meeting_platform ? String(row.meeting_platform) : null,
    recruiterInviteLink: row.recruiter_invite_link ? String(row.recruiter_invite_link) : null,
    recruiterInvitePlatform: row.recruiter_invite_platform ? String(row.recruiter_invite_platform) : null,
    primarySkills: reqSkills.filter((s) => s.is_primary === 1).map((s) => s.skill_name),
    secondarySkills: reqSkills.filter((s) => s.is_primary === 0).map((s) => s.skill_name),
    requiredSkillsets: reqSkills.map((s) => ({
      skillName: s.skill_name,
      isPrimary: Boolean(s.is_primary),
      minExperienceYears: Number(s.min_experience_years),
    })),
    submissionHeld: Boolean(row.submission_held),
    holdReason: row.hold_reason ? String(row.hold_reason) : '',
    heldByName: row.held_by_name ? String(row.held_by_name) : '',
    heldAt: row.held_at ? String(row.held_at) : '',
    holdHistory: holdHistory.map((h) => ({
      id: h.id,
      action: h.action,
      reason: h.reason,
      performedByName: h.performed_by_name,
      performedAt: h.performed_at,
    })),
  };
}

candidateRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;

  let rows: Array<{ id: string }>;
  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.json({ candidates: [] });
      return;
    }
    rows = db
      .prepare(
        `SELECT DISTINCT c.id FROM candidates c
         JOIN interview_schedules i ON i.candidate_id = c.id
         WHERE i.evaluator_id = ?
         ORDER BY c.created_at DESC`
      )
      .all(user.evaluatorId) as Array<{ id: string }>;
  } else if (isAdminRole(user.role) || user.role === 'RECRUITER') {
    rows = db.prepare('SELECT id FROM candidates ORDER BY created_at DESC').all() as Array<{ id: string }>;
  } else {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const candidates = rows.map((r) => hydrateCandidate(r.id)).filter(Boolean);
  res.json({ candidates });
});

candidateRouter.get('/:id', requireAuth, (req, res) => {
  const id = String(req.params.id);
  const user = req.authUser!;
  if (user.role === 'EVALUATOR') {
    const db = getDb();
    const assigned = db
      .prepare('SELECT 1 FROM interview_schedules WHERE candidate_id = ? AND evaluator_id = ?')
      .get(id, user.evaluatorId || '');
    if (!assigned) {
      res.status(403).json({ error: 'Forbidden: candidate is not assigned to you.' });
      return;
    }
  }
  const cand = hydrateCandidate(id);
  if (!cand) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }
  res.json({ candidate: cand });
});

candidateRouter.get('/:id/resume', requireAuth, requireRole('MAIN_ADMIN', 'EVALUATOR_ADMIN', 'RECRUITER'), (req, res) => {
  const resume = getDb().prepare('SELECT resume_name, resume_file FROM candidates WHERE id = ?')
    .get(String(req.params.id)) as { resume_name: string; resume_file: Uint8Array | null } | undefined;
  if (!resume?.resume_file) {
    res.status(404).json({ error: 'Resume file is unavailable.' });
    return;
  }
  const fileName = getSafeResumeFileName(resume.resume_name);
  const extension = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
  const contentType = RESUME_CONTENT_TYPES[extension];
  if (!contentType) {
    res.status(415).json({ error: 'This resume file type is not supported.' });
    return;
  }
  const file = Buffer.from(resume.resume_file);
  if (file.length === 0) {
    res.status(422).json({ error: 'The stored resume file is empty or corrupted.' });
    return;
  }
  res.set({
    'Cache-Control': 'private, no-store',
    'Content-Type': contentType,
    'Content-Disposition': getResumeContentDisposition(fileName),
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(file);
});

candidateRouter.post('/', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (req, res) => {
  const body = req.body as {
    name?: string;
    email?: string;
    phone?: string;
    appliedPosition?: string;
    clientId?: string;
    clientName?: string;
    department?: string;
    team?: string;
    market?: string;
    requiredExperienceYears?: number;
    interviewDurationMins?: number;
    preferredDate?: string;
    preferredTime?: string;
    jobDescription?: string;
    resumeName?: string;
    resumeText?: string;
    resumeBase64?: string;
    primarySkills?: string[];
    secondarySkills?: string[];
    currentCompany?: string;
    location?: string;
    summary?: string;
    createInterviewRequest?: boolean;
    priority?: 'Standard' | 'Priority' | 'Urgent';
    instructions?: string;
    recruiterInviteLink?: string;
    recruiterInvitePlatform?: string;
  };

  const resumeBase64 = body.resumeBase64;
  if (resumeBase64 !== undefined && !isValidResume(resumeBase64, body.resumeName)) {
    res.status(400).json({ error: 'Attach a PDF, DOC, or DOCX resume up to 10 MB.' });
    return;
  }

  if (!body.name?.trim() || !body.email?.includes('@') || !body.appliedPosition?.trim()) {
    res.status(400).json({ error: 'Candidate name, valid email, and appliedPosition are required.' });
    return;
  }
  const primarySkills = (body.primarySkills || []).map((s) => s.trim()).filter(Boolean);
  const secondarySkills = (body.secondarySkills || []).map((s) => s.trim()).filter(Boolean);
  if (primarySkills.length === 0 && secondarySkills.length === 0) {
    res.status(400).json({ error: 'At least one required technical skill is required.' });
    return;
  }

  const db = getDb();
  let clientRow: { id: string; name: string; market: string } | undefined;
  if (body.clientId) {
    clientRow = db.prepare('SELECT id, name, market FROM clients WHERE id = ?').get(body.clientId) as
      | { id: string; name: string; market: string }
      | undefined;
  } else if (body.clientName) {
    clientRow = db.prepare('SELECT id, name, market FROM clients WHERE name = ?').get(body.clientName) as
      | { id: string; name: string; market: string }
      | undefined;
  } else {
    clientRow = db.prepare('SELECT id, name, market FROM clients WHERE active = 1 LIMIT 1').get() as
      | { id: string; name: string; market: string }
      | undefined;
  }

  if (!clientRow) {
    res.status(400).json({ error: 'Valid client is required.' });
    return;
  }

  const now = new Date().toISOString();
  const candId = generateId('CND');
  const shouldCreateRequest = body.createInterviewRequest !== false;
  const initialStatus = shouldCreateRequest ? 'Evaluation Requested' : 'Draft';
  const reqExp = Number(body.requiredExperienceYears ?? 3);
  const durationMins = Number(body.interviewDurationMins ?? 60);

  const recruiterInviteLink = body.recruiterInviteLink?.trim() || null;
  const recruiterInvitePlatform = body.recruiterInvitePlatform?.trim() || null;

  runInImmediateTransaction((tx) => {
    tx.prepare(`
      INSERT INTO candidates (
        id, name, email, phone, applied_position, client_id, client_name, department, team, market,
        required_experience_years, interview_duration_mins, preferred_date, preferred_time,
        job_description, resume_name, resume_text, evaluation_status, current_company,
        notice_period, location, summary, recruiter_id, recruiter_name, recruiter_invite_link,
        recruiter_invite_platform, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '30 Days', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      candId,
      body.name!.trim(),
      body.email!.trim(),
      body.phone?.trim() || '',
      body.appliedPosition!.trim(),
      clientRow!.id,
      clientRow!.name,
      body.department || 'Backend Engineering',
      body.team || 'Core APIs',
      body.market || clientRow!.market || 'Domestic',
      reqExp,
      durationMins,
      body.preferredDate || null,
      body.preferredTime || null,
      body.jobDescription || '',
      body.resumeName ?? '',
      body.resumeText || '',
      initialStatus,
      body.currentCompany || '',
      body.location || '',
      body.summary || `${reqExp}+ yrs required across ${[...primarySkills, ...secondarySkills].join(', ')}`,
      req.authUser!.id,
      req.authUser!.name,
      recruiterInviteLink,
      recruiterInvitePlatform,
      now,
      now
    );

    if (resumeBase64 !== undefined) {
      tx.prepare('UPDATE candidates SET resume_file = ? WHERE id = ?').run(Buffer.from(resumeBase64, 'base64'), candId);
    }

    const insertSkill = tx.prepare(`
      INSERT INTO candidate_required_skillsets (id, candidate_id, skill_name, is_primary, min_experience_years)
      VALUES (?, ?, ?, ?, ?)
    `);
    const seen = new Set<string>();
    for (const s of primarySkills) {
      if (seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase());
      insertSkill.run(generateId('CS'), candId, s, 1, reqExp);
    }
    for (const s of secondarySkills) {
      if (seen.has(s.toLowerCase())) continue;
      seen.add(s.toLowerCase());
      insertSkill.run(generateId('CS'), candId, s, 0, Math.max(1, reqExp - 2));
    }

    if (shouldCreateRequest) {
      const intId = generateId('INT');
      const invitePlatform =
        recruiterInvitePlatform && ['Zoom', 'Microsoft Teams', 'Google Meet'].includes(recruiterInvitePlatform)
          ? recruiterInvitePlatform
          : null;
      tx.prepare(`
        INSERT INTO interview_schedules (
          id, candidate_id, evaluator_id, client_id, applied_position, required_skills_json,
          required_experience_years, duration_mins, timezone, meeting_platform, meeting_link,
          recruiter_invite_link, invite_sent_by, status, instructions, priority,
          workflow_step_index, requested_at, updated_at
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'Asia/Kolkata', ?, ?, ?, ?, 'Evaluation Requested', ?, ?, 1, ?, ?)
      `).run(
        intId,
        candId,
        clientRow!.id,
        body.appliedPosition!.trim(),
        JSON.stringify([...primarySkills, ...secondarySkills]),
        reqExp,
        durationMins,
        invitePlatform,
        recruiterInviteLink,
        recruiterInviteLink,
        `${req.authUser!.name} (${req.authUser!.role === 'RECRUITER' ? 'Recruiter' : req.authUser!.role})`,
        body.instructions || `Assess ${[...primarySkills, ...secondarySkills].join(', ')} for ${clientRow!.name}.`,
        body.priority || 'Standard',
        now,
        now
      );

      createNotification(
        {
          title: 'Candidate Awaiting Evaluator Assignment',
          message: `${body.name!.trim()} (${clientRow!.name} — ${body.appliedPosition!.trim()}) is ready for evaluator matching.`,
          category: 'Evaluation Request',
          targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
          relatedPath: '/matching',
          relatedRecordId: candId,
        },
        tx
      );
    }

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Candidate Registered',
        module: 'Candidates',
        recordReference: candId,
        previousValue: '—',
        updatedValue: `${body.name!.trim()} (${clientRow!.name})`,
        details: `Registered candidate ${body.name!.trim()} for ${body.appliedPosition!.trim()} (${clientRow!.name})`,
      },
      tx
    );
  });

  res.status(201).json({ candidate: hydrateCandidate(candId) });
});

candidateRouter.post('/:id/submission-hold', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const id = String(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason) {
    res.status(400).json({ error: 'A hold reason is required.' });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT id, name, submission_held FROM candidates WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }

  const now = new Date().toISOString();
  runInImmediateTransaction((tx) => {
    tx.prepare(
      `UPDATE candidates SET submission_held = 1, hold_reason = ?, held_by_user_id = ?, held_by_name = ?, held_at = ?, updated_at = ? WHERE id = ?`
    ).run(reason, req.authUser!.id, req.authUser!.name, now, now, id);
    tx.prepare(
      `INSERT INTO candidate_submission_hold_history (id, candidate_id, action, reason, performed_by_user_id, performed_by_name, performed_at)
       VALUES (?, ?, 'Held', ?, ?, ?, ?)`
    ).run(generateId('HOLD'), id, reason, req.authUser!.id, req.authUser!.name, now);
    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Evaluator Submission Held',
        module: 'Candidates',
        recordReference: id,
        previousValue: 'Submission permitted',
        updatedValue: 'Submission held',
        details: `Hold reason: ${reason}`,
      },
      tx
    );
  });
  res.json({ candidate: hydrateCandidate(id) });
});

candidateRouter.post('/:id/submission-release', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT id, name, submission_held FROM candidates WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }
  if (!existing.submission_held) {
    res.status(400).json({ error: 'Candidate submission is not currently held.' });
    return;
  }

  const now = new Date().toISOString();
  const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
    ? req.body.reason.trim()
    : 'Hold released';
  runInImmediateTransaction((tx) => {
    tx.prepare(
      `UPDATE candidates SET submission_held = 0, held_by_user_id = NULL, held_by_name = NULL, held_at = NULL,
       released_at = ?, released_by_name = ?, updated_at = ? WHERE id = ?`
    ).run(now, req.authUser!.name, now, id);
    tx.prepare(
      `INSERT INTO candidate_submission_hold_history (id, candidate_id, action, reason, performed_by_user_id, performed_by_name, performed_at)
       VALUES (?, ?, 'Released', ?, ?, ?, ?)`
    ).run(generateId('HOLD'), id, reason, req.authUser!.id, req.authUser!.name, now);
    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Evaluator Submission Released',
        module: 'Candidates',
        recordReference: id,
        previousValue: 'Submission held',
        updatedValue: 'Submission permitted',
        details: `Release reason: ${reason}`,
      },
      tx
    );
  });
  res.json({ candidate: hydrateCandidate(id) });
});

candidateRouter.patch('/:id', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (req, res) => {
  const id = String(req.params.id);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM candidates WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Candidate not found.' });
    return;
  }

  const body = req.body as Partial<{
    name: string;
    email: string;
    phone: string;
    appliedPosition: string;
    clientId: string;
    requiredExperienceYears: number;
    interviewDurationMins: number;
    preferredDate: string;
    preferredTime: string;
    jobDescription: string;
    resumeName: string;
    resumeText: string;
    resumeBase64: string;
    location: string;
    primarySkills: string[];
    secondarySkills: string[];
  }>;

  const { resumeBase64 } = body;
  if (resumeBase64 !== undefined && !isValidResume(resumeBase64, body.resumeName)) {
    res.status(400).json({ error: 'Attach a PDF, DOC, or DOCX resume up to 10 MB.' });
    return;
  }

  const now = new Date().toISOString();
  let clientId = String(existing.client_id);
  let clientName = String(existing.client_name);
  if (body.clientId) {
    const cl = db.prepare('SELECT id, name FROM clients WHERE id = ?').get(body.clientId) as
      | { id: string; name: string }
      | undefined;
    if (cl) {
      clientId = cl.id;
      clientName = cl.name;
    }
  }

  runInImmediateTransaction((tx) => {
    tx.prepare(`
      UPDATE candidates
      SET name = ?, email = ?, phone = ?, applied_position = ?, client_id = ?, client_name = ?,
          required_experience_years = ?, interview_duration_mins = ?, preferred_date = ?,
          preferred_time = ?, job_description = ?, resume_name = ?, resume_text = ?, location = ?, updated_at = ?
      WHERE id = ?
    `).run(
      body.name?.trim() || String(existing.name),
      body.email?.trim() || String(existing.email),
      body.phone !== undefined ? body.phone.trim() : String(existing.phone),
      body.appliedPosition?.trim() || String(existing.applied_position),
      clientId,
      clientName,
      body.requiredExperienceYears ?? Number(existing.required_experience_years),
      body.interviewDurationMins ?? Number(existing.interview_duration_mins),
      body.preferredDate !== undefined ? body.preferredDate : (existing.preferred_date ? String(existing.preferred_date) : null),
      body.preferredTime !== undefined ? body.preferredTime : (existing.preferred_time ? String(existing.preferred_time) : null),
      body.jobDescription !== undefined ? body.jobDescription : String(existing.job_description),
      body.resumeName !== undefined ? body.resumeName : String(existing.resume_name),
      body.resumeText !== undefined ? body.resumeText : String(existing.resume_text),
      body.location !== undefined ? body.location.trim() : String(existing.location || ''),
      now,
      id
    );

    if (resumeBase64 !== undefined) {
      tx.prepare('UPDATE candidates SET resume_file = ? WHERE id = ?').run(Buffer.from(resumeBase64, 'base64'), id);
    }

    if (body.primarySkills || body.secondarySkills) {
      tx.prepare('DELETE FROM candidate_required_skillsets WHERE candidate_id = ?').run(id);
      const ins = tx.prepare(
        'INSERT INTO candidate_required_skillsets (id, candidate_id, skill_name, is_primary, min_experience_years) VALUES (?, ?, ?, ?, ?)'
      );
      const reqExp = body.requiredExperienceYears ?? Number(existing.required_experience_years);
      const seen = new Set<string>();
      for (const s of body.primarySkills || []) {
        const clean = s.trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        ins.run(generateId('CS'), id, clean, 1, reqExp);
      }
      for (const s of body.secondarySkills || []) {
        const clean = s.trim();
        if (!clean || seen.has(clean.toLowerCase())) continue;
        seen.add(clean.toLowerCase());
        ins.run(generateId('CS'), id, clean, 0, Math.max(1, reqExp - 2));
      }
    }

    recordAudit(
      {
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'Candidate Updated',
        module: 'Candidates',
        recordReference: id,
        previousValue: String(existing.name),
        updatedValue: body.name?.trim() || String(existing.name),
        details: `Updated candidate ${id}`,
      },
      tx
    );
  });

  res.json({ candidate: hydrateCandidate(id) });
});

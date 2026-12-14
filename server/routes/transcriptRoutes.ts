import express from 'express';
import { getDb } from '../db/connection.ts';
import { isAdminRole, requireAuth } from '../middleware/auth.ts';
import { createNotification, recordAudit } from '../services/auditService.ts';
import { generateTranscriptDocx, generateTranscriptPdf } from '../services/transcriptExportService.ts';
import {
  DiarizedUtterance,
  getSttProvider,
  getTranscriptBundle,
  saveStructuredTranscript,
} from '../services/transcriptionService.ts';
import { generateId } from '../utils/crypto.ts';

export const transcriptRouter = express.Router();

function ensureTranscriptRecord(interviewId: string) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM interview_transcripts WHERE interview_id = ?').get(interviewId);
  if (existing) return;

  const interview = db
    .prepare('SELECT candidate_id, evaluator_id FROM interview_schedules WHERE id = ?')
    .get(interviewId) as { candidate_id: string; evaluator_id: string | null } | undefined;
  if (!interview) return;

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO interview_transcripts (
      id, interview_id, candidate_id, evaluator_id, provider, status,
      consent_obtained, raw_utterances_json, summary_notes, edit_history_json,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'diarized-engine', 'Pending', 0, '[]', '', '[]', ?, ?)
  `).run(generateId('TR'), interviewId, interview.candidate_id, interview.evaluator_id, now, now);
}

function canAccessInterviewTranscript(req: express.Request, interviewId: string): { ok: boolean; status: number; error?: string } {
  const db = getDb();
  const row = db
    .prepare('SELECT evaluator_id FROM interview_schedules WHERE id = ?')
    .get(interviewId) as { evaluator_id: string | null } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: 'Interview not found.' };
  }
  const user = req.authUser!;
  if (isAdminRole(user.role)) return { ok: true, status: 200 };
  if (user.role === 'EVALUATOR' && row.evaluator_id === user.evaluatorId) return { ok: true, status: 200 };
  return { ok: false, status: 403, error: 'Forbidden: you do not have access to this interview transcript.' };
}

transcriptRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  let sql = `
    SELECT t.interview_id
    FROM interview_transcripts t
    JOIN interview_schedules i ON i.id = t.interview_id
    WHERE 1=1
  `;
  const params: string[] = [];

  if (user.role === 'EVALUATOR') {
    if (!user.evaluatorId) {
      res.json({ transcripts: [] });
      return;
    }
    sql += ' AND i.evaluator_id = ?';
    params.push(user.evaluatorId);
  } else if (!isAdminRole(user.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  sql += ' ORDER BY t.updated_at DESC';
  const rows = db.prepare(sql).all(...params) as Array<{ interview_id: string }>;
  if (user.role === 'EVALUATOR' && user.evaluatorId) {
    const interviewRows = db
      .prepare("SELECT id FROM interview_schedules WHERE evaluator_id = ?")
      .all(user.evaluatorId) as Array<{ id: string }>;
    interviewRows.forEach((row) => ensureTranscriptRecord(row.id));
  } else if (isAdminRole(user.role)) {
    const interviewRows = db.prepare('SELECT id FROM interview_schedules').all() as Array<{ id: string }>;
    interviewRows.forEach((row) => ensureTranscriptRecord(row.id));
  }
  const refreshedRows = db.prepare(sql).all(...params) as Array<{ interview_id: string }>;
  let bundles = refreshedRows.map((r) => getTranscriptBundle(r.interview_id)).filter((b): b is NonNullable<typeof b> => Boolean(b));

  if (q) {
    bundles = bundles.filter((b) => {
      const hay = [
        String(b.interview_id),
        String(b.candidate_name),
        String(b.evaluator_name || ''),
        String(b.client_name),
        String(b.applied_position),
        ...b.questions.map((qn) => `${qn.questionText} ${qn.answer?.answerText || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  res.json({ transcripts: bundles });
});

transcriptRouter.get('/:interviewId', requireAuth, (req, res) => {
  const interviewId = String(req.params.interviewId);
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  ensureTranscriptRecord(interviewId);
  const bundle = getTranscriptBundle(interviewId);
  if (!bundle) {
    res.status(404).json({ error: 'Transcript not found.' });
    return;
  }
  res.json({ transcript: bundle });
});

transcriptRouter.post('/:interviewId/process', requireAuth, async (req, res) => {
  const interviewId = String(req.params.interviewId);
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const body = req.body as {
    utterances?: DiarizedUtterance[];
    audioBase64?: string;
    mimeType?: string;
    provider?: string;
    consentObtained?: boolean;
    finalize?: boolean;
  };

  if (!body.consentObtained) {
    res.status(400).json({ error: 'Participant consent must be confirmed before recording or processing transcription.' });
    return;
  }

  const db = getDb();
  const meta = db
    .prepare(
      `SELECT c.name as candidate_name, ep.name as evaluator_name
       FROM interview_schedules i
       JOIN candidates c ON c.id = i.candidate_id
       LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
       WHERE i.id = ?`
    )
    .get(interviewId) as { candidate_name: string; evaluator_name: string | null } | undefined;

  if (!meta) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  const transcriptState = db
    .prepare('SELECT status FROM interview_transcripts WHERE interview_id = ?')
    .get(interviewId) as { status: string } | undefined;
  if (transcriptState?.status === 'Finalized') {
    res.status(409).json({ error: 'This interview transcript is finalized and cannot be modified.' });
    return;
  }

  const providerName = body.provider || 'diarized-engine';
  let utterances = body.utterances;

  if (body.audioBase64 && (!utterances || utterances.length === 0)) {
    try {
      const audioBuf = Buffer.from(body.audioBase64, 'base64');
      const stt = getSttProvider(providerName);
      utterances = await stt.transcribeAudio(audioBuf, body.mimeType || 'audio/webm', {
        evaluatorName: meta.evaluator_name || req.authUser!.name,
        candidateName: meta.candidate_name,
      });
    } catch (err) {
      // Handle transcription failure without losing interview record
      const now = new Date().toISOString();
      db.prepare("UPDATE interview_transcripts SET status = 'Failed', updated_at = ? WHERE interview_id = ?").run(
        now,
        interviewId
      );
      createNotification({
        title: 'Transcript Generation Failure',
        message: `STT provider (${providerName}) failed for ${interviewId}: ${err instanceof Error ? err.message : 'Unknown error'}`,
        category: 'Correction',
        targetRoles: ['EVALUATOR_ADMIN', 'MAIN_ADMIN'],
        relatedPath: '/transcripts',
        relatedRecordId: interviewId,
      });
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Speech-to-text transcription failed.',
        interviewPreserved: true,
      });
      return;
    }
  }

  if (!utterances || !Array.isArray(utterances) || utterances.length === 0) {
    res.status(400).json({ error: 'Provide diarized utterances or audioBase64 to generate the Q&A transcript.' });
    return;
  }

  const bundle = saveStructuredTranscript({
    interviewId,
    utterances,
    provider: providerName,
    consentObtained: true,
    actor: {
      id: req.authUser!.id,
      name: req.authUser!.name,
      role: req.authUser!.role,
    },
    finalize: body.finalize,
  });

  res.json({ transcript: bundle });
});

transcriptRouter.post('/:interviewId/questions', requireAuth, (req, res) => {
  const interviewId = String(req.params.interviewId);
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const { questionText, questionTimestamp, parentQuestionId, answerText, answerStartTimestamp, answerEndTimestamp, status } =
    req.body as {
      questionText?: string;
      questionTimestamp?: string;
      parentQuestionId?: string | null;
      answerText?: string;
      answerStartTimestamp?: string;
      answerEndTimestamp?: string;
      status?: 'Answered' | 'Unanswered' | 'Partial' | 'Clarification';
    };

  if (!questionText?.trim()) {
    res.status(400).json({ error: 'questionText is required.' });
    return;
  }

  const db = getDb();
  const tr = db
    .prepare(
      `SELECT t.id, t.status, ep.name as evaluator_name, c.name as candidate_name
       FROM interview_transcripts t
       JOIN candidates c ON c.id = t.candidate_id
       LEFT JOIN evaluator_profiles ep ON ep.id = t.evaluator_id
       WHERE t.interview_id = ?`
    )
    .get(interviewId) as { id: string; status: string; evaluator_name: string | null; candidate_name: string } | undefined;

  if (!tr) {
    res.status(404).json({ error: 'Transcript not found.' });
    return;
  }
  if (tr.status === 'Finalized') {
    res.status(409).json({ error: 'Questions cannot be added to a finalized transcript.' });
    return;
  }

  const existingQs = db
    .prepare('SELECT id, parent_question_id, question_number, display_order FROM transcript_questions WHERE transcript_id = ? ORDER BY display_order ASC')
    .all(tr.id) as Array<{ id: string; parent_question_id: string | null; question_number: string; display_order: number }>;

  let questionNumber: string;
  if (parentQuestionId) {
    const parent = existingQs.find((q) => q.id === parentQuestionId);
    if (!parent) {
      res.status(400).json({ error: 'Parent question not found in this transcript.' });
      return;
    }
    const subCount = existingQs.filter((q) => q.parent_question_id === parentQuestionId).length;
    questionNumber = `${parent.question_number}.${subCount + 1}`;
  } else {
    const topCount = existingQs.filter((q) => !q.parent_question_id).length;
    questionNumber = String(topCount + 1);
  }

  const now = new Date().toISOString();
  const qId = generateId('TQ');
  const nextOrder = existingQs.length + 1;
  const qStatus = status || (answerText?.trim() ? 'Answered' : 'Unanswered');

  db.prepare(`
    INSERT INTO transcript_questions (
      id, transcript_id, parent_question_id, question_number, display_order,
      question_text, question_timestamp, speaker_name, status, original_text, is_edited, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    qId,
    tr.id,
    parentQuestionId || null,
    questionNumber,
    nextOrder,
    questionText.trim(),
    questionTimestamp || '00:00:00',
    tr.evaluator_name || req.authUser!.name,
    qStatus,
    questionText.trim(),
    now,
    now
  );

  if (answerText?.trim()) {
    db.prepare(`
      INSERT INTO transcript_answers (
        id, question_id, answer_text, answer_start_timestamp, answer_end_timestamp,
        answer_duration_secs, speaker_name, original_text, is_edited, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 30, ?, ?, 0, ?, ?)
    `).run(
      generateId('TA'),
      qId,
      answerText.trim(),
      answerStartTimestamp || questionTimestamp || '00:00:05',
      answerEndTimestamp || questionTimestamp || '00:00:35',
      tr.candidate_name,
      answerText.trim(),
      now,
      now
    );
  }

  db.prepare('UPDATE interview_transcripts SET updated_at = ? WHERE id = ?').run(now, tr.id);

  res.status(201).json({ transcript: getTranscriptBundle(interviewId) });
});

transcriptRouter.patch('/:interviewId/questions/:questionId', requireAuth, (req, res) => {
  const interviewId = String(req.params.interviewId);
  const questionId = String(req.params.questionId);
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const { questionText, answerText, status } = req.body as {
    questionText?: string;
    answerText?: string;
    status?: 'Answered' | 'Unanswered' | 'Partial' | 'Clarification';
  };

  const db = getDb();
  const tr = db
    .prepare('SELECT id, status, edit_history_json, candidate_id FROM interview_transcripts WHERE interview_id = ?')
    .get(interviewId) as { id: string; status: string; edit_history_json: string; candidate_id: string } | undefined;
  if (!tr) {
    res.status(404).json({ error: 'Transcript not found.' });
    return;
  }
  if (tr.status === 'Finalized') {
    res.status(409).json({ error: 'This interview transcript is finalized and cannot be edited.' });
    return;
  }

  const qRow = db
    .prepare('SELECT * FROM transcript_questions WHERE id = ? AND transcript_id = ?')
    .get(questionId, tr.id) as Record<string, unknown> | undefined;
  if (!qRow) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }

  const aRow = db.prepare('SELECT * FROM transcript_answers WHERE question_id = ?').get(questionId) as
    | Record<string, unknown>
    | undefined;
  const candRow = db.prepare('SELECT name FROM candidates WHERE id = ?').get(tr.candidate_id) as { name: string } | undefined;

  const now = new Date().toISOString();
  const editHistory = JSON.parse(tr.edit_history_json || '[]') as Array<Record<string, unknown>>;

  if (questionText !== undefined && questionText.trim() !== String(qRow.question_text)) {
    editHistory.push({
      target: 'question',
      questionId,
      questionNumber: String(qRow.question_number),
      previousText: String(qRow.question_text),
      newText: questionText.trim(),
      editedBy: req.authUser!.name,
      editedAt: now,
    });
    db.prepare(
      'UPDATE transcript_questions SET question_text = ?, is_edited = 1, updated_at = ? WHERE id = ?'
    ).run(questionText.trim(), now, questionId);
  }

  if (status) {
    db.prepare('UPDATE transcript_questions SET status = ?, updated_at = ? WHERE id = ?').run(status, now, questionId);
  }

  if (answerText !== undefined) {
    if (aRow) {
      if (answerText.trim() !== String(aRow.answer_text)) {
        editHistory.push({
          target: 'answer',
          questionId,
          questionNumber: String(qRow.question_number),
          previousText: String(aRow.answer_text),
          newText: answerText.trim(),
          editedBy: req.authUser!.name,
          editedAt: now,
        });
        db.prepare(
          'UPDATE transcript_answers SET answer_text = ?, is_edited = 1, updated_at = ? WHERE id = ?'
        ).run(answerText.trim(), now, String(aRow.id));
      }
    } else if (answerText.trim()) {
      db.prepare(`
        INSERT INTO transcript_answers (
          id, question_id, answer_text, answer_start_timestamp, answer_end_timestamp,
          answer_duration_secs, speaker_name, original_text, is_edited, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 15, ?, ?, 1, ?, ?)
      `).run(
        generateId('TA'),
        questionId,
        answerText.trim(),
        String(qRow.question_timestamp),
        String(qRow.question_timestamp),
        candRow?.name || 'Candidate',
        '',
        now,
        now
      );
      if (!status) {
        db.prepare("UPDATE transcript_questions SET status = 'Answered', updated_at = ? WHERE id = ?").run(now, questionId);
      }
    }
  }

  db.prepare('UPDATE interview_transcripts SET edit_history_json = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(editHistory),
    now,
    tr.id
  );

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Transcript Correction Saved',
    module: 'Evaluations',
    recordReference: interviewId,
    previousValue: `Q${String(qRow.question_number)}`,
    updatedValue: 'Edited (Original Preserved)',
    details: `${req.authUser!.name} updated Q${String(qRow.question_number)} in transcript ${tr.id}`,
  });

  res.json({ transcript: getTranscriptBundle(interviewId) });
});

transcriptRouter.post('/:interviewId/finalize', requireAuth, (req, res) => {
  const interviewId = String(req.params.interviewId);
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const { summaryNotes } = req.body as { summaryNotes?: string };
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE interview_transcripts
    SET status = 'Finalized', summary_notes = COALESCE(?, summary_notes), finalized_at = ?, updated_at = ?
    WHERE interview_id = ?
  `).run(summaryNotes ?? null, now, now, interviewId);

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Transcript Finalized',
    module: 'Evaluations',
    recordReference: interviewId,
    previousValue: 'Draft Review',
    updatedValue: 'Finalized',
    details: `Transcript finalized by ${req.authUser!.name}`,
  });

  res.json({ transcript: getTranscriptBundle(interviewId) });
});

transcriptRouter.get('/:interviewId/export', requireAuth, (req, res) => {
  const interviewId = String(req.params.interviewId);
  const format = String(req.query.format || 'pdf').toLowerCase();
  const access = canAccessInterviewTranscript(req, interviewId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }

  const bundle = getTranscriptBundle(interviewId);
  if (!bundle) {
    res.status(404).json({ error: 'Transcript not found.' });
    return;
  }

  const safeName = String(bundle.candidate_name).replace(/[^a-zA-Z0-9_-]+/g, '_');

  if (format === 'docx') {
    const buf = generateTranscriptDocx(bundle);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_${interviewId}_Transcript.docx"`);
    res.send(buf);
    return;
  }

  const buf = generateTranscriptPdf(bundle);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_${interviewId}_Transcript.pdf"`);
  res.send(buf);
});

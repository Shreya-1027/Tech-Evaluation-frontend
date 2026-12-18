import express from 'express';
import { getDb } from '../db/connection.ts';
import { isAdminRole, requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { generateId } from '../utils/crypto.ts';

export const feedbackRouter = express.Router();

function hydrateFeedback(feedbackId: string) {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT f.*, i.applied_position, i.scheduled_start, i.duration_mins, i.status as interview_status,
             i.completion_outcome, i.candidate_decision,
             i.incomplete_reason, i.incomplete_remarks, c.name as candidate_name, c.id as candidate_id,
             cl.name as client_name, ep.name as evaluator_name
      FROM evaluation_feedback f
      JOIN interview_schedules i ON i.id = f.interview_id
      JOIN candidates c ON c.id = f.candidate_id
      JOIN clients cl ON cl.id = i.client_id
      JOIN evaluator_profiles ep ON ep.id = f.evaluator_id
      WHERE f.id = ?
    `)
    .get(feedbackId) as Record<string, unknown> | undefined;
  if (!row) return null;

  const ratings = db
    .prepare('SELECT skill_name, rating, remarks FROM evaluation_feedback_skill_ratings WHERE feedback_id = ? ORDER BY skill_name')
    .all(feedbackId) as Array<Record<string, unknown>>;
  const versions = db
    .prepare('SELECT * FROM evaluation_feedback_versions WHERE feedback_id = ? ORDER BY version ASC')
    .all(feedbackId) as Array<Record<string, unknown>>;

  return {
    id: String(row.id),
    interviewId: String(row.interview_id),
    candidateId: String(row.candidate_id),
    candidateName: String(row.candidate_name),
    clientName: String(row.client_name),
    appliedPosition: String(row.applied_position),
    evaluatorId: String(row.evaluator_id),
    evaluatorName: String(row.evaluator_name),
    interviewDate: row.scheduled_start ? String(row.scheduled_start) : null,
    durationMins: Number(row.duration_mins),
    interviewStatus: String(row.interview_status),
    completionOutcome: row.completion_outcome ? String(row.completion_outcome) : null,
    candidateDecision: row.candidate_decision ? String(row.candidate_decision) : null,
    incompleteReason: row.incomplete_reason ? String(row.incomplete_reason) : null,
    incompleteRemarks: row.incomplete_remarks ? String(row.incomplete_remarks) : null,
    status: String(row.status),
    overallRating: Number(row.overall_rating),
    recommendation: String(row.recommendation),
    strengths: String(row.strengths),
    areasOfImprovement: String(row.areas_of_improvement),
    additionalComments: String(row.additional_comments),
    conclusion: String(row.conclusion),
    currentVersion: Number(row.current_version),
    isLocked: Boolean(row.is_locked),
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    ratings: ratings.map((r) => ({ skillName: String(r.skill_name), rating: Number(r.rating), remarks: String(r.remarks) })),
    versions: versions.map((v) => ({
      id: String(v.id),
      version: Number(v.version),
      payload: JSON.parse(String(v.payload_json)),
      submittedBy: v.submitted_by ? String(v.submitted_by) : null,
      submittedAt: String(v.submitted_at),
      reviewAction: v.review_action ? String(v.review_action) : null,
      reviewerName: v.reviewer_name ? String(v.reviewer_name) : null,
      reviewComments: v.review_comments ? String(v.review_comments) : null,
      reviewedAt: v.reviewed_at ? String(v.reviewed_at) : null,
    })),
  };
}

feedbackRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  let ids: Array<{ id: string }> = [];

  if (user.role === 'EVALUATOR') {
    ids = db
      .prepare('SELECT f.id FROM evaluation_feedback f WHERE f.evaluator_id = ? ORDER BY f.updated_at DESC')
      .all(user.evaluatorId) as Array<{ id: string }>;
  } else if (user.role === 'RECRUITER') {
    ids = db.prepare(`
      SELECT f.id FROM evaluation_feedback f
      JOIN candidates c ON c.id = f.candidate_id
      WHERE c.recruiter_id = ? AND (
        f.status = 'Approved'
        OR (
          f.status = 'Feedback Submitted'
          AND i.status = 'Completed'
          AND (i.candidate_decision = 'Rejected' OR i.completion_outcome = 'Incomplete')
        )
      )
      ORDER BY f.updated_at DESC
    `).all(user.id) as Array<{ id: string }>;
  } else if (isAdminRole(user.role)) {
    ids = db.prepare('SELECT id FROM evaluation_feedback ORDER BY updated_at DESC').all() as Array<{ id: string }>;
  } else {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  res.json({ feedback: ids.map((r) => hydrateFeedback(r.id)).filter(Boolean) });
});

feedbackRouter.get('/tracking', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (req, res) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT i.id as interview_id, i.status, c.id as candidate_id, c.name as candidate_name,
             cl.name as client_name, i.applied_position, i.scheduled_start,
             ep.id as evaluator_id, ep.name as evaluator_name,
             f.id as feedback_id, f.status as feedback_status
      FROM interview_schedules i
      JOIN candidates c ON c.id = i.candidate_id
      JOIN clients cl ON cl.id = i.client_id
      LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
      LEFT JOIN evaluation_feedback f ON f.interview_id = i.id
      WHERE (i.status = 'Completed' OR i.status = 'In Progress' OR i.status = 'Scheduled'
         OR i.status = 'Pending Assignment' OR i.status = 'Evaluation Requested')
         AND (? <> 'RECRUITER' OR c.recruiter_id = ?)
      ORDER BY COALESCE(i.scheduled_start, i.requested_at) DESC
    `)
    .all(req.authUser!.role, req.authUser!.id) as Array<Record<string, unknown>>;
  res.json({
    tracking: rows.map((r) => ({
      interviewId: String(r.interview_id),
      candidateId: String(r.candidate_id),
      candidateName: String(r.candidate_name),
      clientName: String(r.client_name),
      appliedPosition: String(r.applied_position),
      interviewDate: r.scheduled_start ? String(r.scheduled_start) : null,
      evaluatorId: r.evaluator_id ? String(r.evaluator_id) : null,
      evaluatorName: r.evaluator_name ? String(r.evaluator_name) : null,
      interviewStatus: String(r.status),
      feedbackId: r.feedback_id ? String(r.feedback_id) : null,
      feedbackStatus: r.feedback_status ? String(r.feedback_status) : 'Report Pending',
    })),
  });
});

feedbackRouter.post('/submit/:interviewId', requireAuth, requireRole('EVALUATOR', 'MAIN_ADMIN'), (req, res) => {
  const interviewId = String(req.params.interviewId);
  const db = getDb();
  const interview = db
    .prepare(`
      SELECT i.*, c.name as candidate_name
      FROM interview_schedules i JOIN candidates c ON c.id = i.candidate_id
      WHERE i.id = ?
    `)
    .get(interviewId) as Record<string, unknown> | undefined;
  if (!interview) {
    res.status(404).json({ error: 'Interview not found.' });
    return;
  }
  if (String(interview.status) !== 'Completed') {
    res.status(409).json({ error: 'A report can only be submitted after the interview is completed.' });
    return;
  }
  if (!interview.evaluator_id) {
    res.status(400).json({ error: 'No evaluator is assigned to this interview.' });
    return;
  }

  const body = req.body as {
    overallRating?: number;
    recommendation?: string;
    strengths?: string;
    areasOfImprovement?: string;
    additionalComments?: string;
    conclusion?: string;
    ratings?: Array<{ skillName: string; rating: number; remarks?: string }>;
  };
  const ratings = body.ratings || [];
  if (!Array.isArray(ratings) || ratings.length === 0) {
    res.status(400).json({ error: 'At least one technical skill rating is required.' });
    return;
  }
  if (ratings.some((r) => !r.skillName?.trim() || !Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5)) {
    res.status(400).json({ error: 'Each skill rating must be between 1 and 5.' });
    return;
  }
  if (!body.overallRating || body.overallRating < 1 || body.overallRating > 5) {
    res.status(400).json({ error: 'Overall rating must be between 1 and 5.' });
    return;
  }
  if (
    !body.recommendation ||
    !['Fit', 'Not Fit', 'Borderline Fit', 'Recommended', 'Recommended with Conditions', 'Not Recommended'].includes(
      body.recommendation
    )
  ) {
    res.status(400).json({ error: 'A valid final conclusion is required.' });
    return;
  }

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, current_version, status, is_locked FROM evaluation_feedback WHERE interview_id = ?').get(interviewId) as
    | { id: string; current_version: number; status: string; is_locked: number }
    | undefined;
  if (existing?.is_locked) {
    res.status(409).json({ error: 'Approved feedback is locked and cannot be resubmitted.' });
    return;
  }

  const feedbackId = existing?.id || generateId('FDB');
  const version = existing ? Number(existing.current_version) + 1 : 1;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (existing) {
      db.prepare(`
        UPDATE evaluation_feedback SET status='Feedback Submitted', overall_rating=?, recommendation=?, strengths=?,
          areas_of_improvement=?, additional_comments=?, conclusion=?, current_version=?,
          submitted_at=?, submitted_by=?, updated_at=?
        WHERE id=?
      `).run(
        body.overallRating, body.recommendation, body.strengths || '', body.areasOfImprovement || '',
        body.additionalComments || '', body.conclusion || '', version, now, req.authUser!.name, now, feedbackId
      );
      db.prepare('DELETE FROM evaluation_feedback_skill_ratings WHERE feedback_id=?').run(feedbackId);
    } else {
      db.prepare(`
        INSERT INTO evaluation_feedback (
          id, interview_id, candidate_id, evaluator_id, status, overall_rating, recommendation,
          strengths, areas_of_improvement, additional_comments, conclusion, current_version,
          is_locked, submitted_at, submitted_by, updated_at, created_at
        ) VALUES (?, ?, ?, ?, 'Feedback Submitted', ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?, ?)
      `).run(
        feedbackId, interviewId, String(interview.candidate_id), String(interview.evaluator_id),
        body.overallRating, body.recommendation, body.strengths || '', body.areasOfImprovement || '',
        body.additionalComments || '', body.conclusion || '', now, req.authUser!.name, now, now
      );
    }
    const insertRating = db.prepare(`
      INSERT INTO evaluation_feedback_skill_ratings (
        id, feedback_id, skill_name, rating, remarks, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    ratings.forEach((r) => insertRating.run(generateId('RTG'), feedbackId, r.skillName.trim(), r.rating, r.remarks || '', now, now));

    db.prepare(`
      INSERT INTO evaluation_feedback_versions (
        id, feedback_id, version, payload_json, submitted_by, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateId('VER'), feedbackId, version, JSON.stringify(body), req.authUser!.name, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to submit feedback.' });
    return;
  }

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Evaluation Feedback Submitted',
    module: 'Feedback',
    recordReference: feedbackId,
    previousValue: existing?.status || 'Report Pending',
    updatedValue: 'Feedback Submitted',
    details: `Submitted evaluation feedback for ${String(interview.candidate_name)}`,
  });
  res.status(existing ? 200 : 201).json({ feedback: hydrateFeedback(feedbackId) });
});

feedbackRouter.post('/:feedbackId/review', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const feedbackId = String(req.params.feedbackId);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM evaluation_feedback WHERE id=?').get(feedbackId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Feedback not found.' });
    return;
  }
  if (Boolean(existing.is_locked)) {
    res.status(409).json({ error: 'Approved feedback is already locked.' });
    return;
  }
  const body = req.body as { action?: 'Approved' | 'Returned for Correction' | 'Additional Information Requested'; comments?: string };
  if (!body.action || !['Approved', 'Returned for Correction', 'Additional Information Requested'].includes(body.action)) {
    res.status(400).json({ error: 'A valid review action is required.' });
    return;
  }
  if (body.action !== 'Approved' && !body.comments?.trim()) {
    res.status(400).json({ error: 'Review comments are required for correction or additional information requests.' });
    return;
  }
  const status = body.action === 'Approved'
    ? 'Approved'
    : body.action === 'Returned for Correction'
      ? 'Correction Required'
      : 'Additional Information Requested';
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE evaluation_feedback SET status=?, is_locked=?, updated_at=? WHERE id=?
  `).run(status, body.action === 'Approved' ? 1 : 0, now, feedbackId);
  db.prepare(`
    UPDATE evaluation_feedback_versions SET review_action=?, reviewer_name=?, review_comments=?, reviewed_at=?
    WHERE feedback_id=? AND version=?
  `).run(body.action, req.authUser!.name, body.comments || '', now, feedbackId, Number(existing.current_version));

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: `Feedback ${body.action}`,
    module: 'Feedback',
    recordReference: feedbackId,
    previousValue: String(existing.status),
    updatedValue: status,
    details: body.comments || `Feedback ${body.action}`,
  });
  res.json({ feedback: hydrateFeedback(feedbackId) });
});

feedbackRouter.get('/sheets/list', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (_req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT ts.*, i.applied_position, i.scheduled_start, i.requested_at,
           c.name as candidate_name, c.id as candidate_id, cl.name as client_name,
           ep.name as evaluator_name, ep.department, ep.market
    FROM tech_evaluation_sheets ts
    JOIN interview_schedules i ON i.id=ts.evaluation_id
    JOIN candidates c ON c.id=ts.candidate_id
    JOIN clients cl ON cl.id=i.client_id
    JOIN evaluator_profiles ep ON ep.id=ts.evaluator_id
    WHERE ts.status='Submitted'
      AND (? <> 'RECRUITER' OR (
        c.recruiter_id = ?
        AND (SELECT action FROM tech_evaluation_sheet_actions WHERE sheet_id=ts.id ORDER BY created_at DESC LIMIT 1) = 'Approved'
      ))
    ORDER BY ts.submitted_at DESC, ts.updated_at DESC
  `).all(_req.authUser!.role, _req.authUser!.id) as Array<Record<string, unknown>>;
  res.json({
    sheets: rows.map((r) => ({
      id: String(r.id),
      evaluationId: String(r.evaluation_id),
      appliedPosition: String(r.applied_position || ''),
      candidateId: String(r.candidate_id),
      candidateName: String(r.candidate_name),
      evaluatorId: String(r.evaluator_id),
      evaluatorName: String(r.evaluator_name),
      department: String(r.department),
      market: String(r.market),
      clientName: String(r.client_name),
      skills: JSON.parse(String(r.criteria_json || '[]')).map((c: { criterion?: string }) => c.criterion).filter(Boolean),
      evaluationDate: r.scheduled_start ? String(r.scheduled_start) : String(r.requested_at),
      criteria: JSON.parse(String(r.criteria_json || '[]')),
      images: JSON.parse(String(r.images_json || '[]')),
      overallRating: Number(r.overall_rating),
      status: 'Submitted',
      finalRecommendation: r.final_recommendation ? String(r.final_recommendation) : '',
      strengths: r.strengths ? String(r.strengths) : '',
      areasOfImprovement: r.areas_of_improvement ? String(r.areas_of_improvement) : '',
      additionalComments: r.additional_comments ? String(r.additional_comments) : '',
      reportStatus: (() => { const a = db.prepare('SELECT action FROM tech_evaluation_sheet_actions WHERE sheet_id=? ORDER BY created_at DESC LIMIT 1').get(String(r.id)) as {action?: string}|undefined; return a?.action === 'Approved' ? 'Approved' : a?.action === 'Returned for Correction' ? 'Correction Required' : a?.action === 'Additional Information Requested' ? 'Additional Information Requested' : 'Submitted'; })(),
      updatedAt: String(r.updated_at),
      submittedAt: r.submitted_at ? String(r.submitted_at) : undefined,
    })),
  });
});

feedbackRouter.get('/sheets/:sheetId/history', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (req, res) => {
  const db=getDb(), id=String(req.params.sheetId);
  if (req.authUser!.role === 'RECRUITER') {
    const inScope = db.prepare(`
      SELECT 1 FROM tech_evaluation_sheets ts
      JOIN candidates c ON c.id=ts.candidate_id
      WHERE ts.id=? AND c.recruiter_id=?
        AND (SELECT action FROM tech_evaluation_sheet_actions WHERE sheet_id=ts.id ORDER BY created_at DESC LIMIT 1)='Approved'
    `).get(id, req.authUser!.id);
    if (!inScope) { res.status(404).json({error:'Evaluation sheet not found.'}); return; }
  }
  const legacy=db.prepare('SELECT * FROM tech_evaluation_sheets WHERE id=?').get(id) as Record<string,unknown>|undefined;
  if(legacy && Number((db.prepare('SELECT COUNT(*) as n FROM tech_evaluation_sheet_versions WHERE sheet_id=?').get(id) as {n:number}).n)===0 && legacy.status==='Submitted') {
    db.prepare('INSERT OR IGNORE INTO tech_evaluation_sheet_versions (id,sheet_id,version,criteria_json,images_json,overall_rating,submitted_by_user_id,submitted_by,submitted_at,status) VALUES (?,?,?,?,?,?,?,?,?,?)').run(generateId('TSV'),id,1,String(legacy.criteria_json||'[]'),String(legacy.images_json||'[]'),Number(legacy.overall_rating),null,String(legacy.submitted_by||'Evaluator'),String(legacy.submitted_at||legacy.updated_at),String(legacy.status));
  }
  const versions=db.prepare('SELECT * FROM tech_evaluation_sheet_versions WHERE sheet_id=? ORDER BY version').all(id) as Array<Record<string,unknown>>;
  const actions=db.prepare('SELECT * FROM tech_evaluation_sheet_actions WHERE sheet_id=? ORDER BY created_at').all(id) as Array<Record<string,unknown>>;
  res.json({versions:versions.map(v=>({version:Number(v.version),criteria:JSON.parse(String(v.criteria_json)),images:JSON.parse(String(v.images_json)),overallRating:Number(v.overall_rating),submittedBy:String(v.submitted_by),submittedAt:String(v.submitted_at),status:String(v.status)})),actions:actions.map(a=>({action:String(a.action),comments:String(a.comments),userId:String(a.user_id),userName:String(a.user_name),userRole:String(a.user_role),version:Number(a.version),createdAt:String(a.created_at)}))});
});

feedbackRouter.post('/sheets/:sheetId/review', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req,res)=>{
 const db=getDb(),id=String(req.params.sheetId); if(!db.prepare('SELECT id FROM tech_evaluation_sheets WHERE id=?').get(id)){res.status(404).json({error:'Evaluation sheet not found.'});return;}
 const b=req.body as {action?:string;comments?:string}; if(!['Approved','Returned for Correction','Additional Information Requested'].includes(b.action||'')){res.status(400).json({error:'A valid review action is required.'});return;}
 if(b.action!=='Approved'&&!b.comments?.trim()){res.status(400).json({error:'Comments are required for correction or information requests.'});return;}
 const previous=db.prepare('SELECT action FROM tech_evaluation_sheet_actions WHERE sheet_id=? ORDER BY created_at DESC LIMIT 1').get(id) as {action?:string}|undefined; if(previous?.action==='Approved'){res.status(409).json({error:'Approved evaluation is locked.'});return;}
 const v=db.prepare('SELECT COALESCE(MAX(version),1) as version FROM tech_evaluation_sheet_versions WHERE sheet_id=?').get(id) as {version:number}; const now=new Date().toISOString();
 db.prepare('INSERT INTO tech_evaluation_sheet_actions (id,sheet_id,version,action,comments,user_id,user_name,user_role,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(generateId('SHA'),id,v.version,b.action!,b.comments?.trim()||'',req.authUser!.id,req.authUser!.name,req.authUser!.role,now);
 recordAudit({userId:req.authUser!.id,userName:req.authUser!.name,userRole:req.authUser!.role,action:'Technical Sheet '+b.action,module:'Feedback',recordReference:id,previousValue:'Submitted',updatedValue:b.action!,details:b.comments||b.action!});res.json({ok:true});
});

feedbackRouter.post('/sheets/submit/:evaluationId', requireAuth, requireRole('EVALUATOR', 'MAIN_ADMIN'), (req, res) => {
  const evaluationId = String(req.params.evaluationId);
  const db = getDb();
  const interview = db.prepare(`
    SELECT i.*, c.id as candidate_id
    FROM interview_schedules i
    JOIN candidates c ON c.id=i.candidate_id
    WHERE i.id=?
  `).get(evaluationId) as Record<string, unknown> | undefined;
  if (!interview) {
    res.status(404).json({ error: 'Interview/evaluation not found.' });
    return;
  }
  if (req.authUser!.role === 'EVALUATOR' && String(interview.evaluator_id) !== req.authUser!.evaluatorId) {
    res.status(403).json({ error: 'Forbidden: this evaluation is not assigned to you.' });
    return;
  }
  const body = req.body as {
    criteria?: Array<{ id: string; criterion: string; rating: number | null; remarks: string }>;
    images?: Array<{ name: string; type?: string }>;
    status?: 'Draft' | 'Submitted';
  };
  const asDraft = body.status !== 'Submitted';
  const criteria = Array.isArray(body.criteria) ? body.criteria : [];
  if (!asDraft) {
    const started = criteria.filter((c) => c.criterion?.trim() || c.rating !== null || c.remarks?.trim());
    if (started.length === 0 || started.some((c) => !c.criterion?.trim() || c.rating === null || c.rating < 1 || c.rating > 5 || !c.remarks?.trim())) {
      res.status(400).json({ error: 'Every started sheet row requires criterion, rating 1-5, and remarks.' });
      return;
    }
  }
  const rated = criteria.filter((c) => c.criterion?.trim() && c.rating !== null);
  const overallRating = rated.length
    ? Number((rated.reduce((sum, c) => sum + Number(c.rating || 0), 0) / rated.length).toFixed(1))
    : 0;
  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, status FROM tech_evaluation_sheets WHERE evaluation_id=?').get(evaluationId) as { id: string; status: string } | undefined;
  const sheetId = existing?.id || `TES-${evaluationId}`;
  const latestAction = existing ? db.prepare('SELECT action FROM tech_evaluation_sheet_actions WHERE sheet_id=? ORDER BY created_at DESC LIMIT 1').get(sheetId) as {action?:string}|undefined : undefined;
  if (existing?.status === 'Submitted' && !asDraft && latestAction?.action !== 'Returned for Correction') {
    res.status(409).json({ error: 'This evaluation has already been submitted. Resubmission requires a correction request.' });
    return;
  }
  if(latestAction?.action==='Approved'){res.status(409).json({error:'Approved evaluation is locked.'});return;}
  const imageMetadata = (body.images || []).map((img) => ({ name: img.name, type: img.type || '' }));
  db.prepare(`
    INSERT INTO tech_evaluation_sheets (
      id,evaluation_id,candidate_id,evaluator_id,status,criteria_json,images_json,
      overall_rating,submitted_at,submitted_by,updated_at,created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(evaluation_id) DO UPDATE SET
      status=excluded.status,
      criteria_json=excluded.criteria_json,
      images_json=excluded.images_json,
      overall_rating=excluded.overall_rating,
      submitted_at=CASE WHEN excluded.status='Submitted' THEN excluded.submitted_at ELSE tech_evaluation_sheets.submitted_at END,
      submitted_by=CASE WHEN excluded.status='Submitted' THEN excluded.submitted_by ELSE tech_evaluation_sheets.submitted_by END,
      updated_at=excluded.updated_at
  `).run(
    sheetId,
    evaluationId,
    String(interview.candidate_id),
    String(interview.evaluator_id),
    asDraft ? 'Draft' : 'Submitted',
    JSON.stringify(criteria),
    JSON.stringify(imageMetadata),
    overallRating,
    asDraft ? null : now,
    asDraft ? null : req.authUser!.name,
    now,
    now
  );
  if(!asDraft){const next=db.prepare('SELECT COALESCE(MAX(version),0)+1 as version FROM tech_evaluation_sheet_versions WHERE sheet_id=?').get(sheetId) as {version:number};db.prepare('INSERT INTO tech_evaluation_sheet_versions (id,sheet_id,version,criteria_json,images_json,overall_rating,submitted_by_user_id,submitted_by,submitted_at,status) VALUES (?,?,?,?,?,?,?,?,?,?)').run(generateId('TSV'),sheetId,next.version,JSON.stringify(criteria),JSON.stringify(imageMetadata),overallRating,req.authUser!.id,req.authUser!.name,now,'Submitted'); if(existing?.status === 'Submitted') db.prepare('INSERT INTO tech_evaluation_sheet_actions (id,sheet_id,version,action,comments,user_id,user_name,user_role,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(generateId('SHA'),sheetId,next.version,'Resubmitted','',req.authUser!.id,req.authUser!.name,req.authUser!.role,now);}
  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: asDraft ? 'Tech Evaluation Sheet Saved Draft' : 'Tech Evaluation Sheet Submitted',
    module: 'Evaluations',
    recordReference: sheetId,
    previousValue: existing ? 'Existing Sheet' : 'No Sheet',
    updatedValue: asDraft ? 'Draft' : 'Submitted',
    details: `${req.authUser!.name} ${asDraft ? 'saved draft for' : 'submitted'} technical evaluation sheet ${sheetId}`,
  });
  res.status(existing ? 200 : 201).json({
    sheet: {
      id: sheetId,
      evaluationId,
      status: asDraft ? 'Draft' : 'Submitted',
      criteria,
      overallRating,
    },
  });
});

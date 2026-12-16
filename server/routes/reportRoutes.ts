import express from 'express';
import * as XLSX from 'xlsx';
import { getDb } from '../db/connection.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';

export const reportRouter = express.Router();

// Recruiter Reports reads persisted evaluator feedback linked to that recruiter's candidates.
reportRouter.get('/recruiter', requireAuth, requireRole('RECRUITER'), (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT f.id, f.status, f.overall_rating, f.recommendation, f.strengths,
           f.areas_of_improvement, f.additional_comments, f.conclusion,
           f.current_version, f.submitted_at, f.submitted_by, f.updated_at,
           c.id as candidate_id, c.name as candidate_name, c.department, c.market,
           c.recruiter_id, i.applied_position, cl.name as client_name,
           ep.name as evaluator_name, ep.employee_id, ep.employment_type
    FROM evaluation_feedback f
    JOIN candidates c ON c.id = f.candidate_id
    JOIN interview_schedules i ON i.id = f.interview_id
    JOIN clients cl ON cl.id = i.client_id
    LEFT JOIN evaluator_profiles ep ON ep.id = f.evaluator_id
    WHERE c.recruiter_id = ?
    ORDER BY COALESCE(f.submitted_at, f.updated_at) DESC, f.id
  `).all(req.authUser!.id) as Array<Record<string, unknown>>;
  res.json({ reports: rows.map((r) => ({
    id: String(r.id),
    title: `Technical Feedback Report — ${String(r.candidate_name)}`,
    reportType: 'Technical Feedback Report',
    evaluationId: String(r.id),
    candidateId: String(r.candidate_id),
    candidateName: String(r.candidate_name),
    submittedBy: r.submitted_by ? String(r.submitted_by) : '',
    department: String(r.department || ''),
    market: String(r.market || 'Domestic'),
    clientName: String(r.client_name),
    evaluatorName: r.evaluator_name ? String(r.evaluator_name) : '',
    employeeId: r.employee_id ? String(r.employee_id) : '',
    employmentType: String(r.employment_type || ''),
    generatedBy: r.submitted_by ? String(r.submitted_by) : '',
    generatedAt: String(r.submitted_at || r.updated_at),
    status: String(r.status),
    version: Number(r.current_version || 1),
    fileSize: '',
    summaryMetrics: [
      { label: 'Overall Rating', value: String(r.overall_rating ?? '') },
      { label: 'Recommendation', value: String(r.recommendation || '') },
      { label: 'Report Status', value: String(r.status) },
      { label: 'Evaluator', value: String(r.evaluator_name || 'Unassigned') },
      { label: 'Submitted By', value: String(r.submitted_by || '') },
    ],
    notes: [r.strengths, r.areas_of_improvement, r.additional_comments, r.conclusion].filter(Boolean).map(String).join('\n\n'),
  })) });
});

type ReportType = 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback';
type ScopedReportQuery = express.Request['query'] & { recruiterId?: string };

function operationalRows(db: ReturnType<typeof getDb>, filters: ScopedReportQuery) {
  const rows = db.prepare(`
    SELECT i.id, i.status, i.requested_at, i.scheduled_start, i.completed_at, i.incomplete_reason, i.incomplete_remarks,
           c.name as candidate_name, c.id as candidate_id, c.applied_position, c.recruiter_id, c.department, c.market,
           cl.name as client_name, ep.name as evaluator_name, ep.employee_id, ep.employment_type, c.recruiter_name,
           f.recommendation, f.status as feedback_status
    FROM interview_schedules i
    JOIN candidates c ON c.id=i.candidate_id
    JOIN clients cl ON cl.id=i.client_id
    LEFT JOIN evaluator_profiles ep ON ep.id=i.evaluator_id
    LEFT JOIN evaluation_feedback f ON f.interview_id=i.id
  `).all() as Array<Record<string, unknown>>;

  return rows
    .filter((r) => !filters.recruiterId || String(r.recruiter_id || '') === filters.recruiterId)
    .filter((r) => !filters.client || String(r.client_name) === String(filters.client))
    .filter((r) => !filters.evaluator || String(r.evaluator_name || '') === String(filters.evaluator))
    .filter((r) => !filters.recruiterId || !filters.employeeId || String(r.employee_id || '') === String(filters.employeeId))
    .filter((r) => !filters.recruiterId || !filters.department || String(r.department || '') === String(filters.department))
    .filter((r) => !filters.recruiterId || !filters.market || String(r.market || '') === String(filters.market))
    .filter((r) => !filters.recruiterId || !filters.employmentType || String(r.employment_type || '') === String(filters.employmentType))
    .filter((r) => !filters.status || (filters.recruiterId ? String(r.status) === String(filters.status) || String(r.feedback_status || '') === String(filters.status) : String(r.status) === String(filters.status)))
    .filter((r) => !filters.position || String(r.applied_position) === String(filters.position))
    .filter((r) => {
      const value = r.completed_at || r.scheduled_start || r.requested_at;
      return !value || isWithinRequestedPeriod(value, filters);
    })
    .map((r) => ({
      'Candidate Name': String(r.candidate_name),
      'Candidate ID': String(r.candidate_id),
      'Evaluation Date': r.scheduled_start ? String(r.scheduled_start) : '',
      'Client/Company': String(r.client_name),
      'Job Position': String(r.applied_position),
      'Recruiter/Manager': String(r.recruiter_name),
      'Assigned Evaluator': r.evaluator_name ? String(r.evaluator_name) : 'Unassigned',
      'Evaluation Status': String(r.status),
      'Final Conclusion': r.recommendation ? String(r.recommendation) : '',
      'Incomplete Reason': r.incomplete_reason ? String(r.incomplete_reason) : '',
      'Incomplete Remarks': r.incomplete_remarks ? String(r.incomplete_remarks) : '',
    }));
}

type ReportFilters = {
  evaluator?: string;
  employeeId?: string;
  client?: string;
  department?: string;
  market?: string;
  employmentType?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  period?: 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annually' | 'Custom';
};

function toIsoDate(value: unknown): string {
  if (!value) return '';
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

function periodStartAndEnd(filters: ReportFilters) {
  if (filters.dateFrom || filters.dateTo) {
    return {
      start: filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00.000Z`) : new Date('2000-01-01T00:00:00.000Z'),
      end: filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999Z`) : new Date('2100-12-31T23:59:59.999Z'),
    };
  }
  const now = new Date();
  const end = new Date(now);
  const start = new Date(now);
  if (filters.period === 'Monthly') start.setUTCMonth(start.getUTCMonth() - 1);
  else if (filters.period === 'Quarterly') start.setUTCMonth(start.getUTCMonth() - 3);
  else if (filters.period === 'Half-Yearly') start.setUTCMonth(start.getUTCMonth() - 6);
  else if (filters.period === 'Annually') start.setUTCFullYear(start.getUTCFullYear() - 1);
  else start.setUTCMonth(start.getUTCMonth() - 12);
  return { start, end };
}

function isWithinRequestedPeriod(value: unknown, filters: ScopedReportQuery): boolean {
  const dateFrom = typeof filters.dateFrom === 'string' ? filters.dateFrom : undefined;
  const dateTo = typeof filters.dateTo === 'string' ? filters.dateTo : undefined;
  if (!filters.recruiterId) {
    const date = toIsoDate(value);
    return (!dateFrom || Boolean(date && date >= dateFrom)) && (!dateTo || Boolean(date && date <= dateTo));
  }
  const period = typeof filters.period === 'string' ? filters.period as ReportFilters['period'] : undefined;
  const { start, end } = periodStartAndEnd({ dateFrom, dateTo, period });
  const time = new Date(String(value)).getTime();
  return Number.isFinite(time) && time >= start.getTime() && time <= end.getTime();
}

function getFilteredEvaluatorRows(db: ReturnType<typeof getDb>, filters: ReportFilters) {
  let sql = 'SELECT * FROM evaluator_profiles WHERE 1=1';
  const params: string[] = [];
  if (filters.evaluator) {
    sql += ' AND name = ?';
    params.push(filters.evaluator);
  }
  if (filters.employeeId) {
    sql += ' AND employee_id = ?';
    params.push(filters.employeeId);
  }
  if (filters.department) {
    sql += ' AND department = ?';
    params.push(filters.department);
  }
  if (filters.market) {
    sql += ' AND market = ?';
    params.push(filters.market);
  }
  if (filters.employmentType) {
    sql += ' AND employment_type = ?';
    params.push(filters.employmentType);
  }
  sql += ' ORDER BY name ASC';
  return db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
}

function evaluatorRows(db: ReturnType<typeof getDb>, filters: ReportFilters = {}) {
  const evaluators = getFilteredEvaluatorRows(db, filters);
  const { start, end } = periodStartAndEnd(filters);

  return evaluators.map((ev) => {
    const evaluatorId = String(ev.id);
    const interviews = db.prepare(`
      SELECT i.* FROM interview_schedules i
      WHERE i.evaluator_id=? AND (i.requested_at IS NULL OR (i.requested_at >= ? AND i.requested_at <= ?))
    `).all(evaluatorId, start.toISOString(), end.toISOString()) as Array<Record<string, unknown>>;
    const feedback = db.prepare(`
      SELECT f.* FROM evaluation_feedback f
      WHERE f.evaluator_id=? AND (f.submitted_at IS NULL OR (f.submitted_at >= ? AND f.submitted_at <= ?))
    `).all(evaluatorId, start.toISOString(), end.toISOString()) as Array<Record<string, unknown>>;

    const completed = interviews.filter((i) => i.status === 'Completed');
    const cancelled = interviews.filter((i) => i.status === 'Cancelled');
    const pending = interviews.filter((i) => ['Scheduled', 'Upcoming', 'Rescheduled', 'Pending Assignment', 'Evaluation Requested', 'In Progress'].includes(String(i.status)));
    const incomplete = interviews.filter((i) =>
      i.status === 'Cancelled' && (i.incomplete_reason || i.incomplete_remarks)
    );
    const noShows = interviews.filter((i) =>
      i.status === 'Cancelled' && /did not join|did not answer|unavailable|no show/i.test(`${String(i.incomplete_reason || '')} ${String(i.incomplete_remarks || '')}`)
    );
    const submitted = feedback.filter((f) => f.status !== 'Report Pending');
    const approved = feedback.filter((f) => f.status === 'Approved');
    const correction = feedback.filter((f) => f.status === 'Correction Required');
    const fit = feedback.filter((f) => ['Fit', 'Recommended'].includes(String(f.recommendation)));
    const notFit = feedback.filter((f) => ['Not Fit', 'Not Recommended'].includes(String(f.recommendation)));
    const borderline = feedback.filter((f) => f.recommendation === 'Borderline Fit');

    const avgOverall = submitted.length
      ? submitted.reduce((sum, f) => sum + Number(f.overall_rating || 0), 0) / submitted.length
      : 0;
    const technicalRatings = feedback.flatMap((f) =>
      db.prepare('SELECT rating FROM evaluation_feedback_skill_ratings WHERE feedback_id=?').all(String(f.id)) as Array<{ rating: number }>
    );
    const avgTechnical = technicalRatings.length
      ? technicalRatings.reduce((sum, r) => sum + Number(r.rating), 0) / technicalRatings.length
      : 0;
    const submissionTimes = submitted
      .map((f) => {
        const interview = interviews.find((i) => i.id === f.interview_id);
        if (!interview?.completed_at || !f.submitted_at) return null;
        const hours = (new Date(String(f.submitted_at)).getTime() - new Date(String(interview.completed_at)).getTime()) / 3600000;
        return Number.isFinite(hours) && hours >= 0 ? hours : null;
      })
      .filter((h): h is number => h !== null);
    const avgSubmissionHours = submissionTimes.length
      ? submissionTimes.reduce((sum, h) => sum + h, 0) / submissionTimes.length
      : 0;

    const periodDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
    const workingDaysPerWeek = JSON.parse(String(ev.working_days_json || '[]')).length || 5;
    const availableWorkingDays = Math.max(1, Math.round(periodDays * workingDaysPerWeek / 7));
    const completionPct = interviews.length ? (completed.length / interviews.length) * 100 : 0;
    const approvalPct = submitted.length ? (approved.length / submitted.length) * 100 : 0;
    const correctionPct = submitted.length ? (correction.length / submitted.length) * 100 : 0;
    const capacity = Math.max(1, Number(ev.max_weekly_load || 1) * (periodDays / 7));
    const utilization = Math.min(100, (completed.length / capacity) * 100);
    const switchCount = db.prepare(`
      SELECT COUNT(*) as c FROM evaluator_candidate_switch_history
      WHERE original_evaluator_id=? AND switched_at>=? AND switched_at<=?
    `).get(evaluatorId, start.toISOString(), end.toISOString()) as { c: number };

    return {
      'Evaluator Name': String(ev.name),
      'Employee ID': String(ev.employee_id),
      'Department': String(ev.department),
      'Technical Specialization': String((db.prepare('SELECT skill_name FROM evaluator_skillsets WHERE evaluator_id=? ORDER BY is_primary DESC, experience_years DESC').all(evaluatorId) as Array<{ skill_name: string }>).map((s) => s.skill_name).join(', ')),
      'Employment Type': String(ev.employment_type || 'Full-Time'),
      'Market': String(ev.market),
      'Shift': String(ev.working_shift || 'Domestic Day Shift'),
      'Total Candidates Assigned': new Set(interviews.map((i) => String(i.candidate_id))).size,
      'Total Interviews Scheduled': interviews.length,
      'Completed Evaluations': completed.length,
      'Pending Evaluations': pending.length,
      'Incomplete Evaluations': incomplete.length,
      'Cancelled Interviews': cancelled.length,
      'Candidate No-Shows': noShows.length,
      'Reports Submitted': submitted.length,
      'Reports Pending Submission': Math.max(0, completed.length - submitted.length),
      'Reports Approved': approved.length,
      'Reports Returned for Correction': correction.length,
      'Candidate Switching Count': Number(switchCount.c),
      'Average Technical Rating': Number(avgTechnical.toFixed(2)),
      'Average Overall Feedback Rating': Number(avgOverall.toFixed(2)),
      'Fit Count': fit.length,
      'Not Fit Count': notFit.length,
      'Borderline Fit Count': borderline.length,
      'Report Approval Percentage': Number(approvalPct.toFixed(2)),
      'Report Correction Percentage': Number(correctionPct.toFixed(2)),
      'Average Report Submission Time (Hours)': Number(avgSubmissionHours.toFixed(2)),
      'Evaluation Completion Percentage': Number(completionPct.toFixed(2)),
      'Average Completed Interviews per Working Day': Number((completed.length / availableWorkingDays).toFixed(2)),
      'Workload': Number(ev.current_load || 0),
      'Weekly Capacity': Number(ev.max_weekly_load || 0),
      'Evaluator Utilization Percentage': Number(utilization.toFixed(2)),
    };
  });
}

function clientRows(db: ReturnType<typeof getDb>, filters: ScopedReportQuery = {}) {
  const rows = db.prepare(`
    SELECT cl.name as client_name, i.applied_position, i.status, i.scheduled_start, i.requested_at,
           c.id as candidate_id, c.recruiter_id, c.department, c.market,
           ep.name as evaluator_name, ep.employee_id, ep.employment_type,
           f.recommendation, f.status as feedback_status
    FROM interview_schedules i
    JOIN candidates c ON c.id=i.candidate_id
    JOIN clients cl ON cl.id=i.client_id
    LEFT JOIN evaluator_profiles ep ON ep.id=i.evaluator_id
    LEFT JOIN evaluation_feedback f ON f.interview_id=i.id
  `).all() as Array<Record<string, unknown>>;
  const filteredRows = rows
    .filter((r) => !filters.recruiterId || String(r.recruiter_id || '') === filters.recruiterId)
    .filter((r) => !filters.client || String(r.client_name) === String(filters.client))
    .filter((r) => !filters.recruiterId || !filters.evaluator || String(r.evaluator_name || '') === String(filters.evaluator))
    .filter((r) => !filters.recruiterId || !filters.employeeId || String(r.employee_id || '') === String(filters.employeeId))
    .filter((r) => !filters.recruiterId || !filters.department || String(r.department || '') === String(filters.department))
    .filter((r) => !filters.recruiterId || !filters.market || String(r.market || '') === String(filters.market))
    .filter((r) => !filters.recruiterId || !filters.employmentType || String(r.employment_type || '') === String(filters.employmentType))
    .filter((r) => !filters.recruiterId || !filters.status || String(r.status || '') === String(filters.status) || String(r.feedback_status || '') === String(filters.status))
    .filter((r) => {
      const value = r.scheduled_start || r.requested_at;
      return !value || isWithinRequestedPeriod(value, filters);
    });
  const groups = new Map<string, Array<Record<string, unknown>>>();
  filteredRows.forEach((r) => {
    const key = `${String(r.client_name)}|${String(r.applied_position)}`;
    groups.set(key, [...(groups.get(key) || []), r]);
  });
  return Array.from(groups.entries()).map(([key, items]) => {
    const [clientName, position] = key.split('|');
    return {
      'Client/Company': clientName,
      'Job Position': position,
      'Total Candidates': items.length,
      'Assigned Evaluations': items.filter((i) => i.status !== 'Evaluation Requested' && i.status !== 'Pending Assignment').length,
      'Completed Evaluations': items.filter((i) => i.status === 'Completed').length,
      'Pending Evaluations': items.filter((i) => ['Scheduled', 'Upcoming', 'In Progress', 'Pending Assignment', 'Evaluation Requested'].includes(String(i.status))).length,
      'Fit': items.filter((i) => i.recommendation === 'Fit' || i.recommendation === 'Recommended').length,
      'Not Fit': items.filter((i) => i.recommendation === 'Not Fit' || i.recommendation === 'Not Recommended').length,
      'Borderline Fit': items.filter((i) => i.recommendation === 'Borderline Fit').length,
    };
  });
}

function feedbackRows(db: ReturnType<typeof getDb>, filters: ScopedReportQuery = {}) {
  const rows = db.prepare(`
    SELECT f.*, c.name as candidate_name, c.id as candidate_id, i.applied_position,
           i.scheduled_start, cl.name as client_name, ep.name as evaluator_name,
           c.recruiter_name, c.recruiter_id, c.department, c.market,
           ep.employee_id, ep.employment_type, i.status as interview_status
    FROM evaluation_feedback f
    JOIN interview_schedules i ON i.id=f.interview_id
    JOIN candidates c ON c.id=f.candidate_id
    JOIN clients cl ON cl.id=i.client_id
    JOIN evaluator_profiles ep ON ep.id=f.evaluator_id
  `).all() as Array<Record<string, unknown>>;
  const filteredRows = rows
    .filter((r) => !filters.recruiterId || String(r.recruiter_id || '') === filters.recruiterId)
    .filter((r) => !filters.client || String(r.client_name) === String(filters.client))
    .filter((r) => !filters.evaluator || String(r.evaluator_name) === String(filters.evaluator))
    .filter((r) => !filters.recruiterId || !filters.employeeId || String(r.employee_id || '') === String(filters.employeeId))
    .filter((r) => !filters.recruiterId || !filters.department || String(r.department || '') === String(filters.department))
    .filter((r) => !filters.recruiterId || !filters.market || String(r.market || '') === String(filters.market))
    .filter((r) => !filters.recruiterId || !filters.employmentType || String(r.employment_type || '') === String(filters.employmentType))
    .filter((r) => !filters.recruiterId || !filters.status || String(r.status || '') === String(filters.status) || String(r.interview_status || '') === String(filters.status))
    .filter((r) => {
      const value = r.submitted_at || r.scheduled_start;
      return !value || isWithinRequestedPeriod(value, filters);
    });
  return filteredRows.flatMap((r) => {
    const ratings = db.prepare('SELECT skill_name,rating,remarks FROM evaluation_feedback_skill_ratings WHERE feedback_id=?')
      .all(String(r.id)) as Array<{ skill_name: string; rating: number; remarks: string }>;
    if (ratings.length === 0) {
      return [{
        'Candidate Name': String(r.candidate_name),
        'Candidate ID': String(r.candidate_id),
        'Client/Company': String(r.client_name),
        'Job Position': String(r.applied_position),
        'Evaluator': String(r.evaluator_name),
        'Technical Skill': '',
        'Rating': '',
        'Remarks': '',
        'Overall Rating': Number(r.overall_rating),
        'Strengths': String(r.strengths),
        'Areas of Improvement': String(r.areas_of_improvement),
        'Final Recommendation': String(r.recommendation),
        'Approval Status': String(r.status),
      }];
    }
    return ratings.map((rating) => ({
      'Candidate Name': String(r.candidate_name),
      'Candidate ID': String(r.candidate_id),
      'Client/Company': String(r.client_name),
      'Job Position': String(r.applied_position),
      'Evaluator': String(r.evaluator_name),
      'Technical Skill': rating.skill_name,
      'Rating': String(rating.rating),
      'Remarks': rating.remarks,
      'Overall Rating': Number(r.overall_rating),
      'Strengths': String(r.strengths),
      'Areas of Improvement': String(r.areas_of_improvement),
      'Final Recommendation': String(r.recommendation),
      'Approval Status': String(r.status),
    }));
  });
}

reportRouter.get('/export/:type', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN', 'RECRUITER'), (req, res) => {
  const type = String(req.params.type) as ReportType;
  const db = getDb();
  const user = req.authUser!;
  const requestedReportType = typeof req.query.reportType === 'string' ? req.query.reportType : 'All';
  const exportReportType: Record<ReportType, string> = {
    operational: 'Candidate Evaluation Report',
    'evaluator-performance': 'Evaluator Performance Report',
    'client-wise': 'Client-wise Evaluation Report',
    feedback: 'Technical Feedback Report',
  };
  const reportTypeMatches = user.role !== 'RECRUITER' || requestedReportType === 'All' || requestedReportType === exportReportType[type];
  const allowed: ReportType[] = ['operational', 'evaluator-performance', 'client-wise', 'feedback'];
  if (!allowed.includes(type)) {
    res.status(400).json({ error: 'Invalid report type.' });
    return;
  }
  const workbook = XLSX.utils.book_new();

  const addSheet = (name: string, rows: Array<Record<string, unknown>>) => {
    const safeRows = rows.length > 0 ? rows : [{ 'No Records': 'No records found for the selected filters' }];
    const sheet = XLSX.utils.json_to_sheet(safeRows);
    const keys = Object.keys(safeRows[0]);
    sheet['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(keys.length - 1)}${safeRows.length + 1}` };
    sheet['!cols'] = keys.map((key) => ({ wch: Math.min(Math.max(key.length + 3, 16), 42) }));
    sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    keys.forEach((_, colIndex) => {
      const address = XLSX.utils.encode_cell({ r: 0, c: colIndex });
      if (!sheet[address]) return;
      sheet[address].s = { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: '7A1F2B' } }, alignment: { horizontal: 'center', vertical: 'center', wrapText: true } };
    });
    XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
  };

  if (type === 'evaluator-performance' && user.role === 'RECRUITER') {
    const filters: ReportFilters = {
      evaluator: typeof req.query.evaluator === 'string' ? req.query.evaluator : undefined,
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
      client: typeof req.query.client === 'string' ? req.query.client : undefined,
      department: typeof req.query.department === 'string' ? req.query.department : undefined,
      market: typeof req.query.market === 'string' ? req.query.market : undefined,
      employmentType: typeof req.query.employmentType === 'string' ? req.query.employmentType : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      period: typeof req.query.period === 'string' ? req.query.period as ReportFilters['period'] : undefined,
    };
    const { start, end } = periodStartAndEnd(filters);
    const records = db.prepare(`
      SELECT i.status, i.requested_at, i.scheduled_start, i.completed_at,
             f.status as feedback_status, f.recommendation,
             c.id as candidate_id, c.name as candidate_name, c.applied_position,
             c.department, c.market, c.recruiter_id,
             cl.name as client_name, ep.name as evaluator_name, ep.employee_id, ep.employment_type
      FROM interview_schedules i
      JOIN candidates c ON c.id = i.candidate_id
      JOIN clients cl ON cl.id = i.client_id
      LEFT JOIN evaluator_profiles ep ON ep.id = i.evaluator_id
      LEFT JOIN evaluation_feedback f ON f.interview_id = i.id
      WHERE c.recruiter_id = ?
      ORDER BY COALESCE(i.scheduled_start, i.requested_at) DESC
    `).all(user.id) as Array<Record<string, unknown>>;
    const rows = records.filter((r) => {
      if (!reportTypeMatches) return false;
      const date = r.completed_at || r.scheduled_start || r.requested_at;
      const time = date ? new Date(String(date)).getTime() : NaN;
      return (!filters.evaluator || String(r.evaluator_name || '') === filters.evaluator) &&
        (!filters.employeeId || String(r.employee_id || '') === filters.employeeId) &&
        (!filters.client || String(r.client_name) === filters.client) &&
        (!filters.department || String(r.department) === filters.department) &&
        (!filters.market || String(r.market) === filters.market) &&
        (!filters.employmentType || String(r.employment_type || '') === filters.employmentType) &&
        (!filters.status || String(r.status) === filters.status || String(r.feedback_status || '') === filters.status) &&
        (!Number.isFinite(time) || (time >= start.getTime() && time <= end.getTime()));
    }).map((r) => ({
      'Candidate Name': String(r.candidate_name),
      'Candidate ID': String(r.candidate_id),
      'Job Position': String(r.applied_position),
      'Client Name': String(r.client_name),
      'Evaluator Name': String(r.evaluator_name || 'Unassigned'),
      'Employee ID': String(r.employee_id || ''),
      'Department': String(r.department || ''),
      'Market': String(r.market || ''),
      'Employment Type': String(r.employment_type || ''),
      'Interview Date': r.scheduled_start ? toIsoDate(r.scheduled_start) : '',
      'Interview Status': String(r.status),
      'Report Status': String(r.feedback_status || 'Report Pending'),
      'Final Conclusion': String(r.recommendation || ''),
    }));
    addSheet('Recruiter Evaluator Records', rows);
    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer', cellStyles: true });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="evaluator-report.xlsx"');
    res.send(buffer);
    return;
  }

  if (type === 'evaluator-performance') {
    const filters: ReportFilters = {
      evaluator: typeof req.query.evaluator === 'string' ? req.query.evaluator : undefined,
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
      client: typeof req.query.client === 'string' ? req.query.client : undefined,
      department: typeof req.query.department === 'string' ? req.query.department : undefined,
      market: typeof req.query.market === 'string' ? req.query.market : undefined,
      employmentType: typeof req.query.employmentType === 'string' ? req.query.employmentType : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
      period: typeof req.query.period === 'string' ? req.query.period as ReportFilters['period'] : undefined,
    };
    const { start, end } = periodStartAndEnd(filters);
    const evaluators = getFilteredEvaluatorRows(db, filters);
    const evaluatorIds = new Set(evaluators.map((e) => String(e.id)));
    const summary = evaluatorRows(db, filters);

    const masterRows = evaluators.map((ev) => ({
      'Evaluator Name': String(ev.name),
      'Employee ID': String(ev.employee_id),
      'Department': String(ev.department),
      'Team': String(ev.team),
      'Technical Specialization': (db.prepare('SELECT skill_name FROM evaluator_skillsets WHERE evaluator_id=? ORDER BY is_primary DESC, experience_years DESC').all(String(ev.id)) as Array<{ skill_name: string }>).map((s) => s.skill_name).join(', '),
      'Employment Type': String(ev.employment_type || 'Full-Time'),
      'Market': String(ev.market),
      'Shift': String(ev.working_shift || 'Domestic Day Shift'),
      'Timezone': String(ev.timezone),
      'Availability Status': String(ev.availability_status),
      'Candidate Switching Permission': Boolean(ev.candidate_switch_permission) ? 'Enabled' : 'Disabled',
      'Profile Status': String(ev.profile_status || 'Active'),
    }));

    const candidateRows = db.prepare(`
      SELECT i.id, i.status, i.requested_at, i.scheduled_start, i.completed_at, i.incomplete_reason,
             c.id as candidate_id, c.name as candidate_name, c.applied_position,
             cl.name as client_name, ep.id as evaluator_id, ep.name as evaluator_name,
             ep.employee_id, f.recommendation, f.status as feedback_status
      FROM interview_schedules i
      JOIN candidates c ON c.id=i.candidate_id
      JOIN clients cl ON cl.id=i.client_id
      LEFT JOIN evaluator_profiles ep ON ep.id=i.evaluator_id
      LEFT JOIN evaluation_feedback f ON f.interview_id=i.id
      WHERE 1=1
    `).all() as Array<Record<string, unknown>>;
    const candidateEvaluationRows = candidateRows
      .filter((r) => !r.evaluator_id || evaluatorIds.has(String(r.evaluator_id)))
      .filter((r) => !filters.client || String(r.client_name) === filters.client)
      .filter((r) => !filters.status || String(r.status) === filters.status)
      .filter((r) => {
        const date = r.completed_at || r.scheduled_start || r.requested_at;
        if (!date) return true;
        const value = new Date(String(date));
        return value >= start && value <= end;
      })
      .map((r) => ({
        'Candidate Name': String(r.candidate_name),
        'Candidate ID': String(r.candidate_id),
        'Job Position': String(r.applied_position),
        'Client/Company': String(r.client_name),
        'Evaluator Name': r.evaluator_name ? String(r.evaluator_name) : 'Unassigned',
        'Employee ID': r.employee_id ? String(r.employee_id) : '',
        'Interview Date': r.scheduled_start ? toIsoDate(r.scheduled_start) : '',
        'Completed Date': r.completed_at ? toIsoDate(r.completed_at) : '',
        'Interview Status': String(r.status),
        'Incomplete Reason': r.incomplete_reason ? String(r.incomplete_reason) : '',
        'Report Status': r.feedback_status ? String(r.feedback_status) : 'Report Pending',
        'Final Conclusion': r.recommendation ? String(r.recommendation) : '',
      }));

    const monthlyRows: Array<Record<string, unknown>> = [];
    const quarterlyRows: Array<Record<string, unknown>> = [];
    for (const ev of evaluators) {
      const evId = String(ev.id);
      const interviewRows = db.prepare(`
        SELECT i.* FROM interview_schedules i
        WHERE i.evaluator_id=? AND i.requested_at>=? AND i.requested_at<=?
      `).all(evId, start.toISOString(), end.toISOString()) as Array<Record<string, unknown>>;
      const monthMap = new Map<string, Array<Record<string, unknown>>>();
      const quarterMap = new Map<string, Array<Record<string, unknown>>>();
      interviewRows.forEach((r) => {
        const date = new Date(String(r.requested_at));
        if (Number.isNaN(date.getTime())) return;
        const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
        monthMap.set(month, [...(monthMap.get(month) || []), r]);
        const quarter = `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
        quarterMap.set(quarter, [...(quarterMap.get(quarter) || []), r]);
      });
      monthMap.forEach((items, month) => monthlyRows.push({
        'Evaluator Name': String(ev.name),
        'Employee ID': String(ev.employee_id),
        'Month': month,
        'Assigned': items.length,
        'Completed': items.filter((i) => i.status === 'Completed').length,
        'Pending': items.filter((i) => !['Completed', 'Cancelled'].includes(String(i.status))).length,
        'Cancelled': items.filter((i) => i.status === 'Cancelled').length,
        'Incomplete': items.filter((i) => i.status === 'Cancelled' && (i.incomplete_reason || i.incomplete_remarks)).length,
      }));
      quarterMap.forEach((items, quarter) => quarterlyRows.push({
        'Evaluator Name': String(ev.name),
        'Employee ID': String(ev.employee_id),
        'Quarter': quarter,
        'Assigned': items.length,
        'Completed': items.filter((i) => i.status === 'Completed').length,
        'Pending': items.filter((i) => !['Completed', 'Cancelled'].includes(String(i.status))).length,
        'Cancelled': items.filter((i) => i.status === 'Cancelled').length,
        'Incomplete': items.filter((i) => i.status === 'Cancelled' && (i.incomplete_reason || i.incomplete_remarks)).length,
      }));
    }

    const technicalRows: Array<Record<string, unknown>> = [];
    db.prepare(`
      SELECT f.*, c.name as candidate_name, c.id as candidate_id, i.applied_position, cl.name as client_name,
             ep.name as evaluator_name, ep.employee_id
      FROM evaluation_feedback f
      JOIN candidates c ON c.id=f.candidate_id
      JOIN interview_schedules i ON i.id=f.interview_id
      JOIN clients cl ON cl.id=i.client_id
      JOIN evaluator_profiles ep ON ep.id=f.evaluator_id
    `).all().forEach((row) => {
      const r = row as Record<string, unknown>;
      if (!evaluatorIds.has(String(r.evaluator_id))) return;
      const ratings = db.prepare('SELECT skill_name,rating,remarks FROM evaluation_feedback_skill_ratings WHERE feedback_id=?').all(String(r.id)) as Array<{ skill_name: string; rating: number; remarks: string }>;
      ratings.forEach((rating) => technicalRows.push({
        'Candidate Name': String(r.candidate_name),
        'Candidate ID': String(r.candidate_id),
        'Job Position': String(r.applied_position),
        'Client/Company': String(r.client_name),
        'Evaluator Name': String(r.evaluator_name),
        'Employee ID': String(r.employee_id),
        'Technical Skill': rating.skill_name,
        'Rating': rating.rating,
        'Remarks': rating.remarks,
        'Overall Feedback Rating': Number(r.overall_rating),
        'Final Recommendation': String(r.recommendation),
        'Approval Status': String(r.status),
      }));
    });

    const clientSummary = clientRows(db, req.query).filter((row) => !filters.client || row['Client/Company'] === filters.client);
    const pendingRows = candidateEvaluationRows
      .filter((r) => ['Scheduled', 'Upcoming', 'Rescheduled', 'Pending Assignment', 'Evaluation Requested', 'In Progress'].includes(String(r['Interview Status'])) ||
        (String(r['Interview Status']) === 'Cancelled') ||
        (String(r['Report Status']) === 'Report Pending' && String(r['Interview Status']) === 'Completed'))
      .map((r) => ({
        ...r,
        'Pending Category': String(r['Interview Status']) === 'Completed' ? 'Report Pending Submission' : String(r['Interview Status']) === 'Cancelled' ? 'Incomplete / Cancelled' : 'Interview Pending',
      }));

    const historyRows = db.prepare(`
      SELECT h.*, c.name as candidate_name, i.applied_position,
             oe.name as original_evaluator_name, oe.employee_id as original_employee_id,
             re.name as replacement_evaluator_name, re.employee_id as replacement_employee_id
      FROM evaluator_candidate_switch_history h
      JOIN candidates c ON c.id=h.candidate_id
      JOIN interview_schedules i ON i.id=h.interview_id
      JOIN evaluator_profiles oe ON oe.id=h.original_evaluator_id
      JOIN evaluator_profiles re ON re.id=h.replacement_evaluator_id
      ORDER BY h.switched_at DESC
    `).all() as Array<Record<string, unknown>>;
    const reportHistoryRows = db.prepare(`
      SELECT f.id, f.status, f.submitted_at, f.updated_at, f.current_version, f.recommendation,
             c.name as candidate_name, ep.name as evaluator_name, ep.employee_id
      FROM evaluation_feedback f
      JOIN candidates c ON c.id=f.candidate_id
      JOIN evaluator_profiles ep ON ep.id=f.evaluator_id
    `).all() as Array<Record<string, unknown>>;
    const submissionHistory = reportHistoryRows
      .filter((r) => evaluatorIds.has(String((db.prepare('SELECT id FROM evaluator_profiles WHERE name=?').get(String(r.evaluator_name)) as { id: string } | undefined)?.id || '')))
      .map((r) => ({
        'Evaluator Name': String(r.evaluator_name),
        'Employee ID': String(r.employee_id),
        'Candidate': String(r.candidate_name),
        'Feedback ID': String(r.id),
        'Report Status': String(r.status),
        'Final Recommendation': String(r.recommendation),
        'Submitted At': r.submitted_at ? toIsoDate(r.submitted_at) : '',
        'Last Updated': r.updated_at ? toIsoDate(r.updated_at) : '',
        'Version': Number(r.current_version),
      }));
    const switchHistory = historyRows
      .filter((r) => evaluatorIds.has(String(r.original_evaluator_id)))
      .map((r) => ({
        'Candidate': String(r.candidate_name),
        'Job Position': String(r.applied_position),
        'Original Evaluator': String(r.original_evaluator_name),
        'Original Employee ID': String(r.original_employee_id),
        'Replacement Evaluator': String(r.replacement_evaluator_name),
        'Replacement Employee ID': String(r.replacement_employee_id),
        'Reason': String(r.reason),
        'Switched At': toIsoDate(r.switched_at),
      }));
    const workloadRows = evaluators.map((ev) => {
      const evId = String(ev.id);
      const items = db.prepare('SELECT status FROM interview_schedules WHERE evaluator_id=?').all(evId) as Array<{ status: string }>;
      const completedCount = items.filter((i) => i.status === 'Completed').length;
      const periodWeeks = Math.max(1, (end.getTime() - start.getTime()) / (7 * 86400000));
      return {
        'Evaluator Name': String(ev.name),
        'Employee ID': String(ev.employee_id),
        'Current Workload': Number(ev.current_load || 0),
        'Maximum Weekly Load': Number(ev.max_weekly_load || 0),
        'Capacity for Period': Number((Number(ev.max_weekly_load || 0) * periodWeeks).toFixed(2)),
        'Assigned in Period': items.length,
        'Completed in Period': completedCount,
        'Utilization Percentage': Number(Math.min(100, (completedCount / Math.max(1, Number(ev.max_weekly_load || 0) * periodWeeks)) * 100).toFixed(2)),
      };
    });

    addSheet('Evaluator Master Details', masterRows);
    addSheet('Candidate-wise Evaluation Records', candidateEvaluationRows);
    addSheet('Evaluator Performance Summary', summary);
    addSheet('Monthly Performance', monthlyRows);
    addSheet('Quarterly Performance', quarterlyRows);
    addSheet('Technical Feedback & Ratings', technicalRows);
    addSheet('Client-wise Evaluation Summary', clientSummary);
    addSheet('Pending & Incomplete Evaluations', pendingRows);
    addSheet('Report Submission & Approval', [...submissionHistory, ...switchHistory.map((r) => ({ 'Switch History': JSON.stringify(r) }))]);
    addSheet('Evaluator Workload & Utilization', workloadRows);

    const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer', cellStyles: true });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="comprehensive-evaluator-performance-report.xlsx"');
    res.send(buffer);
    return;
  }

  const filters: ScopedReportQuery = { ...req.query, recruiterId: user.role === 'RECRUITER' ? user.id : undefined };
  const rows = !reportTypeMatches ? [] :
    type === 'operational' ? operationalRows(db, filters)
      : type === 'client-wise' ? clientRows(db, filters)
        : feedbackRows(db, filters);
  const addSimpleSheet = (name: string, data: Array<Record<string, unknown>>) => {
    const safeRows = data.length ? data : [{ 'No Records': 'No records found' }];
    const sheet = XLSX.utils.json_to_sheet(safeRows);
    const keys = Object.keys(safeRows[0]);
    sheet['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(keys.length - 1)}${safeRows.length + 1}` };
    sheet['!cols'] = keys.map((key) => ({ wch: Math.min(Math.max(key.length + 3, 16), 42) }));
    sheet['!freeze'] = { xSplit: 0, ySplit: 1 };
    XLSX.utils.book_append_sheet(workbook, sheet, name.slice(0, 31));
  };
  addSimpleSheet(
    type === 'client-wise' ? 'Client Wise' : type === 'feedback' ? 'Feedback' : 'Operational Evaluation',
    rows as Array<Record<string, unknown>>
  );
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${type}-report.xlsx"`);
  res.send(buffer);
});

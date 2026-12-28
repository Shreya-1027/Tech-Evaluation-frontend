import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  MenuItem,
  TextField,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableFooter,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { ColumnDef, DataTable } from './DataTable';
import { StatusBadge } from './StatusBadge';
import { API_CONFIG, feedbackApi, interviewsApi } from '../services/apiClient';
import { ClientName } from './ClientName';
import { useToast } from '../context/ToastContext';
import { useAppState } from '../context/AppStateContext';
import { TechEvaluationSheetCriterion, TechEvaluationSheetImage, TechEvaluationSheetRecord } from '../types';
import { formatDateOnly, formatDateTime } from '../utils/formatters';
import { exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, buildSimplePdfBytes, triggerPdfDownload } from '../utils/pdfExport';
import { recruiterDemoFeedback, recruiterDemoSheets, recruiterDemoStatusFeedback } from '../mocks/recruiterEvaluationMocks';
import { isRecruiterDocumentVisible, listSharedCandidates } from '../services/sharedWorkflowStore';
import { useSharedWorkflowSync } from '../hooks/useSharedWorkflowSync';
import { TechEvaluationSheetImageAttachments } from '../pages/evaluations/TechEvaluationSheetImageAttachments';

interface SharedFeedbackItem {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
  interviewDate: string | null;
  evaluatorName: string;
  incompleteReason: string | null;
  status: string;
  overallRating: number;
  recommendation: string;
  strengths: string;
  areasOfImprovement: string;
  additionalComments: string;
  submittedAt: string | null;
  submittedBy?: string | null;
  durationMins?: number;
  interviewStatus?: string;
  completionOutcome?: string | null;
  candidateDecision?: string | null;
  conclusion?: string;
  incompleteRemarks?: string | null;
  versions?: Array<Record<string, unknown>>;
  ratings: Array<{ skillName: string; rating: number; remarks: string }>;
  isDemo?: boolean;
}

interface SubmittedEvaluationOutputsProps {
  candidateId?: string;
  compact?: boolean;
  showSheets?: boolean;
  showFeedbacks?: boolean;
  recruiterReadOnlyFilters?: boolean;
  recruiterTabbedView?: boolean;
}

type SharedTechSheet = TechEvaluationSheetRecord & {
  appliedPosition?: string;
  candidateEmail?: string;
  candidatePhone?: string;
  isDemo?: boolean;
  recruiterVisible?: boolean;
  reviewComments?: string;
  correctionInProgress?: boolean;
  candidateDecision?: string | null;
};
type SharedFeedbackRow = SharedFeedbackItem & {
  recruiterVisible?: boolean;
  correctionInProgress?: boolean;
  candidateDecision?: string | null;
};

const getRecruiterFeedbackOutcome = (feedback: SharedFeedbackItem) => {
  if (feedback.completionOutcome === 'Incomplete') {
    return { status: 'Pending', label: 'Incompleted' };
  }
  if (feedback.candidateDecision === 'Rejected') {
    return { status: 'Rejected', label: 'Completed · Rejected' };
  }
  if (feedback.candidateDecision === 'Selected') {
    return { status: 'Selected', label: 'Completed · Selected' };
  }
  return { status: feedback.status, label: feedback.status };
};

const isOutcomeOnlyFeedback = (feedback: SharedFeedbackItem) =>
  feedback.completionOutcome === 'Incomplete' || feedback.candidateDecision === 'Rejected';
export const SubmittedEvaluationOutputs: React.FC<SubmittedEvaluationOutputsProps> = ({
  candidateId,
  compact = false,
  showSheets = true,
  showFeedbacks = true,
  recruiterReadOnlyFilters = false,
  recruiterTabbedView = false,
}) => {
  const { showToast } = useToast();
  const { candidates } = useAppState();
  const [sheets, setSheets] = useState<SharedTechSheet[]>([]);
  const [feedbacks, setFeedbacks] = useState<SharedFeedbackRow[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<SharedTechSheet | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState<SharedFeedbackItem | null>(null);
  const [sheetStatusFilter, setSheetStatusFilter] = useState('All');
  const [sheetMarketFilter, setSheetMarketFilter] = useState('All');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [recheckTarget, setRecheckTarget] = useState<SharedTechSheet | SharedFeedbackRow | null>(null);
  const [recheckReason, setRecheckReason] = useState('');
  const [recheckSubmitting, setRecheckSubmitting] = useState(false);
  const [candidateDecisions, setCandidateDecisions] = useState<Record<string, string>>({});

  const reloadOutputs = React.useCallback(() => {
    feedbackApi
      .listSheets()
      .then((res) => {
        const mapped = (res.sheets || [])
          // The recruiter API is already ownership scoped and only returns approved
          // sheets. Treat each returned row as eligible even if its legacy status
          // field is absent or uses a different spelling.
          .map((s): SharedTechSheet => {
            const reportStatus = String(s.reportStatus || s.status || 'Submitted');
            const visible = isRecruiterDocumentVisible(s);
            const sheetCandidateId = String(s.candidate_id || s.candidateId || '');
            const candidate = (candidates || []).find((item) => item.id === sheetCandidateId);
            return {
              id: String(s.id || s.evaluation_id || ''),
              evaluationId: String(s.evaluation_id || s.evaluationId || ''),
              candidateId: sheetCandidateId,
              candidateName: String(s.candidate_name || s.candidateName || ''),
              submissionSource: String(s.submissionSource || 'EVALUATOR'),
              candidateEmail: candidate?.email,
              candidatePhone: candidate?.phone,
              evaluatorId: String(s.evaluator_id || s.evaluatorId || ''),
              evaluatorName: String(s.evaluator_name || s.evaluatorName || ''),
              department: String(s.department || 'Backend Engineering'),
              market: (s.market as TechEvaluationSheetRecord['market']) || 'Domestic',
              clientName: String(s.client_name || s.clientName || ''),
              appliedPosition: String(s.applied_position || s.appliedPosition || ''),
              skills: Array.isArray(candidate?.skills) && candidate.skills.length
                ? candidate.skills.map((skill) => String(skill))
                : Array.isArray(s.skills)
                  ? (s.skills as string[])
                  : [],
              evaluationDate: String(s.evaluation_date || s.evaluationDate || s.scheduled_start || s.updated_at || ''),
              criteria: Array.isArray(s.criteria) ? (s.criteria as TechEvaluationSheetCriterion[]) : [],
              images: Array.isArray(s.images) ? (s.images as TechEvaluationSheetImage[]) : [],
              overallRating: Number(s.overall_rating ?? s.overallRating ?? 0),
              status: String(s.status || s.reportStatus || 'Submitted'),
              updatedAt: String(s.updated_at || s.updatedAt || ''),
              submittedAt: s.submitted_at
                ? String(s.submitted_at)
                : s.submittedAt
                  ? String(s.submittedAt)
                  : undefined,
              submittedBy: s.submitted_by
                ? String(s.submitted_by)
                : s.submittedBy
                  ? String(s.submittedBy)
                  : undefined,
              reportStatus,
              recruiterVisible: s.recruiterVisible !== false && visible,
              reviewComments: s.reviewComments ? String(s.reviewComments) : '',
              correctionInProgress: !visible && (reportStatus === 'Correction Required' || s.recruiterVisible === false),
              finalRecommendation: s.finalRecommendation ? String(s.finalRecommendation) : undefined,
              strengths: s.strengths ? String(s.strengths) : undefined,
              areasOfImprovement: s.areasOfImprovement ? String(s.areasOfImprovement) : undefined,
              additionalComments: s.additionalComments ? String(s.additionalComments) : undefined,
            };
          });
        setSheets(mapped);
      })
      .catch((err: unknown) => {
        setSheets([]);
        showToast(err instanceof Error ? err.message : 'Unable to load evaluation sheets.', 'error');
      });

    const feedbackRequest = feedbackApi.list().catch(() => ({ feedback: [] }));
    const outcomesRequest = recruiterTabbedView
      ? interviewsApi.list().catch(() => ({ interviews: [] }))
      : Promise.resolve({ interviews: [] });
    Promise.all([feedbackRequest, outcomesRequest])
      .then(([feedbackResult, outcomesResult]) => {
        const mapped = (feedbackResult.feedback || []).map((f) => {
          const visible = isRecruiterDocumentVisible(f);
          const status = String(f.status || 'Submitted');
          return {
            ...(f as unknown as SharedFeedbackItem),
            recruiterVisible: f.recruiterVisible !== false && visible,
            correctionInProgress: !visible && (status === 'Correction Required' || f.recruiterVisible === false),
          } as SharedFeedbackRow;
        });
        const byInterviewId = new Map<string, SharedFeedbackRow>();
        mapped.forEach((item) => {
          const key = String(item.interviewId || item.id || '');
          const prior = byInterviewId.get(key);
          const itemIsRejection = String((item as unknown as Record<string, unknown>).documentKind || '') === 'rejection_remarks'
            || item.candidateDecision === 'Rejected';
          const priorIsRejection = prior
            ? String((prior as unknown as Record<string, unknown>).documentKind || '') === 'rejection_remarks'
              || prior.candidateDecision === 'Rejected'
            : false;
          if (!prior || itemIsRejection || !priorIsRejection) byInterviewId.set(key, item);
        });
        outcomesResult.interviews
          .filter((interview) => interview.status === 'Completed' && (
            interview.completionOutcome === 'Incomplete' || interview.candidateDecision === 'Rejected'
          ))
          .forEach((interview) => {
            const isIncomplete = interview.completionOutcome === 'Incomplete';
            const outcomeLabel = isIncomplete
              ? `Incompleted · ${interview.incompleteReason || 'Reason not provided'}`
              : 'Completed · Rejected';
            const existing = byInterviewId.get(interview.id);
            const outcomeRecord: SharedFeedbackRow = {
              ...(existing || {} as SharedFeedbackRow),
              id: existing?.id || `OUTCOME-${interview.id}`,
              interviewId: interview.id,
              candidateId: interview.candidateId,
              candidateName: interview.candidateName,
              clientName: interview.clientName,
              appliedPosition: interview.appliedPosition,
              interviewDate: interview.scheduledStart,
              evaluatorName: interview.evaluatorName || '—',
              incompleteReason: isIncomplete ? interview.incompleteReason || null : null,
              incompleteRemarks: interview.notes || null,
              completionOutcome: interview.completionOutcome || null,
              candidateDecision: interview.candidateDecision || null,
              interviewStatus: interview.status,
              durationMins: interview.durationMins,
              status: existing?.status || 'Feedback Submitted',
              overallRating: existing?.overallRating || 0,
              recommendation: existing?.recommendation || 'Not Recommended',
              strengths: existing?.strengths || '',
              areasOfImprovement: existing?.areasOfImprovement || '',
              additionalComments: existing?.additionalComments || interview.notes || '',
              conclusion: existing?.conclusion || outcomeLabel,
              submittedAt: existing?.submittedAt || interview.completedAt,
              submittedBy: existing?.submittedBy || interview.evaluatorName || null,
              ratings: existing?.ratings || [],
              recruiterVisible: true,
              correctionInProgress: false,
            };
            byInterviewId.set(interview.id, outcomeRecord);
          });
        setFeedbacks(Array.from(byInterviewId.values()));
      })
      .catch((err: unknown) => {
        setFeedbacks([]);
        showToast(err instanceof Error ? err.message : 'Unable to load evaluation feedback.', 'error');
      });

    feedbackApi
      .listRechecks()
      .then((res) => {
        const map: Record<string, string> = {};
        listSharedCandidates().forEach((candidate) => {
          const cid = String(candidate.id || '');
          const decision = String(candidate.candidateDecision || candidate.evaluationStatus || '');
          if (cid && (decision === 'Selected' || decision === 'Rejected')) {
            map[cid] = decision;
          }
        });
        (res.rechecks || []).forEach((row) => {
          const cid = String(row.candidateId || '');
          const decision = String(row.decision || row.status || '');
          if (cid && (decision === 'Selected' || decision === 'Rejected')) {
            map[cid] = decision;
          }
        });
        setCandidateDecisions(map);
      })
      .catch(() => {
        const map: Record<string, string> = {};
        listSharedCandidates().forEach((candidate) => {
          const cid = String(candidate.id || '');
          const decision = String(candidate.candidateDecision || candidate.evaluationStatus || '');
          if (cid && (decision === 'Selected' || decision === 'Rejected')) {
            map[cid] = decision;
          }
        });
        setCandidateDecisions(map);
      });
  }, [candidates, recruiterTabbedView, showToast]);

  useEffect(() => {
    reloadOutputs();
  }, [reloadOutputs]);
  useSharedWorkflowSync(reloadOutputs, recruiterTabbedView || recruiterReadOnlyFilters);

  const scopedSheets = useMemo(
    () => sheets.filter((s) => {
      if (candidateId && s.candidateId !== candidateId) return false;
      const reportStatus = String((s as TechEvaluationSheetRecord & { reportStatus?: string }).reportStatus || s.status);
      if (recruiterTabbedView) {
        return Boolean(s.correctionInProgress) || isRecruiterDocumentVisible({
          ...s,
          reportStatus,
          recruiterVisible: s.recruiterVisible,
        } as unknown as Record<string, unknown>);
      }
      const date = (s.submittedAt || s.updatedAt || '').slice(0, 10);
      if (recruiterReadOnlyFilters && sheetStatusFilter !== 'All' && reportStatus !== sheetStatusFilter) return false;
      if (recruiterReadOnlyFilters && sheetMarketFilter !== 'All' && s.market !== sheetMarketFilter) return false;
      if (recruiterReadOnlyFilters && dateFrom && date && date < dateFrom) return false;
      if (recruiterReadOnlyFilters && dateTo && date && date > dateTo) return false;
      return true;
    }),
    [sheets, candidateId, recruiterReadOnlyFilters, recruiterTabbedView, sheetStatusFilter, sheetMarketFilter, dateFrom, dateTo]
  );

  const scopedFeedbacks = useMemo(
    () => feedbacks.filter((f) => {
      if (candidateId && f.candidateId !== candidateId) return false;
      if (recruiterTabbedView) {
        return Boolean(f.correctionInProgress) || isRecruiterDocumentVisible(f as unknown as Record<string, unknown>);
      }
      if (recruiterReadOnlyFilters && feedbackStatusFilter !== 'All' && f.status !== feedbackStatusFilter) return false;
      const date = (f.submittedAt || '').slice(0, 10);
      if (recruiterReadOnlyFilters && dateFrom && date && date < dateFrom) return false;
      if (recruiterReadOnlyFilters && dateTo && date && date > dateTo) return false;
      return true;
    }),
    [feedbacks, candidateId, recruiterReadOnlyFilters, recruiterTabbedView, feedbackStatusFilter, dateFrom, dateTo]
  );

  const recruiterSheets: SharedTechSheet[] = API_CONFIG.mock
    ? [...recruiterDemoSheets, ...scopedSheets]
    : scopedSheets;
  const recruiterFeedback: SharedFeedbackItem[] = API_CONFIG.mock
    ? [...recruiterDemoFeedback, ...recruiterDemoStatusFeedback, ...scopedFeedbacks]
    : scopedFeedbacks;

  const [recruiterTab, setRecruiterTab] = useState(0);
  const [recruiterClientFilter, setRecruiterClientFilter] = useState('All');
  const [recruiterFeedbackStatusFilter, setRecruiterFeedbackStatusFilter] = useState<'All' | 'Incomplete' | 'Rejected'>('All');
  const [recruiterMarketFilter, setRecruiterMarketFilter] = useState('All');
  const [recruiterDateFrom, setRecruiterDateFrom] = useState('');
  const [recruiterDateTo, setRecruiterDateTo] = useState('');
  const [recruiterSearchResetKey, setRecruiterSearchResetKey] = useState(0);

  const visibleRecruiterSheets = recruiterSheets.filter((sheet) => {
    const date = sheet.evaluationDate.slice(0, 10);
    return (recruiterClientFilter === 'All' || sheet.clientName === recruiterClientFilter)
      && (recruiterMarketFilter === 'All' || sheet.market === recruiterMarketFilter)
      && (!recruiterDateFrom || date >= recruiterDateFrom)
      && (!recruiterDateTo || date <= recruiterDateTo);
  });
  const visibleRecruiterFeedback = recruiterFeedback.filter((feedback) => {
    const date = (feedback.interviewDate || '').slice(0, 10);
    const feedbackStatus = feedback.completionOutcome === 'Incomplete' || feedback.status === 'Incomplete'
      ? 'Incomplete'
      : feedback.candidateDecision === 'Rejected' || feedback.status === 'Rejected'
        ? 'Rejected'
        : 'Approved';
    return (recruiterClientFilter === 'All' || feedback.clientName === recruiterClientFilter)
      && (recruiterFeedbackStatusFilter === 'All' || feedbackStatus === recruiterFeedbackStatusFilter)
      && (!recruiterDateFrom || !date || date >= recruiterDateFrom)
      && (!recruiterDateTo || !date || date <= recruiterDateTo);
  });
  const recruiterFeedbackCount = recruiterFeedback.length;
  const recruiterClientOptions = Array.from(new Set((recruiterTab === 0 ? recruiterSheets : recruiterFeedback).map((record) => record.clientName)));
  const recruiterToolbarFilters = (
    <>
      <TextField select size="small" label="Client" value={recruiterClientFilter} onChange={(event) => setRecruiterClientFilter(event.target.value)} sx={{ minWidth: 180 }}>
        {['All', ...recruiterClientOptions].map((client) => <MenuItem key={client} value={client}>{client}</MenuItem>)}
      </TextField>
      {recruiterTab === 1 && (
        <TextField select size="small" label="Status" value={recruiterFeedbackStatusFilter} onChange={(event) => setRecruiterFeedbackStatusFilter(event.target.value as 'All' | 'Incomplete' | 'Rejected')} sx={{ minWidth: 135 }}>
          {(['All', 'Incomplete', 'Rejected'] as const).map((status) => <MenuItem key={status} value={status}>{status}</MenuItem>)}
        </TextField>
      )}
      {recruiterTab === 0 && <TextField select size="small" label="Market" value={recruiterMarketFilter} onChange={(event) => setRecruiterMarketFilter(event.target.value)} sx={{ minWidth: 130 }}>
        {['All', ...Array.from(new Set(recruiterSheets.map((sheet) => sheet.market)))].map((market) => <MenuItem key={market} value={market}>{market}</MenuItem>)}
      </TextField>}
      <TextField type="date" size="small" label="Evaluation from" value={recruiterDateFrom} onChange={(event) => setRecruiterDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField type="date" size="small" label="Evaluation to" value={recruiterDateTo} onChange={(event) => setRecruiterDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <Tooltip title="Clear filters">
        <IconButton
          size="small"
          aria-label="Clear filters"
          onClick={() => {
            setRecruiterClientFilter('All');
            setRecruiterFeedbackStatusFilter('All');
            setRecruiterMarketFilter('All');
            setRecruiterDateFrom('');
            setRecruiterDateTo('');
            setRecruiterSearchResetKey((currentKey) => currentKey + 1);
          }}
        >
          <AutorenewIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </>
  );

  const recruiterFilters = recruiterReadOnlyFilters ? (
    <>
      <TextField select size="small" label="Sheet status" value={sheetStatusFilter} onChange={(event) => setSheetStatusFilter(event.target.value)} sx={{ minWidth: 160 }}>
        {['All', 'Submitted', 'Approved', 'Correction Required', 'Additional Information Requested'].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Market" value={sheetMarketFilter} onChange={(event) => setSheetMarketFilter(event.target.value)} sx={{ minWidth: 135 }}>
        {['All', ...Array.from(new Set(sheets.map((sheet) => sheet.market)))].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
      </TextField>
      <TextField type="date" size="small" label="From" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField type="date" size="small" label="To" value={dateTo} onChange={(event) => setDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    </>
  ) : undefined;

  const exportSheetExcel = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be exported.', 'error');
      return;
    }
    await exportEvaluationSheetToExcel({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: `${(sheet as SharedTechSheet).isDemo ? 'DEMO DATA | ' : ''}${sheet.skills.join(', ')}`,
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      rows: check.filledRows,
      images: sheet.images || [],
      overallRating: sheet.overallRating,
      recommendation: sheet.finalRecommendation,
      strengths: sheet.strengths,
      areasOfImprovement: sheet.areasOfImprovement,
      additionalComments: sheet.additionalComments,
      submittedBy: sheet.submittedBy || sheet.evaluatorName,
    });
    showToast(`Exported evaluation sheet for ${sheet.candidateName}`, 'success');
  };

  const downloadSheetPdf = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be downloaded as PDF.', 'error');
      return;
    }
    const bytes = buildEvaluationSheetPdfBytes({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: `${(sheet as SharedTechSheet).isDemo ? 'DEMO DATA | ' : ''}${sheet.skills.join(', ')}`,
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      overallRating: sheet.overallRating,
      rows: check.filledRows,
      images: sheet.images || [],
      recommendation: sheet.finalRecommendation,
      strengths: sheet.strengths,
      areasOfImprovement: sheet.areasOfImprovement,
      additionalComments: sheet.additionalComments,
      submittedBy: sheet.submittedBy || sheet.evaluatorName,
    });
    const safeName = `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`;
    triggerPdfDownload(bytes, safeName);
    showToast(`Downloaded evaluation sheet PDF for ${sheet.candidateName}`, 'success');
  };

  const downloadFeedbackPdf = (feedback: SharedFeedbackItem) => {
    const lines = isOutcomeOnlyFeedback(feedback)
      ? [
          { text: 'EVALUATION FEEDBACK OUTCOME', bold: true, size: 14 },
          { text: `Candidate: ${feedback.candidateName}`, bold: true, size: 11 },
          { text: `Evaluation status: ${feedback.completionOutcome === 'Incomplete' ? 'Incompleted' : 'Completed'}`, size: 10 },
          { text: feedback.completionOutcome === 'Incomplete' ? `Incomplete reason: ${feedback.incompleteReason || 'Reason not provided'}` : 'Candidate status: Rejected', size: 10 },
          { text: `Reason / comments: ${feedback.additionalComments || feedback.incompleteRemarks || 'No reason provided'}`, size: 9 },
        ]
      : [
      { text: 'EVALUATION FEEDBACK', bold: true, size: 14 },
      ...(feedback.isDemo ? [{ text: 'DEMO DATA — Simulated as approved and forwarded', bold: true, size: 10 }] : []),
      { text: `Candidate: ${feedback.candidateName}`, bold: true, size: 11 },
      { text: `Evaluation ID: ${feedback.interviewId} | Job Role: ${feedback.appliedPosition}`, size: 9 },
      { text: `Client: ${feedback.clientName} | Evaluator: ${feedback.evaluatorName}`, size: 9 },
      { text: `Evaluation date: ${feedback.interviewDate ? formatDateOnly(feedback.interviewDate) : '—'}`, size: 9 },
      { text: `Submitted: ${feedback.submittedAt ? formatDateTime(feedback.submittedAt) : '—'} | Overall Rating: ${feedback.overallRating} / 5`, size: 9 },
      { text: `Recommendation: ${feedback.recommendation}`, bold: true, size: 10 },
      { text: 'STRENGTHS', bold: true, size: 10 },
      { text: feedback.strengths || '—', size: 9 },
      { text: 'AREAS FOR IMPROVEMENT', bold: true, size: 10 },
      { text: feedback.areasOfImprovement || '—', size: 9 },
      { text: 'ADDITIONAL COMMENTS', bold: true, size: 10 },
      { text: feedback.additionalComments || '—', size: 9 },
      { text: 'SKILL RATINGS', bold: true, size: 10 },
      ...feedback.ratings.map((rating) => ({ text: `${rating.skillName}: ${rating.rating} / 5 — ${rating.remarks || '—'}`, size: 9 })),
    ];
    const safeName = `${feedback.candidateName.replace(/\s+/g, '_')}_${feedback.interviewId}_feedback.pdf`;
    triggerPdfDownload(buildSimplePdfBytes(lines), safeName);
    showToast(`Downloaded evaluation feedback for ${feedback.candidateName}`, 'success');
  };

  const sheetColumns: ColumnDef<TechEvaluationSheetRecord>[] = [
    {
      id: 'id',
      label: 'Sheet ID',
      render: (sheet) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {sheet.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      render: (sheet) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{sheet.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary"><ClientName name={sheet.clientName} /> · {sheet.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (sheet) => <Typography variant="caption">{sheet.evaluatorName}</Typography>,
    },
    {
      id: 'rating',
      label: 'Overall Rating',
      render: (sheet) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{sheet.overallRating} / 5</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      render: (sheet) => (
        <StatusBadge status={String((sheet as unknown as { reportStatus?: string }).reportStatus || sheet.status)} />
      ),
    },
    {
      id: 'submitted',
      label: 'Submitted',
      render: (sheet) => <Typography variant="caption">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (sheet) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedSheet(sheet)}>
            View Sheet
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon fontSize="small" />} onClick={() => downloadSheetPdf(sheet)}>
            PDF
          </Button>
          <Button size="small" variant="contained" onClick={() => void exportSheetExcel(sheet)}>
            Excel
          </Button>
        </Box>
      ),
    },
  ];

  const feedbackColumns: ColumnDef<SharedFeedbackItem>[] = [
    {
      id: 'id',
      label: 'Feedback ID',
      render: (fb) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {fb.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      render: (fb) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{fb.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary"><ClientName name={fb.clientName} /> · {fb.appliedPosition}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (fb) => <Typography variant="caption">{fb.evaluatorName}</Typography>,
    },
    {
      id: 'recommendation',
      label: 'Recommendation',
      render: (fb) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>{fb.recommendation}</Typography>
          <Typography variant="caption" color="text.secondary">{fb.overallRating} / 5.0</Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      render: (fb) => <StatusBadge status={fb.status} />,
    },
    {
      id: 'submitted',
      label: 'Submitted',
      render: (fb) => <Typography variant="caption">{fb.submittedAt ? formatDateTime(fb.submittedAt) : '—'}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (fb) => (
        <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedFeedback(fb)}>
          View Feedback
        </Button>
      ),
    },
  ];

  const submitRecheckRequest = async () => {
    if (!recheckTarget || !recheckReason.trim()) {
      showToast('Enter a reason before sending for recheck.', 'error');
      return;
    }
    setRecheckSubmitting(true);
    try {
      const evaluationId = 'evaluationId' in recheckTarget
        ? String(recheckTarget.evaluationId || '')
        : String((recheckTarget as SharedFeedbackRow).interviewId || '');
      await feedbackApi.requestRecheck({
        candidateId: recheckTarget.candidateId,
        evaluationId,
        reason: recheckReason.trim(),
        candidateName: recheckTarget.candidateName,
        clientName: recheckTarget.clientName,
        appliedPosition: recheckTarget.appliedPosition,
      });
      showToast(`Recheck requested for ${recheckTarget.candidateName}`, 'success');
      setRecheckTarget(null);
      setRecheckReason('');
      setSelectedSheet(null);
      setSelectedFeedback(null);
      reloadOutputs();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to request recheck.', 'error');
    } finally {
      setRecheckSubmitting(false);
    }
  };

  const recruiterSheetColumns: ColumnDef<SharedTechSheet>[] = [
    { id: 'candidate', label: 'Candidate Name', sortable: true, sortValue: (sheet) => sheet.candidateName, render: (sheet) => <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{sheet.candidateName}</Typography></Box> },
    { id: 'role', label: 'Job Role', render: (sheet) => <Typography variant="body2">{sheet.appliedPosition || '—'}</Typography> },
    { id: 'client', label: 'Client Name', render: (sheet) => <Typography variant="body2">{sheet.clientName}</Typography> },
    { id: 'evaluator', label: 'Evaluator Name', render: (sheet) => <Typography variant="body2">{sheet.evaluatorName}</Typography> },
    { id: 'evaluationDate', label: 'Evaluation Date', sortable: true, sortValue: (sheet) => sheet.evaluationDate, render: (sheet) => <Typography variant="body2">{formatDateOnly(sheet.evaluationDate)}</Typography> },
    { id: 'submitted', label: 'Submitted Date', sortable: true, sortValue: (sheet) => sheet.submittedAt || sheet.updatedAt, render: (sheet) => <Typography variant="body2">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography> },
    { id: 'rating', label: 'Overall Rating', render: (sheet) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{sheet.correctionInProgress ? '—' : `${sheet.overallRating} / 5`}</Typography> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (sheet) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
          {sheet.correctionInProgress ? (
            <Tooltip title="Documents are hidden while the evaluator corrects the submission.">
              <span>
                <Button size="small" variant="outlined" disabled>
                  Correction in Progress
                </Button>
              </span>
            </Tooltip>
          ) : (
            <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedSheet(sheet)}>View</Button>
          )}
        </Box>
      ),
    },
  ];

  const recruiterFeedbackColumns: ColumnDef<SharedFeedbackRow>[] = [
    { id: 'candidate', label: 'Candidate Name', sortable: true, sortValue: (feedback) => feedback.candidateName, render: (feedback) => <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{feedback.candidateName}</Typography></Box> },
    { id: 'role', label: 'Job Role', render: (feedback) => <Typography variant="body2">{feedback.appliedPosition || '—'}</Typography> },
    { id: 'client', label: 'Client Name', render: (feedback) => <Typography variant="body2">{feedback.clientName}</Typography> },
    { id: 'evaluator', label: 'Evaluator Name', render: (feedback) => <Typography variant="body2">{feedback.evaluatorName}</Typography> },
    {
      id: 'outcomeStatus',
      label: 'Status',
      render: (feedback) => {
        const outcome = getRecruiterFeedbackOutcome(feedback);
        const comment = feedback.additionalComments || feedback.incompleteRemarks || '';
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5, maxWidth: 240 }}>
            <StatusBadge status={outcome.status} label={outcome.label} />
            {feedback.completionOutcome === 'Incomplete' && feedback.incompleteReason && (
              <Typography variant="caption" color="text.secondary">Reason: {feedback.incompleteReason}</Typography>
            )}
            {comment && <Typography variant="caption" color="text.secondary" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>Comments: {comment}</Typography>}
          </Box>
        );
      },
    },
    { id: 'evaluationDate', label: 'Evaluation Date', sortable: true, sortValue: (feedback) => feedback.interviewDate || '', render: (feedback) => <Typography variant="body2">{feedback.interviewDate ? formatDateOnly(feedback.interviewDate) : '—'}</Typography> },
    { id: 'submitted', label: 'Submitted Date', sortable: true, sortValue: (feedback) => feedback.submittedAt || '', render: (feedback) => <Typography variant="body2">{feedback.submittedAt ? formatDateTime(feedback.submittedAt) : '—'}</Typography> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (feedback) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
          {feedback.correctionInProgress ? (
            <Button size="small" variant="outlined" disabled>Correction in Progress</Button>
          ) : (
            <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedFeedback(feedback)}>View</Button>
          )}
        </Box>
      ),
    },
  ];

  if (recruiterTabbedView) {
    return (
      <>
      <Tabs value={recruiterTab} onChange={(_, tab: number) => setRecruiterTab(tab)} sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}>
          <Tab label={`Tech Evaluation Sheets (${recruiterSheets.length})`} />
          <Tab label={`Evaluation Feedback (${recruiterFeedbackCount})`} />
        </Tabs>
        {recruiterTab === 0 ? (
          <DataTable
            rows={visibleRecruiterSheets}
            columns={recruiterSheetColumns}
            getRowId={(sheet) => sheet.id}
            searchResetKey={recruiterSearchResetKey}
            searchPlaceholder="Search by candidate name or job role..."
            toolbarExtras={recruiterToolbarFilters}
            emptyTitle="No approved technical evaluation sheets"
            emptyDescription="Approved sheets forwarded to you will appear here."
            searchFilter={(sheet, query) => [sheet.candidateName, sheet.appliedPosition || '', sheet.clientName, sheet.evaluatorName, sheet.finalRecommendation || '', sheet.market].some((value) => value.toLowerCase().includes(query))}
          />
        ) : (
          <DataTable
            rows={visibleRecruiterFeedback as SharedFeedbackRow[]}
            columns={recruiterFeedbackColumns}
            getRowId={(feedback) => feedback.id}
            searchResetKey={recruiterSearchResetKey}
            searchPlaceholder="Search by candidate name or job role..."
            toolbarExtras={recruiterToolbarFilters}
            emptyTitle="No evaluation feedback available"
            emptyDescription="Submitted and approved feedback will appear here. Returned items show as Correction in Progress."
            searchFilter={(feedback, query) => [feedback.candidateName, feedback.appliedPosition, feedback.clientName, feedback.evaluatorName, feedback.recommendation].some((value) => value.toLowerCase().includes(query))}
          />
        )}
        <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="lg" fullWidth>
          {selectedSheet && <>
            <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <span>Tech Evaluation Sheet — {selectedSheet.candidateName}</span>
                <StatusBadge status={selectedSheet.status} size="md" />
              </Box>
              <IconButton size="small" aria-label="Close" onClick={() => setSelectedSheet(null)}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ py: 2.5 }}>
              <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                <Typography variant="h6" align="center" sx={{ fontWeight: 700, mb: 1 }}>Technical Evaluation Sheet</Typography>
                <Typography variant="body2"><strong>Name of Candidate:</strong> {selectedSheet.candidateName}</Typography>
                <Typography variant="body2"><strong>Skill:</strong> {selectedSheet.skills.join(', ') || '—'}</Typography>
                <Typography variant="body2"><strong>Evaluation Date:</strong> {formatDateOnly(selectedSheet.evaluationDate)}</Typography>
              </Box>

              <Typography variant="body2" sx={{ fontWeight: 700, mb: 1.25 }}>
                Rating (1–5): 1 Unsatisfactory · 2 Needs Improvement · 3 Meets Expectations · 4 Exceeds Expectations · 5 Outstanding
              </Typography>
              <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto', mb: 3 }}>
                <Table size="small" sx={{ minWidth: 650 }}>
                  <TableHead><TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                    <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 200 }}>Criteria</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 155 }}>Evaluator's Rating</TableCell>
                    <TableCell sx={{ fontWeight: 700, minWidth: 280 }}>Remarks / Notes / Observation</TableCell>
                  </TableRow></TableHead>
                  <TableBody>
                    {selectedSheet.criteria.filter((criterion) => criterion.criterion.trim() && criterion.rating !== null).map((criterion, index) => (
                      <TableRow key={criterion.id || index}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{criterion.criterion}</TableCell>
                        <TableCell>{criterion.rating} / 5</TableCell>
                        <TableCell><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{criterion.remarks || '—'}</Typography></TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-primary-soft-bg)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Calculated Overall Rating</TableCell>
                      <TableCell colSpan={2} sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{selectedSheet.overallRating} / 5.0</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              <TechEvaluationSheetImageAttachments images={selectedSheet.images || []} readOnly />

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 2.5 }}>
                <TextField select label="Final Conclusion" value={selectedSheet.finalRecommendation || ''} slotProps={{ select: { readOnly: true } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}>
                  {['Fit', 'Borderline Fit', 'Not Fit'].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
                  {selectedSheet.finalRecommendation && !['Fit', 'Borderline Fit', 'Not Fit'].includes(selectedSheet.finalRecommendation) && (
                    <MenuItem value={selectedSheet.finalRecommendation}>{selectedSheet.finalRecommendation}</MenuItem>
                  )}
                  {!selectedSheet.finalRecommendation && <MenuItem value="">—</MenuItem>}
                </TextField>
                <TextField label="Strengths" value={selectedSheet.strengths || ''} slotProps={{ input: { readOnly: true } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} multiline minRows={2} />
                <TextField label="Areas of Improvement" value={selectedSheet.areasOfImprovement || ''} slotProps={{ input: { readOnly: true } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} multiline minRows={2} />
                <TextField label="Additional Comments" value={selectedSheet.additionalComments || ''} slotProps={{ input: { readOnly: true } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} multiline minRows={2} />
              </Box>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2, gap: 1, flexWrap: 'wrap' }}>
              <Button onClick={() => setSelectedSheet(null)}>Close</Button>
              {!candidateDecisions[selectedSheet.candidateId] && (
                <Button variant="outlined" color="warning" startIcon={<AutorenewIcon fontSize="small" />} onClick={() => { setRecheckTarget(selectedSheet); setRecheckReason(''); }}>
                  Re-Evaluation
                </Button>
              )}
              <Button variant="contained" onClick={() => downloadSheetPdf(selectedSheet)}>Download PDF</Button>
            </DialogActions>
          </>}
        </Dialog>
        <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="md" fullWidth>
          {selectedFeedback && <>
            <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <span>Evaluator Feedback Review · {selectedFeedback.candidateName}</span>
                <StatusBadge {...getRecruiterFeedbackOutcome(selectedFeedback)} size="md" />
              </Box>
              <IconButton size="small" aria-label="Close" onClick={() => setSelectedFeedback(null)}><CloseIcon fontSize="small" /></IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {isOutcomeOnlyFeedback(selectedFeedback) ? (
                <Paper variant="outlined" sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Typography variant="body2"><strong>Evaluation Status:</strong> {selectedFeedback.completionOutcome === 'Incomplete' ? 'Incompleted' : 'Completed'}</Typography>
                  {selectedFeedback.completionOutcome === 'Incomplete' ? (
                    <Typography variant="body2"><strong>Incomplete Reason:</strong> {selectedFeedback.incompleteReason || 'Reason not provided'}</Typography>
                  ) : (
                    <Typography variant="body2"><strong>Candidate Status:</strong> Rejected</Typography>
                  )}
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                    <strong>{selectedFeedback.completionOutcome === 'Incomplete' ? 'Comments:' : 'Brief Reason:'}</strong>{' '}
                    {selectedFeedback.additionalComments || selectedFeedback.incompleteRemarks || 'No reason provided'}
                  </Typography>
                </Paper>
              ) : (
                <>
                  {selectedFeedback.incompleteReason && <Alert severity="warning"><strong>Incomplete Interview Reason:</strong> {selectedFeedback.incompleteReason}</Alert>}
                  {selectedFeedback.incompleteRemarks && <Alert severity="info"><strong>Additional Interview Notes:</strong> {selectedFeedback.incompleteRemarks}</Alert>}
                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="body2"><strong>Candidate:</strong> {selectedFeedback.candidateName} · {selectedFeedback.candidateId} · {selectedFeedback.appliedPosition} · <ClientName name={selectedFeedback.clientName} /></Typography>
                    <Typography variant="body2" sx={{ mt: 0.75 }}><strong>Evaluator:</strong> {selectedFeedback.evaluatorName} · <strong>Submitted by:</strong> {selectedFeedback.submittedBy || selectedFeedback.evaluatorName}</Typography>
                    <Typography variant="body2" sx={{ mt: 0.75 }}><strong>Interview:</strong> {selectedFeedback.interviewId} · {selectedFeedback.interviewDate ? formatDateTime(selectedFeedback.interviewDate) : 'Date unavailable'} · {selectedFeedback.durationMins ?? '—'} mins · {selectedFeedback.interviewStatus || '—'}</Typography>
                    <Typography variant="body2" sx={{ mt: 0.75 }}><strong>Submission:</strong> {selectedFeedback.submittedAt ? formatDateTime(selectedFeedback.submittedAt) : 'Unknown'} · <strong>Feedback status:</strong> {selectedFeedback.status}</Typography>
                    {(selectedFeedback.completionOutcome || selectedFeedback.candidateDecision) && (
                      <Typography variant="body2" sx={{ mt: 0.75 }}><strong>Evaluation outcome:</strong> {getRecruiterFeedbackOutcome(selectedFeedback).label}</Typography>
                    )}
                    {selectedFeedback.incompleteReason && (
                      <Typography variant="body2" sx={{ mt: 0.75 }}><strong>Incomplete reason:</strong> {selectedFeedback.incompleteReason}</Typography>
                    )}
                    {(selectedFeedback.additionalComments || selectedFeedback.incompleteRemarks) && (
                      <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: 'pre-wrap' }}><strong>Evaluator comments:</strong> {selectedFeedback.additionalComments || selectedFeedback.incompleteRemarks}</Typography>
                    )}
                  </Paper>

                  {recruiterTabbedView ? (
                    <>
                      <Paper variant="outlined" sx={{ p: 2 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>Remark / Reason</Typography>
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                          {selectedFeedback.conclusion || selectedFeedback.incompleteReason || selectedFeedback.additionalComments || selectedFeedback.incompleteRemarks || 'No remark or reason was submitted.'}
                        </Typography>
                      </Paper>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Submission history</Typography>
                      {(selectedFeedback.versions || []).length > 0 ? (selectedFeedback.versions || []).map((version) => (
                        <React.Fragment key={String(version.id || version.version)}>
                          <Alert severity={version.reviewAction === 'Approved' ? 'success' : 'info'}>
                            {`v${String(version.version)} · Submitted by ${String(version.submittedBy || selectedFeedback.submittedBy || selectedFeedback.evaluatorName)} · ${version.submittedAt ? formatDateTime(String(version.submittedAt)) : 'Date unavailable'}${version.reviewAction ? ` · ${String(version.reviewAction)} by ${String(version.reviewerName || 'Admin')}${version.reviewedAt ? ` on ${formatDateTime(String(version.reviewedAt))}` : ''}` : ''}`}
                          </Alert>
                          {version.reviewComments && (
                            <Paper variant="outlined" sx={{ p: 2 }}>
                              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>Admin review comments</Typography>
                              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{String(version.reviewComments)}</Typography>
                            </Paper>
                          )}
                        </React.Fragment>
                      )) : (
                        <Alert severity={selectedFeedback.status === 'Approved' ? 'success' : 'info'}>
                          Submitted by {selectedFeedback.submittedBy || selectedFeedback.evaluatorName} · {selectedFeedback.submittedAt ? formatDateTime(selectedFeedback.submittedAt) : 'Submission date unavailable'} · {selectedFeedback.status}
                        </Alert>
                      )}
                    </>
                  ) : <>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>Submitted Ratings</Typography>
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableHead><TableRow><TableCell>Technical criterion</TableCell><TableCell>Rating</TableCell><TableCell>Observation</TableCell></TableRow></TableHead>
                      <TableBody>
                        {selectedFeedback.ratings.map((rating, index) => (
                          <TableRow key={`${rating.skillName}-${index}`}>
                            <TableCell>{rating.skillName}</TableCell><TableCell>{rating.rating} / 5</TableCell><TableCell>{rating.remarks || '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                      <TableFooter><TableRow><TableCell colSpan={2} sx={{ fontWeight: 700 }}>Overall rating</TableCell><TableCell sx={{ fontWeight: 700 }}>{selectedFeedback.overallRating} / 5</TableCell></TableRow></TableFooter>
                    </Table>
                  </TableContainer>

                  <Paper variant="outlined" sx={{ p: 2 }}>
                    <Typography variant="body2"><strong>Recommendation:</strong> {selectedFeedback.recommendation || '—'}</Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}><strong>Strengths:</strong> {selectedFeedback.strengths || '—'}</Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}><strong>Weaknesses / improvement:</strong> {selectedFeedback.areasOfImprovement || '—'}</Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}><strong>Additional comments:</strong> {selectedFeedback.additionalComments || '—'}</Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}><strong>Conclusion:</strong> {selectedFeedback.conclusion || '—'}</Typography>
                  </Paper>

                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Submission and approval history</Typography>
                  {(selectedFeedback.versions || []).length > 0 ? (selectedFeedback.versions || []).map((version) => (
                    <Alert key={String(version.id || version.version)} severity={version.reviewAction === 'Approved' ? 'success' : 'info'}>
                      {`v${String(version.version)} · Submitted by ${String(version.submittedBy || selectedFeedback.submittedBy || selectedFeedback.evaluatorName)} · ${version.submittedAt ? formatDateTime(String(version.submittedAt)) : ''}${version.reviewAction ? ` · ${String(version.reviewAction)} by ${String(version.reviewerName || 'Admin')} on ${version.reviewedAt ? formatDateTime(String(version.reviewedAt)) : ''}` : ''}${version.reviewComments ? ` · ${String(version.reviewComments)}` : ''}`}
                    </Alert>
                  )) : (
                    <Alert severity="success">Submitted by {selectedFeedback.submittedBy || selectedFeedback.evaluatorName} · {selectedFeedback.submittedAt ? formatDateTime(selectedFeedback.submittedAt) : 'Submission date unavailable'} · {selectedFeedback.status}</Alert>
                  )}
                  </>}
                </>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2, gap: 1, flexWrap: 'wrap' }}>
              <Button onClick={() => setSelectedFeedback(null)}>Close</Button>
              {!candidateDecisions[selectedFeedback.candidateId] && (
                <Button variant="outlined" color="warning" startIcon={<AutorenewIcon fontSize="small" />} onClick={() => { setRecheckTarget(selectedFeedback as SharedFeedbackRow); setRecheckReason(''); }}>
                  Re-Evaluation
                </Button>
              )}
              <Button variant="contained" onClick={() => downloadFeedbackPdf(selectedFeedback)}>Download PDF</Button>
            </DialogActions>
          </>}
        </Dialog>
        <Dialog
          open={Boolean(recheckTarget)}
          onClose={() => {
            if (!recheckSubmitting) {
              setRecheckTarget(null);
              setRecheckReason('');
            }
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 800 }}>Send for Recheck</DialogTitle>
          <DialogContent>
            <Alert severity="info" sx={{ mb: 1.5 }}>
              This sends {recheckTarget?.candidateName || 'the candidate'} back to Technical Evaluator Admin for Selected / Rejected review.
            </Alert>
            <TextField
              label="Recheck reason"
              value={recheckReason}
              onChange={(event) => setRecheckReason(event.target.value)}
              multiline
              minRows={3}
              fullWidth
              required
            />
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => {
                setRecheckTarget(null);
                setRecheckReason('');
              }}
              disabled={recheckSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              color="warning"
              disabled={recheckSubmitting || !recheckReason.trim()}
              onClick={() => void submitRecheckRequest()}
            >
              {recheckSubmitting ? 'Sending…' : 'Send for Recheck'}
            </Button>
          </DialogActions>
        </Dialog>
      </>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: compact ? 2 : 3 }}>
      {showSheets && (
      <Paper sx={{ p: compact ? 2 : 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Submitted Tech Evaluation Sheets ({scopedSheets.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Completed evaluation sheets shared after evaluator submission
        </Typography>
        {scopedSheets.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No submitted tech evaluation sheets yet.</Typography>
        ) : (
          <DataTable
            rows={scopedSheets}
            columns={sheetColumns}
            getRowId={(s) => s.id}
            searchPlaceholder={compact ? undefined : 'Search sheets by candidate or evaluator...'}
            toolbarExtras={recruiterFilters}
            searchFilter={(s, q) =>
              s.candidateName.toLowerCase().includes(q) ||
              s.evaluatorName.toLowerCase().includes(q) ||
              s.clientName.toLowerCase().includes(q) ||
              s.id.toLowerCase().includes(q)
            }
          />
        )}
      </Paper>
      )}

      {showFeedbacks && (
      <Paper sx={{ p: compact ? 2 : 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Submitted Evaluation Feedbacks ({scopedFeedbacks.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Evaluator feedback reports submitted after interviews
        </Typography>
        {scopedFeedbacks.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No submitted evaluation feedbacks yet.</Typography>
        ) : (
          <DataTable
            rows={scopedFeedbacks}
            columns={feedbackColumns}
            getRowId={(f) => f.id}
            searchPlaceholder={compact ? undefined : 'Search feedback by candidate, client, or evaluator...'}
            toolbarExtras={recruiterReadOnlyFilters ? (
              <TextField select size="small" label="Feedback status" value={feedbackStatusFilter} onChange={(event) => setFeedbackStatusFilter(event.target.value)} sx={{ minWidth: 180 }}>
                {['All', ...Array.from(new Set(feedbacks.map((feedback) => feedback.status)))].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
              </TextField>
            ) : undefined}
            searchFilter={(f, q) =>
              f.candidateName.toLowerCase().includes(q) ||
              f.evaluatorName.toLowerCase().includes(q) ||
              f.clientName.toLowerCase().includes(q) ||
              f.id.toLowerCase().includes(q)
            }
          />
        )}
      </Paper>
      )}

      {/* Tech Evaluation Sheet Detail Dialog */}
      <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="md" fullWidth>
        {selectedSheet && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Technical Evaluation Sheet — {selectedSheet.candidateName}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName} · Client: <ClientName name={selectedSheet.clientName} />
              </Typography>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell sx={{ fontWeight: 700, width: 60 }}>Sr. No.</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Criterion</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 110 }}>Rating</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {selectedSheet.criteria.map((c, idx) => (
                      <TableRow key={c.id || idx}>
                        <TableCell>{idx + 1}</TableCell>
                        <TableCell>{c.criterion}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{c.rating ?? '—'} / 5</TableCell>
                        <TableCell>{c.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Overall Rating</TableCell>
                      <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{selectedSheet.overallRating} / 5.0</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedSheet(null)}>Close</Button>
              <Button variant="outlined" onClick={() => downloadSheetPdf(selectedSheet)}>Download PDF</Button>
              <Button variant="contained" onClick={() => void exportSheetExcel(selectedSheet)}>Export Excel</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Feedback Detail Dialog */}
      <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="md" fullWidth>
        {selectedFeedback && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Evaluation Feedback — {selectedFeedback.candidateName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedFeedback.interviewId} · Evaluator: {selectedFeedback.evaluatorName} · Client: <ClientName name={selectedFeedback.clientName} />
                </Typography>
              </Box>
              <StatusBadge status={selectedFeedback.status} />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {selectedFeedback.incompleteReason && (
                <Alert severity="warning">
                  <strong>Incomplete Interview Reason:</strong> {selectedFeedback.incompleteReason}
                </Alert>
              )}
              <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Overall Rating:</strong> {selectedFeedback.overallRating} / 5.0 ·{' '}
                  <strong>Recommendation:</strong> {selectedFeedback.recommendation}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Strengths:</strong> {selectedFeedback.strengths || '—'}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Areas of Improvement:</strong> {selectedFeedback.areasOfImprovement || '—'}
                </Typography>
                {selectedFeedback.additionalComments && (
                  <Typography variant="body2">
                    <strong>Additional Comments:</strong> {selectedFeedback.additionalComments}
                  </Typography>
                )}
              </Paper>
              {selectedFeedback.ratings.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                        <TableCell sx={{ fontWeight: 700 }}>Competency / Skill</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="center">Rating</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedFeedback.ratings.map((r, idx) => (
                        <TableRow key={idx}>
                          <TableCell sx={{ fontWeight: 600 }}>{r.skillName}</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>{r.rating} / 5</TableCell>
                          <TableCell>{r.remarks || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedFeedback(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

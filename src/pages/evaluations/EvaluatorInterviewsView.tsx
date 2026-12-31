import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
  MenuItem,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AdminInterviewEvaluationPanel } from '../../components/AdminInterviewEvaluationPanel';
import { CandidateInterviewDetails } from '../../components/CandidateInterviewDetails';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { encodeSheetImages, feedbackApi, interviewsApi } from '../../services/apiClient';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import {
  CandidateDto,
  InterviewDto,
  TechEvaluationProblemStatement,
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
  TechEvaluationSheetRecord,
  UserRole,
} from '../../types';
import { formatDateOnly, formatDateTime, getLocalDateKey } from '../../utils/formatters';
import {
  createDefaultEvaluationSheetRows,
  exportEvaluationSheetToExcel,
  isEvaluationSheetComplete,
} from '../../utils/evaluationSheet';
import {
  buildEvaluationSheetPdfBytes,
  triggerPdfDownload,
} from '../../utils/pdfExport';
import { TranscriptsPage } from './TranscriptsPage';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';
import { TeAdminCandidateDetailsDrawer } from '../candidates/TeAdminCandidateDetailsDrawer';
import { TechEvaluationSheetImageAttachments } from './TechEvaluationSheetImageAttachments';
import { ProblemStatementsTable, createDefaultProblemStatements } from './ProblemStatementsTable';
import { useTablePagination } from '../../hooks/useTablePagination';
import {
  CrossAccountSheetReview,
  SheetCorrectionBanner,
  SheetCorrectionRequestDialog,
  normalizeBackendSheetRecord,
  readCrossAccountSheetReviews,
  resolveEvaluatorSheetState,
} from './sheetCorrectionUtils';

type CandidateBucketTab = 'today' | 'pending' | 'upcoming' | 'completed' | 'incomplete';
type CompletedFormFilter = 'all' | 'evaluation-pending' | 'feedback-pending' | 'both-pending' | 'both-submitted';
type EvaluatorRowSection = 'submitted' | 'sheet';

function adminEvalSubmitted(interview: InterviewDto): boolean {
  return interview.adminEvaluationStatus === 'Submitted';
}

function adminFeedbackSubmitted(interview: InterviewDto): boolean {
  return interview.adminFeedbackStatus === 'Submitted';
}

function adminEvalLabel(interview: InterviewDto): string {
  if (interview.adminEvaluationStatus === 'Submitted') return 'Submitted';
  if (interview.adminEvaluationStatus === 'Draft') return 'Draft';
  return 'Pending';
}

function adminFeedbackLabel(interview: InterviewDto): string {
  if (interview.adminFeedbackStatus === 'Submitted') return 'Submitted';
  if (interview.adminFeedbackStatus === 'Draft') return 'Draft';
  return 'Pending';
}

/** Recruiter = the person who assigned / shared the interview link with the tech evaluator. */
function getRecruiterName(interview: InterviewDto): string {
  const invitedBy = interview.inviteSentBy?.trim();
  if (!invitedBy) return '—';
  return invitedBy.replace(/\s*\(Recruiter\)\s*$/i, '') || '—';
}

function interviewToCandidateDto(iv: InterviewDto): CandidateDto {
  return {
    id: iv.candidateId,
    name: iv.candidateName,
    email: iv.candidateEmail || '',
    phone: iv.candidatePhone || '',
    appliedPosition: iv.appliedPosition,
    clientId: iv.clientId || '',
    clientName: iv.clientName,
    department: iv.department || 'Backend Engineering',
    team: '',
    market: iv.market || 'Domestic',
    requiredExperienceYears: iv.requiredExperienceYears || 0,
    interviewDurationMins: iv.durationMins || 60,
    preferredDate: '',
    preferredTime: '',
    jobDescription: iv.jobDescription || iv.instructions || '',
    resumeName: iv.resumeName || '',
    resumeUrl: iv.resumeUrl || undefined,
    resumeText: iv.resumeText || '',
    hasResumeFile: Boolean(iv.resumeName || iv.resumeUrl),
    recruiterName: getRecruiterName(iv),
    evaluationStatus: iv.status,
    currentCompany: '',
    noticePeriod: '',
    location: '',
    summary: '',
    createdDate: iv.requestedAt,
    interviewId: iv.id,
    assignedEvaluatorId: iv.evaluatorId,
    assignedEvaluatorName: iv.evaluatorName,
    scheduledStart: iv.scheduledStart,
    meetingPlatform: iv.meetingPlatform,
    primarySkills: iv.requiredSkills || [],
    secondarySkills: [],
    requiredSkillsets: [],
  };
}

const INCOMPLETE_REASONS = [
  'Candidate No Show',
  'Candidate Technical / Network Issue',
  'Evaluator Technical / Network Issue',
  'Candidate Reschedule Requested',
  'Time Constraint / Session Cut Short',
  'Audio / Video Connection Failure',
  'Other',
];

export const EvaluatorInterviewsView: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const {
    feedbacks,
    techEvaluationSheets,
    saveFeedback,
    saveTechEvaluationSheet,
    requestTechSheetCorrection,
    syncBackendInterviews,
  } = useAppState();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const evaluatorTz = currentUser?.timezone || 'Asia/Kolkata';

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [backendFeedbacks, setBackendFeedbacks] = useState<Array<Record<string, unknown>>>([]);
  const [backendSheets, setBackendSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [crossAccountReviews, setCrossAccountReviews] = useState<CrossAccountSheetReview[]>(() =>
    readCrossAccountSheetReviews()
  );
  const [correctionRequestInterview, setCorrectionRequestInterview] = useState<InterviewDto | null>(null);
  const [activeTab, setActiveTab] = useState<CandidateBucketTab>(() =>
    currentUser?.role === UserRole.EVALUATOR_ADMIN ? 'today' : 'upcoming'
  );
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [detailInterviewId, setDetailInterviewId] = useState<string | null>(null);
  const [rowModalSection, setRowModalSection] = useState<EvaluatorRowSection | null>(null);
  const [docsDrawerCandidate, setDocsDrawerCandidate] = useState<CandidateDto | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  // Completion Outcome Modal State
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completionOutcome, setCompletionOutcome] = useState<'Completed Successfully' | 'Incomplete'>('Completed Successfully');
  const [candidateDecision, setCandidateDecision] = useState<'Selected' | 'Rejected'>('Selected');
  const [incompleteReason, setIncompleteReason] = useState(INCOMPLETE_REASONS[0]);
  const [customIncompleteReason, setCustomIncompleteReason] = useState('');
  const [outcomeComments, setOutcomeComments] = useState('');
  const [submittingComplete, setSubmittingComplete] = useState(false);
  const [adminFormTab, setAdminFormTab] = useState<'sheet' | 'feedback'>('sheet');
  const [adminFormsFocusKey, setAdminFormsFocusKey] = useState(0);
  const [completedFormFilter, setCompletedFormFilter] = useState<CompletedFormFilter>('all');

  // Inline Tech Evaluation Sheet state (used when Complete & Open Tech Sheet pops up in-place)
  const [sheetCriteria, setSheetCriteria] = useState<TechEvaluationSheetCriterion[]>(() =>
    createDefaultEvaluationSheetRows()
  );
  const [sheetImages, setSheetImages] = useState<TechEvaluationSheetImage[]>([]);
  const [sheetProblemStatements, setSheetProblemStatements] = useState<TechEvaluationProblemStatement[]>(() =>
    createDefaultProblemStatements()
  );
  const [sheetConclusion, setSheetConclusion] = useState<'Fit' | 'Borderline Fit' | 'Not Fit'>('Fit');
  const [sheetStrengths, setSheetStrengths] = useState('');
  const [sheetAreasOfImprovement, setSheetAreasOfImprovement] = useState('');
  const [sheetAdditionalComments, setSheetAdditionalComments] = useState('');
  const [sheetSaving, setSheetSaving] = useState(false);

  const loadInterviews = useCallback(async () => {
    try {
      const [res, fbRes, sheetRes] = await Promise.all([
        interviewsApi.list(),
        !isEvaluatorAdmin ? feedbackApi.list().catch(() => ({ feedback: [] })) : Promise.resolve({ feedback: [] }),
        !isEvaluatorAdmin ? feedbackApi.listSheets().catch(() => ({ sheets: [] })) : Promise.resolve({ sheets: [] }),
      ]);
      setInterviews(res.interviews);
      syncBackendInterviews(res.interviews);
      if (!isEvaluatorAdmin) {
        setBackendFeedbacks(fbRes.feedback || []);
        setBackendSheets((sheetRes.sheets || []).map((s) => normalizeBackendSheetRecord(s)));
        setCrossAccountReviews(readCrossAccountSheetReviews());
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load interviews', 'error');
    }
  }, [isEvaluatorAdmin, showToast, syncBackendInterviews]);

  useEffect(() => {
    void loadInterviews();
  }, [loadInterviews]);
  useSharedWorkflowSync(() => {
    void loadInterviews();
  });

  const myEvaluatorId = evaluatorId || currentUser?.evaluatorId || '';

  const buckets = useMemo(() => {
    const todayKey = getLocalDateKey(new Date().toISOString(), evaluatorTz);
    const today: InterviewDto[] = [];
    const pending: InterviewDto[] = [];
    const completed: InterviewDto[] = [];
    const incomplete: InterviewDto[] = [];

    for (const iv of interviews) {
      if (iv.status === 'Cancelled') continue;
      if (iv.reevaluation && String(iv.evaluatorId || '') !== myEvaluatorId) continue;
      if (appliedFromDate || appliedToDate) {
        const ivDateKey = getLocalDateKey(iv.scheduledStart || iv.requestedAt, iv.timezone || evaluatorTz);
        if (!ivDateKey) continue;
        if (appliedFromDate && ivDateKey < appliedFromDate) continue;
        if (appliedToDate && ivDateKey > appliedToDate) continue;
      }
      if (iv.status === 'Completed') {
        if (iv.completionOutcome === 'Incomplete') {
          incomplete.push(iv);
        } else {
          completed.push(iv);
        }
        continue;
      }
      const startKey = getLocalDateKey(iv.scheduledStart, iv.timezone || evaluatorTz);
      if (startKey && startKey === todayKey) {
        today.push(iv);
      } else {
        pending.push(iv);
      }
    }

    return { today, pending, completed, incomplete };
  }, [interviews, evaluatorTz, appliedFromDate, appliedToDate, myEvaluatorId]);

  const evaluatorBuckets = useMemo(() => {
    const isIncompleteOrRejected = (iv: InterviewDto) =>
      iv.completionOutcome === 'Incomplete' || iv.candidateDecision === 'Rejected';
    return {
      upcoming: [...buckets.today, ...buckets.pending],
      completed: buckets.completed.filter((iv) => !isIncompleteOrRejected(iv)),
      incomplete: [...buckets.completed.filter(isIncompleteOrRejected), ...buckets.incomplete],
    };
  }, [buckets]);

  // Honor ?tab= and ?id= query params by switching tabs / opening Details/Section
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const paramId = searchParams.get('id');
    if (!paramId && !isEvaluatorAdmin && tabParam) {
      if (['upcoming', 'today', 'pending'].includes(tabParam)) {
        setActiveTab('upcoming');
        return;
      }
      if (tabParam === 'completed') {
        setActiveTab('completed');
        return;
      }
      if (tabParam === 'incomplete') {
        setActiveTab('incomplete');
        return;
      }
      if (tabParam === 'reevaluation') {
        setActiveTab('upcoming');
        return;
      }
    }
    if (!paramId || interviews.length === 0) return;
    if (!isEvaluatorAdmin) {
      if (evaluatorBuckets.upcoming.some((i) => i.id === paramId)) {
        setActiveTab('upcoming');
        setDetailInterviewId(paramId);
      } else if (evaluatorBuckets.completed.some((i) => i.id === paramId)) {
        setActiveTab('completed');
      } else if (evaluatorBuckets.incomplete.some((i) => i.id === paramId)) {
        setActiveTab('incomplete');
      }
      return;
    }
    if (buckets.today.some((i) => i.id === paramId)) {
      setActiveTab('today');
      setDetailInterviewId(paramId);
    } else if (buckets.pending.some((i) => i.id === paramId)) {
      setActiveTab('pending');
      setDetailInterviewId(paramId);
    } else if (buckets.completed.some((i) => i.id === paramId)) {
      setActiveTab('completed');
      setDetailInterviewId(paramId);
    } else if (buckets.incomplete.some((i) => i.id === paramId)) {
      setActiveTab('incomplete');
      setDetailInterviewId(paramId);
    }
  }, [searchParams, interviews.length, buckets, evaluatorBuckets, isEvaluatorAdmin]);

  const completedFormCounts = useMemo(() => {
    const all = buckets.completed;
    let evaluationPending = 0;
    let feedbackPending = 0;
    let bothPending = 0;
    let bothSubmitted = 0;
    for (const interview of all) {
      const evalDone = adminEvalSubmitted(interview);
      const feedbackDone = adminFeedbackSubmitted(interview);
      if (!evalDone) evaluationPending += 1;
      if (!feedbackDone) feedbackPending += 1;
      if (!evalDone && !feedbackDone) bothPending += 1;
      if (evalDone && feedbackDone) bothSubmitted += 1;
    }
    return {
      all: all.length,
      evaluationPending,
      feedbackPending,
      bothPending,
      bothSubmitted,
    };
  }, [buckets.completed]);

  const filteredCompleted = useMemo(() => {
    return buckets.completed.filter((interview) => {
      const evalDone = adminEvalSubmitted(interview);
      const feedbackDone = adminFeedbackSubmitted(interview);
      if (completedFormFilter === 'evaluation-pending') return !evalDone;
      if (completedFormFilter === 'feedback-pending') return !feedbackDone;
      if (completedFormFilter === 'both-pending') return !evalDone && !feedbackDone;
      if (completedFormFilter === 'both-submitted') return evalDone && feedbackDone;
      return true;
    });
  }, [buckets.completed, completedFormFilter]);

  const tabList = useMemo(() => {
    if (!isEvaluatorAdmin) {
      if (activeTab === 'completed') return evaluatorBuckets.completed;
      if (activeTab === 'incomplete') return evaluatorBuckets.incomplete;
      return evaluatorBuckets.upcoming;
    }
    if (activeTab === 'today') return buckets.today;
    if (activeTab === 'pending') return buckets.pending;
    if (activeTab === 'incomplete') return buckets.incomplete;
    return filteredCompleted;
  }, [activeTab, buckets, evaluatorBuckets, filteredCompleted, isEvaluatorAdmin]);

  const tabPagination = useTablePagination(tabList);

  useEffect(() => {
    tabPagination.resetPage();
  }, [activeTab, completedFormFilter, tabPagination.resetPage]);

  const getSheetState = useCallback(
    (interviewId: string) =>
      resolveEvaluatorSheetState({
        evaluationId: interviewId,
        localSheets: techEvaluationSheets,
        backendSheets,
        crossAccountReviews,
      }),
    [backendSheets, crossAccountReviews, techEvaluationSheets]
  );

  const hasSubmittedSheet = useCallback(
    (interviewId: string) => getSheetState(interviewId).isSubmitted,
    [getSheetState]
  );

  const hasSubmittedFeedback = useCallback(
    (interviewId: string) =>
      feedbacks.some((f) => f.evaluationId === interviewId && f.status !== 'Draft') ||
      backendFeedbacks.some((f) => String(f.interviewId) === interviewId && String(f.status) !== 'Draft'),
    [backendFeedbacks, feedbacks]
  );

  const isSubmittedToAdmin = useCallback(
    (interviewId: string) => hasSubmittedSheet(interviewId) || hasSubmittedFeedback(interviewId),
    [hasSubmittedFeedback, hasSubmittedSheet]
  );

  const activeInterview = useMemo(
    () => interviews.find((i) => i.id === detailInterviewId) || null,
    [interviews, detailInterviewId]
  );

  useEffect(() => {
    if (!activeInterview || rowModalSection !== 'sheet') return;
    const saved = getSheetState(activeInterview.id).sheet;
    setSheetCriteria(saved?.criteria && saved.criteria.length > 0 ? saved.criteria : createDefaultEvaluationSheetRows());
    setSheetImages(saved?.images || []);
    setSheetProblemStatements(
      saved?.problemStatements && saved.problemStatements.length > 0
        ? saved.problemStatements
        : createDefaultProblemStatements()
    );
    setSheetConclusion((saved?.finalRecommendation as 'Fit' | 'Borderline Fit' | 'Not Fit') || 'Fit');
    setSheetStrengths(saved?.strengths || '');
    setSheetAreasOfImprovement(saved?.areasOfImprovement || '');
    setSheetAdditionalComments(saved?.additionalComments || '');
  }, [activeInterview, getSheetState, rowModalSection]);

  const openCompletedInterview = (interviewId: string, formTab: 'sheet' | 'feedback' = 'sheet') => {
    setAdminFormTab(formTab);
    setAdminFormsFocusKey((key) => key + 1);
    setDetailInterviewId(interviewId);
  };

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        isEvaluatorAdmin
          ? `Technical Evaluator Admin Evaluations - ${activeTab}`
          : `Technical Evaluator Admin Interviews - ${activeTab}`,
        tabList.map((interview) => ({
          [isEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID']: interview.id,
          ...(!isEvaluatorAdmin ? { 'Candidate ID': interview.candidateId } : {}),
          Candidate: interview.candidateName,
          Position: interview.appliedPosition,
          Client: interview.clientName,
          Evaluator: interview.evaluatorName,
          'Scheduled Start': interview.scheduledStart,
          'Scheduled End': interview.scheduledEnd,
          Status: interview.status,
          'Evaluation Status': adminEvalLabel(interview),
          'Feedback Status': adminFeedbackLabel(interview),
          'Completion Outcome': interview.completionOutcome,
          'Candidate Decision': interview.candidateDecision,
          'Incomplete Reason': interview.incompleteReason,
          Platform: interview.meetingPlatform,
          'Requested At': interview.requestedAt,
        })),
        format
      );
      showToast(
        `Exported ${tabList.length} filtered ${isEvaluatorAdmin ? 'evaluations' : 'interviews'}`,
        'success'
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : isEvaluatorAdmin
            ? 'Evaluation export failed'
            : 'Interview export failed',
        'error'
      );
    }
  };

  useEffect(() => {
    if (activeInterview) {
      setNotesDraft(activeInterview.notes || '');
    }
  }, [activeInterview?.id]);

  const openEvaluatorSection = (interviewId: string, section: EvaluatorRowSection) => {
    setDetailInterviewId(interviewId);
    setRowModalSection(section);
  };

  const closeDetailDialog = () => {
    setDetailInterviewId(null);
    setRowModalSection(null);
  };

  const handleJoinInterviewDirect = async (iv: InterviewDto) => {
    const effectiveLink = iv.meetingLink || iv.recruiterInviteLink || null;
    if (isEvaluatorAdmin) {
      if (!effectiveLink) {
        showToast('No interview joining link attached yet.', 'info');
        return;
      }
      window.open(effectiveLink, '_blank', 'noopener,noreferrer');
      if (['Scheduled', 'Upcoming', 'Rescheduled'].includes(iv.status)) {
        try {
          await handleJoinInterview(iv.id);
        } catch {
          // handleJoinInterview displays the API error.
        }
      }
      return;
    }

    if (!['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(iv.status)) {
      showToast('This interview is not ready to join.', 'info');
      return;
    }

    if (effectiveLink) {
      window.open(effectiveLink, '_blank', 'noopener,noreferrer');
    }
    if (iv.status === 'Scheduled') {
      try {
        await handleJoinInterview(iv.id);
      } catch {
        // handleJoinInterview displays the API error; don't enter a workspace whose session failed to start.
        return;
      }
    }

    // Initialize first so the workspace transcript request cannot race session creation.
    setDetailInterviewId(iv.id);
    setRowModalSection(null);
    navigate(`/interviews?id=${encodeURIComponent(iv.id)}&tab=upcoming`);
    if (!effectiveLink) showToast('Interview workspace opened. No external meeting link is attached.', 'info');
  };

  useEffect(() => {
    if (!isEvaluatorAdmin || !adminFormsFocusKey || !detailInterviewId) return;
    const timer = window.setTimeout(() => {
      document.getElementById('admin-interview-evaluation-forms')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [adminFormsFocusKey, detailInterviewId, isEvaluatorAdmin]);

  const replaceInterview = (updated: InterviewDto) => {
    setInterviews((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const handleRequestReschedule = async (interviewId: string, reason?: string) => {
    try {
      const res = await interviewsApi.requestReschedule(interviewId, reason);
      replaceInterview(res.interview);
      showToast('Reschedule request sent to Tech Evaluator Admin', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to request reschedule', 'error');
    }
  };

  const handleRequestSwap = async (interviewId: string, requestedEvaluatorId: string, reason: string) => {
    try {
      const res = await interviewsApi.requestSwap(interviewId, requestedEvaluatorId, reason);
      replaceInterview(res.interview);
      showToast('Swap request sent to Tech Evaluator Admin', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit swap request', 'error');
      throw err;
    }
  };

  const handleJoinInterview = async (interviewId: string) => {
    try {
      const res = await interviewsApi.start(interviewId);
      replaceInterview(res.interview);
      syncBackendInterviews([res.interview]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to join interview', 'error');
      throw err;
    }
  };

  const handleAdminSwitchEvaluator = async (
    interviewId: string,
    replacementEvaluatorId: string
  ) => {
    const interview = interviews.find((item) => item.id === interviewId);

    if (!interview?.scheduledStart || !interview.scheduledEnd) {
      showToast('Schedule this interview before switching evaluators.', 'error');
      throw new Error('Interview must be scheduled before switching evaluators.');
    }

    try {
      const result = await interviewsApi.assignAndSchedule(interviewId, {
        evaluatorId: replacementEvaluatorId,
        startIso: interview.scheduledStart,
        endIso: interview.scheduledEnd,
        timezone: interview.timezone || evaluatorTz,
        meetingPlatform: interview.meetingPlatform || 'Zoom',
      });

      replaceInterview(result.interview);
      syncBackendInterviews([result.interview]);

      showToast(`Evaluator assignment updated for ${interview.candidateName}.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to switch evaluator.',
        'error'
      );
      throw err;
    }
  };

  const handleStartInterview = async () => {
    if (!activeInterview) return;
    try {
      const res = await interviewsApi.start(activeInterview.id);
      replaceInterview(res.interview);
      syncBackendInterviews([res.interview]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark interview in progress', 'error');
    }
  };

  const openCompleteDialog = (targetInterview?: InterviewDto) => {
    const iv = targetInterview || activeInterview;
    setCompletionOutcome(iv?.completionOutcome === 'Incomplete' ? 'Incomplete' : 'Completed Successfully');
    setCandidateDecision(iv?.candidateDecision === 'Rejected' ? 'Rejected' : 'Selected');
    const savedReason = iv?.incompleteReason?.trim() || '';
    if (savedReason && INCOMPLETE_REASONS.includes(savedReason)) {
      setIncompleteReason(savedReason);
      setCustomIncompleteReason('');
    } else if (savedReason) {
      setIncompleteReason('Other');
      setCustomIncompleteReason(savedReason);
    } else {
      setIncompleteReason(INCOMPLETE_REASONS[0]);
      setCustomIncompleteReason('');
    }
    const existingFb = iv ? feedbacks.find((f) => f.evaluationId === iv.id) : undefined;
    const latestFbVer = existingFb?.versions[existingFb.versions.length - 1];
    const existingBackendFb = iv ? backendFeedbacks.find((f) => String(f.interviewId) === iv.id) : undefined;
    setOutcomeComments(
      iv?.notes?.trim() ||
        latestFbVer?.additionalComments ||
        (existingBackendFb ? String(existingBackendFb.additionalComments || '') : '') ||
        ''
    );
    setCompleteOpen(true);
  };

  const handleConfirmCompleteInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterview) return;
    const finalReason =
      completionOutcome === 'Incomplete'
        ? incompleteReason === 'Other'
          ? customIncompleteReason.trim()
          : incompleteReason
        : undefined;
    if (completionOutcome === 'Incomplete' && !finalReason) {
      showToast('Please specify the reason why the interview was incomplete.', 'error');
      return;
    }
    const trimmedComments = outcomeComments.trim();
    setSubmittingComplete(true);
    try {
      const res = await interviewsApi.complete(activeInterview.id, {
        notes: !isEvaluatorAdmin && (completionOutcome === 'Incomplete' || candidateDecision === 'Rejected')
          ? trimmedComments
          : notesDraft,
        finalizeTranscript: true,
        completionOutcome,
        candidateDecision: completionOutcome === 'Completed Successfully' ? candidateDecision : undefined,
        incompleteReason: finalReason,
      });
      replaceInterview(res.interview);
      syncBackendInterviews([res.interview]);
      setCompleteOpen(false);
      setActiveTab(isEvaluatorAdmin && completionOutcome === 'Incomplete' ? 'incomplete' : 'completed');

      if (isEvaluatorAdmin) {
        setAdminFormTab(
          completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected' ? 'sheet' : 'feedback'
        );
        setAdminFormsFocusKey((key) => key + 1);
        showToast(
          isEvaluatorAdmin
            ? 'Evaluation completed — complete the Evaluation Sheet and Feedback Form below'
            : 'Interview completed — complete the Evaluation Sheet and Feedback Form below',
          'success'
        );
        return;
      }

      if (completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected') {
        setActiveTab('completed');
        setRowModalSection('sheet');
        showToast('Candidate marked Selected — fill Technical Evaluation Sheet', 'success');
      } else {
        const outcomeLabel =
          completionOutcome === 'Incomplete'
            ? `Incompleted${finalReason ? ` · ${finalReason}` : ''}`
            : 'Completed · Rejected';
        const skillNames = activeInterview.requiredSkills.length > 0
          ? activeInterview.requiredSkills
          : ['Overall Evaluation'];
        await feedbackApi
          .submit(activeInterview.id, {
            overallRating: 1,
            recommendation: 'Not Recommended',
            strengths: outcomeLabel,
            areasOfImprovement: trimmedComments || outcomeLabel,
            additionalComments: trimmedComments,
            conclusion: outcomeLabel,
            ratings: skillNames.map((skillName) => ({
              skillName,
              rating: 1,
              remarks: trimmedComments || outcomeLabel,
            })),
          })
          .catch(() => null);
        saveFeedback(
          activeInterview.id,
          {
            ratings: {
              technicalSkills: 1,
              problemSolving: 1,
              communication: 1,
              relevantExperience: 1,
              technicalKnowledge: 1,
            },
            overallRating: 1,
            recommendation: 'Not Recommended',
            strengths: outcomeLabel,
            areasOfImprovement: trimmedComments || outcomeLabel,
            additionalComments: trimmedComments,
          },
          false
        );
        const refreshed = await feedbackApi.list().catch(() => ({ feedback: [] }));
        setBackendFeedbacks(refreshed.feedback || []);
        setActiveTab('incomplete');
        setRowModalSection(null);
        setDetailInterviewId(null);
        showToast(
          completionOutcome === 'Incomplete'
            ? 'Incomplete evaluation feedback submitted to Admin'
            : 'Rejected candidate feedback submitted to Admin',
          'success'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to complete interview', 'error');
    } finally {
      setSubmittingComplete(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!activeInterview) return;
    try {
      const res = await interviewsApi.updateNotes(activeInterview.id, notesDraft);
      replaceInterview(res.interview);
      showToast(isEvaluatorAdmin ? 'Evaluation notes saved' : 'Interview notes saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save notes', 'error');
    }
  };

  return (
    <PageTransition>
      <Box
        sx={
          isEvaluatorAdmin
            ? {
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
              '& .MuiOutlinedInput-root': {
                borderRadius: '10px',
                backgroundColor: 'var(--color-bg-subtle)',
              },
            }
            : undefined
        }
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: isEvaluatorAdmin ? 'flex-start' : 'center',
            justifyContent: 'space-between',
            gap: 2,
            mb: isEvaluatorAdmin ? 2 : 2.5,
            ...(isEvaluatorAdmin
              ? {
                p: { xs: 1.75, md: 2 },
                borderRadius: '14px',
                border: '1px solid var(--color-border-subtle)',
                background:
                  'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
                boxShadow: 'var(--color-glass-shadow)',
              }
              : {}),
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h4"
              sx={{
                fontWeight: isEvaluatorAdmin ? 800 : 700,
                fontSize: { xs: '1.35rem', md: isEvaluatorAdmin ? '1.65rem' : '1.7rem' },
                letterSpacing: isEvaluatorAdmin ? '-0.025em' : undefined,
                lineHeight: 1.2,
              }}
            >
              Evaluation
            </Typography>

            {!isEvaluatorAdmin && (
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                Candidates grouped by Upcoming, Completed, and Incomplete Evaluations
              </Typography>
            )}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: isEvaluatorAdmin ? 1.25 : 1, flexShrink: 0 }}>
            <DateRangeFilter
              autoApply
              label={isEvaluatorAdmin ? 'Evaluation Date' : ''}
              clearIcon={isEvaluatorAdmin ? undefined : <SyncOutlinedIcon fontSize="small" />}
              clearTooltip="Reset Date Filter"
              appliedFrom={appliedFromDate}
              appliedTo={appliedToDate}
              onApply={(from, to) => {
                setAppliedFromDate(from);
                setAppliedToDate(to);
              }}
              onClear={() => {
                setAppliedFromDate('');
                setAppliedToDate('');
              }}
            />

            {isEvaluatorAdmin && (
              <ExportMenu
                onExport={handleExport}
                disabled={tabList.length === 0}
              />
            )}
          </Box>
        </Box>

        {/* 4 Category Tabs */}
        <Paper
          sx={{
            mb: 2.5,
            px: isEvaluatorAdmin ? 1.25 : 1,
            border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
            borderRadius: isEvaluatorAdmin ? '16px' : '10px',
            boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
            overflow: 'hidden',
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, v) => {
              setActiveTab(v);
            }}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: isEvaluatorAdmin ? 44 : undefined,
              '& .MuiTab-root': {
                minHeight: isEvaluatorAdmin ? 44 : undefined,
                px: isEvaluatorAdmin ? 2.25 : undefined,
                textTransform: 'none',
                fontWeight: 700,
                fontSize: isEvaluatorAdmin ? '0.875rem' : undefined,
              },
            }}
          >
            {isEvaluatorAdmin ? (
              [
                <Tab key="today" value="today" label={`Scheduled for Today (${buckets.today.length})`} />,
                <Tab key="pending" value="pending" label={`Pending (${buckets.pending.length})`} />,
                <Tab key="completed" value="completed" label={`Completed (${buckets.completed.length})`} />,
                <Tab
                  key="incomplete"
                  value="incomplete"
                  label={
                    isEvaluatorAdmin
                      ? `Incomplete Evaluations (${buckets.incomplete.length})`
                      : `Incomplete Interviews (${buckets.incomplete.length})`
                  }
                />,
              ]
            ) : (
              [
                <Tab key="upcoming" value="upcoming" label={`Upcoming (${evaluatorBuckets.upcoming.length})`} />,
                <Tab key="completed" value="completed" label={`Completed (${evaluatorBuckets.completed.length})`} />,
                <Tab key="incomplete" value="incomplete" label={`Incomplete (${evaluatorBuckets.incomplete.length})`} />,
              ]
            )}
          </Tabs>
        </Paper>

        {isEvaluatorAdmin && activeTab === 'completed' && (
          <Box sx={{ mb: 2.5 }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, minmax(0, 1fr))' },
                gap: 1.25,
                mb: 1.5,
              }}
            >
              {([
                ['all', 'All Completed', completedFormCounts.all],
                ['evaluation-pending', 'Evaluation Pending', completedFormCounts.evaluationPending],
                ['feedback-pending', 'Feedback Pending', completedFormCounts.feedbackPending],
                ['both-pending', 'Both Pending', completedFormCounts.bothPending],
                ['both-submitted', 'Both Submitted', completedFormCounts.bothSubmitted],
              ] as Array<[CompletedFormFilter, string, number]>).map(([id, label, count]) => {
                const selected = completedFormFilter === id;
                return (
                  <Paper
                    key={id}
                    component="button"
                    type="button"
                    onClick={() => setCompletedFormFilter(id)}
                    sx={{
                      p: 1.5,
                      textAlign: 'left',
                      cursor: 'pointer',
                      border: selected
                        ? '1px solid color-mix(in srgb, var(--color-primary) 55%, var(--color-border))'
                        : '1px solid var(--color-border-subtle)',
                      borderRadius: '12px',
                      background: selected
                        ? 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))'
                        : 'var(--color-card-gloss)',
                      boxShadow: 'var(--color-glass-shadow)',
                    }}
                  >
                    <Typography variant="h5" sx={{ fontWeight: 800, color: 'var(--color-primary)', lineHeight: 1 }}>
                      {count}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                      {label}
                    </Typography>
                  </Paper>
                );
              })}
            </Box>
            <Paper
              sx={{
                p: 1.25,
                border: '1px solid var(--color-border-subtle)',
                borderRadius: '16px',
                background: 'var(--color-card-gloss)',
                boxShadow: 'var(--color-glass-shadow)',
              }}
            >
              <Tabs
                value={completedFormFilter}
                onChange={(_, value) => setCompletedFormFilter(value as CompletedFormFilter)}
                variant="scrollable"
                scrollButtons="auto"
                sx={{
                  minHeight: 42,
                  '& .MuiTabs-indicator': { display: 'none' },
                  '& .MuiTab-root': {
                    minHeight: 38,
                    px: 1.75,
                    borderRadius: '8px',
                    textTransform: 'none',
                    fontWeight: 700,
                    color: 'var(--color-text-secondary)',
                  },
                  '& .Mui-selected': {
                    color: '#FFFFFF !important',
                    backgroundColor: 'var(--dk-solid, var(--color-primary))',
                  },
                }}
              >
                <Tab value="all" label={`All Completed (${completedFormCounts.all})`} />
                <Tab value="evaluation-pending" label={`Evaluation Pending (${completedFormCounts.evaluationPending})`} />
                <Tab value="feedback-pending" label={`Feedback Pending (${completedFormCounts.feedbackPending})`} />
                <Tab value="both-pending" label={`Both Pending (${completedFormCounts.bothPending})`} />
                <Tab value="both-submitted" label={`Both Submitted (${completedFormCounts.bothSubmitted})`} />
              </Tabs>
            </Paper>
          </Box>
        )}

        {/* Simple Row-by-Row Candidate Table */}
        <TableContainer
          component={Paper}
          sx={{
            border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
            borderRadius: isEvaluatorAdmin ? '16px' : '10px',
            boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
            overflowX: 'auto',
            ...(isEvaluatorAdmin
              ? {
                '& .MuiTableHead .MuiTableCell-root': {
                  py: '12px !important',
                  px: '12px !important',
                  fontSize: '0.7rem !important',
                  fontWeight: '700 !important',
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-secondary) !important',
                  backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 90%, #3B82F6 4%)',
                  borderBottom: '1px solid var(--color-border) !important',
                  whiteSpace: 'nowrap',
                },
                '& .MuiTableBody .MuiTableCell-root': {
                  py: '13px !important',
                  px: '12px !important',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid var(--color-border-subtle) !important',
                  fontSize: '0.86rem',
                },
                '& .MuiTableBody .MuiTableRow-root': {
                  height: 64,
                },
                '& .MuiTableBody .MuiTableRow-root:nth-of-type(even)': {
                  backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 45%, transparent)',
                },
                '& .MuiTableBody .MuiTableRow-root:hover': {
                  backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover)) !important',
                },
              }
              : {}),
          }}
        >
          <Table sx={{ minWidth: isEvaluatorAdmin && activeTab === 'completed' ? 980 : !isEvaluatorAdmin ? 860 : 720 }}>
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700, width: 70 }}>Sr. No.</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Job Role</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                {!isEvaluatorAdmin && <TableCell sx={{ fontWeight: 700 }}>Recruiter</TableCell>}
                <TableCell sx={{ fontWeight: 700 }}>Date and Time</TableCell>
                {isEvaluatorAdmin && activeTab === 'completed' && (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>
                      {isEvaluatorAdmin ? 'Evaluation' : 'Interview'}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Evaluation</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Feedback</TableCell>
                  </>
                )}
                <TableCell sx={{ fontWeight: 700 }} align="right">
                  {isEvaluatorAdmin && activeTab === 'completed' ? 'Actions' : isEvaluatorAdmin ? 'View Details' : 'Actions'}
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tabList.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={isEvaluatorAdmin ? (activeTab === 'completed' ? 9 : 6) : 7}
                    align="center"
                    sx={{ py: 5, color: 'var(--color-text-secondary)' }}
                  >
                    {!isEvaluatorAdmin
                      ? activeTab === 'upcoming'
                        ? 'No upcoming evaluations scheduled right now.'
                        : activeTab === 'incomplete'
                          ? 'No incomplete evaluations recorded.'
                          : 'No completed evaluations yet.'
                      : activeTab === 'today'
                        ? 'No candidates are scheduled for today.'
                        : activeTab === 'pending'
                          ? 'No pending candidates assigned right now.'
                          : activeTab === 'incomplete'
                            ? 'No incomplete interviews recorded.'
                            : completedFormFilter !== 'all'
                              ? 'No completed interviews match this Evaluation / Feedback filter.'
                              : 'No completed interviews yet.'}
                  </TableCell>
                </TableRow>
              ) : (
                tabPagination.pagedRows.map((iv, idx) => {
                  const evalDone = adminEvalSubmitted(iv);
                  const feedbackDone = adminFeedbackSubmitted(iv);
                  return (
                    <TableRow
                      key={iv.id}
                      hover
                      onClick={isEvaluatorAdmin ? () => setDetailInterviewId(iv.id) : undefined}
                      sx={{ cursor: isEvaluatorAdmin ? 'pointer' : 'default' }}
                    >
                      <TableCell>
                        <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                          {tabPagination.page * tabPagination.rowsPerPage + idx + 1}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {iv.candidateName}
                          </Typography>
                          {!isEvaluatorAdmin && activeTab === 'upcoming' && (
                            <StatusBadge status={iv.status} />
                          )}
                          {!isEvaluatorAdmin &&
                            activeTab === 'completed' &&
                            (() => {
                              const sheetState = getSheetState(iv.id);
                              if (!sheetState.isSubmitted) return null;
                              return (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                  <StatusBadge status={sheetState.displayStatus} />
                                </Box>
                              );
                            })()}
                          {!isEvaluatorAdmin &&
                            activeTab === 'incomplete' &&
                            hasSubmittedFeedback(iv.id) && (
                              <StatusBadge status="Submitted" />
                            )}
                        </Box>
                        {
                          (activeTab === 'incomplete' || (!isEvaluatorAdmin && iv.completionOutcome === 'Incomplete')) &&
                          iv.incompleteReason && (
                            <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600, display: 'block', mt: 0.4 }}>
                              Reason: {iv.incompleteReason}
                            </Typography>
                          )
                        }
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{iv.appliedPosition}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2"><ClientName name={iv.clientName} /></Typography>
                      </TableCell>
                      {!isEvaluatorAdmin && (
                        <TableCell>
                          <Typography variant="body2">{getRecruiterName(iv)}</Typography>
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography variant="body2" className="font-mono-tabular">
                          {iv.scheduledStart
                            ? formatDateTime(iv.scheduledStart, iv.timezone || evaluatorTz)
                            : 'Not Scheduled'}
                        </Typography>
                      </TableCell>
                      {isEvaluatorAdmin && activeTab === 'completed' && (
                        <>
                          <TableCell>
                            <StatusBadge status="Completed" />
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={adminEvalLabel(iv)} />
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={adminFeedbackLabel(iv)} />
                          </TableCell>
                        </>
                      )}
                      <TableCell align="right" sx={!isEvaluatorAdmin ? { whiteSpace: 'nowrap' } : undefined} onClick={(e) => e.stopPropagation()}>
                        {isEvaluatorAdmin && activeTab === 'completed' ? (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.75 }}>
                            {!evalDone ? (
                              <Button
                                size="small"
                                variant="contained"
                                startIcon={<TableChartOutlinedIcon fontSize="small" />}
                                onClick={() => openCompletedInterview(iv.id, 'sheet')}
                              >
                                Complete Evaluation
                              </Button>
                            ) : (
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                                onClick={() => openCompletedInterview(iv.id, 'sheet')}
                              >
                                View Evaluation
                              </Button>
                            )}
                            {!feedbackDone ? (
                              <Button
                                size="small"
                                variant={evalDone ? 'contained' : 'outlined'}
                                startIcon={<RateReviewOutlinedIcon fontSize="small" />}
                                onClick={() => openCompletedInterview(iv.id, 'feedback')}
                              >
                                Complete Feedback
                              </Button>
                            ) : (
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                                onClick={() => openCompletedInterview(iv.id, 'feedback')}
                              >
                                View Feedback
                              </Button>
                            )}
                          </Box>
                        ) : isEvaluatorAdmin ? (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                            onClick={() => setDetailInterviewId(iv.id)}
                          >
                            View Details
                          </Button>
                        ) : (
                          <Box sx={{ display: 'flex', flexWrap: 'nowrap', justifyContent: 'flex-end', alignItems: 'center', gap: 0.75, whiteSpace: 'nowrap' }}>
                            <Tooltip title="View Resume & JD">
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                                sx={{ whiteSpace: 'nowrap' }}
                                onClick={() => setDocsDrawerCandidate(interviewToCandidateDto(iv))}
                              >
                                Resume &amp; JD
                              </Button>
                            </Tooltip>
                            {activeTab === 'incomplete' ? (
                              <>
                                <Button
                                  size="small"
                                  variant={hasSubmittedFeedback(iv.id) ? 'contained' : 'outlined'}
                                  color="primary"
                                  startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                                  sx={{ whiteSpace: 'nowrap' }}
                                  onClick={() => {
                                    setDetailInterviewId(iv.id);
                                    setRowModalSection(null);
                                    openCompleteDialog(iv);
                                  }}
                                >
                                  Submit Evaluation
                                </Button>
                                <Tooltip title="View Evaluation Outcome & Comments">
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                                    sx={{ whiteSpace: 'nowrap' }}
                                    onClick={() => openEvaluatorSection(iv.id, 'submitted')}
                                  >
                                    View
                                  </Button>
                                </Tooltip>
                              </>
                            ) : activeTab === 'completed' ? (
                              (() => {
                                const sheetState = getSheetState(iv.id);
                                return (
                                  <>
                                    {sheetState.isReturned ? (
                                      <Button
                                        size="small"
                                        variant="contained"
                                        color="warning"
                                        startIcon={<EditNoteOutlinedIcon fontSize="small" />}
                                        sx={{ whiteSpace: 'nowrap' }}
                                        onClick={() => openEvaluatorSection(iv.id, 'sheet')}
                                      >
                                        Correct &amp; Resubmit
                                      </Button>
                                    ) : (
                                      <Button
                                        size="small"
                                        variant={sheetState.isSubmitted ? 'contained' : 'outlined'}
                                        color="primary"
                                        startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                                        sx={{ whiteSpace: 'nowrap' }}
                                        onClick={() => {
                                          if (sheetState.isSubmitted) {
                                            openEvaluatorSection(iv.id, 'sheet');
                                            return;
                                          }
                                          setDetailInterviewId(iv.id);
                                          setRowModalSection(null);
                                          openCompleteDialog(iv);
                                        }}
                                      >
                                        Submit Evaluation
                                      </Button>
                                    )}
                                    {sheetState.isSubmitted && (
                                      <Tooltip title="View Submitted Tech Evaluation Sheet">
                                        <Button
                                          size="small"
                                          variant="outlined"
                                          sx={{ whiteSpace: 'nowrap' }}
                                          onClick={() => openEvaluatorSection(iv.id, 'sheet')}
                                        >
                                          View
                                        </Button>
                                      </Tooltip>
                                    )}
                                  </>
                                );
                              })()
                            ) : (
                              <Button
                                size="small"
                                variant="contained"
                                color="primary"
                                startIcon={<LaunchOutlinedIcon fontSize="small" />}
                                sx={{ whiteSpace: 'nowrap' }}
                                onClick={() => handleJoinInterviewDirect(iv)}
                              >
                                {isEvaluatorAdmin ? 'Join Evaluation' : 'Join Interview'}
                              </Button>
                            )}
                          </Box>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={tabList.length}
          page={tabPagination.page}
          rowsPerPage={tabPagination.rowsPerPage}
          onPageChange={tabPagination.setPage}
          onRowsPerPageChange={tabPagination.handleRowsPerPageChange}
        />
      </Box>



      {/* Evaluator Admin View Details Dialog (unchanged) */}
      {
        isEvaluatorAdmin || (Boolean(activeInterview) && rowModalSection === null) ? (
          <Dialog
            open={Boolean(activeInterview)}
            onClose={closeDetailDialog}
            maxWidth={activeInterview?.status === 'Completed' ? 'lg' : 'md'}
            fullWidth
          >
            {activeInterview && (
              <>
                <DialogTitle sx={{ fontWeight: 700 }}>
                  {isEvaluatorAdmin ? 'Evaluation Request Details' : 'Candidate Interview Details'}
                </DialogTitle>
                <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <CandidateInterviewDetails
                    data={{
                      interviewId: activeInterview.id,
                      candidateName: activeInterview.candidateName,
                      candidateEmail: activeInterview.candidateEmail,
                      candidatePhone: activeInterview.candidatePhone,
                      appliedPosition: activeInterview.appliedPosition,
                      clientName: activeInterview.clientName,
                      status: activeInterview.status,
                      currentEvaluatorId: activeInterview.evaluatorId,
                      scheduledStart: activeInterview.scheduledStart,
                      scheduledEnd: activeInterview.scheduledEnd,
                      durationMins: activeInterview.durationMins,
                      timezone: activeInterview.timezone,
                      requiredSkills: activeInterview.requiredSkills,
                      jobDescription: activeInterview.jobDescription,
                      instructions: activeInterview.instructions,
                      resumeName: activeInterview.resumeName,
                      resumeText: activeInterview.resumeText,
                      meetingPlatform: activeInterview.meetingPlatform,
                      meetingLink: activeInterview.meetingLink,
                      recruiterInviteLink: activeInterview.recruiterInviteLink,
                      inviteSentBy: activeInterview.inviteSentBy,
                      inviteForwardedBy: activeInterview.inviteForwardedBy,
                      completionOutcome: activeInterview.completionOutcome,
                      candidateDecision: activeInterview.candidateDecision,
                      incompleteReason: activeInterview.incompleteReason,
                      adminEvaluationStatus: activeInterview.adminEvaluationStatus,
                      adminFeedbackStatus: activeInterview.adminFeedbackStatus,
                      swapRequest: activeInterview.swapRequest,
                    }}
                    displayTimezone={evaluatorTz}
                    isSubmittedToAdmin={isSubmittedToAdmin(activeInterview.id)}
                    onJoinInterview={handleJoinInterview}
                    onRequestSwap={handleRequestSwap}
                    onRequestReschedule={handleRequestReschedule}
                    onAdminSwitchEvaluator={handleAdminSwitchEvaluator}
                    onOpenAdminEvaluationSheet={() => {
                      setAdminFormTab('sheet');
                      setAdminFormsFocusKey((key) => key + 1);
                    }}
                    onOpenAdminFeedbackForm={() => {
                      setAdminFormTab('feedback');
                      setAdminFormsFocusKey((key) => key + 1);
                    }}
                  />

                  {['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(activeInterview.status) && (
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 1,
                        pt: 1.5,
                        borderTop: '1px solid var(--color-border-subtle)',
                      }}
                    >
                      <Button
                        variant="outlined"
                        color="primary"
                        startIcon={<CheckCircleOutlineIcon />}
                        onClick={() => openCompleteDialog()}
                      >
                        {isEvaluatorAdmin
                          ? 'Complete Evaluation'
                          : 'Complete Interview — Submit to Tech Evaluator Admin'}
                      </Button>
                    </Box>
                  )}

                  <Accordion
                    disableGutters
                    elevation={0}
                    sx={{
                      border: '1px solid var(--color-border-subtle)',
                      borderRadius: '8px !important',
                      '&::before': { display: 'none' },
                    }}
                  >
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {isEvaluatorAdmin ? 'Evaluation Notes' : 'Interview Notes'} &amp; Q&amp;A Transcript
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <TextField
                          label="Evaluator Notes"
                          multiline
                          minRows={2}
                          value={notesDraft}
                          onChange={(e) => setNotesDraft(e.target.value)}
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Button size="small" variant="outlined" onClick={handleSaveNotes}>
                            Save Notes
                          </Button>
                        </Box>
                      </Box>
                      <TranscriptsPage
                        embeddedInterviewId={activeInterview.id}
                        allowAdminEditing={false}
                      />
                    </AccordionDetails>
                  </Accordion>

                  {isEvaluatorAdmin && activeInterview.status === 'Completed' && (
                    <Box key={`${activeInterview.id}-${adminFormsFocusKey}`} id="admin-interview-evaluation-forms">
                      <AdminInterviewEvaluationPanel
                        interview={{
                          interviewId: activeInterview.id,
                          candidateName: activeInterview.candidateName,
                          clientName: activeInterview.clientName,
                          appliedPosition: activeInterview.appliedPosition,
                          requiredSkills: activeInterview.requiredSkills || [],
                          scheduledStart: activeInterview.scheduledStart,
                          requestedAt: activeInterview.requestedAt,
                        }}
                        initialTab={adminFormTab}
                        onSubmitted={() => {
                          void loadInterviews();
                        }}
                      />
                    </Box>
                  )}
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                  <Button variant="outlined" onClick={closeDetailDialog}>
                    Close
                  </Button>
                </DialogActions>
              </>
            )}
          </Dialog>
        ) : (
          <Dialog
            open={Boolean(activeInterview && rowModalSection)}
            onClose={closeDetailDialog}
            maxWidth={
              rowModalSection === 'sheet' || (rowModalSection === 'submitted' && activeTab !== 'incomplete')
                ? 'lg'
                : 'md'
            }
            fullWidth
          >
            {activeInterview && rowModalSection === 'submitted' && (() => {
              const isIncompleteTabView = activeTab === 'incomplete';
              const sheetState = getSheetState(activeInterview.id);
              const submittedSheet = sheetState.isSubmitted ? sheetState.sheet : null;
              const submittedFeedback = feedbacks.find(
                (f) => f.evaluationId === activeInterview.id && f.status !== 'Draft'
              );
              const latestVersion =
                submittedFeedback && submittedFeedback.versions.length > 0
                  ? submittedFeedback.versions[submittedFeedback.versions.length - 1]
                  : null;
              const submittedBackendFb = backendFeedbacks.find(
                (f) => String(f.interviewId) === activeInterview.id && String(f.status) !== 'Draft'
              );
              const hasSubmittedFeedback = Boolean((submittedFeedback && latestVersion) || submittedBackendFb);
              const filledCriteria = submittedSheet
                ? submittedSheet.criteria.filter((c) => c.criterion.trim() && c.rating !== null)
                : [];
              const sheetConclusion =
                submittedSheet?.finalRecommendation ||
                latestVersion?.recommendation ||
                (submittedBackendFb ? String(submittedBackendFb.conclusion || submittedBackendFb.recommendation || '') : '');
              const sheetStrengths =
                submittedSheet?.strengths ||
                latestVersion?.strengths ||
                (submittedBackendFb ? String(submittedBackendFb.strengths || '') : '');
              const sheetImprovements =
                submittedSheet?.areasOfImprovement ||
                latestVersion?.areasOfImprovement ||
                (submittedBackendFb ? String(submittedBackendFb.areasOfImprovement || '') : '');
              const sheetComments =
                submittedSheet?.additionalComments ||
                latestVersion?.additionalComments ||
                (submittedBackendFb ? String(submittedBackendFb.additionalComments || '') : '');
              const recordedComments =
                activeInterview.notes?.trim() ||
                latestVersion?.additionalComments ||
                (submittedBackendFb ? String(submittedBackendFb.additionalComments || '') : '');

              return (
                <>
                  <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <span>
                        {isIncompleteTabView
                          ? `Evaluation Details — ${activeInterview.candidateName}`
                          : `Tech Evaluation Sheet — ${activeInterview.candidateName}`}
                      </span>
                      {(isIncompleteTabView ? hasSubmittedFeedback : Boolean(submittedSheet)) && (
                        isIncompleteTabView ? (
                          <Chip
                            size="small"
                            color="success"
                            label="Submitted"
                            icon={<CheckCircleOutlineIcon fontSize="small" />}
                          />
                        ) : (
                          <StatusBadge status={sheetState.displayStatus} size="md" />
                        )
                      )}
                    </Box>
                    <IconButton size="small" aria-label="Close" onClick={closeDetailDialog}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </DialogTitle>
                  <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {isIncompleteTabView ? (
                      <>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
                          <Box>
                            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                              {activeInterview.appliedPosition}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Client: <strong><ClientName name={activeInterview.clientName} /></strong>
                              {activeInterview.scheduledStart
                                ? ` · ${formatDateTime(activeInterview.scheduledStart, activeInterview.timezone || evaluatorTz)}`
                                : ''}
                            </Typography>
                            {(activeInterview.candidateEmail || activeInterview.candidatePhone) && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                                {activeInterview.candidateEmail || ''}
                                {activeInterview.candidateEmail && activeInterview.candidatePhone ? ' · ' : ''}
                                {activeInterview.candidatePhone || ''}
                              </Typography>
                            )}
                          </Box>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                            {activeInterview.completionOutcome && (
                              <Chip
                                size="small"
                                variant="outlined"
                                color={activeInterview.completionOutcome === 'Incomplete' ? 'warning' : 'success'}
                                label={
                                  activeInterview.completionOutcome === 'Incomplete'
                                    ? `Incomplete${activeInterview.incompleteReason ? `: ${activeInterview.incompleteReason}` : ''}`
                                    : activeInterview.candidateDecision
                                      ? `Completed · ${activeInterview.candidateDecision}`
                                      : 'Completed'
                                }
                              />
                            )}
                          </Box>
                        </Box>

                        {activeInterview.requiredSkills.length > 0 && (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                            {activeInterview.requiredSkills.map((sk) => (
                              <Chip key={sk} size="small" label={sk} />
                            ))}
                          </Box>
                        )}

                        <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px' }}>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                              Submitted Evaluation Outcome &amp; Comments
                            </Typography>
                            {(latestVersion?.submittedAt || typeof submittedBackendFb?.submittedAt === 'string') && (
                              <Typography variant="caption" color="text.secondary">
                                Submitted by{' '}
                                {latestVersion?.submittedBy ||
                                  submittedFeedback?.evaluatorName ||
                                  String(submittedBackendFb?.evaluatorName || 'Evaluator')}{' '}
                                on{' '}
                                {formatDateTime(
                                  latestVersion?.submittedAt || String(submittedBackendFb?.submittedAt),
                                  evaluatorTz
                                )}
                              </Typography>
                            )}
                          </Box>

                          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                            <TextField
                              label="Evaluation Outcome"
                              value={activeInterview.completionOutcome === 'Incomplete' ? 'Incompleted' : 'Completed'}
                              slotProps={{ input: { readOnly: true } }}
                              sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                              size="small"
                            />
                            {activeInterview.completionOutcome === 'Incomplete' ? (
                              <TextField
                                label="Incomplete Reason"
                                value={activeInterview.incompleteReason || '—'}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                size="small"
                              />
                            ) : (
                              <TextField
                                label="Candidate Result"
                                value={activeInterview.candidateDecision || 'Rejected'}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                size="small"
                              />
                            )}
                            <TextField
                              label="Comments"
                              value={recordedComments || '—'}
                              slotProps={{ input: { readOnly: true } }}
                              sx={{
                                gridColumn: { xs: '1', sm: '1 / -1' },
                                '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' },
                              }}
                              multiline
                              minRows={3}
                              size="small"
                            />
                          </Box>
                        </Paper>

                        <Paper
                          variant="outlined"
                          sx={{
                            p: 1.5,
                            borderRadius: '8px',
                            backgroundColor: 'var(--color-primary-soft-bg)',
                            borderColor: 'var(--color-primary-soft-border)',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                            Selected Evaluation Status
                          </Typography>
                          <Chip
                            size="small"
                            color={
                              activeInterview.completionOutcome === 'Incomplete'
                                ? 'warning'
                                : activeInterview.candidateDecision === 'Rejected'
                                  ? 'error'
                                  : 'success'
                            }
                            variant="outlined"
                            sx={{ fontWeight: 700 }}
                            label={
                              activeInterview.completionOutcome === 'Incomplete'
                                ? `Incompleted${activeInterview.incompleteReason ? ` · ${activeInterview.incompleteReason}` : ''}`
                                : activeInterview.candidateDecision
                                  ? `Completed · ${activeInterview.candidateDecision}`
                                  : 'Completed'
                            }
                          />
                        </Paper>
                      </>
                    ) : submittedSheet ? (
                      <>
                        <SheetCorrectionBanner sheetState={sheetState} timezone={evaluatorTz} />

                        <Box sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                          <Typography variant="h6" sx={{ fontWeight: 700, textAlign: 'center', mb: 1 }}>
                            Technical Evaluation Sheet
                          </Typography>
                          <Typography variant="body2"><strong>Name of Candidate :</strong> {submittedSheet.candidateName || activeInterview.candidateName}</Typography>
                          <Typography variant="body2"><strong>Skill :</strong> {(submittedSheet.skills.length > 0 ? submittedSheet.skills : activeInterview.requiredSkills).join(', ') || '—'}</Typography>
                          <Typography variant="body2"><strong>Rating (1-5) :</strong> (1: Unsatisfactory, 2: Needs Improvement, 3: Meets Expectations, 4: Exceeds Expectations, 5: Outstanding)</Typography>
                          <Typography variant="body2">
                            <strong>Evaluation Date :</strong> {formatDateOnly(submittedSheet.evaluationDate || activeInterview.scheduledStart || activeInterview.requestedAt)}
                          </Typography>
                        </Box>

                        {filledCriteria.length > 0 && (
                          <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 680 }}>
                              <TableHead>
                                <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                                  <TableCell sx={{ fontWeight: 700, width: 64 }}>Sr. No</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>Criteria</TableCell>
                                  <TableCell sx={{ fontWeight: 700, width: 135 }}>Evaluator&apos;s Rating</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>Remarks /Notes / Observation</TableCell>
                                </TableRow>
                                <TableRow>
                                  <TableCell sx={{ fontWeight: 700 }}>Sr. No.</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>Key Area as per JD</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>Rating /5</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>Remark / Observation</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {filledCriteria.map((row, rIdx) => (
                                  <TableRow key={row.id}>
                                    <TableCell className="font-mono-tabular">{rIdx + 1}</TableCell>
                                    <TableCell sx={{ fontWeight: 600 }}>{row.criterion}</TableCell>
                                    <TableCell className="font-mono-tabular" sx={{ fontWeight: 700 }}>{row.rating}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'pre-wrap' }}>{row.remarks || '—'}</TableCell>
                                  </TableRow>
                                ))}
                                <TableRow sx={{ background: 'var(--color-primary-soft-bg)' }}>
                                  <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Overall Rating</TableCell>
                                  <TableCell colSpan={2} sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                                    {submittedSheet.overallRating} / 5
                                  </TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </TableContainer>
                        )}

                        {submittedSheet.problemStatements &&
                          submittedSheet.problemStatements.some((p) => p.topic.trim() || p.question.trim()) && (
                            <ProblemStatementsTable
                              statements={submittedSheet.problemStatements.filter(
                                (p) => p.topic.trim() || p.question.trim()
                              )}
                              readOnly
                            />
                          )}

                        {submittedSheet.images && submittedSheet.images.length > 0 && (
                          <TechEvaluationSheetImageAttachments
                            images={submittedSheet.images}
                            readOnly
                          />
                        )}

                        {(sheetConclusion || sheetStrengths || sheetImprovements || sheetComments) && (
                          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
                            {sheetConclusion && (
                              <TextField
                                label="Recommendation"
                                value={sheetConclusion}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                size="small"
                              />
                            )}
                            {sheetStrengths && (
                              <TextField
                                label="Strengths"
                                value={sheetStrengths}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                multiline
                                minRows={2}
                                size="small"
                              />
                            )}
                            {sheetImprovements && (
                              <TextField
                                label="Weaknesses / Areas of Improvement"
                                value={sheetImprovements}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                multiline
                                minRows={2}
                                size="small"
                              />
                            )}
                            {sheetComments && (
                              <TextField
                                label="Additional Comments"
                                value={sheetComments}
                                slotProps={{ input: { readOnly: true } }}
                                sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                                multiline
                                minRows={2}
                                size="small"
                              />
                            )}
                          </Box>
                        )}
                      </>
                    ) : (
                      <Alert severity="info">
                        No Tech Evaluation Sheet has been submitted for this candidate yet.
                      </Alert>
                    )}
                  </DialogContent>
                  <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <Button variant="outlined" onClick={closeDetailDialog}>
                      Close
                    </Button>
                    {!isIncompleteTabView && submittedSheet && (() => {
                      const check = isEvaluationSheetComplete(submittedSheet.criteria);
                      return (
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          {sheetState.isReturned ? (
                            <Button
                              variant="contained"
                              color="warning"
                              startIcon={<EditNoteOutlinedIcon fontSize="small" />}
                              onClick={() => openEvaluatorSection(activeInterview.id, 'sheet')}
                            >
                              Edit &amp; Resubmit Sheet
                            </Button>
                          ) : !sheetState.isCorrectionPending ? (
                            <Button
                              variant="outlined"
                              color="warning"
                              startIcon={<EditNoteOutlinedIcon fontSize="small" />}
                              onClick={() => setCorrectionRequestInterview(activeInterview)}
                            >
                              Request Correction
                            </Button>
                          ) : null}
                          {check.complete && (
                            <>
                              <Button
                                variant="outlined"
                                onClick={() => {
                                  void exportEvaluationSheetToExcel({
                                    candidateName: submittedSheet.candidateName,
                                    evaluationId: submittedSheet.evaluationId,
                                    skills: submittedSheet.skills.join(', '),
                                    evaluationDate: formatDateOnly(submittedSheet.evaluationDate),
                                    rows: check.filledRows,
                                    images: submittedSheet.images || [],
                                    overallRating: submittedSheet.overallRating,
                                    recommendation: submittedSheet.finalRecommendation,
                                    strengths: submittedSheet.strengths,
                                    areasOfImprovement: submittedSheet.areasOfImprovement,
                                    additionalComments: submittedSheet.additionalComments,
                                    submittedBy: submittedSheet.submittedBy || submittedSheet.evaluatorName,
                                  });
                                }}
                              >
                                Export Excel
                              </Button>
                              <Button
                                variant="contained"
                                onClick={() => {
                                  const bytes = buildEvaluationSheetPdfBytes({
                                    candidateName: submittedSheet.candidateName,
                                    evaluationId: submittedSheet.evaluationId,
                                    skills: submittedSheet.skills.join(', '),
                                    evaluationDate: formatDateOnly(submittedSheet.evaluationDate),
                                    overallRating: submittedSheet.overallRating,
                                    rows: check.filledRows,
                                    images: submittedSheet.images || [],
                                    recommendation: submittedSheet.finalRecommendation,
                                    strengths: submittedSheet.strengths,
                                    areasOfImprovement: submittedSheet.areasOfImprovement,
                                    additionalComments: submittedSheet.additionalComments,
                                    submittedBy: submittedSheet.submittedBy || submittedSheet.evaluatorName,
                                  });
                                  triggerPdfDownload(
                                    bytes,
                                    `${submittedSheet.candidateName.replace(/\s+/g, '_')}_${submittedSheet.evaluationId}_evaluation_sheet.pdf`
                                  );
                                }}
                              >
                                Download PDF
                              </Button>
                            </>
                          )}
                        </Box>
                      );
                    })()}
                  </DialogActions>
                </>
              );
            })()}

            {activeInterview && rowModalSection === 'sheet' && (() => {
              const sheetState = getSheetState(activeInterview.id);
              const savedSheet = sheetState.sheet;
              const isSheetReadOnly = Boolean(sheetState.isSubmitted && !sheetState.isReturned);
              const ratedSheetRows = sheetCriteria.filter((c) => c.criterion.trim() && c.rating !== null);
              const sheetOverallRating = ratedSheetRows.length
                ? Number(
                    (
                      ratedSheetRows.reduce((sum, c) => sum + (c.rating ?? 0), 0) / ratedSheetRows.length
                    ).toFixed(1)
                  )
                : 0;
              const sheetCheck = isEvaluationSheetComplete(sheetCriteria);

              const updateSheetCriterion = (id: string, patch: Partial<TechEvaluationSheetCriterion>) => {
                setSheetCriteria((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
              };

              const addSheetCriterion = () => {
                setSheetCriteria((prev) => [
                  ...prev,
                  { id: `criterion-${Date.now()}-${prev.length}`, criterion: '', rating: null, remarks: '' },
                ]);
              };

              const handleSaveInlineSheet = async (asDraft: boolean) => {
                if (!asDraft && !sheetCheck.complete) {
                  showToast(
                    sheetCheck.error || 'Complete Criterion, Rating (1-5), and Remarks before submitting.',
                    'error'
                  );
                  return;
                }
                setSheetSaving(true);
                try {
                  await feedbackApi.submitSheet(activeInterview.id, {
                    status: asDraft ? 'Draft' : 'Submitted',
                    criteria: sheetCriteria,
                    images: await encodeSheetImages(sheetImages),
                    problemStatements: sheetProblemStatements.filter((p) => p.topic.trim() || p.question.trim()),
                  });
                  if (!asDraft) {
                    await feedbackApi
                      .submit(activeInterview.id, {
                        overallRating: sheetOverallRating,
                        recommendation: sheetConclusion,
                        strengths: sheetStrengths,
                        areasOfImprovement: sheetAreasOfImprovement,
                        additionalComments: sheetAdditionalComments,
                        conclusion: sheetConclusion,
                        ratings: ratedSheetRows.map((c) => ({
                          skillName: c.criterion,
                          rating: Number(c.rating),
                          remarks: c.remarks,
                        })),
                      })
                      .catch(() => null);
                    const [refreshed, refreshedSheets] = await Promise.all([
                      feedbackApi.list().catch(() => ({ feedback: [] })),
                      feedbackApi.listSheets().catch(() => ({ sheets: [] })),
                    ]);
                    setBackendFeedbacks(refreshed.feedback || []);
                    setBackendSheets((refreshedSheets.sheets || []).map((s) => normalizeBackendSheetRecord(s)));
                  }
                  saveTechEvaluationSheet(activeInterview.id, sheetCriteria, sheetImages, asDraft, {
                    problemStatements: sheetProblemStatements.filter((p) => p.topic.trim() || p.question.trim()),
                    finalRecommendation: sheetConclusion,
                    strengths: sheetStrengths,
                    areasOfImprovement: sheetAreasOfImprovement,
                    additionalComments: sheetAdditionalComments,
                  });
                  showToast(
                    asDraft
                      ? 'Tech evaluation sheet saved as draft'
                      : sheetState.isReturned
                        ? 'Corrected Tech Evaluation Sheet resubmitted to Technical Evaluator Admin and Recruiter'
                        : 'Tech evaluation sheet submitted to Technical Evaluator Admin and Recruiter',
                    asDraft ? 'info' : 'success'
                  );
                  if (!asDraft) {
                    closeDetailDialog();
                  }
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Failed to save evaluation sheet', 'error');
                } finally {
                  setSheetSaving(false);
                }
              };

              return (
                <>
                  <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <span>
                        {isSheetReadOnly ? 'View Tech Evaluation Sheet' : 'Technical Evaluation Sheet'} — {activeInterview.candidateName}
                      </span>
                      {savedSheet && <StatusBadge status={sheetState.displayStatus} size="sm" />}
                    </Box>
                    <IconButton size="small" aria-label="Close" onClick={closeDetailDialog}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </DialogTitle>
                  <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <SheetCorrectionBanner sheetState={sheetState} timezone={evaluatorTz} />
                    <Box sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                      <Typography variant="h6" sx={{ fontWeight: 700, textAlign: 'center', mb: 1 }}>
                        Technical Evaluation Sheet
                      </Typography>
                      <Typography variant="body2"><strong>Name of Candidate:</strong> {activeInterview.candidateName}</Typography>
                      <Typography variant="body2"><strong>Skill:</strong> {activeInterview.requiredSkills.join(', ') || '—'}</Typography>
                      <Typography variant="body2">
                        <strong>Evaluation Date:</strong> {formatDateOnly(activeInterview.scheduledStart || activeInterview.requestedAt)}
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        Rating (1–5): 1 Unsatisfactory · 2 Needs Improvement · 3 Meets Expectations · 4 Exceeds Expectations · 5 Outstanding
                      </Typography>
                      {!isSheetReadOnly && (
                        <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={addSheetCriterion}>
                          Add Criterion
                        </Button>
                      )}
                    </Box>

                    <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                      <Table size="small" sx={{ minWidth: 740 }}>
                        <TableHead>
                          <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                            <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                            <TableCell sx={{ fontWeight: 700, minWidth: 200 }}>Criteria</TableCell>
                            <TableCell sx={{ fontWeight: 700, minWidth: 155 }}>Evaluator&apos;s Rating</TableCell>
                            <TableCell sx={{ fontWeight: 700, minWidth: 260 }}>Remarks / Notes / Observation</TableCell>
                            {!isSheetReadOnly && <TableCell sx={{ width: 48 }} />}
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {sheetCriteria.map((criterion, index) => (
                            <TableRow key={criterion.id}>
                              <TableCell>{index + 1}</TableCell>
                              <TableCell>
                                {isSheetReadOnly ? criterion.criterion || '—' : (
                                  <TextField
                                    size="small"
                                    fullWidth
                                    placeholder="Enter criterion"
                                    value={criterion.criterion}
                                    onChange={(e) => updateSheetCriterion(criterion.id, { criterion: e.target.value })}
                                  />
                                )}
                              </TableCell>
                              <TableCell>
                                {isSheetReadOnly ? `${criterion.rating ?? '—'}${criterion.rating !== null ? ' / 5' : ''}` : (
                                  <TextField
                                    type="number"
                                    size="small"
                                    fullWidth
                                    label="Rating (1–5)"
                                    placeholder="1 - 5"
                                    value={criterion.rating ?? ''}
                                    error={criterion.rating !== null && (criterion.rating < 1 || criterion.rating > 5)}
                                    helperText={
                                      criterion.rating !== null && (criterion.rating < 1 || criterion.rating > 5)
                                        ? 'Enter 1–5'
                                        : undefined
                                    }
                                    slotProps={{
                                      htmlInput: { min: 1, max: 5, step: '0.1', inputMode: 'decimal' },
                                    }}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      if (raw === '') {
                                        updateSheetCriterion(criterion.id, { rating: null });
                                        return;
                                      }
                                      const parsed = Number(raw);
                                      if (!Number.isNaN(parsed)) {
                                        updateSheetCriterion(criterion.id, { rating: parsed });
                                      }
                                    }}
                                  />
                                )}
                              </TableCell>
                              <TableCell>
                                {isSheetReadOnly ? (
                                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{criterion.remarks || '—'}</Typography>
                                ) : (
                                  <TextField
                                    size="small"
                                    fullWidth
                                    multiline
                                    minRows={1}
                                    placeholder="Add remarks or observations"
                                    value={criterion.remarks}
                                    onChange={(e) => updateSheetCriterion(criterion.id, { remarks: e.target.value })}
                                  />
                                )}
                              </TableCell>
                              {!isSheetReadOnly && (
                                <TableCell>
                                  <Tooltip title="Remove criterion">
                                    <span>
                                      <IconButton
                                        size="small"
                                        aria-label={`Remove criterion ${index + 1}`}
                                        onClick={() => setSheetCriteria((prev) => prev.filter((c) => c.id !== criterion.id))}
                                      >
                                        <DeleteOutlineIcon fontSize="small" />
                                      </IconButton>
                                    </span>
                                  </Tooltip>
                                </TableCell>
                              )}
                            </TableRow>
                          ))}
                          <TableRow sx={{ background: 'var(--color-primary-soft-bg)' }}>
                            <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Calculated Overall Rating</TableCell>
                            <TableCell colSpan={isSheetReadOnly ? 2 : 3} sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                              {sheetOverallRating} / 5.0
                            </TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </TableContainer>

                    <ProblemStatementsTable
                      statements={sheetProblemStatements}
                      readOnly={isSheetReadOnly}
                      onChange={setSheetProblemStatements}
                    />

                    <TechEvaluationSheetImageAttachments
                      images={sheetImages}
                      readOnly={isSheetReadOnly}
                      onImagesChange={setSheetImages}
                    />

                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 0.5 }}>
                      {isSheetReadOnly ? (
                        <TextField
                          label="Final Conclusion"
                          value={sheetConclusion || '—'}
                          slotProps={{ input: { readOnly: true } }}
                          sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                        />
                      ) : (
                        <TextField
                          select
                          label="Final Conclusion"
                          value={sheetConclusion}
                          sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                          onChange={(e) => setSheetConclusion(e.target.value as 'Fit' | 'Borderline Fit' | 'Not Fit')}
                        >
                          <MenuItem value="Fit">Fit</MenuItem>
                          <MenuItem value="Borderline Fit">Borderline Fit</MenuItem>
                          <MenuItem value="Not Fit">Not Fit</MenuItem>
                        </TextField>
                      )}
                      <TextField
                        label="Strengths"
                        slotProps={{ input: { readOnly: isSheetReadOnly } }}
                        sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                        value={sheetStrengths}
                        onChange={(e) => setSheetStrengths(e.target.value)}
                        multiline
                        minRows={2}
                      />
                      <TextField
                        label="Areas of Improvement"
                        slotProps={{ input: { readOnly: isSheetReadOnly } }}
                        sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                        value={sheetAreasOfImprovement}
                        onChange={(e) => setSheetAreasOfImprovement(e.target.value)}
                        multiline
                        minRows={2}
                      />
                      <TextField
                        label="Additional Comments"
                        slotProps={{ input: { readOnly: isSheetReadOnly } }}
                        sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                        value={sheetAdditionalComments}
                        onChange={(e) => setSheetAdditionalComments(e.target.value)}
                        multiline
                        minRows={2}
                      />
                    </Box>
                  </DialogContent>
                  <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1 }}>
                    <Button variant="text" onClick={closeDetailDialog}>
                      {isSheetReadOnly ? 'Close' : 'Cancel'}
                    </Button>
                    <Button
                      variant="outlined"
                      disabled={!sheetCheck.complete}
                      onClick={() => {
                        if (!sheetCheck.complete) return;
                        void exportEvaluationSheetToExcel({
                          candidateName: activeInterview.candidateName,
                          evaluationId: activeInterview.id,
                          skills: activeInterview.requiredSkills.join(', '),
                          evaluationDate: formatDateOnly(activeInterview.scheduledStart || activeInterview.requestedAt),
                          rows: sheetCheck.filledRows,
                          images: sheetImages,
                          overallRating: sheetOverallRating,
                          recommendation: sheetConclusion,
                          strengths: sheetStrengths,
                          areasOfImprovement: sheetAreasOfImprovement,
                          additionalComments: sheetAdditionalComments,
                          submittedBy: currentUser?.name,
                        });
                      }}
                    >
                      Export Excel
                    </Button>
                    <Button
                      variant="outlined"
                      disabled={!sheetCheck.complete}
                      onClick={() => {
                        if (!sheetCheck.complete) return;
                        const bytes = buildEvaluationSheetPdfBytes({
                          candidateName: activeInterview.candidateName,
                          evaluationId: activeInterview.id,
                          skills: activeInterview.requiredSkills.join(', '),
                          evaluationDate: formatDateOnly(activeInterview.scheduledStart || activeInterview.requestedAt),
                          overallRating: sheetOverallRating,
                          rows: sheetCheck.filledRows,
                          images: sheetImages,
                          recommendation: sheetConclusion,
                          strengths: sheetStrengths,
                          areasOfImprovement: sheetAreasOfImprovement,
                          additionalComments: sheetAdditionalComments,
                          submittedBy: currentUser?.name,
                        });
                        triggerPdfDownload(
                          bytes,
                          `${activeInterview.candidateName.replace(/\s+/g, '_')}_${activeInterview.id}_evaluation_sheet.pdf`
                        );
                      }}
                    >
                      Download PDF
                    </Button>
                    {!isSheetReadOnly ? (
                      <>
                        <Button variant="outlined" disabled={sheetSaving} onClick={() => void handleSaveInlineSheet(true)}>
                          Save as Draft
                        </Button>
                        <Button
                          variant="contained"
                          disabled={sheetSaving || !sheetCheck.complete}
                          onClick={() => void handleSaveInlineSheet(false)}
                        >
                          {sheetSaving ? 'Submitting...' : sheetState.isReturned ? 'Resubmit Sheet' : 'Submit Sheet'}
                        </Button>
                      </>
                    ) : (
                      !sheetState.isCorrectionPending && (
                        <Button
                          variant="outlined"
                          color="warning"
                          startIcon={<EditNoteOutlinedIcon fontSize="small" />}
                          onClick={() => setCorrectionRequestInterview(activeInterview)}
                        >
                          Request Correction
                        </Button>
                      )
                    )}
                  </DialogActions>
                </>
              );
            })()}
          </Dialog>
        )
      }

      {!isEvaluatorAdmin && (
        <>
          <TeAdminCandidateDetailsDrawer
            open={Boolean(docsDrawerCandidate)}
            candidate={docsDrawerCandidate}
            onClose={() => setDocsDrawerCandidate(null)}
          />
          <SheetCorrectionRequestDialog
            open={Boolean(correctionRequestInterview)}
            candidateName={correctionRequestInterview?.candidateName || ''}
            onClose={() => setCorrectionRequestInterview(null)}
            onSubmit={(reason) => {
              if (!correctionRequestInterview) return;
              const existingSheet = getSheetState(correctionRequestInterview.id).sheet;
              requestTechSheetCorrection(correctionRequestInterview.id, reason, {
                sheetId: existingSheet?.id,
                candidateId: correctionRequestInterview.candidateId,
                candidateName: correctionRequestInterview.candidateName,
                clientName: correctionRequestInterview.clientName,
                evaluatorId: correctionRequestInterview.evaluatorId ?? undefined,
                evaluatorName: correctionRequestInterview.evaluatorName ?? undefined,
                department: correctionRequestInterview.department,
                market: correctionRequestInterview.market,
                skills: correctionRequestInterview.requiredSkills,
                evaluationDate: correctionRequestInterview.scheduledStart || correctionRequestInterview.requestedAt,
                criteria: existingSheet?.criteria,
                overallRating: existingSheet?.overallRating,
                submittedAt: existingSheet?.submittedAt,
                submittedBy: existingSheet?.submittedBy,
                finalRecommendation: existingSheet?.finalRecommendation,
                strengths: existingSheet?.strengths,
                areasOfImprovement: existingSheet?.areasOfImprovement,
                additionalComments: existingSheet?.additionalComments,
                problemStatements: existingSheet?.problemStatements,
              });
              showToast(
                `Correction request sent to Technical Evaluator Admin for ${correctionRequestInterview.candidateName}`,
                'info'
              );
              setCorrectionRequestInterview(null);
            }}
          />
        </>
      )}

      {/* Interview Completion Outcome Dialog */}
      <Dialog
        open={completeOpen}
        onClose={() => {
          setCompleteOpen(false);
          if (!rowModalSection) setDetailInterviewId(null);
        }}
        maxWidth="xs"
        fullWidth
      >
        <form onSubmit={handleConfirmCompleteInterview}>
          <DialogTitle sx={{ fontWeight: 700 }}>Complete Evaluation</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Alert severity="info">
              Confirm the completion outcome for <strong>{activeInterview?.candidateName}</strong> to proceed to the next step.
            </Alert>
            <TextField
              select
              label="Evaluation Outcome"
              value={completionOutcome}
              onChange={(e) => setCompletionOutcome(e.target.value as 'Completed Successfully' | 'Incomplete')}
              required
            >
              <MenuItem value="Completed Successfully">Completed</MenuItem>
              <MenuItem value="Incomplete">Incompleted</MenuItem>
            </TextField>

            {completionOutcome === 'Completed Successfully' ? (
              <>
                <TextField
                  select
                  label="Candidate Result"
                  value={candidateDecision}
                  onChange={(e) => setCandidateDecision(e.target.value as 'Selected' | 'Rejected')}
                  required
                >
                  <MenuItem value="Selected">Selected</MenuItem>
                  <MenuItem value="Rejected">Rejected</MenuItem>
                </TextField>
                {!isEvaluatorAdmin && candidateDecision === 'Rejected' && (
                  <TextField
                    label="Comments"
                    placeholder="Write comments..."
                    value={outcomeComments}
                    onChange={(e) => setOutcomeComments(e.target.value)}
                    multiline
                    minRows={3}
                    fullWidth
                  />
                )}
                {(isEvaluatorAdmin || candidateDecision === 'Selected') && (
                  <Typography variant="caption" color="text.secondary">
                    {isEvaluatorAdmin
                      ? candidateDecision === 'Selected'
                        ? 'Next step: blank Technical Evaluation Sheet and Feedback Form stay in this interview workspace.'
                        : 'Next step: blank Feedback Form and Evaluation Sheet stay in this interview workspace.'
                      : 'Next step: Technical Evaluation Sheet will open for this candidate.'}
                  </Typography>
                )}
              </>
            ) : (
              <>
                <TextField
                  select
                  label="Incomplete Reason"
                  value={incompleteReason}
                  onChange={(e) => setIncompleteReason(e.target.value)}
                  required
                >
                  {INCOMPLETE_REASONS.map((reason) => (
                    <MenuItem key={reason} value={reason}>
                      {reason}
                    </MenuItem>
                  ))}
                </TextField>

                {incompleteReason === 'Other' && (
                  <TextField
                    label="Specify Incomplete Reason"
                    placeholder="Enter specific reason..."
                    value={customIncompleteReason}
                    onChange={(e) => setCustomIncompleteReason(e.target.value)}
                    required
                    multiline
                    minRows={2}
                  />
                )}
                {!isEvaluatorAdmin ? (
                  <TextField
                    label="Comments"
                    placeholder="Write comments..."
                    value={outcomeComments}
                    onChange={(e) => setOutcomeComments(e.target.value)}
                    multiline
                    minRows={3}
                    fullWidth
                  />
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Next step: Feedback form will open to record the incomplete interview reason.
                  </Typography>
                )}
              </>
            )}

            <Paper
              variant="outlined"
              sx={{
                p: 1.25,
                borderRadius: '8px',
                backgroundColor: 'var(--color-primary-soft-bg)',
                borderColor: 'var(--color-primary-soft-border)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                Selected
              </Typography>
              <Chip
                size="small"
                color={completionOutcome === 'Incomplete' ? 'warning' : candidateDecision === 'Selected' ? 'success' : 'error'}
                variant="outlined"
                sx={{ fontWeight: 700 }}
                label={
                  completionOutcome === 'Incomplete'
                    ? `Incompleted · ${incompleteReason === 'Other' ? customIncompleteReason.trim() || 'Other' : incompleteReason}`
                    : `Completed · ${candidateDecision}`
                }
              />
            </Paper>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button
              onClick={() => {
                setCompleteOpen(false);
                if (!rowModalSection) setDetailInterviewId(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="contained" color="primary" disabled={submittingComplete}>
              {submittingComplete
                ? 'Saving...'
                : isEvaluatorAdmin
                  ? 'Complete Evaluation'
                  : completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected'
                    ? 'Complete & Open Tech Sheet'
                    : 'Submit'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition >
  );
};

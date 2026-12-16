import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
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
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { interviewsApi } from '../../services/apiClient';
import { InterviewDto, UserRole } from '../../types';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { TranscriptsPage } from './TranscriptsPage';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';

type CandidateBucketTab = 'today' | 'pending' | 'completed' | 'incomplete';
type CompletedFormFilter = 'all' | 'evaluation-pending' | 'feedback-pending' | 'both-pending' | 'both-submitted';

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
  const { currentUser } = useAuth();
  const { feedbacks, techEvaluationSheets, syncBackendInterviews } = useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [activeTab, setActiveTab] = useState<CandidateBucketTab>('today');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [detailInterviewId, setDetailInterviewId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  // Completion Outcome Modal State
  const [completeOpen, setCompleteOpen] = useState(false);
  const [completionOutcome, setCompletionOutcome] = useState<'Completed Successfully' | 'Incomplete'>('Completed Successfully');
  const [candidateDecision, setCandidateDecision] = useState<'Selected' | 'Rejected'>('Selected');
  const [incompleteReason, setIncompleteReason] = useState(INCOMPLETE_REASONS[0]);
  const [customIncompleteReason, setCustomIncompleteReason] = useState('');
  const [submittingComplete, setSubmittingComplete] = useState(false);
  const [adminFormTab, setAdminFormTab] = useState<'sheet' | 'feedback'>('sheet');
  const [adminFormsFocusKey, setAdminFormsFocusKey] = useState(0);
  const [completedFormFilter, setCompletedFormFilter] = useState<CompletedFormFilter>('all');

  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const evaluatorTz = currentUser?.timezone || 'Asia/Kolkata';

  const loadInterviews = useCallback(async () => {
    try {
      const res = await interviewsApi.list();
      setInterviews(res.interviews);
      syncBackendInterviews(res.interviews);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load interviews', 'error');
    }
  }, [showToast, syncBackendInterviews]);

  useEffect(() => {
    void loadInterviews();
  }, [loadInterviews]);

  const buckets = useMemo(() => {
    const todayKey = getLocalDateKey(new Date().toISOString(), evaluatorTz);
    const today: InterviewDto[] = [];
    const pending: InterviewDto[] = [];
    const completed: InterviewDto[] = [];
    const incomplete: InterviewDto[] = [];

    for (const iv of interviews) {
      if (iv.status === 'Cancelled') continue;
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
  }, [interviews, evaluatorTz, appliedFromDate, appliedToDate]);

  // Honor ?tab= and ?id= query params by switching tabs / opening View Details
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const paramId = searchParams.get('id');
    if (!paramId && !isEvaluatorAdmin && tabParam && ['today', 'pending', 'completed', 'incomplete'].includes(tabParam)) {
      setActiveTab(tabParam as CandidateBucketTab);
      return;
    }
    if (!paramId || interviews.length === 0) return;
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
  }, [searchParams, interviews.length, buckets]);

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
    if (activeTab === 'today') return buckets.today;
    if (activeTab === 'pending') return buckets.pending;
    if (activeTab === 'incomplete') return buckets.incomplete;
    return isEvaluatorAdmin ? filteredCompleted : buckets.completed;
  }, [activeTab, buckets, filteredCompleted, isEvaluatorAdmin]);

  const isSubmittedToAdmin = useCallback(
    (interviewId: string) =>
      techEvaluationSheets.some((s) => s.evaluationId === interviewId && s.status === 'Submitted') ||
      feedbacks.some((f) => f.evaluationId === interviewId && f.status !== 'Draft'),
    [feedbacks, techEvaluationSheets]
  );

  const activeInterview = useMemo(
    () => interviews.find((i) => i.id === detailInterviewId) || null,
    [interviews, detailInterviewId]
  );

  const openCompletedInterview = (interviewId: string, formTab: 'sheet' | 'feedback' = 'sheet') => {
    setAdminFormTab(formTab);
    setAdminFormsFocusKey((key) => key + 1);
    setDetailInterviewId(interviewId);
  };

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        `Technical Evaluator Admin Interviews - ${activeTab}`,
        tabList.map((interview) => ({
          'Interview ID': interview.id,
          'Candidate ID': interview.candidateId,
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
      showToast(`Exported ${tabList.length} filtered interviews`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Interview export failed', 'error');
    }
  };

  useEffect(() => {
    if (activeInterview) {
      setNotesDraft(activeInterview.notes || '');
    }
  }, [activeInterview?.id]);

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

  const openCompleteDialog = () => {
    setCompletionOutcome('Completed Successfully');
    setCandidateDecision('Selected');
    setIncompleteReason(INCOMPLETE_REASONS[0]);
    setCustomIncompleteReason('');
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
    setSubmittingComplete(true);
    try {
      const res = await interviewsApi.complete(activeInterview.id, {
        notes: notesDraft,
        finalizeTranscript: true,
        completionOutcome,
        candidateDecision: completionOutcome === 'Completed Successfully' ? candidateDecision : undefined,
        incompleteReason: finalReason,
      });
      replaceInterview(res.interview);
      syncBackendInterviews([res.interview]);
      setCompleteOpen(false);
      setActiveTab(completionOutcome === 'Incomplete' ? 'incomplete' : 'completed');

      if (isEvaluatorAdmin) {
        setAdminFormTab(
          completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected' ? 'sheet' : 'feedback'
        );
        setAdminFormsFocusKey((key) => key + 1);
        showToast('Interview completed — complete the Evaluation Sheet and Feedback Form below', 'success');
        return;
      }

      if (completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected') {
        showToast('Candidate marked Selected — opening Technical Evaluation Sheet', 'success');
        navigate(`/tech-evaluation-sheet?evalId=${encodeURIComponent(activeInterview.id)}`);
      } else {
        showToast(
          completionOutcome === 'Incomplete'
            ? 'Interview marked Incomplete — opening Feedback'
            : 'Candidate marked Rejected — opening Feedback',
          'info'
        );
        navigate(`/submit-feedback?evalId=${encodeURIComponent(activeInterview.id)}`);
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
      showToast('Interview notes saved', 'success');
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
          {isEvaluatorAdmin && (
            <Typography
              variant="overline"
              sx={{
                color: 'var(--color-success-text)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                fontSize: '0.68rem',
              }}
            >
              Interview Operations
            </Typography>
          )}
          <Typography
            variant="h4"
            sx={{
              fontWeight: isEvaluatorAdmin ? 800 : 700,
              fontSize: { xs: '1.35rem', md: isEvaluatorAdmin ? '1.65rem' : '1.7rem' },
              letterSpacing: isEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.2,
            }}
          >
            Interviews
          </Typography>

          {!isEvaluatorAdmin && (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              Candidates grouped by Scheduled for Today, Pending, Completed, and Incomplete Interviews
            </Typography>
          )}
        </Box>

<<<<<<< Updated upstream
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: isEvaluatorAdmin ? 1.25 : 1, flexShrink: 0 }}>
          <DateRangeFilter
            autoApply
            label="Interview Date"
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
=======
  <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
    <DateRangeFilter
      autoApply
      label="Interview Date"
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
>>>>>>> Stashed changes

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
          onChange={(_, v) => setActiveTab(v)}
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
          <Tab value="today" label={`Scheduled for Today (${buckets.today.length})`} />
          <Tab value="pending" label={`Pending (${buckets.pending.length})`} />
          <Tab value="completed" label={`Completed (${buckets.completed.length})`} />
          <Tab value="incomplete" label={`Incomplete Interviews (${buckets.incomplete.length})`} />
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
                  backgroundColor: 'var(--color-primary)',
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
        <Table sx={{ minWidth: isEvaluatorAdmin && activeTab === 'completed' ? 980 : 720 }}>
          <TableHead>
            <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
              <TableCell sx={{ fontWeight: 700, width: 70 }}>Sr. No.</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Job Role</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
              <TableCell sx={{ fontWeight: 700 }}>Date and Time</TableCell>
              {isEvaluatorAdmin && activeTab === 'completed' && (
                <>
                  <TableCell sx={{ fontWeight: 700 }}>Interview</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Evaluation</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Feedback</TableCell>
                </>
              )}
              <TableCell sx={{ fontWeight: 700 }} align="right">
                {isEvaluatorAdmin && activeTab === 'completed' ? 'Actions' : 'View Details'}
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {tabList.length === 0 ? (
              <TableRow>
                <TableCell colSpan={isEvaluatorAdmin && activeTab === 'completed' ? 9 : 6} align="center" sx={{ py: 5, color: 'var(--color-text-secondary)' }}>
                  {activeTab === 'today'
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
              tabList.map((iv, idx) => {
                const evalDone = adminEvalSubmitted(iv);
                const feedbackDone = adminFeedbackSubmitted(iv);
                return (
                  <TableRow
                    key={iv.id}
                    hover
                    onClick={() => setDetailInterviewId(iv.id)}
                    sx={{ cursor: 'pointer' }}
                  >
                    <TableCell>
                      <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                        {idx + 1}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {iv.candidateName}
                      </Typography>
                      {activeTab === 'incomplete' && iv.incompleteReason && (
                        <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600 }}>
                          Reason: {iv.incompleteReason}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{iv.appliedPosition}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2"><ClientName name={iv.clientName} /></Typography>
                    </TableCell>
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
                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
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
                      ) : (
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                          onClick={() => setDetailInterviewId(iv.id)}
                        >
                          View Details
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>
      </Box>

      {/* View Details Dialog */}
      <Dialog
        open={Boolean(activeInterview)}
        onClose={() => setDetailInterviewId(null)}
        maxWidth={isEvaluatorAdmin && activeInterview?.status === 'Completed' ? 'lg' : 'md'}
        fullWidth
      >
        {activeInterview && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Candidate Interview Details</DialogTitle>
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
                onAdminSwitchEvaluator={currentUser?.role === UserRole.EVALUATOR_ADMIN ? handleAdminSwitchEvaluator : undefined}
                onOpenAdminEvaluationSheet={
                  isEvaluatorAdmin
                    ? () => {
                        setAdminFormTab('sheet');
                        setAdminFormsFocusKey((key) => key + 1);
                      }
                    : undefined
                }
                onOpenAdminFeedbackForm={
                  isEvaluatorAdmin
                    ? () => {
                        setAdminFormTab('feedback');
                        setAdminFormsFocusKey((key) => key + 1);
                      }
                    : undefined
                }
              />

              {['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(activeInterview.status) ||
              (activeInterview.status === 'Completed' &&
                !isSubmittedToAdmin(activeInterview.id) &&
                !activeInterview.candidateDecision &&
                activeInterview.completionOutcome !== 'Incomplete') ? (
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
                    onClick={openCompleteDialog}
                  >
                    Complete Interview — Submit to Tech Evaluator Admin
                  </Button>
                </Box>
              ) : activeInterview.status === 'Completed' ? (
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
                    variant={isSubmittedToAdmin(activeInterview.id) ? 'contained' : 'outlined'}
                    color={isSubmittedToAdmin(activeInterview.id) ? 'success' : 'inherit'}
                    startIcon={<CheckCircleOutlineIcon />}
                    sx={
                      isSubmittedToAdmin(activeInterview.id)
                        ? undefined
                        : {
                            backgroundColor: 'var(--color-pending-soft)',
                            borderColor: 'var(--color-pending-border)',
                            color: 'var(--color-pending-text)',
                            fontWeight: 600,
                            '&:hover': {
                              backgroundColor: 'var(--color-pending-soft)',
                              borderColor: 'var(--color-pending)',
                            },
                          }
                    }
                    onClick={() => {
                      if (isSubmittedToAdmin(activeInterview.id)) return;
                      if (activeInterview.completionOutcome !== 'Incomplete' && activeInterview.candidateDecision === 'Selected') {
                        navigate(`/tech-evaluation-sheet?evalId=${encodeURIComponent(activeInterview.id)}`);
                      } else if (
                        activeInterview.completionOutcome === 'Incomplete' ||
                        activeInterview.candidateDecision === 'Rejected'
                      ) {
                        navigate(`/submit-feedback?evalId=${encodeURIComponent(activeInterview.id)}`);
                      } else {
                        openCompleteDialog();
                      }
                    }}
                  >
                    {isSubmittedToAdmin(activeInterview.id)
                      ? 'Completed & Submitted to Admin'
                      : activeInterview.completionOutcome !== 'Incomplete' && activeInterview.candidateDecision === 'Selected'
                      ? 'Fill & Submit Tech Sheet to Admin'
                      : 'Submit Feedback to Admin'}
                  </Button>
                </Box>
              ) : null}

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
                    Interview Notes &amp; Q&amp;A Transcript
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
              <Button variant="outlined" onClick={() => setDetailInterviewId(null)}>
                Close
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Interview Completion Outcome Dialog */}
      <Dialog open={completeOpen} onClose={() => setCompleteOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleConfirmCompleteInterview}>
          <DialogTitle sx={{ fontWeight: 700 }}>Complete Interview</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Alert severity="info">
              Confirm the completion outcome for <strong>{activeInterview?.candidateName}</strong> to proceed to the next step.
            </Alert>
            <TextField
              select
              label="Interview Outcome"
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
                <Typography variant="caption" color="text.secondary">
                  {isEvaluatorAdmin
                    ? candidateDecision === 'Selected'
                      ? 'Next step: blank Technical Evaluation Sheet and Feedback Form stay in this interview workspace.'
                      : 'Next step: blank Feedback Form and Evaluation Sheet stay in this interview workspace.'
                    : candidateDecision === 'Selected'
                    ? 'Next step: Technical Evaluation Sheet will open for this candidate.'
                    : 'Next step: Feedback form will open for this candidate.'}
                </Typography>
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
                <Typography variant="caption" color="text.secondary">
                  Next step: Feedback form will open to record the incomplete interview reason.
                </Typography>
              </>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setCompleteOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="primary" disabled={submittingComplete}>
              {submittingComplete
                ? 'Saving...'
                : isEvaluatorAdmin
                ? 'Complete Interview'
                : completionOutcome === 'Completed Successfully' && candidateDecision === 'Selected'
                ? 'Complete & Open Tech Sheet'
                : 'Complete & Open Feedback'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

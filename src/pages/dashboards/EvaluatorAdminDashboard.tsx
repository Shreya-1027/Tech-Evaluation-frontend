import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useNavigate } from 'react-router-dom';
import { ClientName } from '../../components/ClientName';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import {
  candidatesApi,
  clientsApi,
  evaluatorsApi,
  feedbackApi,
  interviewsApi,
} from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { CandidateDto, ClientDto, EvaluatorProfileDto, InterviewDto } from '../../types';
import { formatDateOnly } from '../../utils/formatters';

type FeedbackRecord = Record<string, unknown>;
type SheetRecord = Record<string, unknown>;
type RecheckRecord = Record<string, unknown>;
type DateRangeKey = 'today' | 'last7' | 'last30' | 'custom';

type PendingSubmissionRow = {
  id: string;
  candidateId: string;
  candidateName: string;
  evaluatorName: string;
  submissionType: 'Evaluation Sheet' | 'Incomplete Remark' | 'Rejection Remark' | 'Feedback Remarks';
  pendingStatus: string;
  focus: 'sheet' | 'feedback';
  entityId: string;
  evaluationId: string;
};

const ASSIGNABLE_STATUSES = ['Draft', 'Evaluation Requested', 'Pending Assignment'] as const;
const ASSIGNED_PENDING_STATUSES = [
  'Assigned',
  'Scheduled',
  'In Progress',
  'Awaiting Feedback',
  'Correction Required',
] as const;
const DEFAULT_RANGE: DateRangeKey = 'last7';
const DEFAULT_CLIENT = 'All';

function isEvaluatorOwned(row: Record<string, unknown>): boolean {
  return String(row.submissionSource || 'EVALUATOR') !== 'ADMIN';
}

function sheetAwaitingEvaluator(sheet: SheetRecord | undefined): boolean {
  if (!sheet) return true;
  const report = String(sheet.reportStatus || '');
  const status = String(sheet.status || '');
  if (report === 'Correction Required' || report === 'Returned for Correction') return true;
  if (status === 'Draft' || report === 'Draft' || !sheet.submittedAt) return true;
  return false;
}

function feedbackAwaitingEvaluator(feedback: FeedbackRecord | undefined): boolean {
  if (!feedback) return true;
  const status = String(feedback.status || '');
  if (status === 'Correction Required' || status === 'Returned for Correction') return true;
  if (status === 'Draft' || status === 'Report Pending' || !feedback.submittedAt) return true;
  return false;
}

function remarkSubmissionType(interview: InterviewDto, feedback: FeedbackRecord | undefined): PendingSubmissionRow['submissionType'] {
  const outcome = String(interview.completionOutcome || '');
  const decision = String(interview.candidateDecision || feedback?.recommendation || feedback?.conclusion || '');
  if (/incomplete/i.test(outcome)) return 'Incomplete Remark';
  if (/reject/i.test(decision) || /reject/i.test(outcome)) return 'Rejection Remark';
  return 'Feedback Remarks';
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCustomDayLabel(isoDate: string): string {
  const parsed = isoDate ? new Date(`${isoDate}T00:00:00`) : new Date();
  if (!Number.isFinite(parsed.getTime())) return 'Custom Date';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function resolveRange(key: DateRangeKey, customDate: string): { start: Date; end: Date; label: string } {
  const now = new Date();
  if (key === 'today') {
    return { start: startOfDay(now), end: endOfDay(now), label: 'Today' };
  }
  if (key === 'last7') {
    const start = startOfDay(now);
    start.setDate(start.getDate() - 6);
    return { start, end: endOfDay(now), label: 'Last 7 Days' };
  }
  if (key === 'last30') {
    const start = startOfDay(now);
    start.setDate(start.getDate() - 29);
    return { start, end: endOfDay(now), label: 'Last 30 Days' };
  }
  const day = customDate ? startOfDay(new Date(`${customDate}T00:00:00`)) : startOfDay(now);
  return {
    start: day,
    end: endOfDay(day),
    label: formatCustomDayLabel(customDate || toDateInputValue(now)),
  };
}

function inRange(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= start.getTime() && t <= end.getTime();
}

function interviewAnchor(i: InterviewDto): string | null {
  return i.scheduledStart || i.completedAt || i.requestedAt || null;
}

function matchesClient(clientId: string | null | undefined, selectedClientId: string): boolean {
  if (selectedClientId === DEFAULT_CLIENT) return true;
  return Boolean(clientId && clientId === selectedClientId);
}

function recordClientId(row: Record<string, unknown>): string {
  return String(row.clientId || '');
}

function sheetNeedsReview(sheet: SheetRecord): boolean {
  const report = String(sheet.reportStatus || '');
  const status = String(sheet.status || '');
  if (/forward/i.test(report) || sheet.forwardedAt) return false;
  if (/approv/i.test(report) || status === 'Approved') return false;
  if (/correct|return|additional/i.test(report) || /correct/i.test(status)) return true;
  return ['Submitted', 'Draft', 'Under Review', ''].includes(status) || /submit|review|pending/i.test(report);
}

function feedbackNeedsReview(feedback: FeedbackRecord): boolean {
  const status = String(feedback.status || '');
  return !['Approved', 'Forwarded'].includes(status);
}

const cardBaseSx = {
  p: { xs: 1.75, md: 2 },
  border: '1px solid var(--color-border-subtle)',
  borderRadius: '14px',
  background: 'var(--color-bg-card)',
  boxShadow: '0 1px 2px color-mix(in srgb, var(--color-text-primary) 4%, transparent)',
  transition: 'border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
} as const;

const interactiveCardSx = {
  ...cardBaseSx,
  cursor: 'pointer',
  '&:hover': {
    borderColor: 'color-mix(in srgb, var(--color-primary) 45%, var(--color-border-subtle))',
    boxShadow: '0 8px 22px color-mix(in srgb, var(--color-primary) 12%, transparent)',
    transform: 'translateY(-1px)',
  },
  '&:focus-visible': {
    outline: '2px solid color-mix(in srgb, var(--color-primary) 55%, transparent)',
    outlineOffset: 2,
  },
} as const;

const SectionTitle: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({
  title,
  subtitle,
  action,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontWeight: 700, fontSize: '0.95rem', letterSpacing: '-0.02em', lineHeight: 1.3 }}>
        {title}
      </Typography>
      {subtitle && (
        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.25 }}>
          {subtitle}
        </Typography>
      )}
    </Box>
    {action}
  </Box>
);

const KpiCard: React.FC<{
  label: string;
  value: number;
  icon: React.ReactNode;
  accent: string;
  accentSoft: string;
  onClick: () => void;
}> = ({ label, value, icon, accent, accentSoft, onClick }) => (
  <Box
    component="button"
    type="button"
    onClick={onClick}
    sx={{
      ...interactiveCardSx,
      textAlign: 'left',
      width: '100%',
      font: 'inherit',
      color: 'inherit',
      display: 'flex',
      flexDirection: 'column',
      gap: 1.25,
      minHeight: 108,
    }}
  >
    <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
      <Typography
        variant="caption"
        sx={{
          color: 'var(--color-text-secondary)',
          fontWeight: 600,
          lineHeight: 1.35,
          letterSpacing: '0.01em',
        }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          width: 32,
          height: 32,
          borderRadius: '9px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: accentSoft,
          color: accent,
          flexShrink: 0,
        }}
      >
        {icon}
      </Box>
    </Box>
    <Typography className="tabular-nums" sx={{ fontWeight: 800, fontSize: '1.7rem', lineHeight: 1, letterSpacing: '-0.03em' }}>
      {value.toLocaleString()}
    </Typography>
  </Box>
);

export const EvaluatorAdminDashboard: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [feedbackRecords, setFeedbackRecords] = useState<FeedbackRecord[]>([]);
  const [sheetRecords, setSheetRecords] = useState<SheetRecord[]>([]);
  const [swapRequests, setSwapRequests] = useState<Array<Record<string, unknown>>>([]);
  const [recheckRecords, setRecheckRecords] = useState<RecheckRecord[]>([]);

  const [rangeKey, setRangeKey] = useState<DateRangeKey>(DEFAULT_RANGE);
  const [customDate, setCustomDate] = useState(() => toDateInputValue(new Date()));
  const [clientFilter, setClientFilter] = useState(DEFAULT_CLIENT);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [candRes, intRes, evalRes, clientRes, feedbackRes, sheetRes, swapRes, recheckRes] = await Promise.all([
        candidatesApi.list(),
        interviewsApi.list(),
        evaluatorsApi.list(),
        clientsApi.list().catch(() => ({ clients: [] as ClientDto[] })),
        feedbackApi.list(),
        feedbackApi.listSheets(),
        interviewsApi.swapRequests().catch(() => ({ swapRequests: [] as Array<Record<string, unknown>> })),
        feedbackApi.listRechecks().catch(() => ({ rechecks: [] as RecheckRecord[] })),
      ]);
      setCandidates(candRes.candidates || []);
      setInterviews(intRes.interviews || []);
      setEvaluators(evalRes.evaluators || []);
      setClients((clientRes.clients || []).filter((c) => c.active !== false));
      setFeedbackRecords(feedbackRes.feedback || []);
      setSheetRecords(sheetRes.sheets || []);
      setSwapRequests(swapRes.swapRequests || []);
      setRecheckRecords(Array.isArray(recheckRes.rechecks) ? recheckRes.rechecks : []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load dashboard';
      setError(message);
      showToast(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useTeAdminAccountSync(() => {
    void loadDashboard();
  });

  const range = useMemo(
    () => resolveRange(rangeKey, customDate),
    [customDate, rangeKey]
  );

  const clientOptions = useMemo(() => {
    const fromApi = clients.map((c) => ({ id: c.id, name: c.name }));
    if (fromApi.length > 0) {
      return fromApi.sort((a, b) => a.name.localeCompare(b.name));
    }
    const map = new Map<string, string>();
    candidates.forEach((c) => {
      if (c.clientId && c.clientName) map.set(c.clientId, c.clientName);
    });
    interviews.forEach((i) => {
      if (i.clientId && i.clientName) map.set(i.clientId, i.clientName);
    });
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [candidates, clients, interviews]);

  const activeEvaluators = useMemo(
    () => evaluators.filter((e) => e.active !== false && String(e.profileStatus || 'Active') !== 'Inactive'),
    [evaluators]
  );

  // Outstanding queues: date filter must NOT hide older pending items. Client filter still applies.
  const candidatesReadyForAssignment = useMemo(
    () =>
      candidates.filter(
        (c) =>
          (ASSIGNABLE_STATUSES as readonly string[]).includes(c.evaluationStatus)
          && matchesClient(c.clientId, clientFilter)
      ).length,
    [candidates, clientFilter]
  );

  const pendingEvaluations = useMemo(
    () =>
      sheetRecords.filter(
        (sheet) =>
          sheetNeedsReview(sheet)
          && matchesClient(recordClientId(sheet), clientFilter)
      ).length
      + feedbackRecords.filter(
        (fb) =>
          feedbackNeedsReview(fb)
          && matchesClient(recordClientId(fb), clientFilter)
      ).length,
    [clientFilter, feedbackRecords, sheetRecords]
  );

  const pendingSwaps = useMemo(
    () => {
      const fromRequests = swapRequests.filter((r) => {
        if (!/pending/i.test(String(r.status || 'Pending'))) return false;
        return matchesClient(recordClientId(r), clientFilter);
      }).length;
      const fromInterviews = interviews.filter(
        (i) =>
          i.status === 'Swap Requested'
          && matchesClient(i.clientId, clientFilter)
      ).length;
      return fromRequests || fromInterviews;
    },
    [clientFilter, interviews, swapRequests]
  );

  // Date + client filtered working set for in-progress KPI
  const rangedInterviews = useMemo(
    () =>
      interviews.filter(
        (i) =>
          matchesClient(i.clientId, clientFilter)
          && inRange(interviewAnchor(i), range.start, range.end)
      ),
    [clientFilter, interviews, range.end, range.start]
  );

  const evaluationsInProgress = useMemo(
    () => rangedInterviews.filter((i) => i.status === 'In Progress').length,
    [rangedInterviews]
  );

  // Availability always reflects current live status (ignore date + client filters).
  const availableEvaluators = useMemo(
    () => activeEvaluators.filter((e) => e.availabilityStatus === 'Available').length,
    [activeEvaluators]
  );

  const busyEvaluators = useMemo(
    () => activeEvaluators.filter((e) => e.availabilityStatus === 'Busy').length,
    [activeEvaluators]
  );

  const unavailableEvaluators = useMemo(
    () => activeEvaluators.filter((e) => e.availabilityStatus === 'Unavailable').length,
    [activeEvaluators]
  );

  const pendingActions = useMemo(
    () =>
      [
        {
          label: 'Candidates waiting for evaluator assignment',
          count: candidatesReadyForAssignment,
          href: '/candidates',
          icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: 'var(--color-pending-text)',
          soft: 'var(--color-pending-soft)',
        },
        {
          label: 'Evaluations waiting for review and approval',
          count: pendingEvaluations,
          href: '/feedback-review',
          icon: <RateReviewOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: 'var(--color-primary)',
          soft: 'var(--color-primary-soft-bg)',
        },
        {
          label: 'Evaluator switching requests awaiting approval',
          count: pendingSwaps,
          href: '/candidates',
          icon: <SwapHorizOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: 'color-mix(in srgb, #3B82F6 80%, var(--color-text-primary))',
          soft: 'color-mix(in srgb, #3B82F6 12%, var(--color-bg-card))',
        },
      ].filter((item) => item.count > 0),
    [candidatesReadyForAssignment, pendingEvaluations, pendingSwaps]
  );

  const pendingRecheckRows = useMemo(() => {
    const candidateById = new Map(candidates.map((c) => [c.id, c]));
    const interviewById = new Map(interviews.map((i) => [i.id, i]));
    return recheckRecords
      .filter((row) => {
        if (String(row.status || '') !== 'Recheck Pending') return false;
        return matchesClient(recordClientId(row) || String(candidateById.get(String(row.candidateId || ''))?.clientId || ''), clientFilter);
      })
      .map((row) => {
        const candidateId = String(row.candidateId || '');
        const evaluationId = String(row.evaluationId || row.interviewId || '');
        const candidate = candidateById.get(candidateId);
        const interview = interviewById.get(evaluationId);
        const evaluatorName =
          String(row.evaluatorName || '')
          || interview?.evaluatorName
          || candidate?.assignedEvaluatorName
          || '—';
        return {
          id: String(row.id || `${candidateId}-${evaluationId}`),
          candidateId,
          candidateName: String(row.candidateName || candidate?.name || '—'),
          clientName: String(row.clientName || candidate?.clientName || interview?.clientName || '—'),
          evaluatorName,
          recheckDate: String(row.requestedAt || ''),
          status: String(row.status || 'Recheck Pending'),
        };
      })
      .sort((a, b) => Date.parse(b.recheckDate || '') - Date.parse(a.recheckDate || ''));
  }, [candidates, clientFilter, interviews, recheckRecords]);

  const pendingEvaluatorSubmissions = useMemo(() => {
    const rows: PendingSubmissionRow[] = [];
    const sheetsByEval = new Map<string, SheetRecord>();
    sheetRecords.forEach((sheet) => {
      if (!isEvaluatorOwned(sheet)) return;
      const key = String(sheet.evaluationId || sheet.evaluation_id || '');
      if (!key) return;
      const existing = sheetsByEval.get(key);
      if (!existing || Date.parse(String(sheet.updatedAt || sheet.submittedAt || '')) >= Date.parse(String(existing.updatedAt || existing.submittedAt || ''))) {
        sheetsByEval.set(key, sheet);
      }
    });
    const feedbackByEval = new Map<string, FeedbackRecord>();
    feedbackRecords.forEach((feedback) => {
      if (!isEvaluatorOwned(feedback)) return;
      const key = String(feedback.interviewId || feedback.evaluationId || '');
      if (!key) return;
      const existing = feedbackByEval.get(key);
      if (!existing || Date.parse(String(feedback.updatedAt || feedback.submittedAt || '')) >= Date.parse(String(existing.updatedAt || existing.submittedAt || ''))) {
        feedbackByEval.set(key, feedback);
      }
    });

    interviews.forEach((interview) => {
      if (!interview.evaluatorId && !interview.evaluatorName) return;
      if (!matchesClient(interview.clientId, clientFilter)) return;
      if (['Cancelled', 'Draft', 'Evaluation Requested', 'Pending Assignment'].includes(interview.status)) return;

      const sheet = sheetsByEval.get(interview.id);
      const feedback = feedbackByEval.get(interview.id);
      const needsSheet = sheetAwaitingEvaluator(sheet);
      const needsFeedback = feedbackAwaitingEvaluator(feedback);
      if (!needsSheet && !needsFeedback) return;

      const statusAllowsPending =
        (ASSIGNED_PENDING_STATUSES as readonly string[]).includes(interview.status)
        || needsSheet
        || needsFeedback;
      if (!statusAllowsPending) return;

      const evaluatorName = interview.evaluatorName || '—';

      if (needsSheet) {
        const report = String(sheet?.reportStatus || sheet?.status || '');
        const pendingStatus =
          report === 'Correction Required' || report === 'Returned for Correction'
            ? 'Correction Required'
            : sheet?.status === 'Draft' || report === 'Draft'
              ? 'Draft'
              : 'Awaiting Submission';
        rows.push({
          id: `sheet-${interview.id}`,
          candidateId: interview.candidateId,
          candidateName: interview.candidateName,
          evaluatorName,
          submissionType: 'Evaluation Sheet',
          pendingStatus,
          focus: 'sheet',
          entityId: String(sheet?.id || ''),
          evaluationId: interview.id,
        });
      }

      if (needsFeedback) {
        const status = String(feedback?.status || '');
        const pendingStatus =
          status === 'Correction Required' || status === 'Returned for Correction'
            ? 'Correction Required'
            : status === 'Draft' || status === 'Report Pending'
              ? 'Draft'
              : 'Awaiting Submission';
        rows.push({
          id: `feedback-${interview.id}`,
          candidateId: interview.candidateId,
          candidateName: interview.candidateName,
          evaluatorName,
          submissionType: remarkSubmissionType(interview, feedback),
          pendingStatus,
          focus: 'feedback',
          entityId: String(feedback?.id || ''),
          evaluationId: interview.id,
        });
      }
    });

    return rows.sort((a, b) => a.candidateName.localeCompare(b.candidateName));
  }, [clientFilter, feedbackRecords, interviews, sheetRecords]);

  const openRecheckInReview = (recheckId: string) => {
    navigate(`/feedback-review?focus=recheck&id=${encodeURIComponent(recheckId)}`);
  };

  const openPendingSubmissionInReview = (row: PendingSubmissionRow) => {
    const params = new URLSearchParams({
      focus: row.focus,
      evaluationId: row.evaluationId,
    });
    if (row.entityId) params.set('id', row.entityId);
    if (row.pendingStatus === 'Correction Required') {
      params.set('status', 'Returned for Correction');
    } else if (row.entityId) {
      params.set('status', 'Pending Review');
    } else {
      params.set('status', 'All');
    }
    navigate(`/feedback-review?${params.toString()}`);
  };

  const compactTableSx = {
    width: '100%',
    borderCollapse: 'collapse' as const,
    '& th': {
      fontSize: '0.65rem',
      fontWeight: 600,
      letterSpacing: '0.03em',
      textTransform: 'uppercase',
      color: 'var(--color-text-secondary)',
      textAlign: 'left',
      py: 0.65,
      px: 0.75,
      borderBottom: '1px solid color-mix(in srgb, var(--color-border) 55%, transparent)',
      whiteSpace: 'nowrap',
    },
    '& td': {
      fontSize: '0.78rem',
      py: 0.7,
      px: 0.75,
      borderBottom: '1px solid color-mix(in srgb, var(--color-border) 35%, transparent)',
      verticalAlign: 'middle',
    },
    '& tbody tr:last-of-type td': { borderBottom: 'none' },
  } as const;

  const kpis = [
    {
      label: 'Pending Evaluations',
      value: pendingEvaluations,
      icon: <HourglassEmptyOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: 'var(--color-pending-text)',
      accentSoft: 'var(--color-pending-soft)',
      onClick: () => navigate('/feedback-review'),
    },
    {
      label: 'Candidates Ready for Assignment',
      value: candidatesReadyForAssignment,
      icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: 'var(--color-primary)',
      accentSoft: 'var(--color-primary-soft-bg)',
      onClick: () => navigate('/candidates'),
    },
    {
      label: 'Evaluations In Progress',
      value: evaluationsInProgress,
      icon: <PlayArrowOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: 'color-mix(in srgb, #3B82F6 80%, var(--color-text-primary))',
      accentSoft: 'color-mix(in srgb, #3B82F6 12%, var(--color-bg-card))',
      onClick: () => navigate('/interviews'),
    },
    {
      label: 'Available Evaluators',
      value: availableEvaluators,
      icon: <HowToRegOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: 'var(--color-success-text)',
      accentSoft: 'var(--color-success-soft)',
      onClick: () => navigate('/availability'),
    },
  ];

  const availabilityRows = [
    { label: 'Available', value: availableEvaluators, color: 'var(--color-success-text)', soft: 'var(--color-success-soft)' },
    { label: 'Busy', value: busyEvaluators, color: 'color-mix(in srgb, #3B82F6 80%, var(--color-text-primary))', soft: 'color-mix(in srgb, #3B82F6 12%, var(--color-bg-card))' },
    { label: 'Unavailable', value: unavailableEvaluators, color: 'var(--color-text-secondary)', soft: 'var(--color-bg-subtle)' },
  ];

  const filterFieldSx = {
    minWidth: { xs: '100%', sm: 148 },
    maxWidth: { sm: 168 },
    '& .MuiOutlinedInput-root': {
      borderRadius: '10px',
      backgroundColor: 'var(--color-bg-card)',
    },
    '& .MuiInputLabel-root': {
      fontSize: '0.8125rem',
    },
    '& .MuiSelect-select, & .MuiInputBase-input': {
      fontSize: '0.8125rem',
      py: '8.5px',
    },
  } as const;

  const handleRangeKeyChange = (next: DateRangeKey) => {
    setRangeKey(next);
    if (next === 'custom' && !customDate) {
      setCustomDate(toDateInputValue(new Date()));
    }
  };

  const resetFilters = () => {
    setRangeKey(DEFAULT_RANGE);
    setCustomDate(toDateInputValue(new Date()));
    setClientFilter(DEFAULT_CLIENT);
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%' }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: { xs: 'stretch', md: 'flex-start' },
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0, flex: '1 1 220px' }}>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 800,
                fontSize: { xs: '1.35rem', md: '1.55rem' },
                letterSpacing: '-0.03em',
                lineHeight: 1.2,
              }}
            >
              Dashboard
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: { xs: 'flex-start', md: 'flex-end' },
              gap: 1,
              flex: '1 1 280px',
              maxWidth: { md: '100%' },
            }}
          >
            <TextField
              select
              size="small"
              label="Date Range"
              value={rangeKey}
              onChange={(event) => handleRangeKeyChange(event.target.value as DateRangeKey)}
              sx={filterFieldSx}
            >
              <MenuItem value="today">Today</MenuItem>
              <MenuItem value="last7">Last 7 Days</MenuItem>
              <MenuItem value="last30">Last 30 Days</MenuItem>
              <MenuItem value="custom">Custom Date</MenuItem>
            </TextField>

            {rangeKey === 'custom' && (
              <TextField
                size="small"
                type="date"
                label="Date"
                value={customDate}
                onChange={(event) => setCustomDate(event.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ ...filterFieldSx, minWidth: { xs: '100%', sm: 156 }, maxWidth: { sm: 168 } }}
              />
            )}

            <TextField
              select
              size="small"
              label="Client"
              value={clientFilter}
              onChange={(event) => setClientFilter(event.target.value)}
              sx={{ ...filterFieldSx, minWidth: { xs: '100%', sm: 156 }, maxWidth: { sm: 180 } }}
            >
              <MenuItem value="All">All Clients</MenuItem>
              {clientOptions.map((client) => (
                <MenuItem key={client.id} value={client.id}>
                  <ClientName name={client.name} />
                </MenuItem>
              ))}
            </TextField>

            <Tooltip title="Reset filters">
              <IconButton
                size="small"
                aria-label="Reset filters"
                onClick={resetFilters}
                sx={{
                  border: '1px solid var(--color-border-subtle)',
                  borderRadius: '10px',
                  backgroundColor: 'var(--color-bg-card)',
                  color: 'var(--color-text-secondary)',
                  width: 34,
                  height: 34,
                  '&:hover': {
                    backgroundColor: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))',
                    color: 'var(--color-primary)',
                  },
                }}
              >
                <SyncOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Tooltip title="Refresh dashboard">
              <span>
                <IconButton
                  onClick={() => void loadDashboard()}
                  disabled={loading}
                  aria-label="Refresh dashboard"
                  sx={{
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '10px',
                    backgroundColor: 'var(--color-bg-card)',
                  }}
                >
                  {loading ? <CircularProgress size={18} /> : <RefreshOutlinedIcon fontSize="small" />}
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Box>

        {error && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadDashboard()}>
                Retry
              </Button>
            }
            sx={{ borderRadius: '12px' }}
          >
            {error}
          </Alert>
        )}

        {/* KPI Summary */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, minmax(0, 1fr))' },
            gap: 1.5,
          }}
        >
          {loading
            ? Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} variant="rounded" height={108} sx={{ borderRadius: '14px' }} />
              ))
            : kpis.map((kpi) => <KpiCard key={kpi.label} {...kpi} />)}
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
            gap: 1.5,
            alignItems: 'stretch',
          }}
        >
          {/* Evaluator Availability */}
          <Paper elevation={0} sx={cardBaseSx}>
            <SectionTitle
              title="Evaluator Availability"
              subtitle={`${activeEvaluators.length} active evaluators`}
              action={
                <Button
                  size="small"
                  endIcon={<ArrowForwardOutlinedIcon sx={{ fontSize: 16 }} />}
                  onClick={() => navigate('/availability')}
                  sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 700 }}
                >
                  Manage
                </Button>
              }
            />
            {loading ? (
              <Skeleton variant="rounded" height={168} sx={{ borderRadius: '12px' }} />
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {availabilityRows.map((row) => (
                  <Box
                    key={row.label}
                    onClick={() => navigate('/availability')}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        navigate('/availability');
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.25,
                      px: 1.25,
                      py: 1.1,
                      borderRadius: '11px',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor: 'var(--color-bg-subtle)',
                      cursor: 'pointer',
                      transition: 'border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
                      '&:hover': {
                        borderColor: 'color-mix(in srgb, var(--color-primary) 40%, var(--color-border-subtle))',
                        boxShadow: '0 6px 16px color-mix(in srgb, var(--color-primary) 10%, transparent)',
                        transform: 'translateY(-1px)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: row.color, flexShrink: 0 }} />
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.label}</Typography>
                    </Box>
                    <Box
                      sx={{
                        minWidth: 32,
                        height: 28,
                        px: 1,
                        borderRadius: '8px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: row.soft,
                        color: row.color,
                        fontWeight: 700,
                        fontSize: '0.85rem',
                      }}
                      className="tabular-nums"
                    >
                      {row.value}
                    </Box>
                  </Box>
                ))}
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<EventAvailableOutlinedIcon />}
                  onClick={() => navigate('/availability')}
                  sx={{
                    mt: 0.5,
                    borderRadius: '10px',
                    textTransform: 'none',
                    fontWeight: 700,
                    borderColor: 'var(--color-border-subtle)',
                  }}
                >
                  Open Availability Management
                </Button>
              </Box>
            )}
          </Paper>

          {/* Pending Actions */}
          <Paper elevation={0} sx={cardBaseSx}>
            <SectionTitle title="Pending Actions" subtitle="Items that need your attention" />
            {loading ? (
              <Skeleton variant="rounded" height={180} sx={{ borderRadius: '12px' }} />
            ) : pendingActions.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                No pending admin actions right now.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {pendingActions.map((item) => (
                  <Box
                    key={item.label}
                    component="button"
                    type="button"
                    onClick={() => navigate(item.href)}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.25,
                      px: 1.25,
                      py: 1.15,
                      borderRadius: '11px',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor: 'var(--color-bg-card)',
                      textAlign: 'left',
                      font: 'inherit',
                      color: 'inherit',
                      cursor: 'pointer',
                      transition: 'border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
                      '&:hover': {
                        borderColor: 'color-mix(in srgb, var(--color-primary) 45%, var(--color-border-subtle))',
                        boxShadow: '0 6px 16px color-mix(in srgb, var(--color-primary) 10%, transparent)',
                        transform: 'translateY(-1px)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1, minWidth: 0 }}>
                      <Box
                        sx={{
                          width: 32,
                          height: 32,
                          borderRadius: '9px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: item.soft,
                          color: item.accent,
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                          {item.label}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                          {item.count} open
                        </Typography>
                      </Box>
                    </Box>
                    <ArrowForwardOutlinedIcon sx={{ fontSize: 18, color: 'var(--color-text-muted)', flexShrink: 0 }} />
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Box>

        {/* Recheck Requests + Pending Evaluator Submissions */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
            gap: 1.5,
            alignItems: 'stretch',
          }}
        >
          <Paper elevation={0} sx={{ ...cardBaseSx, p: { xs: 1.5, md: 1.75 }, minWidth: 0 }}>
            <SectionTitle
              title="Recheck Requests"
              subtitle={`${pendingRecheckRows.length} pending from Recruiters`}
              action={
                <Button
                  size="small"
                  endIcon={<ArrowForwardOutlinedIcon sx={{ fontSize: 15 }} />}
                  onClick={() => navigate('/feedback-review?focus=recheck&status=Recheck')}
                  sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', minWidth: 0 }}
                >
                  Open
                </Button>
              }
            />
            {loading ? (
              <Skeleton variant="rounded" height={140} sx={{ borderRadius: '10px' }} />
            ) : pendingRecheckRows.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center', fontSize: '0.8rem' }}>
                No pending recheck requests.
              </Typography>
            ) : (
              <Box sx={{ maxHeight: 168, overflowY: 'auto', pr: 0.25 }}>
                <Box component="table" sx={compactTableSx}>
                  <Box component="thead">
                    <Box component="tr">
                      <Box component="th">Candidate</Box>
                      <Box component="th">Client</Box>
                      <Box component="th">Evaluator</Box>
                      <Box component="th">Date</Box>
                      <Box component="th">Status</Box>
                      <Box component="th" sx={{ textAlign: 'right !important' }}> </Box>
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {pendingRecheckRows.map((row) => (
                      <Box component="tr" key={row.id}>
                        <Box component="td">
                          <Typography sx={{ fontWeight: 600, fontSize: '0.78rem', lineHeight: 1.25 }}>
                            {row.candidateName}
                          </Typography>
                        </Box>
                        <Box component="td">
                          <Typography sx={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                            <ClientName name={row.clientName} />
                          </Typography>
                        </Box>
                        <Box component="td">
                          <Typography sx={{ fontSize: '0.75rem' }}>{row.evaluatorName}</Typography>
                        </Box>
                        <Box component="td">
                          <Typography sx={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                            {row.recheckDate ? formatDateOnly(row.recheckDate) : '—'}
                          </Typography>
                        </Box>
                        <Box component="td">
                          <StatusBadge status={row.status} />
                        </Box>
                        <Box component="td" sx={{ textAlign: 'right' }}>
                          <Tooltip title="View in Evaluation Review & Approval">
                            <IconButton
                              size="small"
                              aria-label={`View recheck for ${row.candidateName}`}
                              onClick={() => openRecheckInReview(row.id)}
                              sx={{
                                width: 26,
                                height: 26,
                                borderRadius: '6px',
                                border: '1px solid var(--color-border-subtle)',
                                color: 'var(--color-text-secondary)',
                              }}
                            >
                              <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            )}
          </Paper>

          <Paper elevation={0} sx={{ ...cardBaseSx, p: { xs: 1.5, md: 1.75 }, minWidth: 0 }}>
            <SectionTitle
              title="Pending Evaluator Submissions"
              subtitle={`${pendingEvaluatorSubmissions.length} awaiting evaluator`}
              action={
                <Button
                  size="small"
                  endIcon={<ArrowForwardOutlinedIcon sx={{ fontSize: 15 }} />}
                  onClick={() => navigate('/feedback-review')}
                  sx={{ flexShrink: 0, textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', minWidth: 0 }}
                >
                  Open
                </Button>
              }
            />
            {loading ? (
              <Skeleton variant="rounded" height={140} sx={{ borderRadius: '10px' }} />
            ) : pendingEvaluatorSubmissions.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center', fontSize: '0.8rem' }}>
                No pending evaluator submissions.
              </Typography>
            ) : (
              <Box sx={{ maxHeight: 168, overflowY: 'auto', pr: 0.25 }}>
                <Box component="table" sx={compactTableSx}>
                  <Box component="thead">
                    <Box component="tr">
                      <Box component="th">Candidate</Box>
                      <Box component="th">Evaluator</Box>
                      <Box component="th">Type</Box>
                      <Box component="th">Status</Box>
                      <Box component="th" sx={{ textAlign: 'right !important' }}> </Box>
                    </Box>
                  </Box>
                  <Box component="tbody">
                    {pendingEvaluatorSubmissions.map((row) => (
                      <Box component="tr" key={row.id}>
                        <Box component="td">
                          <Typography sx={{ fontWeight: 600, fontSize: '0.78rem', lineHeight: 1.25 }}>
                            {row.candidateName}
                          </Typography>
                        </Box>
                        <Box component="td">
                          <Typography sx={{ fontSize: '0.75rem' }}>{row.evaluatorName}</Typography>
                        </Box>
                        <Box component="td">
                          <Typography sx={{ fontSize: '0.72rem', color: 'var(--color-text-secondary)', fontWeight: 500 }}>
                            {row.submissionType}
                          </Typography>
                        </Box>
                        <Box component="td">
                          <StatusBadge status={row.pendingStatus} />
                        </Box>
                        <Box component="td" sx={{ textAlign: 'right' }}>
                          <Tooltip title="View in Evaluation Review & Approval">
                            <IconButton
                              size="small"
                              aria-label={`View pending submission for ${row.candidateName}`}
                              onClick={() => openPendingSubmissionInReview(row)}
                              sx={{
                                width: 26,
                                height: 26,
                                borderRadius: '6px',
                                border: '1px solid var(--color-border-subtle)',
                                color: 'var(--color-text-secondary)',
                              }}
                            >
                              <VisibilityOutlinedIcon sx={{ fontSize: 15 }} />
                            </IconButton>
                          </Tooltip>
                        </Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            )}
          </Paper>
        </Box>
      </Box>
    </PageTransition>
  );
};

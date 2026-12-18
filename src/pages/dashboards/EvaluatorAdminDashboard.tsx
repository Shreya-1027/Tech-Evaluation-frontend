import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Skeleton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { useNavigate } from 'react-router-dom';
import { ClientName } from '../../components/ClientName';
import { PageTransition } from '../../components/PageTransition';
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
import { formatDateTime } from '../../utils/formatters';

type FeedbackRecord = Record<string, unknown>;
type SheetRecord = Record<string, unknown>;
type DateRangeKey = 'today' | 'last7' | 'last30' | 'month' | 'custom';

const ASSIGNABLE_STATUSES = ['Draft', 'Evaluation Requested', 'Pending Assignment'] as const;
const ASSIGNED_INTERVIEW_STATUSES = ['Assigned', 'Scheduled', 'Upcoming', 'Rescheduled'] as const;
const DEFAULT_RANGE: DateRangeKey = 'last7';
const DEFAULT_CLIENT = 'All';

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

function resolveRange(key: DateRangeKey, customFrom: string, customTo: string): { start: Date; end: Date; label: string } {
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
  if (key === 'month') {
    return {
      start: startOfDay(new Date(now.getFullYear(), now.getMonth(), 1)),
      end: endOfDay(now),
      label: 'This Month',
    };
  }
  const from = customFrom ? startOfDay(new Date(customFrom)) : startOfDay(now);
  const to = customTo ? endOfDay(new Date(customTo)) : endOfDay(now);
  return { start: from, end: to, label: 'Custom' };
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
  p: { xs: 1.5, md: 1.75 },
  border: '1px solid #E6EDF5',
  borderRadius: '14px',
  background: '#fff',
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.04)',
  transition: 'border-color 180ms ease, box-shadow 180ms ease',
} as const;

const interactiveCardSx = {
  ...cardBaseSx,
  cursor: 'pointer',
  '&:hover': {
    borderColor: '#C9D8F5',
    boxShadow: '0 10px 28px rgba(37, 99, 235, 0.08)',
  },
  '&:focus-visible': {
    outline: '2px solid rgba(37, 99, 235, 0.4)',
    outlineOffset: 2,
  },
} as const;

const microLabelSx = {
  fontSize: '0.68rem',
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  color: '#94A3B8',
  mb: 0.6,
} as const;

const SectionTitle: React.FC<{ title: string; subtitle?: string; action?: React.ReactNode }> = ({
  title,
  subtitle,
  action,
}) => (
  <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontWeight: 800, fontSize: '0.95rem', letterSpacing: '-0.02em', lineHeight: 1.2, color: '#0F172A' }}>
        {title}
      </Typography>
      {subtitle && (
        <Typography sx={{ color: '#94A3B8', display: 'block', mt: 0.35, fontSize: '0.75rem', fontWeight: 600 }}>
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
        sx={{
          color: '#64748B',
          fontWeight: 700,
          fontSize: '0.75rem',
          lineHeight: 1.35,
          letterSpacing: '-0.01em',
        }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          width: 32,
          height: 32,
          borderRadius: '10px',
          display: 'grid',
          placeItems: 'center',
          background: accentSoft,
          color: accent,
          flexShrink: 0,
          boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.04)',
        }}
      >
        {icon}
      </Box>
    </Box>
    <Typography className="tabular-nums" sx={{ fontWeight: 800, fontSize: '1.55rem', lineHeight: 1, letterSpacing: '-0.03em', color: '#0F172A' }}>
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

  const [rangeKey, setRangeKey] = useState<DateRangeKey>(DEFAULT_RANGE);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [clientFilter, setClientFilter] = useState(DEFAULT_CLIENT);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [candRes, intRes, evalRes, clientRes, feedbackRes, sheetRes, swapRes] = await Promise.all([
        candidatesApi.list(),
        interviewsApi.list(),
        evaluatorsApi.list(),
        clientsApi.list().catch(() => ({ clients: [] as ClientDto[] })),
        feedbackApi.list(),
        feedbackApi.listSheets(),
        interviewsApi.swapRequests().catch(() => ({ swapRequests: [] as Array<Record<string, unknown>> })),
      ]);
      setCandidates(candRes.candidates || []);
      setInterviews(intRes.interviews || []);
      setEvaluators(evalRes.evaluators || []);
      setClients((clientRes.clients || []).filter((c) => c.active !== false));
      setFeedbackRecords(feedbackRes.feedback || []);
      setSheetRecords(sheetRes.sheets || []);
      setSwapRequests(swapRes.swapRequests || []);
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
    () => resolveRange(rangeKey, customFrom, customTo),
    [customFrom, customTo, rangeKey]
  );

  const filtersDirty = useMemo(
    () =>
      rangeKey !== DEFAULT_RANGE
      || clientFilter !== DEFAULT_CLIENT
      || Boolean(customFrom)
      || Boolean(customTo),
    [clientFilter, customFrom, customTo, rangeKey]
  );

  const resetFilters = () => {
    setRangeKey(DEFAULT_RANGE);
    setCustomFrom('');
    setCustomTo('');
    setClientFilter(DEFAULT_CLIENT);
  };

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

  // Date + client filtered working set for overview / in-progress KPI / activity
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

  const overview = useMemo(() => {
    const pending = candidatesReadyForAssignment;
    const assigned = rangedInterviews.filter((i) =>
      (ASSIGNED_INTERVIEW_STATUSES as readonly string[]).includes(i.status)
    ).length;
    const inProgress = evaluationsInProgress;
    const completed = rangedInterviews.filter((i) => i.status === 'Completed').length;
    const total = pending + assigned + inProgress + completed;
    const rows = [
      { key: 'Pending', value: pending, color: '#D97706', soft: '#FEF3C7' },
      { key: 'Assigned', value: assigned, color: '#4068F0', soft: '#E8EEFF' },
      { key: 'In Progress', value: inProgress, color: '#5C82FF', soft: '#EEF2FF' },
      { key: 'Completed', value: completed, color: '#128A42', soft: '#E6F8ED' },
    ];
    return {
      total,
      rows: rows.map((row) => ({
        ...row,
        pct: total > 0 ? Math.round((row.value / total) * 100) : 0,
      })),
    };
  }, [candidatesReadyForAssignment, evaluationsInProgress, rangedInterviews]);

  const pendingActions = useMemo(
    () =>
      [
        {
          label: 'Candidates waiting for evaluator assignment',
          count: candidatesReadyForAssignment,
          href: '/matching',
          icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: '#D97706',
          soft: '#FEF3C7',
        },
        {
          label: 'Evaluations waiting for review and approval',
          count: pendingEvaluations,
          href: '/feedback-review',
          icon: <RateReviewOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: '#4068F0',
          soft: '#E8EEFF',
        },
        {
          label: 'Evaluator switching requests awaiting approval',
          count: pendingSwaps,
          href: '/interviews',
          icon: <SwapHorizOutlinedIcon sx={{ fontSize: 18 }} />,
          accent: '#5C82FF',
          soft: '#EEF2FF',
        },
      ].filter((item) => item.count > 0),
    [candidatesReadyForAssignment, pendingEvaluations, pendingSwaps]
  );

  const recentActivity = useMemo(() => {
    type Activity = { id: string; title: string; detail: string; at: string; href: string; icon: React.ReactNode };
    const rows: Activity[] = [];

    rangedInterviews.forEach((i) => {
      if (i.evaluatorId && i.evaluatorName && (i.requestedAt || i.scheduledStart)) {
        rows.push({
          id: `assign-${i.id}`,
          title: 'Evaluator assigned',
          detail: `${i.candidateName} · ${i.evaluatorName}`,
          at: i.requestedAt || i.scheduledStart || '',
          href: '/matching',
          icon: <AssignmentIndOutlinedIcon sx={{ fontSize: 16 }} />,
        });
      }
      if (i.status === 'Completed' && i.completedAt) {
        rows.push({
          id: `complete-${i.id}`,
          title: 'Evaluation completed',
          detail: `${i.candidateName}${i.evaluatorName ? ` · ${i.evaluatorName}` : ''}`,
          at: i.completedAt,
          href: '/interviews',
          icon: <CheckCircleOutlineIcon sx={{ fontSize: 16 }} />,
        });
      }
    });

    sheetRecords.forEach((sheet) => {
      if (!matchesClient(recordClientId(sheet), clientFilter)) return;
      const status = String(sheet.status || sheet.reportStatus || '');
      const at = String(sheet.updatedAt || sheet.submittedAt || sheet.approvedAt || '');
      if (!at || !inRange(at, range.start, range.end)) return;
      if (/approv/i.test(status)) {
        rows.push({
          id: `sheet-approve-${String(sheet.id || sheet.evaluationId || at)}`,
          title: 'Evaluation approved',
          detail: `${String(sheet.candidateName || 'Candidate')}${sheet.evaluatorName ? ` · ${String(sheet.evaluatorName)}` : ''}`,
          at,
          href: '/feedback-review',
          icon: <RateReviewOutlinedIcon sx={{ fontSize: 16 }} />,
        });
      }
    });

    feedbackRecords.forEach((fb) => {
      if (!matchesClient(recordClientId(fb), clientFilter)) return;
      const status = String(fb.status || '');
      const at = String(fb.updatedAt || fb.submittedAt || '');
      if (!at || !inRange(at, range.start, range.end) || !/approv/i.test(status)) return;
      rows.push({
        id: `fb-approve-${String(fb.id || at)}`,
        title: 'Feedback approved',
        detail: `${String(fb.candidateName || 'Candidate')}${fb.evaluatorName ? ` · ${String(fb.evaluatorName)}` : ''}`,
        at,
        href: '/feedback-review',
        icon: <RateReviewOutlinedIcon sx={{ fontSize: 16 }} />,
      });
    });

    return rows
      .filter((row) => Number.isFinite(Date.parse(row.at)))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, 6);
  }, [clientFilter, feedbackRecords, range.end, range.start, rangedInterviews, sheetRecords]);

  const kpis = [
    {
      label: 'Pending Evaluations',
      value: pendingEvaluations,
      icon: <HourglassEmptyOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: '#D97706',
      accentSoft: '#FEF3C7',
      onClick: () => navigate('/feedback-review'),
    },
    {
      label: 'Candidates Ready for Assignment',
      value: candidatesReadyForAssignment,
      icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: '#4068F0',
      accentSoft: '#E8EEFF',
      onClick: () => navigate('/matching'),
    },
    {
      label: 'Evaluations In Progress',
      value: evaluationsInProgress,
      icon: <PlayArrowOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: '#4068F0',
      accentSoft: '#EEF2FF',
      onClick: () => navigate('/interviews'),
    },
    {
      label: 'Available Evaluators',
      value: availableEvaluators,
      icon: <HowToRegOutlinedIcon sx={{ fontSize: 18 }} />,
      accent: '#128A42',
      accentSoft: '#E6F8ED',
      onClick: () => navigate('/availability'),
    },
  ];

  const availabilityRows = [
    { label: 'Available', value: availableEvaluators, color: '#128A42', soft: '#E6F8ED', fill: 'linear-gradient(180deg, #F7FDF9 0%, #E6F8ED 100%)', dot: '#22C55E' },
    { label: 'Busy', value: busyEvaluators, color: '#E11D48', soft: '#FDECEC', fill: 'linear-gradient(180deg, #FFF8F8 0%, #FDECEC 100%)', dot: '#EF4444' },
    { label: 'Unavailable', value: unavailableEvaluators, color: '#64748B', soft: '#F4F6F9', fill: 'linear-gradient(180deg, #FFFFFF 0%, #F4F6F9 100%)', dot: '#94A3B8' },
  ];

  const filterFieldSx = {
    minWidth: { xs: '100%', sm: 168 },
  } as const;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, width: '100%' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto' },
            alignItems: 'center',
            gap: 1.5,
            px: { xs: 1.5, md: 2 },
            py: 1.25,
            borderRadius: '22px',
            border: '1px solid #E3ECF8',
            backgroundColor: '#E7EEFE',
            backgroundImage: 'linear-gradient(100deg, rgba(247,249,255,0.88) 0%, rgba(231,238,254,0.42) 58%, rgba(197,214,252,0.28) 100%), var(--color-bg-app-mesh)',
            backgroundRepeat: 'no-repeat',
            backgroundSize: 'cover',
            backgroundPosition: 'right center',
            boxShadow: '0 10px 30px rgba(37, 99, 235, 0.06)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
            <Box
              sx={{
                width: 36,
                height: 36,
                flex: '0 0 auto',
                borderRadius: '12px',
                display: 'grid',
                placeItems: 'center',
                color: '#4068F0',
                backgroundColor: '#E8EEFF',
                boxShadow: 'inset 0 0 0 1px rgba(37, 99, 235, 0.08)',
              }}
            >
              <DashboardOutlinedIcon sx={{ fontSize: 20 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ ...microLabelSx, mb: 0.25, color: '#64748B' }}>
                Technical Evaluator Admin
              </Typography>
              <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.03em', lineHeight: 1.2, color: '#0F172A' }}>
                Technical Evaluator Admin Dashboard
              </Typography>
            </Box>
          </Box>
          <Tooltip title="Refresh dashboard">
            <span>
              <IconButton
                onClick={() => void loadDashboard()}
                disabled={loading}
                aria-label="Refresh dashboard"
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: '10px',
                  color: '#64748B',
                  border: '1px solid #E6EDF5',
                  backgroundColor: '#fff',
                  '&:hover': { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' },
                }}
              >
                {loading ? <CircularProgress size={16} /> : <RefreshOutlinedIcon sx={{ fontSize: 18 }} />}
              </IconButton>
            </span>
          </Tooltip>
        </Box>

        {error && (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void loadDashboard()}>
                Retry
              </Button>
            }
            sx={{ borderRadius: '12px', border: '1px solid #FECACA' }}
          >
            {error}
          </Alert>
        )}

        {/* Filters — Date Range + Client only */}
        <Paper
          elevation={0}
          sx={{
            ...cardBaseSx,
            p: { xs: 1.25, md: 1.5 },
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: 1.25,
            '& .MuiOutlinedInput-root': {
              height: 42,
              borderRadius: '12px',
              backgroundColor: '#F8FAFC',
              transition: 'background-color 140ms ease, box-shadow 140ms ease',
            },
            '& .MuiOutlinedInput-input': { fontWeight: 600, color: '#0F172A' },
            '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E6EDF5' },
            '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': { borderColor: '#CBD5E1' },
            '& .MuiOutlinedInput-root.Mui-focused': {
              backgroundColor: '#fff',
              boxShadow: '0 0 0 3px rgba(37, 99, 235, 0.12)',
            },
            '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: '#4068F0',
              borderWidth: '1.5px',
            },
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', ...filterFieldSx }}>
            <Typography sx={microLabelSx}>Date Range</Typography>
            <TextField
              select
              size="small"
              hiddenLabel
              value={rangeKey}
              onChange={(event) => setRangeKey(event.target.value as DateRangeKey)}
            >
              <MenuItem value="today">Today</MenuItem>
              <MenuItem value="last7">Last 7 Days</MenuItem>
              <MenuItem value="last30">Last 30 Days</MenuItem>
              <MenuItem value="month">This Month</MenuItem>
              <MenuItem value="custom">Custom Date Range</MenuItem>
            </TextField>
          </Box>

          {rangeKey === 'custom' && (
            <>
              <Box sx={{ display: 'flex', flexDirection: 'column', ...filterFieldSx }}>
                <Typography sx={microLabelSx}>From</Typography>
                <TextField
                  size="small"
                  type="date"
                  hiddenLabel
                  value={customFrom}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Box>
              <Box sx={{ display: 'flex', flexDirection: 'column', ...filterFieldSx }}>
                <Typography sx={microLabelSx}>To</Typography>
                <TextField
                  size="small"
                  type="date"
                  hiddenLabel
                  value={customTo}
                  onChange={(event) => setCustomTo(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
              </Box>
            </>
          )}

          <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: { xs: '100%', sm: 220 }, flex: '1 1 220px' }}>
            <Typography sx={microLabelSx}>Client</Typography>
            <TextField
              select
              size="small"
              hiddenLabel
              value={clientFilter}
              onChange={(event) => setClientFilter(event.target.value)}
            >
              <MenuItem value="All">All Clients</MenuItem>
              {clientOptions.map((client) => (
                <MenuItem key={client.id} value={client.id}>
                  <ClientName name={client.name} />
                </MenuItem>
              ))}
            </TextField>
          </Box>

          <Typography
            sx={{ color: '#475569', flex: '1 1 160px', minWidth: 140, mb: '11px', fontSize: '0.8rem', fontWeight: 600 }}
          >
            Showing {range.label}
            {clientFilter !== DEFAULT_CLIENT
              ? ` · ${clientOptions.find((c) => c.id === clientFilter)?.name || 'Selected client'}`
              : ''}
          </Typography>
        </Paper>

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
            gridTemplateColumns: { xs: '1fr', lg: '1.35fr 1fr' },
            gap: 1.5,
            alignItems: 'stretch',
          }}
        >
          {/* Evaluation Overview */}
          <Paper elevation={0} sx={cardBaseSx}>
            <SectionTitle
              title="Evaluation Overview"
              subtitle={`Pipeline for ${range.label}${clientFilter !== DEFAULT_CLIENT ? ' · filtered client' : ''}`}
            />
            {loading ? (
              <Skeleton variant="rounded" height={168} sx={{ borderRadius: '12px' }} />
            ) : overview.total === 0 ? (
              <Typography sx={{ py: 3, textAlign: 'center', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
                No evaluation pipeline data yet.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.35 }}>
                {overview.rows.map((row) => (
                  <Box key={row.key}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, mb: 0.55 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>{row.key}</Typography>
                      <Typography className="tabular-nums" sx={{ color: '#64748B', fontWeight: 600, fontSize: '0.75rem' }}>
                        {row.value} · {row.pct}%
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={row.pct}
                      sx={{
                        height: 8,
                        borderRadius: 999,
                        color: row.color,
                        backgroundColor: row.soft,
                        '& .MuiLinearProgress-bar': {
                          borderRadius: 999,
                          backgroundImage: 'none',
                          backgroundColor: row.color,
                        },
                      }}
                    />
                  </Box>
                ))}
              </Box>
            )}
          </Paper>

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
                  sx={{
                    flexShrink: 0,
                    textTransform: 'none',
                    fontWeight: 700,
                    height: 30,
                    borderRadius: '8px',
                    color: '#4068F0',
                    '&:hover': { backgroundColor: '#EEF2FF' },
                  }}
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
                      py: 1,
                      borderRadius: '12px',
                      border: '1px solid #E6EDF5',
                      background: row.fill,
                      cursor: 'pointer',
                      transition: 'border-color 180ms ease, box-shadow 180ms ease',
                      '&:hover': {
                        borderColor: '#C9D8F5',
                        boxShadow: '0 8px 18px rgba(37, 99, 235, 0.06)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: row.dot, boxShadow: `0 0 0 3px ${row.soft}`, flexShrink: 0 }} />
                      <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>{row.label}</Typography>
                    </Box>
                    <Box
                      sx={{
                        minWidth: 28,
                        height: 24,
                        px: 0.9,
                        borderRadius: '999px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#fff',
                        color: row.color,
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.06)',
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
                    height: 36,
                    borderRadius: '12px',
                    textTransform: 'none',
                    fontWeight: 700,
                    color: '#4068F0',
                    borderColor: '#E6EDF5',
                    backgroundColor: '#fff',
                    '&:hover': { borderColor: '#C9D8F5', backgroundColor: '#F8FBFF' },
                  }}
                >
                  Open Availability Management
                </Button>
              </Box>
            )}
          </Paper>
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: '1.1fr 1fr' },
            gap: 1.5,
            alignItems: 'stretch',
          }}
        >
          {/* Pending Actions */}
          <Paper elevation={0} sx={cardBaseSx}>
            <SectionTitle title="Pending Actions" subtitle="Items that need your attention" />
            {loading ? (
              <Skeleton variant="rounded" height={180} sx={{ borderRadius: '12px' }} />
            ) : pendingActions.length === 0 ? (
              <Typography sx={{ py: 3, textAlign: 'center', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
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
                      py: 1,
                      borderRadius: '12px',
                      border: '1px solid #E6EDF5',
                      backgroundColor: '#fff',
                      textAlign: 'left',
                      font: 'inherit',
                      color: 'inherit',
                      cursor: 'pointer',
                      transition: 'border-color 180ms ease, box-shadow 180ms ease, background-color 180ms ease',
                      '&:hover': {
                        borderColor: '#C9D8F5',
                        backgroundColor: '#F8FBFF',
                        boxShadow: '0 8px 18px rgba(37, 99, 235, 0.06)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1, minWidth: 0 }}>
                      <Box
                        sx={{
                          width: 32,
                          height: 32,
                          borderRadius: '10px',
                          display: 'grid',
                          placeItems: 'center',
                          background: item.soft,
                          color: item.accent,
                          flexShrink: 0,
                          boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.04)',
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', lineHeight: 1.3, color: '#0F172A' }}>
                          {item.label}
                        </Typography>
                        <Typography sx={{ color: '#94A3B8', fontSize: '0.75rem', fontWeight: 600 }}>
                          {item.count} open
                        </Typography>
                      </Box>
                    </Box>
                    <ArrowForwardOutlinedIcon sx={{ fontSize: 18, color: '#94A3B8', flexShrink: 0 }} />
                  </Box>
                ))}
              </Box>
            )}
          </Paper>

          {/* Recent Activity */}
          <Paper elevation={0} sx={cardBaseSx}>
            <SectionTitle title="Recent Activity" subtitle="Assignments, completions, and approvals" />
            {loading ? (
              <Skeleton variant="rounded" height={180} sx={{ borderRadius: '12px' }} />
            ) : recentActivity.length === 0 ? (
              <Typography sx={{ py: 3, textAlign: 'center', color: '#94A3B8', fontSize: '0.82rem', fontWeight: 600 }}>
                No recent activity to show.
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                {recentActivity.map((item, index) => (
                  <Box
                    key={item.id}
                    component="button"
                    type="button"
                    onClick={() => navigate(item.href)}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1.1,
                      px: 0.5,
                      py: 1.1,
                      border: 'none',
                      borderTop: index === 0 ? 'none' : '1px solid #EEF2F6',
                      background: 'transparent',
                      textAlign: 'left',
                      font: 'inherit',
                      color: 'inherit',
                      cursor: 'pointer',
                      borderRadius: '10px',
                      transition: 'background-color 160ms ease',
                      '&:hover': {
                        backgroundColor: '#F8FBFF',
                      },
                    }}
                  >
                    <Box
                      sx={{
                        width: 28,
                        height: 28,
                        borderRadius: '8px',
                        display: 'grid',
                        placeItems: 'center',
                        backgroundColor: '#EEF2FF',
                        color: '#4068F0',
                        flexShrink: 0,
                        mt: 0.15,
                      }}
                    >
                      {item.icon}
                    </Box>
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: '0.82rem', lineHeight: 1.3, color: '#0F172A' }}>
                        {item.title}
                      </Typography>
                      <Typography sx={{ color: '#64748B', display: 'block', fontSize: '0.75rem', fontWeight: 600 }} noWrap>
                        {item.detail}
                      </Typography>
                    </Box>
                    <Typography
                      className="tabular-nums"
                      sx={{ color: '#94A3B8', whiteSpace: 'nowrap', flexShrink: 0, mt: 0.2, fontSize: '0.72rem', fontWeight: 600 }}
                    >
                      {formatDateTime(item.at)}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Box>
      </Box>
    </PageTransition>
  );
};

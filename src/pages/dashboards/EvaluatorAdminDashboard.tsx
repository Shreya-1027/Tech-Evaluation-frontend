import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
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
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import VideoCameraFrontOutlinedIcon from '@mui/icons-material/VideoCameraFrontOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import TrendingDownOutlinedIcon from '@mui/icons-material/TrendingDownOutlined';
import TrendingFlatOutlinedIcon from '@mui/icons-material/TrendingFlatOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import PlayArrowOutlinedIcon from '@mui/icons-material/PlayArrowOutlined';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { useToast } from '../../context/ToastContext';
import { useAppTheme } from '../../context/ThemeContext';
import {
  adminApi,
  candidatesApi,
  evaluatorsApi,
  feedbackApi,
  interviewsApi,
  reportApi,
} from '../../services/apiClient';
import { CandidateDto, EvaluatorProfileDto, InterviewDto } from '../../types';
import { formatDateTime } from '../../utils/formatters';

type DateRangeKey = 'today' | 'week' | 'month' | 'custom';

type FeedbackRecord = Record<string, unknown>;
type SheetRecord = Record<string, unknown>;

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
  if (key === 'week') {
    const start = startOfDay(now);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return { start, end: endOfDay(now), label: 'This Week' };
  }
  if (key === 'month') {
    const start = startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
    return { start, end: endOfDay(now), label: 'This Month' };
  }
  const from = customFrom ? startOfDay(new Date(customFrom)) : startOfDay(new Date(now.getFullYear(), now.getMonth(), 1));
  const to = customTo ? endOfDay(new Date(customTo)) : endOfDay(now);
  return { start: from, end: to, label: 'Custom' };
}

function priorWindow(start: Date, end: Date): { start: Date; end: Date } {
  const ms = Math.max(end.getTime() - start.getTime(), 24 * 60 * 60 * 1000);
  return { start: new Date(start.getTime() - ms), end: new Date(start.getTime() - 1) };
}

function inRange(iso: string | null | undefined, start: Date, end: Date): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= start.getTime() && t <= end.getTime();
}

function interviewAnchor(i: InterviewDto): string | null {
  return i.scheduledStart || i.completedAt || i.requestedAt || null;
}

function sheetStatusBucket(sheet: SheetRecord): 'Approved' | 'Pending' | 'Returned' | 'Forwarded' | 'Other' {
  const report = String(sheet.reportStatus || '');
  const status = String(sheet.status || '');
  if (/forward/i.test(report) || sheet.forwardedAt) return 'Forwarded';
  if (/correct|return|additional/i.test(report) || /correct/i.test(status)) return 'Returned';
  if (/approv/i.test(report) || status === 'Approved') return 'Approved';
  if (['Submitted', 'Draft', 'Under Review', ''].includes(status) || /submit|review|pending/i.test(report)) return 'Pending';
  return 'Other';
}

function deltaPct(current: number, previous: number): number | null {
  if (previous <= 0 && current <= 0) return 0;
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

const CHART_COLORS = ['var(--color-primary)', 'var(--color-success-text)', 'var(--color-pending-text)', 'var(--color-error-text)', 'var(--color-text-muted)'];

const panelSx = {
  p: { xs: 1.75, md: 2.25 },
  border: '1px solid var(--color-border-subtle)',
  borderRadius: '16px',
  background: 'var(--color-bg-card)',
  boxShadow: 'var(--color-glass-shadow)',
  height: '100%',
};

const KpiTile: React.FC<{
  label: string;
  value: number;
  icon: React.ReactNode;
  tone?: 'default' | 'success' | 'pending' | 'error';
  delta?: number | null;
  onClick?: () => void;
}> = ({ label, value, icon, tone = 'default', delta, onClick }) => {
  const toneMap = {
    default: { bg: 'var(--color-primary-soft-bg)', fg: 'var(--color-primary)', border: 'var(--color-primary-soft-border)' },
    success: { bg: 'var(--color-success-soft)', fg: 'var(--color-success-text)', border: 'var(--color-success-border)' },
    pending: { bg: 'var(--color-pending-soft)', fg: 'var(--color-pending-text)', border: 'var(--color-pending-border)' },
    error: { bg: 'var(--color-error-soft)', fg: 'var(--color-error-text)', border: 'var(--color-error-border)' },
  }[tone];

  const TrendIcon = delta == null ? null : delta > 0 ? TrendingUpOutlinedIcon : delta < 0 ? TrendingDownOutlinedIcon : TrendingFlatOutlinedIcon;
  const trendColor = delta == null ? undefined : delta > 0 ? 'var(--color-success-text)' : delta < 0 ? 'var(--color-error-text)' : 'var(--color-text-muted)';

  return (
    <Box
      onClick={onClick}
      sx={{
        px: 1.75,
        py: 1.5,
        borderRadius: '10px',
        border: '1px solid var(--color-border-subtle)',
        backgroundColor: 'var(--color-bg-subtle)',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'border-color 140ms ease, background-color 140ms ease',
        '&:hover': onClick ? { borderColor: 'var(--color-border)', backgroundColor: 'var(--color-bg-hover)' } : undefined,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1, mb: 0.75 }}>
        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 600, lineHeight: 1.3 }}>
          {label}
        </Typography>
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: '7px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: toneMap.bg,
            border: `1px solid ${toneMap.border}`,
            color: toneMap.fg,
            flexShrink: 0,
          }}
        >
          {icon}
        </Box>
      </Box>
      <Typography className="tabular-nums" sx={{ fontWeight: 700, fontSize: '1.35rem', lineHeight: 1.15, color: 'var(--color-text-primary)' }}>
        {value.toLocaleString()}
      </Typography>
      {TrendIcon && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.35, mt: 0.5, color: trendColor }}>
          <TrendIcon sx={{ fontSize: 14 }} />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            {delta == null ? 'n/a vs prior' : `${delta > 0 ? '+' : ''}${delta}% vs prior`}
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export const EvaluatorAdminDashboard: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { tokens } = useAppTheme();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rangeKey, setRangeKey] = useState<DateRangeKey>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [dashboardMeta, setDashboardMeta] = useState<{
    evaluatorOverview: Record<string, number>;
    interviewOverview: Record<string, number>;
    matchingOverview: Record<string, number>;
  } | null>(null);
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [feedbackRecords, setFeedbackRecords] = useState<FeedbackRecord[]>([]);
  const [sheetRecords, setSheetRecords] = useState<SheetRecord[]>([]);
  const [swapRequests, setSwapRequests] = useState<Array<Record<string, unknown>>>([]);
  const [forwardableReports, setForwardableReports] = useState<Array<Record<string, unknown>>>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, candRes, intRes, evalRes, feedbackRes, sheetRes, swapRes, reportRes] = await Promise.all([
        adminApi.getDashboard(),
        candidatesApi.list(),
        interviewsApi.list(),
        evaluatorsApi.list(),
        feedbackApi.list(),
        feedbackApi.listSheets(),
        interviewsApi.swapRequests().catch(() => ({ swapRequests: [] as Array<Record<string, unknown>> })),
        reportApi.forwardable().catch(() => ({ reports: [] as Array<Record<string, unknown>> })),
      ]);
      setDashboardMeta(dashRes);
      setCandidates(candRes.candidates || []);
      setInterviews(intRes.interviews || []);
      setEvaluators(evalRes.evaluators || []);
      setFeedbackRecords(feedbackRes.feedback || []);
      setSheetRecords(sheetRes.sheets || []);
      setSwapRequests(swapRes.swapRequests || []);
      setForwardableReports(reportRes.reports || []);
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

  const range = useMemo(() => resolveRange(rangeKey, customFrom, customTo), [rangeKey, customFrom, customTo]);
  const previous = useMemo(() => priorWindow(range.start, range.end), [range]);

  const scopedInterviews = useMemo(
    () => interviews.filter((i) => inRange(interviewAnchor(i), range.start, range.end)),
    [interviews, range]
  );
  const priorInterviews = useMemo(
    () => interviews.filter((i) => inRange(interviewAnchor(i), previous.start, previous.end)),
    [interviews, previous]
  );
  const scopedFeedback = useMemo(
    () => feedbackRecords.filter((f) => inRange(String(f.submittedAt || f.interviewDate || ''), range.start, range.end)),
    [feedbackRecords, range]
  );
  const priorFeedback = useMemo(
    () => feedbackRecords.filter((f) => inRange(String(f.submittedAt || f.interviewDate || ''), previous.start, previous.end)),
    [feedbackRecords, previous]
  );
  const scopedSheets = useMemo(
    () => sheetRecords.filter((s) => inRange(String(s.submittedAt || s.updatedAt || s.evaluationDate || ''), range.start, range.end)),
    [sheetRecords, range]
  );

  const activeEvaluators = useMemo(
    () => evaluators.filter((e) => e.active !== false && String(e.profileStatus || 'Active') !== 'Inactive'),
    [evaluators]
  );

  const kpis = useMemo(() => {
    const completed = scopedInterviews.filter((i) => i.status === 'Completed').length;
    const priorCompleted = priorInterviews.filter((i) => i.status === 'Completed').length;
    const pendingEval = candidates.filter((c) =>
      ['Draft', 'Evaluation Requested', 'Pending Assignment', 'Assigned'].includes(c.evaluationStatus)
    ).length;
    const pendingFeedback = feedbackRecords.filter((f) => !['Approved', 'Forwarded'].includes(String(f.status || ''))).length
      + sheetRecords.filter((s) => sheetStatusBucket(s) === 'Pending').length;
    const priorPendingFeedback = priorFeedback.filter((f) => !['Approved', 'Forwarded'].includes(String(f.status || ''))).length;

    return [
      {
        label: 'Total Technical Evaluators',
        value: dashboardMeta?.evaluatorOverview.totalEvaluators ?? evaluators.length,
        icon: <SupervisorAccountOutlinedIcon sx={{ fontSize: 16 }} />,
        tone: 'default' as const,
        delta: null,
        onClick: () => navigate('/evaluators'),
      },
      {
        label: 'Active Evaluators',
        value: dashboardMeta?.evaluatorOverview.availableEvaluators ?? activeEvaluators.length,
        icon: <HowToRegOutlinedIcon sx={{ fontSize: 16 }} />,
        tone: 'success' as const,
        delta: null,
        onClick: () => navigate('/availability'),
      },
      {
        label: 'Total Interviews',
        value: scopedInterviews.length,
        icon: <VideoCameraFrontOutlinedIcon sx={{ fontSize: 16 }} />,
        tone: 'default' as const,
        delta: deltaPct(scopedInterviews.length, priorInterviews.length),
        onClick: () => navigate('/interviews'),
      },
      {
        label: 'Interviews Completed',
        value: completed,
        icon: <CheckCircleOutlineIcon sx={{ fontSize: 16 }} />,
        tone: 'success' as const,
        delta: deltaPct(completed, priorCompleted),
        onClick: () => navigate('/interviews'),
      },
      {
        label: 'Pending Evaluations',
        value: pendingEval,
        icon: <HourglassEmptyOutlinedIcon sx={{ fontSize: 16 }} />,
        tone: 'pending' as const,
        delta: null,
        onClick: () => navigate('/matching'),
      },
      {
        label: 'Pending Feedback',
        value: pendingFeedback,
        icon: <RateReviewOutlinedIcon sx={{ fontSize: 16 }} />,
        tone: 'pending' as const,
        delta: deltaPct(pendingFeedback, priorPendingFeedback),
        onClick: () => navigate('/feedback-review'),
      },
    ];
  }, [
    activeEvaluators.length,
    candidates,
    dashboardMeta,
    evaluators.length,
    feedbackRecords,
    navigate,
    priorFeedback,
    priorInterviews,
    scopedInterviews,
    sheetRecords,
  ]);

  const activityTrend = useMemo(() => {
    const buckets = new Map<string, { label: string; scheduled: number; completed: number; pending: number }>();
    const days = Math.max(1, Math.ceil((range.end.getTime() - range.start.getTime()) / (24 * 60 * 60 * 1000)));
    const useWeekly = days > 21;

    const keyFor = (iso: string) => {
      const d = new Date(iso);
      if (useWeekly) {
        const start = startOfDay(d);
        start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
        return start.toISOString().slice(0, 10);
      }
      return d.toISOString().slice(0, 10);
    };

    const labelFor = (key: string) => {
      const d = new Date(`${key}T00:00:00`);
      return d.toLocaleDateString(undefined, useWeekly ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' });
    };

    scopedInterviews.forEach((i) => {
      const anchor = interviewAnchor(i);
      if (!anchor) return;
      const key = keyFor(anchor);
      const row = buckets.get(key) || { label: labelFor(key), scheduled: 0, completed: 0, pending: 0 };
      if (['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(i.status)) row.scheduled += 1;
      if (i.status === 'Completed') row.completed += 1;
      if (['Evaluation Requested', 'Pending Assignment', 'Assigned', 'Swap Requested', 'Reschedule Requested'].includes(i.status)) {
        row.pending += 1;
      }
      buckets.set(key, row);
    });

    return [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, value]) => value);
  }, [range, scopedInterviews]);

  const statusDistribution = useMemo(() => {
    const counts = { Approved: 0, Pending: 0, Returned: 0, Forwarded: 0 };
    scopedSheets.forEach((sheet) => {
      const bucket = sheetStatusBucket(sheet);
      if (bucket === 'Other') counts.Pending += 1;
      else counts[bucket] += 1;
    });
    scopedFeedback.forEach((fb) => {
      const status = String(fb.status || '');
      if (/approv/i.test(status)) counts.Approved += 1;
      else if (/forward/i.test(status)) counts.Forwarded += 1;
      else if (/correct|return/i.test(status)) counts.Returned += 1;
      else counts.Pending += 1;
    });
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      pct: total ? Math.round((value / total) * 100) : 0,
    }));
  }, [scopedFeedback, scopedSheets]);

  const workload = useMemo(() => {
    const map = new Map<string, { name: string; assigned: number; completed: number; pending: number }>();
    evaluators.forEach((ev) => {
      map.set(ev.id, { name: ev.name, assigned: 0, completed: 0, pending: 0 });
    });
    interviews.forEach((i) => {
      if (!i.evaluatorId) return;
      const row = map.get(i.evaluatorId) || { name: i.evaluatorName || i.evaluatorId, assigned: 0, completed: 0, pending: 0 };
      row.assigned += 1;
      if (i.status === 'Completed') row.completed += 1;
      if (!['Completed', 'Cancelled'].includes(i.status)) row.pending += 1;
      map.set(i.evaluatorId, row);
    });
    return [...map.values()]
      .filter((row) => row.assigned > 0)
      .sort((a, b) => b.pending - a.pending || b.assigned - a.assigned)
      .slice(0, 8);
  }, [evaluators, interviews]);

  const performance = useMemo(() => {
    const rated = [...scopedFeedback, ...scopedSheets]
      .map((row) => Number(row.overallRating))
      .filter((n) => Number.isFinite(n) && n > 0);
    const avg = rated.length ? rated.reduce((sum, n) => sum + n, 0) / rated.length : null;

    const completionRate = scopedInterviews.length
      ? Math.round((scopedInterviews.filter((i) => i.status === 'Completed').length / scopedInterviews.length) * 100)
      : null;
    const priorCompletionRate = priorInterviews.length
      ? Math.round((priorInterviews.filter((i) => i.status === 'Completed').length / priorInterviews.length) * 100)
      : null;

    const byDay = new Map<string, { label: string; completed: number; submitted: number }>();
    scopedInterviews.filter((i) => i.status === 'Completed' && i.completedAt).forEach((i) => {
      const key = String(i.completedAt).slice(0, 10);
      const row = byDay.get(key) || { label: key.slice(5), completed: 0, submitted: 0 };
      row.completed += 1;
      byDay.set(key, row);
    });
    scopedFeedback.forEach((f) => {
      const iso = String(f.submittedAt || '');
      if (!iso) return;
      const key = iso.slice(0, 10);
      const row = byDay.get(key) || { label: key.slice(5), completed: 0, submitted: 0 };
      row.submitted += 1;
      byDay.set(key, row);
    });

    return {
      avgRating: avg == null ? null : Math.round(avg * 10) / 10,
      ratedCount: rated.length,
      completionRate,
      priorCompletionRate,
      trend: [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v),
    };
  }, [priorInterviews, scopedFeedback, scopedInterviews, scopedSheets]);

  const insights = useMemo(() => {
    const items: Array<{ text: string; href: string; severity: 'info' | 'warning' | 'critical' }> = [];
    const highPending = workload.filter((w) => w.pending >= 3).slice(0, 3);
    highPending.forEach((w) => {
      items.push({
        text: `${w.name} has ${w.pending} open interviews (${w.completed}/${w.assigned} completed).`,
        href: '/interviews',
        severity: w.pending >= 5 ? 'critical' : 'warning',
      });
    });

    const awaiting = candidates.filter((c) =>
      ['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(c.evaluationStatus)
    ).length;
    if (awaiting > 0) {
      items.push({
        text: `${awaiting} candidate${awaiting === 1 ? '' : 's'} awaiting evaluator assignment.`,
        href: '/matching',
        severity: awaiting >= 5 ? 'critical' : 'warning',
      });
    }

    const reviewSheets = sheetRecords.filter((s) => sheetStatusBucket(s) === 'Pending').length;
    if (reviewSheets > 0) {
      items.push({
        text: `${reviewSheets} evaluation sheet${reviewSheets === 1 ? '' : 's'} awaiting review or approval.`,
        href: '/feedback-review',
        severity: 'warning',
      });
    }

    const underutilized = evaluators.filter((ev) => {
      if (ev.active === false) return false;
      const load = workload.find((w) => w.name === ev.name);
      return !load || load.assigned === 0;
    }).length;
    if (underutilized > 0) {
      items.push({
        text: `${underutilized} active evaluator${underutilized === 1 ? '' : 's'} currently have no assignments.`,
        href: '/evaluators',
        severity: 'info',
      });
    }

    if (performance.completionRate != null && performance.priorCompletionRate != null) {
      const diff = performance.completionRate - performance.priorCompletionRate;
      items.push({
        text: `Interview completion rate is ${performance.completionRate}% (${diff === 0 ? 'unchanged' : `${diff > 0 ? '+' : ''}${diff} pts`} vs prior period).`,
        href: '/interviews',
        severity: diff < -10 ? 'warning' : 'info',
      });
    }

    const returned = sheetRecords.filter((s) => sheetStatusBucket(s) === 'Returned').length;
    if (returned > 0) {
      items.push({
        text: `${returned} evaluation${returned === 1 ? '' : 's'} returned for correction — approval bottleneck risk.`,
        href: '/feedback-review',
        severity: 'critical',
      });
    }

    return items.slice(0, 6);
  }, [candidates, evaluators, performance.completionRate, performance.priorCompletionRate, sheetRecords, workload]);

  const actionItems = useMemo(() => {
    const awaitingAssignment = candidates.filter((c) =>
      ['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(c.evaluationStatus)
    ).length;
    const pendingSwaps = swapRequests.filter((r) => /pending/i.test(String(r.status || 'Pending'))).length
      || interviews.filter((i) => i.status === 'Swap Requested').length;
    const sheetsAwaiting = sheetRecords.filter((s) => sheetStatusBucket(s) === 'Pending').length;
    const feedbackAwaiting = feedbackRecords.filter((f) => !['Approved', 'Forwarded'].includes(String(f.status || ''))).length;
    const awaitingForward = forwardableReports.filter((r) => String(r.status || '') === 'Generated').length
      || sheetRecords.filter((s) => sheetStatusBucket(s) === 'Approved' && !s.forwardedAt).length;

    return [
      { label: 'Pending evaluator assignments', count: awaitingAssignment, href: '/matching' },
      { label: 'Interview switch requests', count: pendingSwaps, href: '/interviews' },
      { label: 'Evaluation sheets awaiting review', count: sheetsAwaiting, href: '/feedback-review' },
      { label: 'Feedback forms awaiting review', count: feedbackAwaiting, href: '/feedback-review' },
      { label: 'Approved evaluations to forward', count: awaitingForward, href: '/reports' },
    ].filter((item) => item.count > 0);
  }, [candidates, feedbackRecords, forwardableReports, interviews, sheetRecords, swapRequests]);

  type InterviewActivityKind = 'scheduled' | 'started' | 'completed' | 'cancelled';
  type AssignmentActivityKind = 'assigned' | 'reassigned' | 'updated';

  type FeedActivity = {
    id: string;
    kind: InterviewActivityKind | AssignmentActivityKind;
    title: string;
    candidateName: string;
    evaluatorLabel: string | null;
    evaluatorName: string | null;
    statusLabel: string | null;
    statusTone: 'success' | 'pending' | 'error' | 'neutral';
    at: string;
    href: string;
  };

  const sortLatest = (rows: FeedActivity[]) =>
    rows
      .filter((r) => Number.isFinite(Date.parse(r.at)))
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const interviewActivities = useMemo(() => {
    const rows: FeedActivity[] = [];

    interviews.forEach((i) => {
      const evaluatorName = i.evaluatorName?.trim() || null;
      const hasEvaluator = Boolean(i.evaluatorId && evaluatorName);

      if (i.scheduledStart && ['Scheduled', 'Upcoming', 'Rescheduled'].includes(i.status)) {
        rows.push({
          id: `sched-${i.id}`,
          kind: 'scheduled',
          title: 'Interview Scheduled',
          candidateName: i.candidateName,
          evaluatorLabel: hasEvaluator ? 'Assigned Evaluator' : null,
          evaluatorName: hasEvaluator ? evaluatorName : null,
          statusLabel: i.status,
          statusTone: 'pending',
          at: i.scheduledStart,
          href: '/calendar',
        });
      }

      if (i.status === 'In Progress' && (i.startedAt || i.scheduledStart)) {
        rows.push({
          id: `start-${i.id}`,
          kind: 'started',
          title: 'Interview Started',
          candidateName: i.candidateName,
          evaluatorLabel: hasEvaluator ? 'Conducted by' : null,
          evaluatorName: hasEvaluator ? evaluatorName : null,
          statusLabel: 'In Progress',
          statusTone: 'pending',
          at: i.startedAt || i.scheduledStart || '',
          href: '/interviews',
        });
      }

      if (i.status === 'Completed' && i.completedAt) {
        rows.push({
          id: `complete-${i.id}`,
          kind: 'completed',
          title: 'Interview Completed',
          candidateName: i.candidateName,
          evaluatorLabel: hasEvaluator ? 'Conducted by' : null,
          evaluatorName: hasEvaluator ? evaluatorName : null,
          statusLabel: 'Completed',
          statusTone: 'success',
          at: i.completedAt,
          href: '/interviews',
        });
      }

      if (i.status === 'Cancelled') {
        const at = i.completedAt || i.scheduledStart || i.requestedAt || '';
        if (at) {
          rows.push({
            id: `cancel-${i.id}`,
            kind: 'cancelled',
            title: 'Interview Cancelled',
            candidateName: i.candidateName,
            evaluatorLabel: hasEvaluator ? 'Assigned Evaluator' : null,
            evaluatorName: hasEvaluator ? evaluatorName : null,
            statusLabel: 'Cancelled',
            statusTone: 'error',
            at,
            href: '/interviews',
          });
        }
      }
    });

    return sortLatest(rows).slice(0, 6);
  }, [interviews]);

  const assignmentActivities = useMemo(() => {
    const rows: FeedActivity[] = [];

    interviews.forEach((i) => {
      const evaluatorName = i.evaluatorName?.trim() || null;
      if (!i.evaluatorId || !evaluatorName) return;

      const swap = i.swapRequest as { status?: string; createdAt?: string } | null | undefined;
      const isReassign =
        i.status === 'Swap Requested'
        || /swap|reassign/i.test(String(swap?.status || ''));

      rows.push({
        id: isReassign ? `reassign-${i.id}` : `assign-${i.id}`,
        kind: isReassign ? 'reassigned' : 'assigned',
        title: isReassign ? 'Evaluator Reassigned' : 'Candidate Assigned',
        candidateName: i.candidateName,
        evaluatorLabel: 'Assigned Evaluator',
        evaluatorName,
        statusLabel: isReassign ? String(swap?.status || 'Reassigned') : 'Assigned',
        statusTone: isReassign ? 'pending' : 'neutral',
        at: (isReassign ? swap?.createdAt : null) || i.requestedAt || i.scheduledStart || '',
        href: '/matching',
      });
    });

    candidates.forEach((c) => {
      if (!c.assignedEvaluatorId || !c.assignedEvaluatorName) return;
      // Prefer interview-derived assignment rows; add candidate-only assignments when no interview yet.
      const covered = interviews.some((i) => i.candidateId === c.id && i.evaluatorId);
      if (covered) return;
      rows.push({
        id: `cand-assign-${c.id}`,
        kind: 'assigned',
        title: 'Candidate Assigned',
        candidateName: c.name,
        evaluatorLabel: 'Assigned Evaluator',
        evaluatorName: c.assignedEvaluatorName,
        statusLabel: c.evaluationStatus || 'Assigned',
        statusTone: 'neutral',
        at: c.scheduledStart || c.createdDate || '',
        href: '/candidates',
      });
    });

    return sortLatest(rows).slice(0, 6);
  }, [candidates, interviews]);

  const interviewActivityMeta: Record<
    InterviewActivityKind,
    { icon: React.ReactNode; accent: string; accentBg: string; accentBorder: string }
  > = {
    scheduled: {
      icon: <EventAvailableOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-pending-text)',
      accentBg: 'var(--color-pending-soft)',
      accentBorder: 'var(--color-pending-border)',
    },
    started: {
      icon: <PlayArrowOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-primary)',
      accentBg: 'var(--color-primary-soft-bg)',
      accentBorder: 'var(--color-primary-soft-border)',
    },
    completed: {
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-success-text)',
      accentBg: 'var(--color-success-soft)',
      accentBorder: 'var(--color-success-border)',
    },
    cancelled: {
      icon: <CancelOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-error-text)',
      accentBg: 'var(--color-error-soft)',
      accentBorder: 'var(--color-error-border)',
    },
  };

  const assignmentActivityMeta: Record<
    AssignmentActivityKind,
    { icon: React.ReactNode; accent: string; accentBg: string; accentBorder: string }
  > = {
    assigned: {
      icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-primary)',
      accentBg: 'var(--color-primary-soft-bg)',
      accentBorder: 'var(--color-primary-soft-border)',
    },
    reassigned: {
      icon: <SwapHorizOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-pending-text)',
      accentBg: 'var(--color-pending-soft)',
      accentBorder: 'var(--color-pending-border)',
    },
    updated: {
      icon: <PersonAddAltOutlinedIcon sx={{ fontSize: 15 }} />,
      accent: 'var(--color-text-secondary)',
      accentBg: 'var(--color-neutral-soft)',
      accentBorder: 'var(--color-neutral-border)',
    },
  };

  const renderActivityRows = (
    rows: FeedActivity[],
    metaMap: Record<string, { icon: React.ReactNode; accent: string; accentBg: string; accentBorder: string }>,
    emptyLabel: string,
  ) => {
    if (rows.length === 0) {
      return (
        <Typography variant="body2" color="text.secondary" sx={{ px: 0.5, py: 1 }}>
          {emptyLabel}
        </Typography>
      );
    }

    return (
      <Box
        sx={{
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '10px',
          overflow: 'hidden',
          backgroundColor: 'var(--color-bg-subtle)',
        }}
      >
        {rows.map((row, index) => {
          const meta = metaMap[row.kind];
          return (
            <Box
              key={row.id}
              onClick={() => navigate(row.href)}
              sx={{
                display: 'grid',
                gridTemplateColumns: '26px minmax(0, 1fr) auto',
                gap: 1,
                alignItems: 'center',
                px: 1.25,
                py: 0.7,
                cursor: 'pointer',
                borderTop: index === 0 ? 'none' : '1px solid var(--color-border-subtle)',
                transition: 'background-color 120ms ease',
                '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
              }}
            >
              <Box
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: meta.accentBg,
                  border: `1px solid ${meta.accentBorder}`,
                  color: meta.accent,
                  flexShrink: 0,
                }}
              >
                {meta.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.25 }} noWrap>
                    {row.candidateName}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'var(--color-text-muted)',
                      fontWeight: 600,
                      fontSize: '0.62rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.02em',
                      flexShrink: 0,
                    }}
                  >
                    · {row.title}
                  </Typography>
                  {row.statusLabel && (
                    <Chip
                      size="small"
                      label={row.statusLabel}
                      variant="outlined"
                      sx={{
                        height: 18,
                        fontSize: '0.6rem',
                        fontWeight: 600,
                        flexShrink: 0,
                        '& .MuiChip-label': { px: 0.7 },
                        borderColor:
                          row.statusTone === 'success'
                            ? 'var(--color-success-border)'
                            : row.statusTone === 'error'
                              ? 'var(--color-error-border)'
                              : row.statusTone === 'pending'
                                ? 'var(--color-pending-border)'
                                : 'var(--color-border-subtle)',
                        color:
                          row.statusTone === 'success'
                            ? 'var(--color-success-text)'
                            : row.statusTone === 'error'
                              ? 'var(--color-error-text)'
                              : row.statusTone === 'pending'
                                ? 'var(--color-pending-text)'
                                : 'var(--color-text-secondary)',
                      }}
                    />
                  )}
                </Box>
                {row.evaluatorName && row.evaluatorLabel && (
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', lineHeight: 1.25 }} noWrap>
                    {row.evaluatorLabel}: <Box component="span" sx={{ fontWeight: 600 }}>{row.evaluatorName}</Box>
                  </Typography>
                )}
              </Box>
              <Typography
                variant="caption"
                className="font-mono-tabular"
                sx={{ color: 'var(--color-text-muted)', whiteSpace: 'nowrap', fontSize: '0.66rem' }}
              >
                {formatDateTime(row.at)}
              </Typography>
            </Box>
          );
        })}
      </Box>
    );
  };

  const tooltipStyle = {
    backgroundColor: tokens.glassOverlayBg,
    backdropFilter: 'blur(14px) saturate(160%)',
    border: `1px solid ${tokens.glassBorder}`,
    borderRadius: '10px',
    color: tokens.textPrimary,
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.2)',
  };

  const statusColors: Record<string, string> = {
    Approved: 'var(--color-success-text)',
    Pending: 'var(--color-pending-text)',
    Returned: 'var(--color-error-text)',
    Forwarded: 'var(--color-primary)',
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {/* Header */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 2,
            p: { xs: 1.75, md: 2 },
            borderRadius: '14px',
            border: '1px solid var(--color-border-subtle)',
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
            boxShadow: 'var(--color-glass-shadow)',
          }}
        >
          <Box sx={{ minWidth: 0, flex: '1 1 280px' }}>
            <Typography
              variant="overline"
              sx={{
                color: 'var(--color-success-text)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                fontSize: '0.68rem',
              }}
            >
              Dashboard
            </Typography>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 800,
                fontSize: { xs: '1.35rem', md: '1.65rem' },
                letterSpacing: '-0.025em',
                lineHeight: 1.2,
              }}
            >
              Technical Evaluator Overview
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, flexShrink: 0 }}>
            <TextField
              select
              size="small"
              label="Date range"
              value={rangeKey}
              onChange={(e) => setRangeKey(e.target.value as DateRangeKey)}
              sx={{
                minWidth: 140,
                '& .MuiOutlinedInput-root': {
                  borderRadius: '10px',
                  backgroundColor: 'var(--color-bg-subtle)',
                },
              }}
            >
              <MenuItem value="today">Today</MenuItem>
              <MenuItem value="week">This Week</MenuItem>
              <MenuItem value="month">This Month</MenuItem>
              <MenuItem value="custom">Custom</MenuItem>
            </TextField>
            {rangeKey === 'custom' && (
              <>
                <TextField
                  size="small"
                  type="date"
                  label="From"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      backgroundColor: 'var(--color-bg-subtle)',
                    },
                  }}
                />
                <TextField
                  size="small"
                  type="date"
                  label="To"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      backgroundColor: 'var(--color-bg-subtle)',
                    },
                  }}
                />
              </>
            )}
            <Tooltip title="Refresh dashboard data">
              <span>
                <IconButton onClick={() => void loadDashboard()} disabled={loading} aria-label="Refresh dashboard">
                  {loading ? <CircularProgress size={18} /> : <RefreshOutlinedIcon />}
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
          >
            {error}
          </Alert>
        )}

        {/* KPIs */}
        <Paper sx={{ ...panelSx, p: { xs: 1.5, md: 1.75 } }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25, color: 'var(--color-text-secondary)' }}>
            Key metrics · {range.label}
          </Typography>
          {loading && !dashboardMeta ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, gap: 1.25 }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} variant="rounded" height={84} />
              ))}
            </Box>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, gap: 1.25 }}>
              {kpis.map((kpi) => (
                <KpiTile key={kpi.label} {...kpi} />
              ))}
            </Box>
          )}
        </Paper>

        {/* Charts row */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' }, gap: 2 }}>
          <Paper sx={panelSx}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', mb: 0.35 }}>
              Interview Activity Trend
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
              Scheduled, completed, and pending interviews in the selected period
            </Typography>
            {activityTrend.length === 0 ? (
              <Box sx={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography variant="body2" color="text.secondary">No interview activity in this range.</Typography>
              </Box>
            ) : (
              <Box sx={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <AreaChart data={activityTrend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--color-text-muted)" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--color-text-muted)" width={28} />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Area type="monotone" dataKey="scheduled" name="Scheduled" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="completed" name="Completed" stroke="var(--color-success-text)" fill="var(--color-success-text)" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="pending" name="Pending" stroke="var(--color-pending-text)" fill="var(--color-pending-text)" fillOpacity={0.1} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Paper>

          <Paper sx={panelSx}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', mb: 0.35 }}>
              Evaluation Status Distribution
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
              Sheets and feedback in range by approval state
            </Typography>
            {statusDistribution.every((d) => d.value === 0) ? (
              <Box sx={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography variant="body2" color="text.secondary">No evaluation records in this range.</Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1, alignItems: 'center' }}>
                <Box sx={{ width: '100%', height: 220 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={statusDistribution.filter((d) => d.value > 0)} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>
                        {statusDistribution.filter((d) => d.value > 0).map((entry) => (
                          <Cell key={entry.name} fill={statusColors[entry.name] || CHART_COLORS[0]} />
                        ))}
                      </Pie>
                      <RechartsTooltip contentStyle={tooltipStyle} />
                    </PieChart>
                  </ResponsiveContainer>
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {statusDistribution.map((row) => (
                    <Box key={row.name} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                        <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: statusColors[row.name], flexShrink: 0 }} />
                        <Typography variant="body2" noWrap>{row.name}</Typography>
                      </Box>
                      <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 700 }}>
                        {row.value} · {row.pct}%
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            )}
          </Paper>
        </Box>

        {/* Workload + performance */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.2fr 1fr' }, gap: 2 }}>
          <Paper sx={panelSx}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', mb: 0.35 }}>
              Evaluator Workload Analysis
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
              Assigned vs completed interviews · higher pending load highlighted
            </Typography>
            {workload.length === 0 ? (
              <Box sx={{ height: 280, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography variant="body2" color="text.secondary">No evaluator assignments available.</Typography>
              </Box>
            ) : (
              <Box sx={{ width: '100%', height: 280 }}>
                <ResponsiveContainer>
                  <BarChart data={workload} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} stroke="var(--color-text-muted)" />
                    <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} stroke="var(--color-text-muted)" />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Legend />
                    <Bar dataKey="assigned" name="Assigned" fill="var(--color-primary)" radius={[0, 4, 4, 0]} barSize={10} />
                    <Bar dataKey="completed" name="Completed" fill="var(--color-success-text)" radius={[0, 4, 4, 0]} barSize={10} />
                    <Bar dataKey="pending" name="Pending" fill="var(--color-pending-text)" radius={[0, 4, 4, 0]} barSize={10} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Paper>

          <Paper sx={panelSx}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', mb: 0.35 }}>
              Evaluation Performance
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 1.5 }}>
              Average ratings and completion patterns from submitted evaluations
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25, mb: 2 }}>
              <Box sx={{ p: 1.5, borderRadius: '10px', backgroundColor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="caption" color="text.secondary">Avg overall rating</Typography>
                <Typography sx={{ fontWeight: 700, fontSize: '1.4rem' }} className="tabular-nums">
                  {performance.avgRating == null ? '—' : performance.avgRating.toFixed(1)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {performance.ratedCount} rated submission{performance.ratedCount === 1 ? '' : 's'}
                </Typography>
              </Box>
              <Box sx={{ p: 1.5, borderRadius: '10px', backgroundColor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="caption" color="text.secondary">Completion rate</Typography>
                <Typography sx={{ fontWeight: 700, fontSize: '1.4rem' }} className="tabular-nums">
                  {performance.completionRate == null ? '—' : `${performance.completionRate}%`}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {performance.priorCompletionRate == null
                    ? 'Insufficient prior data'
                    : `Prior period ${performance.priorCompletionRate}%`}
                </Typography>
              </Box>
            </Box>
            {performance.trend.length === 0 ? (
              <Box sx={{ height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Typography variant="body2" color="text.secondary">No completion/submission trend points yet.</Typography>
              </Box>
            ) : (
              <Box sx={{ width: '100%', height: 160 }}>
                <ResponsiveContainer>
                  <AreaChart data={performance.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                    <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="var(--color-text-muted)" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 10 }} stroke="var(--color-text-muted)" width={24} />
                    <RechartsTooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="completed" name="Completed" stroke="var(--color-success-text)" fill="var(--color-success-text)" fillOpacity={0.15} />
                    <Area type="monotone" dataKey="submitted" name="Feedback submitted" stroke="var(--color-primary)" fill="var(--color-primary)" fillOpacity={0.1} />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            )}
          </Paper>
        </Box>

        {/* Insights + Actions */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.1fr 0.9fr' }, gap: 2 }}>
          <Paper sx={panelSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
              <InsightsOutlinedIcon sx={{ color: 'var(--color-primary)', fontSize: 20 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Operational Insights</Typography>
            </Box>
            {insights.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No notable operational signals from current data.</Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {insights.map((insight) => (
                  <Box
                    key={insight.text}
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 1.5,
                      p: 1.25,
                      borderRadius: '10px',
                      border: '1px solid var(--color-border-subtle)',
                      backgroundColor:
                        insight.severity === 'critical'
                          ? 'var(--color-error-soft)'
                          : insight.severity === 'warning'
                            ? 'var(--color-pending-soft)'
                            : 'var(--color-bg-subtle)',
                    }}
                  >
                    <Box sx={{ display: 'flex', gap: 1, minWidth: 0 }}>
                      <WarningAmberOutlinedIcon
                        sx={{
                          fontSize: 18,
                          mt: 0.2,
                          color:
                            insight.severity === 'critical'
                              ? 'var(--color-error-text)'
                              : insight.severity === 'warning'
                                ? 'var(--color-pending-text)'
                                : 'var(--color-primary)',
                        }}
                      />
                      <Typography variant="body2" sx={{ lineHeight: 1.45 }}>{insight.text}</Typography>
                    </Box>
                    <Button size="small" endIcon={<ArrowForwardOutlinedIcon />} onClick={() => navigate(insight.href)} sx={{ flexShrink: 0 }}>
                      Open
                    </Button>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>

          <Paper sx={panelSx}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
              <BoltOutlinedIcon sx={{ color: 'var(--color-pending-text)', fontSize: 20 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Action Required</Typography>
            </Box>
            {actionItems.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No urgent admin actions right now.</Typography>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {actionItems.map((item) => (
                  <Box
                    key={item.label}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.5,
                      p: 1.25,
                      borderRadius: '10px',
                      border: '1px solid var(--color-border-subtle)',
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.label}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                      <Chip size="small" label={item.count} color="warning" variant="outlined" />
                      <Button size="small" variant="contained" onClick={() => navigate(item.href)}>
                        Review
                      </Button>
                    </Box>
                  </Box>
                ))}
              </Box>
            )}
          </Paper>
        </Box>

        {/* Bifurcated activity feeds */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2 }}>
          <Paper sx={{ ...panelSx, p: { xs: 1.5, md: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <Box
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '7px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--color-success-soft)',
                    border: '1px solid var(--color-success-border)',
                    color: 'var(--color-success-text)',
                    flexShrink: 0,
                  }}
                >
                  <VideoCameraFrontOutlinedIcon sx={{ fontSize: 16 }} />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                      Interview Activity
                    </Typography>
                    <Chip size="small" label={interviewActivities.length} sx={{ height: 18, '& .MuiChip-label': { px: 0.7, fontSize: '0.65rem', fontWeight: 700 } }} />
                  </Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontSize: '0.68rem' }}>
                    Scheduled, started, completed and cancelled interviews
                  </Typography>
                </Box>
              </Box>
              <Button size="small" onClick={() => navigate('/interviews')} sx={{ flexShrink: 0, minWidth: 0, px: 1 }}>
                View All
              </Button>
            </Box>
            {renderActivityRows(interviewActivities, interviewActivityMeta, 'No interview activity available.')}
          </Paper>

          <Paper sx={{ ...panelSx, p: { xs: 1.5, md: 2 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                <Box
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '7px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'var(--color-primary-soft-bg)',
                    border: '1px solid var(--color-primary-soft-border)',
                    color: 'var(--color-primary)',
                    flexShrink: 0,
                  }}
                >
                  <PersonAddAltOutlinedIcon sx={{ fontSize: 16 }} />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                      Candidate Assignment Activity
                    </Typography>
                    <Chip size="small" label={assignmentActivities.length} sx={{ height: 18, '& .MuiChip-label': { px: 0.7, fontSize: '0.65rem', fontWeight: 700 } }} />
                  </Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontSize: '0.68rem' }}>
                    Evaluator assignments and reassignments
                  </Typography>
                </Box>
              </Box>
              <Button size="small" onClick={() => navigate('/matching')} sx={{ flexShrink: 0, minWidth: 0, px: 1 }}>
                View All
              </Button>
            </Box>
            {renderActivityRows(assignmentActivities, assignmentActivityMeta, 'No candidate assignment activity available.')}
          </Paper>
        </Box>
      </Box>
    </PageTransition>
  );
};

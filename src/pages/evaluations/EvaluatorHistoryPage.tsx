import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlined';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import StarOutlineOutlinedIcon from '@mui/icons-material/StarOutlineOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { StatCard } from '../../components/StatCard';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, InterviewDto } from '../../types';
import { formatDateOnly, formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { buildEvaluatorHistoryPdfBytes, triggerPdfDownload } from '../../utils/pdfExport';

type ScopeMode = 'all' | 'range' | 'monthly' | 'yearly';
type OutcomeFilter = 'All' | 'Completed' | 'Incompleted' | 'Selected' | 'Rejected';

interface NormalizedHistoryItem {
  id: string;
  candidateName: string;
  appliedPosition: string;
  clientName: string;
  dateIso: string;
  dateKey: string;
  monthKey: string;
  yearKey: string;
  status: string;
  completionOutcome: string;
  candidateDecision: string | null;
  incompleteReason: string | null;
  rating: number | null;
  outcomeLabel: string;
}

export const EvaluatorHistoryPage: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { evaluations, evaluators, feedbacks, techEvaluationSheets } = useAppState();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<EvaluatorProfileDto | null>(null);
  const [backendInterviews, setBackendInterviews] = useState<InterviewDto[]>([]);

  // User-friendly filters
  const [scopeMode, setScopeMode] = useState<ScopeMode>('all');
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [selectedMonth, setSelectedMonth] = useState('2026-12');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [clientFilter, setClientFilter] = useState('All');
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('All');
  const [historyPage, setHistoryPage] = useState(0);
  const [historyRowsPerPage, setHistoryRowsPerPage] = useState(10);

  const tz = profile?.timezone || currentUser?.timezone || 'Asia/Kolkata';

  const loadData = useCallback(async () => {
    try {
      const [intRes, evRes] = await Promise.all([
        interviewsApi.list(),
        evaluatorId ? evaluatorsApi.get(evaluatorId) : Promise.resolve(null),
      ]);
      setBackendInterviews(intRes.interviews);
      if (evRes?.evaluator) setProfile(evRes.evaluator);
    } catch {
      // Keep AppState evaluation history available if local interview records are unavailable
    }
  }, [evaluatorId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const mySeedEvaluator = useMemo(
    () => evaluators.find((e) => e.userId === currentUser?.id || e.id === evaluatorId),
    [evaluators, currentUser?.id, evaluatorId]
  );

  // Combine local interviews with historical evaluations.
  const allHistory = useMemo<NormalizedHistoryItem[]>(() => {
    const map = new Map<string, NormalizedHistoryItem>();

    const lookupRating = (id: string): { rating: number | null; decisionFromFb: string | null } => {
      const fb = feedbacks.find((f) => f.evaluationId === id);
      const sheet = techEvaluationSheets.find((s) => s.evaluationId === id);
      const latestFb = fb && fb.versions.length > 0 ? fb.versions[fb.versions.length - 1] : null;
      const rating = latestFb ? latestFb.overallRating : sheet ? sheet.overallRating : null;
      const decisionFromFb =
        latestFb?.recommendation === 'Not Recommended'
          ? 'Rejected'
          : latestFb?.recommendation === 'Recommended' || latestFb?.recommendation === 'Recommended with Conditions'
          ? 'Selected'
          : null;
      return { rating, decisionFromFb };
    };

    for (const iv of backendInterviews) {
      if (!['Completed', 'Cancelled'].includes(iv.status) && !iv.completedAt) continue;
      if (iv.status === 'Cancelled') continue;
      const dateIso = iv.completedAt || iv.scheduledStart || iv.requestedAt;
      const dateKey = getLocalDateKey(dateIso, tz) || dateIso.slice(0, 10);
      const monthKey = dateKey.slice(0, 7);
      const yearKey = dateKey.slice(0, 4);
      const { rating, decisionFromFb } = lookupRating(iv.id);
      const isIncomplete = iv.completionOutcome === 'Incomplete';
      const decision = isIncomplete ? null : iv.candidateDecision || decisionFromFb;
      const outcomeLabel = isIncomplete
        ? 'Incomplete'
        : decision
        ? `Completed · ${decision}`
        : 'Completed';

      map.set(iv.id, {
        id: iv.id,
        candidateName: iv.candidateName,
        appliedPosition: iv.appliedPosition,
        clientName: iv.clientName,
        dateIso,
        dateKey,
        monthKey,
        yearKey,
        status: iv.status,
        completionOutcome: isIncomplete ? 'Incomplete' : 'Completed Successfully',
        candidateDecision: decision,
        incompleteReason: iv.incompleteReason || null,
        rating,
        outcomeLabel,
      });
    }

    for (const ev of evaluations) {
      if (map.has(ev.id)) continue;
      if (mySeedEvaluator && ev.evaluatorId !== mySeedEvaluator.id) continue;
      if (
        ![
          'Awaiting Feedback',
          'Feedback Submitted',
          'Under Review',
          'Correction Required',
          'Approved',
          'Report Generated',
          'Completed',
        ].includes(ev.status)
      ) {
        continue;
      }
      const dateIso = ev.scheduledStart || ev.requestedAt;
      const dateKey = getLocalDateKey(dateIso, tz) || dateIso.slice(0, 10);
      const monthKey = dateKey.slice(0, 7);
      const yearKey = dateKey.slice(0, 4);
      const { rating, decisionFromFb } = lookupRating(ev.id);
      const outcomeLabel = decisionFromFb ? `Completed · ${decisionFromFb}` : 'Completed';

      map.set(ev.id, {
        id: ev.id,
        candidateName: ev.candidateName,
        appliedPosition: ev.appliedPosition,
        clientName: ev.clientName,
        dateIso,
        dateKey,
        monthKey,
        yearKey,
        status: ev.status,
        completionOutcome: 'Completed Successfully',
        candidateDecision: decisionFromFb,
        incompleteReason: null,
        rating,
        outcomeLabel,
      });
    }

    return Array.from(map.values()).sort((a, b) => b.dateIso.localeCompare(a.dateIso));
  }, [backendInterviews, evaluations, mySeedEvaluator, feedbacks, techEvaluationSheets, tz]);

  const availableMonths = useMemo(() => {
    const set = new Set(allHistory.map((h) => h.monthKey).filter(Boolean));
    if (set.size === 0) set.add('2026-12');
    return Array.from(set).sort().reverse();
  }, [allHistory]);

  const availableYears = useMemo(() => {
    const set = new Set(allHistory.map((h) => h.yearKey).filter(Boolean));
    if (set.size === 0) set.add('2026');
    return Array.from(set).sort().reverse();
  }, [allHistory]);

  const availableClients = useMemo(() => {
    const set = new Set(allHistory.map((h) => h.clientName).filter(Boolean));
    return Array.from(set).sort();
  }, [allHistory]);

  useEffect(() => {
    if (availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(availableMonths[0]);
    }
    if (availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableMonths, availableYears, selectedMonth, selectedYear]);

  const filteredHistory = useMemo(() => {
    return allHistory.filter((item) => {
      if (scopeMode === 'range') {
        if (fromDate && item.dateKey < fromDate) return false;
        if (toDate && item.dateKey > toDate) return false;
      } else if (scopeMode === 'monthly') {
        if (item.monthKey !== selectedMonth) return false;
      } else if (scopeMode === 'yearly') {
        if (item.yearKey !== selectedYear) return false;
      }

      if (clientFilter !== 'All' && item.clientName !== clientFilter) return false;

      if (outcomeFilter === 'Completed' && item.completionOutcome === 'Incomplete') return false;
      if (outcomeFilter === 'Incompleted' && item.completionOutcome !== 'Incomplete') return false;
      if (outcomeFilter === 'Selected' && item.candidateDecision !== 'Selected') return false;
      if (outcomeFilter === 'Rejected' && item.candidateDecision !== 'Rejected') return false;
      return true;
    });
  }, [allHistory, scopeMode, fromDate, toDate, selectedMonth, selectedYear, clientFilter, outcomeFilter]);

  useEffect(() => {
    setHistoryPage(0);
  }, [scopeMode, fromDate, toDate, selectedMonth, selectedYear, clientFilter, outcomeFilter]);

  const paginatedHistory = useMemo(
    () =>
      filteredHistory.slice(
        historyPage * historyRowsPerPage,
        historyPage * historyRowsPerPage + historyRowsPerPage
      ),
    [filteredHistory, historyPage, historyRowsPerPage]
  );

  const totals = useMemo(() => {
    const total = filteredHistory.length;
    const incomplete = filteredHistory.filter((h) => h.completionOutcome === 'Incomplete').length;
    const completed = total - incomplete;
    const selected = filteredHistory.filter((h) => h.candidateDecision === 'Selected').length;
    const rejected = filteredHistory.filter((h) => h.candidateDecision === 'Rejected').length;
    const rated = filteredHistory.map((h) => h.rating).filter((r): r is number => r !== null);
    const avgRating = rated.length > 0 ? `${(rated.reduce((s, r) => s + r, 0) / rated.length).toFixed(1)} / 5.0` : 'N/A';
    return { total, completed, selected, rejected, incomplete, avgRating };
  }, [filteredHistory]);

  const periodBreakdown = useMemo(() => {
    const groups = new Map<string, NormalizedHistoryItem[]>();
    for (const item of filteredHistory) {
      const key = item.monthKey;
      const list = groups.get(key) || [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([periodLabel, items]) => {
        const incomplete = items.filter((h) => h.completionOutcome === 'Incomplete').length;
        const completed = items.length - incomplete;
        const selected = items.filter((h) => h.candidateDecision === 'Selected').length;
        const rejected = items.filter((h) => h.candidateDecision === 'Rejected').length;
        const rated = items.map((h) => h.rating).filter((r): r is number => r !== null);
        const avgRating = rated.length > 0 ? `${(rated.reduce((s, r) => s + r, 0) / rated.length).toFixed(1)} / 5.0` : 'N/A';
        return { periodLabel, total: items.length, completed, selected, rejected, incomplete, avgRating };
      });
  }, [filteredHistory]);

  const periodTitle =
    scopeMode === 'range'
      ? `Date Range (${fromDate || 'Start'} to ${toDate || 'End'})`
      : scopeMode === 'monthly'
      ? `Month-wise (${selectedMonth})`
      : scopeMode === 'yearly'
      ? `Year-wise (${selectedYear})`
      : 'All-Time Total History';

  const hasActiveFilter = scopeMode !== 'all' || clientFilter !== 'All' || outcomeFilter !== 'All';

  const handleResetFilters = () => {
    setScopeMode('all');
    setClientFilter('All');
    setOutcomeFilter('All');
  };

  const handleDownloadPdf = () => {
    const filterParts: string[] = [];
    if (clientFilter !== 'All') filterParts.push(`Client: ${clientFilter}`);
    if (outcomeFilter !== 'All') filterParts.push(`Outcome: ${outcomeFilter}`);
    const filterSubtitle = filterParts.length > 0 ? filterParts.join('  |  ') : undefined;

    const bytes = buildEvaluatorHistoryPdfBytes({
      evaluatorName: profile?.name || currentUser?.name || 'Technical Evaluator',
      employeeId: profile?.employeeId,
      department: profile?.department,
      periodTitle,
      filterSubtitle,
      generatedAt: formatDateOnly(new Date().toISOString()),
      totals,
      periodSummaries: periodBreakdown,
      records: filteredHistory.map((h) => ({
        candidateName: h.candidateName,
        appliedPosition: h.appliedPosition,
        clientName: h.clientName,
        dateLabel: formatDateTime(h.dateIso, tz),
        outcomeLabel: h.outcomeLabel,
        ratingLabel: h.rating !== null ? `${h.rating} / 5.0` : '—',
      })),
    });
    const periodSlug =
      scopeMode === 'range'
        ? `${fromDate || 'start'}_to_${toDate || 'end'}`
        : scopeMode === 'monthly'
        ? selectedMonth
        : scopeMode === 'yearly'
        ? selectedYear
        : 'total';
    const clientSlug = clientFilter !== 'All' ? `_${clientFilter.replace(/[^a-zA-Z0-9]+/g, '_')}` : '';
    const outcomeSlug = outcomeFilter !== 'All' ? `_${outcomeFilter.toLowerCase()}` : '';
    const evalSlug = (profile?.name || currentUser?.name || 'evaluator').replace(/\s+/g, '_');
    triggerPdfDownload(bytes, `${evalSlug}_report_${periodSlug}${clientSlug}${outcomeSlug}.pdf`);
    showToast(`Downloaded ${periodTitle} PDF report`, 'success');
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluation History &amp; Appraisal Reports
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Filter by date range, month, year, client, or outcome and download your evaluation report as PDF
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<DownloadOutlinedIcon />} onClick={handleDownloadPdf}>
          Download Report (PDF)
        </Button>
      </Box>

      {/* Clean Single-Row Filter Bar */}
      <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Period"
            value={scopeMode}
            onChange={(e) => setScopeMode(e.target.value as ScopeMode)}
            sx={{ minWidth: 175 }}
          >
            <MenuItem value="all">All-Time History</MenuItem>
            <MenuItem value="range">Specific Date Range</MenuItem>
            <MenuItem value="monthly">Month-wise</MenuItem>
            <MenuItem value="yearly">Year-wise</MenuItem>
          </TextField>

          {scopeMode === 'range' && (
            <>
              <TextField
                size="small"
                type="date"
                label="From Date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
              <TextField
                size="small"
                type="date"
                label="To Date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </>
          )}

          {scopeMode === 'monthly' && (
            <TextField
              select
              size="small"
              label="Month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              sx={{ minWidth: 145 }}
            >
              {availableMonths.map((m) => (
                <MenuItem key={m} value={m}>{m}</MenuItem>
              ))}
            </TextField>
          )}

          {scopeMode === 'yearly' && (
            <TextField
              select
              size="small"
              label="Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              sx={{ minWidth: 120 }}
            >
              {availableYears.map((y) => (
                <MenuItem key={y} value={y}>{y}</MenuItem>
              ))}
            </TextField>
          )}

          <TextField
            select
            size="small"
            label="Client-wise"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            sx={{ minWidth: 185 }}
          >
            <MenuItem value="All">All Clients</MenuItem>
            {availableClients.map((cl) => (
              <MenuItem key={cl} value={cl}><ClientName name={cl} /></MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Status / Outcome"
            value={outcomeFilter}
            onChange={(e) => setOutcomeFilter(e.target.value as OutcomeFilter)}
            sx={{ minWidth: 165 }}
          >
            <MenuItem value="All">All Outcomes</MenuItem>
            <MenuItem value="Completed">Completed</MenuItem>
            <MenuItem value="Incompleted">Incompleted</MenuItem>
            <MenuItem value="Selected">Selected</MenuItem>
            <MenuItem value="Rejected">Rejected</MenuItem>
          </TextField>

          {hasActiveFilter && (
            <Button size="small" variant="text" startIcon={<RestartAltOutlinedIcon fontSize="small" />} onClick={handleResetFilters}>
              Reset
            </Button>
          )}
        </Box>
      </Paper>

      {/* Appraisal Summary KPIs */}
      <Box className="metric-grid metrics-4">
        <StatCard label="Total Evaluated" value={totals.total} icon={<AssessmentOutlinedIcon fontSize="small" />} />
        <StatCard
          label={`Completed (Sel: ${totals.selected} / Rej: ${totals.rejected})`}
          value={totals.completed}
          icon={<CheckCircleOutlineIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Incompleted"
          value={totals.incomplete}
          icon={<EventBusyOutlinedIcon fontSize="small" />}
          accentTone="pending"
        />
        <StatCard label="Average Rating" value={totals.avgRating} icon={<StarOutlineOutlinedIcon fontSize="small" />} />
      </Box>

      {/* Monthly Summary Breakdown */}
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          Appraisal Summary ({periodTitle}{clientFilter !== 'All' ? ` · ${clientFilter}` : ''}{outcomeFilter !== 'All' ? ` · ${outcomeFilter}` : ''})
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Month</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Total Interviews</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Completed</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Selected</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Rejected</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Incompleted</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Avg Rating</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {periodBreakdown.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    No summary data matches the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                periodBreakdown.map((row) => (
                  <TableRow key={row.periodLabel}>
                    <TableCell className="font-mono-tabular" sx={{ fontWeight: 700 }}>{row.periodLabel}</TableCell>
                    <TableCell>{row.total}</TableCell>
                    <TableCell>{row.completed}</TableCell>
                    <TableCell>{row.selected}</TableCell>
                    <TableCell>{row.rejected}</TableCell>
                    <TableCell>{row.incomplete}</TableCell>
                    <TableCell className="font-mono-tabular">{row.avgRating}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={filteredHistory.length}
          page={historyPage}
          onPageChange={(_, newPage) => setHistoryPage(newPage)}
          rowsPerPage={historyRowsPerPage}
          onRowsPerPageChange={(e) => {
            setHistoryRowsPerPage(parseInt(e.target.value, 10));
            setHistoryPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
        />
      </Paper>

      {/* Evaluation History Records */}
      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          Evaluation History ({filteredHistory.length})
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700, width: 65 }}>Sr. No.</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Job Role</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Date &amp; Time</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Outcome / Decision</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Rating</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedHistory.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                    No evaluation history records found for the selected filters.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedHistory.map((item, idx) => (
                  <TableRow key={item.id} hover>
                    <TableCell className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                      {historyPage * historyRowsPerPage + idx + 1}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{item.candidateName}</TableCell>
                    <TableCell>{item.appliedPosition}</TableCell>
                    <TableCell><ClientName name={item.clientName} /></TableCell>
                    <TableCell className="font-mono-tabular">{formatDateTime(item.dateIso, tz)}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                        {item.completionOutcome === 'Incomplete' ? (
                          <Box
                            component="span"
                            sx={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 0.75,
                              px: 1,
                              py: 0.3,
                              borderRadius: '6px',
                              background: 'var(--color-pending-soft)',
                              border: '1px solid var(--color-pending-border)',
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                            }}
                          >
                            <Box
                              component="span"
                              sx={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                backgroundColor: 'var(--color-pending)',
                                flexShrink: 0,
                              }}
                            />
                            <Typography
                              component="span"
                              sx={{
                                fontSize: '0.73rem',
                                fontWeight: 600,
                                color: 'var(--color-pending-text)',
                                lineHeight: 1.2,
                              }}
                            >
                              Incomplete
                            </Typography>
                          </Box>
                        ) : (
                          <StatusBadge status="Completed" />
                        )}
                        {item.candidateDecision && (
                          <Chip
                            size="small"
                            color={item.candidateDecision === 'Selected' ? 'success' : 'error'}
                            variant="outlined"
                            label={item.candidateDecision}
                          />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell className="font-mono-tabular">
                      {item.rating !== null ? `${item.rating} / 5.0` : '—'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={filteredHistory.length}
          page={historyPage}
          onPageChange={(_, newPage) => setHistoryPage(newPage)}
          rowsPerPage={historyRowsPerPage}
          onRowsPerPageChange={(e) => {
            setHistoryRowsPerPage(parseInt(e.target.value, 10));
            setHistoryPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
        />
      </Paper>
    </PageTransition>
  );
};

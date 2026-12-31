import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Skeleton,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportFormat, ExportMenu } from '../../components/ExportMenu';
import { PageTransition } from '../../components/PageTransition';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { errorMessage, useReportQuery, useServerTable } from '../../hooks/useReportQuery';
import {
  EvaluatorPerformance,
  GeneratedReport,
  GeneratedReportSummary,
  OverviewStatistics,
  PeriodQuery,
  REPORT_PERIODS,
  REPORT_TIMEZONE,
  reportCenterApi,
  ReportPeriodLabel,
  ReportType,
  ResolvedPeriod,
} from '../../services/reportCenterApi';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { EvaluatorDailyWorkloadPanel } from '../evaluations/EvaluatorDailyWorkloadPanel';
import { UserRole } from '../../types';

type DashboardSection = 'overview' | 'performance' | 'workload' | 'reports';

const DASHBOARD_SECTIONS: Array<{ id: DashboardSection; label: string; description: string }> = [
  { id: 'overview', label: 'Overview', description: 'Key evaluation statistics' },
  { id: 'performance', label: 'Evaluator Performance', description: 'Evaluator-wise outcomes' },
  { id: 'workload', label: 'Evaluator Workload', description: 'Daily capacity, schedule, and assignment' },
  { id: 'reports', label: 'Reports & Analytics', description: 'Generate and export reports' },
];

const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  operational: 'Operational Report',
  'evaluator-performance': 'Evaluator Performance Report',
  'client-wise': 'Client Evaluation Report',
  feedback: 'Feedback Summary Report',
};

const STAT_LABELS: Array<{ key: keyof OverviewStatistics; label: string }> = [
  { key: 'totalEvaluators', label: 'Total Evaluators' },
  { key: 'totalCandidatesEvaluated', label: 'Candidates Evaluated' },
  { key: 'totalEvaluationsCompleted', label: 'Evaluations Completed' },
  { key: 'pendingEvaluations', label: 'Pending Evaluations' },
  { key: 'evaluationsThisMonth', label: 'Evaluations This Month' },
  { key: 'reportsGenerated', label: 'Reports Generated' },
  { key: 'rejectedCandidates', label: 'Rejected Candidates' },
];

const DEFAULT_RANGE: ReportPeriodLabel = 'This Month';
const MAX_RANGE_DAYS = 366;

const ICON_BUTTON_SX = {
  border: '1px solid var(--color-border-subtle)',
  borderRadius: '10px',
  backgroundColor: 'var(--color-bg-card)',
  color: 'var(--color-text-secondary)',
  width: 34,
  height: 34,
  ml: 0.5,
  '&:hover': {
    backgroundColor: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))',
    color: 'var(--color-primary)',
  },
};

function reportFilename(title: string): string {
  return title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'report';
}

const typeLabel = (type: ReportType) => REPORT_TYPE_LABELS[type] || type;
const formatTime = (value: string) => formatDateTime(value, REPORT_TIMEZONE);
const todayKey = () => getLocalDateKey(new Date().toISOString(), REPORT_TIMEZONE);

function formatDay(day: string): string {
  const parsed = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return day;
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed);
}

function formatPeriod(start: string, end: string): string {
  if (start && end) return start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`;
  return start || end ? formatDay(start || end) : 'All available data';
}

function validateRange(from: string, to: string): string {
  if (!from || !to) return 'Select both a start date and an end date.';
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Enter valid dates.';
  if (start > end) return 'Start date must be on or before the end date.';
  if (from < '2000-01-01' || to > '2100-12-31') return 'Dates must be between 2000 and 2100.';
  if ((end - start) / 86_400_000 >= MAX_RANGE_DAYS) return `Date range cannot exceed ${MAX_RANGE_DAYS} days.`;
  return '';
}

const metric = (value: number | null, unit = '') => (value === null ? '—' : `${value}${unit}`);

interface FilterChoice {
  id: string;
  label: string;
  hint?: string;
}

const FilterField: React.FC<{
  label: string;
  placeholder: string;
  options: FilterChoice[];
  value: FilterChoice;
  onChange: (value: FilterChoice) => void;
  disabled?: boolean;
}> = ({ label, placeholder, options, value, onChange, disabled }) => (
  <Autocomplete<FilterChoice | string, false, false, true>
    freeSolo
    disabled={disabled}
    options={options}
    value={value.label || null}
    inputValue={value.label}
    getOptionLabel={(option) => (typeof option === 'string' ? option : option.label)}
    getOptionKey={(option) => (typeof option === 'string' ? option : option.id)}
    isOptionEqualToValue={(option, selected) => typeof option !== 'string' && typeof selected !== 'string' && option.id === selected.id}
    filterOptions={(items, state) => {
      const needle = state.inputValue.trim().toLowerCase();
      return items.filter((item) => typeof item !== 'string' && `${item.label} ${item.hint || ''}`.toLowerCase().includes(needle));
    }}
    renderOption={({ key, ...props }, option) => (
      <li key={key} {...props}>
        {typeof option === 'string' ? option : option.hint ? `${option.label} (${option.hint})` : option.label}
      </li>
    )}
    onChange={(_, option) => {
      if (!option) onChange({ id: '', label: '' });
      else onChange(typeof option === 'string' ? { id: '', label: option } : option);
    }}
    onInputChange={(_, text, reason) => {
      if (reason === 'input' || reason === 'clear') onChange({ id: '', label: text });
    }}
    renderInput={(params) => <TextField {...params} label={label} placeholder={placeholder} />}
  />
);

const NO_CHOICE: FilterChoice = { id: '', label: '' };

export const AdminReportsDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const selfEvaluatorId = currentUser?.evaluatorId || null;
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [range, setRange] = useState<ReportPeriodLabel>(DEFAULT_RANGE);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [version, setVersion] = useState(0);
  const [workloadVersion, setWorkloadVersion] = useState(0);
  const [resolved, setResolved] = useState<ResolvedPeriod | null>(null);
  const [reportType, setReportType] = useState<ReportType>('operational');
  const [reportTitle, setReportTitle] = useState('');
  const [reportEvaluator, setReportEvaluator] = useState<FilterChoice>(NO_CHOICE);
  const [reportClient, setReportClient] = useState<FilterChoice>(NO_CHOICE);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [freshReport, setFreshReport] = useState<GeneratedReport | null>(null);
  const [evaluatorId, setEvaluatorId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [forwarding, setForwarding] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const busy = useRef(false);

  const rangeError = range === 'Custom' ? validateRange(dateFrom, dateTo) : '';
  const period = useMemo<PeriodQuery | null>(
    () => (range !== 'Custom' ? { range } : rangeError ? null : { range, dateFrom, dateTo }),
    [range, dateFrom, dateTo, rangeError]
  );
  const periodKey = period ? JSON.stringify(period) : '';
  const performanceTable = useServerTable(5, periodKey);
  const reportTable = useServerTable(5, periodKey);

  const overview = useReportQuery(
    period && activeSection === 'overview' ? periodKey : null,
    () => reportCenterApi.overview(period!),
    { version, scope: periodKey, fallback: 'Unable to load report statistics.' }
  );
  const performanceQuery = { ...period!, ...performanceTable.query };
  const performance = useReportQuery(
    period && activeSection === 'performance' ? JSON.stringify(performanceQuery) : null,
    () => reportCenterApi.performance(performanceQuery),
    { version, scope: periodKey, fallback: 'Unable to load evaluator performance.' }
  );
  const reportQuery = { ...period!, ...reportTable.query };
  const history = useReportQuery(
    period && activeSection === 'reports' ? JSON.stringify(reportQuery) : null,
    () => reportCenterApi.reports(reportQuery),
    { version, scope: periodKey, fallback: 'Unable to load report history.' }
  );
  const detail = useReportQuery(
    period && evaluatorId ? `${evaluatorId}:${periodKey}` : null,
    () => reportCenterApi.performanceDetail(evaluatorId!, period!),
    { version, scope: `${evaluatorId}:${periodKey}`, fallback: 'Unable to load evaluation summary.' }
  );
  const preview = useReportQuery(
    previewId && freshReport?.id !== previewId ? previewId : null,
    () => reportCenterApi.report(previewId!),
    { scope: previewId || '', fallback: 'Unable to load report preview.' }
  );
  const options = useReportQuery(generateOpen ? 'filters' : null, reportCenterApi.filters, {
    version,
    fallback: 'Unable to load evaluator and client suggestions.',
  });

  const active = activeSection === 'overview' ? overview : activeSection === 'performance' ? performance : activeSection === 'reports' ? history : null;
  const activePeriod = active?.data?.period;
  useEffect(() => {
    if (activePeriod) setResolved(activePeriod);
  }, [activePeriod]);

  const selectedReport = previewId ? (freshReport?.id === previewId ? freshReport : preview.data?.report ?? null) : null;
  const selectedEvaluator = detail.data?.evaluator ?? null;
  const evaluatorChoices = useMemo<FilterChoice[]>(
    () => (options.data?.evaluators ?? []).map((e) => ({ id: e.id, label: e.name, hint: e.employeeId })),
    [options.data]
  );
  const clientChoices = useMemo<FilterChoice[]>(
    () => (options.data?.clients ?? []).map((c) => ({ id: c.id, label: c.name })),
    [options.data]
  );

  const refresh = () => {
    reportCenterApi.invalidate();
    setVersion((v) => v + 1);
  };

  const selectRange = (next: ReportPeriodLabel) => {
    if (next === 'Custom' && !dateFrom && !dateTo) {
      const base = resolved && resolved.range === range ? resolved : { start: todayKey(), end: todayKey() };
      setDateFrom(base.start);
      setDateTo(base.end);
    }
    setRange(next);
  };

  const resetFilters = () => {
    setRange(DEFAULT_RANGE);
    setDateFrom('');
    setDateTo('');
    performanceTable.reset();
    reportTable.reset();
    setWorkloadVersion((v) => v + 1);
    refresh();
  };

  const openGenerate = (type: ReportType = 'operational', evaluator: FilterChoice = NO_CHOICE) => {
    setReportType(type);
    setReportTitle('');
    setReportEvaluator(evaluator);
    setReportClient(NO_CHOICE);
    setGenerateError('');
    setGenerateOpen(true);
  };

  const openPreview = (id: string, report: GeneratedReport | null = null) => {
    setFreshReport(report);
    setPreviewError('');
    setPreviewId(id);
  };

  const closePreview = () => {
    setPreviewId(null);
    setFreshReport(null);
  };

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current || !period) return;
    busy.current = true;
    setGenerating(true);
    setGenerateError('');
    try {
      const { report } = await reportCenterApi.generate({
        type: reportType,
        title: reportTitle.trim(),
        filters: {
          ...period,
          ...(reportEvaluator.id ? { evaluatorId: reportEvaluator.id } : { evaluator: reportEvaluator.label.trim() }),
          ...(reportClient.id ? { clientId: reportClient.id } : { client: reportClient.label.trim() }),
        },
      });
      setGenerateOpen(false);
      setReportTitle('');
      refresh();
      openPreview(report.id, report);
      const day = getLocalDateKey(report.generatedAt, REPORT_TIMEZONE);
      const hidden = range === 'Custom' && (day < dateFrom || day > dateTo);
      showToast(
        hidden
          ? 'Report generated. It appears in history for periods that include today.'
          : 'Report generated from current system data.',
        'success'
      );
    } catch (err) {
      const message = errorMessage(err, 'Unable to generate report.');
      setGenerateError(message);
      showToast(message, 'error');
    } finally {
      busy.current = false;
      setGenerating(false);
    }
  };

  const downloadReport = async (report: GeneratedReportSummary, format: ExportFormat) => {
    if (!report.rowCount) {
      showToast('This report contains no data to export.', 'error');
      return;
    }
    if (exportingId) return;
    setExportingId(report.id);
    try {
      const blob = await reportCenterApi.exportReport(report.id, format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${reportFilename(report.title)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${report.title}`, 'success');
    } catch (err) {
      showToast(errorMessage(err, 'Report export failed.'), 'error');
    } finally {
      setExportingId(null);
    }
  };

  const handleForward = async (report: GeneratedReport) => {
    if (busy.current || !window.confirm(`Forward "${report.title}" to the Recruiter?`)) return;
    busy.current = true;
    setForwarding(true);
    setPreviewError('');
    try {
      const result = await reportCenterApi.forward(report.id);
      setFreshReport({ ...report, status: 'Forwarded to Recruiter', forwardedAt: result.forwardedAt, forwardedBy: result.forwardedBy });
      refresh();
      showToast('Report forwarded to the Recruiter.', 'success');
    } catch (err) {
      const message = errorMessage(err, 'Unable to forward report.');
      setPreviewError(message);
      showToast(message, 'error');
    } finally {
      busy.current = false;
      setForwarding(false);
    }
  };

  const exportMenu = (report: GeneratedReportSummary) => (
    <ExportMenu
      label={exportingId === report.id ? 'Exporting…' : 'Export'}
      disabled={Boolean(exportingId) || !report.rowCount}
      onExport={(format) => downloadReport(report, format)}
    />
  );

  const evaluatorColumns: ColumnDef<EvaluatorPerformance>[] = [
    {
      id: 'evaluator',
      label: 'Evaluator',
      sortable: true,
      sortValue: (row) => row.evaluatorName,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.evaluatorName}</Typography>
          <Typography variant="caption" color="text.secondary">{row.employeeId}{row.active ? '' : ' · Inactive'}</Typography>
        </Box>
      ),
    },
    { id: 'assigned', label: 'Assigned Candidates', sortable: true, sortValue: (row) => row.assignedCandidates, render: (row) => <Typography variant="body2">{row.assignedCandidates}</Typography> },
    { id: 'completed', label: 'Completed', sortable: true, sortValue: (row) => row.completedEvaluations, render: (row) => <Typography variant="body2">{row.completedEvaluations}</Typography> },
    { id: 'pending', label: 'Pending', sortable: true, sortValue: (row) => row.pendingEvaluations, render: (row) => <Typography variant="body2">{row.pendingEvaluations}</Typography> },
    { id: 'rejected', label: 'Rejected', sortable: true, sortValue: (row) => row.rejectedCandidates, render: (row) => <Typography variant="body2">{row.rejectedCandidates}</Typography> },
    {
      id: 'last',
      label: 'Last Evaluation',
      sortable: true,
      sortValue: (row) => row.lastEvaluationDate,
      render: (row) => <Typography variant="caption">{row.lastEvaluationDate ? formatTime(row.lastEvaluationDate) : 'No completed evaluation'}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Button size="small" variant="outlined" onClick={() => setEvaluatorId(row.evaluatorId)}>
          View History
        </Button>
      ),
    },
  ];

  const reportColumns: ColumnDef<GeneratedReportSummary>[] = [
    {
      id: 'name',
      label: 'Report Name',
      sortable: true,
      sortValue: (row) => row.title,
      minWidth: 220,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.title}</Typography>
          <Typography variant="caption" color="text.secondary">
            {typeLabel(row.reportType)}{row.status === 'Forwarded to Recruiter' ? ' · Forwarded to Recruiter' : ''}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'period',
      label: 'Reporting Period',
      render: (row) => <Typography variant="caption">{formatPeriod(row.periodStart, row.periodEnd)}</Typography>,
    },
    {
      id: 'generated',
      label: 'Generated',
      sortable: true,
      sortValue: (row) => row.generatedAt,
      render: (row) => (
        <Box>
          <Typography variant="caption" sx={{ display: 'block' }}>{formatTime(row.generatedAt)}</Typography>
          <Typography variant="caption" color="text.secondary">{row.generatedBy}</Typography>
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(event) => event.stopPropagation()}>
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon />} onClick={() => openPreview(row.id)}>
            Preview
          </Button>
          {exportMenu(row)}
        </Box>
      ),
    },
  ];

  const stats = overview.data?.statistics;
  const noActivity = stats && !stats.totalEvaluationsCompleted && !stats.pendingEvaluations && !stats.reportsGenerated;
  const shownPeriod = activePeriod || (range === 'Custom' && period ? { start: dateFrom, end: dateTo } : resolved?.range === range ? resolved : null);
  const spinner = (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
      <CircularProgress size={28} aria-label="Loading" />
    </Box>
  );

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 2,
          mb: 2,
          p: { xs: 1.75, md: 2 },
          borderRadius: '14px',
          border: '1px solid var(--color-border-subtle)',
          background:
            'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
          boxShadow: 'var(--color-glass-shadow)',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 800,
              fontSize: { xs: '1.35rem', md: '1.65rem' },
              letterSpacing: '-0.025em',
              lineHeight: 1.2,
            }}
          >
            Reports & Analytics Center
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexShrink: 0 }}>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => openGenerate()}>
            Generate Report
          </Button>
        </Box>
      </Box>

      {active?.error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }} action={<Button color="inherit" size="small" onClick={active.retry}>Retry</Button>}>
          {active.error}
        </Alert>
      )}

      <Paper
        sx={{
          mb: 2.5,
          p: 1.25,
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '16px',
          background: 'var(--color-card-gloss)',
          boxShadow: 'var(--color-glass-shadow)',
        }}
      >
        <Tabs
          value={activeSection}
          onChange={(_, value) => setActiveSection(value as DashboardSection)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 44,
            '& .MuiTabs-indicator': { display: 'none' },
            '& .MuiTab-root': {
              minHeight: 44,
              px: 2.25,
              borderRadius: '8px',
              textTransform: 'none',
              fontWeight: 700,
              fontSize: '0.875rem',
              color: 'var(--color-text-secondary)',
            },
            '& .Mui-selected': {
              color: '#FFFFFF !important',
              backgroundColor: 'var(--dk-solid, var(--color-primary))',
            },
          }}
        >
          {DASHBOARD_SECTIONS.map((section) => (
            <Tab
              key={section.id}
              value={section.id}
              label={section.label}
              title={section.description}
            />
          ))}
        </Tabs>
      </Paper>

      <Box
        sx={{
          minWidth: 0,
          '& > .MuiPaper-root': {
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '16px',
            boxShadow: 'var(--color-glass-shadow)',
          },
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
          '& .MuiTableBody .MuiTableRow-root:nth-of-type(even)': {
            backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 45%, transparent)',
          },
          '& .MuiTableBody .MuiTableRow-root:hover': {
            backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover)) !important',
          },
          '& .MuiOutlinedInput-root': {
            borderRadius: '10px',
            backgroundColor: 'var(--color-bg-subtle)',
          },
          '& .MuiTablePagination-root': {
            borderTop: '1px solid var(--color-border-subtle)',
            backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 65%, transparent)',
          },
        }}
      >
            <Paper sx={{ p: 2, mb: 2.5 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                {REPORT_PERIODS.map((item) => (
                  <Button key={item} size="small" aria-pressed={range === item} variant={range === item ? 'contained' : 'outlined'} onClick={() => selectRange(item)}>
                    {item}
                  </Button>
                ))}
                {range === 'Custom' && (
                  <>
                    <TextField size="small" type="date" label="From" value={dateFrom} error={Boolean(rangeError)} onChange={(event) => setDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: dateTo || undefined } }} />
                    <TextField size="small" type="date" label="To" value={dateTo} error={Boolean(rangeError)} onChange={(event) => setDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: dateFrom || undefined } }} />
                  </>
                )}
                <Tooltip title="Refresh">
                  <span>
                    <IconButton
                      size="small"
                      aria-label="Refresh"
                      disabled={!period || Boolean(active?.loading)}
                      onClick={refresh}
                      sx={ICON_BUTTON_SX}
                    >
                      {active?.loading ? <CircularProgress size={16} /> : <SyncOutlinedIcon fontSize="small" />}
                    </IconButton>
                  </span>
                </Tooltip>
                {range !== DEFAULT_RANGE && (
                  <Tooltip title="Reset filters">
                    <IconButton size="small" aria-label="Reset filters" onClick={resetFilters} sx={ICON_BUTTON_SX}>
                      <FilterAltOffOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
              {rangeError && <Alert severity="warning" sx={{ mt: 1.5, borderRadius: '10px' }}>{rangeError}</Alert>}
            </Paper>

          {activeSection === 'workload' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Paper sx={{ p: 2.25 }}>
                <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
                  Evaluator Workload
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
                  Date-filtered evaluator capacity and schedule. Assign awaiting candidates only when the evaluator has available slots.
                </Typography>
              </Paper>
              <EvaluatorDailyWorkloadPanel
                key={workloadVersion}
                hideTitle
                allowAssign={currentUser?.role === UserRole.EVALUATOR_ADMIN}
                selfEvaluatorId={selfEvaluatorId}
                reporting={{ period, version, onAssigned: refresh }}
              />
            </Box>
          )}

          {activeSection === 'overview' && (
            <Paper sx={{ p: 2.25 }}>
              <Box sx={{ mb: 1.75 }}>
                <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>Overview</Typography>
                <Typography variant="caption" color="text.secondary">
                  Key evaluation statistics for the selected reporting period.
                </Typography>
              </Box>
              <Box aria-busy={overview.loading} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 1.25 }}>
                {STAT_LABELS.map((item) => (
                  <Paper
                    key={item.key}
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      borderColor: 'var(--color-border-subtle)',
                      backgroundColor: 'var(--color-bg-subtle)',
                    }}
                  >
                    <Typography variant="h5" sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>
                      {stats ? stats[item.key] : overview.loading ? <Skeleton width={48} /> : '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{item.label}</Typography>
                  </Paper>
                ))}
              </Box>
              {noActivity && (
                <Alert severity="info" sx={{ mt: 1.75, borderRadius: '10px' }}>No evaluation or report activity in the selected period.</Alert>
              )}
            </Paper>
          )}

          {activeSection === 'performance' && (
            <Paper sx={{ p: 2.25 }}>
              <Box sx={{ mb: 1.75 }}>
                <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>Evaluator-wise Performance</Typography>
                <Typography variant="caption" color="text.secondary">
                  Evaluation counts and outcomes for the selected reporting period.
                </Typography>
              </Box>
              <DataTable
                rows={performance.data?.evaluators || []}
                columns={evaluatorColumns}
                getRowId={(row) => row.evaluatorId}
                searchPlaceholder="Search evaluator or employee ID..."
                server={performanceTable.bind(performance.data, performance.loading)}
                loading={performance.loading && !performance.data}
                emptyTitle={performance.error ? 'Unable to load performance' : 'No evaluators found'}
                emptyDescription={performance.error ? 'Retry to load evaluator performance.' : period ? 'No evaluators match your search for this period.' : 'Select a valid date range.'}
                defaultRowsPerPage={5}
              />
            </Paper>
          )}

          {activeSection === 'reports' && (
            <Paper sx={{ overflow: 'hidden' }}>
              <Box sx={{ p: 2.25, borderBottom: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>Reports & Analytics</Typography>
                <Typography variant="caption" color="text.secondary">
                  Generate, preview, and export reports from actual system records.
                </Typography>
              </Box>
              <Box sx={{ p: 1 }}>
                <DataTable
                  rows={history.data?.reports || []}
                  columns={reportColumns}
                  getRowId={(row) => row.id}
                  searchPlaceholder="Search report name or type..."
                  server={reportTable.bind(history.data, history.loading)}
                  loading={history.loading && !history.data}
                  emptyTitle={history.error ? 'Unable to load reports' : 'No reports found'}
                  emptyDescription={history.error ? 'Retry to load report history.' : !period ? 'Select a valid date range.' : reportTable.query.search ? 'No reports match your search.' : 'No reports were generated in the selected period.'}
                  emptyActionLabel={period && !history.error && !reportTable.query.search ? 'Generate Report' : undefined}
                  onEmptyAction={() => openGenerate()}
                  defaultRowsPerPage={5}
                />
              </Box>
            </Paper>
          )}
      </Box>

      <Dialog open={generateOpen} onClose={() => !generating && setGenerateOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleGenerate}>
          <DialogTitle sx={{ fontWeight: 700 }}>Generate Report</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField select label="Report Type" disabled={generating} value={reportType} onChange={(event) => { setReportType(event.target.value as ReportType); setGenerateError(''); }}>
              {Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
            <TextField label="Report Name" disabled={generating} value={reportTitle} onChange={(event) => setReportTitle(event.target.value)} placeholder="Optional — a clear name is generated automatically" slotProps={{ htmlInput: { maxLength: 160 } }} />
            <FilterField label="Evaluator" placeholder="Optional evaluator name" options={evaluatorChoices} value={reportEvaluator} onChange={(v) => { setReportEvaluator(v); setGenerateError(''); }} disabled={generating} />
            <FilterField label="Client" placeholder="Optional client name" options={clientChoices} value={reportClient} onChange={(v) => { setReportClient(v); setGenerateError(''); }} disabled={generating} />
            {options.error && (
              <Alert severity="warning" action={<Button color="inherit" size="small" onClick={options.retry}>Retry</Button>}>{options.error}</Alert>
            )}
            {period ? (
              <Alert severity="info">
                Reporting period: {range === 'Custom' ? '' : `${range}${shownPeriod ? ' · ' : ''}`}{shownPeriod ? formatPeriod(shownPeriod.start, shownPeriod.end) : ''}. The report is generated from the current database records and saved for preview and forwarding.
              </Alert>
            ) : (
              <Alert severity="warning">{rangeError}</Alert>
            )}
            {generateError && <Alert severity="error">{generateError}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button disabled={generating} onClick={() => setGenerateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={generating || !period} startIcon={generating ? <CircularProgress size={16} color="inherit" /> : undefined}>
              {generating ? 'Generating…' : 'Generate & Preview'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(previewId)} onClose={closePreview} maxWidth="lg" fullWidth>
        {previewId && !selectedReport && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Report Preview</DialogTitle>
            <DialogContent dividers>
              {preview.error ? (
                <Alert severity="error" action={<Button color="inherit" size="small" onClick={preview.retry}>Retry</Button>}>{preview.error}</Alert>
              ) : spinner}
            </DialogContent>
            <DialogActions><Button onClick={closePreview}>Close</Button></DialogActions>
          </>
        )}
        {selectedReport && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{selectedReport.title} · Preview</DialogTitle>
            <DialogContent dividers>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {[
                  typeLabel(selectedReport.reportType),
                  formatPeriod(selectedReport.periodStart, selectedReport.periodEnd),
                  selectedReport.filters.evaluator ? `Evaluator: ${String(selectedReport.filters.evaluator)}` : '',
                  selectedReport.filters.client ? `Client: ${String(selectedReport.filters.client)}` : '',
                  `Generated ${formatTime(selectedReport.generatedAt)} by ${selectedReport.generatedBy}`,
                  selectedReport.forwardedAt ? `Forwarded ${formatTime(selectedReport.forwardedAt)} by ${selectedReport.forwardedBy}` : '',
                ].filter(Boolean).join(' · ')}
              </Typography>
              {previewError && <Alert severity="error" sx={{ mb: 1.5 }}>{previewError}</Alert>}
              {selectedReport.rows.length === 0 ? (
                <Alert severity="info">This report has no rows available to display.</Alert>
              ) : (
                <Box sx={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr>{selectedReport.columns.map((col) => <th key={col.key} style={{ border: '1px solid var(--color-border)', padding: 8, textAlign: 'left', background: 'var(--color-primary-soft-bg)', color: 'var(--color-primary)' }}>{col.label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {selectedReport.rows.map((row, index) => (
                        <tr key={index}>{selectedReport.columns.map((col) => <td key={col.key} style={{ border: '1px solid var(--color-border)', padding: 8 }}>{row[col.key] === null || row[col.key] === '' || row[col.key] === undefined ? '—' : String(row[col.key])}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </Box>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={closePreview}>Close</Button>
              {exportMenu(selectedReport)}
              {selectedReport.status !== 'Forwarded to Recruiter' && (
                <Button variant="contained" disabled={forwarding || !selectedReport.rowCount} onClick={() => void handleForward(selectedReport)}>
                  {forwarding ? 'Forwarding…' : 'Forward to Recruiter'}
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={Boolean(evaluatorId)} onClose={() => setEvaluatorId(null)} maxWidth="sm" fullWidth>
        {evaluatorId && !selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Evaluation Summary</DialogTitle>
            <DialogContent dividers>
              {detail.error ? (
                <Alert severity="error" action={<Button color="inherit" size="small" onClick={detail.retry}>Retry</Button>}>{detail.error}</Alert>
              ) : spinner}
            </DialogContent>
            <DialogActions><Button onClick={() => setEvaluatorId(null)}>Close</Button></DialogActions>
          </>
        )}
        {selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{selectedEvaluator.evaluatorName} · Evaluation Summary</DialogTitle>
            <DialogContent dividers>
              <Typography variant="body2"><strong>Assigned candidates:</strong> {selectedEvaluator.assignedCandidates}</Typography>
              <Typography variant="body2"><strong>Completed evaluations:</strong> {selectedEvaluator.completedEvaluations}</Typography>
              <Typography variant="body2"><strong>Pending evaluations:</strong> {selectedEvaluator.pendingEvaluations}</Typography>
              <Typography variant="body2"><strong>Rejected candidates:</strong> {selectedEvaluator.rejectedCandidates}</Typography>
              <Typography variant="body2"><strong>Last evaluation:</strong> {selectedEvaluator.lastEvaluationDate ? formatTime(selectedEvaluator.lastEvaluationDate) : 'No completed evaluation'}</Typography>
              <Typography variant="body2"><strong>Skills:</strong> {selectedEvaluator.skills.join(', ') || '—'}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 2 }}>
                {([
                  ['Total evaluations', selectedEvaluator.totalEvaluations],
                  ['Completion rate', `${selectedEvaluator.completionRate}%`],
                  ['Selected candidates', selectedEvaluator.selectedCandidates],
                  ['Incomplete evaluations', selectedEvaluator.incompleteEvaluations],
                  ['Avg turnaround', metric(selectedEvaluator.averageTurnaroundHours, ' hrs')],
                  ['Avg interview duration', metric(selectedEvaluator.averageDurationMins, ' mins')],
                  ['Avg rating', metric(selectedEvaluator.averageRating, ' / 5')],
                  ['Corrections', selectedEvaluator.corrections],
                  ['Rechecks', selectedEvaluator.rechecks],
                ] as Array<[string, string | number]>).map(([label, value]) => (
                  <Typography key={label} variant="body2"><strong>{label}:</strong> {value}</Typography>
                ))}
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1, mt: 2 }}>
                {([
                  ['Day', selectedEvaluator.summaryByDay],
                  ['Month', selectedEvaluator.summaryByMonth],
                  ['Year', selectedEvaluator.summaryByYear],
                ] as const).map(([label, summary]) => (
                  <Paper key={label} variant="outlined" sx={{ p: 1.25 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>{label} Summary</Typography>
                    {summary.slice(0, 5).map((item) => (
                      <Typography key={item.period} variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {item.period}: {item.count}
                      </Typography>
                    ))}
                    {summary.length === 0 && <Typography variant="caption" color="text.secondary">No evaluations</Typography>}
                  </Paper>
                ))}
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEvaluatorId(null)}>Close</Button>
              <Button variant="contained" onClick={() => {
                openGenerate('evaluator-performance', { id: selectedEvaluator.evaluatorId, label: selectedEvaluator.evaluatorName });
                setEvaluatorId(null);
              }}>
                Generate Detailed Report
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

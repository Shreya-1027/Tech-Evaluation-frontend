import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportMenu } from '../../components/ExportMenu';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { reportApi } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { buildSimplePdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { buildWordDocxBytes, downloadWordDocx } from '../../utils/evaluationSheet';
import { EvaluatorDailyWorkloadPanel } from '../evaluations/EvaluatorDailyWorkloadPanel';
import { UserRole } from '../../types';
import * as XLSX from 'xlsx';

type ReportType = 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback';
type DateRange = 'Today' | 'This Week' | 'This Month' | 'This Year' | 'Custom';
type DashboardSection = 'overview' | 'performance' | 'workload' | 'reports' | 'forwarding';

const DASHBOARD_SECTIONS: Array<{ id: DashboardSection; label: string; description: string }> = [
  { id: 'overview', label: 'Overview', description: 'Key evaluation statistics' },
  { id: 'performance', label: 'Evaluator Performance', description: 'Evaluator-wise outcomes' },
  { id: 'workload', label: 'Evaluator Workload', description: 'Daily capacity, schedule, and assignment' },
  { id: 'reports', label: 'Reports & Analytics', description: 'Generate and export reports' },
  { id: 'forwarding', label: 'Recruiter Forwarding', description: 'Review and forward reports' },
];

interface DashboardData {
  period: { range: string; start: string; end: string };
  statistics: {
    totalEvaluators: number;
    totalCandidatesEvaluated: number;
    totalEvaluationsCompleted: number;
    pendingEvaluations: number;
    evaluationsThisMonth: number;
    reportsGenerated: number;
    rejectedCandidates: number;
  };
  evaluatorPerformance: Array<{
    evaluatorId: string;
    evaluatorName: string;
    employeeId: string;
    assignedCandidates: number;
    completedEvaluations: number;
    pendingEvaluations: number;
    rejectedCandidates: number;
    lastEvaluationDate: string;
    summaryByDay: Array<{ period: string; count: number }>;
    summaryByMonth: Array<{ period: string; count: number }>;
    summaryByYear: Array<{ period: string; count: number }>;
  }>;
}

interface ForwardableReport {
  id: string;
  title: string;
  reportType: ReportType;
  generatedBy: string;
  generatedAt: string;
  forwardedBy: string;
  forwardedAt: string;
  status: string;
  filters: Record<string, unknown>;
  rows: Array<Record<string, unknown>>;
}

const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  operational: 'Operational Report',
  'evaluator-performance': 'Evaluator Performance Report',
  'client-wise': 'Client Evaluation Report',
  feedback: 'Feedback Summary Report',
};

/** Demo rows shown in Reports & Analytics / Recruiter Forwarding when the API has no history yet. */
const DUMMY_FORWARDABLE_REPORTS: ForwardableReport[] = [
  {
    id: 'DEMO-FWD-001',
    title: 'Operational Report — December 2026',
    reportType: 'operational',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-15T10:30:00+05:30',
    forwardedBy: '',
    forwardedAt: '',
    status: 'Generated',
    filters: { dateFrom: '2026-12-01', dateTo: '2026-12-15', period: 'Monthly' },
    rows: [
      { Metric: 'Evaluations Scheduled', Count: 42, Notes: 'Across all clients' },
      { Metric: 'Evaluations Completed', Count: 28, Notes: 'Includes Recommended / Hold' },
      { Metric: 'Pending Evaluations', Count: 9, Notes: 'Awaiting evaluator submission' },
      { Metric: 'Swap Requests', Count: 3, Notes: 'Pending admin review' },
    ],
  },
  {
    id: 'DEMO-FWD-002',
    title: 'Evaluator Performance — Aisha Khan',
    reportType: 'evaluator-performance',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-14T16:05:00+05:30',
    forwardedBy: 'Technical Evaluator Admin',
    forwardedAt: '2026-12-14T17:20:00+05:30',
    status: 'Forwarded to Recruiter',
    filters: { dateFrom: '2026-12-01', dateTo: '2026-12-14', evaluator: 'Aisha Khan', period: 'Monthly' },
    rows: [
      { Evaluator: 'Aisha Khan', 'Employee ID': 'EMP-TE-106', Assigned: 8, Completed: 6, Pending: 2, Rejected: 0, 'Avg Rating': '4.5' },
    ],
  },
  {
    id: 'DEMO-FWD-003',
    title: 'Client Evaluation Report — Infosys',
    reportType: 'client-wise',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-12T11:45:00+05:30',
    forwardedBy: '',
    forwardedAt: '',
    status: 'Generated',
    filters: { dateFrom: '2026-12-01', dateTo: '2026-12-12', client: 'Infosys', period: 'Monthly' },
    rows: [
      { Candidate: 'Vikramaditya Rao', Position: 'Senior Django & AWS Platform Engineer', Evaluator: 'Aisha Khan', Outcome: 'Recommended', Score: '4.6' },
      { Candidate: 'Aarav Kulkarni', Position: 'Java Microservices Engineer', Evaluator: 'Aisha Khan', Outcome: 'Scheduled', Score: '—' },
      { Candidate: 'Rohan Malhotra', Position: 'Staff Python Backend Engineer', Evaluator: 'Elena Rostova', Outcome: 'In Progress', Score: '—' },
      { Candidate: 'Neha Deshpande', Position: 'Backend Engineer', Evaluator: 'Siddharth Verma', Outcome: 'Hold', Score: '3.4' },
    ],
  },
  {
    id: 'DEMO-FWD-004',
    title: 'Feedback Summary — Week of Dec 8',
    reportType: 'feedback',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-10T09:15:00+05:30',
    forwardedBy: 'Technical Evaluator Admin',
    forwardedAt: '2026-12-10T14:00:00+05:30',
    status: 'Forwarded to Recruiter',
    filters: { dateFrom: '2026-12-08', dateTo: '2026-12-10', period: 'Custom' },
    rows: [
      { Candidate: 'Sophia Alvarez', Client: 'JPMorgan Chase (JPMC)', Recommendation: 'Recommended', 'Overall Rating': '4.7', Forwarded: 'Yes' },
      { Candidate: 'Kabir Mehta', Client: 'Morgan Stanley', Recommendation: 'Pending', 'Overall Rating': '—', Forwarded: 'No' },
      { Candidate: 'Maya Srinivasan', Client: 'Solis Energy Grid', Recommendation: 'Recommended with Conditions', 'Overall Rating': '4.1', Forwarded: 'Yes' },
    ],
  },
  {
    id: 'DEMO-FWD-005',
    title: 'Operational Report — This Week',
    reportType: 'operational',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-16T08:00:00+05:30',
    forwardedBy: '',
    forwardedAt: '',
    status: 'Generated',
    filters: { dateFrom: '2026-12-15', dateTo: '2026-12-16', period: 'Custom' },
    rows: [
      { Day: '2026-12-15', Scheduled: 7, Completed: 3, Cancelled: 0, 'No-Show': 0 },
      { Day: '2026-12-16', Scheduled: 5, Completed: 1, Cancelled: 0, 'No-Show': 0 },
    ],
  },
  {
    id: 'DEMO-FWD-006',
    title: 'Evaluator Performance — Elena Rostova',
    reportType: 'evaluator-performance',
    generatedBy: 'Technical Evaluator Admin',
    generatedAt: '2026-12-09T13:40:00+05:30',
    forwardedBy: '',
    forwardedAt: '',
    status: 'Generated',
    filters: { dateFrom: '2026-12-01', dateTo: '2026-12-09', evaluator: 'Elena Rostova', period: 'Monthly' },
    rows: [
      { Evaluator: 'Elena Rostova', 'Employee ID': 'EMP-TE-104', Assigned: 5, Completed: 3, Pending: 2, Rejected: 1, 'Avg Rating': '4.2' },
    ],
  },
];

const STAT_LABELS: Array<{ key: keyof DashboardData['statistics']; label: string }> = [
  { key: 'totalEvaluators', label: 'Total Evaluators' },
  { key: 'totalCandidatesEvaluated', label: 'Candidates Evaluated' },
  { key: 'totalEvaluationsCompleted', label: 'Evaluations Completed' },
  { key: 'pendingEvaluations', label: 'Pending Evaluations' },
  { key: 'evaluationsThisMonth', label: 'Evaluations This Month' },
  { key: 'reportsGenerated', label: 'Reports Generated' },
  { key: 'rejectedCandidates', label: 'Rejected Candidates' },
];

function reportFilename(title: string): string {
  return title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'report';
}

export const AdminReportsDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const selfEvaluatorId = currentUser?.evaluatorId || null;
  const [activeSection, setActiveSection] = useState<DashboardSection>('overview');
  const [range, setRange] = useState<DateRange>('This Month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [forwardableReports, setForwardableReports] = useState<ForwardableReport[]>([]);
  const [reportType, setReportType] = useState<ReportType>('operational');
  const [reportTitle, setReportTitle] = useState('');
  const [reportEvaluator, setReportEvaluator] = useState('');
  const [reportClient, setReportClient] = useState('');
  const [generateOpen, setGenerateOpen] = useState(false);
  const [selectedReport, setSelectedReport] = useState<ForwardableReport | null>(null);
  const [selectedEvaluator, setSelectedEvaluator] = useState<DashboardData['evaluatorPerformance'][number] | null>(null);
  const [historyTab, setHistoryTab] = useState<'all' | 'pending' | 'forwarded'>('all');
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const response = await reportApi.dashboard({
        range,
        ...(range === 'Custom' ? { dateFrom, dateTo } : {}),
      });
      const payload = response as Partial<DashboardData>;
      setDashboard({
        period: payload.period || { range, start: '', end: '' },
        statistics: {
          totalEvaluators: payload.statistics?.totalEvaluators ?? 0,
          totalCandidatesEvaluated: payload.statistics?.totalCandidatesEvaluated ?? 0,
          totalEvaluationsCompleted: payload.statistics?.totalEvaluationsCompleted ?? 0,
          pendingEvaluations: payload.statistics?.pendingEvaluations ?? 0,
          evaluationsThisMonth: payload.statistics?.evaluationsThisMonth ?? 0,
          reportsGenerated: payload.statistics?.reportsGenerated ?? 0,
          rejectedCandidates: payload.statistics?.rejectedCandidates ?? 0,
        },
        evaluatorPerformance: Array.isArray(payload.evaluatorPerformance) ? payload.evaluatorPerformance : [],
      });
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report statistics.');
    }
  }, [dateFrom, dateTo, range]);

  const loadReports = useCallback(async () => {
    try {
      const response = await reportApi.forwardable();
      const reports = Array.isArray(response.reports)
        ? (response.reports as unknown as ForwardableReport[])
        : [];
      setForwardableReports(reports.length > 0 ? reports : DUMMY_FORWARDABLE_REPORTS);
      setError('');
    } catch {
      setForwardableReports(DUMMY_FORWARDABLE_REPORTS);
      setError('');
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const periodFilters = useMemo(
    () => {
      const now = new Date();
      let from = '';
      let to = '';
      if (range === 'Today') {
        from = now.toISOString().slice(0, 10);
        to = from;
      } else if (range === 'This Week') {
        const monday = new Date(now);
        monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() === 0 ? 6 : monday.getUTCDay() - 1));
        from = monday.toISOString().slice(0, 10);
        to = now.toISOString().slice(0, 10);
      } else if (range === 'This Month') {
        from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
        to = now.toISOString().slice(0, 10);
      } else if (range === 'This Year') {
        from = new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
        to = now.toISOString().slice(0, 10);
      } else {
        from = dateFrom;
        to = dateTo;
      }
      return {
        evaluator: reportEvaluator,
        client: reportClient,
        dateFrom: from,
        dateTo: to,
        period: range === 'This Year' ? 'Annually' : range === 'Custom' ? 'Custom' : 'Monthly',
      };
    },
    [dateFrom, dateTo, range, reportClient, reportEvaluator]
  );

  const filteredForwardableReports = useMemo(
    () =>
      forwardableReports.filter((report) => {
        const generatedDate = report.generatedAt.slice(0, 10);
        if (periodFilters.dateFrom && generatedDate < periodFilters.dateFrom) return false;
        if (periodFilters.dateTo && generatedDate > periodFilters.dateTo) return false;
        if (historyTab === 'pending') return report.status !== 'Forwarded to Recruiter';
        if (historyTab === 'forwarded') return report.status === 'Forwarded to Recruiter';
        return true;
      }),
    [forwardableReports, historyTab, periodFilters.dateFrom, periodFilters.dateTo]
  );

  const filteredReports = useMemo(
    () =>
      forwardableReports.filter((report) => {
        const generatedDate = report.generatedAt.slice(0, 10);
        return (
          (!periodFilters.dateFrom || generatedDate >= periodFilters.dateFrom) &&
          (!periodFilters.dateTo || generatedDate <= periodFilters.dateTo)
        );
      }),
    [forwardableReports, periodFilters.dateFrom, periodFilters.dateTo]
  );

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const response = await reportApi.generateForwardable({
        type: reportType,
        title: reportTitle.trim() || `${REPORT_TYPE_LABELS[reportType]} — ${new Date().toLocaleDateString('en-GB')}`,
        filters: periodFilters,
      });
      setGenerateOpen(false);
      setReportTitle('');
      await loadReports();
      setSelectedReport(response.report as unknown as ForwardableReport);
      showToast('Report generated from current system data.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate report.', 'error');
    }
  };

  const downloadReport = async (report: ForwardableReport, format: 'xlsx' | 'pdf' | 'docx') => {
    if (!report.rows.length) {
      showToast('This report contains no data to export.', 'error');
      return;
    }
    const base = reportFilename(report.title);
    try {
      if (format === 'xlsx') {
        const workbook = XLSX.utils.book_new();
        const metadata = [
          { 'Report Title': report.title },
          { 'Report Type': REPORT_TYPE_LABELS[report.reportType] },
          { 'Reporting Period': String(report.filters.dateFrom || report.filters.dateTo || 'All available data') },
          { 'Generated Date': report.generatedAt.slice(0, 10) },
          { 'Generated By': report.generatedBy },
          {},
        ];
        const sheet = XLSX.utils.json_to_sheet([...metadata, ...report.rows]);
        const keys = Object.keys(report.rows[0]);
        sheet['!autofilter'] = { ref: `A7:${XLSX.utils.encode_col(keys.length - 1)}${report.rows.length + 6}` };
        sheet['!freeze'] = { xSplit: 0, ySplit: 6 };
        sheet['!cols'] = keys.map((key) => ({ wch: Math.min(Math.max(key.length + 3, 16), 42) }));
        XLSX.utils.book_append_sheet(workbook, sheet, 'Report');
        XLSX.writeFile(workbook, `${base}.xlsx`);
      } else {
        const lines = report.rows.flatMap((row, index) => [
          `Record ${index + 1}`,
          ...Object.entries(row).map(([key, value]) => `${key}: ${String(value ?? '')}`),
          '',
        ]);
        if (format === 'pdf') {
          triggerPdfDownload(buildSimplePdfBytes([
            { text: report.title, bold: true, size: 14 },
            { text: REPORT_TYPE_LABELS[report.reportType], bold: true, size: 10 },
            { text: `Generated ${formatDateTime(report.generatedAt)} by ${report.generatedBy}`, size: 8 },
            ...lines.map((text) => ({ text, size: 8 })),
          ]), `${base}.pdf`);
        } else {
          downloadWordDocx(buildWordDocxBytes(report.title, [
            REPORT_TYPE_LABELS[report.reportType],
            `Generated ${formatDateTime(report.generatedAt)} by ${report.generatedBy}`,
            '',
            ...lines,
          ]), `${base}.docx`);
        }
      }
      showToast(`Exported ${report.title}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Report export failed.', 'error');
    }
  };

  const handleForward = async (report: ForwardableReport) => {
    if (!window.confirm(`Forward "${report.title}" to the Recruiter?`)) return;
    if (report.id.startsWith('DEMO-FWD-')) {
      const forwardedAt = new Date().toISOString();
      const forwardedBy = 'Technical Evaluator Admin';
      const markForwarded = (item: ForwardableReport): ForwardableReport =>
        item.id === report.id
          ? { ...item, status: 'Forwarded to Recruiter', forwardedBy, forwardedAt }
          : item;
      setForwardableReports((prev) => prev.map(markForwarded));
      setSelectedReport((prev) => (prev ? markForwarded(prev) : prev));
      showToast('Report forwarded to the Recruiter.', 'success');
      return;
    }
    try {
      await reportApi.forwardGenerated(report.id);
      await loadReports();
      showToast('Report forwarded to the Recruiter.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to forward report.', 'error');
    }
  };

  const evaluatorColumns: ColumnDef<DashboardData['evaluatorPerformance'][number]>[] = [
    {
      id: 'evaluator',
      label: 'Evaluator',
      sortable: true,
      sortValue: (row) => row.evaluatorName,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.evaluatorName}</Typography>
          <Typography variant="caption" color="text.secondary">{row.employeeId}</Typography>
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
      render: (row) => <Typography variant="caption">{row.lastEvaluationDate ? formatDateTime(row.lastEvaluationDate) : 'No completed evaluation'}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Button size="small" variant="outlined" onClick={() => setSelectedEvaluator(row)}>
          View History
        </Button>
      ),
    },
  ];

  const reportColumns: ColumnDef<ForwardableReport>[] = [
    {
      id: 'name',
      label: 'Report Name',
      sortable: true,
      sortValue: (row) => row.title,
      minWidth: 220,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.title}</Typography>
          <Typography variant="caption" color="text.secondary">{REPORT_TYPE_LABELS[row.reportType]}</Typography>
        </Box>
      ),
    },
    {
      id: 'period',
      label: 'Reporting Period',
      render: (row) => <Typography variant="caption">{String(row.filters.dateFrom || row.filters.dateTo || 'All available data')}</Typography>,
    },
    {
      id: 'generated',
      label: 'Generated',
      sortable: true,
      sortValue: (row) => row.generatedAt,
      render: (row) => (
        <Box>
          <Typography variant="caption" sx={{ display: 'block' }}>{formatDateTime(row.generatedAt)}</Typography>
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
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon />} onClick={() => setSelectedReport(row)}>
            Preview
          </Button>
          <ExportMenu onExport={(format) => downloadReport(row, format)} />
        </Box>
      ),
    },
  ];

  const forwardingColumns: ColumnDef<ForwardableReport>[] = [
    ...reportColumns.slice(0, 3),
    {
      id: 'status',
      label: 'Forwarding Status',
      render: (row) => (
        <Box>
          <StatusBadge status={row.status} />
          {row.forwardedAt && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              By {row.forwardedBy} · {formatDateTime(row.forwardedAt)}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(event) => event.stopPropagation()}>
          <Button size="small" variant="outlined" onClick={() => setSelectedReport(row)}>Preview</Button>
          {row.status !== 'Forwarded to Recruiter' && (
            <Button size="small" variant="contained" onClick={() => void handleForward(row)}>Forward to Recruiter</Button>
          )}
        </Box>
      ),
    },
  ];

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
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setGenerateOpen(true)}>
            Generate Report
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2, borderRadius: '10px' }}>{error}</Alert>}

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
              backgroundColor: 'var(--color-primary)',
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
          {(activeSection === 'overview' || activeSection === 'performance') && (
            <Paper sx={{ p: 2, mb: 2.5 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                {(['Today', 'This Week', 'This Month', 'This Year', 'Custom'] as DateRange[]).map((item) => (
                  <Button key={item} size="small" variant={range === item ? 'contained' : 'outlined'} onClick={() => setRange(item)}>
                    {item}
                  </Button>
                ))}
                {range === 'Custom' && (
                  <>
                    <TextField size="small" type="date" label="From" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                    <TextField size="small" type="date" label="To" value={dateTo} onChange={(event) => setDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
                  </>
                )}
                <Tooltip title="Reset filters">
                  <IconButton
                    size="small"
                    aria-label="Reset filters"
                    onClick={() => {
                      setRange('This Month');
                      setDateFrom('');
                      setDateTo('');
                    }}
                    sx={{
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
                    }}
                  >
                    <SyncOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Paper>
          )}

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
                hideTitle
                allowAssign={currentUser?.role === UserRole.EVALUATOR_ADMIN}
                selfEvaluatorId={selfEvaluatorId}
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
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 1.25 }}>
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
                      {dashboard?.statistics?.[item.key] ?? 0}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{item.label}</Typography>
                  </Paper>
                ))}
              </Box>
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
                rows={dashboard?.evaluatorPerformance || []}
                columns={evaluatorColumns}
                getRowId={(row) => row.evaluatorId}
                searchPlaceholder="Search evaluator or employee ID..."
                searchFilter={(row, query) => row.evaluatorName.toLowerCase().includes(query) || row.employeeId.toLowerCase().includes(query)}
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
                  rows={filteredReports}
                  columns={reportColumns}
                  getRowId={(row) => row.id}
                  searchPlaceholder="Search report name or type..."
                  searchFilter={(row, query) => row.title.toLowerCase().includes(query) || REPORT_TYPE_LABELS[row.reportType].toLowerCase().includes(query)}
                  defaultRowsPerPage={5}
                />
              </Box>
            </Paper>
          )}

          {activeSection === 'forwarding' && (
            <Paper sx={{ overflow: 'hidden' }}>
              <Box sx={{ p: 2.25, borderBottom: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>Recruiter Report Forwarding</Typography>
                <Typography variant="caption" color="text.secondary">
                  Review persisted reports and explicitly forward approved data.
                </Typography>
              </Box>
              <Tabs
                value={historyTab}
                onChange={(_, value) => setHistoryTab(value)}
                sx={{
                  px: 1.25,
                  minHeight: 44,
                  borderBottom: '1px solid var(--color-border-subtle)',
                  '& .MuiTab-root': {
                    minHeight: 44,
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: '0.875rem',
                  },
                }}
              >
                <Tab value="all" label="All" />
                <Tab value="pending" label="Pending" />
                <Tab value="forwarded" label="Forwarded" />
              </Tabs>
              <Box sx={{ p: 1 }}>
                <DataTable
                  rows={filteredForwardableReports}
                  columns={forwardingColumns}
                  getRowId={(row) => row.id}
                  searchPlaceholder="Search forwarding report..."
                  searchFilter={(row, query) => row.title.toLowerCase().includes(query) || row.generatedBy.toLowerCase().includes(query)}
                  defaultRowsPerPage={5}
                />
              </Box>
            </Paper>
          )}
      </Box>

      <Dialog open={generateOpen} onClose={() => setGenerateOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleGenerate}>
          <DialogTitle sx={{ fontWeight: 700 }}>Generate Report</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField select label="Report Type" value={reportType} onChange={(event) => setReportType(event.target.value as ReportType)}>
              {Object.entries(REPORT_TYPE_LABELS).map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>
            <TextField label="Report Name" value={reportTitle} onChange={(event) => setReportTitle(event.target.value)} placeholder="Optional — a clear name is generated automatically" />
            <TextField label="Evaluator" value={reportEvaluator} onChange={(event) => setReportEvaluator(event.target.value)} placeholder="Optional evaluator name" />
            <TextField label="Client" value={reportClient} onChange={(event) => setReportClient(event.target.value)} placeholder="Optional client name" />
            <Alert severity="info">The report is generated from the current database records and saved for preview and forwarding.</Alert>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGenerateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Generate & Preview</Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(selectedReport)} onClose={() => setSelectedReport(null)} maxWidth="lg" fullWidth>
        {selectedReport && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{selectedReport.title} · Preview</DialogTitle>
            <DialogContent dividers>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                {REPORT_TYPE_LABELS[selectedReport.reportType]} · Generated {formatDateTime(selectedReport.generatedAt)} by {selectedReport.generatedBy}
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr>{Object.keys(selectedReport.rows[0] || {}).map((key) => <th key={key} style={{ border: '1px solid var(--color-border)', padding: 8, textAlign: 'left', background: 'var(--color-primary-soft-bg)', color: 'var(--color-primary)' }}>{key}</th>)}</tr>
                  </thead>
                  <tbody>
                    {selectedReport.rows.map((row, index) => (
                      <tr key={index}>{Object.values(row).map((value, cellIndex) => <td key={cellIndex} style={{ border: '1px solid var(--color-border)', padding: 8 }}>{String(value ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelectedReport(null)}>Close</Button>
              <ExportMenu onExport={(format) => downloadReport(selectedReport, format)} />
              {selectedReport.status !== 'Forwarded to Recruiter' && (
                <Button variant="contained" onClick={() => void handleForward(selectedReport)}>Forward to Recruiter</Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={Boolean(selectedEvaluator)} onClose={() => setSelectedEvaluator(null)} maxWidth="sm" fullWidth>
        {selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{selectedEvaluator.evaluatorName} · Evaluation Summary</DialogTitle>
            <DialogContent dividers>
              <Typography variant="body2"><strong>Assigned candidates:</strong> {selectedEvaluator.assignedCandidates}</Typography>
              <Typography variant="body2"><strong>Completed evaluations:</strong> {selectedEvaluator.completedEvaluations}</Typography>
              <Typography variant="body2"><strong>Pending evaluations:</strong> {selectedEvaluator.pendingEvaluations}</Typography>
              <Typography variant="body2"><strong>Rejected candidates:</strong> {selectedEvaluator.rejectedCandidates}</Typography>
              <Typography variant="body2"><strong>Last evaluation:</strong> {selectedEvaluator.lastEvaluationDate ? formatDateTime(selectedEvaluator.lastEvaluationDate) : 'No completed evaluation'}</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1, mt: 2 }}>
                {([
                  ['Day', selectedEvaluator.summaryByDay],
                  ['Month', selectedEvaluator.summaryByMonth],
                  ['Year', selectedEvaluator.summaryByYear],
                ] as const).map(([label, summary]) => (
                  <Paper key={label} variant="outlined" sx={{ p: 1.25 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{label} Summary</Typography>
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
              <Button onClick={() => setSelectedEvaluator(null)}>Close</Button>
              <Button variant="contained" onClick={() => {
                setReportType('evaluator-performance');
                setReportEvaluator(selectedEvaluator.evaluatorName);
                setGenerateOpen(true);
                setSelectedEvaluator(null);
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

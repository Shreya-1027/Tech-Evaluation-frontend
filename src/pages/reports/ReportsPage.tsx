import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  TextField,
  Typography,
  Alert,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { PageTransition } from '../../components/PageTransition';
import { MarketScopeType, ReportRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { reportApi } from '../../services/apiClient';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useEmployeeTypeStore } from '../../services/employeeTypeStorage';
import * as XLSX from 'xlsx';
import { buildSimplePdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { buildWordDocxBytes, downloadWordDocx } from '../../utils/evaluationSheet';
import { ExportMenu } from '../../components/ExportMenu';
import { AdminReportsDashboard } from './AdminReportsDashboard';

const REPORT_TYPES: ReportRecord['reportType'][] = [
  'Client-wise Evaluation Report',
  'Evaluator Performance Report',
  'Slot-wise Interview Report',
  'Interview Completion Report',
  'Evaluator Allocation and Utilization Report',
  'Team-wise Evaluation Report',
  'Approved Evaluation Report',
  'Pending Approval Report',
  'Department-wise Report',
  'Evaluation Status Report',
  'Market-wise Report',
  'Technical Feedback Report',
  'Candidate Evaluation Report',
  'Monthly Evaluation Report',
  'Audit Report',
];

const LegacyReportsPage: React.FC = () => {
  const { reports, departments, clients, evaluators, generateReport, retryReportJob } = useAppState();
  const { currentUser } = useAuth();
  const [employeeTypes] = useEmployeeTypeStore();
  const { showToast } = useToast();
  const showCombinedMarketOption = currentUser?.role === UserRole.MAIN_ADMIN
    || currentUser?.role === UserRole.EVALUATOR_ADMIN
    || currentUser?.role === UserRole.FINANCE_AUDITOR;
  const employmentTypeOptions = showCombinedMarketOption
    ? employeeTypes.map((type) => type.name)
    : ['Full-Time', 'Freelance'];

  const [typeFilter, setTypeFilter] = useState('All');
  const [marketFilter, setMarketFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [periodFilter, setPeriodFilter] = useState<'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annually' | 'Custom'>('Annually');
  const [employeeIdFilter, setEmployeeIdFilter] = useState('');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [previewReport, setPreviewReport] = useState<ReportRecord | null>(null);

  // Generate report modal
  const [genOpen, setGenOpen] = useState(false);
  const [reportType, setReportType] = useState<ReportRecord['reportType']>('Candidate Evaluation Report');
  const [title, setTitle] = useState('');
  const [dept, setDept] = useState('All Departments');
  const [market, setMarket] = useState<MarketScopeType | 'All'>('All');
  const [clientName, setClientName] = useState('All Clients');
  const [evaluatorName, setEvaluatorName] = useState('');
  const [simulateFail, setSimulateFail] = useState(false);
  const [forwardDialogOpen, setForwardDialogOpen] = useState(false);
  const [forwardType, setForwardType] = useState<'operational' | 'evaluator-performance' | 'client-wise' | 'feedback'>('operational');
  const [forwardTitle, setForwardTitle] = useState('');
  const [forwardableReports, setForwardableReports] = useState<Array<Record<string, unknown>>>([]);
  const [selectedForwardReport, setSelectedForwardReport] = useState<Record<string, unknown> | null>(null);
  const [reportError, setReportError] = useState('');

  const refreshForwardableReports = async () => {
    try {
      const response = await reportApi.forwardable();
      setForwardableReports(response.reports);
      setReportError('');
    } catch (err) { setReportError(err instanceof Error ? err.message : 'Unable to load report forwarding history.'); }
  };

  useEffect(() => { void refreshForwardableReports(); }, []);

  const generateForwardableReport = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const response = await reportApi.generateForwardable({
        type: forwardType,
        title: forwardTitle.trim() || `${forwardType.replace(/-/g, ' ')} report · ${new Date().toLocaleDateString('en-GB')}`,
        filters: {
          client: clientName === 'All Clients' ? '' : clientName, evaluator: evaluatorName,
          employeeId: employeeIdFilter, department: deptFilter === 'All' ? '' : deptFilter,
          market: marketFilter === 'All' ? '' : marketFilter, employmentType: employmentTypeFilter === 'All' ? '' : employmentTypeFilter,
          status: statusFilter === 'All' ? '' : statusFilter, period: periodFilter,
          dateFrom: periodFilter === 'Custom' ? dateFrom : '', dateTo: periodFilter === 'Custom' ? dateTo : '',
        },
      });
      setSelectedForwardReport(response.report);
      setForwardDialogOpen(false); setForwardTitle('');
      await refreshForwardableReports();
      showToast('Report generated from current system data and saved for review.', 'success');
    } catch (err) { showToast(err instanceof Error ? err.message : 'Unable to generate report.', 'error'); }
  };

  const forwardGeneratedReport = async (report: Record<string, unknown>) => {
    if (!window.confirm(`Forward “${String(report.title)}” and its generated data to the Recruiter?`)) return;
    try { await reportApi.forwardGenerated(String(report.id)); await refreshForwardableReports(); showToast('Report forwarded to the Recruiter.', 'success'); }
    catch (err) { showToast(err instanceof Error ? err.message : 'Unable to forward report.', 'error'); }
  };

  const downloadForwardReport = (report: Record<string, unknown>, format: 'xlsx' | 'pdf' | 'docx') => {
    const rows = Array.isArray(report.rows) ? report.rows as Array<Record<string, unknown>> : [];
    if (!rows.length) { showToast('The report is empty and cannot be exported.', 'error'); return; }
    const base = String(report.title || 'evaluation-report').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
    if (format === 'xlsx') {
      const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Report'); XLSX.writeFile(workbook, `${base}.xlsx`);
    } else {
      const lines = [String(report.title), ...rows.map((row) => Object.entries(row).map(([key, value]) => `${key}: ${String(value ?? '')}`).join(' | '))];
      if (format === 'pdf') triggerPdfDownload(buildSimplePdfBytes(lines.map((text, index) => ({ text, bold: index === 0, size: index === 0 ? 14 : 8 }))), `${base}.pdf`);
      else downloadWordDocx(buildWordDocxBytes(String(report.title), lines.slice(1)), `${base}.docx`);
    }
  };

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (typeFilter !== 'All' && r.reportType !== typeFilter) return false;
      if (marketFilter === 'US/UK') {
        if (!['US', 'UK', 'US/UK'].includes(r.market)) return false;
      } else if (marketFilter !== 'All' && r.market !== marketFilter) {
        return false;
      }
      if (deptFilter !== 'All' && r.department !== deptFilter) return false;
      if (periodFilter === 'Custom') {
        const date = r.generatedAt.slice(0, 10);
        if (dateFrom && date < dateFrom) return false;
        if (dateTo && date > dateTo) return false;
      }
      return true;
    });
  }, [reports, typeFilter, marketFilter, deptFilter, periodFilter, dateFrom, dateTo]);

  const downloadExcel = async (type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback', filename: string) => {
    try {
      const blob = await reportApi.downloadExcel(type, {
        client: clientName === 'All Clients' ? '' : clientName,
        evaluator: evaluatorName,
        employeeId: employeeIdFilter,
        department: deptFilter === 'All' ? '' : deptFilter,
        market: marketFilter === 'All' ? '' : marketFilter,
        employmentType: employmentTypeFilter === 'All' ? '' : employmentTypeFilter,
        status: statusFilter === 'All' ? '' : statusFilter,
        period: periodFilter,
        dateFrom: periodFilter === 'Custom' ? dateFrom : '',
        dateTo: periodFilter === 'Custom' ? dateTo : '',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloaded ${filename}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Excel export failed', 'error');
    }
  };

  const downloadReportDocument = async (type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback', format: 'pdf' | 'docx', filename: string) => {
    try {
      const blob = await reportApi.downloadExcel(type, {
        client: clientName === 'All Clients' ? '' : clientName,
        evaluator: evaluatorName,
        employeeId: employeeIdFilter,
        department: deptFilter === 'All' ? '' : deptFilter,
        market: marketFilter === 'All' ? '' : marketFilter,
        employmentType: employmentTypeFilter === 'All' ? '' : employmentTypeFilter,
        status: statusFilter === 'All' ? '' : statusFilter,
        period: periodFilter,
        dateFrom: periodFilter === 'Custom' ? dateFrom : '',
        dateTo: periodFilter === 'Custom' ? dateTo : '',
      });
      const workbook = XLSX.read(await blob.arrayBuffer(), { type: 'array' });
      const rows = workbook.SheetNames.flatMap((name) => {
        const sheetRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, defval: '' });
        return [`${name}`, ...sheetRows.map((row) => row.map((cell) => String(cell ?? '')).join(' | ')), ''];
      });
      if (format === 'pdf') {
        triggerPdfDownload(buildSimplePdfBytes([{ text: filename.replace(/\.[^.]+$/, ''), bold: true, size: 14 }, ...rows.map((text) => ({ text, size: 8 }))]), filename);
      } else {
        downloadWordDocx(buildWordDocxBytes(filename.replace(/\.[^.]+$/, ''), rows), filename);
      }
      showToast(`Downloaded ${filename}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : `Unable to create ${format.toUpperCase()} report`, 'error');
    }
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle = title.trim() || `${reportType} — ${new Date().toLocaleDateString('en-GB')}`;
    generateReport({
      title: resolvedTitle,
      reportType,
      department: dept,
      market,
      clientName,
      evaluatorName: evaluatorName || undefined,
      simulateFail,
    });
    showToast(`Queued "${resolvedTitle}"`, 'info');
    setGenOpen(false);
    setTitle('');
    setSimulateFail(false);
  };

  const columns: ColumnDef<ReportRecord>[] = [
    {
      id: 'id',
      label: 'Report ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'title',
      label: 'Report Title & Type',
      minWidth: 230,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.title}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.reportType}</Typography>
        </Box>
      ),
    },
    {
      id: 'scope',
      label: 'Scope',
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-text-muted)' }}>
          {r.market} · {r.department}
        </Typography>
      ),
    },
    {
      id: 'version',
      label: 'Version',
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 600 }}>v{r.version}</Typography>,
    },
    {
      id: 'status',
      label: 'Job State',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: 'generatedAt',
      label: 'Generated At',
      sortable: true,
      sortValue: (r) => r.generatedAt,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
          {formatDateTime(r.generatedAt)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          {r.status === 'Failed' ? (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<ReplayIcon fontSize="small" />}
              onClick={() => {
                retryReportJob(r.id);
                showToast(`Retrying ${r.id}...`, 'info');
              }}
            >
              Retry
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              startIcon={<VisibilityOutlinedIcon fontSize="small" />}
              onClick={() => setPreviewReport(r)}
            >
              Preview
            </Button>
          )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Reports & Analytics Center
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Generate, preview, version, and export PDF/Excel operational and candidate reports
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 1 }}>
          <Button variant="outlined" onClick={() => setForwardDialogOpen(true)}>Generate Report for Recruiter</Button>
          {([
            ['operational', 'operational-evaluation-report', 'Operational'],
            ['evaluator-performance', 'evaluator-performance-report', 'Evaluator'],
            ['client-wise', 'client-wise-report', 'Client'],
            ['feedback', 'feedback-report', 'Feedback'],
          ] as const).map(([type, base, label]) => currentUser?.role === UserRole.EVALUATOR_ADMIN ? (
            <ExportMenu
              key={type}
              label={`${label} Export`}
              onExport={(format) => {
                if (format === 'xlsx') return downloadExcel(type, `${base}.xlsx`);
                return downloadReportDocument(type, format, `${base}.${format}`);
              }}
            />
          ) : (
            <Box key={type} sx={{ display: 'flex', gap: 0.5 }}>
              <Button variant="outlined" size="small" onClick={() => void downloadExcel(type, `${base}.xlsx`)}>{label} Excel</Button>
              <Button variant="outlined" size="small" onClick={() => void downloadReportDocument(type, 'pdf', `${base}.pdf`)}>{label} PDF</Button>
              <Button variant="outlined" size="small" onClick={() => void downloadReportDocument(type, 'docx', `${base}.docx`)}>{label} Word</Button>
            </Box>
          ))}
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setGenOpen(true)}>
            Generate New Report
          </Button>
        </Box>
      </Box>

      <DataTable
        rows={filteredReports}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search reports by title, ID, or client..."
        searchFilter={(r, q) =>
          r.title.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q)
        }
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Report Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="All">All 9 Report Types</MenuItem>
              {REPORT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Market"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              sx={{ minWidth: 120 }}
            >
              <MenuItem value="All">All</MenuItem>
              <MenuItem value="Domestic">Domestic</MenuItem>
              {showCombinedMarketOption ? (
                <MenuItem value="US/UK">US/UK</MenuItem>
              ) : (
                <>
                  <MenuItem value="US">US</MenuItem>
                  <MenuItem value="UK">UK</MenuItem>
                </>
              )}
            </TextField>
            <TextField
              select
              size="small"
              label="Department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="All">All Departments</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Evaluator"
              value={evaluatorName}
              onChange={(e) => setEvaluatorName(e.target.value)}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value="">All Evaluators</MenuItem>
              {evaluators.map((ev) => (
                <MenuItem key={ev.id} value={ev.name}>{ev.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="Employee ID"
              value={employeeIdFilter}
              onChange={(e) => setEmployeeIdFilter(e.target.value)}
              sx={{ minWidth: 145 }}
            />
            <TextField
              select
              size="small"
              label="Employment"
              value={employmentTypeFilter}
              onChange={(e) => setEmploymentTypeFilter(e.target.value)}
              sx={{ minWidth: 145 }}
            >
              <MenuItem value="All">All Types</MenuItem>
              {employmentTypeOptions.map((type) => (
                <MenuItem key={type} value={type}>{type}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ minWidth: 160 }}
            >
              <MenuItem value="All">All Statuses</MenuItem>
              <MenuItem value="Scheduled">Scheduled</MenuItem>
              <MenuItem value="In Progress">In Progress</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="Cancelled">Cancelled</MenuItem>
              <MenuItem value="Pending Assignment">Pending Assignment</MenuItem>
              <MenuItem value="Evaluation Requested">Evaluation Requested</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Reporting Period"
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as typeof periodFilter)}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="Monthly">Monthly</MenuItem>
              <MenuItem value="Quarterly">Quarterly</MenuItem>
              <MenuItem value="Half-Yearly">Half-Yearly</MenuItem>
              <MenuItem value="Annually">Annually</MenuItem>
              <MenuItem value="Custom">Custom</MenuItem>
            </TextField>
            {periodFilter === 'Custom' && (
              <DateRangeFilter
                label="Custom Report Date"
                appliedFrom={dateFrom}
                appliedTo={dateTo}
                onApply={(from, to) => {
                  setDateFrom(from);
                  setDateTo(to);
                }}
                onClear={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
              />
            )}
          </>
        }
      />

      {/* Generate Report Dialog */}
      <Dialog open={genOpen} onClose={() => setGenOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleGenerate}>
          <DialogTitle sx={{ fontWeight: 700 }}>Generate Report Job</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Report Type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportRecord['reportType'])}
            >
              {REPORT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Custom Report Title"
              placeholder="Leave blank for automatic naming"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                select
                label="Market"
                value={market}
                onChange={(e) => setMarket(e.target.value as MarketScopeType | 'All')}
              >
                <MenuItem value="All">All Markets</MenuItem>
                <MenuItem value="Domestic">Domestic</MenuItem>
                {showCombinedMarketOption ? (
                  <MenuItem value="US/UK">US/UK</MenuItem>
                ) : (
                  <>
                    <MenuItem value="US">US</MenuItem>
                    <MenuItem value="UK">UK</MenuItem>
                  </>
                )}
              </TextField>
              <TextField
                select
                label="Department"
                value={dept}
                onChange={(e) => setDept(e.target.value)}
              >
                <MenuItem value="All Departments">All Departments</MenuItem>
                {departments.map((d) => (
                  <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              >
                <MenuItem value="All Clients">All Clients</MenuItem>
                {clients.map((c) => (
                  <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Evaluator (Optional)"
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
              >
                <MenuItem value="">All Evaluators</MenuItem>
                {evaluators.map((ev) => (
                  <MenuItem key={ev.id} value={ev.name}>{ev.name}</MenuItem>
                ))}
              </TextField>
            </Box>
            <FormControlLabel
              control={
                <Checkbox
                  checked={simulateFail}
                  onChange={(e) => setSimulateFail(e.target.checked)}
                  size="small"
                />
              }
              label={
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  Simulate worker timeout failure (to test Retry recovery)
                </Typography>
              }
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Start Generation</Button>
          </DialogActions>
        </form>
      </Dialog>

      <ReportPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} />

      {currentUser?.role === UserRole.RECRUITER && (
        <Box sx={{ mt: 3 }}>
          <SubmittedEvaluationOutputs />
        </Box>
      )}

      <Paper sx={{ mt: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Box><Typography variant="h6" sx={{ fontWeight: 700 }}>Recruiter Report Forwarding</Typography><Typography variant="caption" color="text.secondary">Generate and review a persisted snapshot before forwarding it.</Typography></Box>
          <Button size="small" onClick={() => void refreshForwardableReports()}>Refresh</Button>
        </Box>
        {reportError && <Alert severity="error" sx={{ mx: 2, mb: 1 }}>{reportError}</Alert>}
        <TableContainer sx={{ maxHeight: 420 }}><Table size="small" stickyHeader><TableHead><TableRow>{['Report', 'Generated by', 'Generated', 'Status', 'Actions'].map((label) => <TableCell key={label} sx={{ fontWeight: 700 }}>{label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{forwardableReports.map((report) => <TableRow key={String(report.id)} hover>
            <TableCell>{String(report.title)}<Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{String(report.id)} · {String(report.reportType)}</Typography></TableCell>
            <TableCell>{String(report.generatedBy)}</TableCell><TableCell>{formatDateTime(String(report.generatedAt))}</TableCell><TableCell><StatusBadge status={String(report.status)} />{Boolean(report.forwardedAt) && <Typography variant="caption" sx={{ display: 'block' }}>By {String(report.forwardedBy)} · {formatDateTime(String(report.forwardedAt))}</Typography>}</TableCell>
            <TableCell><Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}><Button size="small" onClick={() => setSelectedForwardReport(report)}>Preview</Button>{currentUser?.role === UserRole.EVALUATOR_ADMIN ? <ExportMenu onExport={(format) => downloadForwardReport(report, format)} /> : (['xlsx', 'pdf', 'docx'] as const).map((format) => <Button key={format} size="small" onClick={() => downloadForwardReport(report, format)}>{format.toUpperCase()}</Button>)}{report.status === 'Generated' && <Button size="small" variant="contained" onClick={() => void forwardGeneratedReport(report)}>Forward to Recruiter</Button>}</Box></TableCell>
          </TableRow>)}{forwardableReports.length === 0 && <TableRow><TableCell colSpan={5} align="center">No reports have been generated for forwarding.</TableCell></TableRow>}</TableBody>
        </Table></TableContainer>
      </Paper>

      <Dialog open={forwardDialogOpen} onClose={() => setForwardDialogOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={(event) => void generateForwardableReport(event)}><DialogTitle sx={{ fontWeight: 700 }}>Generate report snapshot</DialogTitle><DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
          <Alert severity="info">Report data is generated from the system and saved for review. Empty reports cannot be forwarded.</Alert>
          <TextField select label="Report type" value={forwardType} onChange={(event) => setForwardType(event.target.value as typeof forwardType)}>
            <MenuItem value="operational">Candidate Evaluation / Operational</MenuItem><MenuItem value="evaluator-performance">Technical Evaluation / Evaluator Performance</MenuItem><MenuItem value="client-wise">Client-wise Evaluation</MenuItem><MenuItem value="feedback">Evaluator Feedback</MenuItem>
          </TextField><TextField label="Report title" value={forwardTitle} onChange={(event) => setForwardTitle(event.target.value)} />
        </DialogContent><DialogActions><Button onClick={() => setForwardDialogOpen(false)}>Cancel</Button><Button type="submit" variant="contained">Generate and Preview</Button></DialogActions></form>
      </Dialog>

      <Dialog open={Boolean(selectedForwardReport)} onClose={() => setSelectedForwardReport(null)} maxWidth="lg" fullWidth>
        {selectedForwardReport && <><DialogTitle>{String(selectedForwardReport.title)} · Preview</DialogTitle><DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Generated {formatDateTime(String(selectedForwardReport.generatedAt))} by {String(selectedForwardReport.generatedBy)} · {String(selectedForwardReport.status)}</Typography>
          <TableContainer sx={{ maxHeight: 500 }}><Table size="small" stickyHeader><TableHead><TableRow>{Object.keys((Array.isArray(selectedForwardReport.rows) ? selectedForwardReport.rows[0] : {}) as Record<string, unknown>).map((key) => <TableCell key={key} sx={{ fontWeight: 700 }}>{key}</TableCell>)}</TableRow></TableHead><TableBody>{(Array.isArray(selectedForwardReport.rows) ? selectedForwardReport.rows as Array<Record<string, unknown>> : []).map((row, index) => <TableRow key={index}>{Object.values(row).map((value, cellIndex) => <TableCell key={cellIndex}>{String(value ?? '')}</TableCell>)}</TableRow>)}</TableBody></Table></TableContainer>
        </DialogContent><DialogActions><Button onClick={() => setSelectedForwardReport(null)}>Close</Button>{currentUser?.role === UserRole.EVALUATOR_ADMIN ? <ExportMenu onExport={(format) => downloadForwardReport(selectedForwardReport, format)} /> : (['xlsx', 'pdf', 'docx'] as const).map((format) => <Button key={format} onClick={() => downloadForwardReport(selectedForwardReport, format)}>{format.toUpperCase()}</Button>)}{selectedForwardReport.status === 'Generated' && <Button variant="contained" onClick={() => void forwardGeneratedReport(selectedForwardReport)}>Forward to Recruiter</Button>}</DialogActions></>}
      </Dialog>
    </PageTransition>
  );
};

export const ReportsPage: React.FC = () => {
  const { currentUser } = useAuth();
  return currentUser?.role === UserRole.EVALUATOR_ADMIN
    ? <AdminReportsDashboard />
    : <LegacyReportsPage />;
};

import React, { useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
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
  Menu,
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
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useTablePagination } from '../../hooks/useTablePagination';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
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

const RECRUITER_DEMO_REPORTS: ReportRecord[] = [
  { id: 'DEMO-RPT-001', title: 'Candidate Evaluation Report — Aditi Rao', reportType: 'Candidate Evaluation Report', evaluationId: 'EVAL-DEMO-001', candidateId: 'CAND-DEMO-001', candidateName: 'Aditi Rao', submittedBy: 'Kavita Menon', department: 'Backend Engineering', market: 'Domestic', clientName: 'Infosys', evaluatorName: 'Kavita Menon', employeeId: 'EV-1042', employmentType: 'Full-Time', generatedBy: 'Kavita Menon', generatedAt: '2026-12-14T09:30:00+05:30', status: 'Completed', version: 1, fileSize: '524 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.6 / 5' }, { label: 'Recommendation', value: 'Recommended' }, { label: 'Technical Skills', value: '4.8 / 5' }, { label: 'Problem Solving', value: '4.5 / 5' }], notes: 'Strong backend fundamentals with clear experience designing reliable APIs. Recommended for the Senior Backend Engineer role.' },
  { id: 'DEMO-RPT-002', title: 'Technical Feedback Report — Noah Williams', reportType: 'Technical Feedback Report', evaluationId: 'EVAL-DEMO-002', candidateId: 'CAND-DEMO-002', candidateName: 'Noah Williams', submittedBy: 'Marcus Lee', department: 'Cloud Infrastructure', market: 'US', clientName: 'Oakridge Health', evaluatorName: 'Marcus Lee', employeeId: 'EV-2081', employmentType: 'Full-Time', generatedBy: 'Marcus Lee', generatedAt: '2026-12-12T16:15:00-05:00', status: 'Feedback Submitted', version: 1, fileSize: '438 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.2 / 5' }, { label: 'Recommendation', value: 'Recommended with Conditions' }, { label: 'Cloud Architecture', value: '4.4 / 5' }, { label: 'Security', value: '4.0 / 5' }], notes: 'Demonstrated practical cloud architecture knowledge. Follow-up should focus on incident response and production security controls.' },
  { id: 'DEMO-RPT-003', title: 'Candidate Evaluation Report — Sophie Laurent', reportType: 'Candidate Evaluation Report', evaluationId: 'EVAL-DEMO-003', candidateId: 'CAND-DEMO-003', candidateName: 'Sophie Laurent', submittedBy: 'Daniel Hughes', department: 'Frontend Engineering', market: 'UK', clientName: 'Harbormark Media', evaluatorName: 'Daniel Hughes', employeeId: 'EV-3177', employmentType: 'Freelance', generatedBy: 'Daniel Hughes', generatedAt: '2026-12-11T11:00:00Z', status: 'Approved', version: 2, fileSize: '612 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.8 / 5' }, { label: 'Recommendation', value: 'Recommended' }, { label: 'UI Engineering', value: '4.9 / 5' }, { label: 'Accessibility', value: '4.6 / 5' }], notes: 'Approved evaluation. Excellent component architecture and accessibility practice, with strong communication throughout the interview.' },
  { id: 'DEMO-RPT-004', title: 'Monthly Evaluation Report — December 2026', reportType: 'Monthly Evaluation Report', evaluationId: 'EVAL-DEMO-004', candidateId: 'CAND-DEMO-004', candidateName: 'Ethan Patel', submittedBy: 'Priya Shah', department: 'Data & Analytics', market: 'Domestic', clientName: 'Crestline Logistics', evaluatorName: 'Priya Shah', employeeId: 'EV-1136', employmentType: 'Full-Time', generatedBy: 'Priya Shah', generatedAt: '2026-12-09T14:45:00+05:30', status: 'Under Review', version: 1, fileSize: '391 KB', summaryMetrics: [{ label: 'Overall Rating', value: '3.9 / 5' }, { label: 'Recommendation', value: 'Borderline Fit' }, { label: 'SQL & Modeling', value: '4.1 / 5' }, { label: 'Communication', value: '3.7 / 5' }], notes: 'Awaiting review. Candidate showed strong SQL ability; reviewer attention requested for communication and trade-off explanations.' },
  { id: 'DEMO-RPT-005', title: 'Technical Feedback Report — Olivia Chen', reportType: 'Technical Feedback Report', evaluationId: 'EVAL-DEMO-005', candidateId: 'CAND-DEMO-005', candidateName: 'Olivia Chen', submittedBy: 'Ravi Iyer', department: 'Quality & Security', market: 'US', clientName: 'Morgan Stanley', evaluatorName: 'Ravi Iyer', employeeId: 'EV-2214', employmentType: 'Freelance', generatedBy: 'Ravi Iyer', generatedAt: '2026-12-08T10:20:00-05:00', status: 'Correction Required', version: 1, fileSize: '477 KB', summaryMetrics: [{ label: 'Overall Rating', value: '3.5 / 5' }, { label: 'Recommendation', value: 'Borderline Fit' }, { label: 'Test Coverage', value: '3.8 / 5' }, { label: 'Threat Modeling', value: '3.2 / 5' }], notes: 'Returned for correction: add specific examples supporting the threat-modeling assessment and clarify the testing depth.' },
  { id: 'DEMO-RPT-006', title: 'Candidate Evaluation Report — Oliver Grant', reportType: 'Candidate Evaluation Report', evaluationId: 'EVAL-DEMO-006', candidateId: 'CAND-DEMO-006', candidateName: 'Oliver Grant', submittedBy: 'Amelia Brooks', department: 'Backend Engineering', market: 'UK', clientName: 'Northstar Digital', evaluatorName: 'Amelia Brooks', employeeId: 'EV-3205', employmentType: 'Full-Time', generatedBy: 'Amelia Brooks', generatedAt: '2026-12-06T13:10:00Z', status: 'Completed', version: 1, fileSize: '506 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.4 / 5' }, { label: 'Recommendation', value: 'Recommended' }, { label: 'System Design', value: '4.5 / 5' }, { label: 'Reliability', value: '4.3 / 5' }], notes: 'Completed successfully. Clear system-design reasoning and a sound approach to service reliability.' },
  { id: 'DEMO-RPT-007', title: 'Evaluator Performance Report — December 2026', reportType: 'Evaluator Performance Report', evaluationId: 'EVAL-DEMO-007', candidateId: 'CAND-DEMO-007', candidateName: 'Isabella Moore', submittedBy: 'Neha Kulkarni', department: 'Cloud Infrastructure', market: 'Domestic', clientName: 'BluePeak Financial', evaluatorName: 'Neha Kulkarni', employeeId: 'EV-1198', employmentType: 'Full-Time', generatedBy: 'Neha Kulkarni', generatedAt: '2026-12-04T12:05:00+05:30', status: 'Processing', version: 1, fileSize: '—', summaryMetrics: [{ label: 'Overall Rating', value: '4.1 / 5' }, { label: 'Recommendation', value: 'Recommended' }, { label: 'Cloud Operations', value: '4.2 / 5' }, { label: 'Automation', value: '4.0 / 5' }], notes: 'Report file is being prepared. Current evaluation feedback is available for preview.' },
  { id: 'DEMO-RPT-008', title: 'Candidate Evaluation Report — Mateo Silva', reportType: 'Candidate Evaluation Report', evaluationId: 'EVAL-DEMO-008', candidateId: 'CAND-DEMO-008', candidateName: 'Mateo Silva', submittedBy: 'Daniel Hughes', department: 'Data & Analytics', market: 'US', clientName: 'Oakridge Health', evaluatorName: 'Daniel Hughes', employeeId: 'EV-3177', employmentType: 'Freelance', generatedBy: 'Daniel Hughes', generatedAt: '2026-12-02T15:40:00-05:00', status: 'Feedback Submitted', version: 1, fileSize: '422 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.0 / 5' }, { label: 'Recommendation', value: 'Recommended with Conditions' }, { label: 'Data Pipelines', value: '4.3 / 5' }, { label: 'Observability', value: '3.8 / 5' }], notes: 'Feedback submitted. Strong pipeline experience; discuss observability ownership and alert quality during the next round.' },
  { id: 'DEMO-RPT-009', title: 'Market-wise Report — UK Product Hiring', reportType: 'Market-wise Report', evaluationId: 'EVAL-DEMO-009', candidateId: 'CAND-DEMO-009', candidateName: 'Amara Okafor', submittedBy: 'Siddharth Verma', department: 'Product Engineering', market: 'UK', clientName: 'Harbormark Media', evaluatorName: 'Siddharth Verma', employeeId: 'EV-3152', employmentType: 'Full-Time', generatedBy: 'Siddharth Verma', generatedAt: '2026-11-28T09:00:00Z', status: 'Completed', version: 1, fileSize: '558 KB', summaryMetrics: [{ label: 'Overall Rating', value: '4.7 / 5' }, { label: 'Recommendation', value: 'Recommended' }, { label: 'Product Thinking', value: '4.8 / 5' }, { label: 'Technical Depth', value: '4.6 / 5' }], notes: 'Completed evaluation with strong product judgment and technical depth. Recommended for the Staff Product Engineer role.' },
  { id: 'DEMO-RPT-010', title: 'Technical Feedback Report — Liam Henderson', reportType: 'Technical Feedback Report', evaluationId: 'EVAL-DEMO-010', candidateId: 'CAND-DEMO-010', candidateName: 'Liam Henderson', submittedBy: 'Marcus Lee', department: 'Backend Engineering', market: 'US', clientName: 'Morgan Stanley', evaluatorName: 'Marcus Lee', employeeId: 'EV-2081', employmentType: 'Full-Time', generatedBy: 'Marcus Lee', generatedAt: '2026-11-25T14:30:00-05:00', status: 'Report Pending', version: 1, fileSize: '—', summaryMetrics: [{ label: 'Overall Rating', value: 'Pending' }, { label: 'Recommendation', value: 'Pending evaluator feedback' }, { label: 'Request Status', value: 'Evaluation completed' }], notes: 'Evaluation is complete and the feedback report is pending submission.' },
];

const LegacyReportsPage: React.FC = () => {
  const { reports: savedReports, evaluations, teams, departments, clients, evaluators, generateReport, retryReportJob } = useAppState();
  const { currentUser } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const scopeLabel = isMainAdmin ? 'Team' : 'Department';
  const allScopes = isMainAdmin ? 'All Teams' : 'All Departments';
  const reportTypes = REPORT_TYPES.map(type => isMainAdmin && type === 'Department-wise Report' ? 'Team-wise Report' : type);
  const reports = useMemo(() => {
    if (!isMainAdmin) return savedReports;
    const teamById = new Map(evaluations.map(e => [e.id, e.team]));
    return savedReports.map((r): ReportRecord => ({
      ...r,
      team: r.team || teamById.get(r.evaluationId || '') || 'Unassigned',
      reportType: r.reportType === 'Department-wise Report' ? 'Team-wise Report' : r.reportType,
      title: r.title.replace('Department-wise Report', 'Team-wise Report'),
    }));
  }, [isMainAdmin, savedReports, evaluations]);
  const [employeeTypes] = useEmployeeTypeStore();
  const { showToast } = useToast();
  const showCombinedMarketOption = currentUser?.role === UserRole.MAIN_ADMIN
    || currentUser?.role === UserRole.EVALUATOR_ADMIN
    || currentUser?.role === UserRole.FINANCE_AUDITOR;
  const employmentTypeOptions = showCombinedMarketOption
    ? employeeTypes.map((type) => type.name)
    : ['Full-Time', 'Freelance'];
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;

  const [typeFilter, setTypeFilter] = useState('All');
  const [marketFilter, setMarketFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [periodFilter, setPeriodFilter] = useState<'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annually' | 'Custom'>('Annually');
  const [employeeIdFilter, setEmployeeIdFilter] = useState('');
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState('All');
  const [recruiterClientFilter, setRecruiterClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [previewReport, setPreviewReport] = useState<ReportRecord | null>(null);
  const [recruiterReports, setRecruiterReports] = useState<ReportRecord[]>(RECRUITER_DEMO_REPORTS);
  const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);

  // Generate report modal
  const [genOpen, setGenOpen] = useState(false);
  const [reportType, setReportType] = useState<ReportRecord['reportType']>('Candidate Evaluation Report');
  const [title, setTitle] = useState('');
  const [dept, setDept] = useState(allScopes);
  const [market, setMarket] = useState<MarketScopeType | 'All'>('All');
  const [clientName, setClientName] = useState('All Clients');
  const [evaluatorName, setEvaluatorName] = useState('');
  const [simulateFail, setSimulateFail] = useState(false);
  const [forwardDialogOpen, setForwardDialogOpen] = useState(false);
  const [forwardType, setForwardType] = useState<'operational' | 'evaluator-performance' | 'client-wise' | 'feedback'>('operational');
  const [forwardTitle, setForwardTitle] = useState('');
  const [forwardableReports, setForwardableReports] = useState<Array<Record<string, unknown>>>([]);
  const forwardablePagination = useTablePagination(forwardableReports);
  const [selectedForwardReport, setSelectedForwardReport] = useState<Record<string, unknown> | null>(null);
  const [reportError, setReportError] = useState('');

  const refreshForwardableReports = async () => {
    try {
      const response = await reportApi.forwardable();
      setForwardableReports(response.reports);
      setReportError('');
    } catch (err) { setReportError(err instanceof Error ? err.message : 'Unable to load report forwarding history.'); }
  };

  useEffect(() => {
    if (!isRecruiter) void refreshForwardableReports();
  }, [isRecruiter]);

  const generateForwardableReport = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const response = await reportApi.generateForwardable({
        type: forwardType,
        title: forwardTitle.trim() || `${forwardType.replace(/-/g, ' ')} report · ${new Date().toLocaleDateString('en-GB')}`,
        filters: {
          client: clientName === 'All Clients' ? '' : clientName, evaluator: evaluatorName,
          employeeId: employeeIdFilter, [isMainAdmin ? 'team' : 'department']: deptFilter === 'All' ? '' : deptFilter,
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

  useEffect(() => {
    if (!isRecruiter) return;
    let active = true;
    reportApi.listRecruiterReports()
      .then(({ reports: rows }) => { if (active) setRecruiterReports(rows); })
      .catch(() => {});
    return () => { active = false; };
  }, [isRecruiter]);

  const filteredReports = useMemo(() => {
    const rows = isRecruiter ? recruiterReports : reports;
    return rows.filter((r) => {
      if (typeFilter !== 'All' && r.reportType !== typeFilter) return false;
      if (marketFilter === 'US/UK') {
        if (!['US', 'UK', 'US/UK'].includes(r.market)) return false;
      } else if (marketFilter !== 'All' && r.market !== marketFilter) {
        return false;
      }
      if (deptFilter !== 'All' && (isMainAdmin ? r.team : r.department) !== deptFilter) return false;
      if (isRecruiter) {
        if (recruiterClientFilter !== 'All' && r.clientName !== recruiterClientFilter) return false;
        if (evaluatorName && r.evaluatorName !== evaluatorName) return false;
        if (employmentTypeFilter !== 'All' && r.employmentType !== employmentTypeFilter) return false;
        if (statusFilter !== 'All' && r.status !== statusFilter) return false;
        const date = r.generatedAt.slice(0, 10);
        if (periodFilter === 'Custom') {
          if (dateFrom && date < dateFrom) return false;
          if (dateTo && date > dateTo) return false;
        } else {
          const months = periodFilter === 'Monthly' ? 1 : periodFilter === 'Quarterly' ? 3 : periodFilter === 'Half-Yearly' ? 6 : 12;
          const start = new Date();
          start.setMonth(start.getMonth() - months);
          if (date && new Date(`${date}T23:59:59`) < start) return false;
        }
      } else if (periodFilter === 'Custom') {
        const date = r.generatedAt.slice(0, 10);
        if (dateFrom && date < dateFrom) return false;
        if (dateTo && date > dateTo) return false;
      }
      return true;
    });
  }, [isMainAdmin, isRecruiter, recruiterReports, reports, typeFilter, marketFilter, deptFilter, periodFilter, dateFrom, dateTo, evaluatorName, employmentTypeFilter, statusFilter, recruiterClientFilter]);

  const downloadExcel = async (type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback', filename: string) => {
    try {
      if (isRecruiter || isMainAdmin) {
        const exportRows: Array<Record<string, unknown>> = filteredReports.map((report) => {
          const overallRating = report.summaryMetrics.find((metric) => metric.label === 'Overall Rating')?.value || '';
          const recommendation = report.summaryMetrics.find((metric) => metric.label === 'Recommendation')?.value || '';
          if (type === 'operational') return {
            'Report Title': report.title, 'Report Type': report.reportType, 'Candidate ID': report.candidateId || '',
            'Candidate Name': report.candidateName || '', 'Client Name': report.clientName, Market: report.market,
            [scopeLabel]: isMainAdmin ? report.team : report.department, 'Report Status': report.status, 'Generated At': report.generatedAt,
            'Submitted By': report.submittedBy || '',
          };
          if (type === 'evaluator-performance') return {
            'Evaluator Name': report.evaluatorName || '', 'Employee ID': report.employeeId || '',
            'Employment Type': report.employmentType || '', [scopeLabel]: isMainAdmin ? report.team : report.department, Market: report.market,
            'Candidate Name': report.candidateName || '', 'Client Name': report.clientName,
            'Report Type': report.reportType, 'Report Status': report.status, 'Overall Rating': overallRating,
          };
          if (type === 'client-wise') return {
            'Client Name': report.clientName, 'Candidate Name': report.candidateName || '',
            'Report Title': report.title, 'Report Type': report.reportType, Market: report.market,
            [scopeLabel]: isMainAdmin ? report.team : report.department, 'Report Status': report.status, 'Generated At': report.generatedAt,
          };
          return {
            'Candidate Name': report.candidateName || '', 'Candidate ID': report.candidateId || '',
            Evaluator: report.evaluatorName || '', 'Submitted By': report.submittedBy || '',
            'Client Name': report.clientName, [scopeLabel]: isMainAdmin ? report.team : report.department, Market: report.market,
            'Overall Rating': overallRating, Recommendation: recommendation, 'Feedback Status': report.status,
            'Feedback Summary': report.notes,
          };
        });
        const exportHeaders: Record<typeof type, string[]> = {
          operational: ['Report Title', 'Report Type', 'Candidate ID', 'Candidate Name', 'Client Name', 'Market', scopeLabel, 'Report Status', 'Generated At', 'Submitted By'],
          'evaluator-performance': ['Evaluator Name', 'Employee ID', 'Employment Type', scopeLabel, 'Market', 'Candidate Name', 'Client Name', 'Report Type', 'Report Status', 'Overall Rating'],
          'client-wise': ['Client Name', 'Candidate Name', 'Report Title', 'Report Type', 'Market', scopeLabel, 'Report Status', 'Generated At'],
          feedback: ['Candidate Name', 'Candidate ID', 'Evaluator', 'Submitted By', 'Client Name', scopeLabel, 'Market', 'Overall Rating', 'Recommendation', 'Feedback Status', 'Feedback Summary'],
        };
        const sheet = XLSX.utils.aoa_to_sheet([
          exportHeaders[type],
          ...exportRows.map((row) => exportHeaders[type].map((header) => String(row[header] ?? ''))),
        ]);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, sheet, type === 'client-wise' ? 'Client Report' : type === 'evaluator-performance' ? 'Evaluator Report' : type === 'feedback' ? 'Feedback Report' : 'Operational Report');
        const file = new Blob([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(`Downloaded ${filename}`, 'success');
        return;
      }
      const blob = await reportApi.downloadExcel(type, {
        reportType: isRecruiter ? typeFilter : 'All',
        client: clientName === 'All Clients' ? '' : clientName,
        evaluator: evaluatorName,
        employeeId: employeeIdFilter,
        [isMainAdmin ? 'team' : 'department']: deptFilter === 'All' ? '' : deptFilter,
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
        [isMainAdmin ? 'team' : 'department']: deptFilter === 'All' ? '' : deptFilter,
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
      department: isMainAdmin ? '' : dept,
      team: isMainAdmin ? dept : undefined,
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

  const recruiterColumns: ColumnDef<ReportRecord>[] = [
    {
      id: 'title',
      label: 'Report Title',
      minWidth: 220,
      render: (r) => <Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{r.title}</Typography><Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.reportType}</Typography></Box>,
    },
    { id: 'candidateName', label: 'Candidate Name', sortable: true, sortValue: (r) => r.candidateName || '', render: (r) => <Typography variant="body2">{r.candidateName || '—'}</Typography> },
    { id: 'submittedBy', label: 'Submitted By', render: (r) => <Typography variant="body2">{r.submittedBy || '—'}</Typography> },
    { id: 'client', label: 'Client Name', sortable: true, sortValue: (r) => r.clientName, render: (r) => <Typography variant="body2">{r.clientName || '—'}</Typography> },
    { id: 'status', label: 'Feedback / Report Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        {r.status === 'Failed' ? <Button size="small" variant="outlined" color="error" startIcon={<ReplayIcon fontSize="small" />} onClick={() => { retryReportJob(r.id); showToast(`Retrying ${r.id}...`, 'info'); }}>Retry</Button>
          : <Button size="small" variant="outlined" disabled={r.status === 'Report Pending'} startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setPreviewReport(r)}>Preview</Button>}
      </Box>,
    },
  ];

  const adminColumns: ColumnDef<ReportRecord>[] = [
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
          {r.market} · {isMainAdmin ? r.team : r.department}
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
  const columns = isRecruiter ? recruiterColumns : adminColumns;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Reports & Analytics Center
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isRecruiter ? 'Review candidate evaluation reports and export filtered records' : 'Generate, preview, version, and export PDF/Excel operational and candidate reports'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 1 }}>
          {isRecruiter ? <>
            <Button variant="outlined" startIcon={<DownloadOutlinedIcon />} endIcon={<ArrowDropDownIcon />} onClick={(event) => setExportAnchor(event.currentTarget)}>Export</Button>
            <Menu anchorEl={exportAnchor} open={Boolean(exportAnchor)} onClose={() => setExportAnchor(null)}>
              <MenuItem onClick={() => { setExportAnchor(null); void downloadExcel('operational', 'operational-evaluation-report.xlsx'); }}>Operational Excel</MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); void downloadExcel('evaluator-performance', 'evaluator-performance-report.xlsx'); }}>Evaluator Excel</MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); void downloadExcel('client-wise', 'client-wise-report.xlsx'); }}>Client Excel</MenuItem>
              <MenuItem onClick={() => { setExportAnchor(null); void downloadExcel('feedback', 'feedback-report.xlsx'); }}>Feedback Excel</MenuItem>
            </Menu>
          </> : <>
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
            <Box key={type} sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, maxWidth: '100%' }}>
              <Button variant="outlined" size="small" onClick={() => void downloadExcel(type, `${base}.xlsx`)}>{label} Excel</Button>
              <Button variant="outlined" size="small" onClick={() => void downloadReportDocument(type, 'pdf', `${base}.pdf`)}>{label} PDF</Button>
              <Button variant="outlined" size="small" onClick={() => void downloadReportDocument(type, 'docx', `${base}.docx`)}>{label} Word</Button>
            </Box>
          ))}
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setGenOpen(true)}>
            Generate New Report
          </Button>
          </>}
        </Box>
      </Box>

      <DataTable
        rows={filteredReports}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder={isRecruiter ? 'Search reports by title, candidate, or client...' : 'Search reports by title, ID, or client...'}
        searchFilter={(r, q) => isRecruiter
          ? r.title.toLowerCase().includes(q) || (r.candidateName || '').toLowerCase().includes(q) || (r.submittedBy || '').toLowerCase().includes(q) || r.clientName.toLowerCase().includes(q)
          : r.title.toLowerCase().includes(q) || r.id.toLowerCase().includes(q) || r.clientName.toLowerCase().includes(q)}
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
              <MenuItem value="All">All Report Types</MenuItem>
              {reportTypes.map((t) => (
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
              label={scopeLabel}
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="All">{allScopes}</MenuItem>
              {(isRecruiter ? [...new Set(recruiterReports.map((r) => r.department).filter(Boolean))] : isMainAdmin ? teams : departments.map((d) => d.name)).map((name) => (
                <MenuItem key={name} value={name}>{name}</MenuItem>
              ))}
            </TextField>
            {isRecruiter && <TextField select size="small" label="Client" value={recruiterClientFilter} onChange={(e) => setRecruiterClientFilter(e.target.value)} sx={{ minWidth: 170 }}>
              <MenuItem value="All">All Clients</MenuItem>
              {[...new Set(recruiterReports.map((r) => r.clientName).filter(Boolean))].map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
            </TextField>}
            <TextField
              select
              size="small"
              label="Evaluator"
              value={evaluatorName}
              onChange={(e) => setEvaluatorName(e.target.value)}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value="">All Evaluators</MenuItem>
              {(isRecruiter ? [...new Set(recruiterReports.map((r) => r.evaluatorName).filter((name): name is string => Boolean(name)))] : evaluators.map((ev) => ev.name)).map((name) => (
                <MenuItem key={name} value={name}>{name}</MenuItem>
              ))}
            </TextField>
            {!isRecruiter && <TextField
              size="small"
              label="Employee ID"
              value={employeeIdFilter}
              onChange={(e) => setEmployeeIdFilter(e.target.value)}
              sx={{ minWidth: 145 }}
            />}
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
              {(isRecruiter ? [...new Set(recruiterReports.map((r) => r.status))] : ['Scheduled', 'In Progress', 'Completed', 'Cancelled', 'Pending Assignment', 'Evaluation Requested']).map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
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
                autoApply={currentUser?.role === UserRole.EVALUATOR_ADMIN}
                hideActionButtons={currentUser?.role === UserRole.EVALUATOR_ADMIN}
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
              {reportTypes.map((t) => (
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
                label={scopeLabel}
                value={dept}
                onChange={(e) => setDept(e.target.value)}
              >
                <MenuItem value={allScopes}>{allScopes}</MenuItem>
                {(isMainAdmin ? teams.map(name => ({ id: name, name })) : departments).map((d) => (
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
                  <MenuItem key={c.id} value={c.name}><ClientName name={c.name} /></MenuItem>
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

      <ReportPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} recruiterMode={isRecruiter} />

      {isRecruiter && (
        <Box sx={{ mt: 3 }}>
          <SubmittedEvaluationOutputs />
        </Box>
      )}

      {!isRecruiter && <>
      <Paper sx={{ mt: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Box><Typography variant="h6" sx={{ fontWeight: 700 }}>Recruiter Report Forwarding</Typography><Typography variant="caption" color="text.secondary">Generate and review a persisted snapshot before forwarding it.</Typography></Box>
          <Button size="small" onClick={() => void refreshForwardableReports()}>Refresh</Button>
        </Box>
        {reportError && <Alert severity="error" sx={{ mx: 2, mb: 1 }}>{reportError}</Alert>}
        <TableContainer sx={{ maxHeight: 420 }}><Table size="small" stickyHeader><TableHead><TableRow>{['Report', 'Generated by', 'Generated', 'Status', 'Actions'].map((label) => <TableCell key={label} sx={{ fontWeight: 700 }}>{label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{forwardablePagination.pagedRows.map((report) => <TableRow key={String(report.id)} hover>
            <TableCell>{String(report.title)}<Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{String(report.id)} · {String(report.reportType)}</Typography></TableCell>
            <TableCell>{String(report.generatedBy)}</TableCell><TableCell>{formatDateTime(String(report.generatedAt))}</TableCell><TableCell><StatusBadge status={String(report.status)} />{Boolean(report.forwardedAt) && <Typography variant="caption" sx={{ display: 'block' }}>By {String(report.forwardedBy)} · {formatDateTime(String(report.forwardedAt))}</Typography>}</TableCell>
            <TableCell><Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}><Button size="small" onClick={() => setSelectedForwardReport(report)}>Preview</Button>{currentUser?.role === UserRole.EVALUATOR_ADMIN ? <ExportMenu onExport={(format) => downloadForwardReport(report, format)} /> : (['xlsx', 'pdf', 'docx'] as const).map((format) => <Button key={format} size="small" onClick={() => downloadForwardReport(report, format)}>{format.toUpperCase()}</Button>)}{report.status === 'Generated' && <Button size="small" variant="contained" onClick={() => void forwardGeneratedReport(report)}>Forward to Recruiter</Button>}</Box></TableCell>
          </TableRow>)}{forwardableReports.length === 0 && <TableRow><TableCell colSpan={5} align="center">No reports have been generated for forwarding.</TableCell></TableRow>}</TableBody>
        </Table></TableContainer>
        <TablePaginationFooter
          count={forwardableReports.length}
          page={forwardablePagination.page}
          rowsPerPage={forwardablePagination.rowsPerPage}
          onPageChange={forwardablePagination.setPage}
          onRowsPerPageChange={forwardablePagination.handleRowsPerPageChange}
        />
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
      </>}
    </PageTransition>
  );
};

export const ReportsPage: React.FC = () => {
  const { currentUser } = useAuth();
  return currentUser?.role === UserRole.EVALUATOR_ADMIN
    ? <AdminReportsDashboard />
    : <LegacyReportsPage />;
};

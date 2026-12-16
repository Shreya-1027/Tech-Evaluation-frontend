import React, { useEffect, useMemo, useState } from 'react';
import {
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
  Menu,
  Paper,
  MenuItem,
  TextField,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { ColumnDef, DataTable } from './DataTable';
import { StatusBadge } from './StatusBadge';
import { feedbackApi } from '../services/apiClient';
import { ClientName } from './ClientName';
import { useToast } from '../context/ToastContext';
import { TechEvaluationSheetCriterion, TechEvaluationSheetImage, TechEvaluationSheetRecord } from '../types';
import { formatDateOnly, formatDateTime } from '../utils/formatters';
import { exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, buildSimplePdfBytes, triggerPdfDownload } from '../utils/pdfExport';
import * as XLSX from 'xlsx';
import { recruiterDemoFeedback, recruiterDemoSheets } from '../mocks/recruiterEvaluationMocks';

interface SharedFeedbackItem {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
  interviewDate: string | null;
  evaluatorName: string;
  incompleteReason: string | null;
  status: string;
  overallRating: number;
  recommendation: string;
  strengths: string;
  areasOfImprovement: string;
  additionalComments: string;
  submittedAt: string | null;
  ratings: Array<{ skillName: string; rating: number; remarks: string }>;
  isDemo?: boolean;
}

interface SubmittedEvaluationOutputsProps {
  candidateId?: string;
  compact?: boolean;
  showSheets?: boolean;
  showFeedbacks?: boolean;
  recruiterReadOnlyFilters?: boolean;
  recruiterTabbedView?: boolean;
}

type SharedTechSheet = TechEvaluationSheetRecord & { appliedPosition?: string; isDemo?: boolean };
type RecruiterDownloadTarget =
  | { type: 'sheet'; record: SharedTechSheet }
  | { type: 'feedback'; record: SharedFeedbackItem };

export const SubmittedEvaluationOutputs: React.FC<SubmittedEvaluationOutputsProps> = ({
  candidateId,
  compact = false,
  showSheets = true,
  showFeedbacks = true,
  recruiterReadOnlyFilters = false,
  recruiterTabbedView = false,
}) => {
  const { showToast } = useToast();
  const [sheets, setSheets] = useState<SharedTechSheet[]>([]);
  const [feedbacks, setFeedbacks] = useState<SharedFeedbackItem[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<SharedTechSheet | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState<SharedFeedbackItem | null>(null);
  const [sheetStatusFilter, setSheetStatusFilter] = useState('All');
  const [sheetMarketFilter, setSheetMarketFilter] = useState('All');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    let active = true;
    feedbackApi
      .listSheets()
      .then((res) => {
        if (!active) return;
        const mapped = (res.sheets || [])
          .filter((s) => String(s.status) === 'Submitted')
          .map((s): SharedTechSheet => ({
            id: String(s.id || s.evaluation_id || ''),
            evaluationId: String(s.evaluation_id || s.evaluationId || ''),
            candidateId: String(s.candidate_id || s.candidateId || ''),
            candidateName: String(s.candidate_name || s.candidateName || ''),
            evaluatorId: String(s.evaluator_id || s.evaluatorId || ''),
            evaluatorName: String(s.evaluator_name || s.evaluatorName || ''),
            department: String(s.department || 'Backend Engineering'),
            market: (s.market as TechEvaluationSheetRecord['market']) || 'Domestic',
            clientName: String(s.client_name || s.clientName || ''),
            appliedPosition: String(s.applied_position || s.appliedPosition || ''),
            skills: Array.isArray(s.skills) ? (s.skills as string[]) : [],
            evaluationDate: String(s.evaluation_date || s.evaluationDate || s.scheduled_start || s.updated_at || ''),
            criteria: Array.isArray(s.criteria) ? (s.criteria as TechEvaluationSheetCriterion[]) : [],
            images: Array.isArray(s.images) ? (s.images as TechEvaluationSheetImage[]) : [],
            overallRating: Number(s.overall_rating ?? s.overallRating ?? 0),
            status: 'Submitted',
            updatedAt: String(s.updated_at || s.updatedAt || ''),
            submittedAt: s.submitted_at
              ? String(s.submitted_at)
              : s.submittedAt
              ? String(s.submittedAt)
              : undefined,
            reportStatus: s.reportStatus ? String(s.reportStatus) : 'Submitted',
          } as TechEvaluationSheetRecord & { reportStatus?: string }));
        setSheets(mapped);
      })
      .catch(() => {});

    feedbackApi
      .list()
      .then((res) => {
        if (!active) return;
        setFeedbacks((res.feedback || []) as unknown as SharedFeedbackItem[]);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const scopedSheets = useMemo(
    () => sheets.filter((s) => {
      if (candidateId && s.candidateId !== candidateId) return false;
      const reportStatus = String((s as TechEvaluationSheetRecord & { reportStatus?: string }).reportStatus || s.status);
      if (recruiterTabbedView && reportStatus !== 'Approved') return false;
      const date = (s.submittedAt || s.updatedAt || '').slice(0, 10);
      if (recruiterReadOnlyFilters && sheetStatusFilter !== 'All' && reportStatus !== sheetStatusFilter) return false;
      if (recruiterReadOnlyFilters && sheetMarketFilter !== 'All' && s.market !== sheetMarketFilter) return false;
      if (recruiterReadOnlyFilters && dateFrom && date && date < dateFrom) return false;
      if (recruiterReadOnlyFilters && dateTo && date && date > dateTo) return false;
      return true;
    }),
    [sheets, candidateId, recruiterReadOnlyFilters, recruiterTabbedView, sheetStatusFilter, sheetMarketFilter, dateFrom, dateTo]
  );

  const scopedFeedbacks = useMemo(
    () => feedbacks.filter((f) => {
      if (candidateId && f.candidateId !== candidateId) return false;
      if (recruiterTabbedView && f.status !== 'Approved') return false;
      if (recruiterReadOnlyFilters && feedbackStatusFilter !== 'All' && f.status !== feedbackStatusFilter) return false;
      const date = (f.submittedAt || '').slice(0, 10);
      if (recruiterReadOnlyFilters && dateFrom && date && date < dateFrom) return false;
      if (recruiterReadOnlyFilters && dateTo && date && date > dateTo) return false;
      return true;
    }),
    [feedbacks, candidateId, recruiterReadOnlyFilters, recruiterTabbedView, feedbackStatusFilter, dateFrom, dateTo]
  );

  const recruiterSheets: SharedTechSheet[] = [...recruiterDemoSheets, ...scopedSheets];
  const recruiterFeedback: SharedFeedbackItem[] = [...recruiterDemoFeedback, ...scopedFeedbacks];

  const [recruiterTab, setRecruiterTab] = useState(0);
  const [recruiterClientFilter, setRecruiterClientFilter] = useState('All');
  const [recruiterMarketFilter, setRecruiterMarketFilter] = useState('All');
  const [recruiterRecommendationFilter, setRecruiterRecommendationFilter] = useState('All');
  const [recruiterDateFrom, setRecruiterDateFrom] = useState('');
  const [recruiterDateTo, setRecruiterDateTo] = useState('');
  const [recruiterSearchResetKey, setRecruiterSearchResetKey] = useState(0);
  const [recruiterDownloadAnchor, setRecruiterDownloadAnchor] = useState<HTMLElement | null>(null);
  const [recruiterDownloadTarget, setRecruiterDownloadTarget] = useState<RecruiterDownloadTarget | null>(null);

  const visibleRecruiterSheets = recruiterSheets.filter((sheet) => {
    const date = sheet.evaluationDate.slice(0, 10);
    return (recruiterClientFilter === 'All' || sheet.clientName === recruiterClientFilter)
      && (recruiterMarketFilter === 'All' || sheet.market === recruiterMarketFilter)
      && (recruiterRecommendationFilter === 'All' || sheet.finalRecommendation === recruiterRecommendationFilter)
      && (!recruiterDateFrom || date >= recruiterDateFrom)
      && (!recruiterDateTo || date <= recruiterDateTo);
  });
  const visibleRecruiterFeedback = recruiterFeedback.filter((feedback) => {
    const date = (feedback.interviewDate || '').slice(0, 10);
    return (recruiterClientFilter === 'All' || feedback.clientName === recruiterClientFilter)
      && (recruiterRecommendationFilter === 'All' || feedback.recommendation === recruiterRecommendationFilter)
      && (!recruiterDateFrom || !date || date >= recruiterDateFrom)
      && (!recruiterDateTo || !date || date <= recruiterDateTo);
  });
  const recruiterClientOptions = Array.from(new Set((recruiterTab === 0 ? recruiterSheets : recruiterFeedback).map((record) => record.clientName)));
  const recruiterRecommendationOptions = Array.from(new Set((recruiterTab === 0 ? recruiterSheets.map((sheet) => sheet.finalRecommendation || '') : recruiterFeedback.map((feedback) => feedback.recommendation)).filter(Boolean)));

  const recruiterToolbarFilters = (
    <>
      <TextField select size="small" label="Client" value={recruiterClientFilter} onChange={(event) => setRecruiterClientFilter(event.target.value)} sx={{ minWidth: 180 }}>
        {['All', ...recruiterClientOptions].map((client) => <MenuItem key={client} value={client}>{client}</MenuItem>)}
      </TextField>
      {recruiterTab === 0 && <TextField select size="small" label="Market" value={recruiterMarketFilter} onChange={(event) => setRecruiterMarketFilter(event.target.value)} sx={{ minWidth: 130 }}>
        {['All', ...Array.from(new Set(recruiterSheets.map((sheet) => sheet.market)))].map((market) => <MenuItem key={market} value={market}>{market}</MenuItem>)}
      </TextField>}
      <TextField select size="small" label="Recommendation" value={recruiterRecommendationFilter} onChange={(event) => setRecruiterRecommendationFilter(event.target.value)} sx={{ minWidth: 185 }}>
        {['All', ...recruiterRecommendationOptions].map((recommendation) => <MenuItem key={recommendation} value={recommendation}>{recommendation}</MenuItem>)}
      </TextField>
      <TextField type="date" size="small" label="Evaluation from" value={recruiterDateFrom} onChange={(event) => setRecruiterDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField type="date" size="small" label="Evaluation to" value={recruiterDateTo} onChange={(event) => setRecruiterDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <Tooltip title="Clear filters">
        <IconButton
          size="small"
          aria-label="Clear filters"
          onClick={() => {
            setRecruiterClientFilter('All');
            setRecruiterMarketFilter('All');
            setRecruiterRecommendationFilter('All');
            setRecruiterDateFrom('');
            setRecruiterDateTo('');
            setRecruiterSearchResetKey((currentKey) => currentKey + 1);
          }}
        >
          <AutorenewIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </>
  );

  const recruiterFilters = recruiterReadOnlyFilters ? (
    <>
      <TextField select size="small" label="Sheet status" value={sheetStatusFilter} onChange={(event) => setSheetStatusFilter(event.target.value)} sx={{ minWidth: 160 }}>
        {['All', 'Submitted', 'Approved', 'Correction Required', 'Additional Information Requested'].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Market" value={sheetMarketFilter} onChange={(event) => setSheetMarketFilter(event.target.value)} sx={{ minWidth: 135 }}>
        {['All', ...Array.from(new Set(sheets.map((sheet) => sheet.market)))].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
      </TextField>
      <TextField type="date" size="small" label="From" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField type="date" size="small" label="To" value={dateTo} onChange={(event) => setDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    </>
  ) : undefined;

  const exportSheetExcel = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be exported.', 'error');
      return;
    }
    if (recruiterTabbedView) {
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{
        Candidate: sheet.candidateName,
        Role: (sheet as SharedTechSheet).appliedPosition || '',
        Client: sheet.clientName,
        Evaluator: sheet.evaluatorName,
        EvaluationDate: formatDateOnly(sheet.evaluationDate),
        SubmissionDate: formatDateTime(sheet.submittedAt || sheet.updatedAt),
        OverallRating: sheet.overallRating,
        FinalRecommendation: sheet.finalRecommendation || '',
        Status: 'Approved and forwarded',
        Strengths: sheet.strengths || '',
        ImprovementAreas: sheet.areasOfImprovement || '',
        OverallRemarks: sheet.additionalComments || '',
        SkillsAssessed: sheet.skills.join(', '),
        RecordType: (sheet as SharedTechSheet).isDemo ? 'DEMO DATA' : 'Approved recruiter record',
      }]), 'Summary');
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(check.filledRows.map((row) => ({ Criterion: row.criterion, Rating: row.rating, Remarks: row.remarks }))), 'Criteria');
      XLSX.writeFile(workbook, `${sheet.candidateName.replace(/[^a-z0-9_-]+/gi, '_')}_${sheet.evaluationId}_evaluation_sheet.xlsx`);
      showToast(`Exported evaluation sheet for ${sheet.candidateName}`, 'success');
      return;
    }
    await exportEvaluationSheetToExcel({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: `${(sheet as SharedTechSheet).isDemo ? 'DEMO DATA | ' : ''}${sheet.skills.join(', ')}`,
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      rows: check.filledRows,
      images: sheet.images || [],
    });
    showToast(`Exported evaluation sheet for ${sheet.candidateName}`, 'success');
  };

  const downloadSheetPdf = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be downloaded as PDF.', 'error');
      return;
    }
    const bytes = recruiterTabbedView
      ? buildSimplePdfBytes([
          { text: 'TECHNICAL EVALUATION SHEET', bold: true, size: 14 },
          ...((sheet as SharedTechSheet).isDemo ? [{ text: 'DEMO DATA — Simulated as approved and forwarded', bold: true, size: 10 }] : []),
          { text: `Candidate: ${sheet.candidateName} | Role: ${(sheet as SharedTechSheet).appliedPosition || ''}`, bold: true, size: 10 },
          { text: `Client: ${sheet.clientName} | Evaluator: ${sheet.evaluatorName}`, size: 9 },
          { text: `Evaluation: ${formatDateOnly(sheet.evaluationDate)} | Submitted: ${formatDateTime(sheet.submittedAt || sheet.updatedAt)}`, size: 9 },
          { text: 'Approval status: Approved and forwarded', size: 9 },
          { text: `Skills: ${sheet.skills.join(', ')}`, size: 9 },
          { text: `Overall rating: ${sheet.overallRating} / 5 | Recommendation: ${sheet.finalRecommendation || '—'}`, bold: true, size: 10 },
          { text: 'Evaluation criteria and remarks', bold: true, size: 11 },
          ...check.filledRows.map((row) => ({ text: `${row.criterion}: ${row.rating} / 5 — ${row.remarks || '—'}`, size: 9 })),
          { text: `Strengths: ${sheet.strengths || '—'}`, size: 9 },
          { text: `Improvement areas: ${sheet.areasOfImprovement || '—'}`, size: 9 },
          { text: `Overall remarks: ${sheet.additionalComments || '—'}`, size: 9 },
        ])
      : buildEvaluationSheetPdfBytes({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: `${(sheet as SharedTechSheet).isDemo ? 'DEMO DATA | ' : ''}${sheet.skills.join(', ')}`,
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      overallRating: sheet.overallRating,
      rows: check.filledRows,
      images: sheet.images || [],
      });
    const safeName = `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`;
    triggerPdfDownload(bytes, safeName);
    showToast(`Downloaded evaluation sheet PDF for ${sheet.candidateName}`, 'success');
  };

  const downloadFeedbackPdf = (feedback: SharedFeedbackItem) => {
    const lines = [
      { text: 'EVALUATION FEEDBACK', bold: true, size: 14 },
      ...(feedback.isDemo ? [{ text: 'DEMO DATA — Simulated as approved and forwarded', bold: true, size: 10 }] : []),
      { text: `Candidate: ${feedback.candidateName}`, bold: true, size: 11 },
      { text: `Evaluation ID: ${feedback.interviewId} | Job Role: ${feedback.appliedPosition}`, size: 9 },
      { text: `Client: ${feedback.clientName} | Evaluator: ${feedback.evaluatorName}`, size: 9 },
      { text: `Evaluation date: ${feedback.interviewDate ? formatDateOnly(feedback.interviewDate) : '—'}`, size: 9 },
      { text: `Submitted: ${feedback.submittedAt ? formatDateTime(feedback.submittedAt) : '—'} | Overall Rating: ${feedback.overallRating} / 5`, size: 9 },
      { text: `Recommendation: ${feedback.recommendation}`, bold: true, size: 10 },
      { text: 'STRENGTHS', bold: true, size: 10 },
      { text: feedback.strengths || '—', size: 9 },
      { text: 'AREAS FOR IMPROVEMENT', bold: true, size: 10 },
      { text: feedback.areasOfImprovement || '—', size: 9 },
      { text: 'ADDITIONAL COMMENTS', bold: true, size: 10 },
      { text: feedback.additionalComments || '—', size: 9 },
      { text: 'SKILL RATINGS', bold: true, size: 10 },
      ...feedback.ratings.map((rating) => ({ text: `${rating.skillName}: ${rating.rating} / 5 — ${rating.remarks || '—'}`, size: 9 })),
    ];
    const safeName = `${feedback.candidateName.replace(/\s+/g, '_')}_${feedback.interviewId}_feedback.pdf`;
    triggerPdfDownload(buildSimplePdfBytes(lines), safeName);
    showToast(`Downloaded evaluation feedback for ${feedback.candidateName}`, 'success');
  };

  const exportFeedbackExcel = (feedback: SharedFeedbackItem) => {
    const rows = feedback.ratings.map((rating) => ({ Competency: rating.skillName, Rating: rating.rating, Remarks: rating.remarks }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
      { Candidate: feedback.candidateName, Role: feedback.appliedPosition, Client: feedback.clientName, Evaluator: feedback.evaluatorName, EvaluationDate: formatDateOnly(feedback.interviewDate || ''), SubmissionDate: feedback.submittedAt ? formatDateTime(feedback.submittedAt) : '', OverallRating: feedback.overallRating, Recommendation: feedback.recommendation, Status: 'Approved and forwarded', RecordType: feedback.isDemo ? 'DEMO DATA' : 'Approved recruiter record', Strengths: feedback.strengths, ImprovementAreas: feedback.areasOfImprovement, OverallRemarks: feedback.additionalComments },
    ]), 'Summary');
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Competencies');
    XLSX.writeFile(workbook, `${feedback.candidateName.replace(/[^a-z0-9_-]+/gi, '_')}_${feedback.interviewId}_feedback.xlsx`);
    showToast(`Exported evaluation feedback for ${feedback.candidateName}`, 'success');
  };

  const openRecruiterDownloadMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    target: RecruiterDownloadTarget
  ) => {
    setRecruiterDownloadAnchor(event.currentTarget);
    setRecruiterDownloadTarget(target);
  };

  const closeRecruiterDownloadMenu = () => {
    setRecruiterDownloadAnchor(null);
    setRecruiterDownloadTarget(null);
  };

  const handleRecruiterDownload = async (format: 'pdf' | 'excel') => {
    const target = recruiterDownloadTarget;
    closeRecruiterDownloadMenu();
    if (!target) return;

    const formatLabel = format === 'pdf' ? 'PDF' : 'Excel';
    showToast(`Preparing ${formatLabel} download...`, 'info');
    try {
      if (target.type === 'sheet') {
        if (format === 'pdf') downloadSheetPdf(target.record);
        else await exportSheetExcel(target.record);
      } else if (format === 'pdf') {
        downloadFeedbackPdf(target.record);
      } else {
        exportFeedbackExcel(target.record);
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : `Failed to download as ${formatLabel}.`, 'error');
    }
  };

  const sheetColumns: ColumnDef<TechEvaluationSheetRecord>[] = [
    {
      id: 'id',
      label: 'Sheet ID',
      render: (sheet) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {sheet.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      render: (sheet) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{sheet.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary"><ClientName name={sheet.clientName} /> · {sheet.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (sheet) => <Typography variant="caption">{sheet.evaluatorName}</Typography>,
    },
    {
      id: 'rating',
      label: 'Overall Rating',
      render: (sheet) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{sheet.overallRating} / 5</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      render: (sheet) => (
        <StatusBadge status={String((sheet as unknown as { reportStatus?: string }).reportStatus || sheet.status)} />
      ),
    },
    {
      id: 'submitted',
      label: 'Submitted',
      render: (sheet) => <Typography variant="caption">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (sheet) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedSheet(sheet)}>
            View Sheet
          </Button>
          <Button size="small" variant="outlined" startIcon={<DownloadOutlinedIcon fontSize="small" />} onClick={() => downloadSheetPdf(sheet)}>
            PDF
          </Button>
          <Button size="small" variant="contained" onClick={() => void exportSheetExcel(sheet)}>
            Excel
          </Button>
        </Box>
      ),
    },
  ];

  const feedbackColumns: ColumnDef<SharedFeedbackItem>[] = [
    {
      id: 'id',
      label: 'Feedback ID',
      render: (fb) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {fb.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      render: (fb) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{fb.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary"><ClientName name={fb.clientName} /> · {fb.appliedPosition}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (fb) => <Typography variant="caption">{fb.evaluatorName}</Typography>,
    },
    {
      id: 'recommendation',
      label: 'Recommendation',
      render: (fb) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>{fb.recommendation}</Typography>
          <Typography variant="caption" color="text.secondary">{fb.overallRating} / 5.0</Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      render: (fb) => <StatusBadge status={fb.status} />,
    },
    {
      id: 'submitted',
      label: 'Submitted',
      render: (fb) => <Typography variant="caption">{fb.submittedAt ? formatDateTime(fb.submittedAt) : '—'}</Typography>,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (fb) => (
        <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedFeedback(fb)}>
          View Feedback
        </Button>
      ),
    },
  ];

  const recruiterSheetColumns: ColumnDef<SharedTechSheet>[] = [
    { id: 'candidate', label: 'Candidate Name', sortable: true, sortValue: (sheet) => sheet.candidateName, render: (sheet) => <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{sheet.candidateName}</Typography></Box> },
    { id: 'role', label: 'Job Role', render: (sheet) => <Typography variant="body2">{sheet.appliedPosition || '—'}</Typography> },
    { id: 'client', label: 'Client Name', render: (sheet) => <Typography variant="body2">{sheet.clientName}</Typography> },
    { id: 'evaluator', label: 'Evaluator Name', render: (sheet) => <Typography variant="body2">{sheet.evaluatorName}</Typography> },
    { id: 'evaluationDate', label: 'Evaluation Date', sortable: true, sortValue: (sheet) => sheet.evaluationDate, render: (sheet) => <Typography variant="body2">{formatDateOnly(sheet.evaluationDate)}</Typography> },
    { id: 'submitted', label: 'Submitted Date', sortable: true, sortValue: (sheet) => sheet.submittedAt || sheet.updatedAt, render: (sheet) => <Typography variant="body2">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography> },
    { id: 'rating', label: 'Overall Rating', render: (sheet) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{sheet.overallRating} / 5</Typography> },
    { id: 'recommendation', label: 'Final Recommendation', render: (sheet) => <Typography variant="body2">{sheet.finalRecommendation || '—'}</Typography> },
    { id: 'status', label: 'Status', render: () => <Box><StatusBadge status="Approved" /></Box> },
    { id: 'actions', label: 'Actions', align: 'right', render: (sheet) => <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
      <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedSheet(sheet)}>View</Button>
      <Button
        size="small"
        variant="contained"
        startIcon={<DownloadOutlinedIcon fontSize="small" />}
        endIcon={<KeyboardArrowDownIcon fontSize="small" />}
        aria-haspopup="menu"
        aria-expanded={recruiterDownloadTarget?.record.id === sheet.id ? 'true' : undefined}
        aria-controls={recruiterDownloadTarget?.record.id === sheet.id ? 'recruiter-download-menu' : undefined}
        onClick={(event) => openRecruiterDownloadMenu(event, { type: 'sheet', record: sheet })}
      >
        Download
      </Button>
    </Box> },
  ];

  const recruiterFeedbackColumns: ColumnDef<SharedFeedbackItem>[] = [
    { id: 'candidate', label: 'Candidate Name', sortable: true, sortValue: (feedback) => feedback.candidateName, render: (feedback) => <Box><Typography variant="body2" sx={{ fontWeight: 600 }}>{feedback.candidateName}</Typography></Box> },
    { id: 'role', label: 'Job Role', render: (feedback) => <Typography variant="body2">{feedback.appliedPosition || '—'}</Typography> },
    { id: 'client', label: 'Client Name', render: (feedback) => <Typography variant="body2">{feedback.clientName}</Typography> },
    { id: 'evaluator', label: 'Evaluator Name', render: (feedback) => <Typography variant="body2">{feedback.evaluatorName}</Typography> },
    { id: 'evaluationDate', label: 'Evaluation Date', sortable: true, sortValue: (feedback) => feedback.interviewDate || '', render: (feedback) => <Typography variant="body2">{feedback.interviewDate ? formatDateOnly(feedback.interviewDate) : '—'}</Typography> },
    { id: 'submitted', label: 'Submitted Date', sortable: true, sortValue: (feedback) => feedback.submittedAt || '', render: (feedback) => <Typography variant="body2">{feedback.submittedAt ? formatDateTime(feedback.submittedAt) : '—'}</Typography> },
    { id: 'competencies', label: 'Competency Ratings', render: (feedback) => <Typography variant="body2">{feedback.ratings.length} competencies</Typography> },
    { id: 'rating', label: 'Overall Rating', render: (feedback) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{feedback.overallRating} / 5</Typography> },
    { id: 'recommendation', label: 'Final Recommendation', render: (feedback) => <Typography variant="body2">{feedback.recommendation}</Typography> },
    { id: 'status', label: 'Feedback Status', render: (feedback) => <Box><StatusBadge status={feedback.status} /></Box> },
    { id: 'actions', label: 'Actions', align: 'right', render: (feedback) => <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
      <Button size="small" variant="outlined" startIcon={<VisibilityOutlinedIcon fontSize="small" />} onClick={() => setSelectedFeedback(feedback)}>View</Button>
      <Button
        size="small"
        variant="contained"
        startIcon={<DownloadOutlinedIcon fontSize="small" />}
        endIcon={<KeyboardArrowDownIcon fontSize="small" />}
        aria-haspopup="menu"
        aria-expanded={recruiterDownloadTarget?.record.id === feedback.id ? 'true' : undefined}
        aria-controls={recruiterDownloadTarget?.record.id === feedback.id ? 'recruiter-download-menu' : undefined}
        onClick={(event) => openRecruiterDownloadMenu(event, { type: 'feedback', record: feedback })}
      >
        Download
      </Button>
    </Box> },
  ];

  if (recruiterTabbedView) {
    return (
      <>
      <Tabs value={recruiterTab} onChange={(_, tab: number) => setRecruiterTab(tab)} sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}>
          <Tab label={`Tech Evaluation Sheets (${recruiterSheets.length})`} />
          <Tab label={`Evaluation Feedback (${recruiterFeedback.length})`} />
        </Tabs>
        {recruiterTab === 0 ? (
          <DataTable
            rows={visibleRecruiterSheets}
            columns={recruiterSheetColumns}
            getRowId={(sheet) => sheet.id}
            searchResetKey={recruiterSearchResetKey}
            searchPlaceholder="Search by candidate name or job role..."
            toolbarExtras={recruiterToolbarFilters}
            emptyTitle="No approved technical evaluation sheets"
            emptyDescription="Approved sheets forwarded to you will appear here."
            searchFilter={(sheet, query) => [sheet.candidateName, sheet.appliedPosition || '', sheet.clientName, sheet.evaluatorName, sheet.finalRecommendation || '', sheet.market].some((value) => value.toLowerCase().includes(query))}
          />
        ) : (
          <DataTable
            rows={visibleRecruiterFeedback}
            columns={recruiterFeedbackColumns}
            getRowId={(feedback) => feedback.id}
            searchResetKey={recruiterSearchResetKey}
            searchPlaceholder="Search by candidate name or job role..."
            toolbarExtras={recruiterToolbarFilters}
            emptyTitle="No approved evaluation feedback"
            emptyDescription="Approved feedback forwarded to you will appear here."
            searchFilter={(feedback, query) => [feedback.candidateName, feedback.appliedPosition, feedback.clientName, feedback.evaluatorName, feedback.recommendation].some((value) => value.toLowerCase().includes(query))}
          />
        )}
        <Menu
          id="recruiter-download-menu"
          anchorEl={recruiterDownloadAnchor}
          open={Boolean(recruiterDownloadAnchor)}
          onClose={closeRecruiterDownloadMenu}
          slotProps={{ list: { 'aria-label': 'Download format' } }}
        >
          <MenuItem onClick={() => void handleRecruiterDownload('pdf')}>Download as PDF</MenuItem>
          <MenuItem onClick={() => void handleRecruiterDownload('excel')}>Download as Excel</MenuItem>
        </Menu>
        <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="md" fullWidth>
          {selectedSheet && <>
            <DialogTitle>Technical Evaluation Sheet — {selectedSheet.candidateName}</DialogTitle>
            <DialogContent>
              <Typography variant="body2" sx={{ mb: 2 }}>{selectedSheet.evaluationId} · {selectedSheet.appliedPosition || '—'} · {selectedSheet.clientName} · Evaluator: {selectedSheet.evaluatorName}</Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>Evaluation: {formatDateOnly(selectedSheet.evaluationDate)} · Submitted: {formatDateTime(selectedSheet.submittedAt || selectedSheet.updatedAt)} · Status: Approved &amp; forwarded{selectedSheet.isDemo ? ' · DEMO DATA' : ''}</Typography>
              <TableContainer component={Paper} variant="outlined"><Table size="small"><TableHead><TableRow><TableCell>Criterion</TableCell><TableCell>Rating</TableCell><TableCell>Remarks</TableCell></TableRow></TableHead><TableBody>
                {selectedSheet.criteria.map((criterion, index) => <TableRow key={criterion.id || index}><TableCell>{criterion.criterion}</TableCell><TableCell>{criterion.rating ?? '—'} / 5</TableCell><TableCell>{criterion.remarks || '—'}</TableCell></TableRow>)}
                <TableRow><TableCell sx={{ fontWeight: 700 }}>Overall Rating</TableCell><TableCell sx={{ fontWeight: 700 }}>{selectedSheet.overallRating} / 5</TableCell><TableCell /></TableRow>
              </TableBody></Table></TableContainer>
              <Typography variant="body2" sx={{ mt: 2 }}><strong>Final recommendation:</strong> {selectedSheet.finalRecommendation || '—'}</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}><strong>Strengths:</strong> {selectedSheet.strengths || '—'}</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}><strong>Areas for improvement:</strong> {selectedSheet.areasOfImprovement || '—'}</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}><strong>Additional comments:</strong> {selectedSheet.additionalComments || '—'}</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}><strong>Skills assessed:</strong> {selectedSheet.skills.join(', ')}</Typography>
            </DialogContent>
            <DialogActions><Button onClick={() => setSelectedSheet(null)}>Close</Button><Button variant="contained" onClick={() => downloadSheetPdf(selectedSheet)}>Download PDF</Button></DialogActions>
          </>}
        </Dialog>
        <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="md" fullWidth>
          {selectedFeedback && <>
            <DialogTitle>Evaluation Feedback — {selectedFeedback.candidateName}</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Typography variant="body2">{selectedFeedback.interviewId} · {selectedFeedback.appliedPosition} · {selectedFeedback.clientName} · Evaluator: {selectedFeedback.evaluatorName}</Typography>
              <Typography variant="body2"><strong>Evaluation date:</strong> {selectedFeedback.interviewDate ? formatDateOnly(selectedFeedback.interviewDate) : '—'} · <strong>Submitted:</strong> {selectedFeedback.submittedAt ? formatDateTime(selectedFeedback.submittedAt) : '—'} · <strong>Status:</strong> Approved &amp; forwarded{selectedFeedback.isDemo ? ' · DEMO DATA' : ''}</Typography>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 1 }}>Detailed competency feedback</Typography>
              <Typography variant="body2"><strong>Overall rating:</strong> {selectedFeedback.overallRating} / 5 · <strong>Recommendation:</strong> {selectedFeedback.recommendation}</Typography>
              <Typography variant="body2"><strong>Strengths:</strong> {selectedFeedback.strengths || '—'}</Typography>
              <Typography variant="body2"><strong>Areas for improvement:</strong> {selectedFeedback.areasOfImprovement || '—'}</Typography>
              <Typography variant="body2"><strong>Additional comments:</strong> {selectedFeedback.additionalComments || '—'}</Typography>
              <TableContainer component={Paper} variant="outlined"><Table size="small"><TableHead><TableRow><TableCell>Skill</TableCell><TableCell>Rating</TableCell><TableCell>Remarks</TableCell></TableRow></TableHead><TableBody>
                {selectedFeedback.ratings.map((rating, index) => <TableRow key={`${rating.skillName}-${index}`}><TableCell>{rating.skillName}</TableCell><TableCell>{rating.rating} / 5</TableCell><TableCell>{rating.remarks || '—'}</TableCell></TableRow>)}
              </TableBody></Table></TableContainer>
            </DialogContent>
            <DialogActions><Button onClick={() => setSelectedFeedback(null)}>Close</Button><Button variant="contained" onClick={() => downloadFeedbackPdf(selectedFeedback)}>Download PDF</Button></DialogActions>
          </>}
        </Dialog>
      </>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: compact ? 2 : 3 }}>
      {showSheets && (
      <Paper sx={{ p: compact ? 2 : 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Submitted Tech Evaluation Sheets ({scopedSheets.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Completed evaluation sheets shared after evaluator submission
        </Typography>
        {scopedSheets.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No submitted tech evaluation sheets yet.</Typography>
        ) : (
          <DataTable
            rows={scopedSheets}
            columns={sheetColumns}
            getRowId={(s) => s.id}
            searchPlaceholder={compact ? undefined : 'Search sheets by candidate or evaluator...'}
            toolbarExtras={recruiterFilters}
            searchFilter={(s, q) =>
              s.candidateName.toLowerCase().includes(q) ||
              s.evaluatorName.toLowerCase().includes(q) ||
              s.clientName.toLowerCase().includes(q) ||
              s.id.toLowerCase().includes(q)
            }
          />
        )}
      </Paper>
      )}

      {showFeedbacks && (
      <Paper sx={{ p: compact ? 2 : 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Submitted Evaluation Feedbacks ({scopedFeedbacks.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          Evaluator feedback reports submitted after interviews
        </Typography>
        {scopedFeedbacks.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No submitted evaluation feedbacks yet.</Typography>
        ) : (
          <DataTable
            rows={scopedFeedbacks}
            columns={feedbackColumns}
            getRowId={(f) => f.id}
            searchPlaceholder={compact ? undefined : 'Search feedback by candidate, client, or evaluator...'}
            toolbarExtras={recruiterReadOnlyFilters ? (
              <TextField select size="small" label="Feedback status" value={feedbackStatusFilter} onChange={(event) => setFeedbackStatusFilter(event.target.value)} sx={{ minWidth: 180 }}>
                {['All', ...Array.from(new Set(feedbacks.map((feedback) => feedback.status)))].map((value) => <MenuItem key={value} value={value}>{value}</MenuItem>)}
              </TextField>
            ) : undefined}
            searchFilter={(f, q) =>
              f.candidateName.toLowerCase().includes(q) ||
              f.evaluatorName.toLowerCase().includes(q) ||
              f.clientName.toLowerCase().includes(q) ||
              f.id.toLowerCase().includes(q)
            }
          />
        )}
      </Paper>
      )}

      {/* Tech Evaluation Sheet Detail Dialog */}
      <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="md" fullWidth>
        {selectedSheet && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Technical Evaluation Sheet — {selectedSheet.candidateName}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName} · Client: <ClientName name={selectedSheet.clientName} />
              </Typography>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <TableContainer component={Paper} variant="outlined">
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell sx={{ fontWeight: 700, width: 60 }}>Sr. No.</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Criterion</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 110 }}>Rating</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {selectedSheet.criteria.map((c, idx) => (
                      <TableRow key={c.id || idx}>
                        <TableCell>{idx + 1}</TableCell>
                        <TableCell>{c.criterion}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{c.rating ?? '—'} / 5</TableCell>
                        <TableCell>{c.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Overall Rating</TableCell>
                      <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{selectedSheet.overallRating} / 5.0</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedSheet(null)}>Close</Button>
              <Button variant="outlined" onClick={() => downloadSheetPdf(selectedSheet)}>Download PDF</Button>
              <Button variant="contained" onClick={() => void exportSheetExcel(selectedSheet)}>Export Excel</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Feedback Detail Dialog */}
      <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="md" fullWidth>
        {selectedFeedback && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Evaluation Feedback — {selectedFeedback.candidateName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedFeedback.interviewId} · Evaluator: {selectedFeedback.evaluatorName} · Client: <ClientName name={selectedFeedback.clientName} />
                </Typography>
              </Box>
              <StatusBadge status={selectedFeedback.status} />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {selectedFeedback.incompleteReason && (
                <Alert severity="warning">
                  <strong>Incomplete Interview Reason:</strong> {selectedFeedback.incompleteReason}
                </Alert>
              )}
              <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Overall Rating:</strong> {selectedFeedback.overallRating} / 5.0 ·{' '}
                  <strong>Recommendation:</strong> {selectedFeedback.recommendation}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Strengths:</strong> {selectedFeedback.strengths || '—'}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Areas of Improvement:</strong> {selectedFeedback.areasOfImprovement || '—'}
                </Typography>
                {selectedFeedback.additionalComments && (
                  <Typography variant="body2">
                    <strong>Additional Comments:</strong> {selectedFeedback.additionalComments}
                  </Typography>
                )}
              </Paper>
              {selectedFeedback.ratings.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                        <TableCell sx={{ fontWeight: 700 }}>Competency / Skill</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="center">Rating</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedFeedback.ratings.map((r, idx) => (
                        <TableRow key={idx}>
                          <TableCell sx={{ fontWeight: 600 }}>{r.skillName}</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>{r.rating} / 5</TableCell>
                          <TableCell>{r.remarks || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedFeedback(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

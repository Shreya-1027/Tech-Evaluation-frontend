import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ClientName } from '../../components/ClientName';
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
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Radio,
  RadioGroup,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableFooter,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import FeedbackOutlinedIcon from '@mui/icons-material/FeedbackOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { TechEvaluationSheetRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { formatDateOnly } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { buildEvaluationSheetDocxBytes, downloadEvaluationSheetDocx, exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, buildTeAdminEvaluationSheetPdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { candidatesApi, evaluatorsApi, feedbackApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';
import { useNavigate, useSearchParams } from 'react-router-dom';

interface FeedbackReviewPageProps {
  approvalsOnly?: boolean;
}

export const FeedbackReviewPage: React.FC<FeedbackReviewPageProps> = ({ approvalsOnly = false }) => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;

  const [statusFilter, setStatusFilter] = useState(approvalsOnly || isEvaluatorAdmin ? 'Pending Review' : 'All');
  const [submittedSheets, setSubmittedSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [recruiterNamesByCandidateId, setRecruiterNamesByCandidateId] = useState<Map<string, string>>(() => new Map());
  const [submittedFeedback, setSubmittedFeedback] = useState<Array<Record<string, unknown>>>([]);
  const [selectedFeedback, setSelectedFeedback] = useState<Record<string, unknown> | null>(null);
  const [feedbackReviewComment, setFeedbackReviewComment] = useState('');
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
  const [sheetHistory, setSheetHistory] = useState<{versions:Array<Record<string,unknown>>;actions:Array<Record<string,unknown>>}>({versions:[],actions:[]});
  const [sheetVersion, setSheetVersion] = useState(0);
  const [sheetReviewComment, setSheetReviewComment] = useState('');
  const sheetReviewCommentRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const feedbackReviewCommentRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [sheetReturnBusy, setSheetReturnBusy] = useState(false);
  const [feedbackReturnBusy, setFeedbackReturnBusy] = useState(false);
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [sectionTab, setSectionTab] = useState<'sheets' | 'feedback'>('sheets');
  const [visibleSubmittedSheets, setVisibleSubmittedSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [visibleSubmittedFeedback, setVisibleSubmittedFeedback] = useState<Array<Record<string, unknown>>>([]);
  const [forwardTarget, setForwardTarget] = useState<
    | { kind: 'sheet'; sheet: TechEvaluationSheetRecord }
    | { kind: 'feedback'; record: Record<string, unknown> }
    | null
  >(null);
  const [forwarding, setForwarding] = useState(false);
  const [recheckRecords, setRecheckRecords] = useState<Array<Record<string, unknown>>>([]);
  const [selectedRecheck, setSelectedRecheck] = useState<Record<string, unknown> | null>(null);
  const [recheckDecision, setRecheckDecision] = useState<'Selected' | 'Rejected' | null>(null);
  const [recheckDecisionComment, setRecheckDecisionComment] = useState('');
  const [recheckDeciding, setRecheckDeciding] = useState(false);
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [assignEvaluators, setAssignEvaluators] = useState<Array<{ id: string; name: string; employeeId?: string }>>([]);
  const [assigneeEvaluatorId, setAssigneeEvaluatorId] = useState('');
  const [assignReason, setAssignReason] = useState('');

  const [adminSentInterviewIds, setAdminSentInterviewIds] = useState<Set<string>>(() => new Set());

  const reloadReviewQueues = React.useCallback(() => {
    void feedbackApi.listSheets()
      .then((res) => setSubmittedSheets(res.sheets as unknown as TechEvaluationSheetRecord[]))
      .catch((err: unknown) => {
        setSubmittedSheets([]);
        showToast(err instanceof Error ? err.message : 'Unable to load evaluation sheets.', 'error');
      });
    void feedbackApi.list()
      .then((res) => setSubmittedFeedback(Array.isArray(res.feedback) ? res.feedback : []))
      .catch((err: unknown) => {
        setSubmittedFeedback([]);
        showToast(err instanceof Error ? err.message : 'Unable to load evaluator feedback.', 'error');
      });
    void feedbackApi.listRechecks()
      .then((res) => setRecheckRecords(Array.isArray(res.rechecks) ? res.rechecks : []))
      .catch((err: unknown) => {
        setRecheckRecords([]);
        showToast(err instanceof Error ? err.message : 'Unable to load recheck requests.', 'error');
      });
    if (isEvaluatorAdmin) {
      void candidatesApi.list()
        .then((res) => setRecruiterNamesByCandidateId(new Map(
          (res.candidates || []).map((candidate) => [String(candidate.id), String(candidate.recruiterName || '')])
        )))
        .catch(() => setRecruiterNamesByCandidateId(new Map()));
      void interviewsApi
        .list()
        .then((res) => {
          const ids = new Set(
            (res.interviews || [])
              .filter((item) => Boolean(item.adminSentToReview))
              .map((item) => item.id)
          );
          setAdminSentInterviewIds(ids);
        })
        .catch(() => setAdminSentInterviewIds(new Set()));
    }
  }, [isEvaluatorAdmin, showToast]);

  useEffect(() => {
    reloadReviewQueues();
  }, [reloadReviewQueues]);

  useTeAdminAccountSync(reloadReviewQueues, isEvaluatorAdmin);
  useSharedWorkflowSync(reloadReviewQueues, true);

  // Deep-link from TE Admin Dashboard (Recheck / Pending Submission View actions).
  const deepLinkRef = useRef<{
    focus: string | null;
    status: string | null;
    id: string | null;
    evaluationId: string | null;
    filterApplied: boolean;
    detailApplied: boolean;
  } | null>(null);

  useEffect(() => {
    if (!isEvaluatorAdmin || deepLinkRef.current) return;
    const focus = searchParams.get('focus');
    const status = searchParams.get('status');
    const id = searchParams.get('id');
    const evaluationId = searchParams.get('evaluationId');
    if (!focus && !status) return;
    deepLinkRef.current = {
      focus,
      status,
      id,
      evaluationId,
      filterApplied: false,
      detailApplied: false,
    };
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    next.delete('id');
    next.delete('evaluationId');
    next.delete('status');
    setSearchParams(next, { replace: true });
  }, [isEvaluatorAdmin, searchParams, setSearchParams]);

  useEffect(() => {
    const link = deepLinkRef.current;
    if (!link || !isEvaluatorAdmin) return;

    if (!link.filterApplied) {
      if (link.status === 'Recheck' || link.status === 'Reevaluation' || link.focus === 'recheck') setStatusFilter('Recheck');
      else if (link.status === 'Approved' || link.status === 'Completed') setStatusFilter('Approved');
      else if (link.status === 'Returned for Correction' || link.status === 'Pending Review') {
        setStatusFilter(link.status);
      } else if (link.status === 'All') {
        setStatusFilter(isEvaluatorAdmin ? 'Pending Review' : 'All');
      }
      link.filterApplied = true;
    }

    if (link.detailApplied) return;

    if (link.focus === 'recheck') {
      if (!link.id) {
        link.detailApplied = true;
        return;
      }
      const row = recheckRecords.find((record) => String(record.id) === String(link.id));
      if (!row) return;
      if (isEvaluatorAdmin) {
        navigate(`/feedback-review/re-evaluation/${encodeURIComponent(String(row.id))}`);
        link.detailApplied = true;
        return;
      }
      setSelectedRecheck(row);
      setRecheckDecision(null);
      setRecheckDecisionComment('');
      setAssignDialogOpen(false);
      setAssigneeEvaluatorId('');
      setAssignReason('');
      link.detailApplied = true;
      return;
    }

    if (link.focus === 'sheet') {
      setSectionTab('sheets');
      if (!link.id && !link.evaluationId) {
        link.detailApplied = true;
        return;
      }
      const sheet =
        submittedSheets.find((row) => String(row.id) === String(link.id || ''))
        || submittedSheets.find((row) => String(row.evaluationId) === String(link.evaluationId || ''));
      if (!sheet) return;
      setSelectedSheet(sheet);
      link.detailApplied = true;
      return;
    }

    if (link.focus === 'feedback') {
      setSectionTab('feedback');
      if (!link.id && !link.evaluationId) {
        link.detailApplied = true;
        return;
      }
      const feedback =
        submittedFeedback.find((row) => String(row.id) === String(link.id || ''))
        || submittedFeedback.find(
          (row) => String(row.interviewId || row.evaluationId || '') === String(link.evaluationId || '')
        );
      if (!feedback) return;
      setSelectedFeedback(feedback);
      link.detailApplied = true;
      return;
    }

    link.detailApplied = true;
  }, [isEvaluatorAdmin, navigate, recheckRecords, submittedFeedback, submittedSheets]);

  const isMySubmission = (record: { submissionSource?: unknown } | Record<string, unknown> | null | undefined) =>
    isEvaluatorAdmin && String(record?.submissionSource || '') === 'ADMIN';

  const isQueuedForReview = (record: Record<string, unknown>) => {
    const source = String(record.submissionSource || 'EVALUATOR');
    // Evaluator submissions enter the review queue on submit.
    if (source !== 'ADMIN') return true;
    // TE Admin own submissions appear only after Send to Evaluation Review & Approval.
    if (record.sentForReview || record.sentForReviewAt) return true;
    const interviewKey = String(record.evaluationId || record.interviewId || '');
    return Boolean(interviewKey && adminSentInterviewIds.has(interviewKey));
  };

  const filteredSubmittedSheets = useMemo(
    () => submittedSheets.filter((sheet) => {
      const raw = sheet as unknown as Record<string, unknown>;
      const sheetStatus = String(raw.reportStatus || sheet.status || 'Submitted');
      // Exclude drafts that were never submitted; keep returned/approved review states visible.
      if (!sheet.submittedAt && sheetStatus === 'Draft') return false;
      if (!isQueuedForReview(raw)) return false;
      const date = (sheet.submittedAt || sheet.updatedAt || '').slice(0, 10);
      if (appliedFromDate && date && date < appliedFromDate) return false;
      if (appliedToDate && date && date > appliedToDate) return false;
      if (statusFilter === 'All') return true;
      if (statusFilter === 'Pending Review') return sheetStatus === 'Submitted';
      if (statusFilter === 'Returned for Correction') {
        return sheetStatus === 'Correction Required' || sheetStatus === 'Returned for Correction';
      }
      if (statusFilter === 'Recheck') return false;
      if (statusFilter === 'Approved') return sheetStatus === 'Approved' || sheetStatus === 'Forwarded to Recruiter';
      return true;
    }),
    [submittedSheets, appliedFromDate, appliedToDate, statusFilter, adminSentInterviewIds]
  );

  const filteredSubmittedFeedback = useMemo(
    () =>
      submittedFeedback.filter((record) => {
        if (!isQueuedForReview(record)) return false;
        const feedbackStatus = String(record.status || 'Submitted');
        // Review lists submitted records only — drafts stay in the Interview workspace forms.
        if (feedbackStatus === 'Draft' || (feedbackStatus === 'Report Pending' && !record.submittedAt)) return false;
        const date = String(record.submittedAt || record.interviewDate || '').slice(0, 10);
        if (appliedFromDate && date && date < appliedFromDate) return false;
        if (appliedToDate && date && date > appliedToDate) return false;
        if (statusFilter === 'All') return true;
        if (statusFilter === 'Pending Review') {
          return feedbackStatus === 'Submitted' || feedbackStatus === 'Pending Review' || feedbackStatus === 'Feedback Submitted';
        }
        if (statusFilter === 'Returned for Correction') {
          return feedbackStatus === 'Correction Required' || feedbackStatus === 'Returned for Correction';
        }
        if (statusFilter === 'Recheck') return false;
        if (statusFilter === 'Approved') {
          return feedbackStatus === 'Approved' || feedbackStatus === 'Forwarded to Recruiter';
        }
        return true;
      }),
    [appliedFromDate, appliedToDate, statusFilter, submittedFeedback, adminSentInterviewIds]
  );

  const filteredRechecks = useMemo(() => {
    return recheckRecords.filter((record) => {
      const date = String(record.requestedAt || '').slice(0, 10);
      if (appliedFromDate && date && date < appliedFromDate) return false;
      if (appliedToDate && date && date > appliedToDate) return false;
      if (statusFilter === 'Recheck') {
        if (isEvaluatorAdmin) return true;
        return String(record.status || '') === 'Recheck Pending';
      }
      if (statusFilter === 'All') return true;
      return String(record.status || '') === 'Recheck Pending';
    });
  }, [appliedFromDate, appliedToDate, isEvaluatorAdmin, recheckRecords, statusFilter]);

  const sheetTableRows = useMemo(() => {
    if (!isEvaluatorAdmin) return filteredSubmittedSheets;
    return filteredSubmittedSheets.map((sheet) => ({
      ...sheet,
      recruiterName:
        recruiterNamesByCandidateId.get(String(sheet.candidateId)) ||
        String((sheet as unknown as Record<string, unknown>).recruiterName || ''),
    }));
  }, [filteredSubmittedSheets, isEvaluatorAdmin, recruiterNamesByCandidateId]);

  const sheetSearchFilter = React.useCallback(
    (sheet: TechEvaluationSheetRecord, query: string) =>
      sheet.candidateName.toLowerCase().includes(query) ||
      sheet.evaluatorName.toLowerCase().includes(query) ||
      sheet.id.toLowerCase().includes(query),
    []
  );

  const feedbackSearchFilter = React.useCallback(
    (row: Record<string, unknown>, query: string) =>
      [row.candidateName, row.evaluatorName, row.recommendation, row.status].some((value) =>
        String(value || '').toLowerCase().includes(query)
      ),
    []
  );

  const reviewSummary = useMemo(() => {
    const sheetStatus = (sheet: TechEvaluationSheetRecord) =>
      String((sheet as unknown as Record<string, unknown>).reportStatus || 'Submitted');
    return {
      total: sectionTab === 'sheets' ? filteredSubmittedSheets.length : filteredSubmittedFeedback.length,
      pending:
        sectionTab === 'sheets'
          ? submittedSheets.filter((sheet) => sheetStatus(sheet) === 'Submitted').length
          : submittedFeedback.filter((record) => ['Submitted', 'Pending Review', 'Feedback Submitted'].includes(String(record.status))).length,
      approved:
        sectionTab === 'sheets'
          ? submittedSheets.filter((sheet) => sheetStatus(sheet) === 'Approved').length
          : submittedFeedback.filter((record) => String(record.status) === 'Approved').length,
      forwarded:
        sectionTab === 'sheets'
          ? submittedSheets.filter((sheet) => Boolean((sheet as unknown as Record<string, unknown>).forwardedAt)).length
          : submittedFeedback.filter((record) => Boolean(record.forwardedAt)).length,
    };
  }, [filteredSubmittedFeedback.length, filteredSubmittedSheets.length, sectionTab, submittedFeedback, submittedSheets]);

  const downloadSubmittedSheet = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('The submitted sheet is incomplete and cannot be exported.', 'error');
      return;
    }
    await exportEvaluationSheetToExcel({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: sheet.skills.join(', '),
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      rows: check.filledRows,
      images: sheet.images || [],
      overallRating: sheet.overallRating,
      recommendation: sheet.finalRecommendation,
      strengths: sheet.strengths,
      areasOfImprovement: sheet.areasOfImprovement,
      additionalComments: sheet.additionalComments,
      submittedBy: sheet.submittedBy || sheet.evaluatorName,
    });
    showToast(`Downloaded evaluation report for ${sheet.candidateName}`, 'success');
  };

  const downloadSubmittedSheetPdf = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) { showToast('The submitted sheet is incomplete and cannot be exported.', 'error'); return; }
    const reportStatus = String((sheet as unknown as Record<string, unknown>).reportStatus || sheet.status || 'Submitted');
    const common = {
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: sheet.skills.join(', '),
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      overallRating: sheet.overallRating,
      rows: check.filledRows,
      images: sheet.images || [],
      recommendation: sheet.finalRecommendation,
      strengths: sheet.strengths,
      areasOfImprovement: sheet.areasOfImprovement,
      additionalComments: sheet.additionalComments,
      submittedBy: sheet.submittedBy || sheet.evaluatorName,
    };
    const bytes = isEvaluatorAdmin
      ? buildTeAdminEvaluationSheetPdfBytes({
        ...common,
        candidateId: sheet.candidateId,
        position: String((sheet as unknown as Record<string, unknown>).appliedPosition || ''),
        clientName: sheet.clientName,
        market: sheet.market,
        evaluatorName: sheet.evaluatorName,
        recruiterName: recruiterNamesByCandidateId.get(String(sheet.candidateId))
          || String((sheet as unknown as Record<string, unknown>).recruiterName || ''),
        submittedAt: sheet.submittedAt ? formatDateTime(sheet.submittedAt) : '',
        status: reportStatus,
      })
      : buildEvaluationSheetPdfBytes(common);
    triggerPdfDownload(bytes, `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`);
  };

  const downloadSubmittedSheetDocx = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) { showToast('The submitted sheet is incomplete and cannot be exported.', 'error'); return; }
    downloadEvaluationSheetDocx(buildEvaluationSheetDocxBytes({ candidateName: sheet.candidateName, evaluationId: sheet.evaluationId, skills: sheet.skills.join(', '), evaluationDate: formatDateOnly(sheet.evaluationDate), overallRating: sheet.overallRating, rows: check.filledRows, recommendation: sheet.finalRecommendation, strengths: sheet.strengths, areasOfImprovement: sheet.areasOfImprovement, additionalComments: sheet.additionalComments, submittedBy: sheet.submittedBy || sheet.evaluatorName }), `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.docx`);
  };

  const handleSheetExport = (sheet: TechEvaluationSheetRecord, format: 'xlsx' | 'pdf' | 'docx') => {
    if (format === 'xlsx') return downloadSubmittedSheet(sheet);
    if (format === 'pdf') return downloadSubmittedSheetPdf(sheet);
    return downloadSubmittedSheetDocx(sheet);
  };

  const handleFeedbackExport = (record: Record<string, unknown>, format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        `Evaluator Feedback - ${String(record.candidateName || 'Candidate')}`,
        [{
          'Feedback ID': record.id,
          ...(!isEvaluatorAdmin ? { 'Candidate ID': record.candidateId } : {}),
          Candidate: record.candidateName,
          Position: record.appliedPosition,
          Client: record.clientName,
          Evaluator: record.evaluatorName,
          'Submitted By': record.submittedBy,
          [isEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID']: record.interviewId,
          [isEvaluatorAdmin ? 'Evaluation Date' : 'Interview Date']: record.interviewDate,
          'Overall Rating': record.overallRating,
          Recommendation: record.recommendation,
          Strengths: record.strengths,
          'Areas of Improvement': record.areasOfImprovement,
          'Additional Comments': record.additionalComments,
          Conclusion: record.conclusion,
          Status: record.status,
          'Submitted At': record.submittedAt,
          'Forwarded At': record.forwardedAt,
        }],
        format,
        isEvaluatorAdmin ? { structuredPdf: true, pdfOrientation: 'landscape' } : undefined
      );
      showToast('Exported evaluator feedback', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Feedback export failed', 'error');
    }
  };

  const handleSheetListExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    if (visibleSubmittedSheets.length === 1) {
      void handleSheetExport(visibleSubmittedSheets[0], format);
      return;
    }
    try {
      exportRows(
        'Technical Evaluator Admin Evaluation Sheets',
        visibleSubmittedSheets.map((sheet) => ({
          ...(!isEvaluatorAdmin ? { 'Sheet ID': sheet.id } : {}),
          ...(!isEvaluatorAdmin ? { 'Candidate ID': sheet.candidateId } : {}),
          Candidate: sheet.candidateName,
          Client: sheet.clientName,
          Evaluator: sheet.evaluatorName,
          Skills: sheet.skills,
          'Overall Rating': sheet.overallRating,
          Recommendation: sheet.finalRecommendation,
          Status: (sheet as unknown as Record<string, unknown>).reportStatus,
          'Submitted At': sheet.submittedAt,
        })),
        format,
        isEvaluatorAdmin ? { structuredPdf: true, pdfOrientation: 'landscape' } : undefined
      );
      showToast(`Exported ${visibleSubmittedSheets.length} filtered evaluation sheets`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Evaluation sheet export failed', 'error');
    }
  };

  const handleFeedbackListExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        'Technical Evaluator Admin Evaluator Feedback',
        visibleSubmittedFeedback.map((record) => ({
          'Feedback ID': record.id,
          ...(!isEvaluatorAdmin ? { 'Candidate ID': record.candidateId } : {}),
          Candidate: record.candidateName,
          Position: record.appliedPosition,
          Client: record.clientName,
          Evaluator: record.evaluatorName,
          'Submitted By': record.submittedBy,
          [isEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID']: record.interviewId,
          'Overall Rating': record.overallRating,
          Recommendation: record.recommendation,
          Status: record.status,
          'Submitted At': record.submittedAt,
        })),
        format,
        isEvaluatorAdmin ? { structuredPdf: true, pdfOrientation: 'landscape' } : undefined
      );
      showToast(`Exported ${visibleSubmittedFeedback.length} filtered feedback records`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Feedback export failed', 'error');
    }
  };

  const canReturnSheet = (sheet: TechEvaluationSheetRecord) => {
    if (isMySubmission(sheet as unknown as Record<string, unknown>)) return false;
    const status = String((sheet as unknown as Record<string, unknown>).reportStatus || sheet.status || 'Submitted');
    return !['Draft', 'Approved', 'Completed', 'Forwarded to Recruiter'].includes(status);
  };

  const canReturnFeedback = (record: Record<string, unknown>) => {
    if (isMySubmission(record)) return false;
    const status = String(record.status || 'Submitted');
    return !['Draft', 'Approved', 'Completed', 'Forwarded to Recruiter'].includes(status);
  };

  const handleSheetReview = async (
    sheet: TechEvaluationSheetRecord,
    action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested'
  ) => {
    if (isMySubmission(sheet as unknown as Record<string, unknown>)) {
      showToast('Your own evaluation sheet submissions are read-only and cannot be self-approved.', 'info');
      return;
    }
    if (action !== 'Approved' && !sheetReviewComment.trim()) {
      showToast('Enter reviewer comments to return this sheet for correction.', 'error');
      sheetReviewCommentRef.current?.focus();
      sheetReviewCommentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'Returned for Correction') setSheetReturnBusy(true);
    try {
      await feedbackApi.reviewSheet(
        sheet.id,
        action,
        sheetReviewComment.trim() || undefined,
        action === 'Returned for Correction' ? 'Evaluation Sheet' : undefined
      );
      const hist = await feedbackApi.sheetHistory(sheet.id); setSheetHistory(hist);
      const refreshed = await feedbackApi.listSheets(); setSubmittedSheets(refreshed.sheets as unknown as TechEvaluationSheetRecord[]);
      const next =
        (refreshed.sheets.find((item) => String(item.id) === sheet.id) as unknown as TechEvaluationSheetRecord | undefined) ||
        ({
          ...sheet,
          reportStatus: action === 'Returned for Correction' ? 'Correction Required' : action === 'Approved' ? 'Approved' : (sheet as unknown as Record<string, unknown>).reportStatus,
          reviewComments: sheetReviewComment.trim() || undefined,
        } as TechEvaluationSheetRecord);
      setSheetReviewComment('');
      if (isEvaluatorAdmin && action === 'Approved') {
        setSelectedSheet(null);
        setStatusFilter('Approved');
        showToast(`Evaluation reviewed and marked completed — ${sheet.candidateName}`, 'success');
        reloadReviewQueues();
      } else {
        setSelectedSheet(next);
        showToast(
          action === 'Returned for Correction'
            ? `Returned evaluation sheet for correction — ${sheet.candidateName}`
            : `Technical evaluation sheet ${action.toLowerCase()} for ${sheet.candidateName}`,
          action === 'Approved' ? 'success' : 'info'
        );
        if (action === 'Returned for Correction') {
          setSelectedSheet(null);
          reloadReviewQueues();
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update sheet review status', 'error');
    } finally {
      if (action === 'Returned for Correction') setSheetReturnBusy(false);
    }
  };

  const handleFeedbackReview = async (record: Record<string, unknown>, action: 'Approved' | 'Returned for Correction') => {
    if (isMySubmission(record)) {
      showToast('Your own feedback submissions are read-only and cannot be self-approved.', 'info');
      return;
    }
    if (action !== 'Approved' && !feedbackReviewComment.trim()) {
      showToast('Enter reviewer comments before returning feedback for correction.', 'error');
      feedbackReviewCommentRef.current?.focus();
      feedbackReviewCommentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (action === 'Returned for Correction') setFeedbackReturnBusy(true);
    try {
      await feedbackApi.review(
        String(record.id),
        action,
        feedbackReviewComment.trim() || undefined,
        action === 'Returned for Correction' ? 'Feedback Form' : undefined
      );
      const refreshed = await feedbackApi.list();
      setSubmittedFeedback(Array.isArray(refreshed.feedback) ? refreshed.feedback : []);
      showToast(
        action === 'Returned for Correction'
          ? `Returned feedback for correction — ${String(record.candidateName || 'candidate')}`
          : isEvaluatorAdmin && action === 'Approved'
            ? `Evaluation reviewed and marked completed — ${String(record.candidateName || 'candidate')}`
            : `Evaluator feedback ${action.toLowerCase()}`,
        action === 'Approved' ? 'success' : 'info'
      );
      setFeedbackReviewComment('');
      setSelectedFeedback(null);
      if (isEvaluatorAdmin && action === 'Approved') setStatusFilter('Approved');
      if (action === 'Returned for Correction' || (isEvaluatorAdmin && action === 'Approved')) reloadReviewQueues();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update evaluator feedback.', 'error');
    } finally {
      if (action === 'Returned for Correction') setFeedbackReturnBusy(false);
    }
  };

  const selfEvaluatorId = currentUser?.evaluatorId || '';
  const selfEvaluatorName = currentUser?.name || '';

  const closeRecheckDialogs = () => {
    setSelectedRecheck(null);
    setRecheckDecision(null);
    setRecheckDecisionComment('');
    setAssignDialogOpen(false);
    setAssigneeEvaluatorId('');
    setAssignReason('');
  };

  const openAssignDialog = () => {
    setRecheckDecision('Selected');
    setAssigneeEvaluatorId('');
    setAssignReason('');
    setAssignDialogOpen(true);
    void evaluatorsApi.list()
      .then((res) => {
        const rows = Array.isArray(res.evaluators) ? res.evaluators : [];
        const active = rows
          .filter((row) => row.active !== false && String(row.profileStatus || 'Active') === 'Active')
          .map((row) => ({ id: row.id, name: row.name, employeeId: row.employeeId }));
        const self = active.find((row) => row.id === selfEvaluatorId) || {
          id: selfEvaluatorId,
          name: selfEvaluatorName,
          employeeId: 'EMP-TE-ADMIN',
        };
        setAssignEvaluators([self, ...active.filter((row) => row.id !== selfEvaluatorId)]);
      })
      .catch(() => setAssignEvaluators([]));
  };

  const confirmRecheckDecision = async () => {
    if (!selectedRecheck || !recheckDecision) return;
    const reason = (recheckDecision === 'Selected' ? assignReason : recheckDecisionComment).trim();
    if (!reason) {
      showToast('Enter a reason before confirming.', 'error');
      return;
    }
    if (recheckDecision === 'Selected' && !assigneeEvaluatorId) {
      showToast('Assign this Re-Evaluation to an evaluator.', 'error');
      return;
    }
    const assignee = assignEvaluators.find((row) => row.id === assigneeEvaluatorId);
    setRecheckDeciding(true);
    try {
      await feedbackApi.decideRecheck(
        String(selectedRecheck.id),
        recheckDecision,
        reason,
        recheckDecision === 'Selected'
          ? {
              assigneeEvaluatorId,
              assigneeEvaluatorName: assignee?.name || (assigneeEvaluatorId === selfEvaluatorId ? selfEvaluatorName : undefined),
            }
          : undefined
      );
      showToast(
        recheckDecision === 'Selected'
          ? `${String(selectedRecheck.candidateName || 'Candidate')} assigned for Re-Evaluation to ${assignee?.name || selfEvaluatorName}`
          : `${String(selectedRecheck.candidateName || 'Candidate')} rejected and sent to Recruiter`,
        recheckDecision === 'Selected' ? 'success' : 'info'
      );
      closeRecheckDialogs();
      reloadReviewQueues();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to record Re-Evaluation decision.', 'error');
    } finally {
      setRecheckDeciding(false);
    }
  };

  const requestForwardSheet = (sheet: TechEvaluationSheetRecord) => {
    if (isMySubmission(sheet as unknown as Record<string, unknown>)) {
      showToast('Your own submissions cannot be forwarded from this view.', 'info');
      return;
    }
    setForwardTarget({ kind: 'sheet', sheet });
  };

  const requestForwardFeedback = (record: Record<string, unknown>) => {
    if (isMySubmission(record)) {
      showToast('Your own submissions cannot be forwarded from this view.', 'info');
      return;
    }
    setForwardTarget({ kind: 'feedback', record });
  };

  const confirmForward = async () => {
    if (!forwardTarget) return;
    setForwarding(true);
    try {
      if (forwardTarget.kind === 'sheet') {
        const sheet = forwardTarget.sheet;
        await feedbackApi.forwardSheet(sheet.id);
        const refreshed = await feedbackApi.listSheets();
        setSubmittedSheets(refreshed.sheets as unknown as TechEvaluationSheetRecord[]);
        setSelectedSheet(
          (refreshed.sheets.find((item) => String(item.id) === sheet.id) as unknown as TechEvaluationSheetRecord | undefined)
          || sheet
        );
        const history = await feedbackApi.sheetHistory(sheet.id);
        setSheetHistory(history);
        showToast('Evaluation sheet forwarded to the Recruiter.', 'success');
      } else {
        const record = forwardTarget.record;
        await feedbackApi.forward(String(record.id));
        const refreshed = await feedbackApi.list();
        setSubmittedFeedback(Array.isArray(refreshed.feedback) ? refreshed.feedback : []);
        const updated = refreshed.feedback.find((item) => String(item.id) === String(record.id));
        if (updated) setSelectedFeedback(updated);
        showToast('Evaluator feedback forwarded to the Recruiter.', 'success');
      }
      setForwardTarget(null);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : forwardTarget.kind === 'sheet'
            ? 'Unable to forward evaluation sheet.'
            : 'Unable to forward evaluator feedback.',
        'error'
      );
    } finally {
      setForwarding(false);
    }
  };

  const openSheet = async (sheet: TechEvaluationSheetRecord) => {
    setSelectedSheet(sheet);
    setSheetReviewComment('');
    try {
      const history = await feedbackApi.sheetHistory(sheet.id);
      setSheetHistory(history);
      const latest = history.versions.reduce((best, version) =>
        Number(version.version) > Number(best?.version || 0) ? version : best,
      history.versions[0] || null);
      setSheetVersion(latest ? Number(latest.version) : 0);
    } catch {
      setSheetHistory({ versions: [], actions: [] });
      setSheetVersion(0);
    }
  };

  const displayedSheet = (() => {
    const v = sheetHistory.versions.find(x => Number(x.version) === sheetVersion);
    return selectedSheet && v ? {...selectedSheet, criteria:v.criteria as TechEvaluationSheetRecord['criteria'], images:v.images as TechEvaluationSheetRecord['images'], overallRating:Number(v.overallRating)} : selectedSheet;
  })();
  const versionChanges = (() => {
    if (!sheetVersion || sheetVersion === sheetHistory.versions.length) return [];
    const old = sheetHistory.versions.find(v => Number(v.version) === sheetVersion);
    const latest = sheetHistory.versions[sheetHistory.versions.length - 1];
    if (!old || !latest) return [];
    const before = old.criteria as TechEvaluationSheetRecord['criteria']; const after = latest.criteria as TechEvaluationSheetRecord['criteria'];
    const changes = before.flatMap((row, i) => { const newer=after[i]; if(!newer) return [`Removed: ${row.criterion}`]; const bits:string[]=[]; if(row.rating!==newer.rating) bits.push(`rating ${row.rating ?? '—'} → ${newer.rating ?? '—'}`); if(row.remarks!==newer.remarks) bits.push(`remarks “${row.remarks || '—'}” → “${newer.remarks || '—'}”`); if(row.criterion!==newer.criterion) bits.push(`criterion “${row.criterion}” → “${newer.criterion}”`); return bits.length?[`${row.criterion}: ${bits.join(', ')}`]:[]; });
    after.slice(before.length).forEach(row=>changes.push(`Added: ${row.criterion}`));
    if(Number(old.overallRating)!==Number(latest.overallRating)) changes.push(`Overall rating ${old.overallRating} → ${latest.overallRating}`);
    return changes;
  })();

  const actionBtnSx = {
    height: 30,
    minHeight: 30,
    borderRadius: '8px',
    fontWeight: 700,
    fontSize: '0.72rem',
    textTransform: 'none' as const,
    whiteSpace: 'nowrap' as const,
    px: 1,
    boxShadow: 'none',
    '& .MuiButton-startIcon': { marginRight: '4px', marginLeft: 0 },
  };

  const teAdminActionsSx = {
    display: 'flex',
    flexWrap: 'nowrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 0.75,
    width: '100%',
    minHeight: 32,
    '& .MuiButton-root': actionBtnSx,
    '& .MuiButton-root, & .MuiIconButton-root': {
      flexShrink: 0,
    },
  } as const;

  const tableShellSx = {
    '& .MuiTableContainer-root': { overflowX: { xs: 'auto', lg: isEvaluatorAdmin ? 'hidden' : 'auto' } },
    '& table': {
      width: '100%',
      minWidth: { xs: isEvaluatorAdmin ? 980 : 720, lg: isEvaluatorAdmin ? '100%' : 0 },
      tableLayout: { lg: 'fixed' },
    },
    '& .MuiTableCell-root': {
      px: { xs: 1, md: isEvaluatorAdmin ? '12px' : 1.1 },
      py: isEvaluatorAdmin ? '13px' : 0.9,
      fontSize: isEvaluatorAdmin ? '0.86rem' : '0.78rem',
      verticalAlign: 'middle',
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
    },
    '& .MuiTableCell-head': {
      fontSize: isEvaluatorAdmin ? '0.7rem' : '0.72rem',
      fontWeight: 700,
      letterSpacing: isEvaluatorAdmin ? '0.04em' : undefined,
      textTransform: isEvaluatorAdmin ? 'uppercase' : undefined,
      color: isEvaluatorAdmin ? 'var(--color-text-secondary)' : undefined,
      backgroundColor: isEvaluatorAdmin
        ? 'color-mix(in srgb, var(--color-bg-subtle) 90%, #3B82F6 4%)'
        : undefined,
      lineHeight: 1.25,
      whiteSpace: 'nowrap',
      py: isEvaluatorAdmin ? '12px' : undefined,
    },
    ...(isEvaluatorAdmin
      ? {
          '& .MuiTableBody .MuiTableRow-root': { height: 64 },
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
        }
      : {}),
  } as const;

  return (
    <PageTransition>
      <Box
        sx={{
          mb: 2,
          p: { xs: 1.75, md: 2 },
          borderRadius: isEvaluatorAdmin ? '14px' : '12px',
          border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
          background: isEvaluatorAdmin
            ? 'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)'
            : 'var(--color-card-gloss)',
          boxShadow: 'var(--color-glass-shadow)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: isEvaluatorAdmin ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: isEvaluatorAdmin ? 800 : 700,
              fontSize: { xs: '1.35rem', md: isEvaluatorAdmin ? '1.65rem' : '1.6rem' },
              letterSpacing: isEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.2,
            }}
          >
            {approvalsOnly
              ? 'Feedback Approvals'
              : isEvaluatorAdmin
                ? 'Evaluation Review & Approval'
                : 'Feedback Review & Approval'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
          {[
            ['Visible', reviewSummary.total],
            ['Pending', reviewSummary.pending],
            [isEvaluatorAdmin ? 'Completed' : 'Approved', reviewSummary.approved],
            ...(isEvaluatorAdmin
              ? []
              : ([['Forwarded', reviewSummary.forwarded]] as Array<[string, number]>)),
          ].map(([label, value]) => (
            <Chip
              key={String(label)}
              size="small"
              variant="outlined"
              label={`${label}: ${value}`}
              sx={{
                fontWeight: 700,
                ...(isEvaluatorAdmin
                  ? {
                      bgcolor: 'var(--dk-surface, #fff)',
                      borderColor: 'var(--color-border)',
                      height: 28,
                    }
                  : {}),
              }}
            />
          ))}
        </Box>
      </Box>

      <Paper
        sx={{
          mb: isEvaluatorAdmin ? 2 : 2.5,
          px: isEvaluatorAdmin ? 1.25 : { xs: 1.25, md: 1.5 },
          py: isEvaluatorAdmin ? 0 : { xs: 1.25, md: 1.5 },
          border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
          borderRadius: isEvaluatorAdmin ? '16px' : '10px',
          background: 'var(--color-card-gloss)',
          boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
          overflow: 'hidden',
        }}
      >
        <Tabs
          value={sectionTab}
          onChange={(_, value) => setSectionTab(value)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: isEvaluatorAdmin ? 44 : 40,
            mb: isEvaluatorAdmin ? 0 : 1.25,
            borderBottom: isEvaluatorAdmin ? undefined : '1px solid var(--color-border-subtle)',
            '& .MuiTabs-indicator': { height: 3, borderRadius: 2 },
            '& .MuiTab-root': {
              minHeight: isEvaluatorAdmin ? 44 : 40,
              px: isEvaluatorAdmin ? 2.25 : 1.5,
              textTransform: 'none',
              fontWeight: 700,
              fontSize: isEvaluatorAdmin ? '0.875rem' : undefined,
              color: 'var(--color-text-secondary)',
            },
            '& .Mui-selected': { color: 'var(--color-primary) !important' },
          }}
        >
          <Tab
            value="sheets"
            icon={<ArticleOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label={isEvaluatorAdmin ? `Evaluation Sheets (${filteredSubmittedSheets.length})` : 'Evaluation Sheets'}
          />
          <Tab
            value="feedback"
            icon={<FeedbackOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label={isEvaluatorAdmin ? `Evaluator Feedback (${filteredSubmittedFeedback.length})` : 'Evaluator Feedback'}
          />
        </Tabs>

        {!isEvaluatorAdmin && (
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 1.25,
            }}
          >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75 }}>
              <FilterAltOutlinedIcon fontSize="small" sx={{ color: 'var(--color-primary)' }} />
              {[
                ['All', 'All'],
                ['Pending Review', 'Pending'],
                ['Returned for Correction', 'Returned'],
                ['Recheck', 'Recheck'],
                ['Approved', 'Approved'],
              ].map(([value, label]) => (
                <Chip
                  key={value}
                  label={label}
                  clickable
                  size="small"
                  color={statusFilter === value ? 'primary' : 'default'}
                  variant={statusFilter === value ? 'filled' : 'outlined'}
                  onClick={() => setStatusFilter(value)}
                  sx={{ fontWeight: 700, height: 28 }}
                />
              ))}
            </Box>
            <DateRangeFilter
              label="Submitted"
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
          </Box>
        )}
      </Paper>

      {isEvaluatorAdmin && (
        <Paper
          sx={{
            mb: 2.5,
            p: { xs: 1.25, md: 1.5 },
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '16px',
            background: 'var(--color-card-gloss)',
            boxShadow: 'var(--color-glass-shadow)',
            '& .MuiOutlinedInput-root': {
              borderRadius: '10px',
              backgroundColor: 'var(--color-bg-subtle)',
            },
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
              <FilterAltOutlinedIcon fontSize="small" sx={{ color: 'var(--color-primary)' }} />
              {[
                ['Pending Review', 'Pending'],
                ['Returned for Correction', 'Return'],
                ['Recheck', 'Re-Evaluation'],
                ['Approved', 'Completed'],
              ].map(([value, label]) => (
                <Chip
                  key={value}
                  label={label}
                  clickable
                  size="small"
                  color={statusFilter === value ? 'primary' : 'default'}
                  variant={statusFilter === value ? 'filled' : 'outlined'}
                  onClick={() => setStatusFilter(value)}
                  sx={{ fontWeight: 700, height: 28 }}
                />
              ))}
            </Box>
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'flex-end',
                gap: 1,
                ml: 'auto',
              }}
            >
              <DateRangeFilter
                label=""
                autoApply
                hideActionButtons
                hideClearIcon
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
              <Tooltip title="Reset filters">
                <IconButton
                  size="small"
                  aria-label="Reset filters"
                  onClick={() => {
                    setStatusFilter('Pending Review');
                    setAppliedFromDate('');
                    setAppliedToDate('');
                  }}
                  sx={{
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '10px',
                    backgroundColor: 'var(--color-bg-card)',
                    color: 'var(--color-text-secondary)',
                    width: 34,
                    height: 34,
                    mb: 0.25,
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
          </Box>
        </Paper>
      )}

      {statusFilter === 'Recheck' && (
        <Box sx={{ minWidth: 0, mb: 2.5 }}>
          <Paper
            sx={{
              minWidth: 0,
              border: '1px solid var(--color-border-subtle)',
              borderRadius: '16px',
              boxShadow: 'var(--color-glass-shadow)',
              overflow: 'hidden',
              p: 2,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
              {isEvaluatorAdmin ? 'Re-Evaluation Requests' : 'Recheck Requests'} · {filteredRechecks.length}
            </Typography>
            {filteredRechecks.length === 0 ? (
              <Alert severity="info">
                {isEvaluatorAdmin
                  ? 'No pending Re-Evaluation requests from Recruiters.'
                  : 'No pending recheck requests from Recruiters.'}
              </Alert>
            ) : (
              <DataTable
                rows={filteredRechecks}
                columns={[
                  {
                    id: 'candidate',
                    label: 'Candidate',
                    render: (row) => (
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{String(row.candidateName || '')}</Typography>
                        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                          {String(row.appliedPosition || '—')} · {String(row.clientName || '—')}
                        </Typography>
                      </Box>
                    ),
                  },
                    {
                      id: 'evaluator',
                      label: 'Submitted By',
                      minWidth: isEvaluatorAdmin ? 130 : 140,
                      render: (sheet) => {
                        const mine = isMySubmission(sheet as unknown as Record<string, unknown>);
                        return (
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {String(sheet.submittedBy || sheet.evaluatorName || '')}
                            </Typography>
                            {mine ? (
                              <Chip
                                size="small"
                                label="My Submission"
                                sx={{
                                  mt: 0.35,
                                  height: 20,
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  bgcolor: 'color-mix(in srgb, #0EA5E9 12%, var(--color-bg-card))',
                                  color: 'color-mix(in srgb, #0369A1 75%, var(--color-text-primary))',
                                  border: '1px solid color-mix(in srgb, #0EA5E9 28%, transparent)',
                                }}
                              />
                            ) : (
                              <Typography variant="caption" color="text.secondary">
                                {String((sheet as unknown as Record<string, unknown>).submissionSource || 'EVALUATOR') === 'ADMIN'
                                  ? 'Admin'
                                  : 'Evaluator'}
                              </Typography>
                            )}
                          </Box>
                        );
                      },
                    },
                  {
                    id: 'recruiter',
                    label: 'Requested By',
                    render: (row) => <Typography variant="body2">{String(row.recruiterName || 'Recruiter')}</Typography>,
                  },
                  {
                    id: 'reason',
                    label: isEvaluatorAdmin ? 'Re-Evaluation Reason' : 'Recheck Reason',
                    render: (row) => <Typography variant="body2">{String(row.reason || '—')}</Typography>,
                  },
                  {
                    id: 'requestedAt',
                    label: 'Requested',
                    render: (row) => (
                      <Typography variant="body2">{formatDateTime(String(row.requestedAt || ''))}</Typography>
                    ),
                  },
                  {
                    id: 'status',
                    label: 'Status',
                    render: (row) => <StatusBadge status={String(row.status || 'Recheck Pending')} />,
                  },
                  {
                    id: 'actions',
                    label: 'Actions',
                    align: 'right',
                    render: (row) => (
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                        onClick={() => {
                          if (isEvaluatorAdmin) {
                            navigate(`/feedback-review/re-evaluation/${encodeURIComponent(String(row.id))}`);
                            return;
                          }
                          setSelectedRecheck(row);
                          setRecheckDecision(null);
                          setRecheckDecisionComment('');
                          setAssignDialogOpen(false);
                          setAssigneeEvaluatorId('');
                          setAssignReason('');
                        }}
                      >
                        {isEvaluatorAdmin && !['Recheck Pending', 'In Review'].includes(String(row.status || '')) ? 'View' : 'Review'}
                      </Button>
                    ),
                  },
                ]}
                getRowId={(row) => String(row.id)}
                searchPlaceholder={isEvaluatorAdmin ? 'Search Re-Evaluation by candidate...' : 'Search recheck by candidate...'}
                emptyTitle={isEvaluatorAdmin ? 'No Re-Evaluation requests' : 'No recheck requests'}
                emptyDescription={isEvaluatorAdmin ? 'Recruiter Re-Evaluation requests will appear here.' : 'Recruiter recheck requests will appear here.'}
              />
            )}
          </Paper>
        </Box>
      )}

      {statusFilter !== 'Recheck' && sectionTab === 'sheets' && (
        <Box sx={{ minWidth: 0, mb: 2.5 }}>
          {filteredSubmittedSheets.length > 0 ? (
            <Paper
              sx={{
                minWidth: 0,
                border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
                borderRadius: isEvaluatorAdmin ? '16px' : '10px',
                boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
                overflow: 'hidden',
              }}
            >
              {!isEvaluatorAdmin && (
                <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    Evaluation Sheets · {filteredSubmittedSheets.length}
                  </Typography>
                  <ExportMenu onExport={handleSheetListExport} disabled={visibleSubmittedSheets.length === 0} />
                </Box>
              )}
              <Box sx={{ p: isEvaluatorAdmin ? 1.25 : 1, ...tableShellSx }}>
                <DataTable
                  rows={sheetTableRows}
                  columns={[
                    {
                      id: 'sheet',
                      label: 'Candidate',
                      minWidth: isEvaluatorAdmin ? 180 : 160,
                      render: (sheet) => (
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {sheet.candidateName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            <ClientName name={sheet.clientName} />
                          </Typography>
                          {!isEvaluatorAdmin && (
                            <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                              {sheet.id}
                            </Typography>
                          )}
                        </Box>
                      ),
                    },
                    {
                      id: 'evaluator',
                      label: 'Submitted By',
                      minWidth: isEvaluatorAdmin ? 130 : 140,
                      render: (sheet) => {
                        const mine = isMySubmission(sheet as unknown as Record<string, unknown>);
                        return (
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {sheet.submittedBy || sheet.evaluatorName}
                            </Typography>
                            {mine ? (
                              <Chip
                                size="small"
                                label="My Submission"
                                sx={{
                                  mt: 0.35,
                                  height: 20,
                                  fontSize: '0.65rem',
                                  fontWeight: 700,
                                  bgcolor: 'color-mix(in srgb, #0EA5E9 12%, var(--color-bg-card))',
                                  color: 'color-mix(in srgb, #0369A1 75%, var(--color-text-primary))',
                                  border: '1px solid color-mix(in srgb, #0EA5E9 28%, transparent)',
                                }}
                              />
                            ) : (
                              <Typography variant="caption" color="text.secondary">
                                {String((sheet as unknown as Record<string, unknown>).submissionSource || 'EVALUATOR') === 'ADMIN'
                                  ? 'Admin'
                                  : 'Evaluator'}
                              </Typography>
                            )}
                          </Box>
                        );
                      },
                    },
                    ...(isEvaluatorAdmin ? [{
                      id: 'recruiter',
                      label: 'Recruiter',
                      minWidth: 130,
                      render: (sheet: TechEvaluationSheetRecord & { recruiterName?: string }) => (
                        <Typography variant="body2" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {sheet.recruiterName || '—'}
                        </Typography>
                      ),
                    }] : []),
                    {
                      id: 'status',
                      label: 'Status',
                      minWidth: 110,
                      render: (sheet) => (
                        <StatusBadge status={String((sheet as unknown as Record<string, unknown>).reportStatus || 'Submitted')} />
                      ),
                    },
                    {
                      id: 'rating',
                      label: 'Rating',
                      minWidth: isEvaluatorAdmin ? 80 : 72,
                      render: (sheet) => (
                        <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          {sheet.overallRating} / 5
                        </Typography>
                      ),
                    },
                    {
                      id: 'submitted',
                      label: 'Submitted',
                      minWidth: isEvaluatorAdmin ? 140 : 120,
                      render: (sheet) => (
                        <Typography variant="body2" className="tabular-nums" sx={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
                          {formatDateTime(sheet.submittedAt || sheet.updatedAt)}
                        </Typography>
                      ),
                    },
                    {
                      id: 'actions',
                      label: 'Actions',
                      align: 'right',
                      minWidth: isEvaluatorAdmin ? 220 : 180,
                      render: (sheet) => {
                        const mine = isMySubmission(sheet as unknown as Record<string, unknown>);
                        const sheetStatus = String((sheet as unknown as Record<string, unknown>).reportStatus || 'Submitted');
                        const canForward =
                          !isEvaluatorAdmin
                          && !mine
                          && sheetStatus === 'Approved'
                          && !String((sheet as unknown as Record<string, unknown>).forwardedAt || '');
                        if (!isEvaluatorAdmin) {
                          return (
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.5 }}>
                              <Button size="small" variant="outlined" onClick={() => void openSheet(sheet)}>
                                Review
                              </Button>
                              <ExportMenu onExport={(format) => handleSheetExport(sheet, format)} />
                              {canForward && (
                                <Button size="small" variant="contained" onClick={() => requestForwardSheet(sheet)}>
                                  Forward
                                </Button>
                              )}
                            </Box>
                          );
                        }
                        return (
                          <Box sx={teAdminActionsSx} onClick={(event) => event.stopPropagation()}>
                            <Tooltip title={mine ? 'View your submitted evaluation sheet (read-only)' : 'Review evaluation sheet'} arrow>
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                                onClick={() => void openSheet(sheet)}
                              >
                                {mine ? 'View' : 'Review'}
                              </Button>
                            </Tooltip>
                            <ExportMenu onExport={(format) => handleSheetExport(sheet, format)} />
                          </Box>
                        );
                      },
                    },
                  ]}
                  getRowId={(sheet) => sheet.id}
                  searchPlaceholder="Search sheets by candidate, evaluator, or ID..."
                  searchFilter={sheetSearchFilter}
                  onFilteredRowsChange={setVisibleSubmittedSheets}
                  toolbarExtras={
                    isEvaluatorAdmin ? (
                      <ExportMenu onExport={handleSheetListExport} disabled={visibleSubmittedSheets.length === 0} />
                    ) : undefined
                  }
                />
              </Box>
            </Paper>
          ) : (
            <Paper
              sx={{
                p: 4,
                textAlign: 'center',
                border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
                borderRadius: isEvaluatorAdmin ? '16px' : '10px',
                boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
              }}
            >
              <Typography color="text.secondary">No evaluation sheets match the selected filters.</Typography>
            </Paper>
          )}
        </Box>
      )}

      {statusFilter !== 'Recheck' && sectionTab === 'feedback' && (
        <Paper
          sx={{
            minWidth: 0,
            border: isEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
            borderRadius: isEvaluatorAdmin ? '16px' : '10px',
            boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
            overflow: 'hidden',
          }}
        >
          {!isEvaluatorAdmin && (
            <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Evaluator Feedback · {filteredSubmittedFeedback.length}
              </Typography>
              <ExportMenu onExport={handleFeedbackListExport} disabled={visibleSubmittedFeedback.length === 0} />
            </Box>
          )}
          <Box sx={{ p: isEvaluatorAdmin ? 1.25 : 1, ...tableShellSx }}>
            {filteredSubmittedFeedback.length === 0 ? (
              <Box sx={{ p: 4, textAlign: 'center' }}>
                <Typography color="text.secondary">No evaluator feedback matches the selected filters.</Typography>
              </Box>
            ) : (
              <DataTable
                rows={filteredSubmittedFeedback}
                columns={[
                  {
                    id: 'candidate',
                    label: 'Candidate',
                    minWidth: isEvaluatorAdmin ? 180 : 150,
                    render: (row) => (
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {String(row.candidateName || '—')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {String(row.appliedPosition || '')} · <ClientName name={String(row.clientName || '')} />
                        </Typography>
                      </Box>
                    ),
                  },
                  {
                    id: 'evaluator',
                    label: 'Submitted By',
                    minWidth: 130,
                    render: (row) => {
                      const mine = isMySubmission(row);
                      return (
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {String(row.submittedBy || row.evaluatorName || '—')}
                          </Typography>
                          {mine ? (
                            <Chip
                              size="small"
                              label="My Submission"
                              sx={{
                                mt: 0.35,
                                height: 20,
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                bgcolor: 'color-mix(in srgb, #0EA5E9 12%, var(--color-bg-card))',
                                color: 'color-mix(in srgb, #0369A1 75%, var(--color-text-primary))',
                                border: '1px solid color-mix(in srgb, #0EA5E9 28%, transparent)',
                              }}
                            />
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              {String(row.submissionSource || 'EVALUATOR') === 'ADMIN' ? 'Admin' : 'Evaluator'}
                            </Typography>
                          )}
                        </Box>
                      );
                    },
                  },
                  {
                    id: 'recommendation',
                    label: 'Outcome',
                    minWidth: isEvaluatorAdmin ? 130 : 120,
                    render: (row) => {
                      const decision = String(row.candidateDecision || '');
                      const incomplete =
                        String(row.completionOutcome || '') === 'Incomplete' ||
                        String(row.interviewStatus || '') === 'Incomplete' ||
                        String(row.documentKind || '') === 'incomplete_remarks';
                      const outcome = incomplete
                        ? 'Incomplete'
                        : decision === 'Rejected' || String(row.documentKind || '') === 'rejection_remarks'
                          ? 'Rejected'
                          : String(row.status || 'Submitted');
                      return (
                        <Box>
                          <StatusBadge status={outcome} />
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                            {String(row.status || 'Submitted')}
                          </Typography>
                        </Box>
                      );
                    },
                  },
                  {
                    id: 'submitted',
                    label: 'Remark / Reason',
                    minWidth: isEvaluatorAdmin ? 160 : 140,
                    render: (row) => (
                      <Typography
                        variant="body2"
                        sx={{
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          fontSize: '0.8rem',
                          color: 'var(--color-text-secondary)',
                        }}
                      >
                        {String(
                          row.rejectionRemarks ||
                            row.incompleteReason ||
                            row.remark ||
                            row.reason ||
                            row.additionalComments ||
                            row.areasOfImprovement ||
                            row.conclusion ||
                            '—'
                        )}
                      </Typography>
                    ),
                  },
                  {
                    id: 'actions',
                    label: 'Actions',
                    align: 'right',
                    minWidth: isEvaluatorAdmin ? 220 : 180,
                    render: (row) => {
                      const mine = isMySubmission(row);
                      const canApprove =
                        !mine
                        && row.status !== 'Approved'
                        && row.status !== 'Draft'
                        && row.status !== 'Forwarded to Recruiter';
                      const canForward =
                        !isEvaluatorAdmin
                        && !mine
                        && row.status === 'Approved'
                        && !row.forwardedAt;
                      if (!isEvaluatorAdmin) {
                        return (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.5 }}>
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => {
                                setSelectedFeedback(row);
                                setFeedbackReviewComment('');
                              }}
                            >
                              Review
                            </Button>
                            <ExportMenu onExport={(format) => handleFeedbackExport(row, format)} />
                            {canApprove && (
                              <Button size="small" variant="contained" onClick={() => void handleFeedbackReview(row, 'Approved')}>
                                Approve
                              </Button>
                            )}
                            {canForward && (
                              <Button size="small" variant="contained" onClick={() => requestForwardFeedback(row)}>
                                Forward
                              </Button>
                            )}
                          </Box>
                        );
                      }
                      return (
                        <Box sx={teAdminActionsSx} onClick={(event) => event.stopPropagation()}>
                          <Tooltip title={mine ? 'View your submitted feedback (read-only)' : 'Review feedback details'} arrow>
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                              onClick={() => {
                                setSelectedFeedback(row);
                                setFeedbackReviewComment('');
                              }}
                            >
                              {mine ? 'View' : 'Review'}
                            </Button>
                          </Tooltip>
                          {canApprove && (
                            <Tooltip title="Approve this feedback" arrow>
                              <Button
                                size="small"
                                variant="contained"
                                startIcon={<HowToRegOutlinedIcon sx={{ fontSize: 15 }} />}
                                onClick={() => void handleFeedbackReview(row, 'Approved')}
                              >
                                Approve
                              </Button>
                            </Tooltip>
                          )}
                          <ExportMenu onExport={(format) => handleFeedbackExport(row, format)} />
                        </Box>
                      );
                    },
                  },
                ]}
                getRowId={(row) => String(row.id)}
                searchPlaceholder="Search feedback by candidate, evaluator, or status..."
                searchFilter={feedbackSearchFilter}
                onFilteredRowsChange={setVisibleSubmittedFeedback}
                toolbarExtras={
                  isEvaluatorAdmin ? (
                    <ExportMenu onExport={handleFeedbackListExport} disabled={visibleSubmittedFeedback.length === 0} />
                  ) : undefined
                }
              />
            )}
          </Box>
        </Paper>
      )}

      <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="sm" fullWidth>
        {selectedFeedback && (() => {
          const mine = isMySubmission(selectedFeedback);
          const decision = String(selectedFeedback.candidateDecision || '');
          const interviewStatus = String(selectedFeedback.interviewStatus || selectedFeedback.completionOutcome || '');
          const isIncomplete =
            interviewStatus === 'Incomplete' ||
            String(selectedFeedback.completionOutcome || '') === 'Incomplete' ||
            String(selectedFeedback.documentKind || '') === 'incomplete_remarks';
          const isRejected =
            decision === 'Rejected' ||
            String(selectedFeedback.documentKind || '') === 'rejection_remarks' ||
            String(selectedFeedback.id || '').includes('REJECT');
          const remarkLabel = isIncomplete
            ? 'Remark / Reason — why the evaluation was not completed'
            : isRejected
              ? 'Remark / Reason — why the candidate was not selected'
              : 'Remark / Reason';
          const remarkText = String(
            selectedFeedback.rejectionRemarks ||
              selectedFeedback.incompleteReason ||
              selectedFeedback.remark ||
              selectedFeedback.reason ||
              selectedFeedback.additionalComments ||
              selectedFeedback.areasOfImprovement ||
              selectedFeedback.conclusion ||
              selectedFeedback.strengths ||
              ''
          ).trim();
          return <>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {mine ? 'My Remark Submission' : 'Remark Review'} · {String(selectedFeedback.candidateName)}
          </DialogTitle>
          <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {mine && (
              <Alert severity="info" sx={{ borderRadius: '8px' }}>
                This is your own My Evaluations remark submission. It is read-only — edit, resubmit, and self-approval are not available.
              </Alert>
            )}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="body2"><strong>Candidate:</strong> {String(selectedFeedback.candidateName)}{!isEvaluatorAdmin && ` · ${String(selectedFeedback.candidateId)}`} · {String(selectedFeedback.appliedPosition)} · <ClientName name={String(selectedFeedback.clientName)} /></Typography>
              <Typography variant="body2"><strong>Submitted by:</strong> {String(selectedFeedback.submittedBy || selectedFeedback.evaluatorName)}{mine ? ' · My Submission' : ''}</Typography>
              <Typography variant="body2"><strong>{isEvaluatorAdmin ? 'Evaluation' : 'Interview'}:</strong> {String(selectedFeedback.interviewId)} · {selectedFeedback.interviewDate ? formatDateTime(String(selectedFeedback.interviewDate)) : 'Date unavailable'}</Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
                {remarkLabel}
              </Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: remarkText ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
                {remarkText || 'No remark provided.'}
              </Typography>
            </Paper>
            {(Array.isArray(selectedFeedback.versions) ? selectedFeedback.versions as Array<Record<string, unknown>> : []).length > 0 && (
              <>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Submission history</Typography>
                {(selectedFeedback.versions as Array<Record<string, unknown>>).map((version) => (
                  <Alert key={String(version.id || version.version)} severity={version.reviewAction === 'Approved' ? 'success' : 'info'}>
                    {`v${String(version.version)} · ${String(version.submittedBy || 'Evaluator')} · ${formatDateTime(String(version.submittedAt))}${version.reviewAction ? ` · ${String(version.reviewAction)}` : ''}${version.reviewComments ? ` — ${String(version.reviewComments)}` : ''}`}
                  </Alert>
                ))}
              </>
            )}
          </DialogContent>
          {canReturnFeedback(selectedFeedback) && (
            <Box sx={{ px: 3, pt: 1.5, pb: 0 }}>
              <TextField
                inputRef={feedbackReviewCommentRef}
                label="Admin review comments"
                helperText={
                  feedbackReviewComment.trim()
                    ? 'Ready to return — comments will be shared with the evaluator.'
                    : 'Required to return for correction. Type comments to enable the action.'
                }
                value={feedbackReviewComment}
                onChange={(event) => setFeedbackReviewComment(event.target.value)}
                multiline
                minRows={2}
                fullWidth
                required
              />
            </Box>
          )}
          <DialogActions sx={{ px: 3, pb: 2.5, pt: 1.5, gap: 1, flexWrap: 'wrap' }}>
            <Button onClick={() => setSelectedFeedback(null)}>Close</Button>
            {canReturnFeedback(selectedFeedback) && (
              <Button
                variant="outlined"
                color="error"
                disabled={feedbackReturnBusy}
                onClick={() => void handleFeedbackReview(selectedFeedback, 'Returned for Correction')}
              >
                {feedbackReturnBusy ? 'Returning...' : 'Return for Correction'}
              </Button>
            )}
            {isEvaluatorAdmin
              && !mine
              && ['Submitted', 'Pending Review', 'Feedback Submitted'].includes(String(selectedFeedback.status || 'Submitted')) && (
              <Button
                variant="contained"
                startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                onClick={() => void handleFeedbackReview(selectedFeedback, 'Approved')}
              >
                Completed
              </Button>
            )}
            {!isEvaluatorAdmin
              && !mine
              && selectedFeedback.status !== 'Approved'
              && selectedFeedback.status !== 'Draft'
              && selectedFeedback.status !== 'Forwarded to Recruiter'
              && selectedFeedback.status !== 'Correction Required'
              && selectedFeedback.status !== 'Returned for Correction' && (
              <Button variant="contained" onClick={() => void handleFeedbackReview(selectedFeedback, 'Approved')}>
                Approve Feedback
              </Button>
            )}
            {!isEvaluatorAdmin && !mine && selectedFeedback.status === 'Approved' && !selectedFeedback.forwardedAt && (
              <Button variant="contained" onClick={() => requestForwardFeedback(selectedFeedback)}>
                Forward to Recruiter
              </Button>
            )}
          </DialogActions>
        </>;
        })()}
      </Dialog>

      <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="lg" fullWidth>
        {displayedSheet && selectedSheet && (() => {
          const mine = isMySubmission(selectedSheet as unknown as Record<string, unknown>);
          return (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {mine ? 'My Evaluation Sheet' : 'Technical Evaluation Sheet'} — {selectedSheet.candidateName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedSheet.evaluationId} · {mine ? 'My Submission' : `Evaluator: ${selectedSheet.evaluatorName}`} · Client: <ClientName name={selectedSheet.clientName} />
                </Typography>
              </Box>
              <StatusBadge status={String((selectedSheet as unknown as Record<string,unknown>).reportStatus || 'Submitted')} size="md" />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              {mine && (
                <Alert severity="info" sx={{ borderRadius: '8px', mb: 2 }}>
                  This is your own My Evaluations sheet submission. It is read-only — edit, resubmit, and self-approval are not available.
                </Alert>
              )}
              <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                <Typography variant="body2"><strong>Candidate:</strong> {selectedSheet.candidateName}{!isEvaluatorAdmin && ` (${selectedSheet.candidateId})`}</Typography>
                <Typography variant="body2"><strong>{isEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID'}:</strong> {selectedSheet.evaluationId}</Typography>
                <Typography variant="body2"><strong>Job Position:</strong> {selectedSheet.skills.join(', ')}</Typography>
                <Typography variant="body2"><strong>{isEvaluatorAdmin ? 'Evaluation Date' : 'Interview Date'}:</strong> {formatDateOnly(selectedSheet.evaluationDate)}</Typography>
                <Typography variant="body2"><strong>Submitted by:</strong> {selectedSheet.submittedBy || selectedSheet.evaluatorName}{mine ? ' · My Submission' : ''}</Typography>
                <Typography variant="body2">
                  <strong>Status:</strong> {String((selectedSheet as unknown as Record<string, unknown>).reportStatus || 'Submitted')}
                  {!isEvaluatorAdmin && (
                    <>
                      {' · '}
                      <strong>Forwarding:</strong>{' '}
                      {String((selectedSheet as unknown as Record<string, unknown>).forwardedAt || '')
                        ? `Forwarded by ${String((selectedSheet as unknown as Record<string, unknown>).forwardedBy)} on ${formatDateTime(String((selectedSheet as unknown as Record<string, unknown>).forwardedAt))}`
                        : 'Not forwarded'}
                    </>
                  )}
                </Typography>
              </Box>

              <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto', mb: 2 }}>
                <Table size="small" sx={{ minWidth: 650 }}>
                  <TableHead>
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                      <TableCell sx={{ fontWeight: 700, minWidth: 220 }}>Criteria</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 130 }}>Evaluator Rating</TableCell>
                      <TableCell sx={{ fontWeight: 700, minWidth: 300 }}>Remarks / Notes / Observation</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {displayedSheet.criteria.map((criterion, index) => (
                      <TableRow key={criterion.id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{criterion.criterion || '—'}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{criterion.rating ?? '—'} / 5</TableCell>
                        <TableCell>{criterion.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Calculated Overall Rating</TableCell>
                      <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{displayedSheet.overallRating} / 5.0</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              {(selectedSheet.finalRecommendation || selectedSheet.strengths || selectedSheet.areasOfImprovement || selectedSheet.additionalComments) && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px', mb: 2 }}>
                  {selectedSheet.finalRecommendation && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Final Recommendation:</strong> {selectedSheet.finalRecommendation}</Typography>
                  )}
                  {selectedSheet.strengths && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Strengths:</strong> {selectedSheet.strengths}</Typography>
                  )}
                  {selectedSheet.areasOfImprovement && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Areas of Improvement:</strong> {selectedSheet.areasOfImprovement}</Typography>
                  )}
                  {selectedSheet.additionalComments && (
                    <Typography variant="body2"><strong>Additional Comments:</strong> {selectedSheet.additionalComments}</Typography>
                  )}
                </Paper>
              )}

              <Alert severity="info" sx={{ borderRadius: '8px' }}>
                {mine
                  ? 'This report is preserved exactly as you submitted it from My Evaluations.'
                  : 'This report is preserved exactly as submitted by the evaluator. Administrative approval comments are tracked separately in version history.'}
              </Alert>
              <Paper variant="outlined" sx={{ mt: 2, p: 2, borderRadius: '8px' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Evaluation History &amp; Feedback History</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                  {sheetHistory.versions.map(v => <Button key={String(v.version)} size="small" variant={sheetVersion===Number(v.version)?'contained':'outlined'} onClick={()=>setSheetVersion(Number(v.version))}>v{String(v.version)} · {formatDateTime(String(v.submittedAt))}</Button>)}
                </Box>
                {versionChanges.length>0 && <Alert severity="info" sx={{mb:1}}><strong>Changes in latest version:</strong><br/>{versionChanges.join(' · ')}</Alert>}
                {sheetHistory.actions.map((a,i)=>(
                  <Typography key={i} variant="body2" sx={{mb:.5}}>
                    <strong>{String(a.action)}</strong>
                    {' · '}
                    {String(a.userName || a.reviewerName || 'Admin')}
                    {' · '}
                    {formatDateTime(String(a.createdAt || a.reviewedAt || ''))}
                    {a.comments || a.correctionTarget ? ` — ${[a.correctionTarget, a.comments].filter(Boolean).join(': ')}` : ''}
                  </Typography>
                ))}
                {!sheetHistory.versions.length && !sheetHistory.actions.length && (
                  <Typography variant="body2" color="text.secondary">No historical versions recorded.</Typography>
                )}
              </Paper>
            </DialogContent>
            {canReturnSheet(selectedSheet) && (
              <Box sx={{ px: 3, pt: 1.5, pb: 0 }}>
                <TextField
                  inputRef={sheetReviewCommentRef}
                  label="Admin Review Comments"
                  helperText={
                    sheetReviewComment.trim()
                      ? 'Ready to return — comments will be shared with the evaluator.'
                      : 'Required to return for correction. Type comments, then click Return for Correction.'
                  }
                  multiline
                  minRows={2}
                  fullWidth
                  required
                  value={sheetReviewComment}
                  onChange={(e) => setSheetReviewComment(e.target.value)}
                  placeholder="Explain what needs correction…"
                />
              </Box>
            )}
            <DialogActions sx={{ px: 3, pb: 2.5, pt: 1.5, gap: 1, flexWrap: 'wrap' }}>
              <Button onClick={() => setSelectedSheet(null)}>Close</Button>
              <ExportMenu onExport={(format) => handleSheetExport(displayedSheet, format)} />
              {canReturnSheet(selectedSheet) && (
                <Button
                  variant="outlined"
                  color="error"
                  disabled={sheetReturnBusy}
                  onClick={() => void handleSheetReview(selectedSheet, 'Returned for Correction')}
                >
                  {sheetReturnBusy ? 'Returning...' : 'Return for Correction'}
                </Button>
              )}
              {isEvaluatorAdmin
                && !mine
                && String((selectedSheet as unknown as Record<string, unknown>).reportStatus || selectedSheet.status || 'Submitted') === 'Submitted' && (
                <Button
                  variant="contained"
                  startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                  onClick={() => void handleSheetReview(selectedSheet, 'Approved')}
                >
                  Completed
                </Button>
              )}
              {!isEvaluatorAdmin
                && !mine
                && !['Approved', 'Draft', 'Forwarded to Recruiter', 'Correction Required', 'Returned for Correction'].includes(
                  String((selectedSheet as unknown as Record<string, unknown>).reportStatus || 'Submitted')
                ) && (
                <Button
                  variant="contained"
                  startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                  onClick={() => void handleSheetReview(selectedSheet, 'Approved')}
                >
                  Approve Sheet
                </Button>
              )}
              {!isEvaluatorAdmin
                && !mine
                && String((selectedSheet as unknown as Record<string, unknown>).reportStatus) === 'Approved'
                && !String((selectedSheet as unknown as Record<string, unknown>).forwardedAt || '') && (
                <Button variant="contained" color="success" onClick={() => requestForwardSheet(selectedSheet)}>
                  Forward to Recruiter
                </Button>
              )}
            </DialogActions>
          </>
          );
        })()}
      </Dialog>

      <Dialog
        open={!isEvaluatorAdmin && Boolean(forwardTarget)}
        onClose={() => {
          if (!forwarding) setForwardTarget(null);
        }}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '16px',
              border: '1px solid var(--color-border-subtle)',
              boxShadow: 'var(--color-glass-shadow)',
            },
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, letterSpacing: '-0.02em', pb: 1 }}>
          Forward to Recruiter
        </DialogTitle>
        <DialogContent sx={{ pt: '4px !important' }}>
          <Alert severity="info" sx={{ borderRadius: '10px', mb: 1.5 }}>
            {forwardTarget?.kind === 'sheet'
              ? 'This approved evaluation sheet will be shared with the Recruiter for hiring follow-up.'
              : 'This approved evaluator feedback will be shared with the Recruiter for hiring follow-up.'}
          </Alert>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {forwardTarget?.kind === 'sheet' ? (
              <>
                Forward the approved evaluation sheet for{' '}
                <strong>{forwardTarget.sheet.candidateName}</strong>
                {forwardTarget.sheet.id ? ` (${forwardTarget.sheet.id})` : ''} to the Recruiter?
              </>
            ) : forwardTarget?.kind === 'feedback' ? (
              <>
                Forward approved feedback for{' '}
                <strong>{String(forwardTarget.record.candidateName || 'this candidate')}</strong>
                {forwardTarget.record.id ? ` (${String(forwardTarget.record.id)})` : ''} to the Recruiter?
              </>
            ) : null}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button
            onClick={() => setForwardTarget(null)}
            disabled={forwarding}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<SendOutlinedIcon />}
            disabled={forwarding}
            onClick={() => void confirmForward()}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px' }}
          >
            {forwarding ? 'Forwarding…' : 'Confirm Forward'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(selectedRecheck) && !assignDialogOpen}
        onClose={() => {
          if (!recheckDeciding) closeRecheckDialogs();
        }}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>{isEvaluatorAdmin ? 'Re-Evaluation Review' : 'Recheck Review'}</DialogTitle>
        <DialogContent dividers>
          {selectedRecheck && (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              <Typography variant="body2">
                <strong>Requested by:</strong> {String(selectedRecheck.recruiterName || 'Recruiter')} · {formatDateTime(String(selectedRecheck.requestedAt || ''))}
              </Typography>
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                <strong>{isEvaluatorAdmin ? 'Re-Evaluation reason:' : 'Recheck reason:'}</strong> {String(selectedRecheck.reason || '—')}
              </Alert>
              {(() => {
                const evaluationId = String(selectedRecheck.evaluationId || selectedRecheck.interviewId || '');
                const sheetId = String(selectedRecheck.sheetId || '');
                const sheet = submittedSheets.find((item) => item.id === sheetId)
                  || submittedSheets.find((item) => item.evaluationId === evaluationId);
                const feedback = submittedFeedback.find(
                  (item) => String(item.interviewId || item.evaluationId || '') === evaluationId
                );
                const sheetStatus = sheet
                  ? String((sheet as unknown as Record<string, unknown>).reportStatus || sheet.status || 'Submitted')
                  : '';
                const criteria = sheet && Array.isArray(sheet.criteria) ? sheet.criteria : [];
                return (
                  <>
                    {sheet ? (
                      <>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2 }}>
                          <Box>
                            <Typography variant="h6" sx={{ fontWeight: 700 }}>
                              Technical Evaluation Sheet — {sheet.candidateName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {sheet.evaluationId} · Evaluator: {sheet.evaluatorName} · Client: <ClientName name={sheet.clientName} />
                            </Typography>
                          </Box>
                          <StatusBadge status={sheetStatus} size="md" />
                        </Box>
                        <Box sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                          <Typography variant="body2"><strong>Candidate:</strong> {sheet.candidateName}{!isEvaluatorAdmin && ` (${sheet.candidateId})`}</Typography>
                          <Typography variant="body2"><strong>{isEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID'}:</strong> {sheet.evaluationId}</Typography>
                          <Typography variant="body2"><strong>Job Position:</strong> {Array.isArray(sheet.skills) && sheet.skills.length ? sheet.skills.join(', ') : String(selectedRecheck.appliedPosition || '—')}</Typography>
                          <Typography variant="body2"><strong>{isEvaluatorAdmin ? 'Evaluation Date' : 'Interview Date'}:</strong> {sheet.evaluationDate ? formatDateOnly(sheet.evaluationDate) : '—'}</Typography>
                          <Typography variant="body2"><strong>Submitted by:</strong> {sheet.submittedBy || sheet.evaluatorName}</Typography>
                          <Typography variant="body2"><strong>Status:</strong> {sheetStatus}</Typography>
                        </Box>
                        <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                          <Table size="small" sx={{ minWidth: 650 }}>
                            <TableHead>
                              <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                                <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                                <TableCell sx={{ fontWeight: 700, minWidth: 220 }}>Criteria</TableCell>
                                <TableCell sx={{ fontWeight: 700, width: 130 }}>Evaluator Rating</TableCell>
                                <TableCell sx={{ fontWeight: 700, minWidth: 300 }}>Remarks / Notes / Observation</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {criteria.map((criterion, index) => (
                                <TableRow key={criterion.id || `${criterion.criterion}-${index}`}>
                                  <TableCell>{index + 1}</TableCell>
                                  <TableCell>{criterion.criterion || '—'}</TableCell>
                                  <TableCell sx={{ fontWeight: 700 }}>{criterion.rating ?? '—'} / 5</TableCell>
                                  <TableCell>{criterion.remarks || '—'}</TableCell>
                                </TableRow>
                              ))}
                              <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                                <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Calculated Overall Rating</TableCell>
                                <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{sheet.overallRating} / 5.0</TableCell>
                                <TableCell />
                              </TableRow>
                            </TableBody>
                          </Table>
                        </TableContainer>
                        {(sheet.finalRecommendation || sheet.strengths || sheet.areasOfImprovement || sheet.additionalComments) && (
                          <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
                            {sheet.finalRecommendation && (
                              <Typography variant="body2" sx={{ mb: 1 }}><strong>Final Recommendation:</strong> {sheet.finalRecommendation}</Typography>
                            )}
                            {sheet.strengths && (
                              <Typography variant="body2" sx={{ mb: 1 }}><strong>Strengths:</strong> {sheet.strengths}</Typography>
                            )}
                            {sheet.areasOfImprovement && (
                              <Typography variant="body2" sx={{ mb: 1 }}><strong>Areas of Improvement:</strong> {sheet.areasOfImprovement}</Typography>
                            )}
                            {sheet.additionalComments && (
                              <Typography variant="body2"><strong>Additional Comments:</strong> {sheet.additionalComments}</Typography>
                            )}
                          </Paper>
                        )}
                      </>
                    ) : (
                      <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>No evaluation sheet found for this candidate.</Typography>
                    )}
                    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '12px' }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>Feedback Form</Typography>
                      {feedback ? (
                        <>
                          <Typography variant="body2">Status: {String(feedback.status || '—')}</Typography>
                          <Typography variant="body2">Rating: {String(feedback.overallRating || '—')} / 5 · Recommendation: {String(feedback.recommendation || '—')}</Typography>
                          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                            Submitted {feedback.submittedAt ? formatDateTime(String(feedback.submittedAt)) : '—'} by {String(feedback.evaluatorName || '—')}
                          </Typography>
                        </>
                      ) : (
                        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>No feedback form found for this candidate.</Typography>
                      )}
                    </Paper>
                  </>
                );
              })()}
              {String(selectedRecheck.status) === 'Recheck Pending' && (
                <>
                  {recheckDecision === 'Rejected' && (
                    <TextField
                      label="Reason for rejection"
                      value={recheckDecisionComment}
                      onChange={(event) => setRecheckDecisionComment(event.target.value)}
                      multiline
                      minRows={2}
                      fullWidth
                      required
                    />
                  )}
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button
                      variant={recheckDecision === 'Selected' ? 'contained' : 'outlined'}
                      color="success"
                      startIcon={<HowToRegOutlinedIcon fontSize="small" />}
                      onClick={() => openAssignDialog()}
                    >
                      Selected
                    </Button>
                    <Button
                      variant={recheckDecision === 'Rejected' ? 'contained' : 'outlined'}
                      color="error"
                      onClick={() => setRecheckDecision('Rejected')}
                    >
                      Rejected
                    </Button>
                  </Box>
                </>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button
            onClick={() => closeRecheckDialogs()}
            disabled={recheckDeciding}
          >
            Close
          </Button>
          {String(selectedRecheck?.status || '') === 'Recheck Pending' && recheckDecision === 'Rejected' && (
            <Button
              variant="contained"
              color="error"
              disabled={!recheckDecisionComment.trim() || recheckDeciding}
              onClick={() => void confirmRecheckDecision()}
            >
              {recheckDeciding ? 'Saving…' : 'Confirm Rejected'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog
        open={assignDialogOpen && Boolean(selectedRecheck)}
        onClose={() => {
          if (!recheckDeciding) {
            setAssignDialogOpen(false);
            setRecheckDecision(null);
            setAssigneeEvaluatorId('');
            setAssignReason('');
          }
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 800 }}>Assign Re-Evaluation</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Assign {String(selectedRecheck?.candidateName || 'this candidate')} to an evaluator, including yourself.
          </Typography>
          <RadioGroup
            value={assigneeEvaluatorId}
            onChange={(event) => setAssigneeEvaluatorId(event.target.value)}
          >
            {assignEvaluators.map((evaluator) => (
              <FormControlLabel
                key={evaluator.id}
                value={evaluator.id}
                control={<Radio />}
                label={
                  evaluator.id === selfEvaluatorId
                    ? `Assign to myself (${evaluator.name})`
                    : `${evaluator.name}${evaluator.employeeId ? ` · ${evaluator.employeeId}` : ''}`
                }
              />
            ))}
          </RadioGroup>
          {assignEvaluators.length === 0 && (
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 1.5 }}>
              No evaluators are available to assign.
            </Typography>
          )}
          <TextField
            label="Reason"
            value={assignReason}
            onChange={(event) => setAssignReason(event.target.value)}
            multiline
            minRows={2}
            fullWidth
            required
            sx={{ mt: 1.5 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button
            onClick={() => {
              setAssignDialogOpen(false);
              setRecheckDecision(null);
              setAssigneeEvaluatorId('');
              setAssignReason('');
            }}
            disabled={recheckDeciding}
          >
            Back
          </Button>
          <Button
            variant="contained"
            color="success"
            disabled={!assigneeEvaluatorId || !assignReason.trim() || recheckDeciding}
            onClick={() => void confirmRecheckDecision()}
          >
            {recheckDeciding ? 'Saving…' : 'Confirm Selected'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

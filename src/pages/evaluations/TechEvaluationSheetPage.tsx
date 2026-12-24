import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { interviewsApi } from '../../services/apiClient';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import {
  TechEvaluationProblemStatement,
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
  TechEvaluationSheetRecord,
  UserRole,
} from '../../types';
import {
  createDefaultEvaluationSheetRows,
  exportEvaluationSheetToExcel,
  buildEvaluationSheetDocxBytes,
  downloadEvaluationSheetDocx,
  isEvaluationSheetComplete,
} from '../../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, buildTeAdminEvaluationSheetPdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { TechEvaluationSheetImageAttachments } from './TechEvaluationSheetImageAttachments';
import { ProblemStatementsTable, createDefaultProblemStatements } from './ProblemStatementsTable';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { feedbackApi } from '../../services/apiClient';
import { RecruiterReevaluationPanel } from '../feedback/RecruiterReevaluationPanel';
import { ExportMenu } from '../../components/ExportMenu';

export const TechEvaluationSheetPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    evaluations,
    evaluators,
    techEvaluationSheets,
    saveTechEvaluationSheet,
    syncBackendInterviews,
  } = useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isTechAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const adminBlankMode = isTechAdmin && searchParams.get('mode') === 'admin-blank';
  const canViewSharedSheets = (isTechAdmin || isRecruiter) && !adminBlankMode;
  const myEvaluator = evaluators.find((evaluator) => evaluator.userId === currentUser?.id);

  // Admin blank form-filling belongs inside Interviews — redirect legacy deep links.
  useEffect(() => {
    if (!adminBlankMode) return;
    const evalId = searchParams.get('evalId');
    navigate(evalId ? `/interviews?id=${encodeURIComponent(evalId)}` : '/interviews', { replace: true });
  }, [adminBlankMode, navigate, searchParams]);

  useEffect(() => {
    if (![UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN].includes(currentUser?.role as UserRole)) return;
    interviewsApi
      .list()
      .then((res) => syncBackendInterviews(res.interviews))
      .catch(() => { });
  }, [currentUser?.role, syncBackendInterviews]);

  const myEvaluations = useMemo(
    () =>
      evaluations.filter(
        (evaluation) =>
          (isTechAdmin ? Boolean(evaluation.evaluatorId) : myEvaluator && evaluation.evaluatorId === myEvaluator.id) &&
          evaluation.status !== 'Cancelled'
      ),
    [evaluations, myEvaluator, isTechAdmin]
  );
  const [selectedEvalId, setSelectedEvalId] = useState('');
  const [recruiterMainTab, setRecruiterMainTab] = useState(0);
  const [sheetDialogOpen, setSheetDialogOpen] = useState(() => Boolean(searchParams.get('evalId')));
  const [allowCandidateSelectionInDialog, setAllowCandidateSelectionInDialog] = useState(false);
  const [criteria, setCriteria] = useState<TechEvaluationSheetCriterion[]>(() =>
    createDefaultEvaluationSheetRows()
  );
  const [images, setImages] = useState<TechEvaluationSheetImage[]>([]);
  const [problemStatements, setProblemStatements] = useState<TechEvaluationProblemStatement[]>(() =>
    createDefaultProblemStatements()
  );
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
  const [submittedSheetsFromBackend, setSubmittedSheetsFromBackend] = useState<TechEvaluationSheetRecord[]>([]);
  const [conclusion, setConclusion] = useState<'Fit' | 'Borderline Fit' | 'Not Fit'>('Fit');
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');
  const sheetEditorRef = useRef<HTMLDivElement | null>(null);
  const appliedParamRef = useRef<string | null>(null);
  const [sheetTab, setSheetTab] = useState<'pending' | 'submitted' | 'needsCorrection'>('pending');
  const [sheetPage, setSheetPage] = useState(0);
  const [sheetRowsPerPage, setSheetRowsPerPage] = useState(8);

  const refreshSubmittedSheets = useCallback(async () => {
    const res = await feedbackApi.listSheets();
    const mapped = (res.sheets || [])
      .filter((sheet) => {
        const status = String(sheet.status || '');
        const reportStatus = String(sheet.reportStatus || '');
        if (isTechAdmin) return status === 'Submitted' || status === 'Draft';
        return status === 'Submitted' || reportStatus === 'Correction Required';
      })
      .map((sheet): TechEvaluationSheetRecord => ({
        id: String(sheet.id || sheet.evaluation_id || ''),
        evaluationId: String(sheet.evaluation_id || sheet.evaluationId || ''),
        candidateId: String(sheet.candidate_id || sheet.candidateId || ''),
        candidateName: String(sheet.candidate_name || sheet.candidateName || ''),
        evaluatorId: String(sheet.evaluator_id || sheet.evaluatorId || ''),
        evaluatorName: String(sheet.evaluator_name || sheet.evaluatorName || ''),
        department: String(sheet.department || 'Backend Engineering'),
        market: (sheet.market as TechEvaluationSheetRecord['market']) || 'Domestic',
        clientName: String(sheet.client_name || sheet.clientName || ''),
        skills: Array.isArray(sheet.skills) ? sheet.skills as string[] : [],
        evaluationDate: String(sheet.evaluation_date || sheet.scheduled_start || sheet.updated_at || ''),
        criteria: Array.isArray(sheet.criteria) ? sheet.criteria as TechEvaluationSheetCriterion[] : [],
        images: Array.isArray(sheet.images) ? sheet.images as TechEvaluationSheetImage[] : [],
        overallRating: Number(sheet.overall_rating || sheet.overallRating || 0),
        status: String(sheet.status) === 'Draft' ? 'Draft' : 'Submitted',
        reportStatus: String(sheet.reportStatus || sheet.status || 'Submitted'),
        reviewComments: sheet.reviewComments ? String(sheet.reviewComments) : undefined,
        reviewedAt: sheet.reviewedAt ? String(sheet.reviewedAt) : undefined,
        updatedAt: String(sheet.updated_at || sheet.updatedAt || ''),
        submittedAt: sheet.submitted_at ? String(sheet.submitted_at) : sheet.submittedAt ? String(sheet.submittedAt) : undefined,
        submittedBy: sheet.submitted_by ? String(sheet.submitted_by) : undefined,
        finalRecommendation: String(sheet.finalRecommendation || ''),
        strengths: String(sheet.strengths || ''),
        areasOfImprovement: String(sheet.areasOfImprovement || ''),
        additionalComments: String(sheet.additionalComments || ''),
        problemStatements: Array.isArray(sheet.problemStatements)
          ? (sheet.problemStatements as TechEvaluationProblemStatement[])
          : undefined,
      }));
    setSubmittedSheetsFromBackend(mapped);
  }, [isTechAdmin]);

  useEffect(() => {
    void refreshSubmittedSheets().catch(() => { });
    const onShared = () => {
      void refreshSubmittedSheets().catch(() => { });
    };
    window.addEventListener('sylvaeval:shared-workflow-changed', onShared);
    window.addEventListener('sylvaeval:account-data-changed', onShared);
    return () => {
      window.removeEventListener('sylvaeval:shared-workflow-changed', onShared);
      window.removeEventListener('sylvaeval:account-data-changed', onShared);
    };
  }, [refreshSubmittedSheets]);

  const interviewedEvaluations = useMemo(
    () =>
      myEvaluations.filter((ev) => {
        const hasSheet = techEvaluationSheets.some((s) => s.evaluationId === ev.id);
        return (
          hasSheet ||
          [
            'Awaiting Feedback',
            'Feedback Submitted',
            'Under Review',
            'Correction Required',
            'Approved',
            'Report Generated',
            'Completed',
          ].includes(ev.status)
        );
      }),
    [myEvaluations, techEvaluationSheets]
  );

  const getSheetReportStatus = useCallback(
    (evaluationId: string) => {
      const backend = submittedSheetsFromBackend.find((sheet) => sheet.evaluationId === evaluationId);
      const state = techEvaluationSheets.find((sheet) => sheet.evaluationId === evaluationId);
      return String(backend?.reportStatus || state?.reportStatus || state?.status || '');
    },
    [submittedSheetsFromBackend, techEvaluationSheets]
  );

  const needsCorrectionSheetRows = useMemo(() => {
    return interviewedEvaluations
      .map((ev) => {
        const backend = submittedSheetsFromBackend.find((sheet) => sheet.evaluationId === ev.id);
        const state = techEvaluationSheets.find((sheet) => sheet.evaluationId === ev.id);
        const sheet = backend || state;
        const reportStatus = String(sheet?.reportStatus || '');
        if (reportStatus !== 'Correction Required' && reportStatus !== 'Returned for Correction') return null;
        return {
          evaluation: ev,
          sheet,
          documentType: 'Evaluation Sheet',
          correctionReason: String(
            (sheet as (TechEvaluationSheetRecord & { reviewComments?: string }) | undefined)?.reviewComments || 'Correction required'
          ),
          returnedAt: String(
            (sheet as (TechEvaluationSheetRecord & { reviewedAt?: string }) | undefined)?.reviewedAt
            || sheet?.updatedAt
            || ''
          ),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }, [interviewedEvaluations, submittedSheetsFromBackend, techEvaluationSheets]);

  const submittedSheetEvaluations = useMemo(
    () =>
      interviewedEvaluations.filter((ev) => {
        const hasSubmitted = techEvaluationSheets.some((s) => s.evaluationId === ev.id && s.status === 'Submitted')
          || submittedSheetsFromBackend.some((s) => s.evaluationId === ev.id && s.status === 'Submitted');
        if (!hasSubmitted) return false;
        const reportStatus = getSheetReportStatus(ev.id);
        return reportStatus !== 'Correction Required' && reportStatus !== 'Returned for Correction';
      }),
    [interviewedEvaluations, techEvaluationSheets, submittedSheetsFromBackend, getSheetReportStatus]
  );

  const pendingSheetEvaluations = useMemo(
    () =>
      interviewedEvaluations.filter((ev) => {
        const hasSubmitted = techEvaluationSheets.some((s) => s.evaluationId === ev.id && s.status === 'Submitted')
          || submittedSheetsFromBackend.some((s) => s.evaluationId === ev.id && s.status === 'Submitted');
        return !hasSubmitted;
      }),
    [interviewedEvaluations, techEvaluationSheets, submittedSheetsFromBackend]
  );

  const activeSheetEvaluations =
    sheetTab === 'submitted'
      ? submittedSheetEvaluations
      : sheetTab === 'needsCorrection'
        ? needsCorrectionSheetRows.map((row) => row.evaluation)
        : pendingSheetEvaluations;

  const paginatedEvaluations = useMemo(
    () =>
      activeSheetEvaluations.slice(
        sheetPage * sheetRowsPerPage,
        sheetPage * sheetRowsPerPage + sheetRowsPerPage
      ),
    [activeSheetEvaluations, sheetPage, sheetRowsPerPage]
  );

  useEffect(() => {
    const paramId = searchParams.get('evalId');
    if (paramId && appliedParamRef.current !== paramId && myEvaluations.some((e) => e.id === paramId)) {
      appliedParamRef.current = paramId;
      setSelectedEvalId(paramId);
      setSheetDialogOpen(true);
      return;
    }
    if (!selectedEvalId && myEvaluations.length > 0) {
      setSelectedEvalId(myEvaluations[0].id);
    }
  }, [searchParams, myEvaluations, selectedEvalId]);

  const handleSelectEvaluation = (id: string, openDialog = false) => {
    setSelectedEvalId(id);
    if (searchParams.get('evalId') || searchParams.get('mode')) {
      if (adminBlankMode) {
        setSearchParams({ evalId: id, mode: 'admin-blank' }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
    }
    if (openDialog) {
      setAllowCandidateSelectionInDialog(false);
      setSheetDialogOpen(true);
    }
  };

  const handleOpenNewSheet = () => {
    const firstPending =
      myEvaluations.find(
        (ev) => !techEvaluationSheets.some((s) => s.evaluationId === ev.id && s.status === 'Submitted')
      ) || myEvaluations[0];
    if (firstPending) {
      setSelectedEvalId(firstPending.id);
    }
    setAllowCandidateSelectionInDialog(true);
    setSheetDialogOpen(true);
  };

  const selectedEvaluation = myEvaluations.find((evaluation) => evaluation.id === selectedEvalId);
  const savedSheetFromState = techEvaluationSheets.find((sheet) => sheet.evaluationId === selectedEvalId);
  const savedSheetFromBackend = submittedSheetsFromBackend.find((sheet) => sheet.evaluationId === selectedEvalId);
  const savedSheet = savedSheetFromBackend
    ? {
      ...savedSheetFromState,
      ...savedSheetFromBackend,
      problemStatements:
        savedSheetFromState?.problemStatements ?? savedSheetFromBackend.problemStatements,
    }
    : savedSheetFromState;
  const sheetReportStatus = String(
    (savedSheet as (TechEvaluationSheetRecord & { reportStatus?: string; reviewComments?: string }) | undefined)?.reportStatus
    || savedSheet?.status
    || ''
  );
  const needsSheetCorrection =
    sheetReportStatus === 'Correction Required' || sheetReportStatus === 'Returned for Correction';
  const isSheetLocked = Boolean(savedSheet?.status === 'Submitted' && !needsSheetCorrection);
  const sheetCorrectionComments = String(
    (savedSheet as (TechEvaluationSheetRecord & { reviewComments?: string }) | undefined)?.reviewComments || ''
  );

  useEffect(() => {
    if (adminBlankMode) {
      // Admin blank form: template criteria only — never copy another evaluator's submitted sheet.
      setCriteria(createDefaultEvaluationSheetRows());
      setImages([]);
      setProblemStatements(createDefaultProblemStatements());
      setConclusion('Fit');
      setStrengths('');
      setAreasOfImprovement('');
      setAdditionalComments('');
      return;
    }
    setCriteria(savedSheet?.criteria || createDefaultEvaluationSheetRows());
    setImages(savedSheet?.images || []);
    setProblemStatements(
      savedSheet?.problemStatements && savedSheet.problemStatements.length > 0
        ? savedSheet.problemStatements
        : createDefaultProblemStatements()
    );
    setConclusion((savedSheet?.finalRecommendation as 'Fit' | 'Borderline Fit' | 'Not Fit') || 'Fit');
    setStrengths(savedSheet?.strengths || '');
    setAreasOfImprovement(savedSheet?.areasOfImprovement || '');
    setAdditionalComments(savedSheet?.additionalComments || '');
  }, [selectedEvalId, savedSheet, adminBlankMode]);

  const ratedCriteria = criteria.filter(
    (criterion) => criterion.criterion.trim() && criterion.rating !== null
  );
  const overallRating = ratedCriteria.length
    ? Number(
      (
        ratedCriteria.reduce((total, criterion) => total + (criterion.rating ?? 0), 0) /
        ratedCriteria.length
      ).toFixed(1)
    )
    : 0;

  const updateCriterion = (id: string, patch: Partial<TechEvaluationSheetCriterion>) => {
    setCriteria((current) =>
      current.map((criterion) =>
        criterion.id === id ? { ...criterion, ...patch } : criterion
      )
    );
  };

  const addCriterion = () => {
    setCriteria((current) => [
      ...current,
      {
        id: `criterion-${Date.now()}-${current.length}`,
        criterion: '',
        rating: null,
        remarks: '',
      },
    ]);
  };

  const exportSheet = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (sheet.status !== 'Submitted' || !check.complete) {
      showToast('Incomplete evaluation sheets cannot be shared or exported.', 'error');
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
    showToast(`Exported evaluation sheet for ${sheet.candidateName}`, 'success');
  };

  const downloadSheetAsPdf = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) { showToast('Incomplete evaluation sheets cannot be exported.', 'error'); return; }
    const bytes = buildEvaluationSheetPdfBytes({ candidateName: sheet.candidateName, evaluationId: sheet.evaluationId, skills: sheet.skills.join(', '), evaluationDate: formatDateOnly(sheet.evaluationDate), overallRating: sheet.overallRating, rows: check.filledRows, images: sheet.images || [], recommendation: sheet.finalRecommendation, strengths: sheet.strengths, areasOfImprovement: sheet.areasOfImprovement, additionalComments: sheet.additionalComments, submittedBy: sheet.submittedBy || sheet.evaluatorName });
    triggerPdfDownload(bytes, `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`);
  };

  const downloadSheetAsDocx = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) { showToast('Incomplete evaluation sheets cannot be exported.', 'error'); return; }
    const bytes = buildEvaluationSheetDocxBytes({ candidateName: sheet.candidateName, evaluationId: sheet.evaluationId, skills: sheet.skills.join(', '), evaluationDate: formatDateOnly(sheet.evaluationDate), overallRating: sheet.overallRating, rows: check.filledRows, recommendation: sheet.finalRecommendation, strengths: sheet.strengths, areasOfImprovement: sheet.areasOfImprovement, additionalComments: sheet.additionalComments, submittedBy: sheet.submittedBy || sheet.evaluatorName });
    downloadEvaluationSheetDocx(bytes, `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.docx`);
  };

  const handleSharedSheetExport = (sheet: TechEvaluationSheetRecord, format: 'xlsx' | 'pdf' | 'docx') => {
    if (format === 'xlsx') return exportSheet(sheet);
    if (format === 'pdf') return downloadSheetAsPdf(sheet);
    return downloadSheetAsDocx(sheet);
  };

  if (adminBlankMode) {
    return null;
  }

  if (canViewSharedSheets) {
    if (isRecruiter) {
      return (
        <PageTransition>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
              Evaluations Review and Feedback
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              View approved technical evaluation sheets and submitted evaluation feedback.
            </Typography>
          </Box>
          <Tabs
            value={recruiterMainTab}
            onChange={(_, tab: number) => setRecruiterMainTab(tab)}
            sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}
          >
            <Tab label="Evaluation Review" />
            <Tab label="Re-Evaluation &amp; Re-Interview Requests" />
          </Tabs>
          {recruiterMainTab === 0 ? (
            <SubmittedEvaluationOutputs showSheets showFeedbacks recruiterTabbedView />
          ) : (
            <RecruiterReevaluationPanel />
          )}
        </PageTransition>
      );
    }
    // Only completed & submitted sheets are shared with Tech Evaluator Admin and Recruiter
    const stateSubmittedSheets = techEvaluationSheets.filter((sheet) => sheet.status === 'Submitted' || (isTechAdmin && sheet.status === 'Draft'));
    const scopedSheetsById = new Map<string, TechEvaluationSheetRecord>();
    stateSubmittedSheets.forEach((sheet) => scopedSheetsById.set(sheet.id, sheet));
    submittedSheetsFromBackend.forEach((sheet) => scopedSheetsById.set(sheet.id, sheet));
    const scopedSheets = Array.from(scopedSheetsById.values());

    const columns: ColumnDef<TechEvaluationSheetRecord>[] = [
      {
        id: 'id',
        label: 'Sheet ID',
        sortable: true,
        sortValue: (sheet) => sheet.id,
        render: (sheet) => (
          <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
            {sheet.id}
          </Typography>
        ),
      },
      {
        id: 'candidate',
        label: 'Candidate',
        sortable: true,
        sortValue: (sheet) => sheet.candidateName,
        render: (sheet) => (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{sheet.candidateName}</Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              <ClientName name={sheet.clientName} /> · {sheet.market}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'evaluator',
        label: isTechAdmin ? 'Submitted By' : 'Evaluator',
        render: (sheet) => <Typography variant="caption">{isTechAdmin ? sheet.submittedBy || sheet.evaluatorName : sheet.evaluatorName}</Typography>,
      },
      {
        id: 'rating',
        label: 'Overall Rating',
        render: (sheet) => (
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            {sheet.overallRating} / 5
          </Typography>
        ),
      },
      {
        id: 'submittedAt',
        label: 'Submitted',
        sortable: true,
        sortValue: (sheet) => sheet.submittedAt || sheet.updatedAt,
        render: (sheet) => (
          <Typography variant="caption">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography>
        ),
      },
      {
        id: 'status',
        label: 'Status',
        render: (sheet) => <StatusBadge status={sheet.reportStatus || sheet.status} />,
      },
      {
        id: 'actions',
        label: 'Actions',
        align: 'right',
        render: (sheet) => (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
            <Button size="small" variant="outlined" onClick={() => setSelectedSheet(sheet)}>
              View Sheet
            </Button>
            {isTechAdmin ? (
              <ExportMenu onExport={(format) => handleSharedSheetExport(sheet, format)} />
            ) : (
              <Button size="small" variant="contained" onClick={() => exportSheet(sheet)}>
                Export Excel
              </Button>
            )}
          </Box>
        ),
      },
    ];

    return (
      <PageTransition>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Tech Evaluation Sheets
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Review and export submitted technical evaluation sheets within your assigned scope.
          </Typography>
        </Box>

        <DataTable
          rows={scopedSheets}
          columns={columns}
          getRowId={(sheet) => sheet.id}
          searchPlaceholder="Search sheets by candidate or evaluator..."
          searchFilter={(sheet, query) =>
            sheet.candidateName.toLowerCase().includes(query) ||
            sheet.evaluatorName.toLowerCase().includes(query) ||
            String(sheet.submittedBy || '').toLowerCase().includes(query) ||
            sheet.id.toLowerCase().includes(query)
          }
        />

        {isRecruiter && (
          <Box sx={{ mt: 3 }}>
            <SubmittedEvaluationOutputs showSheets={false} />
          </Box>
        )}

        <Dialog
          open={Boolean(selectedSheet)}
          onClose={() => setSelectedSheet(null)}
          maxWidth="md"
          fullWidth
        >
          {selectedSheet && (
            <>
              <DialogTitle component="div">
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Technical Evaluation Sheet — {selectedSheet.candidateName}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  {selectedSheet.evaluationId} · {isTechAdmin ? 'Submitted by' : 'Evaluator'}: {isTechAdmin ? selectedSheet.submittedBy || selectedSheet.evaluatorName : selectedSheet.evaluatorName} · Status: {selectedSheet.reportStatus || selectedSheet.status}
                </Typography>
              </DialogTitle>
              <Divider />
              <DialogContent sx={{ py: 2.5 }}>
                <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                  <Typography variant="body2"><strong>Name of Candidate:</strong> {selectedSheet.candidateName}</Typography>
                  <Typography variant="body2"><strong>Skill:</strong> {selectedSheet.skills.join(', ') || '—'}</Typography>
                  <Typography variant="body2"><strong>Evaluation Date:</strong> {formatDateOnly(selectedSheet.evaluationDate)}</Typography>
                </Box>
                <SheetTable criteria={selectedSheet.criteria} overallRating={selectedSheet.overallRating} readOnly />
                <TechEvaluationSheetImageAttachments
                  images={selectedSheet.images || []}
                  readOnly
                />
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2.5 }}>
                <Button onClick={() => setSelectedSheet(null)}>Close</Button>
                {isTechAdmin ? (
                  <ExportMenu onExport={(format) => handleSharedSheetExport(selectedSheet, format)} />
                ) : (
                  <>
                    <Button variant="outlined" onClick={() => void exportSheet(selectedSheet)}>Excel</Button>
                    <Button variant="outlined" onClick={() => downloadSheetAsPdf(selectedSheet)}>PDF</Button>
                    <Button variant="contained" onClick={() => downloadSheetAsDocx(selectedSheet)}>Word</Button>
                  </>
                )}
              </DialogActions>
            </>
          )}
        </Dialog>
      </PageTransition>
    );
  }

  const completenessCheck = isEvaluationSheetComplete(criteria);

  const handleSave = async (asDraft: boolean) => {
    if (!selectedEvaluation) return;
    if (!asDraft && !completenessCheck.complete) {
      showToast(
        completenessCheck.error ||
        'Complete Criterion, Rating (1-5), and Remarks before submitting. Incomplete sheets cannot be shared.',
        'error'
      );
      return;
    }
    try {
      await feedbackApi.submitSheet(selectedEvaluation.id, {
        status: asDraft ? 'Draft' : 'Submitted',
        criteria,
        images: images.map((image) => ({ name: image.name, type: image.type })),
        problemStatements: problemStatements.filter((p) => p.topic.trim() || p.question.trim()),
        overallRating,
        finalRecommendation: conclusion,
        strengths,
        areasOfImprovement,
        additionalComments,
        candidateId: selectedEvaluation.candidateId,
        candidateName: selectedEvaluation.candidateName,
        clientName: selectedEvaluation.clientName,
        evaluatorId: selectedEvaluation.evaluatorId,
        evaluatorName: selectedEvaluation.evaluatorName,
        evaluationDate: selectedEvaluation.scheduledStart || selectedEvaluation.requestedAt,
        skills: selectedEvaluation.requiredSkills,
        submissionSource: isTechAdmin ? 'ADMIN' : 'EVALUATOR',
      });
      // Initial evaluator submit co-creates feedback. Correction resubmits only the returned sheet.
      if (!asDraft && !isTechAdmin && !needsSheetCorrection) {
        await feedbackApi.submit(selectedEvaluation.id, {
          overallRating,
          recommendation: conclusion,
          strengths,
          areasOfImprovement,
          additionalComments,
          conclusion,
          ratings: ratedCriteria.map((criterion) => ({
            skillName: criterion.criterion,
            rating: Number(criterion.rating),
            remarks: criterion.remarks,
          })),
          submissionSource: 'EVALUATOR',
        });
      }
      await refreshSubmittedSheets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit evaluation data', 'error');
      return;
    }
    if (!adminBlankMode) {
      saveTechEvaluationSheet(selectedEvaluation.id, criteria, images, asDraft, {
        problemStatements: problemStatements.filter((p) => p.topic.trim() || p.question.trim()),
        finalRecommendation: conclusion,
        strengths,
        areasOfImprovement,
        additionalComments,
      });
    }
    showToast(
      asDraft
        ? 'Tech evaluation sheet saved as draft (not shared until completed & submitted)'
        : adminBlankMode
          ? 'Admin evaluation sheet submitted — available in Evaluation Sheet Review & Approval'
          : needsSheetCorrection
            ? 'Corrected evaluation sheet resubmitted to Technical Evaluator Admin'
            : 'Tech evaluation sheet submitted to Technical Evaluator Admin and Recruiter',
      asDraft ? 'info' : 'success'
    );
    if (!asDraft && needsSheetCorrection) {
      setSheetTab('submitted');
      setSheetDialogOpen(false);
    }
    if (!asDraft && adminBlankMode) {
      navigate('/feedback-review');
    } else if (!asDraft) {
      setSheetDialogOpen(false);
    }
  };

  const handleEvaluatorExport = async () => {
    if (!selectedEvaluation) return;
    if (!completenessCheck.complete) {
      showToast(
        completenessCheck.error || 'Complete the evaluation sheet before exporting.',
        'error'
      );
      return;
    }
    await exportEvaluationSheetToExcel({
      candidateName: selectedEvaluation.candidateName,
      evaluationId: selectedEvaluation.id,
      skills: selectedEvaluation.requiredSkills.join(', '),
      evaluationDate: formatDateOnly(selectedEvaluation.scheduledStart || selectedEvaluation.requestedAt),
      rows: completenessCheck.filledRows,
      images,
      overallRating,
      recommendation: conclusion,
      strengths,
      areasOfImprovement,
      additionalComments,
      submittedBy: currentUser?.name,
    });
    showToast('Tech evaluation sheet exported to Excel (.xlsx)', 'success');
  };

  const handleEvaluatorDownloadPdf = () => {
    if (!selectedEvaluation) return;
    if (!completenessCheck.complete) {
      showToast(
        completenessCheck.error || 'Complete the evaluation sheet before downloading PDF.',
        'error'
      );
      return;
    }
    const sheetPdfParams = {
      candidateName: selectedEvaluation.candidateName,
      evaluationId: selectedEvaluation.id,
      skills: selectedEvaluation.requiredSkills.join(', '),
      evaluationDate: formatDateOnly(selectedEvaluation.scheduledStart || selectedEvaluation.requestedAt),
      overallRating,
      rows: completenessCheck.filledRows,
      images,
      recommendation: conclusion,
      strengths,
      areasOfImprovement,
      additionalComments,
      submittedBy: currentUser?.name,
    };
    const bytes = isTechAdmin
      ? buildTeAdminEvaluationSheetPdfBytes({
        ...sheetPdfParams,
        candidateId: selectedEvaluation.candidateId,
        position: selectedEvaluation.appliedPosition,
        clientName: selectedEvaluation.clientName,
        market: selectedEvaluation.market,
        evaluatorName: savedSheet?.evaluatorName || selectedEvaluation.evaluatorName || currentUser?.name,
        recruiterName: selectedEvaluation.recruiterName,
        submittedBy: savedSheet?.submittedBy || currentUser?.name,
        submittedAt: savedSheet?.submittedAt ? formatDateTime(savedSheet.submittedAt) : undefined,
        status: String((savedSheet as (TechEvaluationSheetRecord & { reportStatus?: string }) | undefined)?.reportStatus
          || savedSheet?.status
          || selectedEvaluation.status),
      })
      : buildEvaluationSheetPdfBytes(sheetPdfParams);
    const safeName = `${selectedEvaluation.candidateName.replace(/\s+/g, '_')}_${selectedEvaluation.id}_evaluation_sheet.pdf`;
    triggerPdfDownload(bytes, safeName);
    showToast('Tech evaluation sheet downloaded as PDF', 'success');
  };

  const handleCancelSheet = () => {
    if (adminBlankMode) {
      setCriteria(createDefaultEvaluationSheetRows());
      setImages([]);
      setProblemStatements(createDefaultProblemStatements());
      setStrengths('');
      setAreasOfImprovement('');
      setAdditionalComments('');
    } else {
      setCriteria(savedSheet?.criteria || createDefaultEvaluationSheetRows());
      setImages(savedSheet?.images || []);
      setProblemStatements(
        savedSheet?.problemStatements && savedSheet.problemStatements.length > 0
          ? savedSheet.problemStatements
          : createDefaultProblemStatements()
      );
    }
    setSheetDialogOpen(false);
    showToast('Cancelled — unsaved changes discarded', 'info');
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {adminBlankMode ? 'Technical Evaluation Sheet' : 'Tech Evaluation Sheet'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {adminBlankMode
              ? 'Blank editable evaluation sheet for Admin. Candidate and interview details are prefilled; ratings and remarks start empty.'
              : 'View evaluation sheets across all interviewed candidates, fill ratings, export Excel, or download PDF.'}
          </Typography>
        </Box>
        {currentUser?.role === UserRole.EVALUATOR && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleOpenNewSheet}
            disabled={myEvaluations.length === 0}
          >
            Add New Tech Evaluation Sheet
          </Button>
        )}
      </Box>

      {adminBlankMode && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: '8px' }}>
          This is a fresh Admin evaluation. Existing evaluator sheet data is not loaded into this form.
        </Alert>
      )}

      <Paper sx={{ mb: 2.5, px: 1, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Tabs
          value={sheetTab}
          onChange={(_, v) => {
            setSheetTab(v);
            setSheetPage(0);
          }}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab value="pending" label={`Pending (${pendingSheetEvaluations.length})`} />
          <Tab value="submitted" label={`Submitted (${submittedSheetEvaluations.length})`} />
          {!isTechAdmin && !isRecruiter && (
            <Tab value="needsCorrection" label={`Needs Correction (${needsCorrectionSheetRows.length})`} />
          )}
        </Tabs>
      </Paper>

      {/* Interviewed Candidates Tech Evaluation Sheets Overview */}
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Interviewed Candidates —{' '}
          {sheetTab === 'submitted'
            ? 'Submitted'
            : sheetTab === 'needsCorrection'
              ? 'Needs Correction'
              : 'Pending'}{' '}
          Tech Evaluation Sheets ({sheetTab === 'needsCorrection' ? needsCorrectionSheetRows.length : activeSheetEvaluations.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.75 }}>
          {sheetTab === 'needsCorrection'
            ? 'Correct the returned evaluation sheet using the admin reason, then resubmit to Technical Evaluator Admin.'
            : 'Click any interviewed candidate below to fill, review, export Excel, or download PDF'}
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                {sheetTab === 'needsCorrection' ? (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>Returned Document</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Correction Reason</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Return Date</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Evaluation Date</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Sheet Status</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Overall Rating</TableCell>
                  </>
                )}
                <TableCell sx={{ fontWeight: 700 }} align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sheetTab === 'needsCorrection' ? (
                needsCorrectionSheetRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                      No evaluation sheets need correction right now.
                    </TableCell>
                  </TableRow>
                ) : (
                  needsCorrectionSheetRows
                    .slice(sheetPage * sheetRowsPerPage, sheetPage * sheetRowsPerPage + sheetRowsPerPage)
                    .map((row) => {
                      const ev = row.evaluation;
                      const isSelected = ev.id === selectedEvalId;
                      return (
                        <TableRow
                          key={ev.id}
                          hover
                          selected={isSelected}
                          onClick={() => handleSelectEvaluation(ev.id, true)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                            <Typography variant="caption" color="text.secondary">{ev.appliedPosition}</Typography>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status="Evaluation Sheet" />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{row.correctionReason}</Typography>
                          </TableCell>
                          <TableCell className="font-mono-tabular">
                            {row.returnedAt ? formatDateTime(row.returnedAt) : '—'}
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="small"
                              variant="contained"
                              color="warning"
                              onClick={() => handleSelectEvaluation(ev.id, true)}
                            >
                              Correct &amp; Resubmit
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                )
              ) : paginatedEvaluations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    {sheetTab === 'submitted'
                      ? 'No submitted tech evaluation sheets yet.'
                      : 'No pending tech evaluation sheets right now.'}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedEvaluations.map((ev) => {
                  const sheet = techEvaluationSheets.find((s) => s.evaluationId === ev.id)
                    || submittedSheetsFromBackend.find((s) => s.evaluationId === ev.id);
                  const isSelected = ev.id === selectedEvalId;
                  return (
                    <TableRow
                      key={ev.id}
                      hover
                      selected={isSelected}
                      onClick={() => handleSelectEvaluation(ev.id, true)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                        <Typography variant="caption" color="text.secondary">{ev.appliedPosition}</Typography>
                      </TableCell>
                      <TableCell><ClientName name={ev.clientName} /></TableCell>
                      <TableCell className="font-mono-tabular">
                        {formatDateOnly(ev.scheduledStart || ev.requestedAt)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={sheet?.reportStatus || sheet?.status || 'Pending'} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {sheet ? `${sheet.overallRating} / 5.0` : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                          {sheet?.status === 'Submitted' && (
                            <>
                              <Button size="small" variant="outlined" onClick={() => void exportSheet(sheet)}>
                                Export Excel
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() => {
                                  const check = isEvaluationSheetComplete(sheet.criteria);
                                  if (!check.complete) return;
                                  const bytes = buildEvaluationSheetPdfBytes({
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
                                  });
                                  triggerPdfDownload(
                                    bytes,
                                    `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`
                                  );
                                }}
                              >
                                Download PDF
                              </Button>
                            </>
                          )}
                          <Button
                            size="small"
                            variant={isSelected ? 'contained' : 'outlined'}
                            onClick={() => handleSelectEvaluation(ev.id, true)}
                          >
                            {sheet ? 'View' : 'Fill Sheet'}
                          </Button>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={sheetTab === 'needsCorrection' ? needsCorrectionSheetRows.length : activeSheetEvaluations.length}
          page={sheetPage}
          onPageChange={setSheetPage}
          rowsPerPage={sheetRowsPerPage}
          onRowsPerPageChange={(rowsPerPage) => {
            setSheetRowsPerPage(rowsPerPage);
            setSheetPage(0);
          }}
        />
      </Paper>

      <Dialog open={sheetDialogOpen} onClose={() => setSheetDialogOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <span>
              {selectedEvaluation
                ? `${isSheetLocked ? 'View Tech Evaluation Sheet' : needsSheetCorrection ? 'Correct Tech Evaluation Sheet' : 'Tech Evaluation Sheet'} — ${selectedEvaluation.candidateName}`
                : 'Add New Tech Evaluation Sheet'}
            </span>
            {savedSheet && (
              <StatusBadge status={needsSheetCorrection ? sheetReportStatus : savedSheet.status} size="sm" />
            )}
          </Box>
          <IconButton size="small" aria-label="Close" onClick={() => setSheetDialogOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers ref={sheetEditorRef} sx={{ pt: 2.5 }}>
          {allowCandidateSelectionInDialog && (
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
                mb: 2,
              }}
            >
              <Autocomplete
                size="small"
                options={myEvaluations}
                value={selectedEvaluation || null}
                onChange={(_, val) => {
                  if (val) handleSelectEvaluation(val.id, false);
                }}
                getOptionLabel={(option) => `${option.id} — ${option.candidateName} (${option.clientName})`}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                renderOption={(props, option) => (
                  <Box component="li" {...props}>
                    {option.id} — {option.candidateName} (<ClientName name={option.clientName} />)
                  </Box>
                )}
                filterOptions={(options, { inputValue }) => {
                  const q = inputValue.trim().toLowerCase();
                  if (!q) return options;
                  return options.filter(
                    (o) =>
                      o.candidateName.toLowerCase().includes(q) ||
                      o.id.toLowerCase().includes(q) ||
                      o.clientName.toLowerCase().includes(q) ||
                      o.appliedPosition.toLowerCase().includes(q)
                  );
                }}
                disableClearable={Boolean(selectedEvaluation)}
                disabled={myEvaluations.length === 0}
                sx={{ minWidth: { xs: '100%', sm: 420 } }}
                renderInput={(params) => (
                  <TextField {...params} label="Search / Select Candidate Evaluation" placeholder="Type candidate name or ID..." />
                )}
              />
            </Box>
          )}

          {selectedEvaluation ? (
            <>
              {needsSheetCorrection && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Returned for correction{sheetCorrectionComments ? `: ${sheetCorrectionComments}` : '.'} Update the sheet and resubmit to Technical Evaluator Admin.
                </Alert>
              )}
              <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                <Typography variant="h6" sx={{ fontWeight: 700, textAlign: 'center', mb: 1 }}>
                  Technical Evaluation Sheet
                </Typography>
                <Typography variant="body2"><strong>Name of Candidate:</strong> {selectedEvaluation.candidateName}</Typography>
                <Typography variant="body2"><strong>Skill:</strong> {selectedEvaluation.requiredSkills.join(', ') || '—'}</Typography>
                <Typography variant="body2">
                  <strong>Evaluation Date:</strong> {formatDateOnly(selectedEvaluation.scheduledStart || selectedEvaluation.requestedAt)}
                </Typography>
              </Box>

              <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
                Rating (1–5): 1 Unsatisfactory · 2 Needs Improvement · 3 Meets Expectations · 4 Exceeds Expectations · 5 Outstanding
              </Typography>

              {!isSheetLocked && (
                <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                  <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={addCriterion}>
                    Add Criterion
                  </Button>
                </Box>
              )}

              <SheetTable
                criteria={criteria}
                overallRating={overallRating}
                readOnly={isSheetLocked}
                manualRatingInput={currentUser?.role === UserRole.EVALUATOR}
                onChange={updateCriterion}
                onRemove={(id) => setCriteria((current) => current.filter((criterion) => criterion.id !== id))}
              />

              {currentUser?.role === UserRole.EVALUATOR && (
                <ProblemStatementsTable
                  statements={problemStatements}
                  readOnly={isSheetLocked}
                  onChange={setProblemStatements}
                />
              )}

              <TechEvaluationSheetImageAttachments
                images={images}
                readOnly={isSheetLocked}
                onImagesChange={setImages}
              />

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 2.5 }}>
                {isSheetLocked ? (
                  <TextField
                    label="Final Conclusion"
                    value={conclusion || '—'}
                    slotProps={{ input: { readOnly: true } }}
                    sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                  />
                ) : (
                  <TextField
                    select
                    label="Final Conclusion"
                    value={conclusion}
                    sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
                    onChange={(e) => setConclusion(e.target.value as 'Fit' | 'Borderline Fit' | 'Not Fit')}
                  >
                    <MenuItem value="Fit">Fit</MenuItem>
                    <MenuItem value="Borderline Fit">Borderline Fit</MenuItem>
                    <MenuItem value="Not Fit">Not Fit</MenuItem>
                  </TextField>
                )}
                <TextField label="Strengths" slotProps={{ input: { readOnly: isSheetLocked } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} value={strengths} onChange={(e) => setStrengths(e.target.value)} multiline minRows={2} />
                <TextField label="Areas of Improvement" slotProps={{ input: { readOnly: isSheetLocked } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} value={areasOfImprovement} onChange={(e) => setAreasOfImprovement(e.target.value)} multiline minRows={2} />
                <TextField label="Additional Comments" slotProps={{ input: { readOnly: isSheetLocked } }} sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }} value={additionalComments} onChange={(e) => setAdditionalComments(e.target.value)} multiline minRows={2} />
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 3 }}>
                {!isSheetLocked && (
                <Button variant="text" onClick={handleCancelSheet}>
                  Cancel
                </Button>
              )}
              <Button variant="outlined" onClick={() => void handleEvaluatorExport()} disabled={!completenessCheck.complete}>
                Export Excel
              </Button>
              <Button variant="outlined" onClick={handleEvaluatorDownloadPdf} disabled={!completenessCheck.complete}>
                Download PDF
              </Button>
              {!isSheetLocked ? (
                <>
                  <Button variant="outlined" onClick={() => handleSave(true)}>Save as Draft</Button>
                  <Button variant="contained" onClick={() => handleSave(false)} disabled={!completenessCheck.complete}>
                    {needsSheetCorrection ? 'Resubmit Sheet' : 'Submit Sheet'}
                  </Button>
                </>
              ) : (
                <Button variant="outlined" onClick={() => setSheetDialogOpen(false)}>
                  Close
                </Button>
              )}
            </Box>
            </>
          ) : (
            <Alert severity="info">
              {myEvaluator
                ? 'No assigned evaluations are available for this evaluator.'
                : 'No evaluator profile is linked to this account.'}
            </Alert>
          )}
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
};

const SheetTable: React.FC<{
  criteria: TechEvaluationSheetCriterion[];
  overallRating: number;
  readOnly?: boolean;
  manualRatingInput?: boolean;
  onChange?: (id: string, patch: Partial<TechEvaluationSheetCriterion>) => void;
  onRemove?: (id: string) => void;
}> = ({ criteria, overallRating, readOnly = false, manualRatingInput = false, onChange, onRemove }) => (
  <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
    <Table size="small" sx={{ minWidth: readOnly ? 650 : 780 }}>
      <TableHead>
        <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
          <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
          <TableCell sx={{ fontWeight: 700, minWidth: 200 }}>Criteria</TableCell>
          <TableCell sx={{ fontWeight: 700, minWidth: 155 }}>Evaluator&apos;s Rating</TableCell>
          <TableCell sx={{ fontWeight: 700, minWidth: 280 }}>Remarks / Notes / Observation</TableCell>
          {!readOnly && <TableCell sx={{ width: 48 }} />}
        </TableRow>
      </TableHead>
      <TableBody>
        {criteria.map((criterion, index) => (
          <TableRow key={criterion.id}>
            <TableCell>{index + 1}</TableCell>
            <TableCell>
              {readOnly ? criterion.criterion || '—' : (
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Enter criterion"
                  value={criterion.criterion}
                  onChange={(event) => onChange?.(criterion.id, { criterion: event.target.value })}
                />
              )}
            </TableCell>
            <TableCell>
              {readOnly ? `${criterion.rating ?? '—'}${criterion.rating !== null ? ' / 5' : ''}` : manualRatingInput ? (
                <TextField
                  type="number"
                  size="small"
                  fullWidth
                  label="Rating (1–5)"
                  placeholder="1 - 5"
                  value={criterion.rating ?? ''}
                  error={criterion.rating !== null && (criterion.rating < 1 || criterion.rating > 5)}
                  helperText={
                    criterion.rating !== null && (criterion.rating < 1 || criterion.rating > 5)
                      ? 'Enter 1–5'
                      : undefined
                  }
                  slotProps={{
                    htmlInput: { min: 1, max: 5, step: '0.1', inputMode: 'decimal' },
                  }}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (raw === '') {
                      onChange?.(criterion.id, { rating: null });
                      return;
                    }
                    const parsed = Number(raw);
                    if (!Number.isNaN(parsed)) {
                      onChange?.(criterion.id, { rating: parsed });
                    }
                  }}
                />
              ) : (
                <TextField
                  select
                  size="small"
                  fullWidth
                  label="Rating"
                  value={criterion.rating ?? ''}
                  onChange={(event) =>
                    onChange?.(criterion.id, {
                      rating: event.target.value ? Number(event.target.value) : null,
                    })
                  }
                >
                  <MenuItem value="">Not rated</MenuItem>
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <MenuItem key={rating} value={rating}>{rating}</MenuItem>
                  ))}
                </TextField>
              )}
            </TableCell>
            <TableCell>
              {readOnly ? (
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{criterion.remarks || '—'}</Typography>
              ) : (
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  minRows={1}
                  placeholder="Add remarks or observations"
                  value={criterion.remarks}
                  onChange={(event) => onChange?.(criterion.id, { remarks: event.target.value })}
                />
              )}
            </TableCell>
            {!readOnly && (
              <TableCell>
                <Tooltip title="Remove criterion">
                  <span>
                    <IconButton
                      size="small"
                      aria-label={`Remove criterion ${index + 1}`}
                      onClick={() => onRemove?.(criterion.id)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </TableCell>
            )}
          </TableRow>
        ))}
        <TableRow sx={{ background: 'var(--color-primary-soft-bg)' }}>
          <TableCell colSpan={2} sx={{ fontWeight: 700 }}>Calculated Overall Rating</TableCell>
          <TableCell colSpan={readOnly ? 2 : 3} sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
            {overallRating} / 5.0
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </TableContainer>
);

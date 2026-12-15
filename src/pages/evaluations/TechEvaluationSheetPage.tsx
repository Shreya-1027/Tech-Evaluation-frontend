import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { interviewsApi } from '../../services/apiClient';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import {
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
  TechEvaluationSheetRecord,
  UserRole,
} from '../../types';
import {
  createDefaultEvaluationSheetRows,
  exportEvaluationSheetToExcel,
  isEvaluationSheetComplete,
} from '../../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { TechEvaluationSheetImageAttachments } from './TechEvaluationSheetImageAttachments';
import { SubmittedEvaluationOutputs } from '../../components/SubmittedEvaluationOutputs';
import { feedbackApi } from '../../services/apiClient';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const isTechAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const canViewSharedSheets = isTechAdmin || isRecruiter;
  const myEvaluator = evaluators.find((evaluator) => evaluator.userId === currentUser?.id);

  useEffect(() => {
    if (currentUser?.role !== UserRole.EVALUATOR) return;
    interviewsApi
      .list()
      .then((res) => syncBackendInterviews(res.interviews))
      .catch(() => {});
  }, [currentUser?.role, syncBackendInterviews]);

  const myEvaluations = useMemo(
    () =>
      evaluations.filter(
        (evaluation) =>
          myEvaluator &&
          evaluation.evaluatorId === myEvaluator.id &&
          evaluation.status !== 'Cancelled'
      ),
    [evaluations, myEvaluator]
  );
  const [selectedEvalId, setSelectedEvalId] = useState('');
  const [criteria, setCriteria] = useState<TechEvaluationSheetCriterion[]>(() =>
    createDefaultEvaluationSheetRows()
  );
  const [images, setImages] = useState<TechEvaluationSheetImage[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
<<<<<<< Updated upstream
  const [submittedSheetsFromBackend, setSubmittedSheetsFromBackend] = useState<TechEvaluationSheetRecord[]>([]);
=======
>>>>>>> Stashed changes
  const sheetEditorRef = useRef<HTMLDivElement | null>(null);
  const appliedParamRef = useRef<string | null>(null);
  const [sheetPage, setSheetPage] = useState(0);
  const [sheetRowsPerPage, setSheetRowsPerPage] = useState(10);
<<<<<<< Updated upstream

  useEffect(() => {
    if (!canViewSharedSheets) return;
    feedbackApi
      .listSheets()
      .then((res) => {
        const mapped = (res.sheets || [])
          .filter((s) => String(s.status) === 'Submitted')
          .map((s): TechEvaluationSheetRecord => {
            const crit = Array.isArray(s.criteria) ? (s.criteria as TechEvaluationSheetCriterion[]) : [];
            return {
              id: String(s.id || s.evaluation_id || ''),
              evaluationId: String(s.evaluation_id || s.evaluationId || ''),
              candidateId: String(s.candidate_id || s.candidateId || ''),
              candidateName: String(s.candidate_name || s.candidateName || ''),
              evaluatorId: String(s.evaluator_id || s.evaluatorId || ''),
              evaluatorName: String(s.evaluator_name || s.evaluatorName || ''),
              department: String(s.department || 'Backend Engineering'),
              market: (s.market as TechEvaluationSheetRecord['market']) || 'Domestic',
              clientName: String(s.client_name || s.clientName || ''),
              skills: Array.isArray(s.skills) ? (s.skills as string[]) : [],
              evaluationDate: String(s.evaluation_date || s.scheduled_start || s.updated_at || ''),
              criteria: crit,
              images: Array.isArray(s.images) ? (s.images as TechEvaluationSheetImage[]) : [],
              overallRating: Number(s.overall_rating || s.overallRating || 0),
              status: 'Submitted',
              updatedAt: String(s.updated_at || s.updatedAt || ''),
              submittedAt: s.submitted_at ? String(s.submitted_at) : undefined,
            };
          });
        setSubmittedSheetsFromBackend(mapped);
      })
      .catch(() => {});
  }, [canViewSharedSheets]);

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

  const paginatedEvaluations = useMemo(
    () =>
      interviewedEvaluations.slice(
        sheetPage * sheetRowsPerPage,
        sheetPage * sheetRowsPerPage + sheetRowsPerPage
      ),
    [interviewedEvaluations, sheetPage, sheetRowsPerPage]
  );

  useEffect(() => {
=======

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

  const paginatedEvaluations = useMemo(
    () =>
      interviewedEvaluations.slice(
        sheetPage * sheetRowsPerPage,
        sheetPage * sheetRowsPerPage + sheetRowsPerPage
      ),
    [interviewedEvaluations, sheetPage, sheetRowsPerPage]
  );

  useEffect(() => {
>>>>>>> Stashed changes
    const paramId = searchParams.get('evalId');
    if (paramId && appliedParamRef.current !== paramId && myEvaluations.some((e) => e.id === paramId)) {
      appliedParamRef.current = paramId;
      setSelectedEvalId(paramId);
      return;
    }
    if (!selectedEvalId && myEvaluations.length > 0) {
      setSelectedEvalId(myEvaluations[0].id);
    }
  }, [searchParams, myEvaluations, selectedEvalId]);

  const handleSelectEvaluation = (id: string, shouldScroll = false) => {
    setSelectedEvalId(id);
    if (searchParams.get('evalId')) {
      setSearchParams({}, { replace: true });
    }
    if (shouldScroll) {
      sheetEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const selectedEvaluation = myEvaluations.find((evaluation) => evaluation.id === selectedEvalId);
  const savedSheet = techEvaluationSheets.find((sheet) => sheet.evaluationId === selectedEvalId);

  useEffect(() => {
    setCriteria(savedSheet?.criteria || createDefaultEvaluationSheetRows());
    setImages(savedSheet?.images || []);
  }, [selectedEvalId, savedSheet]);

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
    });
    showToast(`Exported evaluation sheet for ${sheet.candidateName}`, 'success');
  };

  if (canViewSharedSheets) {
    // Only completed & submitted sheets are shared with Tech Evaluator Admin and Recruiter
    const stateSubmittedSheets = techEvaluationSheets.filter((sheet) => sheet.status === 'Submitted');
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
              {sheet.clientName} · {sheet.market}
            </Typography>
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
        render: (sheet) => <StatusBadge status={sheet.status} />,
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
            <Button size="small" variant="contained" onClick={() => exportSheet(sheet)}>
              Export Excel
            </Button>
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
            sheet.id.toLowerCase().includes(query)
          }
        />

        <Box sx={{ mt: 3 }}>
          <SubmittedEvaluationOutputs showSheets={false} />
        </Box>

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
                  {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName}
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
                <Button variant="contained" onClick={() => exportSheet(selectedSheet)}>Export Excel</Button>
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
    saveTechEvaluationSheet(selectedEvaluation.id, criteria, images, asDraft);
    await feedbackApi.submitSheet(selectedEvaluation.id, {
      status: asDraft ? 'Draft' : 'Submitted',
      criteria,
      images: images.map((image) => ({ name: image.name, type: image.type })),
    }).catch((err) => {
      showToast(err instanceof Error ? err.message : 'Failed to save technical evaluation sheet', 'error');
    });
    if (!asDraft) {
      const derivedConclusion = overallRating >= 3.5 ? 'Fit' : overallRating >= 2.5 ? 'Borderline Fit' : 'Not Fit';
      await feedbackApi.submit(selectedEvaluation.id, {
        overallRating,
        recommendation: derivedConclusion,
        conclusion: derivedConclusion,
        ratings: ratedCriteria.map((criterion) => ({
          skillName: criterion.criterion,
          rating: criterion.rating,
          remarks: criterion.remarks,
        })),
      }).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Failed to submit backend evaluation report', 'error');
      });
    }
    showToast(
      asDraft
        ? 'Tech evaluation sheet saved as draft (not shared until completed & submitted)'
        : 'Tech evaluation sheet submitted to Technical Evaluator Admin and Recruiter',
      asDraft ? 'info' : 'success'
    );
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
    const bytes = buildEvaluationSheetPdfBytes({
      candidateName: selectedEvaluation.candidateName,
      evaluationId: selectedEvaluation.id,
      skills: selectedEvaluation.requiredSkills.join(', '),
      evaluationDate: formatDateOnly(selectedEvaluation.scheduledStart || selectedEvaluation.requestedAt),
      overallRating,
      rows: completenessCheck.filledRows,
      images,
    });
    const safeName = `${selectedEvaluation.candidateName.replace(/\s+/g, '_')}_${selectedEvaluation.id}_evaluation_sheet.pdf`;
    triggerPdfDownload(bytes, safeName);
    showToast('Tech evaluation sheet downloaded as PDF', 'success');
  };

<<<<<<< Updated upstream
  const handleCancelSheet = () => {
    setCriteria(savedSheet?.criteria || createDefaultEvaluationSheetRows());
    setImages(savedSheet?.images || []);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Cancelled — unsaved changes discarded', 'info');
  };

=======
>>>>>>> Stashed changes
  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Tech Evaluation Sheet
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          View evaluation sheets across all interviewed candidates, fill ratings, export Excel, or download PDF.
        </Typography>
      </Box>

      {/* All Interviewed Candidates Tech Evaluation Sheets Overview */}
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Interviewed Candidates — Tech Evaluation Sheets ({interviewedEvaluations.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.75 }}>
          Click any interviewed candidate below to fill, review, export Excel, or download PDF
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Evaluation Date</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Sheet Status</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Overall Rating</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedEvaluations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    No interviewed candidates available yet.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedEvaluations.map((ev) => {
                  const sheet = techEvaluationSheets.find((s) => s.evaluationId === ev.id);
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
                      <TableCell>{ev.clientName}</TableCell>
                      <TableCell className="font-mono-tabular">
                        {formatDateOnly(ev.scheduledStart || ev.requestedAt)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={sheet?.status || 'Pending'} />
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
<<<<<<< Updated upstream
                            {sheet ? 'View' : 'Fill Sheet'}
=======
                            {sheet ? 'View / Edit' : 'Fill Sheet'}
>>>>>>> Stashed changes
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
        <TablePagination
          component="div"
          count={interviewedEvaluations.length}
          page={sheetPage}
          onPageChange={(_, newPage) => setSheetPage(newPage)}
          rowsPerPage={sheetRowsPerPage}
          onRowsPerPageChange={(e) => {
            setSheetRowsPerPage(parseInt(e.target.value, 10));
            setSheetPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
        />
      </Paper>

      <Paper ref={sheetEditorRef} sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <Autocomplete
            size="small"
            options={myEvaluations}
            value={selectedEvaluation || null}
            onChange={(_, val) => {
              if (val) handleSelectEvaluation(val.id, false);
            }}
            getOptionLabel={(option) => `${option.id} — ${option.candidateName} (${option.clientName})`}
            isOptionEqualToValue={(option, value) => option.id === value.id}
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
          {savedSheet && <StatusBadge status={savedSheet.status} size="md" />}
        </Box>

        {selectedEvaluation ? (
          <>
            {savedSheet?.status === 'Submitted' && (
              <Alert severity="info" sx={{ mb: 2 }}>
                This technical evaluation sheet has been submitted (view only). You can export Excel or download PDF below.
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

            {savedSheet?.status !== 'Submitted' && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={addCriterion}>
                  Add Criterion
                </Button>
              </Box>
            )}

            <SheetTable
              criteria={criteria}
              overallRating={overallRating}
              readOnly={savedSheet?.status === 'Submitted'}
              onChange={updateCriterion}
              onRemove={(id) => setCriteria((current) => current.filter((criterion) => criterion.id !== id))}
            />

            <TechEvaluationSheetImageAttachments
              images={images}
              readOnly={savedSheet?.status === 'Submitted'}
              onImagesChange={setImages}
            />

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 3 }}>
              {savedSheet?.status !== 'Submitted' && (
                <Button variant="text" onClick={handleCancelSheet}>
                  Cancel
                </Button>
              )}
              <Button variant="outlined" onClick={() => void handleEvaluatorExport()} disabled={!completenessCheck.complete}>
                Export Excel
              </Button>
              <Button variant="outlined" onClick={handleEvaluatorDownloadPdf} disabled={!completenessCheck.complete}>
                Download PDF
<<<<<<< Updated upstream
=======
              </Button>
              <Button variant="outlined" onClick={() => handleSave(true)}>Save as Draft</Button>
              <Button variant="contained" onClick={() => handleSave(false)} disabled={!completenessCheck.complete}>
                Submit Sheet
>>>>>>> Stashed changes
              </Button>
              {savedSheet?.status !== 'Submitted' && (
                <>
                  <Button variant="outlined" onClick={() => handleSave(true)}>Save as Draft</Button>
                  <Button variant="contained" onClick={() => handleSave(false)} disabled={!completenessCheck.complete}>
                    Submit Sheet
                  </Button>
                </>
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
      </Paper>
    </PageTransition>
  );
};

const SheetTable: React.FC<{
  criteria: TechEvaluationSheetCriterion[];
  overallRating: number;
  readOnly?: boolean;
  onChange?: (id: string, patch: Partial<TechEvaluationSheetCriterion>) => void;
  onRemove?: (id: string) => void;
}> = ({ criteria, overallRating, readOnly = false, onChange, onRemove }) => (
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
              {readOnly ? `${criterion.rating ?? '—'}${criterion.rating !== null ? ' / 5' : ''}` : (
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

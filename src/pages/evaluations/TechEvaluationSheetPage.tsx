import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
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
import { formatDateOnly, formatDateTime } from '../../utils/formatters';
import { TechEvaluationSheetImageAttachments } from './TechEvaluationSheetImageAttachments';
import { feedbackApi } from '../../services/apiClient';

export const TechEvaluationSheetPage: React.FC = () => {
  const { currentUser } = useAuth();
  const {
    evaluations,
    evaluators,
    techEvaluationSheets,
    saveTechEvaluationSheet,
  } = useAppState();
  const { showToast } = useToast();
  const isTechAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const canViewSharedSheets = isTechAdmin || isRecruiter;
  const myEvaluator = evaluators.find((evaluator) => evaluator.userId === currentUser?.id);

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
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');
  const [conclusion, setConclusion] = useState('Fit');
  const [submittedSheetsFromBackend, setSubmittedSheetsFromBackend] = useState<TechEvaluationSheetRecord[]>([]);

  useEffect(() => {
    if (!canViewSharedSheets) return;
    void feedbackApi.listSheets()
      .then((res) => setSubmittedSheetsFromBackend(res.sheets as unknown as TechEvaluationSheetRecord[]))
      .catch((err) => showToast(err instanceof Error ? err.message : 'Failed to load submitted technical evaluation sheets', 'error'));
  }, [canViewSharedSheets, showToast]);

  useEffect(() => {
    if (!selectedEvalId && myEvaluations.length > 0) {
      setSelectedEvalId(myEvaluations[0].id);
    }
  }, [myEvaluations, selectedEvalId]);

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
      await feedbackApi.submit(selectedEvaluation.id, {
        overallRating,
        recommendation: conclusion,
        strengths,
        areasOfImprovement,
        additionalComments,
        conclusion,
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

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Tech Evaluation Sheet
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Complete and submit the separate technical evaluation worksheet for an assigned candidate.
        </Typography>
      </Box>

      <Paper sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <TextField
            select
            label="Select Evaluation"
            size="small"
            value={selectedEvalId}
            onChange={(event) => setSelectedEvalId(event.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 380 } }}
            disabled={myEvaluations.length === 0}
          >
            {myEvaluations.map((evaluation) => (
              <MenuItem key={evaluation.id} value={evaluation.id}>
                {evaluation.id} — {evaluation.candidateName}
              </MenuItem>
            ))}
          </TextField>
          {savedSheet && <StatusBadge status={savedSheet.status} size="md" />}
        </Box>

        {selectedEvaluation ? (
          <>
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

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
              <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={addCriterion}>
                Add Criterion
              </Button>
            </Box>

            <SheetTable
              criteria={criteria}
              overallRating={overallRating}
              onChange={updateCriterion}
              onRemove={(id) => setCriteria((current) => current.filter((criterion) => criterion.id !== id))}
            />

            <TechEvaluationSheetImageAttachments
              images={images}
              onImagesChange={setImages}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 2.5 }}>
              <TextField select label="Final Conclusion" value={conclusion} onChange={(e) => setConclusion(e.target.value)}>
                <MenuItem value="Fit">Fit</MenuItem>
                <MenuItem value="Borderline Fit">Borderline Fit</MenuItem>
                <MenuItem value="Not Fit">Not Fit</MenuItem>
              </TextField>
              <TextField label="Strengths" value={strengths} onChange={(e) => setStrengths(e.target.value)} multiline minRows={2} />
              <TextField label="Areas of Improvement" value={areasOfImprovement} onChange={(e) => setAreasOfImprovement(e.target.value)} multiline minRows={2} />
              <TextField label="Additional Comments" value={additionalComments} onChange={(e) => setAdditionalComments(e.target.value)} multiline minRows={2} />
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 3 }}>
              <Button variant="outlined" onClick={() => void handleEvaluatorExport()} disabled={!completenessCheck.complete}>
                Export Excel
              </Button>
              <Button variant="outlined" onClick={() => handleSave(true)}>Save as Draft</Button>
              <Button variant="contained" onClick={() => handleSave(false)} disabled={!completenessCheck.complete}>
                Submit Sheet
              </Button>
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

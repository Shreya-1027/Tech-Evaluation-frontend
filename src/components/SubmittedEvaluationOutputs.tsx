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
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { ColumnDef, DataTable } from './DataTable';
import { StatusBadge } from './StatusBadge';
import { feedbackApi } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import { TechEvaluationSheetCriterion, TechEvaluationSheetImage, TechEvaluationSheetRecord } from '../types';
import { formatDateOnly, formatDateTime } from '../utils/formatters';
import { exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../utils/evaluationSheet';
import { buildEvaluationSheetPdfBytes, triggerPdfDownload } from '../utils/pdfExport';

interface SharedFeedbackItem {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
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
}

interface SubmittedEvaluationOutputsProps {
  candidateId?: string;
  compact?: boolean;
  showSheets?: boolean;
  showFeedbacks?: boolean;
}

export const SubmittedEvaluationOutputs: React.FC<SubmittedEvaluationOutputsProps> = ({
  candidateId,
  compact = false,
  showSheets = true,
  showFeedbacks = true,
}) => {
  const { showToast } = useToast();
  const [sheets, setSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<SharedFeedbackItem[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
  const [selectedFeedback, setSelectedFeedback] = useState<SharedFeedbackItem | null>(null);

  useEffect(() => {
    let active = true;
    feedbackApi
      .listSheets()
      .then((res) => {
        if (!active) return;
        const mapped = (res.sheets || [])
          .filter((s) => String(s.status) === 'Submitted')
          .map((s): TechEvaluationSheetRecord => ({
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
    () => (candidateId ? sheets.filter((s) => s.candidateId === candidateId) : sheets),
    [sheets, candidateId]
  );

  const scopedFeedbacks = useMemo(
    () => (candidateId ? feedbacks.filter((f) => f.candidateId === candidateId) : feedbacks),
    [feedbacks, candidateId]
  );

  const exportSheetExcel = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be exported.', 'error');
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

  const downloadSheetPdf = (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('Incomplete sheet cannot be downloaded as PDF.', 'error');
      return;
    }
    const bytes = buildEvaluationSheetPdfBytes({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: sheet.skills.join(', '),
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      overallRating: sheet.overallRating,
      rows: check.filledRows,
      images: sheet.images || [],
    });
    const safeName = `${sheet.candidateName.replace(/\s+/g, '_')}_${sheet.evaluationId}_evaluation_sheet.pdf`;
    triggerPdfDownload(bytes, safeName);
    showToast(`Downloaded evaluation sheet PDF for ${sheet.candidateName}`, 'success');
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
          <Typography variant="caption" color="text.secondary">{sheet.clientName} · {sheet.market}</Typography>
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
          <Typography variant="caption" color="text.secondary">{fb.clientName} · {fb.appliedPosition}</Typography>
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
                {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName} · Client: {selectedSheet.clientName}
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
                  {selectedFeedback.interviewId} · Evaluator: {selectedFeedback.evaluatorName} · Client: {selectedFeedback.clientName}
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

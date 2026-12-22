import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { InterviewRecordingPlayer } from '../../components/InterviewRecordingPlayer';
import { StatusBadge } from '../../components/StatusBadge';
import { ProblemStatementsTable } from '../evaluations/ProblemStatementsTable';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { feedbackApi } from '../../services/apiClient';
import { TechEvaluationProblemStatement, TechEvaluationSheetCriterion, UserRole } from '../../types';
import { formatDateOnly } from '../../utils/formatters';

function overallFromCriteria(criteria: TechEvaluationSheetCriterion[]): number {
  const ratings = criteria.map((row) => Number(row.rating)).filter((value) => Number.isFinite(value) && value > 0);
  if (!ratings.length) return 0;
  return Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10;
}

export const ReevaluationReviewPage: React.FC = () => {
  const { recheckId = '' } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  const [sheet, setSheet] = useState<Record<string, unknown> | null>(null);
  const [criteria, setCriteria] = useState<TechEvaluationSheetCriterion[]>([]);
  const [problemStatements, setProblemStatements] = useState<TechEvaluationProblemStatement[]>([]);
  const [finalRecommendation, setFinalRecommendation] = useState('');
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [reinterviewOpen, setReinterviewOpen] = useState(false);
  const [reinterviewReason, setReinterviewReason] = useState('');

  const applySheet = (next: Record<string, unknown> | null) => {
    setSheet(next);
    setCriteria(Array.isArray(next?.criteria) ? (next?.criteria as TechEvaluationSheetCriterion[]) : []);
    setProblemStatements(Array.isArray(next?.problemStatements) ? (next?.problemStatements as TechEvaluationProblemStatement[]) : []);
    setFinalRecommendation(String(next?.finalRecommendation || ''));
    setStrengths(String(next?.strengths || ''));
    setAreasOfImprovement(String(next?.areasOfImprovement || ''));
    setAdditionalComments(String(next?.additionalComments || ''));
  };

  const reload = useCallback(() => {
    setLoading(true);
    void Promise.all([feedbackApi.listRechecks(), feedbackApi.listSheets()])
      .then(([recheckResult, sheetResult]) => {
        const row = (recheckResult.rechecks || []).find((item) => String(item.id) === recheckId) || null;
        setRecord(row);
        if (!row) {
          setError('Re-evaluation request not found.');
          applySheet(null);
          return;
        }
        const evaluationId = String(row.evaluationId || row.interviewId || '');
        const sheetId = String(row.sheetId || '');
        const found =
          (sheetResult.sheets || []).find((item) => String(item.id) === sheetId) ||
          (sheetResult.sheets || []).find((item) => String(item.evaluationId || '') === evaluationId) ||
          null;
        applySheet(found);
        setError('');
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unable to load the review.'))
      .finally(() => setLoading(false));
  }, [recheckId]);

  useEffect(() => {
    reload();
  }, [reload]);
  useSharedWorkflowSync(reload);

  const overallRating = useMemo(() => overallFromCriteria(criteria), [criteria]);
  const status = String(record?.status || '');
  const canAct = status === 'In Review';

  if (currentUser?.role !== UserRole.EVALUATOR_ADMIN) {
    return <Alert severity="error">Only Technical Evaluator Admin can review this re-evaluation request.</Alert>;
  }

  const saveSheet = async () => {
    setSaving(true);
    try {
      const result = await feedbackApi.saveRecheckSheet(recheckId, {
        criteria,
        overallRating,
        finalRecommendation,
        strengths,
        areasOfImprovement,
        additionalComments,
        problemStatements,
      });
      applySheet(result.sheet);
      showToast('Technical evaluation sheet saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save the technical evaluation sheet.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const sendToRecruiter = async () => {
    setSending(true);
    try {
      await feedbackApi.saveRecheckSheet(recheckId, {
        criteria,
        overallRating,
        finalRecommendation,
        strengths,
        areasOfImprovement,
        additionalComments,
        problemStatements,
      });
      await feedbackApi.sendRecheckToRecruiter(recheckId);
      showToast('Reviewed evaluation sent to the Recruiter.', 'success');
      navigate('/feedback-review?status=Recheck');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send the reviewed evaluation.', 'error');
    } finally {
      setSending(false);
    }
  };

  const submitReinterview = async () => {
    setSending(true);
    try {
      await feedbackApi.saveRecheckSheet(recheckId, {
        criteria,
        overallRating,
        finalRecommendation,
        strengths,
        areasOfImprovement,
        additionalComments,
        problemStatements,
      });
      await feedbackApi.requestReinterview(recheckId, reinterviewReason.trim());
      showToast('Re-interview request sent to the Recruiter.', 'success');
      setReinterviewOpen(false);
      navigate('/feedback-review?status=Recheck');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to request a re-interview.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <PageTransition>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.35rem', md: '1.6rem' } }}>
            Re-Evaluation Review
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Watch the previous interview, correct the technical sheet if needed, then send to Recruiter or request a re-interview.
          </Typography>
        </Box>
        <Button variant="outlined" onClick={() => navigate(`/feedback-review/re-evaluation/${encodeURIComponent(recheckId)}`)}>
          Back to Details
        </Button>
      </Box>

      {loading ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }} role="status">
          <CircularProgress size={28} />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : record ? (
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Paper sx={{ p: 2, border: '1px solid var(--color-border-subtle)', borderRadius: '16px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 800 }}>{String(record.candidateName || 'Candidate')}</Typography>
                <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                  {String(record.evaluationId || '')} · {String(record.appliedPosition || '—')}
                </Typography>
              </Box>
              <StatusBadge status={status} size="md" />
            </Box>
          </Paper>

          <InterviewRecordingPlayer
            interviewId={String(record.evaluationId || record.interviewId || '')}
            candidateId={String(record.candidateId || '')}
            candidateName={String(record.candidateName || 'Candidate')}
          />

          <Paper sx={{ p: 2, border: '1px solid var(--color-border-subtle)', borderRadius: '16px' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>Technical Evaluation Sheet</Typography>
            {!sheet ? (
              <Alert severity="info">No technical evaluation sheet was found for this interview.</Alert>
            ) : (
              <Box sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="body2">
                  {String(sheet.candidateName || '')} · {String(sheet.evaluationId || '')} · Evaluator: {String(sheet.evaluatorName || '—')}
                  {sheet.evaluationDate ? ` · ${formatDateOnly(String(sheet.evaluationDate))}` : ''}
                </Typography>
                <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: 650 }}>
                    <TableHead>
                      <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                        <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 220 }}>Criteria</TableCell>
                        <TableCell sx={{ fontWeight: 700, width: 140 }}>Rating</TableCell>
                        <TableCell sx={{ fontWeight: 700, minWidth: 280 }}>Remarks / Notes / Observation</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {criteria.map((criterion, index) => (
                        <TableRow key={criterion.id || `${criterion.criterion}-${index}`}>
                          <TableCell>{index + 1}</TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              fullWidth
                              value={criterion.criterion}
                              disabled={!canAct}
                              onChange={(event) => setCriteria((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, criterion: event.target.value } : row))}
                            />
                          </TableCell>
                          <TableCell>
                            <TextField
                              select
                              size="small"
                              fullWidth
                              value={criterion.rating ?? ''}
                              disabled={!canAct}
                              onChange={(event) => setCriteria((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, rating: Number(event.target.value) } : row))}
                            >
                              {[1, 2, 3, 4, 5].map((rating) => (
                                <MenuItem key={rating} value={rating}>{rating} / 5</MenuItem>
                              ))}
                            </TextField>
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              fullWidth
                              multiline
                              value={criterion.remarks || ''}
                              disabled={!canAct}
                              onChange={(event) => setCriteria((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, remarks: event.target.value } : row))}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                        <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Calculated Overall Rating</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>{overallRating} / 5.0</TableCell>
                        <TableCell />
                      </TableRow>
                    </TableBody>
                  </Table>
                </TableContainer>
                {problemStatements.length > 0 && (
                  <ProblemStatementsTable
                    statements={problemStatements}
                    readOnly={!canAct}
                    onChange={setProblemStatements}
                  />
                )}
                <TextField label="Final Recommendation" value={finalRecommendation} disabled={!canAct} onChange={(event) => setFinalRecommendation(event.target.value)} fullWidth />
                <TextField label="Strengths" value={strengths} disabled={!canAct} onChange={(event) => setStrengths(event.target.value)} fullWidth multiline minRows={2} />
                <TextField label="Areas of Improvement" value={areasOfImprovement} disabled={!canAct} onChange={(event) => setAreasOfImprovement(event.target.value)} fullWidth multiline minRows={2} />
                <TextField label="Additional Comments" value={additionalComments} disabled={!canAct} onChange={(event) => setAdditionalComments(event.target.value)} fullWidth multiline minRows={2} />
                {Array.isArray(sheet.versions) && sheet.versions.length > 0 && (
                  <Alert severity="info">
                    Evaluation history: {(sheet.versions as Array<Record<string, unknown>>).length} saved version(s). Latest edits stay attached to this candidate and interview.
                  </Alert>
                )}
                {canAct && (
                  <Box>
                    <Button variant="outlined" disabled={saving || sending} onClick={() => void saveSheet()}>
                      {saving ? 'Saving…' : 'Save Sheet Changes'}
                    </Button>
                  </Box>
                )}
              </Box>
            )}
          </Paper>

          {canAct && (
            <Paper sx={{ p: 2, border: '1px solid var(--color-border-subtle)', borderRadius: '16px', display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button variant="contained" disabled={saving || sending} onClick={() => void sendToRecruiter()}>
                {sending ? 'Sending…' : 'Send to Recruiter'}
              </Button>
              <Button variant="outlined" disabled={saving || sending} onClick={() => { setReinterviewReason(''); setReinterviewOpen(true); }}>
                Re-interview Request
              </Button>
            </Paper>
          )}
        </Box>
      ) : null}

      <Dialog open={reinterviewOpen} onClose={() => { if (!sending) setReinterviewOpen(false); }} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Re-interview Request</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Optionally add a reason or instructions for the Recruiter. The request will wait for Recruiter approval.
          </Typography>
          <TextField
            label="Reason or instructions"
            value={reinterviewReason}
            onChange={(event) => setReinterviewReason(event.target.value)}
            multiline
            minRows={3}
            fullWidth
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button onClick={() => setReinterviewOpen(false)} disabled={sending}>Cancel</Button>
          <Button variant="contained" disabled={sending} onClick={() => void submitReinterview()}>
            {sending ? 'Sending…' : 'Submit Re-interview Request'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

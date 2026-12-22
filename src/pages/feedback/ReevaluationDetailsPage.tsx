import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import { useNavigate, useParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { ClientName } from '../../components/ClientName';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { feedbackApi } from '../../services/apiClient';
import { UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const ReevaluationDetailsPage: React.FC = () => {
  const { recheckId = '' } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    void feedbackApi.listRechecks()
      .then((res) => {
        const row = (res.rechecks || []).find((item) => String(item.id) === recheckId) || null;
        setRecord(row);
        setError(row ? '' : 'Re-evaluation request not found.');
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unable to load the re-evaluation request.'))
      .finally(() => setLoading(false));
  }, [recheckId]);

  useEffect(() => {
    reload();
  }, [reload]);
  useSharedWorkflowSync(reload);

  if (currentUser?.role !== UserRole.EVALUATOR_ADMIN) {
    return <Alert severity="error">Only Technical Evaluator Admin can open this re-evaluation request.</Alert>;
  }

  const status = String(record?.status || '');
  const canDecide = status === 'Recheck Pending';

  const confirmReject = async () => {
    if (!rejectReason.trim()) {
      showToast('Enter a rejection reason.', 'error');
      return;
    }
    setBusy(true);
    try {
      await feedbackApi.rejectRecheck(recheckId, rejectReason.trim());
      showToast('Re-evaluation request rejected and sent to the Recruiter.', 'success');
      setRejectOpen(false);
      navigate('/feedback-review?status=Recheck');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reject the re-evaluation request.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const startReview = async () => {
    setBusy(true);
    try {
      await feedbackApi.startRecheckReview(recheckId);
      navigate(`/feedback-review/re-evaluation/${encodeURIComponent(recheckId)}/review`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open the review.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageTransition>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.35rem', md: '1.6rem' } }}>
            Re-Evaluation Details
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {!record || canDecide
              ? 'Review the recruiter request, then choose Review or Reject.'
              : 'Review the current re-evaluation status, history, and any recruiter decision.'}
          </Typography>
        </Box>
        <Button variant="outlined" onClick={() => navigate('/feedback-review?status=Recheck')}>
          Back to Re-Evaluation
        </Button>
      </Box>

      {loading ? (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }} role="status">
          <CircularProgress size={28} />
        </Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : record ? (
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border-subtle)', borderRadius: '16px', display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>{String(record.candidateName || 'Candidate')}</Typography>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                {String(record.appliedPosition || '—')} · <ClientName name={String(record.clientName || '')} />
              </Typography>
            </Box>
            <StatusBadge status={status || 'Recheck Pending'} size="md" />
          </Box>
          <Typography variant="body2"><strong>Candidate ID:</strong> {String(record.candidateId || '—')}</Typography>
          <Typography variant="body2"><strong>Interview ID:</strong> {String(record.evaluationId || record.interviewId || '—')}</Typography>
          <Typography variant="body2"><strong>Requested by:</strong> {String(record.recruiterName || 'Recruiter')} · {formatDateTime(String(record.requestedAt || ''))}</Typography>
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>
            <strong>Re-Evaluation reason:</strong> {String(record.reason || '—')}
          </Alert>
          {status === 'Rejected' && (
            <Alert severity="error">
              Rejected by {String(record.rejectedBy || record.decidedBy || 'Technical Evaluator Admin')}
              {record.rejectedAt || record.decidedAt ? ` · ${formatDateTime(String(record.rejectedAt || record.decidedAt))}` : ''}
              <br />
              Reason: {String(record.rejectionReason || record.decisionComments || '—')}
            </Alert>
          )}
          {status === 'Re-interview Rejected' && (
            <Alert severity="error">
              Recruiter rejected the re-interview
              {record.recruiterDecidedAt ? ` · ${formatDateTime(String(record.recruiterDecidedAt))}` : ''}
              <br />
              Reason: {String(record.recruiterDecisionReason || '—')}
            </Alert>
          )}
          {status === 'Reviewed' && (
            <Alert severity="success">This re-evaluation review was completed and sent to the Recruiter.</Alert>
          )}
          {status === 'Pending Recruiter Approval' && (
            <Alert severity="info">
              Re-interview requested{record.reinterviewReason ? `: ${String(record.reinterviewReason)}` : ''}. Waiting for Recruiter approval.
            </Alert>
          )}
          {Array.isArray(record.history) && record.history.length > 0 && (
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>History</Typography>
              {(record.history as Array<Record<string, unknown>>).map((entry, index) => (
                <Typography key={`${String(entry.at)}-${index}`} variant="body2">
                  {formatDateTime(String(entry.at || ''))} · {String(entry.action || '')} · {String(entry.by || '')}
                  {entry.reason ? ` — ${String(entry.reason)}` : ''}
                </Typography>
              ))}
            </Box>
          )}
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', pt: 1 }}>
            {canDecide && (
              <>
                <Button variant="contained" disabled={busy} onClick={() => void startReview()}>
                  Review
                </Button>
                <Button variant="outlined" color="error" disabled={busy} onClick={() => { setRejectReason(''); setRejectOpen(true); }}>
                  Reject
                </Button>
              </>
            )}
            {status === 'In Review' && (
              <Button variant="contained" onClick={() => navigate(`/feedback-review/re-evaluation/${encodeURIComponent(recheckId)}/review`)}>
                Continue Review
              </Button>
            )}
          </Box>
        </Paper>
      ) : null}

      <Dialog open={rejectOpen} onClose={() => { if (!busy) setRejectOpen(false); }} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Reject Re-Evaluation Request</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Enter a mandatory rejection reason. The Recruiter will see this reason.
          </Typography>
          <TextField
            label="Rejection reason"
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
            autoFocus
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
          <Button onClick={() => setRejectOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color="error" disabled={!rejectReason.trim() || busy} onClick={() => void confirmReject()}>
            {busy ? 'Saving…' : 'Confirm Reject'}
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

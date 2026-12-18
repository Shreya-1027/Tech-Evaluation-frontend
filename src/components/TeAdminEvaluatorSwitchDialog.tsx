import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import { ClientName } from './ClientName';
import { useToast } from '../context/ToastContext';
import { interviewsApi } from '../services/apiClient';
import { EvaluatorProfileDto } from '../types';
import { formatDateTime } from '../utils/formatters';

export type TeAdminSwitchRequest = Record<string, unknown>;

interface TeAdminEvaluatorSwitchDialogProps {
  open: boolean;
  request: TeAdminSwitchRequest | null;
  evaluators: EvaluatorProfileDto[];
  switchHistory: Array<Record<string, unknown>>;
  onClose: () => void;
  onResolved: () => Promise<void> | void;
}

export const TeAdminEvaluatorSwitchDialog: React.FC<TeAdminEvaluatorSwitchDialogProps> = ({
  open,
  request,
  evaluators,
  switchHistory,
  onClose,
  onResolved,
}) => {
  const { showToast } = useToast();
  const [detailsReassignMode, setDetailsReassignMode] = useState(false);
  const [detailsReplacementEvaluatorId, setDetailsReplacementEvaluatorId] = useState('');
  const [detailsSwitchNotes, setDetailsSwitchNotes] = useState('');
  const [detailsResolving, setDetailsResolving] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNotes, setRejectNotes] = useState('');
  const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);

  const resetLocalState = () => {
    setDetailsReassignMode(false);
    setDetailsReplacementEvaluatorId('');
    setDetailsSwitchNotes('');
    setDetailsResolving(false);
    setRejectOpen(false);
    setRejectNotes('');
    setApproveConfirmOpen(false);
  };

  const handleClose = () => {
    if (detailsResolving) return;
    resetLocalState();
    onClose();
  };

  const eligibleReplacements = useMemo(() => {
    if (!request) return [] as EvaluatorProfileDto[];
    const currentEvaluatorId = String(request.requestedByEvaluatorId || '');
    return evaluators.filter(
      (evaluator) =>
        evaluator.id !== currentEvaluatorId
        && evaluator.active
        && evaluator.profileStatus === 'Active'
        && evaluator.availabilityStatus !== 'Unavailable'
    );
  }, [evaluators, request]);

  const selectedRequestedEvaluator = useMemo(() => {
    if (!request) return null;
    const requestedId = String(request.requestedEvaluatorId || '');
    return evaluators.find((evaluator) => evaluator.id === requestedId) || null;
  }, [evaluators, request]);

  const isRequestedEvaluatorAvailable = Boolean(
    selectedRequestedEvaluator
    && selectedRequestedEvaluator.active
    && selectedRequestedEvaluator.profileStatus === 'Active'
    && selectedRequestedEvaluator.availabilityStatus === 'Available'
  );

  const relatedHistory = useMemo(() => {
    if (!request) return [];
    return switchHistory.filter((record) => String(record.interviewId) === String(request.interviewId));
  }, [request, switchHistory]);

  const resolveRequest = async (
    status: 'Approved' | 'Declined',
    notes: string,
    replacementEvaluatorId?: string
  ) => {
    if (!request) return;
    setDetailsResolving(true);
    try {
      await interviewsApi.resolveSwapRequest(
        String(request.interviewId),
        String(request.id),
        status,
        notes.trim() || undefined,
        status === 'Approved' ? replacementEvaluatorId : undefined
      );
      showToast(
        status === 'Approved'
          ? 'Evaluator switching request approved and reassigned.'
          : 'Evaluator switching request rejected.',
        status === 'Approved' ? 'success' : 'info'
      );
      resetLocalState();
      onClose();
      await onResolved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to resolve evaluator transfer.', 'error');
    } finally {
      setDetailsResolving(false);
    }
  };

  const handleApproveRequested = async () => {
    if (!request) return;
    const requestedId = String(request.requestedEvaluatorId || '');
    if (!requestedId || !isRequestedEvaluatorAvailable) {
      showToast('Requested evaluator is not available. Use Reassign to pick someone else.', 'error');
      return;
    }
    await resolveRequest('Approved', detailsSwitchNotes, requestedId);
  };

  const handleConfirmReassign = async () => {
    if (!detailsReplacementEvaluatorId) {
      showToast('Select a replacement evaluator.', 'error');
      return;
    }
    await resolveRequest('Approved', detailsSwitchNotes, detailsReplacementEvaluatorId);
  };

  const handleReject = async () => {
    if (!rejectNotes.trim()) {
      showToast('Enter a rejection reason.', 'error');
      return;
    }
    await resolveRequest('Declined', rejectNotes);
  };

  if (!request) return null;

  const pending = String(request.status) === 'Pending Admin Review';

  return (
    <>
      <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Evaluator Switching Request Details</DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="body2">
              <strong>Candidate:</strong> {String(request.candidateName)} · {String(request.candidateId)}
            </Typography>
            <Typography variant="body2">
              <strong>Position:</strong> {String(request.appliedPosition)} · <strong>Client:</strong>{' '}
              <ClientName name={String(request.clientName)} />
            </Typography>
            <Typography variant="body2">
              <strong>Current evaluator:</strong> {String(request.requestedByEvaluatorName)}
            </Typography>
            <Typography variant="body2">
              <strong>Requested evaluator:</strong>{' '}
              {String(request.requestedEvaluatorName || 'Admin selection required')}
            </Typography>
            <Typography variant="body2">
              <strong>Request date:</strong> {formatDateTime(String(request.createdAt))}
            </Typography>
            <Typography variant="body2">
              <strong>Status:</strong>{' '}
              {request.status === 'Declined'
                ? 'Rejected'
                : request.status === 'Approved'
                  ? 'Approved'
                  : String(request.status)}
            </Typography>
          </Paper>

          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Reason for Switching
          </Typography>
          <Typography variant="body2">{String(request.reason)}</Typography>

          {Boolean(request.resolvedBy) && (
            <Alert severity={request.status === 'Approved' ? 'success' : 'info'}>
              {request.status === 'Approved' ? 'Approved' : 'Rejected'} by {String(request.resolvedBy)} on{' '}
              {formatDateTime(String(request.resolvedAt))}.
              {request.adminNotes ? ` ${String(request.adminNotes)}` : ''}
            </Alert>
          )}

          {pending && (
            <Alert severity={isRequestedEvaluatorAvailable ? 'success' : 'warning'} sx={{ borderRadius: '10px' }}>
              {isRequestedEvaluatorAvailable ? (
                <>
                  Requested evaluator <strong>{String(request.requestedEvaluatorName)}</strong> is available. Use{' '}
                  <strong>Approve</strong> to assign them, or <strong>Reassign</strong> to choose someone else.
                </>
              ) : (
                <>
                  Requested evaluator <strong>{String(request.requestedEvaluatorName || 'is not set')}</strong>
                  {selectedRequestedEvaluator
                    ? ` is ${selectedRequestedEvaluator.availabilityStatus.toLowerCase()}.`
                    : ' is unavailable.'}{' '}
                  Use <strong>Reassign</strong> to select another available evaluator.
                </>
              )}
            </Alert>
          )}

          {pending && detailsReassignMode && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Reassign to another evaluator
              </Typography>
              <TextField
                select
                size="small"
                label="Available Evaluator"
                value={detailsReplacementEvaluatorId}
                onChange={(event) => setDetailsReplacementEvaluatorId(event.target.value)}
                required
              >
                {eligibleReplacements
                  .filter((evaluator) => evaluator.id !== String(request.requestedEvaluatorId || ''))
                  .map((evaluator) => (
                    <MenuItem key={evaluator.id} value={evaluator.id}>
                      {evaluator.name} ({evaluator.employeeId}) — {evaluator.availabilityStatus}
                    </MenuItem>
                  ))}
              </TextField>
              <TextField
                label="Reassignment Notes"
                value={detailsSwitchNotes}
                onChange={(event) => setDetailsSwitchNotes(event.target.value)}
                multiline
                minRows={2}
                size="small"
              />
            </Box>
          )}

          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            Switching History
          </Typography>
          {relatedHistory.map((record) => (
            <Alert key={String(record.id)} severity="success">
              {String(record.originalEvaluatorName)} → {String(record.replacementEvaluatorName)} ·{' '}
              {formatDateTime(String(record.switchedAt))}. Reason: {String(record.reason)}
            </Alert>
          ))}
          {relatedHistory.length === 0 && (
            <Typography variant="caption" color="text.secondary">
              No approved switching history for this evaluation yet.
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Button onClick={handleClose} disabled={detailsResolving}>
            Close
          </Button>
          {pending && (
            <>
              <Button
                color="error"
                disabled={detailsResolving}
                onClick={() => {
                  setRejectNotes('');
                  setRejectOpen(true);
                }}
              >
                Reject
              </Button>
              <Button
                variant={detailsReassignMode ? 'contained' : 'outlined'}
                color={detailsReassignMode ? 'primary' : 'inherit'}
                disabled={detailsResolving}
                onClick={() => {
                  setDetailsReassignMode((openMode) => {
                    if (openMode) {
                      setDetailsReplacementEvaluatorId('');
                      return false;
                    }
                    setDetailsReplacementEvaluatorId('');
                    return true;
                  });
                }}
                sx={{ fontWeight: 700, textTransform: 'none' }}
              >
                {detailsReassignMode ? 'Cancel Reassign' : 'Reassign'}
              </Button>
              {detailsReassignMode ? (
                <Button
                  variant="contained"
                  disabled={detailsResolving || !detailsReplacementEvaluatorId}
                  onClick={() => void handleConfirmReassign()}
                  sx={{ fontWeight: 700, textTransform: 'none' }}
                >
                  {detailsResolving ? 'Reassigning…' : 'Confirm Reassign'}
                </Button>
              ) : (
                <Button
                  variant="contained"
                  disabled={detailsResolving || !isRequestedEvaluatorAvailable}
                  onClick={() => setApproveConfirmOpen(true)}
                  sx={{ fontWeight: 700, textTransform: 'none' }}
                >
                  Approve
                </Button>
              )}
            </>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={approveConfirmOpen} onClose={() => !detailsResolving && setApproveConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Confirm Approval</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Assign <strong>{String(request.requestedEvaluatorName)}</strong> to{' '}
            <strong>{String(request.candidateName)}</strong> and mark this change request as Approved?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApproveConfirmOpen(false)} disabled={detailsResolving}>
            Cancel
          </Button>
          <Button
            variant="contained"
            disabled={detailsResolving}
            onClick={() => void handleApproveRequested()}
          >
            {detailsResolving ? 'Approving…' : 'Confirm Approve'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={rejectOpen} onClose={() => !detailsResolving && setRejectOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Reject Switching Request</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Rejection Reason"
            value={rejectNotes}
            onChange={(event) => setRejectNotes(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectOpen(false)} disabled={detailsResolving}>
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={detailsResolving || !rejectNotes.trim()}
            onClick={() => void handleReject()}
          >
            {detailsResolving ? 'Rejecting…' : 'Reject Request'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

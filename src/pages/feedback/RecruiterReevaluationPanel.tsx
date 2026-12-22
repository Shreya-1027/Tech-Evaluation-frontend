import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
import { StatusBadge } from '../../components/StatusBadge';
import { ClientName } from '../../components/ClientName';
import { useToast } from '../../context/ToastContext';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { feedbackApi } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';

export const RecruiterReevaluationPanel: React.FC = () => {
  const { showToast } = useToast();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [sheets, setSheets] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');
  const [rejectTarget, setRejectTarget] = useState<Record<string, unknown> | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [scheduleTarget, setScheduleTarget] = useState<Record<string, unknown> | null>(null);
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [busyId, setBusyId] = useState('');

  const reload = useCallback(() => {
    void Promise.all([feedbackApi.listRechecks(), feedbackApi.listSheets()])
      .then(([recheckResult, sheetResult]) => {
        setRows(Array.isArray(recheckResult.rechecks) ? recheckResult.rechecks : []);
        setSheets(Array.isArray(sheetResult.sheets) ? sheetResult.sheets : []);
        setError('');
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unable to load re-evaluation requests.'));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);
  useSharedWorkflowSync(reload);

  const visibleRows = useMemo(
    () =>
      rows.filter((row) =>
        ['Rejected', 'Reviewed', 'Pending Recruiter Approval', 'Accepted', 'Re-interview Rejected'].includes(String(row.status || ''))
      ),
    [rows]
  );

  const sheetFor = (row: Record<string, unknown>) => {
    const sheetId = String(row.sheetId || '');
    const evaluationId = String(row.evaluationId || '');
    return sheets.find((sheet) => String(sheet.id) === sheetId) || sheets.find((sheet) => String(sheet.evaluationId || '') === evaluationId);
  };

  const acceptRequest = async (row: Record<string, unknown>) => {
    const id = String(row.id);
    setBusyId(id);
    try {
      await feedbackApi.decideReinterview(id, 'Accepted');
      showToast('Re-interview accepted. Schedule the new interview next.', 'success');
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to accept the re-interview request.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const confirmReject = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      showToast('Enter a rejection reason.', 'error');
      return;
    }
    const id = String(rejectTarget.id);
    setBusyId(id);
    try {
      await feedbackApi.decideReinterview(id, 'Rejected', rejectReason.trim());
      showToast('Re-interview request rejected.', 'success');
      setRejectTarget(null);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reject the re-interview request.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const confirmSchedule = async () => {
    if (!scheduleTarget) return;
    if (!scheduleDate || !scheduleTime) {
      showToast('Choose a date and time for the re-interview.', 'error');
      return;
    }
    const id = String(scheduleTarget.id);
    setBusyId(id);
    try {
      await feedbackApi.scheduleReinterview(id, {
        scheduledStart: new Date(`${scheduleDate}T${scheduleTime}:00`).toISOString(),
        timezone: 'Asia/Kolkata',
        instructions: String(scheduleTarget.reinterviewReason || ''),
      });
      showToast('Re-interview scheduled. The candidate is now on Evaluation Request for assignment.', 'success');
      setScheduleTarget(null);
      reload();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to schedule the re-interview.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>Re-Evaluation and Re-interview Requests</Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Rejected re-evaluations, completed reviews, and re-interview requests from Technical Evaluator Admin.
        </Typography>
      </Box>
      {error && <Alert severity="error" sx={{ mx: 2, mb: 2 }}>{error}</Alert>}
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              {['Candidate / Position', 'Status', 'Details', 'Updated', 'Actions'].map((header) => (
                <TableCell key={header} sx={{ fontWeight: 700 }}>{header}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleRows.map((row) => {
              const status = String(row.status || '');
              const sheet = sheetFor(row);
              return (
                <TableRow key={String(row.id)} hover>
                  <TableCell>
                    {String(row.candidateName || '—')}
                    <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">
                      {String(row.appliedPosition || '')} · <ClientName name={String(row.clientName || '')} />
                    </Typography>
                  </TableCell>
                  <TableCell><StatusBadge status={status} /></TableCell>
                  <TableCell>
                    {status === 'Rejected' && (
                      <Typography variant="body2">
                        Rejection reason: {String(row.rejectionReason || row.decisionComments || '—')}
                      </Typography>
                    )}
                    {status === 'Reviewed' && (
                      <Typography variant="body2">
                        Review completed. Updated sheet overall rating: {String(sheet?.overallRating ?? '—')} / 5
                      </Typography>
                    )}
                    {status === 'Pending Recruiter Approval' && (
                      <Typography variant="body2">
                        Re-interview reason: {String(row.reinterviewReason || 'No additional instructions')}
                      </Typography>
                    )}
                    {status === 'Accepted' && (
                      <Typography variant="body2">
                        Re-interview accepted. New interview: {String(row.reevaluationInterviewId || '—')}
                        {row.scheduledStart ? ` · ${formatDateTime(String(row.scheduledStart))}` : ' · Schedule pending'}
                      </Typography>
                    )}
                    {status === 'Re-interview Rejected' && (
                      <Typography variant="body2">
                        Re-interview rejected: {String(row.recruiterDecisionReason || '—')}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {formatDateTime(String(row.recruiterDecidedAt || row.reviewedAt || row.rejectedAt || row.reinterviewRequestedAt || row.requestedAt || ''))}
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      {status === 'Pending Recruiter Approval' && (
                        <>
                          <Button size="small" variant="contained" disabled={busyId === String(row.id)} onClick={() => void acceptRequest(row)}>
                            Accept
                          </Button>
                          <Button size="small" color="error" variant="outlined" disabled={busyId === String(row.id)} onClick={() => { setRejectTarget(row); setRejectReason(''); }}>
                            Reject
                          </Button>
                        </>
                      )}
                      {status === 'Accepted' && (
                        <Button size="small" variant="contained" disabled={busyId === String(row.id)} onClick={() => { setScheduleTarget(row); setScheduleDate(''); setScheduleTime(''); }}>
                          Schedule Re-interview
                        </Button>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
            {visibleRows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center">No re-evaluation updates yet.</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Reject Re-interview Request</DialogTitle>
        <DialogContent dividers>
          <TextField
            label="Rejection reason"
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setRejectTarget(null)}>Cancel</Button>
          <Button variant="contained" color="error" disabled={!rejectReason.trim() || Boolean(busyId)} onClick={() => void confirmReject()}>
            Confirm Reject
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(scheduleTarget)} onClose={() => setScheduleTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Schedule Re-interview</DialogTitle>
        <DialogContent dividers sx={{ display: 'grid', gap: 1.5 }}>
          <Typography variant="body2">
            This creates a new interview instance. The previous recording and technical sheet stay unchanged.
          </Typography>
          <TextField label="Date" type="date" value={scheduleDate} onChange={(event) => setScheduleDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField label="Time" type="time" value={scheduleTime} onChange={(event) => setScheduleTime(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setScheduleTarget(null)}>Cancel</Button>
          <Button variant="contained" disabled={!scheduleDate || !scheduleTime || Boolean(busyId)} onClick={() => void confirmSchedule()}>
            Confirm Schedule
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

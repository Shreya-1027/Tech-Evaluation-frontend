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
import { API_CONFIG, feedbackApi } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import { useNavigate } from 'react-router-dom';

const DEMO_REQUESTS: Array<Record<string, unknown>> = [
  { id: 'demo-reeval-rejected', demo: true, requestType: 'Re-Evaluation', requestedBy: 'Recruiter', candidateName: 'Amara Patel', appliedPosition: 'Senior Backend Engineer', clientName: 'Northstar Fintech', status: 'Rejected', reason: 'Please reassess the system design and API reliability sections.', rejectionReason: 'The original evaluation evidence supports the scores; no material scoring inconsistency was found.', requestedAt: '2026-12-08T10:15:00+05:30', rejectedAt: '2026-12-10T16:40:00+05:30' },
  { id: 'demo-reeval-reviewed', demo: true, requestType: 'Re-Evaluation', requestedBy: 'Recruiter', candidateName: 'Ethan Brooks', appliedPosition: 'Frontend Platform Lead', clientName: 'Cobalt Commerce', status: 'Reviewed', reason: 'A second review was requested after the candidate supplied an updated portfolio.', requestedAt: '2026-12-11T09:30:00+05:30', reviewedAt: '2026-12-15T14:05:00+05:30', overallRating: 4.2 },
  { id: 'demo-reinterview-pending', demo: true, requestType: 'Re-Interview', requestedBy: 'Technical Evaluator Admin', candidateName: 'Nikhil Rao', appliedPosition: 'Automation Test Lead', clientName: 'Cedar Mobility', status: 'Pending Recruiter Approval', reason: 'The recorded session was interrupted during the final test design exercise.', reinterviewReason: 'Please arrange a 45-minute follow-up interview focused on test architecture.', requestedAt: '2026-12-19T11:20:00+05:30', reinterviewRequestedAt: '2026-12-19T11:20:00+05:30' },
];

export const RecruiterReevaluationPanel: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [demoRows, setDemoRows] = useState(DEMO_REQUESTS);
  const [sheets, setSheets] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');
  const [requestLoadComplete, setRequestLoadComplete] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Record<string, unknown> | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busyId, setBusyId] = useState('');
  const [detailsTarget, setDetailsTarget] = useState<Record<string, unknown> | null>(null);

  const reload = useCallback(() => {
    void Promise.all([feedbackApi.listRechecks(), feedbackApi.listSheets()])
      .then(([recheckResult, sheetResult]) => {
        setRows(Array.isArray(recheckResult.rechecks) ? recheckResult.rechecks : []);
        setSheets(Array.isArray(sheetResult.sheets) ? sheetResult.sheets : []);
        setError('');
        setRequestLoadComplete(true);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load re-evaluation requests.');
        setRequestLoadComplete(true);
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);
  useSharedWorkflowSync(reload);

  const visibleRows = useMemo(() => {
    let scheduledIds: string[] = [];
    try {
      const raw = sessionStorage.getItem('scheduledReinterviewRequests');
      scheduledIds = raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      scheduledIds = [];
    }
    const applyScheduledStatus = (list: Array<Record<string, unknown>>) =>
      list.map((row) => (scheduledIds.includes(String(row.id || '')) ? { ...row, status: 'Scheduled' } : row));
    const actualRows = rows.filter((row) =>
      ['Rejected', 'Reviewed', 'Pending Recruiter Approval', 'Accepted', 'Re-interview Rejected'].includes(String(row.status || ''))
    );
    if (actualRows.length || !API_CONFIG.mock || !import.meta.env.DEV || !requestLoadComplete) return applyScheduledStatus(actualRows);
    return applyScheduledStatus(demoRows);
  }, [demoRows, requestLoadComplete, rows]);

  const sheetFor = (row: Record<string, unknown>) => {
    const sheetId = String(row.sheetId || '');
    const evaluationId = String(row.evaluationId || '');
    return sheets.find((sheet) => String(sheet.id) === sheetId) || sheets.find((sheet) => String(sheet.evaluationId || '') === evaluationId);
  };

  const acceptRequest = async (row: Record<string, unknown>) => {
    const id = String(row.id);
    if (row.demo) {
      setDemoRows((current) => current.map((item) => item.id === id ? { ...row, status: 'Accepted', recruiterDecidedAt: new Date().toISOString(), reevaluationInterviewId: `DEMO-REINT-${id}` } : item));
      showToast('Demo re-interview accepted. You can now test scheduling.', 'success');
      return;
    }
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
    if (rejectTarget.demo) {
      setDemoRows((current) => current.map((item) => item.id === id ? { ...rejectTarget, status: 'Re-interview Rejected', recruiterDecisionReason: rejectReason.trim(), recruiterDecidedAt: new Date().toISOString() } : item));
      setRejectTarget(null);
      setBusyId('');
      showToast('Demo re-interview request rejected.', 'success');
      return;
    }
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

  const startReinterviewScheduling = (row: Record<string, unknown>) => {
    navigate('/availability', {
      state: {
        reinterviewContext: {
          requestId: String(row.id || ''),
          candidateId: String(row.candidateId || ''),
          candidateName: String(row.candidateName || ''),
          jobTitle: String(row.appliedPosition || ''),
          jobId: String(row.jobId || ''),
          jobDatabaseId: String(row.jobDatabaseId || ''),
          clientName: String(row.clientName || ''),
          subject: String(row.subject || row.requiredSubject || (Array.isArray(row.requiredSkills) ? row.requiredSkills.join(', ') : '')),
          originalEvaluationId: String(row.evaluationId || ''),
          reason: String(row.reinterviewReason || row.reason || ''),
          demo: Boolean(row.demo),
        },
      },
    });
  };

  return (
    <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>Re-Evaluation and Re-interview Requests</Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Rejected re-evaluations, completed reviews, and re-interview requests from Technical Evaluator Admin.
        </Typography>
        {import.meta.env.DEV && visibleRows.some((row) => row.demo) && (
          <Alert severity="info" sx={{ mt: 1.5 }}>Development demo records are shown because no matching live requests are available. Actions on these records are simulated locally.</Alert>
        )}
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
                  <TableCell>
                    <StatusBadge status={status} />
                    <Typography variant="caption" sx={{ display: 'block', mt: 0.5, color: 'var(--color-text-secondary)' }}>
                      {String(row.requestType || (status === 'Pending Recruiter Approval' || status === 'Accepted' || status === 'Re-interview Rejected' ? 'Re-Interview' : 'Re-Evaluation'))}
                      {' · '}Initiated by {String(row.requestedBy || (status === 'Pending Recruiter Approval' || status === 'Accepted' || status === 'Re-interview Rejected' ? 'Technical Evaluator Admin' : 'Recruiter'))}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {status === 'Rejected' && (
                      <Typography variant="body2">
                        Recruiter initiated · Technical Evaluator Admin reviewed this request.{' '}
                        Rejection reason: {String(row.rejectionReason || row.decisionComments || '—')}
                      </Typography>
                    )}
                    {status === 'Reviewed' && (
                      <Typography variant="body2">
                        Recruiter initiated · Technical Evaluator Admin completed the review.{' '}
                        Review completed. Updated sheet overall rating: {String(sheet?.overallRating ?? row.overallRating ?? '—')} / 5
                      </Typography>
                    )}
                    {status === 'Pending Recruiter Approval' && (
                      <Typography variant="body2">
                        Technical Evaluator Admin initiated · Recruiter action required.{' '}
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
                      <Button size="small" variant="outlined" onClick={() => setDetailsTarget(row)}>View Details</Button>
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
                        <Button size="small" variant="contained" onClick={() => startReinterviewScheduling(row)}>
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

      <Dialog open={Boolean(detailsTarget)} onClose={() => setDetailsTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Request Details</DialogTitle>
        <DialogContent dividers sx={{ display: 'grid', gap: 1 }}>
          {detailsTarget && <>
            {detailsTarget.demo && <Alert severity="info">Development demo record · actions are simulated locally</Alert>}
            <Typography><strong>Request type:</strong> {String(detailsTarget.requestType || (detailsTarget.status === 'Pending Recruiter Approval' ? 'Re-Interview' : 'Re-Evaluation'))}</Typography>
            <Typography><strong>Candidate:</strong> {String(detailsTarget.candidateName || '—')}</Typography>
            <Typography><strong>Position:</strong> {String(detailsTarget.appliedPosition || '—')}</Typography>
            <Typography><strong>Client:</strong> {String(detailsTarget.clientName || '—')}</Typography>
            <Typography><strong>Status:</strong> {String(detailsTarget.status || '—')}</Typography>
            <Typography><strong>Initiated by:</strong> {String(detailsTarget.requestedBy || (detailsTarget.status === 'Pending Recruiter Approval' ? 'Technical Evaluator Admin' : 'Recruiter'))}</Typography>
            <Typography><strong>Request details:</strong> {String(detailsTarget.reinterviewReason || detailsTarget.reason || 'No additional details')}</Typography>
            {Boolean(detailsTarget.rejectionReason || detailsTarget.decisionComments || detailsTarget.recruiterDecisionReason) && <Typography><strong>Decision details:</strong> {String(detailsTarget.rejectionReason || detailsTarget.decisionComments || detailsTarget.recruiterDecisionReason)}</Typography>}
            <Typography><strong>Last updated:</strong> {formatDateTime(String(detailsTarget.recruiterDecidedAt || detailsTarget.reviewedAt || detailsTarget.rejectedAt || detailsTarget.reinterviewRequestedAt || detailsTarget.requestedAt || ''))}</Typography>
          </>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={() => setDetailsTarget(null)}>Close</Button></DialogActions>
      </Dialog>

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

    </Paper>
  );
};

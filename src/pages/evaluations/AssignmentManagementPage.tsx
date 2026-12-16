import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, InterviewDto, MeetingPlatformType } from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';

export const AssignmentManagementPage: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');

  // Schedule / Reschedule Dialog
  const [activeInterview, setActiveInterview] = useState<InterviewDto | null>(null);
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState('');
  const [schedDate, setSchedDate] = useState('2026-12-12');
  const [schedStartTime, setSchedStartTime] = useState('10:00');
  const [schedEndTime, setSchedEndTime] = useState('11:00');
  const [schedTz, setSchedTz] = useState('Asia/Kolkata');
  const [platform, setPlatform] = useState<MeetingPlatformType>('Zoom');
  const [manualLink, setManualLink] = useState('');
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  // Cancel Dialog
  const [cancelTarget, setCancelTarget] = useState<InterviewDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [intRes, evRes] = await Promise.all([interviewsApi.list(), evaluatorsApi.list()]);
      setInterviews(intRes.interviews);
      setEvaluators(evRes.evaluators);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load assignments', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startIso = `${schedDate}T${schedStartTime}:00.000Z`;
  const endIso = `${schedDate}T${schedEndTime}:00.000Z`;

  useEffect(() => {
    if (!activeInterview || !selectedEvaluatorId) {
      setConflictMsg(null);
      return;
    }
    interviewsApi
      .validateSlot({
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        ignoreInterviewId: activeInterview.id,
      })
      .then((res) => setConflictMsg(res.valid ? null : res.reason || 'Scheduling conflict detected'))
      .catch(() => setConflictMsg(null));
  }, [activeInterview, selectedEvaluatorId, startIso, endIso]);

  const openScheduleModal = (iv: InterviewDto) => {
    setActiveInterview(iv);
    setSelectedEvaluatorId(iv.evaluatorId || evaluators[0]?.id || '');
    setSchedDate(iv.scheduledStart ? iv.scheduledStart.slice(0, 10) : '2026-12-12');
    setSchedStartTime(iv.scheduledStart ? iv.scheduledStart.slice(11, 16) : '10:00');
    setSchedEndTime(iv.scheduledEnd ? iv.scheduledEnd.slice(11, 16) : '11:00');
    setSchedTz(iv.timezone || 'Asia/Kolkata');
    setPlatform(iv.meetingPlatform || 'Zoom');
    setManualLink(iv.meetingLink || '');
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterview || !selectedEvaluatorId) return;
    try {
      await interviewsApi.assignAndSchedule(activeInterview.id, {
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        timezone: schedTz,
        meetingPlatform: platform,
        manualMeetingLink: manualLink.trim() || undefined,
      });
      showToast(`Scheduled ${activeInterview.candidateName} (${platform})`, 'success');
      setActiveInterview(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflict prevented scheduling', 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !cancelReason.trim()) {
      showToast('Provide a cancellation reason', 'error');
      return;
    }
    try {
      await interviewsApi.cancel(cancelTarget.id, cancelReason.trim());
      showToast(`Cancelled ${cancelTarget.id} and released evaluator slot & buffer`, 'info');
      setCancelTarget(null);
      setCancelReason('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed', 'error');
    }
  };

  const filtered = useMemo(
    () => interviews.filter((i) => statusFilter === 'All' || i.status === statusFilter),
    [interviews, statusFilter]
  );

  const columns: ColumnDef<InterviewDto>[] = [
    {
      id: 'id',
      label: 'Interview ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{r.id}</Typography>,
    },
    {
      id: 'candidate',
      label: 'Candidate & Client',
      minWidth: 200,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary">{r.appliedPosition} · <strong>{r.clientName}</strong></Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Assigned Evaluator',
      render: (r) => <Typography variant="body2" sx={{ fontWeight: r.evaluatorName ? 600 : 400 }}>{r.evaluatorName || 'Unassigned'}</Typography>,
    },
    {
      id: 'slot',
      label: 'Schedule & Buffer',
      minWidth: 190,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
          {r.scheduledStart ? `${formatDateTime(r.scheduledStart, r.timezone)} (+${r.bufferMins}m buf)` : 'Not Scheduled'}
        </Typography>
      ),
    },
    {
      id: 'platform',
      label: 'Platform',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.meetingPlatform || 'TBD'}</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
            onClick={() => navigate(`/matching?candidateId=${r.candidateId}`)}
          >
            Recommend
          </Button>
          {r.status !== 'Completed' && r.status !== 'Cancelled' && (
            <>
              <Button size="small" variant="contained" onClick={() => openScheduleModal(r)}>
                {r.evaluatorId ? 'Reschedule' : 'Assign'}
              </Button>
              <Button size="small" color="error" onClick={() => setCancelTarget(r)}>
                Cancel
              </Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Interview Assignments & Buffer-Protected Scheduling
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Assign evaluators, prevent overlapping or back-to-back buffer violations, reschedule slots, and release cancelled reservations
        </Typography>
      </Box>

      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search candidate, client, evaluator, or interview ID..."
        searchFilter={(r, q) =>
          r.id.toLowerCase().includes(q) ||
          r.candidateName.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          (r.evaluatorName || '').toLowerCase().includes(q)
        }
        toolbarExtras={
          <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 175 }}>
            {['All', 'Evaluation Requested', 'Pending Assignment', 'Scheduled', 'Rescheduled', 'In Progress', 'Completed', 'Cancelled'].map((s) => (
              <MenuItem key={s} value={s}>{s}</MenuItem>
            ))}
          </TextField>
        }
      />

      <Dialog open={Boolean(activeInterview)} onClose={() => setActiveInterview(null)} maxWidth="sm" fullWidth>
        <form onSubmit={handleConfirmSchedule}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            Assign & Schedule — {activeInterview?.candidateName}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {conflictMsg && <Alert severity="error">{conflictMsg}</Alert>}

            <TextField select label="Evaluator" value={selectedEvaluatorId} onChange={(e) => setSelectedEvaluatorId(e.target.value)} required>
              {evaluators.map((ev) => (
                <MenuItem key={ev.id} value={ev.id}>
                  {ev.name} ({ev.availabilityStatus}) — {ev.skillsets.slice(0, 3).map((s) => `${s.skillName} ${s.experienceYears}y`).join(', ')}
                </MenuItem>
              ))}
            </TextField>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.5 }}>
              <TextField label="Date" type="date" slotProps={{ inputLabel: { shrink: true } }} value={schedDate} onChange={(e) => setSchedDate(e.target.value)} required />
              <TextField label="Start (UTC)" type="time" value={schedStartTime} onChange={(e) => setSchedStartTime(e.target.value)} required />
              <TextField label="End (UTC)" type="time" value={schedEndTime} onChange={(e) => setSchedEndTime(e.target.value)} required />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField select label="Meeting Platform" value={platform} onChange={(e) => setPlatform(e.target.value as MeetingPlatformType)}>
                {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </TextField>
              <TextField select label="Timezone" value={schedTz} onChange={(e) => setSchedTz(e.target.value)}>
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
            </Box>

            <TextField
              label="Manual Meeting Link Fallback (Optional)"
              value={manualLink}
              onChange={(e) => setManualLink(e.target.value)}
              placeholder="https://..."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setActiveInterview(null)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={Boolean(conflictMsg)}>
              Confirm Schedule
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Cancel Interview & Release Slot</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            fullWidth
            label="Cancellation Reason"
            multiline
            minRows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCancelTarget(null)}>Back</Button>
          <Button variant="contained" color="error" onClick={handleConfirmCancel}>
            Confirm Cancellation
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

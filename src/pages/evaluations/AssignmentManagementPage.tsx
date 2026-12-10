import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  LinearProgress,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { EvaluationRecord, UserRole } from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';

export const AssignmentManagementPage: React.FC = () => {
  const {
    evaluations,
    evaluators,
    availabilitySlots,
    checkConflict,
    assignAndScheduleEvaluation,
    cancelEvaluation,
  } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState('All');

  // Assign / Reschedule Drawer/Modal
  const [activeEval, setActiveEval] = useState<EvaluationRecord | null>(null);
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState('');
  const [skillSearch, setSkillSearch] = useState('');
  const [evalMarketFilter, setEvalMarketFilter] = useState('All');
  const [schedDate, setSchedDate] = useState('2026-12-10');
  const [schedStartTime, setSchedStartTime] = useState('10:00');
  const [schedEndTime, setSchedEndTime] = useState('11:00');
  const [schedTz, setSchedTz] = useState('UTC');
  const [meetingLink, setMeetingLink] = useState('');

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<EvaluationRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const scopedEvaluations = useMemo(() => {
    return evaluations.filter((ev) => {
      if (
        currentUser?.role === UserRole.EVALUATOR_ADMIN &&
        (!currentUser.assignedDepartments.includes(ev.department) ||
          !currentUser.assignedMarkets.includes(ev.market) ||
          !currentUser.assignedClients.includes(ev.clientName))
      ) {
        return false;
      }
      if (statusFilter !== 'All' && ev.status !== statusFilter) return false;
      return true;
    });
  }, [evaluations, currentUser, statusFilter]);

  const candidateMatchedEvaluators = useMemo(() => {
    return evaluators.filter((ev) => {
      if (evalMarketFilter !== 'All' && ev.market !== evalMarketFilter) return false;
      if (skillSearch.trim()) {
        const q = skillSearch.trim().toLowerCase();
        const matches =
          ev.name.toLowerCase().includes(q) ||
          ev.department.toLowerCase().includes(q) ||
          ev.skills.some((s) => s.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }, [evaluators, evalMarketFilter, skillSearch]);

  const startIso = `${schedDate}T${schedStartTime}:00Z`;
  const endIso = `${schedDate}T${schedEndTime}:00Z`;

  const conflictStatus = useMemo(() => {
    if (!activeEval || !selectedEvaluatorId) return { conflict: false };
    return checkConflict(selectedEvaluatorId, startIso, endIso, activeEval.id);
  }, [activeEval, selectedEvaluatorId, startIso, endIso, checkConflict]);

  const openAssignModal = (ev: EvaluationRecord) => {
    setActiveEval(ev);
    const defaultEv =
      evaluators.find((e) => e.id === ev.evaluatorId) ||
      evaluators.find((e) => e.department === ev.department && e.market === ev.market) ||
      evaluators[0];
    setSelectedEvaluatorId(defaultEv.id);
    setEvalMarketFilter('All');
    setSkillSearch('');
    setSchedDate(ev.scheduledStart ? ev.scheduledStart.slice(0, 10) : '2026-12-10');
    setSchedStartTime(ev.scheduledStart ? ev.scheduledStart.slice(11, 16) : '10:00');
    setSchedEndTime(ev.scheduledEnd ? ev.scheduledEnd.slice(11, 16) : '11:00');
    setSchedTz(ev.timezone || 'UTC');
    setMeetingLink(ev.meetingLink || '');
  };

  const handleConfirmAssignment = () => {
    if (!activeEval || !selectedEvaluatorId) return;
    const res = assignAndScheduleEvaluation(
      activeEval.id,
      selectedEvaluatorId,
      startIso,
      endIso,
      schedTz,
      meetingLink
    );
    if (!res.ok) {
      showToast(res.error || 'Booking conflict detected', 'error');
      return;
    }
    showToast(`Assigned & scheduled ${activeEval.candidateName}`, 'success');
    setActiveEval(null);
  };

  const handleConfirmCancel = () => {
    if (!cancelTarget || !cancelReason.trim()) {
      showToast('Please provide a cancellation reason', 'error');
      return;
    }
    cancelEvaluation(cancelTarget.id, cancelReason.trim());
    showToast(`Evaluation ${cancelTarget.id} cancelled`, 'info');
    setCancelTarget(null);
    setCancelReason('');
  };

  const columns: ColumnDef<EvaluationRecord>[] = [
    {
      id: 'id',
      label: 'Eval ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate & Role',
      minWidth: 185,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.candidateName}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            {r.appliedPosition} · {r.requiredSkills.slice(0, 2).join(', ')}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'scope',
      label: 'Dept / Client / Market',
      minWidth: 175,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{r.department}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.clientName} · {r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Assigned Evaluator',
      render: (r) => (
        <Typography variant="body2" sx={{ fontWeight: r.evaluatorName ? 600 : 400, color: r.evaluatorName ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
          {r.evaluatorName || 'Pending Assignment'}
        </Typography>
      ),
    },
    {
      id: 'schedule',
      label: 'Scheduled Slot',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-muted)' }}>
          {r.scheduledStart ? formatDateTime(r.scheduledStart, r.timezone) : 'Not Scheduled'}
        </Typography>
      ),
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
      minWidth: 180,
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }}>
          {!['Completed', 'Cancelled', 'Report Generated', 'Approved'].includes(r.status) && (
            <>
              <Button size="small" variant="contained" onClick={() => openAssignModal(r)}>
                {r.evaluatorId ? 'Reassign / Reschedule' : 'Assign & Schedule'}
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="error"
                onClick={() => {
                  setCancelTarget(r);
                  setCancelReason('');
                }}
              >
                Cancel
              </Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  const selectedEvalObj = evaluators.find((e) => e.id === selectedEvaluatorId);
  const selectedEvalSlots = availabilitySlots.filter((s) => s.evaluatorId === selectedEvaluatorId);

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Assignment & Scheduling Management
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Match candidates with qualified technical evaluators, inspect live workload & availability, and prevent overlapping bookings
        </Typography>
      </Box>

      <DataTable
        rows={scopedEvaluations}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search by candidate, required skill, or evaluator..."
        searchFilter={(r, q) =>
          r.candidateName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.evaluatorName || '').toLowerCase().includes(q) ||
          r.requiredSkills.some((s) => s.toLowerCase().includes(q))
        }
        toolbarExtras={
          <TextField
            select
            size="small"
            label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="All">All Assignments</MenuItem>
            <MenuItem value="Evaluation Requested">Evaluation Requested</MenuItem>
            <MenuItem value="Pending Assignment">Pending Assignment</MenuItem>
            <MenuItem value="Assigned">Assigned</MenuItem>
            <MenuItem value="Scheduled">Scheduled</MenuItem>
            <MenuItem value="Awaiting Feedback">Awaiting Feedback</MenuItem>
            <MenuItem value="Cancelled">Cancelled</MenuItem>
          </TextField>
        }
      />

      {/* Assign / Reschedule Modal with Workload & Conflict Detection */}
      <Dialog open={Boolean(activeEval)} onClose={() => setActiveEval(null)} maxWidth="md" fullWidth>
        {activeEval && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              {activeEval.evaluatorId ? 'Reassign / Reschedule Evaluation' : 'Assign Technical Evaluator'} — {activeEval.candidateName}
            </DialogTitle>
            <DialogContent>
              <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {activeEval.appliedPosition} · {activeEval.department} ({activeEval.market})
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block', mt: 0.4 }}>
                  Required Skills: <strong>{activeEval.requiredSkills.join(', ')}</strong>
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.4 }}>
                  Instructions: {activeEval.instructions}
                </Typography>
              </Paper>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.15fr 1fr' }, gap: 2.5 }}>
                {/* Evaluator Selection with Workload & Availability */}
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                    1. Select Evaluator (Expertise & Workload)
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
                    <TextField
                      size="small"
                      placeholder="Filter by skill or name..."
                      value={skillSearch}
                      onChange={(e) => setSkillSearch(e.target.value)}
                      fullWidth
                    />
                    <TextField
                      select
                      size="small"
                      value={evalMarketFilter}
                      onChange={(e) => setEvalMarketFilter(e.target.value)}
                      sx={{ minWidth: 115 }}
                    >
                      <MenuItem value="All">All</MenuItem>
                      <MenuItem value="Domestic">Domestic</MenuItem>
                      <MenuItem value="US">US</MenuItem>
                      <MenuItem value="UK">UK</MenuItem>
                    </TextField>
                  </Box>

                  <Box sx={{ maxHeight: 270, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {candidateMatchedEvaluators.map((ev) => {
                      const selected = ev.id === selectedEvaluatorId;
                      const pct = Math.round((ev.currentLoad / ev.maxWeeklyLoad) * 100);
                      return (
                        <Box
                          key={ev.id}
                          onClick={() => setSelectedEvaluatorId(ev.id)}
                          sx={{
                            p: 1.4,
                            borderRadius: '8px',
                            border: `1.5px solid ${selected ? 'var(--color-primary)' : 'var(--color-border)'}`,
                            backgroundColor: selected ? 'var(--color-bg-hover)' : 'var(--color-bg-card)',
                            cursor: 'pointer',
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.3 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.name}</Typography>
                            <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                              {ev.currentLoad}/{ev.maxWeeklyLoad} load
                            </Typography>
                          </Box>
                          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 0.6 }}>
                            {ev.department} · {ev.market} · {ev.skills.slice(0, 3).join(', ')}
                          </Typography>
                          <LinearProgress variant="determinate" value={pct} sx={{ height: 4 }} />
                        </Box>
                      );
                    })}
                  </Box>
                </Box>

                {/* Date/Time & Conflict Detection */}
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                    2. Schedule Time Window
                  </Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
                    <TextField
                      label="Date"
                      type="date"
                      size="small"
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
                      <TextField
                        label="Start (UTC)"
                        type="time"
                        size="small"
                        value={schedStartTime}
                        onChange={(e) => setSchedStartTime(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                      <TextField
                        label="End (UTC)"
                        type="time"
                        size="small"
                        value={schedEndTime}
                        onChange={(e) => setSchedEndTime(e.target.value)}
                        slotProps={{ inputLabel: { shrink: true } }}
                      />
                    </Box>
                    <TextField
                      select
                      size="small"
                      label="Target Timezone"
                      value={schedTz}
                      onChange={(e) => setSchedTz(e.target.value)}
                    >
                      {ALL_TIMEZONES.map((tz) => (
                        <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                      ))}
                    </TextField>
                    <TextField
                      size="small"
                      label="External Meeting Bridge URL"
                      placeholder="https://meet.external-bridge.example/..."
                      value={meetingLink}
                      onChange={(e) => setMeetingLink(e.target.value)}
                    />
                  </Box>

                  {conflictStatus.conflict && (
                    <Alert
                      severity="error"
                      icon={<WarningAmberOutlinedIcon fontSize="small" />}
                      sx={{ mt: 2, borderRadius: '8px' }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
                        Scheduling Conflict Detected
                      </Typography>
                      <Typography variant="caption">{conflictStatus.reason}</Typography>
                    </Alert>
                  )}

                  {!conflictStatus.conflict && selectedEvalObj && (
                    <Box sx={{ mt: 2, p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-success-soft)', border: '1px solid var(--color-success-border)' }}>
                      <Typography variant="caption" sx={{ color: 'var(--color-success-text)', fontWeight: 700, display: 'block' }}>
                        No Conflicts — {selectedEvalObj.name} is clear
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'var(--color-text-primary)' }}>
                        {selectedEvalSlots.length} availability windows logged on calendar.
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            </DialogContent>
            <Divider />
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={() => setActiveEval(null)}>Cancel</Button>
              <Button
                variant="contained"
                disabled={conflictStatus.conflict || !selectedEvaluatorId}
                onClick={handleConfirmAssignment}
              >
                Confirm Assignment & Schedule
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Cancel Evaluation Modal */}
      <Dialog open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>
          Cancel Evaluation — {cancelTarget?.id}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 2 }}>
            Please specify a cancellation reason for <strong>{cancelTarget?.candidateName}</strong>. This is recorded in the audit log.
          </Typography>
          <TextField
            label="Cancellation Reason"
            multiline
            minRows={3}
            fullWidth
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCancelTarget(null)}>Keep Evaluation</Button>
          <Button variant="contained" color="error" onClick={handleConfirmCancel}>
            Cancel Evaluation
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

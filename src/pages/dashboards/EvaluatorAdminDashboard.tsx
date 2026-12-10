import React from 'react';
import { Alert, Box, Button, Paper, Typography } from '@mui/material';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';

export const EvaluatorAdminDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { evaluators, evaluations, feedbacks, updateEvaluatorTimesheetAccess } = useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Enforce Technical Evaluator Admin scope restriction by assigned departments, clients, and markets
  const scopedEvaluators = evaluators.filter(
    (e) =>
      !currentUser ||
      (currentUser.assignedDepartments.includes(e.department) &&
        currentUser.assignedMarkets.includes(e.market))
  );

  const scopedEvaluations = evaluations.filter(
    (ev) =>
      !currentUser ||
      (currentUser.assignedDepartments.includes(ev.department) &&
        currentUser.assignedMarkets.includes(ev.market) &&
        currentUser.assignedClients.includes(ev.clientName))
  );

  const scopedFeedbacks = feedbacks.filter(
    (f) =>
      !currentUser ||
      (currentUser.assignedDepartments.includes(f.department) &&
        currentUser.assignedMarkets.includes(f.market))
  );

  const availableEvaluators = scopedEvaluators.filter((e) => e.availableToday).length;
  const pendingRequests = scopedEvaluations.filter((e) =>
    ['Evaluation Requested', 'Pending Assignment'].includes(e.status)
  ).length;
  const assignedEvals = scopedEvaluations.filter((e) => e.status === 'Assigned').length;
  const upcomingEvals = scopedEvaluations.filter((e) => e.status === 'Scheduled').length;
  const pendingFeedback = scopedEvaluations.filter((e) => e.status === 'Awaiting Feedback').length;
  const pendingApprovals = scopedFeedbacks.filter((f) =>
    ['Feedback Submitted', 'Under Review'].includes(f.status)
  ).length;
  const completedEvals = scopedEvaluations.filter((e) =>
    ['Approved', 'Report Generated', 'Completed'].includes(e.status)
  ).length;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Technical Evaluator Admin Portal
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Assign evaluators, prevent booking overlaps, and oversee feedback quality
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/evaluators')}>
            Manage Evaluators ({scopedEvaluators.length})
          </Button>
          <Button variant="outlined" onClick={() => navigate('/feedback-review')}>
            Review Feedback ({pendingApprovals})
          </Button>
          <Button variant="contained" onClick={() => navigate('/assignments')}>
            Assign Evaluators ({pendingRequests})
          </Button>
        </Box>
      </Box>

      {currentUser && (
        <Alert
          severity="info"
          sx={{
            mb: 3,
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            background: 'var(--color-primary-soft-bg)',
            color: 'var(--color-text-primary)',
            '& .MuiAlert-icon': { color: 'var(--color-primary)' },
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
            Active Admin Scope Restriction
          </Typography>
          <Typography variant="caption">
            Markets: <strong>{currentUser.assignedMarkets.join(', ')}</strong> · Departments:{' '}
            <strong>{currentUser.assignedDepartments.join(', ')}</strong> · Clients:{' '}
            <strong>{currentUser.assignedClients.join(', ')}</strong>
          </Typography>
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard label="Assigned Evaluators" value={scopedEvaluators.length} icon={<SupervisorAccountOutlinedIcon fontSize="small" />} onClick={() => navigate('/evaluators')} />
        <StatCard label="Available Evaluators" value={availableEvaluators} icon={<EventAvailableOutlinedIcon fontSize="small" />} accentTone="success" onClick={() => navigate('/availability')} />
        <StatCard label="Pending Requests" value={pendingRequests} icon={<PlaylistAddCheckOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/assignments')} />
        <StatCard label="Assigned Evaluations" value={assignedEvals} icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />} />
        <StatCard label="Upcoming Evaluations" value={upcomingEvals} icon={<CalendarMonthOutlinedIcon fontSize="small" />} onClick={() => navigate('/calendar')} />
        <StatCard label="Pending Feedback" value={pendingFeedback} icon={<PendingActionsOutlinedIcon fontSize="small" />} accentTone="pending" />
        <StatCard label="Pending Approvals" value={pendingApprovals} icon={<RateReviewOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/feedback-review')} />
        <StatCard label="Completed Evaluations" value={completedEvals} icon={<CheckCircleOutlineIcon fontSize="small" />} accentTone="success" />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Incoming Requests Requiring Assignment
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {scopedEvaluations
              .filter((e) => ['Evaluation Requested', 'Pending Assignment'].includes(e.status))
              .map((ev) => (
                <Box
                  key={ev.id}
                  sx={{
                    p: 1.5,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    backgroundColor: 'var(--color-bg-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {ev.appliedPosition} · {ev.department} · {ev.market}
                    </Typography>
                  </Box>
                  <Button size="small" variant="contained" onClick={() => navigate('/assignments')}>
                    Assign
                  </Button>
                </Box>
              ))}
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Feedback Queue for Approval
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {scopedFeedbacks
              .filter((f) => ['Feedback Submitted', 'Under Review', 'Correction Required'].includes(f.status))
              .map((fb) => (
                <Box
                  key={fb.id}
                  onClick={() => navigate('/feedback-review')}
                  sx={{
                    p: 1.5,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    cursor: 'pointer',
                    '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{fb.candidateName}</Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      Evaluator: {fb.evaluatorName} · Version {fb.currentVersion}
                    </Typography>
                  </Box>
                  <StatusBadge status={fb.status} />
                </Box>
              ))}
          </Box>
        </Paper>
      </Box>

      {/* Evaluator Timesheet Read / Write Access Control */}
      <Paper sx={{ p: 2.5, mt: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Evaluator Timesheet Access Permissions
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              Grant Read-Only or Read & Write permission per evaluator. Only evaluators with Write access can modify their timesheet slots.
            </Typography>
          </Box>
          <Button size="small" variant="outlined" onClick={() => navigate('/evaluators')}>
            All Evaluators
          </Button>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.25 }}>
          {scopedEvaluators.map((ev) => (
            <Box
              key={ev.id}
              sx={{
                p: 1.5,
                borderRadius: '8px',
                border: '1px solid var(--color-border-subtle)',
                backgroundColor: 'var(--color-bg-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.25,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {ev.name}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  {ev.department} · {ev.market} ·{' '}
                  <strong style={{ color: ev.timesheetAccess === 'write' ? 'var(--color-success-text)' : 'var(--color-text-secondary)' }}>
                    {ev.timesheetAccess === 'write' ? 'Write Enabled' : 'Read-Only'}
                  </strong>
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box
                  sx={{
                    display: 'inline-flex',
                    p: 0.3,
                    borderRadius: '7px',
                    border: '1px solid var(--color-border)',
                    backgroundColor: 'var(--color-bg-card)',
                    gap: 0.35,
                  }}
                >
                  {(['read', 'write'] as const).map((perm) => {
                    const active = ev.timesheetAccess === perm;
                    return (
                      <Button
                        key={perm}
                        size="small"
                        onClick={() => {
                          if (ev.timesheetAccess === perm) return;
                          updateEvaluatorTimesheetAccess(ev.id, perm);
                          showToast(
                            `${ev.name}: timesheet set to ${perm === 'write' ? 'Read & Write' : 'Read-Only'}`,
                            perm === 'write' ? 'success' : 'info'
                          );
                        }}
                        sx={{
                          minWidth: 52,
                          px: 1,
                          py: 0.25,
                          fontSize: '0.72rem',
                          fontWeight: active ? 700 : 500,
                          borderRadius: '5px',
                          whiteSpace: 'nowrap',
                          color: active ? '#FFFFFF' : 'var(--color-text-secondary)',
                          background: active
                            ? perm === 'write'
                              ? 'var(--color-success)'
                              : 'var(--color-primary-gloss)'
                            : 'transparent',
                          '&:hover': {
                            background: active
                              ? perm === 'write'
                                ? 'var(--color-success)'
                                : 'var(--color-primary-gloss)'
                              : 'var(--color-bg-hover)',
                          },
                        }}
                      >
                        {perm === 'read' ? 'Read' : 'Write'}
                      </Button>
                    );
                  })}
                </Box>
                <Button size="small" variant="text" onClick={() => navigate(`/availability?evaluatorId=${ev.id}`)}>
                  Timesheet
                </Button>
              </Box>
            </Box>
          ))}
        </Box>
      </Paper>
    </PageTransition>
  );
};

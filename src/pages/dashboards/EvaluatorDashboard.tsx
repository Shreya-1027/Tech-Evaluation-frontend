import React from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import TodayOutlinedIcon from '@mui/icons-material/TodayOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { formatDateTime } from '../../utils/formatters';

export const EvaluatorDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { evaluations, evaluators, availabilitySlots } = useAppState();
  const navigate = useNavigate();

  const myProfile = evaluators.find((e) => e.userId === currentUser?.id) || evaluators[0];
  const myEvals = evaluations.filter((e) => e.evaluatorId === myProfile.id);
  const todaysEvals = myEvals.filter((e) => e.scheduledStart?.startsWith('2026-12-09'));
  const upcomingEvals = myEvals.filter((e) => e.status === 'Scheduled');
  const completedEvals = myEvals.filter((e) =>
    ['Feedback Submitted', 'Under Review', 'Approved', 'Report Generated', 'Completed'].includes(e.status)
  );
  const pendingFeedback = myEvals.filter((e) =>
    ['Awaiting Feedback', 'Correction Required'].includes(e.status)
  );
  const mySlots = availabilitySlots.filter((s) => s.evaluatorId === myProfile.id && s.type === 'available');

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Portal — {myProfile.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {myProfile.department} · {myProfile.market} ({myProfile.timezone}) · Timesheet Access:{' '}
            <strong style={{ color: myProfile.timesheetAccess === 'write' ? 'var(--color-success-text)' : 'var(--color-text-secondary)' }}>
              {myProfile.timesheetAccess === 'write' ? 'Read & Write' : 'Read-Only'}
            </strong>
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/availability')}>
            {myProfile.timesheetAccess === 'write' ? 'Edit My Timesheet' : 'View My Timesheet (Read-Only)'}
          </Button>
          <Button variant="contained" onClick={() => navigate('/submit-feedback')}>
            Submit Feedback
          </Button>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(6, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard label="Assigned Evaluations" value={myEvals.length} icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />} onClick={() => navigate('/my-evaluations')} />
        <StatCard label="Today's Evaluations" value={todaysEvals.length} icon={<TodayOutlinedIcon fontSize="small" />} />
        <StatCard label="Upcoming" value={upcomingEvals.length} icon={<CalendarMonthOutlinedIcon fontSize="small" />} onClick={() => navigate('/calendar')} />
        <StatCard label="Completed" value={completedEvals.length} icon={<CheckCircleOutlineIcon fontSize="small" />} accentTone="success" />
        <StatCard label="Pending Feedback" value={pendingFeedback.length} icon={<RateReviewOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/submit-feedback')} />
        <StatCard label="Open Slots" value={mySlots.length} helper={`${myProfile.currentLoad}/${myProfile.maxWeeklyLoad} weekly load`} icon={<EventAvailableOutlinedIcon fontSize="small" />} onClick={() => navigate('/availability')} />
      </Box>

      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
          Assigned & Upcoming Sessions
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {myEvals.map((ev) => (
            <Box
              key={ev.id}
              sx={{
                p: 1.75,
                borderRadius: '8px',
                border: '1px solid var(--color-border-subtle)',
                backgroundColor: 'var(--color-bg-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 1.5,
              }}
            >
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {ev.candidateName} — {ev.appliedPosition}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                  {ev.clientName} · Skills: {ev.requiredSkills.join(', ')}
                </Typography>
                <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                  {ev.scheduledStart ? formatDateTime(ev.scheduledStart, myProfile.timezone) : 'Awaiting Slot'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <StatusBadge status={ev.status} />
                <Button size="small" variant="outlined" onClick={() => navigate(`/my-evaluations?id=${ev.id}`)}>
                  Details
                </Button>
                {['Scheduled', 'Awaiting Feedback', 'Correction Required'].includes(ev.status) && (
                  <Button size="small" variant="contained" onClick={() => navigate(`/submit-feedback?evalId=${ev.id}`)}>
                    Feedback
                  </Button>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      </Paper>
    </PageTransition>
  );
};

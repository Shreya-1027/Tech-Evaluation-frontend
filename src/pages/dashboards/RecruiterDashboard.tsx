import React from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import HourglassTopOutlinedIcon from '@mui/icons-material/HourglassTopOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import AddIcon from '@mui/icons-material/Add';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { ActivityTimeline } from '../../components/ActivityTimeline';
import { formatDateTime } from '../../utils/formatters';

export const RecruiterDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const { candidates, evaluations, reports, auditLogs } = useAppState();
  const navigate = useNavigate();

  const myCandidates = candidates.filter(
    (c) => !currentUser || c.recruiterId === currentUser.id || currentUser.assignedMarkets.includes(c.market)
  );
  const awaitingEval = myCandidates.filter((c) =>
    ['Draft', 'Evaluation Requested', 'Pending Assignment', 'Assigned'].includes(c.evaluationStatus)
  );
  const upcomingEvals = evaluations.filter((e) => e.status === 'Scheduled');
  const completedEvals = myCandidates.filter((c) =>
    ['Approved', 'Report Generated', 'Completed'].includes(c.evaluationStatus)
  );
  const pendingReports = myCandidates.filter((c) => c.evaluationStatus === 'Approved').length +
    reports.filter((r) => r.status === 'Processing' || r.status === 'Queued').length;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Recruiter Workspace
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Track candidate evaluation progress, request interviews, and download approved client reports
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/availability')}>
            Check Evaluator Availability
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/candidates')}>
            Add Candidate
          </Button>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard
          label="Total Assigned Candidates"
          value={myCandidates.length}
          helper="Active recruitment pipeline"
          icon={<BadgeOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/candidates')}
        />
        <StatCard
          label="Awaiting Evaluation"
          value={awaitingEval.length}
          helper="Requested or pending schedule"
          icon={<HourglassTopOutlinedIcon fontSize="small" />}
          accentTone="pending"
          onClick={() => navigate('/evaluation-requests')}
        />
        <StatCard
          label="Upcoming Evaluations"
          value={upcomingEvals.length}
          helper="Scheduled sessions"
          icon={<CalendarMonthOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/calendar')}
        />
        <StatCard
          label="Completed Evaluations"
          value={completedEvals.length}
          helper="Feedback approved"
          icon={<CheckCircleOutlineIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Pending Reports"
          value={pendingReports}
          helper="Awaiting final PDF output"
          icon={<AssessmentOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/reports')}
        />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.4fr 1fr' }, gap: 2.5 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Upcoming Candidate Evaluations
            </Typography>
            <Button size="small" onClick={() => navigate('/calendar')}>
              Open Calendar
            </Button>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {upcomingEvals.slice(0, 6).map((ev) => (
              <Box
                key={ev.id}
                onClick={() => navigate(`/candidates/${ev.candidateId}`)}
                sx={{
                  p: 1.5,
                  borderRadius: '8px',
                  border: '1px solid var(--color-border-subtle)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 1,
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'var(--color-secondary)' },
                }}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                    {ev.appliedPosition} · {ev.clientName} · Evaluator: {ev.evaluatorName}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <StatusBadge status={ev.status} />
                  <Typography variant="caption" className="font-mono-tabular" sx={{ display: 'block', color: 'var(--color-primary)', mt: 0.4 }}>
                    {formatDateTime(ev.scheduledStart, ev.timezone)}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Recent Activities
          </Typography>
          <ActivityTimeline
            items={auditLogs.slice(0, 5).map((l) => ({
              id: l.id,
              title: l.action,
              subtitle: l.details,
              actor: l.userName,
              timestamp: l.timestamp,
              tone: 'forest',
            }))}
          />
        </Paper>
      </Box>
    </PageTransition>
  );
};

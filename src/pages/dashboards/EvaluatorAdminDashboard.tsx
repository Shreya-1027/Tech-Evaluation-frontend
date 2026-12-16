import React, { useCallback, useEffect, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import { Box, Button, Chip, Paper, Typography } from '@mui/material';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import VideoCameraFrontOutlinedIcon from '@mui/icons-material/VideoCameraFrontOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import { useNavigate } from 'react-router-dom';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { useToast } from '../../context/ToastContext';
import { adminApi, candidatesApi, feedbackApi, interviewsApi } from '../../services/apiClient';
import { CandidateDto, InterviewDto } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const EvaluatorAdminDashboard: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [metrics, setMetrics] = useState<{
    evaluatorOverview: Record<string, number>;
    interviewOverview: Record<string, number>;
    matchingOverview: Record<string, number>;
    calendarOverview: Record<string, number>;
  } | null>(null);
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [feedbackRecords, setFeedbackRecords] = useState<Array<Record<string, unknown>>>([]);
  const [sheetRecords, setSheetRecords] = useState<Array<Record<string, unknown>>>([]);

  const loadDashboard = useCallback(async () => {
    try {
      const [dashRes, candRes, intRes, feedbackRes, sheetRes] = await Promise.all([
        adminApi.getDashboard(),
        candidatesApi.list(),
        interviewsApi.list(),
        feedbackApi.list(),
        feedbackApi.listSheets(),
      ]);
      setMetrics(dashRes);
      setCandidates(candRes.candidates);
      setInterviews(intRes.interviews);
      setFeedbackRecords(feedbackRes.feedback);
      setSheetRecords(sheetRes.sheets);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load dashboard', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const ev = metrics?.evaluatorOverview || {};
  const iv = metrics?.interviewOverview || {};
  const mt = metrics?.matchingOverview || {};
  const cal = metrics?.calendarOverview || {};

  const awaitingCandidates = candidates.filter((c) =>
    ['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(c.evaluationStatus)
  );
  const upcomingInterviews = interviews.filter((i) =>
    ['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(i.status)
  );
  const rejectedCandidates = candidates.filter((candidate) => /reject/i.test(candidate.evaluationStatus)).length;
  const pendingFeedback = feedbackRecords.filter((record) => record.status !== 'Approved').length;
  const pendingApprovals = sheetRecords.filter((record) => !['Approved', 'Correction Required', 'Additional Information Requested'].includes(String(record.reportStatus || 'Submitted'))).length;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Technical Evaluator Admin Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Centralized evaluator capacity, intelligent matching, buffer-protected schedules, and interview progress
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/calendar')}>
            All Evaluator Calendars
          </Button>
          <Button variant="outlined" onClick={() => navigate('/evaluators')}>
            Manage Evaluators ({ev.totalEvaluators ?? 0})
          </Button>
          <Button variant="contained" startIcon={<AutoAwesomeOutlinedIcon />} onClick={() => navigate('/matching')}>
            Evaluator Matching ({mt.awaitingAssignment ?? 0})
          </Button>
        </Box>
      </Box>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 2, mb: 3 }}>
        <StatCard label="Total Candidates" value={candidates.length} icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />} onClick={() => navigate('/candidates')} />
        <StatCard label="Pending Assignments" value={awaitingCandidates.length} icon={<AutoAwesomeOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/matching')} />
        <StatCard label="Scheduled Interviews" value={upcomingInterviews.filter((item) => ['Scheduled', 'Upcoming', 'Rescheduled'].includes(item.status)).length} icon={<CalendarMonthOutlinedIcon fontSize="small" />} onClick={() => navigate('/calendar')} />
        <StatCard label="Rejected Candidates" value={rejectedCandidates} icon={<CancelOutlinedIcon fontSize="small" />} accentTone="error" onClick={() => navigate('/candidates')} />
        <StatCard label="Pending Feedback" value={pendingFeedback + pendingApprovals} icon={<CheckCircleOutlineIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/feedback-review')} />
      </Box>
      {/* Section 12.1: Evaluator Overview */}
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25, color: 'var(--color-text-secondary)' }}>
        Evaluator Overview
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 2, mb: 3 }}>
        <StatCard label="Total Evaluators" value={ev.totalEvaluators ?? 0} icon={<SupervisorAccountOutlinedIcon fontSize="small" />} onClick={() => navigate('/evaluators')} />
        <StatCard label="Available Evaluators" value={ev.availableEvaluators ?? 0} icon={<EventAvailableOutlinedIcon fontSize="small" />} accentTone="success" onClick={() => navigate('/availability')} />
        <StatCard label="Unavailable Evaluators" value={ev.unavailableEvaluators ?? 0} icon={<PersonOffOutlinedIcon fontSize="small" />} accentTone="error" />
        <StatCard label="Currently Interviewing" value={ev.currentlyInterviewing ?? 0} icon={<VideoCameraFrontOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/calendar')} />
        <StatCard label="With Upcoming Interviews" value={ev.evaluatorsWithUpcoming ?? 0} icon={<CalendarMonthOutlinedIcon fontSize="small" />} onClick={() => navigate('/calendar')} />
      </Box>

      {/* Section 12.2: Interview Overview */}
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25, color: 'var(--color-text-secondary)' }}>
        Interview Overview
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(6, 1fr)' }, gap: 2, mb: 3 }}>
        <StatCard label="Total Scheduled" value={iv.totalScheduled ?? 0} icon={<CalendarMonthOutlinedIcon fontSize="small" />} onClick={() => navigate('/calendar')} />
        <StatCard label="Today's Interviews" value={iv.todaysInterviews ?? 0} icon={<VideoCameraFrontOutlinedIcon fontSize="small" />} />
        <StatCard label="Upcoming" value={iv.upcomingInterviews ?? 0} icon={<EventAvailableOutlinedIcon fontSize="small" />} />
        <StatCard label="Completed" value={iv.completedInterviews ?? 0} icon={<CheckCircleOutlineIcon fontSize="small" />} accentTone="success" />
        <StatCard label="Cancelled" value={iv.cancelledInterviews ?? 0} icon={<CancelOutlinedIcon fontSize="small" />} accentTone="error" />
        <StatCard label="Requiring Assignment" value={iv.requiringAssignment ?? 0} icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/matching')} />
      </Box>

      {/* Section 12.3 & 12.4: Matching & Calendar Overview */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2.5, mb: 3 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Matching Overview
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5 }}>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Awaiting Assignment</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{mt.awaitingAssignment ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Candidates w/ Matches</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{mt.recommendedCount ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Successfully Assigned</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{mt.successfullyAssigned ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Without Match Yet</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{mt.withoutMatchingEvaluators ?? 0}</Typography>
            </Box>
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Calendar Overview
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5 }}>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Available Windows</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{cal.availableSlots ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Occupied Interview Slots</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{cal.occupiedSlots ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Reserved Buffer Periods</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{cal.bufferPeriods ?? 0}</Typography>
            </Box>
            <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)' }}>
              <Typography variant="caption" color="text.secondary">Unavailable / Leave Blocks</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700 }}>{cal.unavailableBlocks ?? 0}</Typography>
            </Box>
          </Box>
        </Paper>
      </Box>

      {/* Queues */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Candidates Awaiting Evaluator Assignment
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {awaitingCandidates.length === 0 ? (
              <Typography variant="body2" color="text.secondary">All candidates currently have evaluator assignments.</Typography>
            ) : (
              awaitingCandidates.map((c) => (
                <Box
                  key={c.id}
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
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{c.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {c.appliedPosition} · <strong><ClientName name={c.clientName} /></strong> · {c.primarySkills.join(', ')}
                    </Typography>
                  </Box>
                  <Button size="small" variant="contained" onClick={() => navigate(`/matching?candidateId=${c.id}`)}>
                    Recommend
                  </Button>
                </Box>
              ))
            )}
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Scheduled & In-Progress Interviews
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {upcomingInterviews.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No upcoming interviews scheduled.</Typography>
            ) : (
              upcomingInterviews.map((item) => (
                <Box
                  key={item.id}
                  onClick={() => navigate('/calendar')}
                  sx={{
                    p: 1.5,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1.5,
                    cursor: 'pointer',
                    '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.candidateName}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      Evaluator: <strong>{item.evaluatorName || 'TBD'}</strong> · Client: <strong><ClientName name={item.clientName} /></strong>
                    </Typography>
                    <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)' }}>
                      {item.scheduledStart ? formatDateTime(item.scheduledStart, item.timezone) : 'TBD'} · {item.meetingPlatform}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip size="small" label={item.meetingPlatform || 'TBD'} variant="outlined" />
                    <StatusBadge status={item.status} />
                  </Box>
                </Box>
              ))
            )}
          </Box>
        </Paper>
      </Box>

    </PageTransition>
  );
};

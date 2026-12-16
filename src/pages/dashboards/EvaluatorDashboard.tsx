import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import { Box, Button, Paper, Typography } from '@mui/material';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, InterviewDto } from '../../types';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';

export const EvaluatorDashboard: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<EvaluatorProfileDto | null>(null);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [evRes, intRes] = await Promise.all([
        evaluatorId ? evaluatorsApi.get(evaluatorId) : evaluatorsApi.list().then((r) => ({ evaluator: r.evaluators[0] })),
        interviewsApi.list(),
      ]);
      setProfile(evRes.evaluator || null);
      setInterviews(intRes.interviews);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluator dashboard', 'error');
    }
  }, [evaluatorId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const evalTz = profile?.timezone || currentUser?.timezone || 'Asia/Kolkata';

  const filteredInterviews = useMemo(() => {
    return interviews.filter((ev) => {
      if (!appliedFromDate && !appliedToDate) return true;
      const dateKey = getLocalDateKey(ev.scheduledStart || ev.requestedAt, ev.timezone || evalTz);
      if (!dateKey) return false;
      if (appliedFromDate && dateKey < appliedFromDate) return false;
      if (appliedToDate && dateKey > appliedToDate) return false;
      return true;
    });
  }, [interviews, appliedFromDate, appliedToDate, evalTz]);

  const upcomingInterviews = useMemo(
    () => filteredInterviews.filter((i) => ['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(i.status)),
    [filteredInterviews]
  );

  const completedInterviews = useMemo(
    () => filteredInterviews.filter((i) => i.status === 'Completed'),
    [filteredInterviews]
  );

  const openSlotsCount =
    profile?.slots.filter((s) => {
      if (s.slotType !== 'available') return false;
      if (!appliedFromDate && !appliedToDate) return true;
      const dateKey = getLocalDateKey(s.start, s.timezone || evalTz);
      if (!dateKey) return false;
      if (appliedFromDate && dateKey < appliedFromDate) return false;
      if (appliedToDate && dateKey > appliedToDate) return false;
      return true;
    }).length ?? 0;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {profile
              ? `${profile.name} · ${profile.employeeId} · ${profile.department} · ${profile.timezone} · Status: ${profile.availabilityStatus}`
              : 'Manage your profile, availability, and interviews'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 1.5 }}>
          <DateRangeFilter
            autoApply
            label="Interview Date"
            clearIcon={<SyncOutlinedIcon fontSize="small" />}
            clearTooltip="Reset Date Filter"
            appliedFrom={appliedFromDate}
            appliedTo={appliedToDate}
            onApply={(from, to) => {
              setAppliedFromDate(from);
              setAppliedToDate(to);
            }}
            onClear={() => {
              setAppliedFromDate('');
              setAppliedToDate('');
            }}
          />
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
        <StatCard
          label="Total Interviews"
          value={filteredInterviews.length}
          icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/my-evaluations')}
        />
        <StatCard
          label="Pending Interviews"
          value={upcomingInterviews.length}
          icon={<CalendarMonthOutlinedIcon fontSize="small" />}
          accentTone="pending"
          onClick={() => navigate('/my-evaluations?tab=pending')}
        />
        <StatCard
          label="Completed Interviews"
          value={completedInterviews.length}
          icon={<CheckCircleOutlineIcon fontSize="small" />}
          accentTone="success"
          onClick={() => navigate('/my-evaluations?tab=completed')}
        />
        <StatCard
          label="Open Slots"
          value={openSlotsCount}
          icon={<EventAvailableOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/calendar')}
        />
      </Box>

      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
          Assigned Technical Interviews
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {filteredInterviews.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No interviews assigned in the selected date range.
            </Typography>
          ) : (
            filteredInterviews.map((ev) => (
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
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Client: <strong><ClientName name={ev.clientName} /></strong> · Skills: {ev.requiredSkills.join(', ')}
                  </Typography>
                  <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {ev.scheduledStart ? formatDateTime(ev.scheduledStart, profile?.timezone || ev.timezone) : 'Awaiting Slot'}
                    {ev.meetingPlatform ? ` · ${ev.meetingPlatform}` : ''}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <StatusBadge status={ev.status} />
                  <Button size="small" variant="contained" onClick={() => navigate(`/my-evaluations?id=${ev.id}`)}>
                    Open Interview
                  </Button>
                </Box>
              </Box>
            ))
          )}
        </Box>
      </Paper>
    </PageTransition>
  );
};

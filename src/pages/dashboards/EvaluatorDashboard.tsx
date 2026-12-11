import React, { useCallback, useEffect, useState } from 'react';
import { Box, Button, Chip, Paper, Typography } from '@mui/material';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import CodeOutlinedIcon from '@mui/icons-material/CodeOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import RecordVoiceOverOutlinedIcon from '@mui/icons-material/RecordVoiceOverOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi, interviewsApi, transcriptsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, InterviewDto, TranscriptBundleDto } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const EvaluatorDashboard: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<EvaluatorProfileDto | null>(null);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [transcripts, setTranscripts] = useState<TranscriptBundleDto[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [evRes, intRes, trRes] = await Promise.all([
        evaluatorId ? evaluatorsApi.get(evaluatorId) : evaluatorsApi.list().then((r) => ({ evaluator: r.evaluators[0] })),
        interviewsApi.list(),
        transcriptsApi.list(),
      ]);
      setProfile(evRes.evaluator || null);
      setInterviews(intRes.interviews);
      setTranscripts(trRes.transcripts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluator dashboard', 'error');
    }
  }, [evaluatorId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const upcomingCount = interviews.filter((i) => ['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(i.status)).length;
  const completedCount = interviews.filter((i) => i.status === 'Completed').length;
  const openSlotsCount = profile?.slots.filter((s) => s.slotType === 'available').length ?? 0;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Portal — {profile?.name || currentUser?.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {profile ? `${profile.employeeId} · ${profile.department} · ${profile.timezone} · Status: ${profile.availabilityStatus}` : 'Manage your skillsets, availability, and interviews'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/my-skillsets')}>
            My Skillsets ({profile?.skillsets.length ?? 0})
          </Button>
          <Button variant="outlined" onClick={() => navigate('/availability')}>
            My Availability
          </Button>
          <Button variant="contained" onClick={() => navigate('/calendar')}>
            My Daily Calendar
          </Button>
        </Box>
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(6, 1fr)' }, gap: 2, mb: 3 }}>
        <StatCard label="Assigned Interviews" value={interviews.length} icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />} onClick={() => navigate('/my-evaluations')} />
        <StatCard label="Upcoming / Active" value={upcomingCount} icon={<CalendarMonthOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/calendar')} />
        <StatCard label="Completed" value={completedCount} icon={<CheckCircleOutlineIcon fontSize="small" />} accentTone="success" />
        <StatCard label="Ranked Skillsets" value={profile?.skillsets.length ?? 0} icon={<CodeOutlinedIcon fontSize="small" />} onClick={() => navigate('/my-skillsets')} />
        <StatCard label="Open Slots" value={openSlotsCount} icon={<EventAvailableOutlinedIcon fontSize="small" />} onClick={() => navigate('/availability')} />
        <StatCard label="Transcripts" value={transcripts.length} icon={<RecordVoiceOverOutlinedIcon fontSize="small" />} onClick={() => navigate('/transcripts')} />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.3fr 1fr' }, gap: 2.5 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            My Assigned Technical Interviews
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {interviews.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No interviews assigned to you yet.</Typography>
            ) : (
              interviews.map((ev) => (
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
                      Client: <strong>{ev.clientName}</strong> · Skills: {ev.requiredSkills.join(', ')}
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

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              My Skillset Priority Ranking
            </Typography>
            <Button size="small" onClick={() => navigate('/my-skillsets')}>Edit</Button>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {!profile || profile.skillsets.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No skillsets configured yet.</Typography>
            ) : (
              profile.skillsets.map((s) => (
                <Box key={s.id} sx={{ p: 1.25, borderRadius: '8px', border: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>#{s.preferenceRank} {s.skillName}</Typography>
                    <Typography variant="caption" color="text.secondary">{s.expertiseLevel} · {s.isPrimary ? 'Primary' : 'Secondary'}</Typography>
                  </Box>
                  <Chip size="small" label={`${s.experienceYears} yrs`} />
                </Box>
              ))
            )}
          </Box>
        </Paper>
      </Box>
    </PageTransition>
  );
};

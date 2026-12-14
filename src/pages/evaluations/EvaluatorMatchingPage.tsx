import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  LinearProgress,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { candidatesApi, evaluatorsApi, interviewsApi, matchingApi } from '../../services/apiClient';
import {
  CandidateDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  MeetingPlatformType,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';

export const EvaluatorMatchingPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [allEvaluators, setAllEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(searchParams.get('candidateId') || '');
  const [candidateStatusFilter, setCandidateStatusFilter] = useState('All');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  const [schedDate, setSchedDate] = useState('2026-12-12');
  const [schedStartTime, setSchedStartTime] = useState('06:00');
  const [durationMins, setDurationMins] = useState(60);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [meetingPlatform, setMeetingPlatform] = useState<MeetingPlatformType>('Zoom');
  const [includeUnavailable, setIncludeUnavailable] = useState(false);

  const [weights, setWeights] = useState({ skillWeight: 40, experienceWeight: 25, preferenceWeight: 15, availabilityWeight: 20 });
  const [bufferMinutes, setBufferMinutes] = useState(15);
  const [recommendations, setRecommendations] = useState<EvaluatorRecommendationDto[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);

  // Assignment / Manual Override Dialog
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [chosenEvaluatorId, setChosenEvaluatorId] = useState('');
  const [chosenScore, setChosenScore] = useState<number | undefined>(undefined);
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [manualMeetingLink, setManualMeetingLink] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadBase = useCallback(async () => {
    try {
      const [cRes, eRes] = await Promise.all([candidatesApi.list(), evaluatorsApi.list()]);
      setCandidates(cRes.candidates);
      setAllEvaluators(eRes.evaluators);
      if (cRes.candidates.length > 0) {
        const paramId = searchParams.get('candidateId');
        const initial =
          (paramId && cRes.candidates.find((c) => c.id === paramId)) ||
          cRes.candidates.find((c) => ['Evaluation Requested', 'Pending Assignment', 'Draft'].includes(c.evaluationStatus)) ||
          cRes.candidates[0];
        setSelectedCandidateId(initial.id);
        setDurationMins(initial.interviewDurationMins || 60);
        if (initial.preferredDate) setSchedDate(initial.preferredDate);
        if (initial.preferredTime) setSchedStartTime(initial.preferredTime);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load candidates for matching', 'error');
    }
  }, [searchParams, showToast]);

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const activeCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );

  const filteredCandidates = useMemo(
    () =>
      candidates.filter((candidate) =>
        (candidateStatusFilter === 'All' || candidate.evaluationStatus === candidateStatusFilter) &&
        (!appliedFromDate || candidate.createdDate.slice(0, 10) >= appliedFromDate) &&
        (!appliedToDate || candidate.createdDate.slice(0, 10) <= appliedToDate)
      ),
    [candidates, candidateStatusFilter, appliedFromDate, appliedToDate]
  );

  useEffect(() => {
    if (filteredCandidates.length === 0) {
      setSelectedCandidateId('');
      return;
    }
    if (!filteredCandidates.some((candidate) => candidate.id === selectedCandidateId)) {
      setSelectedCandidateId(filteredCandidates[0].id);
    }
  }, [filteredCandidates, selectedCandidateId]);

  const slotStartIso = useMemo(() => `${schedDate}T${schedStartTime}:00.000Z`, [schedDate, schedStartTime]);
  const slotEndIso = useMemo(() => {
    const startMs = new Date(slotStartIso).getTime();
    if (Number.isNaN(startMs)) return slotStartIso;
    return new Date(startMs + durationMins * 60000).toISOString();
  }, [slotStartIso, durationMins]);

  const fetchRecommendations = useCallback(async () => {
    if (!selectedCandidateId) return;
    setLoadingRecs(true);
    try {
      const res = await matchingApi.getRecommendations(selectedCandidateId, {
        startIso: slotStartIso,
        endIso: slotEndIso,
        durationMins,
        includeUnavailable,
        interviewId: activeCandidate?.interviewId || undefined,
      });
      setRecommendations(res.recommendations);
      setWeights(res.weights);
      setBufferMinutes(res.bufferMinutes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Matching engine error', 'error');
    } finally {
      setLoadingRecs(false);
    }
  }, [selectedCandidateId, slotStartIso, slotEndIso, durationMins, includeUnavailable, activeCandidate?.interviewId, showToast]);

  useEffect(() => {
    void fetchRecommendations();
  }, [fetchRecommendations]);

  const topRecommendation = recommendations.find((r) => r.isEligible) || null;

  const openAssignDialog = (rec: EvaluatorRecommendationDto | null, manualOverride = false) => {
    const evalId = rec?.evaluatorId || topRecommendation?.evaluatorId || allEvaluators[0]?.id || '';
    const isTop = topRecommendation && evalId === topRecommendation.evaluatorId;
    setChosenEvaluatorId(evalId);
    setChosenScore(rec?.totalScore);
    setIsManualOverride(manualOverride || !isTop);
    setOverrideReason(manualOverride ? 'Admin manual selection override' : !isTop ? 'Selected alternative recommended evaluator' : '');
    setManualMeetingLink('');
    setAssignModalOpen(true);
  };

  const handleConfirmAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCandidate?.interviewId) {
      showToast('Candidate does not have an active interview request yet.', 'error');
      return;
    }
    if (isManualOverride && !overrideReason.trim()) {
      showToast('Please provide an audit reason for manual assignment override.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await interviewsApi.assignAndSchedule(activeCandidate.interviewId, {
        evaluatorId: chosenEvaluatorId,
        startIso: slotStartIso,
        endIso: slotEndIso,
        timezone,
        meetingPlatform,
        manualMeetingLink: manualMeetingLink.trim() || undefined,
        isManualOverride,
        overrideReason: overrideReason.trim() || undefined,
        recommendationScore: chosenScore,
      });
      const providerStatus = (res.meetingIntegration as { providerStatus?: string } | undefined)?.providerStatus;
      if (providerStatus === 'Not Configured') {
        showToast(
          `Assigned & scheduled ${activeCandidate.name}. Note: ${meetingPlatform} OAuth credentials are not configured — add a manual link in Interview Management if needed.`,
          'info'
        );
      } else {
        showToast(`Assigned & scheduled ${activeCandidate.name} via ${meetingPlatform}`, 'success');
      }
      setAssignModalOpen(false);
      await loadBase();
      await fetchRecommendations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment conflict detected', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Recommendation & Assignment
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Weighted matching across technical skillsets ({weights.skillWeight}%), per-skill experience ({weights.experienceWeight}%), preference rank ({weights.preferenceWeight}%), and availability ({weights.availabilityWeight}%) with {bufferMinutes}-minute buffer enforcement
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => openAssignDialog(null, true)} disabled={!activeCandidate?.interviewId}>
            Manual Evaluator Override
          </Button>
          <Button
            variant="contained"
            startIcon={<AutoAwesomeOutlinedIcon />}
            disabled={!topRecommendation || !activeCandidate?.interviewId}
            onClick={() => openAssignDialog(topRecommendation, false)}
          >
            Assign Top Match ({topRecommendation ? `${topRecommendation.totalScore}%` : '—'})
          </Button>
        </Box>
      </Box>

      {/* Candidate & Target Slot Controls */}
      <Paper sx={{ p: 2.25, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '0.9fr 1.6fr 1fr 0.8fr 0.8fr 1fr 1fr' }, gap: 1.5, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Candidate Status"
            value={candidateStatusFilter}
            onChange={(e) => setCandidateStatusFilter(e.target.value)}
            sx={{ minWidth: 155 }}
          >
            <MenuItem value="All">All Candidates</MenuItem>
            <MenuItem value="Evaluation Requested">Evaluation Requested</MenuItem>
            <MenuItem value="Pending Assignment">Pending Assignment</MenuItem>
            <MenuItem value="Completed">Completed</MenuItem>
          </TextField>

          <TextField
            select
            size="small"
            label="Candidate"
            value={selectedCandidateId}
            slotProps={{
              select: {
                renderValue: (value: unknown) => {
                  const selected = candidates.find((c) => c.id === value);
                  if (!selected) return '';
                  return (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {selected.name} — {selected.clientName}
                      </Typography>
                      <StatusBadge status={selected.evaluationStatus} />
                    </Box>
                  );
                },
              },
            }}
            onChange={(e) => {
              const next = candidates.find((c) => c.id === e.target.value);
              setSelectedCandidateId(e.target.value);
              if (next) {
                setDurationMins(next.interviewDurationMins || 60);
                if (next.preferredDate) setSchedDate(next.preferredDate);
                if (next.preferredTime) setSchedStartTime(next.preferredTime);
              }
            }}
          >
            {filteredCandidates.map((c) => (
              <MenuItem
                key={c.id}
                value={c.id}
                sx={{
                  py: 0.9,
                  px: 1.25,
                  gap: 1,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                    {c.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                    {c.clientName}
                  </Typography>
                </Box>
                <StatusBadge status={c.evaluationStatus} />
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="Interview Date"
            type="date"
            size="small"
            slotProps={{ inputLabel: { shrink: true } }}
            value={schedDate}
            onChange={(e) => setSchedDate(e.target.value)}
          />

          <TextField
            label="Start Time (UTC)"
            type="time"
            size="small"
            value={schedStartTime}
            onChange={(e) => setSchedStartTime(e.target.value)}
          />

          <TextField
            select
            size="small"
            label="Duration"
            value={durationMins}
            onChange={(e) => setDurationMins(Number(e.target.value))}
          >
            {[30, 45, 60, 90, 120].map((d) => (
              <MenuItem key={d} value={d}>{d} mins</MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Meeting Platform"
            value={meetingPlatform}
            onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatformType)}
          >
            <MenuItem value="Zoom">Zoom</MenuItem>
            <MenuItem value="Microsoft Teams">Microsoft Teams</MenuItem>
            <MenuItem value="Google Meet">Google Meet</MenuItem>
          </TextField>

          <FormControlLabel
            control={<Switch size="small" checked={includeUnavailable} onChange={(e) => setIncludeUnavailable(e.target.checked)} />}
            label={<Typography variant="caption">Show Excluded</Typography>}
          />
        </Box>

        <Box sx={{ mt: 1.5 }}>
          <DateRangeFilter
            label="Evaluation Request / Candidate Date"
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

        {activeCandidate && (
          <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px solid var(--color-border-subtle)', display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                {activeCandidate.appliedPosition} · Client: <strong>{activeCandidate.clientName}</strong> · Required Exp: <strong>{activeCandidate.requiredExperienceYears} yrs</strong> ·
              </Typography>
              {activeCandidate.primarySkills.map((s) => (
                <Chip key={s} size="small" color="primary" label={`Primary: ${s}`} />
              ))}
              {activeCandidate.secondarySkills.map((s) => (
                <Chip key={s} size="small" variant="outlined" label={`Secondary: ${s}`} />
              ))}
            </Box>
            <StatusBadge status={activeCandidate.evaluationStatus} />
          </Box>
        )}
      </Paper>

      {loadingRecs && <LinearProgress sx={{ mb: 2 }} />}

      {!loadingRecs && recommendations.length === 0 ? (
        <Alert severity="warning" sx={{ borderRadius: '8px' }}>
          No eligible evaluators are available for the requested slot ({slotStartIso}) with {bufferMinutes}-minute buffer compliance. Try adjusting the date/time or toggle "Show Excluded" to inspect next available slots.
        </Alert>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {recommendations.map((rec, index) => (
            <Paper
              key={rec.evaluatorId}
              sx={{
                p: 2.5,
                borderRadius: '10px',
                border: index === 0 && rec.isEligible ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                opacity: rec.isEligible ? 1 : 0.72,
              }}
            >
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 1.5 }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    {index === 0 && rec.isEligible && (
                      <Chip size="small" color="primary" icon={<AutoAwesomeOutlinedIcon />} label="Top Recommendation" sx={{ fontWeight: 700 }} />
                    )}
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                      {rec.evaluatorName}
                    </Typography>
                    <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                      {rec.employeeId} · {rec.department} · {rec.timezone}
                    </Typography>
                    <StatusBadge status={rec.availabilityStatus} />
                  </Box>
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.75 }}>
                    {rec.reason}
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="h4" className="tabular-nums" sx={{ fontWeight: 800, color: rec.isEligible ? 'var(--color-primary)' : 'var(--color-text-secondary)', lineHeight: 1 }}>
                      {rec.totalScore}%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Match Score</Typography>
                  </Box>
                  <Button
                    variant={index === 0 && rec.isEligible ? 'contained' : 'outlined'}
                    disabled={!rec.isEligible || !activeCandidate?.interviewId}
                    onClick={() => openAssignDialog(rec, false)}
                  >
                    Assign & Schedule
                  </Button>
                </Box>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' }, gap: 2, pt: 1.5, borderTop: '1px solid var(--color-border-subtle)' }}>
                {[
                  { label: `Skill Match (${weights.skillWeight}%)`, val: rec.skillMatchScore },
                  { label: `Experience (${weights.experienceWeight}%)`, val: rec.experienceScore },
                  { label: `Preference (${weights.preferenceWeight}%)`, val: rec.preferenceScore },
                  { label: `Availability (${weights.availabilityWeight}%)`, val: rec.availabilityScore },
                ].map((m) => (
                  <Box key={m.label}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.4 }}>
                      <Typography variant="caption" color="text.secondary">{m.label}</Typography>
                      <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700 }}>{m.val}%</Typography>
                    </Box>
                    <LinearProgress variant="determinate" value={m.val} sx={{ height: 6, borderRadius: 3 }} />
                  </Box>
                ))}
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Next Available Slot</Typography>
                  <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {rec.nextAvailableSlot ? formatDateTime(rec.nextAvailableSlot, timezone) : 'None in next 7 days'}
                  </Typography>
                </Box>
              </Box>

              {rec.matchedSkills.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.5 }}>
                  {rec.matchedSkills.map((ms) => (
                    <Chip
                      key={ms.skillName}
                      size="small"
                      icon={<CheckCircleOutlineIcon />}
                      label={`${ms.skillName}: ${ms.evaluatorExperienceYears}y (${ms.expertiseLevel}, Rank #${ms.preferenceRank})`}
                      variant="outlined"
                    />
                  ))}
                  {rec.missingSkills.map((miss) => (
                    <Chip key={miss} size="small" icon={<WarningAmberOutlinedIcon />} label={`Missing: ${miss}`} color="warning" variant="outlined" />
                  ))}
                </Box>
              )}
            </Paper>
          ))}
        </Box>
      )}

      {/* Assign & Schedule Confirmation Dialog */}
      <Dialog open={assignModalOpen} onClose={() => setAssignModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleConfirmAssignment}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {isManualOverride ? 'Manual Evaluator Assignment Override' : 'Confirm Evaluator Assignment & Schedule'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {activeCandidate && (
              <Alert severity="info">
                Candidate: <strong>{activeCandidate.name}</strong> ({activeCandidate.clientName} · {activeCandidate.appliedPosition})
              </Alert>
            )}

            <TextField
              select
              label="Assigned Evaluator"
              value={chosenEvaluatorId}
              onChange={(e) => {
                setChosenEvaluatorId(e.target.value);
                if (!topRecommendation || e.target.value !== topRecommendation.evaluatorId) {
                  setIsManualOverride(true);
                }
              }}
              required
            >
              {allEvaluators.map((ev) => (
                <MenuItem key={ev.id} value={ev.id}>
                  {ev.name} ({ev.employeeId}) — {ev.availabilityStatus}
                </MenuItem>
              ))}
            </TextField>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                select
                label="Meeting Platform"
                value={meetingPlatform}
                onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatformType)}
              >
                <MenuItem value="Zoom">Zoom</MenuItem>
                <MenuItem value="Microsoft Teams">Microsoft Teams</MenuItem>
                <MenuItem value="Google Meet">Google Meet</MenuItem>
              </TextField>

              <TextField
                select
                label="Display Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
            </Box>

            <Typography variant="caption" color="text.secondary">
              Scheduled Window: <strong>{slotStartIso}</strong> to <strong>{slotEndIso}</strong> (+{bufferMinutes}m reserved buffer)
            </Typography>

            <Divider />

            <TextField
              label="Manual Meeting Link Fallback (Optional)"
              placeholder="https://zoom.us/j/... (only if OAuth API credentials are not configured)"
              value={manualMeetingLink}
              onChange={(e) => setManualMeetingLink(e.target.value)}
              helperText="Leave blank to provision via official Zoom / Microsoft Graph / Google Calendar OAuth API."
            />

            {isManualOverride && (
              <TextField
                label="Manual Override Audit Reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                required
                helperText="Recorded in Audit Logs and Interview Assignments."
              />
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAssignModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? 'Scheduling...' : 'Confirm Assignment & Schedule'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

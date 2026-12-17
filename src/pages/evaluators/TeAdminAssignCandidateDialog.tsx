import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { candidatesApi, evaluatorsApi, interviewsApi, matchingApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import {
  CandidateDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
} from '../../types';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';

const DURATION_PRESETS = [30, 45, 60, 90] as const;
const PENDING_STATUSES = ['Evaluation Requested', 'Pending Assignment', 'Draft'];
const DEFAULT_TZ = 'Asia/Kolkata';

function addMinutesIso(startIso: string, mins: number) {
  return new Date(Date.parse(startIso) + mins * 60_000).toISOString();
}

function zonedWallTimeToIso(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    guess += desired - represented;
  }
  return new Date(guess).toISOString();
}

function tomorrowLocalDate(timezone: string) {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
  return getLocalDateKey(tomorrow.toISOString(), timezone) || tomorrow.toISOString().slice(0, 10);
}

function clockFromIso(iso: string, timezone: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

interface TeAdminAssignCandidateDialogProps {
  open: boolean;
  selfEvaluatorId?: string | null;
  /** When set (e.g. from workload row), assignment targets this evaluator only. */
  lockedEvaluatorId?: string | null;
  lockedEvaluatorName?: string | null;
  lockedTimezone?: string | null;
  onClose: () => void;
  onAssigned: () => Promise<void> | void;
}

export const TeAdminAssignCandidateDialog: React.FC<TeAdminAssignCandidateDialogProps> = ({
  open,
  selfEvaluatorId = null,
  lockedEvaluatorId = null,
  lockedEvaluatorName = null,
  lockedTimezone = null,
  onClose,
  onAssigned,
}) => {
  const { showToast } = useToast();
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidateQuery, setCandidateQuery] = useState('');
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState('');
  const [recommendations, setRecommendations] = useState<EvaluatorRecommendationDto[]>([]);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [matchWeights, setMatchWeights] = useState({
    skillWeight: 40,
    experienceWeight: 25,
    preferenceWeight: 15,
    availabilityWeight: 20,
  });
  const [submitting, setSubmitting] = useState(false);
  const [schedDate, setSchedDate] = useState(() => tomorrowLocalDate(DEFAULT_TZ));
  const [schedStartTime, setSchedStartTime] = useState('10:00');
  const [timezone, setTimezone] = useState(DEFAULT_TZ);
  const [durationMins, setDurationMins] = useState(60);
  const [customDuration, setCustomDuration] = useState(75);
  const [useCustomDuration, setUseCustomDuration] = useState(false);
  const [evaluatorQuery, setEvaluatorQuery] = useState('');

  const effectiveDuration = useCustomDuration ? Math.max(15, customDuration || 15) : durationMins;
  const startIso = useMemo(
    () => (schedDate && schedStartTime ? zonedWallTimeToIso(schedDate, schedStartTime, timezone) : ''),
    [schedDate, schedStartTime, timezone]
  );
  const endIso = useMemo(
    () => (startIso ? addMinutesIso(startIso, effectiveDuration) : ''),
    [startIso, effectiveDuration]
  );
  const slotIsPast = Boolean(startIso && Date.parse(startIso) < Date.now());

  const pendingCandidates = useMemo(
    () =>
      candidates.filter(
        (candidate) =>
          PENDING_STATUSES.includes(candidate.evaluationStatus)
          && !candidate.assignedEvaluatorId
          && !candidate.submissionHeld
          && !['Completed', 'Cancelled'].includes(candidate.evaluationStatus)
      ),
    [candidates]
  );

  const filteredCandidates = useMemo(() => {
    const query = candidateQuery.trim().toLowerCase();
    if (!query) return pendingCandidates;
    return pendingCandidates.filter((candidate) => {
      const haystack = [
        candidate.name,
        candidate.id,
        candidate.appliedPosition,
        candidate.clientName,
        ...(candidate.primarySkills || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [pendingCandidates, candidateQuery]);

  const selectedCandidate = useMemo(
    () => pendingCandidates.find((candidate) => candidate.id === selectedCandidateId) || null,
    [pendingCandidates, selectedCandidateId]
  );

  const evaluatorById = useMemo(() => {
    const map = new Map(evaluators.map((evaluator) => [evaluator.id, evaluator]));
    return map;
  }, [evaluators]);

  const filteredRecommendations = useMemo(() => {
    const query = evaluatorQuery.trim().toLowerCase();
    const ranked = [...recommendations].sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
      if (a.availabilityStatus === 'Available' && b.availabilityStatus !== 'Available') return -1;
      if (b.availabilityStatus === 'Available' && a.availabilityStatus !== 'Available') return 1;
      return b.totalScore - a.totalScore;
    });
    if (!query) return ranked;
    return ranked.filter((rec) => {
      const haystack = [rec.evaluatorName, rec.employeeId, rec.department, ...(rec.matchedSkills || []).map((s) => s.skillName)]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [recommendations, evaluatorQuery]);

  const selectedRecommendation = useMemo(
    () => recommendations.find((rec) => rec.evaluatorId === selectedEvaluatorId) || null,
    [recommendations, selectedEvaluatorId]
  );

  const selectedEvaluator = selectedEvaluatorId ? evaluatorById.get(selectedEvaluatorId) || null : null;
  const lockedEvaluator = lockedEvaluatorId ? evaluatorById.get(lockedEvaluatorId) || null : null;
  const isSelf = Boolean(selfEvaluatorId && selectedEvaluatorId === selfEvaluatorId);
  const isLockedMode = Boolean(lockedEvaluatorId);

  const conflictingInterview = useMemo(() => {
    if (!selectedEvaluatorId || !startIso || !endIso) return null;
    const start = Date.parse(startIso);
    const end = Date.parse(endIso);
    return (
      interviews.find((item) => {
        if (item.evaluatorId !== selectedEvaluatorId || !item.scheduledStart || item.status === 'Cancelled') return false;
        const existingStart = Date.parse(item.scheduledStart);
        const existingEnd = Date.parse(item.scheduledEnd || item.scheduledStart);
        const buffer = Number(item.bufferMins || 0) * 60_000;
        return start < existingEnd + buffer && end > existingStart - buffer;
      }) || null
    );
  }, [selectedEvaluatorId, startIso, endIso, interviews]);

  const reloadBase = useCallback(async () => {
    if (!open) return;
    setLoadingCandidates(true);
    try {
      const [candidateRes, evaluatorRes, interviewRes] = await Promise.all([
        candidatesApi.list(),
        evaluatorsApi.list(),
        interviewsApi.list(),
      ]);
      setCandidates(candidateRes.candidates);
      setEvaluators(evaluatorRes.evaluators || []);
      setInterviews(interviewRes.interviews || []);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Unable to load assignment data.', 'error');
    } finally {
      setLoadingCandidates(false);
    }
  }, [open, showToast]);

  useEffect(() => {
    if (!open) {
      setSelectedCandidateId('');
      setSelectedEvaluatorId('');
      setCandidateQuery('');
      setEvaluatorQuery('');
      setRecommendations([]);
      setMatchError('');
      setUseCustomDuration(false);
      setDurationMins(60);
      setCustomDuration(75);
      setTimezone(DEFAULT_TZ);
      setSchedDate(tomorrowLocalDate(DEFAULT_TZ));
      setSchedStartTime('10:00');
      return;
    }
    if (lockedEvaluatorId) {
      setSelectedEvaluatorId(lockedEvaluatorId);
      setTimezone(lockedTimezone || DEFAULT_TZ);
      setSchedDate(tomorrowLocalDate(lockedTimezone || DEFAULT_TZ));
    }
    void reloadBase();
  }, [open, reloadBase, lockedEvaluatorId, lockedTimezone]);

  useTeAdminAccountSync(() => {
    void reloadBase();
  }, open);

  useEffect(() => {
    if (!open || !selectedCandidate) return;
    const preferredDate = selectedCandidate.preferredDate || '';
    const preferredTime = selectedCandidate.preferredTime || '';
    const preferredDuration = selectedCandidate.interviewDurationMins || 60;
    if (preferredDate) setSchedDate(preferredDate);
    if (preferredTime && /^\d{2}:\d{2}/.test(preferredTime)) {
      setSchedStartTime(preferredTime.slice(0, 5));
    }
    if ((DURATION_PRESETS as readonly number[]).includes(preferredDuration)) {
      setUseCustomDuration(false);
      setDurationMins(preferredDuration);
    } else if (preferredDuration >= 15) {
      setUseCustomDuration(true);
      setCustomDuration(preferredDuration);
    }
  }, [open, selectedCandidate?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open || !selectedCandidate || !startIso || !endIso) {
      setRecommendations([]);
      setMatchError('');
      return;
    }

    let active = true;
    setMatchLoading(true);
    setMatchError('');

    matchingApi
      .getRecommendations(selectedCandidate.id, {
        startIso,
        endIso,
        durationMins: effectiveDuration,
        includeUnavailable: true,
        interviewId: selectedCandidate.interviewId || undefined,
      })
      .then((response) => {
        if (!active) return;
        if (response.weights) {
          setMatchWeights({
            skillWeight: response.weights.skillWeight ?? 40,
            experienceWeight: response.weights.experienceWeight ?? 25,
            preferenceWeight: response.weights.preferenceWeight ?? 15,
            availabilityWeight: response.weights.availabilityWeight ?? 20,
          });
        }
        const next = (response.recommendations || []).map((rec) => ({
          ...rec,
          matchedSkills: rec.matchedSkills || [],
          missingSkills: rec.missingSkills || [],
          skillMatchScore: rec.skillMatchScore ?? 0,
          experienceScore: rec.experienceScore ?? 0,
          preferenceScore: rec.preferenceScore ?? 0,
          availabilityScore: rec.availabilityScore ?? 0,
          totalScore: rec.totalScore ?? 0,
        }));
        setRecommendations(next);
        setSelectedEvaluatorId((prev) => {
          if (lockedEvaluatorId) {
            return lockedEvaluatorId;
          }
          if (prev && next.some((rec) => rec.evaluatorId === prev)) return prev;
          const preferred =
            next.find((rec) => rec.isEligible && rec.availabilityStatus === 'Available')
            || next.find((rec) => rec.isEligible)
            || null;
          return preferred?.evaluatorId || '';
        });
        if (lockedEvaluatorId && !next.some((rec) => rec.evaluatorId === lockedEvaluatorId)) {
          setMatchError('Matching could not score this evaluator for the selected candidate.');
        } else {
          setMatchError(next.length === 0 ? 'No evaluators scored for this candidate and slot.' : '');
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setRecommendations([]);
        setMatchError(error instanceof Error ? error.message : 'Unable to load eligible evaluators.');
      })
      .finally(() => {
        if (active) setMatchLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, selectedCandidate, startIso, endIso, effectiveDuration, lockedEvaluatorId]);

  const applyNextAvailableSlot = (rec: EvaluatorRecommendationDto) => {
    if (!rec.nextAvailableSlot) {
      showToast('No next available slot returned for this evaluator.', 'info');
      return;
    }
    const tz = rec.timezone || timezone || DEFAULT_TZ;
    setTimezone(tz);
    setSchedDate(getLocalDateKey(rec.nextAvailableSlot, tz) || rec.nextAvailableSlot.slice(0, 10));
    setSchedStartTime(clockFromIso(rec.nextAvailableSlot, tz));
    setSelectedEvaluatorId(rec.evaluatorId);
  };

  const handleAssign = async () => {
    if (!selectedCandidate || !selectedEvaluatorId || !startIso || !endIso) {
      showToast('Select a pending candidate, evaluator, and time slot.', 'error');
      return;
    }
    if (slotIsPast) {
      showToast('Past time slots cannot be assigned.', 'error');
      return;
    }
    if (conflictingInterview) {
      showToast(
        `Conflicts with confirmed interview for ${conflictingInterview.candidateName}. Reschedule that interview first.`,
        'error'
      );
      return;
    }
    if (selectedCandidate.assignedEvaluatorId) {
      showToast('This candidate is already assigned to an evaluator.', 'error');
      return;
    }

    const unavailable = selectedRecommendation?.availabilityStatus === 'Unavailable';
    setSubmitting(true);
    try {
      let interviewId = selectedCandidate.interviewId;
      if (!interviewId) {
        const created = await interviewsApi.create({
          candidateId: selectedCandidate.id,
          durationMins: effectiveDuration,
          timezone,
        });
        interviewId = created.interview.id;
      }

      const fresh = await candidatesApi.get(selectedCandidate.id);
      if (fresh.candidate.assignedEvaluatorId) {
        showToast('This candidate was just assigned elsewhere. Pick another candidate.', 'error');
        await reloadBase();
        setSelectedCandidateId('');
        setSelectedEvaluatorId('');
        return;
      }

      const validation = await interviewsApi.validateSlot({
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        ignoreInterviewId: interviewId,
        allowUnavailableOverride: unavailable || isSelf,
      });
      if (!validation.valid) {
        showToast(validation.reason || 'Selected slot is not available.', 'error');
        return;
      }

      const evaluatorName =
        selectedRecommendation?.evaluatorName
        || selectedEvaluator?.name
        || selectedEvaluatorId;

      await interviewsApi.assignAndSchedule(interviewId, {
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        timezone,
        isManualOverride: true,
        overrideReason: isSelf
          ? 'Technical Evaluator Admin self-assignment from Assign Candidate'
          : 'Technical Evaluator Admin assignment from Assign Candidate',
        recommendationScore: selectedRecommendation?.totalScore,
        allowUnavailableOverride: unavailable || isSelf,
        skipWorkingHoursCheck: true,
      });

      showToast(
        `Assigned ${selectedCandidate.name} to ${evaluatorName}${isSelf ? ' (You)' : ''} for ${schedDate} ${schedStartTime} (${effectiveDuration}m).`,
        'success'
      );
      onClose();
      await onAssigned();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to complete assignment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      maxWidth="sm"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: '16px',
            border: '1px solid var(--color-border-subtle)',
            boxShadow: 'var(--color-glass-shadow)',
            overflow: 'hidden',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2.5,
          pt: 2.25,
          pb: 1.25,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.25 }}>
            {isLockedMode ? 'Assign Candidate' : 'Assign from Availability'}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
            {isLockedMode
              ? `Select a pending candidate for ${lockedEvaluatorName || lockedEvaluator?.name || 'this evaluator'} and confirm the time slot.`
              : 'Pick a pending candidate, then choose an eligible evaluator and time slot.'}
          </Typography>
        </Box>
        <IconButton
          size="small"
          aria-label="Close"
          onClick={onClose}
          disabled={submitting}
          sx={{ mt: -0.25, color: 'var(--color-text-secondary)' }}
        >
          <CloseOutlinedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, px: 2.5, pb: 1 }}>
        {isLockedMode && (
          <Box
            sx={{
              p: 1.75,
              borderRadius: '12px',
              border: '1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border))',
              bgcolor: 'color-mix(in srgb, var(--color-primary) 6%, #fff)',
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.25 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 0.65, lineHeight: 1.25 }}
                >
                  {isSelf && <PersonOutlinedIcon sx={{ fontSize: 18, color: 'var(--color-primary)' }} />}
                  {lockedEvaluatorName || lockedEvaluator?.name || 'Selected evaluator'}
                  {isSelf ? ' (You)' : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                  {lockedEvaluator?.employeeId || '—'}
                  {lockedEvaluator?.department ? ` · ${lockedEvaluator.department}` : ''}
                  {lockedEvaluator
                    ? ` · Load ${lockedEvaluator.currentLoad}/${lockedEvaluator.maxInterviewsPerDay}`
                    : ''}
                </Typography>
              </Box>
              <StatusBadge status={lockedEvaluator?.availabilityStatus || 'Available'} />
            </Box>
          </Box>
        )}

        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
              Pending candidates
            </Typography>
            {!loadingCandidates && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {filteredCandidates.length} of {pendingCandidates.length}
              </Typography>
            )}
          </Box>

          {loadingCandidates ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 2.5, justifyContent: 'center' }}>
              <CircularProgress size={18} />
              <Typography variant="body2" color="text.secondary">Loading pending candidates…</Typography>
            </Box>
          ) : pendingCandidates.length === 0 ? (
            <Alert severity="success" sx={{ borderRadius: '10px' }}>
              No candidates are awaiting evaluator assignment right now.
            </Alert>
          ) : (
            <>
              <TextField
                size="small"
                fullWidth
                placeholder="Search name, role, client, or skills"
                value={candidateQuery}
                onChange={(event) => setCandidateQuery(event.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchOutlinedIcon sx={{ fontSize: 18, color: 'var(--color-text-secondary)' }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{
                  mb: 1,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '10px',
                    bgcolor: 'var(--color-bg-subtle)',
                  },
                }}
              />
              <Box
                sx={{
                  maxHeight: 168,
                  overflowY: 'auto',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  bgcolor: '#fff',
                }}
              >
                {filteredCandidates.length === 0 ? (
                  <Box sx={{ px: 1.75, py: 2.5, textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      No candidates match “{candidateQuery.trim()}”.
                    </Typography>
                  </Box>
                ) : (
                  filteredCandidates.map((candidate, index) => {
                    const selected = candidate.id === selectedCandidateId;
                    return (
                      <Box key={candidate.id}>
                        {index > 0 && <Divider />}
                        <Box
                          component="button"
                          type="button"
                          onClick={() => {
                            setSelectedCandidateId(candidate.id);
                            setSelectedEvaluatorId('');
                          }}
                          sx={{
                            width: '100%',
                            textAlign: 'left',
                            border: 'none',
                            cursor: 'pointer',
                            px: 1.5,
                            py: 1.05,
                            bgcolor: selected
                              ? 'color-mix(in srgb, var(--color-primary) 10%, #fff)'
                              : 'transparent',
                            borderLeft: selected
                              ? '3px solid var(--color-primary)'
                              : '3px solid transparent',
                            transition: 'background-color 120ms ease',
                            '&:hover': {
                              bgcolor: selected
                                ? 'color-mix(in srgb, var(--color-primary) 12%, #fff)'
                                : 'var(--color-bg-hover)',
                            },
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant="body2" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                                {candidate.name}
                              </Typography>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                sx={{
                                  display: 'block',
                                  mt: 0.25,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {candidate.appliedPosition} · {candidate.clientName}
                              </Typography>
                            </Box>
                            <StatusBadge status={candidate.evaluationStatus} />
                          </Box>
                        </Box>
                      </Box>
                    );
                  })
                )}
              </Box>
            </>
          )}
        </Box>

        {selectedCandidate && (
          <>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: useCustomDuration ? '1fr 1fr 1fr 1fr' : '1.1fr 0.9fr 1fr',
                },
                gap: 1.25,
              }}
            >
              <TextField
                size="small"
                type="date"
                label="Date"
                value={schedDate}
                onChange={(event) => setSchedDate(event.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                size="small"
                type="time"
                label="Start"
                value={schedStartTime}
                onChange={(event) => setSchedStartTime(event.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
              />
              <TextField
                select
                size="small"
                label="Duration"
                value={useCustomDuration ? 'custom' : String(durationMins)}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === 'custom') {
                    setUseCustomDuration(true);
                    return;
                  }
                  setUseCustomDuration(false);
                  setDurationMins(Number(value));
                }}
              >
                {DURATION_PRESETS.map((mins) => (
                  <MenuItem key={mins} value={String(mins)}>
                    {mins} min
                  </MenuItem>
                ))}
                <MenuItem value="custom">Custom</MenuItem>
              </TextField>
              {useCustomDuration && (
                <TextField
                  size="small"
                  type="number"
                  label="Minutes"
                  value={customDuration}
                  onChange={(event) => setCustomDuration(Math.max(15, Number(event.target.value) || 15))}
                  slotProps={{ htmlInput: { min: 15, step: 5 } }}
                />
              )}
            </Box>

            {slotIsPast && (
              <Alert severity="error" sx={{ borderRadius: '10px' }}>
                Past time slots cannot be assigned. Choose a future date and time.
              </Alert>
            )}

            {conflictingInterview && (
              <Alert severity="error" sx={{ borderRadius: '10px' }}>
                Scheduling conflict with confirmed interview for <strong>{conflictingInterview.candidateName}</strong>
                {' '}({conflictingInterview.status}).
              </Alert>
            )}

            {isLockedMode ? (
              <Box>
                {matchLoading && <LinearProgress sx={{ borderRadius: 2, mb: 1 }} />}
                {matchError && !matchLoading && (
                  <Alert severity="warning" sx={{ borderRadius: '10px', mb: 1 }}>
                    {matchError}
                  </Alert>
                )}
                {selectedRecommendation && !matchLoading && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
                    <Chip
                      size="small"
                      label={`${Math.round(selectedRecommendation.totalScore)}% match`}
                      sx={{
                        height: 24,
                        fontWeight: 700,
                        fontSize: '0.7rem',
                        bgcolor: selectedRecommendation.isEligible
                          ? 'color-mix(in srgb, var(--color-primary) 10%, #fff)'
                          : 'color-mix(in srgb, #F59E0B 12%, #fff)',
                        border: '1px solid var(--color-border-subtle)',
                      }}
                    />
                    <Chip
                      size="small"
                      icon={<WorkOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                      label={`Skills ${Math.round(selectedRecommendation.skillMatchScore)}`}
                      sx={{ height: 24, fontWeight: 600, fontSize: '0.68rem', bgcolor: '#fff', border: '1px solid var(--color-border-subtle)' }}
                    />
                    {selectedRecommendation.nextAvailableSlot && (
                      <Chip
                        size="small"
                        icon={<AccessTimeOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                        label="Use next slot"
                        onClick={() => applyNextAvailableSlot(selectedRecommendation)}
                        sx={{
                          height: 24,
                          fontWeight: 700,
                          fontSize: '0.68rem',
                          bgcolor: '#fff',
                          border: '1px solid var(--color-border)',
                          cursor: 'pointer',
                        }}
                      />
                    )}
                    {!selectedRecommendation.isEligible && (
                      <Typography variant="caption" color="warning.main">
                        {selectedRecommendation.disqualifierReason || 'Review before confirming.'}
                      </Typography>
                    )}
                  </Box>
                )}
              </Box>
            ) : (
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    Eligible evaluators
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                    Skills · availability · bookings · load
                  </Typography>
                </Box>

                <TextField
                  size="small"
                  fullWidth
                  placeholder="Search evaluator or skills"
                  value={evaluatorQuery}
                  onChange={(event) => setEvaluatorQuery(event.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchOutlinedIcon sx={{ fontSize: 18, color: 'var(--color-text-secondary)' }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    mb: 1,
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      bgcolor: 'var(--color-bg-subtle)',
                    },
                  }}
                />

                {matchLoading && <LinearProgress sx={{ borderRadius: 2, mb: 1 }} />}

                {matchError && !matchLoading && (
                  <Alert severity="warning" sx={{ borderRadius: '10px', mb: 1 }}>
                    {matchError}
                  </Alert>
                )}

                <Box
                  sx={{
                    maxHeight: 220,
                    overflowY: 'auto',
                    borderRadius: '12px',
                    border: '1px solid var(--color-border)',
                    bgcolor: '#fff',
                  }}
                >
                  {!matchLoading && filteredRecommendations.length === 0 ? (
                    <Box sx={{ px: 1.75, py: 2.5, textAlign: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        No evaluators match this candidate for the selected window.
                      </Typography>
                    </Box>
                  ) : (
                    filteredRecommendations.map((rec, index) => {
                      const selected = rec.evaluatorId === selectedEvaluatorId;
                      const profile = evaluatorById.get(rec.evaluatorId);
                      const selfLabel = selfEvaluatorId && rec.evaluatorId === selfEvaluatorId;
                      return (
                        <Box key={rec.evaluatorId}>
                          {index > 0 && <Divider />}
                          <Box
                            component="button"
                            type="button"
                            onClick={() => setSelectedEvaluatorId(rec.evaluatorId)}
                            sx={{
                              width: '100%',
                              textAlign: 'left',
                              border: 'none',
                              cursor: 'pointer',
                              px: 1.5,
                              py: 1.1,
                              bgcolor: selected
                                ? 'color-mix(in srgb, var(--color-primary) 10%, #fff)'
                                : 'transparent',
                              borderLeft: selected
                                ? '3px solid var(--color-primary)'
                                : '3px solid transparent',
                              opacity: rec.availabilityStatus === 'Unavailable' ? 0.78 : 1,
                              '&:hover': {
                                bgcolor: selected
                                  ? 'color-mix(in srgb, var(--color-primary) 12%, #fff)'
                                  : 'var(--color-bg-hover)',
                              },
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    fontWeight: 800,
                                    lineHeight: 1.25,
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 0.5,
                                  }}
                                >
                                  {selfLabel && <PersonOutlinedIcon sx={{ fontSize: 16, color: 'var(--color-primary)' }} />}
                                  {rec.evaluatorName}{selfLabel ? ' (You)' : ''}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.2 }}>
                                  {rec.employeeId || '—'} · {rec.department || '—'}
                                  {profile ? ` · Load ${profile.currentLoad}/${profile.maxInterviewsPerDay}` : ''}
                                </Typography>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.65 }}>
                                  <Chip
                                    size="small"
                                    label={`${Math.round(rec.totalScore)}% match`}
                                    sx={{
                                      height: 22,
                                      fontWeight: 700,
                                      fontSize: '0.66rem',
                                      bgcolor: rec.isEligible
                                        ? 'color-mix(in srgb, var(--color-primary) 10%, #fff)'
                                        : 'color-mix(in srgb, #F59E0B 12%, #fff)',
                                      border: '1px solid var(--color-border-subtle)',
                                    }}
                                  />
                                  <Chip
                                    size="small"
                                    icon={<WorkOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                                    label={`Skills ${Math.round(rec.skillMatchScore)}`}
                                    sx={{ height: 22, fontWeight: 600, fontSize: '0.64rem', bgcolor: '#fff', border: '1px solid var(--color-border-subtle)' }}
                                  />
                                  {rec.nextAvailableSlot && (
                                    <Chip
                                      size="small"
                                      icon={<AccessTimeOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                                      label="Use next slot"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        applyNextAvailableSlot(rec);
                                      }}
                                      sx={{
                                        height: 22,
                                        fontWeight: 700,
                                        fontSize: '0.64rem',
                                        bgcolor: '#fff',
                                        border: '1px solid var(--color-border)',
                                        cursor: 'pointer',
                                      }}
                                    />
                                  )}
                                </Box>
                                {!rec.isEligible && rec.disqualifierReason && (
                                  <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 0.45 }}>
                                    {rec.disqualifierReason}
                                  </Typography>
                                )}
                              </Box>
                              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 0.5, flexShrink: 0 }}>
                                <StatusBadge status={rec.availabilityStatus} />
                                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                                  S{Math.round(matchWeights.skillWeight / 10)}/E{Math.round(matchWeights.experienceWeight / 10)}
                                </Typography>
                              </Box>
                            </Box>
                          </Box>
                        </Box>
                      );
                    })
                  )}
                </Box>
              </Box>
            )}

            {selectedRecommendation && startIso && endIso && (
              <Box
                sx={{
                  borderRadius: '12px',
                  border: '1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border))',
                  bgcolor: 'color-mix(in srgb, var(--color-primary) 4%, #fff)',
                  p: 1.5,
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  {selectedRecommendation.evaluatorName}
                  {isSelf ? ' (You)' : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                  {formatDateTime(startIso, timezone)} → {formatDateTime(endIso, timezone)} · {timezone} · {effectiveDuration}m
                </Typography>
                {selectedRecommendation.nextAvailableSlot && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                    Next available: {formatDateTime(selectedRecommendation.nextAvailableSlot, selectedRecommendation.timezone || timezone)}
                  </Typography>
                )}
              </Box>
            )}
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 2, gap: 1 }}>
        <Button onClick={onClose} disabled={submitting} sx={{ textTransform: 'none', fontWeight: 600 }}>
          Cancel
        </Button>
        <Button
          variant="contained"
          startIcon={<HowToRegOutlinedIcon />}
          disabled={
            submitting
            || !selectedCandidateId
            || !selectedEvaluatorId
            || loadingCandidates
            || matchLoading
            || slotIsPast
            || Boolean(conflictingInterview)
            || !startIso
          }
          onClick={() => void handleAssign()}
          sx={{ fontWeight: 700, textTransform: 'none', borderRadius: '10px', px: 2 }}
        >
          {submitting ? 'Assigning…' : isSelf ? 'Assign to Me' : 'Confirm Assignment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

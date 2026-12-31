import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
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
import { candidatesApi, interviewsApi, matchingApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import {
  CandidateDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
} from '../../types';
import { formatDateTime } from '../../utils/formatters';

export type AvailabilitySlotSelection = {
  evaluatorId: string;
  evaluatorName: string;
  date: string;
  startTime: string;
  endTime: string;
  timezone: string;
  startIso: string;
  endIso: string;
  state?: string;
  detail?: string;
  isPast?: boolean;
  isBreak?: boolean;
};

const DURATION_PRESETS = [30, 45, 60, 90] as const;

function addMinutesIso(startIso: string, mins: number) {
  return new Date(Date.parse(startIso) + mins * 60_000).toISOString();
}

function formatClock(iso: string, timezone: string) {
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

interface TeAdminAssignFromAvailabilityDialogProps {
  open: boolean;
  slot: AvailabilitySlotSelection | null;
  evaluator: EvaluatorProfileDto | null;
  selfEvaluatorId: string | null;
  interviews?: InterviewDto[];
  onClose: () => void;
  onAssigned: () => Promise<void> | void;
}

const PENDING_STATUSES = ['Evaluation Requested', 'Pending Assignment', 'Draft'];

export const TeAdminAssignFromAvailabilityDialog: React.FC<TeAdminAssignFromAvailabilityDialogProps> = ({
  open,
  slot,
  evaluator,
  selfEvaluatorId,
  interviews = [],
  onClose,
  onAssigned,
}) => {
  const { showToast } = useToast();
  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [candidateQuery, setCandidateQuery] = useState('');
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [matchInfo, setMatchInfo] = useState<EvaluatorRecommendationDto | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [matchWeights, setMatchWeights] = useState({
    skillWeight: 40,
    experienceWeight: 25,
    preferenceWeight: 15,
    availabilityWeight: 20,
  });
  const [submitting, setSubmitting] = useState(false);
  const [durationMins, setDurationMins] = useState(60);
  const [customDuration, setCustomDuration] = useState(75);
  const [useCustomDuration, setUseCustomDuration] = useState(false);
  const [breakOverrideConfirmed, setBreakOverrideConfirmed] = useState(false);

  const isSelf = Boolean(selfEvaluatorId && evaluator?.id === selfEvaluatorId);
  const effectiveDuration = useCustomDuration ? Math.max(15, customDuration || 15) : durationMins;
  const computedEndIso = slot ? addMinutesIso(slot.startIso, effectiveDuration) : '';
  const slotIsPast = Boolean(slot && (slot.isPast || Date.parse(slot.startIso) < Date.now()));
  const isBreakSlot = Boolean(slot?.isBreak);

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

  const conflictingInterview = useMemo(() => {
    if (!slot || !evaluator || !computedEndIso) return null;
    const start = Date.parse(slot.startIso);
    const end = Date.parse(computedEndIso);
    return (
      interviews.find((item) => {
        if (item.evaluatorId !== evaluator.id || !item.scheduledStart || item.status === 'Cancelled') return false;
        const existingStart = Date.parse(item.scheduledStart);
        const existingEnd = Date.parse(item.scheduledEnd || item.scheduledStart);
        const buffer = Number(item.bufferMins || 0) * 60_000;
        return start < existingEnd + buffer && end > existingStart - buffer;
      }) || null
    );
  }, [slot, evaluator, computedEndIso, interviews]);

  const reloadCandidates = useCallback(async () => {
    if (!open) return;
    setLoadingCandidates(true);
    try {
      const response = await candidatesApi.list();
      setCandidates(response.candidates);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Unable to load pending candidates.', 'error');
    } finally {
      setLoadingCandidates(false);
    }
  }, [open, showToast]);

  useEffect(() => {
    if (!open) {
      setSelectedCandidateId('');
      setCandidateQuery('');
      setMatchInfo(null);
      setMatchError('');
      setBreakOverrideConfirmed(false);
      setUseCustomDuration(false);
      setDurationMins(60);
      setCustomDuration(75);
      return;
    }

    if (slot) {
      const slotMins = Math.max(
        15,
        Math.round((Date.parse(slot.endIso) - Date.parse(slot.startIso)) / 60_000) || 60
      );
      if ((DURATION_PRESETS as readonly number[]).includes(slotMins)) {
        setUseCustomDuration(false);
        setDurationMins(slotMins);
      } else {
        setUseCustomDuration(true);
        setCustomDuration(slotMins);
      }
    }

    void reloadCandidates();
  }, [open, reloadCandidates, slot]);

  // Keep the pending-candidate list live while the dialog stays open (e.g. assignment elsewhere).
  useTeAdminAccountSync(() => {
    void reloadCandidates();
  }, open);

  useEffect(() => {
    if (!open || !selectedCandidate || !slot || !evaluator) {
      setMatchInfo(null);
      setMatchError('');
      return;
    }

    let active = true;
    setMatchLoading(true);
    setMatchError('');
    setMatchInfo(null);

    // Include all scored evaluators so this slot's evaluator always returns a match score,
    // even when not fully eligible (Admin can still override).
    matchingApi
      .getRecommendations(selectedCandidate.id, {
        startIso: slot.startIso,
        endIso: computedEndIso || slot.endIso,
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
        const recommendation =
          response.recommendations.find((item) => item.evaluatorId === evaluator.id) || null;
        if (!recommendation) {
          setMatchInfo(null);
          setMatchError('Matching could not score this evaluator for the selected candidate.');
          return;
        }
        setMatchInfo({
          ...recommendation,
          matchedSkills: recommendation.matchedSkills || [],
          missingSkills: recommendation.missingSkills || [],
          skillMatchScore: recommendation.skillMatchScore ?? 0,
          experienceScore: recommendation.experienceScore ?? 0,
          preferenceScore: recommendation.preferenceScore ?? 0,
          availabilityScore: recommendation.availabilityScore ?? 0,
          totalScore: recommendation.totalScore ?? 0,
        });
        setMatchError('');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMatchError(error instanceof Error ? error.message : 'Unable to run matching for this candidate.');
      })
      .finally(() => {
        if (active) setMatchLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, selectedCandidate, slot, evaluator, computedEndIso, effectiveDuration]);

  const handleAssign = async () => {
    if (!slot || !evaluator || !selectedCandidate) {
      showToast('Select a pending candidate to assign.', 'error');
      return;
    }
    if (slotIsPast) {
      showToast('Past time slots cannot be edited or assigned.', 'error');
      return;
    }
    if (isBreakSlot && !breakOverrideConfirmed) {
      showToast('Confirm break override before assigning into a break period.', 'error');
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

    setSubmitting(true);
    try {
      let interviewId = selectedCandidate.interviewId;
      const endIso = computedEndIso || slot.endIso;

      if (!interviewId) {
        const created = await interviewsApi.create({
          candidateId: selectedCandidate.id,
          durationMins: effectiveDuration,
          timezone: slot.timezone,
        });
        interviewId = created.interview.id;
      }

      const fresh = await candidatesApi.get(selectedCandidate.id);
      if (fresh.candidate.assignedEvaluatorId) {
        showToast('This candidate was just assigned elsewhere. Pick another candidate.', 'error');
        const refreshed = await candidatesApi.list();
        setCandidates(refreshed.candidates);
        setSelectedCandidateId('');
        return;
      }

      await interviewsApi.assignAndSchedule(interviewId, {
        evaluatorId: evaluator.id,
        startIso: slot.startIso,
        endIso,
        timezone: slot.timezone,
        isManualOverride: true,
        overrideReason: isBreakSlot
          ? 'TE Admin break override assignment from Availability calendar'
          : isSelf
            ? 'Technical Evaluator Admin self-assignment from Availability calendar'
            : 'Technical Evaluator Admin assignment from Availability calendar',
        recommendationScore: matchInfo?.totalScore,
        allowUnavailableOverride: isSelf || isBreakSlot,
        skipWorkingHoursCheck: true,
      });

      showToast(
        `Assigned ${selectedCandidate.name} to ${evaluator.name}${isSelf ? ' (You)' : ''} for ${slot.date} ${slot.startTime}–${formatClock(endIso, slot.timezone)} (${effectiveDuration}m).`,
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
            Assign from Availability
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
            Pick a pending candidate for this evaluator slot. Matching runs before you confirm.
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
        {evaluator && slot && (
          <Box
            sx={{
              p: 1.75,
              borderRadius: '12px',
              border: '1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border))',
              bgcolor: 'color-mix(in srgb, var(--color-primary) 6%, var(--dk-surface, #fff))',
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.25 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 0.65, lineHeight: 1.25 }}
                >
                  {isSelf && <PersonOutlinedIcon sx={{ fontSize: 18, color: 'var(--color-primary)' }} />}
                  {evaluator.name}{isSelf ? ' (You)' : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                  {evaluator.employeeId} · {evaluator.department}
                  {evaluator.overallExperienceYears != null ? ` · ${evaluator.overallExperienceYears} yrs` : ''}
                </Typography>
              </Box>
              <StatusBadge status={evaluator.availabilityStatus} />
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.35 }}>
              <Chip
                size="small"
                icon={<AccessTimeOutlinedIcon sx={{ fontSize: '14px !important' }} />}
                label={`${slot.date} · ${slot.startTime}–${slot.endTime}`}
                sx={{
                  height: 26,
                  fontWeight: 700,
                  fontSize: '0.72rem',
                  bgcolor: 'var(--dk-surface, #fff)',
                  border: '1px solid var(--color-border)',
                  '& .MuiChip-icon': { color: 'var(--color-primary)' },
                }}
              />
              <Chip
                size="small"
                icon={<WorkOutlineOutlinedIcon sx={{ fontSize: '14px !important' }} />}
                label={`Load ${evaluator.currentLoad}/${evaluator.maxInterviewsPerDay} today`}
                sx={{
                  height: 26,
                  fontWeight: 700,
                  fontSize: '0.72rem',
                  bgcolor: 'var(--dk-surface, #fff)',
                  border: '1px solid var(--color-border)',
                  '& .MuiChip-icon': { color: 'var(--color-text-secondary)' },
                }}
              />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {formatDateTime(slot.startIso, slot.timezone)} → {formatDateTime(computedEndIso || slot.endIso, slot.timezone)}
              {' · '}
              {slot.timezone}
              {' · '}
              weekly {evaluator.currentLoad}/{evaluator.maxWeeklyLoad}
            </Typography>
          </Box>
        )}

        {slotIsPast && (
          <Alert severity="error" sx={{ borderRadius: '10px' }}>
            Past time slots cannot be edited. Choose a future availability cell.
          </Alert>
        )}

        {isBreakSlot && !slotIsPast && (
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>
            This slot falls in a break. Assigning requires an explicit override and still cannot overlap a confirmed interview.
            <FormControlLabel
              sx={{ display: 'flex', mt: 0.75, ml: 0 }}
              control={
                <Checkbox
                  size="small"
                  checked={breakOverrideConfirmed}
                  onChange={(event) => setBreakOverrideConfirmed(event.target.checked)}
                />
              }
              label={<Typography variant="body2">I confirm overriding this break for the assignment</Typography>}
            />
          </Alert>
        )}

        {conflictingInterview && (
          <Alert severity="error" sx={{ borderRadius: '10px' }}>
            Scheduling conflict with confirmed interview for <strong>{conflictingInterview.candidateName}</strong>
            {' '}({conflictingInterview.status}). Availability changes do not move existing assignments — reschedule that interview explicitly first.
          </Alert>
        )}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: useCustomDuration ? '1fr 1fr 1fr' : '1fr 1fr' },
            gap: 1.25,
          }}
        >
          <TextField
            select
            size="small"
            label="Evaluation duration"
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
            disabled={slotIsPast}
          >
            {DURATION_PRESETS.map((mins) => (
              <MenuItem key={mins} value={String(mins)}>
                {mins} minutes
              </MenuItem>
            ))}
            <MenuItem value="custom">Custom duration</MenuItem>
          </TextField>
          {useCustomDuration && (
            <TextField
              size="small"
              type="number"
              label="Custom minutes"
              value={customDuration}
              onChange={(event) => setCustomDuration(Math.max(15, Number(event.target.value) || 15))}
              inputProps={{ min: 15, step: 5 }}
              disabled={slotIsPast}
            />
          )}
          <TextField
            size="small"
            label="Calculated end"
            value={slot ? `${formatClock(computedEndIso, slot.timezone)} (${slot.timezone})` : '—'}
            InputProps={{ readOnly: true }}
          />
        </Box>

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
                  maxHeight: 220,
                  overflowY: 'auto',
                  borderRadius: '12px',
                  border: '1px solid var(--color-border)',
                  bgcolor: 'var(--dk-surface, #fff)',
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
                          onClick={() => setSelectedCandidateId(candidate.id)}
                          sx={{
                            width: '100%',
                            textAlign: 'left',
                            border: 'none',
                            cursor: 'pointer',
                            px: 1.5,
                            py: 1.15,
                            bgcolor: selected
                              ? 'color-mix(in srgb, var(--color-primary) 10%, var(--dk-surface, #fff))'
                              : 'transparent',
                            borderLeft: selected
                              ? '3px solid var(--color-primary)'
                              : '3px solid transparent',
                            transition: 'background-color 120ms ease',
                            '&:hover': {
                              bgcolor: selected
                                ? 'color-mix(in srgb, var(--color-primary) 12%, var(--dk-surface, #fff))'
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
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.15 }}>
                                {candidate.requiredExperienceYears != null
                                  ? ` · ${candidate.requiredExperienceYears} yrs req.`
                                  : ''}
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
          <Box
            sx={{
              borderRadius: '12px',
              border: '1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border))',
              bgcolor: 'color-mix(in srgb, var(--color-primary) 4%, var(--dk-surface, #fff))',
              p: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.25, mb: 1 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  Match with {evaluator?.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {selectedCandidate.name} · existing matching engine
                </Typography>
              </Box>
              {matchInfo && !matchLoading && (
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography
                    className="tabular-nums"
                    sx={{
                      fontWeight: 800,
                      fontSize: '1.55rem',
                      color: matchInfo.isEligible
                        ? 'var(--color-primary)'
                        : matchInfo.totalScore >= 60
                          ? 'var(--color-warning-text, #b45309)'
                          : 'var(--color-error-text)',
                      lineHeight: 1,
                    }}
                  >
                    {Math.round(matchInfo.totalScore)}%
                  </Typography>
                  <Chip
                    size="small"
                    label={matchInfo.isEligible ? 'Eligible match' : 'Review before assign'}
                    color={matchInfo.isEligible ? 'success' : 'warning'}
                    variant="outlined"
                    sx={{ mt: 0.5, height: 22, fontWeight: 700, fontSize: '0.65rem' }}
                  />
                </Box>
              )}
            </Box>

            {matchLoading && <LinearProgress sx={{ borderRadius: 2, mb: 1 }} />}

            {matchError && !matchLoading && !matchInfo && (
              <Alert severity="warning" sx={{ borderRadius: '10px', py: 0.5 }}>
                {matchError}
              </Alert>
            )}

            {matchInfo && !matchLoading && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.15 }}>
                  {matchInfo.reason
                    || (matchInfo.isEligible
                      ? 'Strong fit for this availability slot.'
                      : matchInfo.disqualifierReason || 'Review skill and eligibility details before confirming.')}
                </Typography>

                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.75, mb: 1.15 }}>
                  {[
                    { label: 'Skills', value: matchInfo.skillMatchScore, weight: matchWeights.skillWeight, color: '#16a34a' },
                    { label: 'Experience', value: matchInfo.experienceScore, weight: matchWeights.experienceWeight, color: 'var(--dk-accent, #2563eb)' },
                    { label: 'Preference', value: matchInfo.preferenceScore, weight: matchWeights.preferenceWeight, color: '#7c3aed' },
                    { label: 'Availability', value: matchInfo.availabilityScore, weight: matchWeights.availabilityWeight, color: '#ea580c' },
                  ].map((item) => (
                    <Box
                      key={item.label}
                      sx={{
                        px: 1,
                        py: 0.9,
                        borderRadius: '10px',
                        bgcolor: 'var(--dk-surface, #fff)',
                        border: '1px solid var(--color-border-subtle)',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, fontSize: '0.62rem', display: 'block' }}>
                        {item.label} · {item.weight}%
                      </Typography>
                      <Typography className="tabular-nums" sx={{ fontWeight: 800, fontSize: '0.95rem', color: item.color, lineHeight: 1.2 }}>
                        {Math.round(item.value)}%
                      </Typography>
                      <LinearProgress
                        variant="determinate"
                        value={Math.max(0, Math.min(100, Number(item.value) || 0))}
                        sx={{
                          mt: 0.55,
                          height: 5,
                          borderRadius: 99,
                          bgcolor: 'var(--color-bg-subtle)',
                          '& .MuiLinearProgress-bar': { bgcolor: item.color, borderRadius: 99 },
                        }}
                      />
                    </Box>
                  ))}
                </Box>

                {(matchInfo.matchedSkills.length > 0 || matchInfo.missingSkills.length > 0) && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.85 }}>
                    {matchInfo.matchedSkills.length > 0 && (
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                          Matched skills
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.45 }}>
                          {matchInfo.matchedSkills.slice(0, 8).map((skill) => (
                            <Chip
                              key={`${skill.skillName}-${skill.preferenceRank}`}
                              size="small"
                              label={`${skill.skillName}${skill.evaluatorExperienceYears != null ? ` · ${skill.evaluatorExperienceYears}y` : ''}`}
                              sx={{
                                height: 22,
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                bgcolor: 'color-mix(in srgb, #16a34a 12%, var(--dk-surface, #fff))',
                                border: '1px solid color-mix(in srgb, #16a34a 28%, transparent)',
                                color: 'var(--dk-green, #166534)',
                              }}
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                    {matchInfo.missingSkills.length > 0 && (
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                          Missing / weaker skills
                        </Typography>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.45 }}>
                          {matchInfo.missingSkills.slice(0, 6).map((skill) => (
                            <Chip
                              key={skill}
                              size="small"
                              label={skill}
                              sx={{
                                height: 22,
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                bgcolor: 'color-mix(in srgb, #f59e0b 12%, var(--dk-surface, #fff))',
                                border: '1px solid color-mix(in srgb, #f59e0b 30%, transparent)',
                                color: 'var(--dk-amber, #92400e)',
                              }}
                            />
                          ))}
                        </Box>
                      </Box>
                    )}
                  </Box>
                )}

                {!matchInfo.isEligible && (
                  <Alert severity="warning" sx={{ mt: 1.15, borderRadius: '10px', py: 0.5 }}>
                    {matchInfo.disqualifierReason || 'Matching flagged this pair as not fully eligible. You can still confirm if you choose to override.'}
                  </Alert>
                )}
              </>
            )}
          </Box>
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
            || loadingCandidates
            || matchLoading
            || slotIsPast
            || Boolean(conflictingInterview)
            || (isBreakSlot && !breakOverrideConfirmed)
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

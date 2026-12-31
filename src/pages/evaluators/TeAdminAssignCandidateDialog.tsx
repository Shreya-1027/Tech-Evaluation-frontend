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
  IconButton,
  InputAdornment,
  LinearProgress,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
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

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

const AVATAR_TONES = [
  ['#60A5FA', '#4068F0'],
  ['#818CF8', '#4F46E5'],
  ['#38BDF8', '#0284C7'],
  ['#A78BFA', '#7C3AED'],
] as const;

const softFieldSx = {
  '& .MuiOutlinedInput-root': {
    borderRadius: '12px',
    bgcolor: 'var(--dk-subtle, #F8FAFC)',
    '& fieldset': { borderColor: 'var(--dk-border, #E6EDF5)' },
    '&:hover fieldset': { borderColor: 'var(--dk-border-strong, #C9D6E8)' },
    '&.Mui-focused': {
      bgcolor: 'var(--dk-surface, #fff)',
      boxShadow: '0 0 0 3px rgba(37, 99, 235, 0.12)',
      '& fieldset': { borderColor: 'var(--dk-accent, #4068F0)', borderWidth: '1.5px' },
    },
  },
  '& .MuiInputLabel-root.Mui-focused': { color: 'var(--dk-accent, #4068F0)' },
};

const listScrollSx = {
  maxHeight: 280,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: 0.85,
  pr: 0.25,
  '&::-webkit-scrollbar': { width: 8 },
  '&::-webkit-scrollbar-thumb': { background: 'var(--dk-thumb, #D5DEE9)', borderRadius: 99 },
  '&::-webkit-scrollbar-track': { background: 'transparent' },
};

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
  /** Optional first bookable slot inside the period the dialog was opened from. */
  initialSlot?: string | null;
  onClose: () => void;
  onAssigned: () => Promise<void> | void;
}

export const TeAdminAssignCandidateDialog: React.FC<TeAdminAssignCandidateDialogProps> = ({
  open,
  selfEvaluatorId = null,
  lockedEvaluatorId = null,
  lockedEvaluatorName = null,
  lockedTimezone = null,
  initialSlot = null,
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
  const [, setMatchWeights] = useState({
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
      if (initialSlot) {
        setSchedDate(getLocalDateKey(initialSlot, lockedTimezone || DEFAULT_TZ));
        setSchedStartTime(clockFromIso(initialSlot, lockedTimezone || DEFAULT_TZ));
      }
    }
    void reloadBase();
  }, [open, reloadBase, lockedEvaluatorId, lockedTimezone, initialSlot]);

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
            borderRadius: '22px',
            border: '1px solid var(--dk-border, #E3ECF8)',
            boxShadow: '0 10px 30px rgba(37, 99, 235, 0.06)',
            background: 'var(--dk-surface, #fff)',
            overflow: 'hidden',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2.5,
          pt: 2.25,
          pb: 1.25,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: '16px',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              color: 'var(--dk-accent, #4068F0)',
              backgroundColor: 'var(--dk-selected, #E7F0FF)',
              boxShadow: 'inset 0 0 0 1px rgba(37, 99, 235, 0.08)',
            }}
          >
            <PersonAddAlt1OutlinedIcon />
          </Box>
          <Typography sx={{ fontWeight: 800, fontSize: '1.55rem', letterSpacing: '-0.03em', lineHeight: 1.2, color: 'var(--dk-text, #0F172A)' }}>
            {isLockedMode ? 'Assign Candidate' : 'Assign from Availability'}
          </Typography>
        </Box>
        <IconButton
          size="small"
          aria-label="Close"
          onClick={onClose}
          disabled={submitting}
          sx={{
            width: 32,
            height: 32,
            color: 'var(--dk-text-2, #64748B)',
            bgcolor: 'var(--dk-subtle, #F4F7FB)',
            border: '1px solid var(--dk-border, #E6EDF5)',
            '&:hover': { bgcolor: 'var(--dk-subtle, #E8EEF6)' },
          }}
        >
          <CloseOutlinedIcon sx={{ fontSize: 16 }} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, px: 2.5, pt: 0.25, pb: 1.25 }}>
        {isLockedMode && (
          <Box
            sx={{
              p: 1.5,
              borderRadius: '16px',
              border: '1px solid var(--dk-border, #E8EEF5)',
              bgcolor: 'var(--dk-subtle, #F8FAFC)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.25,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', letterSpacing: '-0.01em', color: 'var(--dk-text, #0F172A)' }}>
                {lockedEvaluatorName || lockedEvaluator?.name || 'Selected evaluator'}
                {isSelf ? ' (You)' : ''}
              </Typography>
              <Typography sx={{ display: 'block', mt: 0.25, fontSize: '0.82rem', fontWeight: 600, color: 'var(--dk-text-2, #475569)' }}>
                {lockedEvaluator?.employeeId || '—'}
                {lockedEvaluator?.department ? ` · ${lockedEvaluator.department}` : ''}
                {lockedEvaluator ? ` · Load ${lockedEvaluator.currentLoad}/${lockedEvaluator.maxInterviewsPerDay}` : ''}
              </Typography>
            </Box>
            <StatusBadge status={lockedEvaluator?.availabilityStatus || 'Available'} />
          </Box>
        )}
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.1 }}>
            <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--dk-muted, #94A3B8)' }}>
              Pending candidates
            </Typography>
            {!loadingCandidates && (
              <Box
                sx={{
                  px: 1,
                  py: 0.3,
                  borderRadius: 999,
                  bgcolor: 'var(--dk-subtle, #F1F5F9)',
                  color: 'var(--dk-text-2, #475569)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                }}
              >
                {filteredCandidates.length} of {pendingCandidates.length}
              </Box>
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
                  mb: 1.15,
                  ...softFieldSx,
                  '& .MuiOutlinedInput-root': {
                    height: 42,
                    borderRadius: '12px',
                    bgcolor: 'var(--dk-subtle, #F8FAFC)',
                    '& fieldset': { borderColor: 'var(--dk-border, #E6EDF5)' },
                    '&:hover fieldset': { borderColor: 'var(--dk-border-strong, #C9D6E8)' },
                    '&.Mui-focused': {
                      bgcolor: 'var(--dk-surface, #fff)',
                      boxShadow: '0 0 0 3px rgba(37, 99, 235, 0.12)',
                      '& fieldset': { borderColor: 'var(--dk-accent, #4068F0)', borderWidth: '1.5px' },
                    },
                  },
                }}
              />
              <Box sx={listScrollSx}>
                {filteredCandidates.length === 0 ? (
                  <Box sx={{ px: 1.75, py: 2.5, textAlign: 'center', borderRadius: '14px', border: '1px dashed var(--dk-border, #E2E8F0)', bgcolor: 'var(--dk-subtle, #F8FAFC)' }}>
                    <Typography variant="body2" color="text.secondary">
                      No candidates match “{candidateQuery.trim()}”.
                    </Typography>
                  </Box>
                ) : (
                  filteredCandidates.map((candidate, index) => {
                    const selected = candidate.id === selectedCandidateId;
                    const [from, to] = AVATAR_TONES[index % AVATAR_TONES.length];
                    return (
                      <Box
                        key={candidate.id}
                        component="button"
                        type="button"
                        onClick={() => {
                          setSelectedCandidateId(candidate.id);
                          setSelectedEvaluatorId('');
                        }}
                        sx={{
                          width: '100%',
                          textAlign: 'left',
                          cursor: 'pointer',
                          font: 'inherit',
                          color: 'inherit',
                          px: 1.25,
                          py: 1.05,
                          borderRadius: '14px',
                          border: selected ? '1.5px solid var(--dk-accent, #4068F0)' : '1px solid var(--dk-border, #E8EEF5)',
                          bgcolor: selected ? 'var(--dk-selected, #F5F9FF)' : 'var(--dk-surface, #fff)',
                          boxShadow: selected ? '0 8px 18px rgba(37, 99, 235, 0.1)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
                          transition: 'border-color 140ms ease, box-shadow 140ms ease, transform 140ms ease',
                          '&:hover': {
                            borderColor: selected ? 'var(--dk-accent, #4068F0)' : 'var(--dk-border-strong, #C9D6E8)',
                            boxShadow: '0 8px 18px rgba(15, 23, 42, 0.06)',
                          },
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.15 }}>
                          <Box
                            sx={{
                              width: 36,
                              height: 36,
                              borderRadius: '12px',
                              flexShrink: 0,
                              display: 'grid',
                              placeItems: 'center',
                              color: '#fff',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              letterSpacing: '0.02em',
                              background: `linear-gradient(145deg, ${from} 0%, ${to} 100%)`,
                              boxShadow: '0 6px 12px rgba(37, 99, 235, 0.18)',
                            }}
                          >
                            {initials(candidate.name)}
                          </Box>
                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', letterSpacing: '-0.01em', lineHeight: 1.25, color: 'var(--dk-text, #0F172A)' }}>
                              {candidate.name}
                            </Typography>
                            <Typography
                              sx={{
                                display: 'block',
                                mt: 0.2,
                                fontSize: '0.82rem',
                                fontWeight: 600,
                                color: 'var(--dk-text-2, #475569)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {candidate.appliedPosition} · {candidate.clientName}
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                            <StatusBadge status={candidate.evaluationStatus} />
                            {selected && (
                              <Box
                                sx={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: '50%',
                                  display: 'grid',
                                  placeItems: 'center',
                                  color: '#fff',
                                  bgcolor: 'var(--dk-solid, #4068F0)',
                                }}
                              >
                                <CheckRoundedIcon sx={{ fontSize: 14 }} />
                              </Box>
                            )}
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
                p: 1.5,
                borderRadius: '16px',
                bgcolor: 'var(--dk-subtle, #F8FAFC)',
                border: '1px solid var(--dk-border, #E8EEF5)',
              }}
            >
            <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--dk-muted, #94A3B8)', mb: 1.15 }}>
              Schedule
            </Typography>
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
                sx={softFieldSx}
              />
              <TextField
                size="small"
                type="time"
                label="Start"
                value={schedStartTime}
                onChange={(event) => setSchedStartTime(event.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={softFieldSx}
              />
              <TextField
                select
                size="small"
                label="Duration"
                value={useCustomDuration ? 'custom' : String(durationMins)}
                sx={softFieldSx}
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
                  sx={softFieldSx}
                />
              )}
            </Box>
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
                        bgcolor: selectedRecommendation.isEligible ? 'var(--dk-selected, #F5F9FF)' : 'var(--dk-warning-bg, #FFFBEB)',
                        border: '1px solid var(--dk-border, #E6EDF5)',
                        color: 'var(--dk-text, #0F172A)',
                      }}
                    />
                    <Chip
                      size="small"
                      icon={<WorkOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                      label={`Skills ${Math.round(selectedRecommendation.skillMatchScore)}`}
                      sx={{ height: 24, fontWeight: 600, fontSize: '0.68rem', bgcolor: 'var(--dk-surface, #fff)', border: '1px solid var(--dk-border, #E6EDF5)' }}
                    />
                    {selectedRecommendation.nextAvailableSlot && (
                      <Chip
                        size="small"
                        icon={<AccessTimeOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                        label="Use next slot"
                        onClick={() => applyNextAvailableSlot(selectedRecommendation)}
                        sx={{ height: 24, fontWeight: 700, fontSize: '0.68rem', bgcolor: 'var(--dk-surface, #fff)', border: '1px solid var(--dk-border, #E6EDF5)', cursor: 'pointer' }}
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
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1.1 }}>
                  <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--dk-muted, #94A3B8)' }}>
                    Eligible evaluators
                  </Typography>
                  <Typography sx={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--dk-text-2, #475569)' }}>
                    Skills · availability · load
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
                    mb: 1.15,
                    ...softFieldSx,
                    '& .MuiOutlinedInput-root': {
                      height: 42,
                      borderRadius: '12px',
                      bgcolor: 'var(--dk-subtle, #F8FAFC)',
                      '& fieldset': { borderColor: 'var(--dk-border, #E6EDF5)' },
                      '&:hover fieldset': { borderColor: 'var(--dk-border-strong, #C9D6E8)' },
                      '&.Mui-focused': {
                        bgcolor: 'var(--dk-surface, #fff)',
                        boxShadow: '0 0 0 3px rgba(37, 99, 235, 0.12)',
                        '& fieldset': { borderColor: 'var(--dk-accent, #4068F0)', borderWidth: '1.5px' },
                      },
                    },
                  }}
                />
                {matchLoading && <LinearProgress sx={{ borderRadius: 2, mb: 1 }} />}
                {matchError && !matchLoading && (
                  <Alert severity="warning" sx={{ borderRadius: '10px', mb: 1 }}>
                    {matchError}
                  </Alert>
                )}
                <Box sx={{ ...listScrollSx, maxHeight: 240 }}>
                  {!matchLoading && filteredRecommendations.length === 0 ? (
                    <Box sx={{ px: 1.75, py: 2.5, textAlign: 'center', borderRadius: '14px', border: '1px dashed var(--dk-border, #E2E8F0)', bgcolor: 'var(--dk-subtle, #F8FAFC)' }}>
                      <Typography variant="body2" color="text.secondary">
                        No evaluators match this candidate for the selected window.
                      </Typography>
                    </Box>
                  ) : (
                    filteredRecommendations.map((rec, index) => {
                      const selected = rec.evaluatorId === selectedEvaluatorId;
                      const profile = evaluatorById.get(rec.evaluatorId);
                      const selfLabel = selfEvaluatorId && rec.evaluatorId === selfEvaluatorId;
                      const [from, to] = AVATAR_TONES[index % AVATAR_TONES.length];
                      return (
                        <Box
                          key={rec.evaluatorId}
                          component="button"
                          type="button"
                          onClick={() => setSelectedEvaluatorId(rec.evaluatorId)}
                          sx={{
                            width: '100%',
                            textAlign: 'left',
                            font: 'inherit',
                            color: 'inherit',
                            cursor: 'pointer',
                            px: 1.25,
                            py: 1.1,
                            borderRadius: '14px',
                            border: selected ? '1.5px solid var(--dk-accent, #4068F0)' : '1px solid var(--dk-border, #E8EEF5)',
                            bgcolor: selected ? 'var(--dk-selected, #F5F9FF)' : 'var(--dk-surface, #fff)',
                            boxShadow: selected ? '0 8px 18px rgba(37, 99, 235, 0.1)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
                            opacity: rec.availabilityStatus === 'Unavailable' ? 0.78 : 1,
                            '&:hover': {
                              borderColor: selected ? 'var(--dk-accent, #4068F0)' : 'var(--dk-border-strong, #C9D6E8)',
                              boxShadow: '0 8px 18px rgba(15, 23, 42, 0.06)',
                            },
                          }}
                        >
                          <Box sx={{ display: 'flex', gap: 1.15, alignItems: 'flex-start' }}>
                            <Box
                              sx={{
                                width: 36,
                                height: 36,
                                borderRadius: '12px',
                                flexShrink: 0,
                                display: 'grid',
                                placeItems: 'center',
                                color: '#fff',
                                background: `linear-gradient(145deg, ${from} 0%, ${to} 100%)`,
                                boxShadow: '0 6px 12px rgba(37, 99, 235, 0.16)',
                              }}
                            >
                              {selfLabel
                                ? <PersonOutlinedIcon sx={{ fontSize: 18 }} />
                                : <Typography sx={{ fontSize: '0.72rem', fontWeight: 800, color: '#fff' }}>{initials(rec.evaluatorName)}</Typography>}
                            </Box>
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Typography
                                sx={{
                                  fontWeight: 700,
                                  fontSize: '0.875rem',
                                  letterSpacing: '-0.01em',
                                  lineHeight: 1.25,
                                  color: 'var(--dk-text, #0F172A)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 0.5,
                                }}
                              >
                                {rec.evaluatorName}{selfLabel ? ' (You)' : ''}
                                {selected && <CheckRoundedIcon sx={{ fontSize: 16, color: 'var(--dk-accent, #4068F0)' }} />}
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
                                    bgcolor: rec.isEligible ? 'var(--dk-selected, #F5F9FF)' : 'var(--dk-warning-bg, #FFFBEB)',
                                    border: '1px solid var(--dk-border, #E6EDF5)',
                                  }}
                                />
                                <Chip
                                  size="small"
                                  icon={<WorkOutlineOutlinedIcon sx={{ fontSize: '13px !important' }} />}
                                  label={`Skills ${Math.round(rec.skillMatchScore)}`}
                                  sx={{ height: 22, fontWeight: 600, fontSize: '0.64rem', bgcolor: 'var(--dk-surface, #fff)', border: '1px solid var(--dk-border, #E6EDF5)' }}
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
                                      bgcolor: 'var(--dk-surface, #fff)',
                                      border: '1px solid var(--dk-border, #E6EDF5)',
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
                  borderRadius: '16px',
                  border: '1px solid var(--dk-border, #DCE7F8)',
                  background: 'linear-gradient(180deg, var(--dk-selected, #F8FBFF) 0%, var(--dk-selected, #EEF4FF) 100%)',
                  p: 1.5,
                }}
              >
                <Typography sx={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--dk-text, #0F172A)' }}>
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

      <DialogActions
        sx={{
          px: 2.5,
          py: 1.75,
          gap: 1,
          borderTop: '1px solid var(--dk-border, #EEF2F6)',
          bgcolor: 'var(--dk-subtle, #FAFBFD)',
        }}
      >
        <Button
          onClick={onClose}
          disabled={submitting}
          sx={{
            height: 42,
            textTransform: 'none',
            fontWeight: 700,
            color: 'var(--dk-text-2, #475569)',
            borderRadius: '12px',
            border: '1px solid var(--dk-border, #E6EDF5)',
            backgroundColor: 'var(--dk-surface, #fff)',
            px: 1.75,
            '&:hover': { backgroundColor: 'var(--dk-subtle, #F8FAFC)', borderColor: 'var(--dk-border-strong, #CBD5E1)' },
          }}
        >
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
          sx={{
            height: 42,
            fontWeight: 700,
            textTransform: 'none',
            borderRadius: '12px',
            px: 2,
            background: 'linear-gradient(180deg, #5C82FF 0%, #4068F0 100%)',
            boxShadow: '0 8px 16px rgba(37, 99, 235, 0.28)',
            '&:hover': { background: 'linear-gradient(180deg, #4068F0 0%, #2E4FD6 100%)', boxShadow: '0 10px 18px rgba(64, 104, 240, 0.32)' },
            '&.Mui-disabled': { background: 'var(--dk-subtle, #E8EDF3)', color: 'var(--dk-muted, #94A3B8)', boxShadow: 'none' },
          }}
        >
          {submitting ? 'Assigning…' : isSelf ? 'Assign to Me' : 'Confirm Assignment'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

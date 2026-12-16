import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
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
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { candidatesApi, evaluatorsApi, interviewsApi, matchingApi } from '../../services/apiClient';
import {
  CandidateDto,
  InterviewDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  MeetingPlatformType,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';
import { EvaluatorDailyWorkloadPanel } from './EvaluatorDailyWorkloadPanel';

export const EvaluatorMatchingPage: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { currentUser } = useAuth();
  const isTechEvaluatorAdmin = currentUser?.role === 'EVALUATOR_ADMIN';
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [allEvaluators, setAllEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [activeInterview, setActiveInterview] = useState<InterviewDto | null>(null);
  const [swapRequests, setSwapRequests] = useState<Array<Record<string, unknown>>>([]);
  const [switchHistory, setSwitchHistory] = useState<Array<Record<string, unknown>>>([]);
  const initialTab = searchParams.get('tab');
  const [pageTab, setPageTab] = useState<'matching' | 'workload' | 'switching'>(
    initialTab === 'workload' || initialTab === 'switching' ? initialTab : 'matching'
  );
  const [switchStatusFilter, setSwitchStatusFilter] = useState('All');
  const [selectedSwitchRequest, setSelectedSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [approveSwitchRequest, setApproveSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [rejectSwitchRequest, setRejectSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [replacementEvaluatorId, setReplacementEvaluatorId] = useState('');
  const [switchAdminNotes, setSwitchAdminNotes] = useState('');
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
      const [cRes, eRes, sRes, hRes] = await Promise.all([
        candidatesApi.list(),
        evaluatorsApi.list(),
        interviewsApi.swapRequests(),
        evaluatorsApi.switchHistory(),
      ]);
      setCandidates(cRes.candidates);
      setAllEvaluators(eRes.evaluators);
      setSwapRequests(sRes.swapRequests);
      setSwitchHistory(hRes.history);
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

  const resolveSwap = async (request: Record<string, unknown>, status: 'Approved' | 'Declined') => {
    try {
      const result = await interviewsApi.resolveSwapRequest(
        String(request.interviewId),
        String(request.id),
        status,
        switchAdminNotes.trim() || undefined,
        status === 'Approved' ? replacementEvaluatorId : undefined
      );
      setActiveInterview(result.interview);
      showToast(
        status === 'Approved' ? 'Evaluator switching request approved and reassigned.' : 'Evaluator switching request rejected.',
        status === 'Approved' ? 'success' : 'info'
      );
      setApproveSwitchRequest(null);
      setRejectSwitchRequest(null);
      setReplacementEvaluatorId('');
      setSwitchAdminNotes('');
      await loadBase();
      await fetchRecommendations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to resolve evaluator transfer.', 'error');
    }
  };

  const filteredSwitchRequests = useMemo(
    () =>
      swapRequests.filter((request) =>
        switchStatusFilter === 'All' ||
        (switchStatusFilter === 'Pending' && request.status === 'Pending Admin Review') ||
        (switchStatusFilter === 'Approved' && request.status === 'Approved') ||
        (switchStatusFilter === 'Rejected' && request.status === 'Declined')
      ),
    [swapRequests, switchStatusFilter]
  );

  const eligibleReplacementEvaluators = useMemo(() => {
    if (!approveSwitchRequest) return [];
    const candidate = candidates.find((item) => item.id === String(approveSwitchRequest.candidateId));
    const requiredSkills = candidate?.primarySkills || [];
    const currentEvaluatorId = String(approveSwitchRequest.requestedByEvaluatorId || '');
    return allEvaluators.filter((evaluator) => {
      if (
        evaluator.id === currentEvaluatorId ||
        !evaluator.active ||
        evaluator.availabilityStatus === 'Unavailable'
      ) {
        return false;
      }
      const skillNames = new Set(evaluator.skillsets.map((skill) => skill.skillName));
      return requiredSkills.every((skill) => skillNames.has(skill));
    });
  }, [allEvaluators, approveSwitchRequest, candidates]);

  const openApproveSwitch = (request: Record<string, unknown>) => {
    setApproveSwitchRequest(request);
    setReplacementEvaluatorId(String(request.requestedEvaluatorId || ''));
    setSwitchAdminNotes('');
  };

  const openRejectSwitch = (request: Record<string, unknown>) => {
    setRejectSwitchRequest(request);
    setSwitchAdminNotes('');
  };

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  const activeCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );

  useEffect(() => {
    let active = true;
    if (!activeCandidate?.interviewId) { setActiveInterview(null); return; }
    interviewsApi.get(activeCandidate.interviewId)
      .then((result) => { if (active) setActiveInterview(result.interview); })
      .catch(() => { if (active) setActiveInterview(null); });
    return () => { active = false; };
  }, [activeCandidate?.interviewId]);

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
  const canAssignCandidate = Boolean(
    activeCandidate?.interviewId &&
    !['Completed', 'Cancelled'].includes(activeCandidate.evaluationStatus)
  );

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        'Technical Evaluator Admin Evaluator Matching',
        recommendations.map((recommendation) => ({
          Candidate: activeCandidate?.name,
          'Candidate ID': activeCandidate?.id,
          Position: activeCandidate?.appliedPosition,
          Client: activeCandidate?.clientName,
          Evaluator: recommendation.evaluatorName,
          'Employee ID': recommendation.employeeId,
          Department: recommendation.department,
          'Total Score': recommendation.totalScore,
          'Skill Match': recommendation.skillMatchScore,
          Experience: recommendation.experienceScore,
          Preference: recommendation.preferenceScore,
          Availability: recommendation.availabilityScore,
          Eligible: recommendation.isEligible,
          'Disqualifier Reason': recommendation.disqualifierReason,
          'Matched Skills': recommendation.matchedSkills.map((skill) => `${skill.skillName} (${skill.evaluatorExperienceYears}y, ${skill.expertiseLevel})`),
          'Missing Skills': recommendation.missingSkills,
          'Next Available Slot': recommendation.nextAvailableSlot,
        })),
        format
      );
      showToast(`Exported ${recommendations.length} evaluator recommendations`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Evaluator matching export failed', 'error');
    }
  };

  const openAssignDialog = (rec: EvaluatorRecommendationDto | null, manualOverride = false) => {
    if (!canAssignCandidate) {
      showToast('Completed or cancelled candidate evaluations cannot be reassigned.', 'info');
      return;
    }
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
    if (!canAssignCandidate) {
      showToast('Completed or cancelled candidate evaluations cannot be reassigned.', 'error');
      return;
    }
    if (isManualOverride && !overrideReason.trim()) {
      showToast('Please provide an audit reason for manual assignment override.', 'error');
      return;
    }
    const candidate = activeCandidate;
    if (!candidate?.interviewId) return;
    setSubmitting(true);
    try {
      const res = await interviewsApi.assignAndSchedule(candidate.interviewId, {
        evaluatorId: chosenEvaluatorId,
        startIso: slotStartIso,
        endIso: slotEndIso,
        timezone,
        ...(isTechEvaluatorAdmin ? {} : { meetingPlatform }),
        isManualOverride,
        overrideReason: overrideReason.trim() || undefined,
        recommendationScore: chosenScore,
      });
      const providerStatus = (res.meetingIntegration as { providerStatus?: string } | undefined)?.providerStatus;
      if (isTechEvaluatorAdmin && !activeInterview?.meetingLink) {
        showToast(`Assigned & scheduled ${candidate.name}. Waiting for the Recruiter to provide the meeting link.`, 'info');
      } else if (providerStatus === 'Not Configured') {
        showToast(
          `Assigned & scheduled ${candidate.name}. Add a ${meetingPlatform} link in Interview Management if needed.`,
          'info'
        );
      } else {
        showToast(`Assigned & scheduled ${candidate.name} via ${meetingPlatform}`, 'success');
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
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {pageTab === 'workload'
              ? 'Evaluator Daily Workload & Candidate Schedule'
              : pageTab === 'switching'
                ? 'Evaluator Switching Requests'
                : 'Evaluator Recommendation & Assignment'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {pageTab === 'workload'
              ? 'Track assigned candidates, daily schedules, completed interviews, and remaining evaluator capacity from live assignment records.'
              : pageTab === 'switching'
                ? 'Review evaluator switch requests, choose replacements, and update live candidate assignments.'
                : `Weighted matching across technical skillsets (${weights.skillWeight}%), per-skill experience (${weights.experienceWeight}%), preference rank (${weights.preferenceWeight}%), and availability (${weights.availabilityWeight}%) with ${bufferMinutes}-minute buffer enforcement`}
          </Typography>
        </Box>
        {pageTab === 'matching' && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
            {isTechEvaluatorAdmin && (
              <ExportMenu onExport={handleExport} disabled={recommendations.length === 0} />
            )}
            {canAssignCandidate && (
              <>
                <Button variant="outlined" onClick={() => openAssignDialog(null, true)}>
                  Manual Evaluator Override
                </Button>
                <Button
                  variant="contained"
                  startIcon={<AutoAwesomeOutlinedIcon />}
                  disabled={!topRecommendation}
                  onClick={() => openAssignDialog(topRecommendation, false)}
                >
                  Assign Top Match ({topRecommendation ? `${topRecommendation.totalScore}%` : '—'})
                </Button>
              </>
            )}
          </Box>
        )}
      </Box>

      <Tabs
        value={pageTab}
        onChange={(_, value) => setPageTab(value)}
        sx={{
          mb: 2.5,
          borderBottom: '1px solid var(--color-border)',
          '& .MuiTab-root': { minHeight: 46, px: 2.25, textTransform: 'none', fontWeight: 700 },
        }}
      >
        <Tab value="matching" label="Evaluator Recommendation & Assignment" />
        <Tab value="workload" label="Evaluator Daily Workload & Candidate Schedule" />
        <Tab value="switching" label="Evaluator Switching Requests" />
      </Tabs>

      {pageTab === 'workload' && <EvaluatorDailyWorkloadPanel />}

      {pageTab === 'matching' && (
        <>

      {/* Candidate & Target Slot Controls */}
      <Paper sx={{ p: { xs: 2, md: 2.5 }, mb: 3, border: '1px solid var(--color-border)', borderRadius: '12px', background: 'var(--color-card-gloss)' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.5 }}>Candidate and interview window</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1.5fr 1fr 1fr' }, gap: 2, alignItems: 'center' }}>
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
                        {selected.name} — <ClientName name={selected.clientName} />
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
                    <ClientName name={c.clientName} />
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

          {!isTechEvaluatorAdmin && <TextField
            select
            size="small"
            label="Meeting Platform"
            value={meetingPlatform}
            onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatformType)}
          >
            {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
          </TextField>}

          <FormControlLabel
            control={<Switch size="small" checked={includeUnavailable} onChange={(e) => setIncludeUnavailable(e.target.checked)} />}
            label={<Typography variant="caption">Show Excluded</Typography>}
          />
        </Box>

        <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid var(--color-border-subtle)' }}>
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
          <Box sx={{ mt: 2.5, pt: 2, borderTop: '1px solid var(--color-border-subtle)', display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center' }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                {activeCandidate.appliedPosition} · Client: <strong><ClientName name={activeCandidate.clientName} /></strong> · Required Exp: <strong>{activeCandidate.requiredExperienceYears} yrs</strong> ·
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
                p: { xs: 2.25, md: 3 },
                borderRadius: '12px',
                border: index === 0 && rec.isEligible ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                opacity: rec.isEligible ? 1 : 0.72,
                boxShadow: 'var(--color-glass-shadow)',
              }}
            >
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3, mb: 2.5 }}>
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

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, p: 1.25, borderRadius: '10px', background: 'var(--color-bg-subtle)' }}>
                  <Box sx={{ textAlign: 'right' }}>
                    <Typography variant="h4" className="tabular-nums" sx={{ fontWeight: 800, color: rec.isEligible ? 'var(--color-primary)' : 'var(--color-text-secondary)', lineHeight: 1 }}>
                      {rec.totalScore}%
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Match Score</Typography>
                  </Box>
                  {canAssignCandidate && (
                    <Button
                      variant={index === 0 && rec.isEligible ? 'contained' : 'outlined'}
                      disabled={!rec.isEligible}
                      onClick={() => openAssignDialog(rec, false)}
                    >
                      Assign & Schedule
                    </Button>
                  )}
                </Box>
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 2.5, pt: 2.5, mt: 2.5, borderTop: '1px solid var(--color-border-subtle)' }}>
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
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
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
      </>
      )}

              {pageTab === 'switching' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                    <Box>
                      <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluator Switching Requests</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Review evaluator requests, choose an eligible replacement, and update the live candidate assignment.
                      </Typography>
                    </Box>
                    <TextField
                      select
                      size="small"
                      label="Request Status"
                      value={switchStatusFilter}
                      onChange={(event) => setSwitchStatusFilter(event.target.value)}
                      sx={{ minWidth: 180 }}
                    >
                      <MenuItem value="All">All Requests</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                      <MenuItem value="Approved">Approved</MenuItem>
                      <MenuItem value="Rejected">Rejected</MenuItem>
                    </TextField>
                  </Box>

                  <DataTable
                    rows={filteredSwitchRequests}
                    columns={[
                      {
                        id: 'candidate',
                        label: 'Candidate',
                        sortable: true,
                        sortValue: (request) => String(request.candidateName),
                        minWidth: 220,
                        render: (request) => (
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{String(request.candidateName)}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {String(request.candidateId)} · {String(request.appliedPosition)}
                            </Typography>
                          </Box>
                        ),
                      },
                      {
                        id: 'evaluator',
                        label: 'Current Evaluator',
                        sortable: true,
                        sortValue: (request) => String(request.requestedByEvaluatorName),
                        render: (request) => <Typography variant="body2">{String(request.requestedByEvaluatorName)}</Typography>,
                      },
                      {
                        id: 'reason',
                        label: 'Reason',
                        minWidth: 240,
                        render: (request) => <Typography variant="caption">{String(request.reason)}</Typography>,
                      },
                      {
                        id: 'requested',
                        label: 'Request Date',
                        sortable: true,
                        sortValue: (request) => String(request.createdAt),
                        render: (request) => <Typography variant="caption">{formatDateTime(String(request.createdAt))}</Typography>,
                      },
                      {
                        id: 'status',
                        label: 'Status',
                        render: (request) => (
                          <StatusBadge status={request.status === 'Declined' ? 'Rejected' : String(request.status)} />
                        ),
                      },
                      {
                        id: 'actions',
                        label: 'Actions',
                        align: 'right',
                        render: (request) => (
                          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(event) => event.stopPropagation()}>
                            <Button size="small" variant="outlined" onClick={() => setSelectedSwitchRequest(request)}>
                              View Details
                            </Button>
                            {request.status === 'Pending Admin Review' && (
                              <>
                                <Button size="small" color="error" onClick={() => openRejectSwitch(request)}>
                                  Reject
                                </Button>
                                <Button size="small" variant="contained" onClick={() => openApproveSwitch(request)}>
                                  Approve & Reassign
                                </Button>
                              </>
                            )}
                          </Box>
                        ),
                      },
                    ]}
                    getRowId={(request) => String(request.id)}
                    searchPlaceholder="Search candidate, evaluator, reason, or request ID..."
                    searchFilter={(request, query) =>
                      String(request.candidateName).toLowerCase().includes(query) ||
                      String(request.candidateId).toLowerCase().includes(query) ||
                      String(request.requestedByEvaluatorName).toLowerCase().includes(query) ||
                      String(request.reason).toLowerCase().includes(query)
                    }
                    emptyTitle="No evaluator switching requests"
                    emptyDescription="Requests submitted by evaluators for their assigned candidates will appear here for Admin review."
                  />
                </Box>
              )}

      <Dialog
        open={Boolean(selectedSwitchRequest)}
        onClose={() => setSelectedSwitchRequest(null)}
        maxWidth="md"
        fullWidth
      >
        {selectedSwitchRequest && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Evaluator Switching Request Details</DialogTitle>
            <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="body2"><strong>Candidate:</strong> {String(selectedSwitchRequest.candidateName)} · {String(selectedSwitchRequest.candidateId)}</Typography>
                <Typography variant="body2"><strong>Position:</strong> {String(selectedSwitchRequest.appliedPosition)} · <strong>Client:</strong> <ClientName name={String(selectedSwitchRequest.clientName)} /></Typography>
                <Typography variant="body2"><strong>Current evaluator:</strong> {String(selectedSwitchRequest.requestedByEvaluatorName)}</Typography>
                <Typography variant="body2"><strong>Requested evaluator:</strong> {String(selectedSwitchRequest.requestedEvaluatorName || 'Admin selection required')}</Typography>
                <Typography variant="body2"><strong>Request date:</strong> {formatDateTime(String(selectedSwitchRequest.createdAt))}</Typography>
                <Typography variant="body2"><strong>Status:</strong> {selectedSwitchRequest.status === 'Declined' ? 'Rejected' : String(selectedSwitchRequest.status)}</Typography>
              </Paper>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Reason for Switching</Typography>
              <Typography variant="body2">{String(selectedSwitchRequest.reason)}</Typography>
              {Boolean(selectedSwitchRequest.resolvedBy) && (
                <Alert severity={selectedSwitchRequest.status === 'Approved' ? 'success' : 'info'}>
                  {selectedSwitchRequest.status === 'Approved' ? 'Approved' : 'Rejected'} by {String(selectedSwitchRequest.resolvedBy)} on{' '}
                  {formatDateTime(String(selectedSwitchRequest.resolvedAt))}.
                  {selectedSwitchRequest.adminNotes ? ` ${String(selectedSwitchRequest.adminNotes)}` : ''}
                </Alert>
              )}
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Switching History</Typography>
              {switchHistory
                .filter((record) => String(record.interviewId) === String(selectedSwitchRequest.interviewId))
                .map((record) => (
                  <Alert key={String(record.id)} severity="success">
                    {String(record.originalEvaluatorName)} → {String(record.replacementEvaluatorName)} ·{' '}
                    {formatDateTime(String(record.switchedAt))}. Reason: {String(record.reason)}
                  </Alert>
                ))}
              {!switchHistory.some((record) => String(record.interviewId) === String(selectedSwitchRequest.interviewId)) && (
                <Typography variant="caption" color="text.secondary">No approved switching history for this interview yet.</Typography>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelectedSwitchRequest(null)}>Close</Button>
              {selectedSwitchRequest.status === 'Pending Admin Review' && (
                <>
                  <Button color="error" onClick={() => {
                    setSelectedSwitchRequest(null);
                    openRejectSwitch(selectedSwitchRequest);
                  }}>
                    Reject
                  </Button>
                  <Button variant="contained" onClick={() => {
                    setSelectedSwitchRequest(null);
                    openApproveSwitch(selectedSwitchRequest);
                  }}>
                    Approve & Reassign
                  </Button>
                </>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog
        open={Boolean(approveSwitchRequest)}
        onClose={() => setApproveSwitchRequest(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Approve & Reassign Evaluator</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
          {approveSwitchRequest && (
            <Alert severity="info">
              Reassign {String(approveSwitchRequest.candidateName)} from {String(approveSwitchRequest.requestedByEvaluatorName)}.
            </Alert>
          )}
          <TextField
            select
            label="Replacement Evaluator"
            value={replacementEvaluatorId}
            onChange={(event) => setReplacementEvaluatorId(event.target.value)}
            required
          >
            {eligibleReplacementEvaluators.map((evaluator) => (
              <MenuItem key={evaluator.id} value={evaluator.id}>
                {evaluator.name} ({evaluator.employeeId}) — {evaluator.availabilityStatus}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Approval Notes"
            value={switchAdminNotes}
            onChange={(event) => setSwitchAdminNotes(event.target.value)}
            multiline
            minRows={2}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApproveSwitchRequest(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!replacementEvaluatorId}
            onClick={() => approveSwitchRequest && void resolveSwap(approveSwitchRequest, 'Approved')}
          >
            Approve & Reassign
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(rejectSwitchRequest)}
        onClose={() => setRejectSwitchRequest(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>Reject Switching Request</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Rejection Reason"
            value={switchAdminNotes}
            onChange={(event) => setSwitchAdminNotes(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectSwitchRequest(null)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={!switchAdminNotes.trim()}
            onClick={() => rejectSwitchRequest && void resolveSwap(rejectSwitchRequest, 'Declined')}
          >
            Reject Request
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assign & Schedule Confirmation Dialog */}
      <Dialog open={assignModalOpen} onClose={() => setAssignModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleConfirmAssignment}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {isManualOverride ? 'Manual Evaluator Assignment Override' : 'Confirm Evaluator Assignment & Schedule'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {activeCandidate && (
              <Alert severity="info">
                Candidate: <strong>{activeCandidate.name}</strong> (<ClientName name={activeCandidate.clientName} /> · {activeCandidate.appliedPosition})
              </Alert>
            )}
            {isTechEvaluatorAdmin && (
              <TextField
                label="Recruiter Meeting Link"
                value={activeInterview?.recruiterInviteLink || activeInterview?.meetingLink || 'Recruiter has not provided a meeting link yet.'}
                slotProps={{ input: { readOnly: true } }}
                helperText={activeInterview?.inviteSentBy ? `Provided by ${activeInterview.inviteSentBy}` : 'Read only. The link is supplied by the Recruiter.'}
              />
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
              {!isTechEvaluatorAdmin && <TextField
                select
                label="Meeting Platform"
                value={meetingPlatform}
                onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatformType)}
              >
                {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </TextField>}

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

            {!isTechEvaluatorAdmin && <><Divider />
            <TextField
              label="Manual Meeting Link Fallback (Optional)"
              placeholder="https://zoom.us/j/..."
              value={manualMeetingLink}
              onChange={(e) => setManualMeetingLink(e.target.value)}
              helperText="Leave blank to generate a link using the selected meeting app."
            /></>}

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

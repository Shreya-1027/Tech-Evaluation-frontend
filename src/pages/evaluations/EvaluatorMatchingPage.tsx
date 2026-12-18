import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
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
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { candidatesApi, evaluatorsApi, interviewsApi, matchingApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import {
  CandidateDto,
  InterviewDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  MeetingPlatformType,
  UserRole,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExportMenu } from '../../components/ExportMenu';
import { exportRows } from '../../utils/exportData';
import { EvaluatorDailyWorkloadPanel } from './EvaluatorDailyWorkloadPanel';

/** Assignment queue — awaiting evaluator assignment (matches Applicant Management Assign). */
const TE_ADMIN_ASSIGNABLE_STATUSES = ['Evaluation Requested', 'Pending Assignment', 'Draft'] as const;

export const EvaluatorMatchingPage: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { currentUser, evaluatorId: authEvaluatorId } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isTechEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const selfEvaluatorId = isTechEvaluatorAdmin
    ? (authEvaluatorId || currentUser?.evaluatorId || (currentUser?.id === 'USR-03' ? 'EV-ADMIN' : null))
    : null;
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [candidates, setCandidates] = useState<CandidateDto[]>([]);
  const [allEvaluators, setAllEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [activeInterview, setActiveInterview] = useState<InterviewDto | null>(null);
  const [swapRequests, setSwapRequests] = useState<Array<Record<string, unknown>>>([]);
  const [switchHistory, setSwitchHistory] = useState<Array<Record<string, unknown>>>([]);
  const initialTab = searchParams.get('tab');
  const [pageTab, setPageTab] = useState<'matching' | 'workload' | 'switching'>(() => {
    if (isTechEvaluatorAdmin) {
      return initialTab === 'switching' ? 'switching' : 'workload';
    }
    if (searchParams.get('candidateId')) return 'matching';
    if (initialTab === 'workload' || initialTab === 'switching') return initialTab;
    return 'matching';
  });

  useEffect(() => {
    if (isTechEvaluatorAdmin) {
      // Recommendation & assignment now lives under Candidate Evaluations.
      if (searchParams.get('candidateId')) {
        navigate(`/candidates`, { replace: true });
        return;
      }
      if (pageTab === 'matching') setPageTab('workload');
      return;
    }
    if (searchParams.get('candidateId')) {
      setPageTab('matching');
    }
  }, [searchParams, isTechEvaluatorAdmin, navigate, pageTab]);
  const [switchStatusFilter, setSwitchStatusFilter] = useState('All');
  const [selectedSwitchRequest, setSelectedSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [approveSwitchRequest, setApproveSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [rejectSwitchRequest, setRejectSwitchRequest] = useState<Record<string, unknown> | null>(null);
  const [replacementEvaluatorId, setReplacementEvaluatorId] = useState('');
  const [switchAdminNotes, setSwitchAdminNotes] = useState('');
  const [detailsReassignMode, setDetailsReassignMode] = useState(false);
  const [detailsReplacementEvaluatorId, setDetailsReplacementEvaluatorId] = useState('');
  const [detailsSwitchNotes, setDetailsSwitchNotes] = useState('');
  const [detailsResolving, setDetailsResolving] = useState(false);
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

  // TE Admin only — admin-initiated reassignment (no evaluator request required)
  const [adminReassignOpen, setAdminReassignOpen] = useState(false);
  const [adminReassignCandidateId, setAdminReassignCandidateId] = useState('');
  const [adminReassignEvaluatorId, setAdminReassignEvaluatorId] = useState('');
  const [adminReassignReason, setAdminReassignReason] = useState('');
  const [adminReassignSubmitting, setAdminReassignSubmitting] = useState(false);
  const [switchHistoryExpanded, setSwitchHistoryExpanded] = useState(false);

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
        const assignable = cRes.candidates.filter((c) =>
          (TE_ADMIN_ASSIGNABLE_STATUSES as readonly string[]).includes(c.evaluationStatus)
        );
        const pool = isTechEvaluatorAdmin ? assignable : cRes.candidates;
        const initial =
          (paramId && pool.find((c) => c.id === paramId)) ||
          pool.find((c) => (TE_ADMIN_ASSIGNABLE_STATUSES as readonly string[]).includes(c.evaluationStatus)) ||
          (!isTechEvaluatorAdmin ? cRes.candidates.find((c) => ['Evaluation Requested', 'Pending Assignment', 'Draft'].includes(c.evaluationStatus)) : undefined) ||
          pool[0] ||
          (!isTechEvaluatorAdmin ? cRes.candidates[0] : undefined);
        if (initial) {
          setSelectedCandidateId(initial.id);
          setDurationMins(initial.interviewDurationMins || 60);
          if (initial.preferredDate) setSchedDate(initial.preferredDate);
          if (initial.preferredTime) setSchedStartTime(initial.preferredTime);
        } else if (isTechEvaluatorAdmin) {
          setSelectedCandidateId('');
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load candidates for matching', 'error');
    }
  }, [searchParams, showToast, isTechEvaluatorAdmin]);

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
      swapRequests.filter((request) => {
        if (switchStatusFilter === 'All') return true;
        if (switchStatusFilter === 'Requested' || switchStatusFilter === 'Pending') {
          return request.status === 'Pending Admin Review';
        }
        if (switchStatusFilter === 'Reassigned' || switchStatusFilter === 'Approved') {
          return request.status === 'Approved';
        }
        if (switchStatusFilter === 'Rejected') return request.status === 'Declined';
        return true;
      }),
    [swapRequests, switchStatusFilter]
  );

  const pendingSwitchRequests = useMemo(
    () => swapRequests.filter((request) => request.status === 'Pending Admin Review'),
    [swapRequests]
  );

  const sortedSwitchHistory = useMemo(
    () =>
      [...switchHistory].sort((a, b) => {
        const aTime = new Date(String(a.switchedAt || 0)).getTime();
        const bTime = new Date(String(b.switchedAt || 0)).getTime();
        return bTime - aTime;
      }),
    [switchHistory]
  );

  const latestSwitchHistory = sortedSwitchHistory[0] || null;

  const getEligibleReplacementEvaluators = useCallback((request: Record<string, unknown> | null) => {
    if (!request) return [] as EvaluatorProfileDto[];
    const candidate = candidates.find((item) => item.id === String(request.candidateId));
    const requiredSkills = candidate?.primarySkills || [];
    const currentEvaluatorId = String(request.requestedByEvaluatorId || '');
    return allEvaluators.filter((evaluator) => {
      if (
        evaluator.id === currentEvaluatorId ||
        !evaluator.active ||
        evaluator.availabilityStatus === 'Unavailable'
      ) {
        return false;
      }
      const skillNames = new Set(evaluator.skillsets.map((skill) => skill.skillName));
      return requiredSkills.length === 0 || requiredSkills.every((skill) => skillNames.has(skill));
    });
  }, [allEvaluators, candidates]);

  const eligibleReplacementEvaluators = useMemo(
    () => getEligibleReplacementEvaluators(approveSwitchRequest),
    [getEligibleReplacementEvaluators, approveSwitchRequest]
  );

  const detailsEligibleReplacementEvaluators = useMemo(
    () => getEligibleReplacementEvaluators(selectedSwitchRequest),
    [getEligibleReplacementEvaluators, selectedSwitchRequest]
  );

  const selectedRequestedEvaluator = useMemo(() => {
    if (!selectedSwitchRequest) return null;
    const requestedId = String(selectedSwitchRequest.requestedEvaluatorId || '');
    if (!requestedId) return null;
    return allEvaluators.find((evaluator) => evaluator.id === requestedId) || null;
  }, [allEvaluators, selectedSwitchRequest]);

  const isRequestedEvaluatorAvailable = Boolean(
    selectedRequestedEvaluator &&
    selectedRequestedEvaluator.active &&
    selectedRequestedEvaluator.availabilityStatus !== 'Unavailable'
  );

  const adminReassignCandidates = useMemo(() => {
    if (!isTechEvaluatorAdmin) return [];
    return candidates.filter((candidate) =>
      Boolean(candidate.interviewId) &&
      Boolean(candidate.assignedEvaluatorId) &&
      !['Completed', 'Cancelled', 'Draft'].includes(candidate.evaluationStatus)
    );
  }, [candidates, isTechEvaluatorAdmin]);

  const adminReassignCandidate = useMemo(
    () => adminReassignCandidates.find((c) => c.id === adminReassignCandidateId) || null,
    [adminReassignCandidates, adminReassignCandidateId]
  );

  const adminReassignEligibleEvaluators = useMemo(() => {
    if (!isTechEvaluatorAdmin || !adminReassignCandidate) return [];
    const currentId = String(adminReassignCandidate.assignedEvaluatorId || '');
    return allEvaluators
      .filter((evaluator) => evaluator.active && evaluator.id !== currentId)
      .sort((a, b) => {
        const aSelf = selfEvaluatorId && a.id === selfEvaluatorId ? 0 : 1;
        const bSelf = selfEvaluatorId && b.id === selfEvaluatorId ? 0 : 1;
        if (aSelf !== bSelf) return aSelf - bSelf;
        return a.name.localeCompare(b.name);
      });
  }, [allEvaluators, adminReassignCandidate, isTechEvaluatorAdmin, selfEvaluatorId]);

  const adminReassignSelectedEvaluator = useMemo(
    () => adminReassignEligibleEvaluators.find((ev) => ev.id === adminReassignEvaluatorId) || null,
    [adminReassignEligibleEvaluators, adminReassignEvaluatorId]
  );

  const openAdminReassign = () => {
    const initial = adminReassignCandidates[0];
    setAdminReassignCandidateId(initial?.id || '');
    setAdminReassignEvaluatorId('');
    setAdminReassignReason('Admin-initiated reassignment');
    setAdminReassignOpen(true);
  };

  const handleAdminReassign = async () => {
    if (!adminReassignCandidate?.interviewId || !adminReassignEvaluatorId) {
      showToast('Select a candidate and a replacement evaluator.', 'error');
      return;
    }
    if (!adminReassignReason.trim()) {
      showToast('Add a short reason for the reassignment audit trail.', 'error');
      return;
    }
    setAdminReassignSubmitting(true);
    try {
      await evaluatorsApi.switchCandidate({
        interviewId: adminReassignCandidate.interviewId,
        replacementEvaluatorId: adminReassignEvaluatorId,
        reason: adminReassignReason.trim(),
        adminInitiated: true,
      });
      const nextName = adminReassignSelectedEvaluator?.name || 'selected evaluator';
      showToast(
        `Reassigned ${adminReassignCandidate.name} from ${adminReassignCandidate.assignedEvaluatorName || 'previous evaluator'} to ${nextName}.`,
        'success'
      );
      setAdminReassignOpen(false);
      setAdminReassignCandidateId('');
      setAdminReassignEvaluatorId('');
      setAdminReassignReason('');
      await loadBase();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to complete admin reassignment.', 'error');
    } finally {
      setAdminReassignSubmitting(false);
    }
  };

  const openApproveSwitch = (request: Record<string, unknown>) => {
    setApproveSwitchRequest(request);
    setReplacementEvaluatorId(String(request.requestedEvaluatorId || ''));
    setSwitchAdminNotes('');
  };

  const openRejectSwitch = (request: Record<string, unknown>) => {
    setRejectSwitchRequest(request);
    setSwitchAdminNotes('');
  };

  const openSwitchRequestDetails = (request: Record<string, unknown>) => {
    setSelectedSwitchRequest(request);
    setDetailsReassignMode(false);
    setDetailsReplacementEvaluatorId('');
    setDetailsSwitchNotes('');
  };

  const handleDetailsApproveRequested = async () => {
    if (!selectedSwitchRequest) return;
    const requestedId = String(selectedSwitchRequest.requestedEvaluatorId || '');
    if (!requestedId) {
      showToast('No requested evaluator on this request. Use Reassign to choose one.', 'error');
      setDetailsReassignMode(true);
      return;
    }
    if (!isRequestedEvaluatorAvailable) {
      showToast('Requested evaluator is unavailable. Use Reassign to select another evaluator.', 'warning');
      setDetailsReassignMode(true);
      return;
    }
    setDetailsResolving(true);
    try {
      const result = await interviewsApi.resolveSwapRequest(
        String(selectedSwitchRequest.interviewId),
        String(selectedSwitchRequest.id),
        'Approved',
        detailsSwitchNotes.trim() || undefined,
        requestedId
      );
      setActiveInterview(result.interview);
      showToast(
        `Approved and assigned to ${String(selectedSwitchRequest.requestedEvaluatorName || 'requested evaluator')}.`,
        'success'
      );
      setSelectedSwitchRequest(null);
      setDetailsReassignMode(false);
      setDetailsSwitchNotes('');
      await loadBase();
      await fetchRecommendations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to approve switching request.', 'error');
    } finally {
      setDetailsResolving(false);
    }
  };

  const handleDetailsReassign = async () => {
    if (!selectedSwitchRequest) return;
    if (!detailsReplacementEvaluatorId) {
      showToast('Select an available evaluator to reassign.', 'error');
      return;
    }
    setDetailsResolving(true);
    try {
      const result = await interviewsApi.resolveSwapRequest(
        String(selectedSwitchRequest.interviewId),
        String(selectedSwitchRequest.id),
        'Approved',
        detailsSwitchNotes.trim() || undefined,
        detailsReplacementEvaluatorId
      );
      setActiveInterview(result.interview);
      const nextName =
        detailsEligibleReplacementEvaluators.find((ev) => ev.id === detailsReplacementEvaluatorId)?.name ||
        'selected evaluator';
      showToast(`Reassigned to ${nextName}.`, 'success');
      setSelectedSwitchRequest(null);
      setDetailsReassignMode(false);
      setDetailsReplacementEvaluatorId('');
      setDetailsSwitchNotes('');
      await loadBase();
      await fetchRecommendations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reassign evaluator.', 'error');
    } finally {
      setDetailsResolving(false);
    }
  };

  useEffect(() => {
    void loadBase();
  }, [loadBase]);

  useTeAdminAccountSync(() => {
    void loadBase();
  }, isTechEvaluatorAdmin);

  useEffect(() => {
    if (!isTechEvaluatorAdmin) return;
    if (
      candidateStatusFilter !== 'All'
      && !(TE_ADMIN_ASSIGNABLE_STATUSES as readonly string[]).includes(candidateStatusFilter)
    ) {
      setCandidateStatusFilter('All');
    }
  }, [isTechEvaluatorAdmin, candidateStatusFilter]);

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

  const filteredCandidates = useMemo(() => {
    if (isTechEvaluatorAdmin) {
      return candidates.filter((candidate) => {
        const assignable = (TE_ADMIN_ASSIGNABLE_STATUSES as readonly string[]).includes(candidate.evaluationStatus);
        if (!assignable) return false;
        if (candidateStatusFilter === 'All') return true;
        return candidate.evaluationStatus === candidateStatusFilter;
      });
    }
    return candidates.filter((candidate) =>
      (candidateStatusFilter === 'All' || candidate.evaluationStatus === candidateStatusFilter) &&
      (!appliedFromDate || candidate.createdDate.slice(0, 10) >= appliedFromDate) &&
      (!appliedToDate || candidate.createdDate.slice(0, 10) <= appliedToDate)
    );
  }, [candidates, candidateStatusFilter, appliedFromDate, appliedToDate, isTechEvaluatorAdmin]);

  const teAdminStatusCounts = useMemo(() => {
    if (!isTechEvaluatorAdmin) return { assignable: 0 };
    return {
      assignable: candidates.filter((c) =>
        (TE_ADMIN_ASSIGNABLE_STATUSES as readonly string[]).includes(c.evaluationStatus)
      ).length,
    };
  }, [candidates, isTechEvaluatorAdmin]);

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
    if (!selectedCandidateId) {
      setRecommendations([]);
      return;
    }
    setLoadingRecs(true);
    try {
      const res = await matchingApi.getRecommendations(selectedCandidateId, {
        startIso: slotStartIso,
        endIso: slotEndIso,
        durationMins,
        // TE Admin workflow no longer exposes "Show Excluded" — eligible evaluators only.
        includeUnavailable: isTechEvaluatorAdmin ? false : includeUnavailable,
        interviewId: activeCandidate?.interviewId || undefined,
      });
      setRecommendations(
        (res.recommendations || []).map((rec) => ({
          ...rec,
          matchedSkills: rec.matchedSkills || [],
          missingSkills: rec.missingSkills || [],
          skillMatchScore: rec.skillMatchScore ?? 0,
          experienceScore: rec.experienceScore ?? 0,
          preferenceScore: rec.preferenceScore ?? 0,
          availabilityScore: rec.availabilityScore ?? 0,
          totalScore: rec.totalScore ?? 0,
        }))
      );
      setWeights(res.weights);
      setBufferMinutes(res.bufferMinutes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Matching engine error', 'error');
    } finally {
      setLoadingRecs(false);
    }
  }, [selectedCandidateId, slotStartIso, slotEndIso, durationMins, includeUnavailable, isTechEvaluatorAdmin, activeCandidate?.interviewId, showToast]);

  useEffect(() => {
    void fetchRecommendations();
  }, [fetchRecommendations]);

  const topRecommendation = recommendations.find((r) => r.isEligible) || null;
  const canAssignCandidate = Boolean(
    activeCandidate?.interviewId &&
    !['Completed', 'Cancelled'].includes(activeCandidate.evaluationStatus)
  );

  const isSelfEvaluator = useCallback(
    (evaluatorId: string) => Boolean(selfEvaluatorId && evaluatorId === selfEvaluatorId),
    [selfEvaluatorId]
  );

  const chosenRecommendation = useMemo(
    () => recommendations.find((rec) => rec.evaluatorId === chosenEvaluatorId) || null,
    [recommendations, chosenEvaluatorId]
  );

  const chosenEvaluatorProfile = useMemo(
    () => allEvaluators.find((ev) => ev.id === chosenEvaluatorId) || null,
    [allEvaluators, chosenEvaluatorId]
  );

  const assignEvaluatorOptions = useMemo(() => {
    const byId = new Map<string, { id: string; name: string; employeeId: string; availabilityStatus: string; score?: number; isSelf: boolean }>();
    for (const rec of recommendations) {
      byId.set(rec.evaluatorId, {
        id: rec.evaluatorId,
        name: rec.evaluatorName,
        employeeId: rec.employeeId,
        availabilityStatus: rec.availabilityStatus,
        score: rec.totalScore,
        isSelf: isSelfEvaluator(rec.evaluatorId),
      });
    }
    for (const ev of allEvaluators) {
      if (byId.has(ev.id)) continue;
      byId.set(ev.id, {
        id: ev.id,
        name: ev.name,
        employeeId: ev.employeeId,
        availabilityStatus: ev.availabilityStatus,
        isSelf: isSelfEvaluator(ev.id),
      });
    }
    return [...byId.values()].sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return (b.score ?? -1) - (a.score ?? -1);
    });
  }, [recommendations, allEvaluators, isSelfEvaluator]);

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
          ...(isMainAdmin ? { Team: allEvaluators.find(e => e.id === recommendation.evaluatorId)?.team || 'Unassigned' } : { Department: recommendation.department }),
          'Total Score': recommendation.totalScore,
          'Skill Match': recommendation.skillMatchScore,
          Experience: recommendation.experienceScore,
          Preference: recommendation.preferenceScore,
          Availability: recommendation.availabilityScore,
          Eligible: recommendation.isEligible,
          'Disqualifier Reason': recommendation.disqualifierReason,
          'Matched Skills': (recommendation.matchedSkills || []).map((skill) => `${skill.skillName} (${skill.evaluatorExperienceYears}y, ${skill.expertiseLevel})`),
          'Missing Skills': recommendation.missingSkills || [],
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
    const isTop = Boolean(topRecommendation && evalId === topRecommendation.evaluatorId);
    const selfAssign = isSelfEvaluator(evalId);
    setChosenEvaluatorId(evalId);
    setChosenScore(rec?.totalScore ?? recommendations.find((row) => row.evaluatorId === evalId)?.totalScore);
    setIsManualOverride(manualOverride || !isTop);
    setOverrideReason(
      manualOverride
        ? 'Admin manual selection override'
        : selfAssign && !isTop
          ? 'Technical Evaluator Admin self-assignment'
          : !isTop
            ? 'Selected alternative recommended evaluator'
            : ''
    );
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
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: isTechEvaluatorAdmin ? 'flex-start' : 'flex-start',
          gap: 2,
          mb: isTechEvaluatorAdmin ? 2 : 3,
          ...(isTechEvaluatorAdmin
            ? {
                p: { xs: 1.75, md: 2 },
                borderRadius: '14px',
                border: '1px solid var(--color-border-subtle)',
                background:
                  'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
                boxShadow: 'var(--color-glass-shadow)',
              }
            : {}),
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          {isTechEvaluatorAdmin && (
            <Typography
              variant="overline"
              sx={{
                color: 'var(--color-success-text)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                fontSize: '0.68rem',
              }}
            >
              {isTechEvaluatorAdmin ? 'Workload & Switching' : 'Evaluation Assignment'}
            </Typography>
          )}
          <Typography
            variant="h4"
            sx={{
              fontWeight: isTechEvaluatorAdmin ? 800 : 700,
              fontSize: { xs: '1.35rem', md: isTechEvaluatorAdmin ? '1.65rem' : '1.7rem' },
              letterSpacing: isTechEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.2,
            }}
          >
            {pageTab === 'workload'
              ? 'Evaluator Daily Workload & Candidate Schedule'
              : pageTab === 'switching'
                ? 'Evaluator Switching Requests'
                : 'Evaluator Recommendation & Assignment'}
          </Typography>
        </Box>
        {pageTab === 'matching' && !isTechEvaluatorAdmin && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, flexShrink: 0, alignItems: 'center' }}>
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
        value={pageTab === 'matching' && isTechEvaluatorAdmin ? 'workload' : pageTab}
        onChange={(_, value) => setPageTab(value)}
        sx={{
          mb: isTechEvaluatorAdmin ? 2.5 : 2.5,
          borderBottom: '1px solid var(--color-border)',
          minHeight: 44,
          '& .MuiTab-root': {
            minHeight: isTechEvaluatorAdmin ? 44 : 46,
            px: 2.25,
            textTransform: 'none',
            fontWeight: 700,
            fontSize: isTechEvaluatorAdmin ? '0.875rem' : undefined,
          },
        }}
      >
        {!isTechEvaluatorAdmin && (
          <Tab value="matching" label="Evaluator Recommendation & Assignment" />
        )}
        <Tab value="workload" label="Evaluator Daily Workload & Candidate Schedule" />
        <Tab value="switching" label="Evaluator Switching Requests" />
      </Tabs>

      {pageTab === 'workload' && (
        <Box
          sx={
            isTechEvaluatorAdmin
              ? {
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '10px',
                  },
                }
              : undefined
          }
        >
          <EvaluatorDailyWorkloadPanel
            hideTitle={isTechEvaluatorAdmin}
            allowAssign={isTechEvaluatorAdmin}
            selfEvaluatorId={selfEvaluatorId}
          />
        </Box>
      )}

      {pageTab === 'matching' && (
        isTechEvaluatorAdmin ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Paper
            sx={{
              p: { xs: 2, md: 2.5 },
              border: '1px solid var(--color-border-subtle)',
              borderRadius: '16px',
              background: 'var(--color-card-gloss)',
              boxShadow: 'var(--color-glass-shadow)',
              '& .MuiOutlinedInput-root': {
                borderRadius: '10px',
                backgroundColor: 'var(--color-bg-subtle)',
              },
            }}
          >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.3 }}>
                  Assignable candidates
                </Typography>
              </Box>
              <Chip
                label={`Awaiting assignment · ${teAdminStatusCounts.assignable}`}
                sx={{
                  fontWeight: 700,
                  color: '#5b21b6',
                  bgcolor: 'color-mix(in srgb, #8b5cf6 14%, transparent)',
                  border: '1px solid color-mix(in srgb, #8b5cf6 55%, var(--color-border))',
                }}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.65fr) minmax(160px, 0.55fr)' }, gap: 1.5, alignItems: 'center' }}>
              <TextField
                select
                size="small"
                label="Candidate"
                value={selectedCandidateId}
                disabled={filteredCandidates.length === 0}
                slotProps={{
                  select: {
                    renderValue: (value: unknown) => {
                      const selected = filteredCandidates.find((c) => c.id === value) || candidates.find((c) => c.id === value);
                      if (!selected) return 'No assignable candidates';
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
                  <MenuItem key={c.id} value={c.id} sx={{ py: 1, gap: 1, justifyContent: 'space-between' }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{c.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{c.clientName} · {c.appliedPosition}</Typography>
                    </Box>
                    <StatusBadge status={c.evaluationStatus} />
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                size="small"
                label="Interview Duration"
                value={durationMins}
                onChange={(e) => setDurationMins(Number(e.target.value))}
              >
                {[30, 45, 60, 90, 120].map((d) => (
                  <MenuItem key={d} value={d}>{d} mins</MenuItem>
                ))}
              </TextField>
            </Box>

            {activeCandidate && (
              <Box
                sx={{
                  mt: 2,
                  p: { xs: 1.75, md: 2 },
                  borderRadius: '12px',
                  border: '1px solid color-mix(in srgb, #8b5cf6 35%, var(--color-border))',
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, #8b5cf6 8%, transparent), color-mix(in srgb, var(--color-bg-subtle) 85%, transparent))',
                }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.02em' }}>
                      {activeCandidate.name}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 0.35 }}>
                      {activeCandidate.appliedPosition} · {activeCandidate.clientName} · {activeCandidate.requiredExperienceYears} yrs required
                    </Typography>
                  </Box>
                  <StatusBadge status={activeCandidate.evaluationStatus} />
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {(activeCandidate.primarySkills || []).map((s) => (
                    <Chip
                      key={`p-${s}`}
                      size="small"
                      label={s}
                      sx={{
                        fontWeight: 700,
                        bgcolor: 'color-mix(in srgb, var(--color-primary) 14%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--color-primary) 35%, transparent)',
                      }}
                    />
                  ))}
                  {(activeCandidate.secondarySkills || []).map((s) => (
                    <Chip
                      key={`s-${s}`}
                      size="small"
                      variant="outlined"
                      label={s}
                      sx={{ fontWeight: 600, borderColor: 'color-mix(in srgb, #6366f1 40%, var(--color-border))' }}
                    />
                  ))}
                </Box>
              </Box>
            )}

            {filteredCandidates.length === 0 && (
              <Alert severity="success" sx={{ mt: 2, borderRadius: '10px' }}>
                No candidates awaiting evaluator assignment. Completed evaluations are available in Evaluation Review & Approval.
              </Alert>
            )}
          </Paper>

          {loadingRecs && <LinearProgress sx={{ borderRadius: 2 }} />}

          {!loadingRecs && selectedCandidateId && recommendations.length === 0 ? (
            <Alert severity="warning" sx={{ borderRadius: '12px' }}>
              No eligible evaluators matched this candidate&apos;s skills and availability. Use Manual Evaluator Override to pick another team member.
            </Alert>
          ) : !loadingRecs && selectedCandidateId ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 1.25 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
                  Evaluator recommendations
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  Weighted match · skills {weights.skillWeight}% · experience {weights.experienceWeight}% · preference {weights.preferenceWeight}% · availability {weights.availabilityWeight}%
                </Typography>
              </Box>

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 2,
                  alignItems: 'stretch',
                }}
              >
                {recommendations.map((rec, index) => {
                  const selfRec = isSelfEvaluator(rec.evaluatorId);
                  const bestMatch = index === 0 && rec.isEligible;
                  const experienceYears =
                    rec.overallExperienceYears ??
                    allEvaluators.find((ev) => ev.id === rec.evaluatorId)?.overallExperienceYears;
                  const expertise =
                    rec.expertiseLevel ||
                    allEvaluators.find((ev) => ev.id === rec.evaluatorId)?.expertiseLevel;

                  return (
                    <Paper
                      key={rec.evaluatorId}
                      sx={{
                        p: { xs: 2, md: 2.25 },
                        borderRadius: '16px',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        border: '1px solid var(--color-border-subtle)',
                        boxShadow: 'var(--color-glass-shadow)',
                        background: 'var(--color-card-gloss)',
                        transition: 'border-color 160ms ease',
                        '&:hover': { borderColor: 'color-mix(in srgb, var(--color-primary) 40%, var(--color-border))' },
                      }}
                    >
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 2, flex: 1 }}>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.25, minHeight: 28 }}>
                            {bestMatch && (
                              <Chip size="small" color="primary" icon={<AutoAwesomeOutlinedIcon />} label="Best Match" sx={{ fontWeight: 800 }} />
                            )}
                            {selfRec ? (
                              <Chip size="small" color="success" icon={<PersonOutlinedIcon />} label="You · Self-assignment" sx={{ fontWeight: 700 }} />
                            ) : (
                              <Chip size="small" variant="outlined" icon={<GroupsOutlinedIcon />} label="Team member" sx={{ fontWeight: 600 }} />
                            )}
                            <StatusBadge status={rec.availabilityStatus} />
                          </Box>
                          <Typography variant="h6" sx={{ fontWeight: 800, fontSize: '1.05rem', letterSpacing: '-0.02em' }}>
                            {rec.evaluatorName}{selfRec ? ' (You)' : ''}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.35 }}>
                            {rec.employeeId} · {isMainAdmin ? allEvaluators.find(e => e.id === rec.evaluatorId)?.team || 'Unassigned' : rec.department}
                            {experienceYears != null ? ` · ${experienceYears} yrs` : ''}
                            {expertise ? ` · ${expertise}` : ''}
                          </Typography>
                          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 1, lineHeight: 1.45 }}>
                            {rec.reason}
                          </Typography>
                        </Box>

                        <Box
                          sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 1,
                            minWidth: 120,
                            p: 1.25,
                            borderRadius: '12px',
                            background: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-subtle))',
                          }}
                        >
                          <Box sx={{ textAlign: 'right' }}>
                            <Typography
                              variant="h4"
                              className="tabular-nums"
                              sx={{ fontWeight: 800, fontSize: '1.85rem', lineHeight: 1, color: 'var(--color-primary)' }}
                            >
                              {rec.totalScore}%
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Match</Typography>
                          </Box>
                          {canAssignCandidate && (
                            <Button
                              fullWidth
                              size="small"
                              variant="contained"
                              disabled={!rec.isEligible}
                              onClick={() => openAssignDialog(rec, false)}
                              sx={{ fontWeight: 700, textTransform: 'none' }}
                            >
                              {selfRec ? 'Assign to Me' : 'Assign'}
                            </Button>
                          )}
                        </Box>
                      </Box>

                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' },
                          gap: 1.5,
                          mt: 2,
                          pt: 2,
                          borderTop: '1px solid var(--color-border-subtle)',
                        }}
                      >
                        {[
                          { label: 'Skills', val: rec.skillMatchScore, color: '#16a34a' },
                          { label: 'Experience', val: rec.experienceScore, color: '#2563eb' },
                          { label: 'Preference', val: rec.preferenceScore, color: '#7c3aed' },
                          { label: 'Availability', val: rec.availabilityScore, color: '#0891b2' },
                        ].map((m) => (
                          <Box key={m.label}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.4 }}>
                              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{m.label}</Typography>
                              <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 800 }}>{m.val}%</Typography>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={m.val}
                              sx={{
                                height: 6,
                                borderRadius: 3,
                                bgcolor: 'color-mix(in srgb, var(--color-border) 70%, transparent)',
                                '& .MuiLinearProgress-bar': { bgcolor: m.color, borderRadius: 3 },
                              }}
                            />
                          </Box>
                        ))}
                      </Box>

                      {((rec.matchedSkills?.length || 0) > 0 || (rec.missingSkills?.length || 0) > 0) && (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 2 }}>
                          {(rec.matchedSkills || []).map((ms) => (
                            <Chip
                              key={ms.skillName}
                              size="small"
                              icon={<CheckCircleOutlineIcon />}
                              label={`${ms.skillName} · ${ms.evaluatorExperienceYears}y`}
                              sx={{
                                fontWeight: 600,
                                bgcolor: 'color-mix(in srgb, #16a34a 10%, transparent)',
                                border: '1px solid color-mix(in srgb, #16a34a 30%, transparent)',
                              }}
                            />
                          ))}
                          {(rec.missingSkills || []).map((miss) => (
                            <Chip
                              key={miss}
                              size="small"
                              icon={<WarningAmberOutlinedIcon />}
                              label={`Missing: ${miss}`}
                              color="warning"
                              variant="outlined"
                            />
                          ))}
                        </Box>
                      )}
                    </Paper>
                  );
                })}
              </Box>
            </Box>
          ) : null}
        </Box>
      ) : (
        <>
      {/* Non–TE Admin: original candidate & slot controls */}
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

          <TextField
            select
            size="small"
            label="Meeting Platform"
            value={meetingPlatform}
            onChange={(e) => setMeetingPlatform(e.target.value as MeetingPlatformType)}
          >
            {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
          </TextField>

          <FormControlLabel
            control={<Switch size="small" checked={includeUnavailable} onChange={(e) => setIncludeUnavailable(e.target.checked)} />}
            label={<Typography variant="caption">Show Excluded</Typography>}
          />
        </Box>

        <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid var(--color-border-subtle)' }}>
          <DateRangeFilter
            label="Evaluation Request / Candidate Date"
            autoApply={isTechEvaluatorAdmin}
            hideActionButtons={isTechEvaluatorAdmin}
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
              {(activeCandidate.primarySkills || []).map((s) => (
                <Chip key={s} size="small" color="primary" label={`Primary: ${s}`} />
              ))}
              {(activeCandidate.secondarySkills || []).map((s) => (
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
          {recommendations.map((rec, index) => {
            const bestMatch = index === 0 && rec.isEligible;
            return (
            <Paper
              key={rec.evaluatorId}
              sx={{
                p: { xs: 2.25, md: 3 },
                borderRadius: '12px',
                border: bestMatch ? '2px solid var(--color-primary)' : '1px solid var(--color-border)',
                opacity: rec.isEligible ? 1 : 0.72,
                boxShadow: 'var(--color-glass-shadow)',
              }}
            >
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3, mb: 2.5 }}>
                <Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    {bestMatch && (
                      <Chip size="small" color="primary" icon={<AutoAwesomeOutlinedIcon />} label="Top Recommendation" sx={{ fontWeight: 700 }} />
                    )}
                    <Typography variant="h6" sx={{ fontWeight: 700 }}>
                      {rec.evaluatorName}
                    </Typography>
                    <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                      {rec.employeeId} · {isMainAdmin ? allEvaluators.find(e => e.id === rec.evaluatorId)?.team || 'Unassigned' : rec.department} · {rec.timezone}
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
                      variant={bestMatch ? 'contained' : 'outlined'}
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

              {((rec.matchedSkills?.length || 0) > 0 || (rec.missingSkills?.length || 0) > 0) && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
                  {(rec.matchedSkills || []).map((ms) => (
                    <Chip
                      key={ms.skillName}
                      size="small"
                      icon={<CheckCircleOutlineIcon />}
                      label={`${ms.skillName}: ${ms.evaluatorExperienceYears}y (${ms.expertiseLevel}, Rank #${ms.preferenceRank})`}
                      variant="outlined"
                    />
                  ))}
                  {(rec.missingSkills || []).map((miss) => (
                    <Chip key={miss} size="small" icon={<WarningAmberOutlinedIcon />} label={`Missing: ${miss}`} color="warning" variant="outlined" />
                  ))}
                </Box>
              )}
            </Paper>
            );
          })}
        </Box>
      )}
      </>
        )
      )}

              {pageTab === 'switching' && (
                isTechEvaluatorAdmin ? (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    <Paper
                      sx={{
                        border: '1px solid var(--color-border-subtle)',
                        borderRadius: '16px',
                        boxShadow: 'var(--color-glass-shadow)',
                        overflow: 'hidden',
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.25,
                          px: 2,
                          py: 1.75,
                          borderBottom: '1px solid var(--color-border-subtle)',
                          background: 'color-mix(in srgb, var(--color-bg-subtle) 88%, #3B82F6 4%)',
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>
                            Switch Requests
                          </Typography>
                          <Chip
                            size="small"
                            label={`${pendingSwitchRequests.length} pending`}
                            sx={{
                              fontWeight: 700,
                              bgcolor: pendingSwitchRequests.length
                                ? 'color-mix(in srgb, #f59e0b 16%, transparent)'
                                : 'var(--color-bg-subtle)',
                              border: '1px solid color-mix(in srgb, #f59e0b 40%, var(--color-border))',
                            }}
                          />
                        </Box>
                        <TextField
                          select
                          size="small"
                          label="Request Status"
                          value={switchStatusFilter}
                          onChange={(event) => setSwitchStatusFilter(event.target.value)}
                          sx={{
                            minWidth: 160,
                            '& .MuiOutlinedInput-root': {
                              borderRadius: '10px',
                              backgroundColor: 'var(--color-bg-card)',
                            },
                          }}
                        >
                          <MenuItem value="All">All Requests</MenuItem>
                          <MenuItem value="Requested">Requested</MenuItem>
                          <MenuItem value="Pending">Pending</MenuItem>
                          <MenuItem value="Reassigned">Reassigned</MenuItem>
                          <MenuItem value="Rejected">Rejected</MenuItem>
                        </TextField>
                      </Box>

                      {filteredSwitchRequests.length === 0 ? (
                        <Box sx={{ p: 2.25 }}>
                          <Alert severity="success" sx={{ borderRadius: '12px' }}>
                            No switch requests for this status. When a request arrives, use View Details to Approve, Reassign, or Reject.
                          </Alert>
                        </Box>
                      ) : (
                        <Box sx={{ overflowX: 'auto' }}>
                          <Box
                            component="table"
                            sx={{
                              width: '100%',
                              minWidth: 860,
                              borderCollapse: 'collapse',
                              '& th': {
                                textAlign: 'left',
                                px: 2,
                                py: 1.25,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                letterSpacing: '0.04em',
                                textTransform: 'uppercase',
                                color: 'var(--color-text-secondary)',
                                borderBottom: '1px solid var(--color-border)',
                                backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 90%, transparent)',
                                whiteSpace: 'nowrap',
                              },
                              '& td': {
                                px: 2,
                                py: 1.5,
                                borderBottom: '1px solid var(--color-border-subtle)',
                                verticalAlign: 'middle',
                                fontSize: '0.86rem',
                              },
                              '& tbody tr:nth-of-type(even)': {
                                backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 45%, transparent)',
                              },
                              '& tbody tr:hover': {
                                backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover))',
                              },
                            }}
                          >
                            <Box component="thead">
                              <Box component="tr">
                                <Box component="th">Candidate</Box>
                                <Box component="th">Current Evaluator</Box>
                                <Box component="th">Requested Evaluator</Box>
                                <Box component="th">Request Date</Box>
                                <Box component="th">Status</Box>
                                <Box component="th" sx={{ textAlign: 'right !important' }}>Actions</Box>
                              </Box>
                            </Box>
                            <Box component="tbody">
                              {filteredSwitchRequests.map((request) => (
                                <Box component="tr" key={String(request.id)}>
                                  <Box component="td">
                                    <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                                      {String(request.candidateName)}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                                      {String(request.candidateId)} · {String(request.appliedPosition || '—')}
                                    </Typography>
                                  </Box>
                                  <Box component="td">
                                    <Typography variant="body2">{String(request.requestedByEvaluatorName)}</Typography>
                                  </Box>
                                  <Box component="td">
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                      {String(request.requestedEvaluatorName || 'Admin selection required')}
                                    </Typography>
                                  </Box>
                                  <Box component="td">
                                    <Typography variant="body2" className="tabular-nums">
                                      {formatDateTime(String(request.createdAt))}
                                    </Typography>
                                  </Box>
                                  <Box component="td">
                                    <StatusBadge
                                      status={
                                        request.status === 'Declined'
                                          ? 'Rejected'
                                          : request.status === 'Approved'
                                            ? 'Reassigned'
                                            : request.status === 'Pending Admin Review'
                                              ? 'Pending'
                                              : String(request.status)
                                      }
                                    />
                                  </Box>
                                  <Box component="td">
                                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                                      <Button
                                        size="small"
                                        variant="contained"
                                        onClick={() => openSwitchRequestDetails(request)}
                                        sx={{ fontWeight: 700, textTransform: 'none' }}
                                      >
                                        View Details
                                      </Button>
                                    </Box>
                                  </Box>
                                </Box>
                              ))}
                            </Box>
                          </Box>
                        </Box>
                      )}
                    </Paper>

                    <Paper
                      sx={{
                        border: '1px solid var(--color-border-subtle)',
                        borderRadius: '16px',
                        boxShadow: 'var(--color-glass-shadow)',
                        overflow: 'hidden',
                        background: 'color-mix(in srgb, var(--color-bg-subtle) 55%, var(--color-bg-card))',
                      }}
                    >
                      <Box
                        role="button"
                        tabIndex={0}
                        aria-expanded={switchHistoryExpanded}
                        aria-label={switchHistoryExpanded ? 'Collapse switch history' : 'Expand switch history'}
                        onClick={() => setSwitchHistoryExpanded((open) => !open)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSwitchHistoryExpanded((open) => !open);
                          }
                        }}
                        sx={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          gap: 1.5,
                          px: 2,
                          py: 1.5,
                          cursor: 'pointer',
                          userSelect: 'none',
                          '&:hover': { backgroundColor: 'color-mix(in srgb, var(--color-bg-hover) 70%, transparent)' },
                        }}
                      >
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                              Switch History
                            </Typography>
                            <Chip
                              size="small"
                              label={`${sortedSwitchHistory.length} record${sortedSwitchHistory.length === 1 ? '' : 's'}`}
                              sx={{ height: 22, fontWeight: 700, fontSize: '0.7rem' }}
                            />
                          </Box>
                          {!switchHistoryExpanded && (
                            <Typography
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: 'block', mt: 0.6, lineHeight: 1.45 }}
                            >
                              {latestSwitchHistory ? (
                                <>
                                  <strong>{String(latestSwitchHistory.candidateName || 'Candidate')}</strong>
                                  {' · '}
                                  {String(latestSwitchHistory.originalEvaluatorName)} → {String(latestSwitchHistory.replacementEvaluatorName)}
                                  {' · '}
                                  {formatDateTime(String(latestSwitchHistory.switchedAt))}
                                  {latestSwitchHistory.initiatedBy ? ` · ${String(latestSwitchHistory.initiatedBy)}` : ''}
                                </>
                              ) : (
                                'No completed switches yet.'
                              )}
                            </Typography>
                          )}
                        </Box>
                        <Box
                          aria-hidden
                          sx={{
                            mt: 0.15,
                            color: 'var(--color-text-secondary)',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          {switchHistoryExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                        </Box>
                      </Box>

                      <Collapse in={switchHistoryExpanded} timeout="auto" unmountOnExit>
                        <Box sx={{ px: 2, pb: 2, pt: 0.25 }}>
                          {sortedSwitchHistory.length === 0 ? (
                            <Typography variant="caption" color="text.secondary">
                              Completed and admin-initiated switches will appear here.
                            </Typography>
                          ) : (
                            <Box
                              sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 0,
                                border: '1px solid var(--color-border-subtle)',
                                borderRadius: '12px',
                                overflow: 'hidden',
                                background: 'var(--color-bg-card)',
                              }}
                            >
                              {sortedSwitchHistory.map((record, index) => (
                                <Box
                                  key={String(record.id)}
                                  sx={{
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.2fr) minmax(0, 1.4fr) auto' },
                                    gap: { xs: 0.35, md: 1.5 },
                                    alignItems: 'center',
                                    px: 1.75,
                                    py: 1.25,
                                    borderTop: index === 0 ? 'none' : '1px solid var(--color-border-subtle)',
                                  }}
                                >
                                  <Box sx={{ minWidth: 0 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                                      {String(record.candidateName || 'Candidate')}
                                    </Typography>
                                    {record.appliedPosition ? (
                                      <Typography variant="caption" color="text.secondary">
                                        {String(record.appliedPosition)}
                                      </Typography>
                                    ) : null}
                                  </Box>
                                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', lineHeight: 1.4 }}>
                                    {String(record.originalEvaluatorName)} → {String(record.replacementEvaluatorName)}
                                    {record.initiatedBy ? (
                                      <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.2 }}>
                                        {String(record.initiatedBy)}
                                      </Typography>
                                    ) : null}
                                  </Typography>
                                  <Typography
                                    variant="caption"
                                    className="tabular-nums"
                                    sx={{ color: 'var(--color-text-secondary)', whiteSpace: 'nowrap', justifySelf: { md: 'end' } }}
                                  >
                                    {formatDateTime(String(record.switchedAt))}
                                  </Typography>
                                </Box>
                              ))}
                            </Box>
                          )}
                        </Box>
                      </Collapse>
                    </Paper>
                  </Box>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 1.5,
                      }}
                    >
                      <Box sx={{ minWidth: 0, pr: 1 }}>
                        <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em', fontSize: '1.1rem' }}>
                          Evaluator Switching Requests
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35, maxWidth: 560 }}>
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
                )
              )}

      {isTechEvaluatorAdmin && (
        <Dialog open={adminReassignOpen} onClose={() => !adminReassignSubmitting && setAdminReassignOpen(false)} maxWidth="sm" fullWidth>
          <DialogTitle sx={{ fontWeight: 800 }}>Admin-Initiated Reassignment</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Alert severity="info" sx={{ borderRadius: '10px' }}>
              This updates the live assignment immediately. No evaluator switching request or approval is required.
            </Alert>

            <TextField
              select
              label="Candidate"
              value={adminReassignCandidateId}
              onChange={(event) => {
                setAdminReassignCandidateId(event.target.value);
                setAdminReassignEvaluatorId('');
              }}
              required
            >
              {adminReassignCandidates.map((candidate) => (
                <MenuItem key={candidate.id} value={candidate.id}>
                  {candidate.name} · {candidate.clientName} — {candidate.assignedEvaluatorName || 'Unassigned'}
                </MenuItem>
              ))}
            </TextField>

            {adminReassignCandidate && (
              <Paper
                variant="outlined"
                sx={{
                  p: 1.75,
                  borderRadius: '12px',
                  borderColor: 'color-mix(in srgb, #8b5cf6 40%, var(--color-border))',
                  bgcolor: 'color-mix(in srgb, #8b5cf6 8%, transparent)',
                }}
              >
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>
                  Current evaluator
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 800, mt: 0.35 }}>
                  {adminReassignCandidate.assignedEvaluatorName || '—'}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {adminReassignCandidate.name} · {adminReassignCandidate.appliedPosition}
                </Typography>
              </Paper>
            )}

            <TextField
              select
              label="New evaluator"
              value={adminReassignEvaluatorId}
              onChange={(event) => setAdminReassignEvaluatorId(event.target.value)}
              required
              disabled={!adminReassignCandidate}
              helperText="Includes team evaluators and your own profile for self-assignment."
            >
              {adminReassignEligibleEvaluators.map((evaluator) => {
                const self = Boolean(selfEvaluatorId && evaluator.id === selfEvaluatorId);
                return (
                  <MenuItem key={evaluator.id} value={evaluator.id}>
                    {self ? 'You · ' : ''}
                    {evaluator.name} ({evaluator.employeeId}) — {evaluator.availabilityStatus}
                    {self ? ' · Self-assignment' : ' · Team member'}
                  </MenuItem>
                );
              })}
            </TextField>

            {adminReassignCandidate && adminReassignSelectedEvaluator && (
              <Alert
                severity="success"
                icon={<SwapHorizOutlinedIcon />}
                sx={{ borderRadius: '10px' }}
              >
                Confirm: <strong>{adminReassignCandidate.name}</strong>
                {' · '}
                <strong>{adminReassignCandidate.assignedEvaluatorName}</strong>
                {' → '}
                <strong>
                  {adminReassignSelectedEvaluator.name}
                  {selfEvaluatorId && adminReassignSelectedEvaluator.id === selfEvaluatorId ? ' (You)' : ''}
                </strong>
              </Alert>
            )}

            <TextField
              label="Reassignment reason"
              value={adminReassignReason}
              onChange={(event) => setAdminReassignReason(event.target.value)}
              multiline
              minRows={2}
              required
              helperText="Saved to switch history for audit."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAdminReassignOpen(false)} disabled={adminReassignSubmitting}>Cancel</Button>
            <Button
              variant="contained"
              startIcon={<SwapHorizOutlinedIcon />}
              disabled={
                adminReassignSubmitting ||
                !adminReassignCandidateId ||
                !adminReassignEvaluatorId ||
                !adminReassignReason.trim()
              }
              onClick={() => void handleAdminReassign()}
              sx={{ fontWeight: 700, textTransform: 'none' }}
            >
              {adminReassignSubmitting ? 'Reassigning…' : 'Confirm Reassignment'}
            </Button>
          </DialogActions>
        </Dialog>
      )}

      <Dialog
        open={Boolean(selectedSwitchRequest)}
        onClose={() => {
          if (detailsResolving) return;
          setSelectedSwitchRequest(null);
          setDetailsReassignMode(false);
          setDetailsReplacementEvaluatorId('');
          setDetailsSwitchNotes('');
        }}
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
                <Typography variant="body2">
                  <strong>Status:</strong>{' '}
                  {selectedSwitchRequest.status === 'Declined'
                    ? 'Rejected'
                    : selectedSwitchRequest.status === 'Approved'
                      ? 'Reassigned'
                      : String(selectedSwitchRequest.status)}
                </Typography>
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
              {isTechEvaluatorAdmin && selectedSwitchRequest.status === 'Pending Admin Review' && (
                <Alert
                  severity={isRequestedEvaluatorAvailable ? 'success' : 'warning'}
                  sx={{ borderRadius: '10px' }}
                >
                  {isRequestedEvaluatorAvailable ? (
                    <>
                      Requested evaluator <strong>{String(selectedSwitchRequest.requestedEvaluatorName)}</strong> is available.
                      Use <strong>Approve</strong> to assign them, or <strong>Reassign</strong> to choose someone else.
                    </>
                  ) : (
                    <>
                      Requested evaluator{' '}
                      <strong>{String(selectedSwitchRequest.requestedEvaluatorName || 'is not set')}</strong>
                      {selectedRequestedEvaluator
                        ? ` is ${selectedRequestedEvaluator.availabilityStatus.toLowerCase()}.`
                        : ' is unavailable.'}{' '}
                      Use <strong>Reassign</strong> to select another available evaluator in this popup.
                    </>
                  )}
                </Alert>
              )}
              {isTechEvaluatorAdmin && detailsReassignMode && selectedSwitchRequest.status === 'Pending Admin Review' && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Reassign to another evaluator</Typography>
                  <TextField
                    select
                    size="small"
                    label="Available Evaluator"
                    value={detailsReplacementEvaluatorId}
                    onChange={(event) => setDetailsReplacementEvaluatorId(event.target.value)}
                    required
                  >
                    {detailsEligibleReplacementEvaluators
                      .filter((evaluator) => evaluator.id !== String(selectedSwitchRequest.requestedEvaluatorId || ''))
                      .map((evaluator) => (
                        <MenuItem key={evaluator.id} value={evaluator.id}>
                          {evaluator.name} ({evaluator.employeeId}) — {evaluator.availabilityStatus}
                        </MenuItem>
                      ))}
                  </TextField>
                  <TextField
                    label="Reassignment Notes"
                    value={detailsSwitchNotes}
                    onChange={(event) => setDetailsSwitchNotes(event.target.value)}
                    multiline
                    minRows={2}
                    size="small"
                  />
                </Box>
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
            <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Button
                onClick={() => {
                  setSelectedSwitchRequest(null);
                  setDetailsReassignMode(false);
                  setDetailsReplacementEvaluatorId('');
                  setDetailsSwitchNotes('');
                }}
                disabled={detailsResolving}
              >
                Close
              </Button>
              {selectedSwitchRequest.status === 'Pending Admin Review' && (
                <>
                  <Button
                    color="error"
                    disabled={detailsResolving}
                    onClick={() => {
                      const request = selectedSwitchRequest;
                      setSelectedSwitchRequest(null);
                      setDetailsReassignMode(false);
                      openRejectSwitch(request);
                    }}
                  >
                    Reject
                  </Button>
                  {isTechEvaluatorAdmin ? (
                    <>
                      <Button
                        variant={detailsReassignMode ? 'contained' : 'outlined'}
                        color={detailsReassignMode ? 'primary' : 'inherit'}
                        disabled={detailsResolving}
                        onClick={() => {
                          setDetailsReassignMode((open) => {
                            if (open) {
                              setDetailsReplacementEvaluatorId('');
                              return false;
                            }
                            setDetailsReplacementEvaluatorId('');
                            return true;
                          });
                        }}
                        sx={{ fontWeight: 700, textTransform: 'none' }}
                      >
                        {detailsReassignMode ? 'Cancel Reassign' : 'Reassign'}
                      </Button>
                      {detailsReassignMode ? (
                        <Button
                          variant="contained"
                          disabled={detailsResolving || !detailsReplacementEvaluatorId}
                          onClick={() => void handleDetailsReassign()}
                          sx={{ fontWeight: 700, textTransform: 'none' }}
                        >
                          {detailsResolving ? 'Reassigning…' : 'Confirm Reassign'}
                        </Button>
                      ) : (
                        <Button
                          variant="contained"
                          disabled={detailsResolving || !isRequestedEvaluatorAvailable}
                          onClick={() => void handleDetailsApproveRequested()}
                          sx={{ fontWeight: 700, textTransform: 'none' }}
                        >
                          {detailsResolving ? 'Approving…' : 'Approve'}
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button
                      variant="contained"
                      onClick={() => {
                        setSelectedSwitchRequest(null);
                        openApproveSwitch(selectedSwitchRequest);
                      }}
                    >
                      Approve & Reassign
                    </Button>
                  )}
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
                {activeCandidate.requiredExperienceYears ? ` · Required exp: ${activeCandidate.requiredExperienceYears} yrs` : ''}
              </Alert>
            )}

            {isTechEvaluatorAdmin && chosenEvaluatorId && (
              <Alert
                severity={isSelfEvaluator(chosenEvaluatorId) ? 'success' : 'info'}
                icon={isSelfEvaluator(chosenEvaluatorId) ? <PersonOutlinedIcon /> : <GroupsOutlinedIcon />}
              >
                {isSelfEvaluator(chosenEvaluatorId) ? (
                  <>
                    <strong>Self-assignment:</strong> you will personally conduct this interview
                    {chosenRecommendation ? ` · Match ${chosenRecommendation.totalScore}%` : ''}.
                  </>
                ) : (
                  <>
                    <strong>Team assignment:</strong>{' '}
                    {chosenRecommendation?.evaluatorName || chosenEvaluatorProfile?.name || 'Selected evaluator'}
                    {chosenRecommendation ? ` · Match ${chosenRecommendation.totalScore}%` : ''}
                    {(chosenRecommendation?.overallExperienceYears ?? chosenEvaluatorProfile?.overallExperienceYears) != null &&
                      ` · ${chosenRecommendation?.overallExperienceYears ?? chosenEvaluatorProfile?.overallExperienceYears} yrs`}
                    {(chosenRecommendation?.expertiseLevel || chosenEvaluatorProfile?.expertiseLevel) &&
                      ` · ${chosenRecommendation?.expertiseLevel || chosenEvaluatorProfile?.expertiseLevel}`}
                  </>
                )}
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
                const nextId = e.target.value;
                setChosenEvaluatorId(nextId);
                const matched = recommendations.find((rec) => rec.evaluatorId === nextId);
                setChosenScore(matched?.totalScore);
                if (!topRecommendation || nextId !== topRecommendation.evaluatorId) {
                  setIsManualOverride(true);
                  if (isTechEvaluatorAdmin && isSelfEvaluator(nextId)) {
                    setOverrideReason((prev) => prev || 'Technical Evaluator Admin self-assignment');
                  }
                } else {
                  setIsManualOverride(false);
                  setOverrideReason('');
                }
              }}
              required
            >
              {(isTechEvaluatorAdmin ? assignEvaluatorOptions : allEvaluators.map((ev) => ({
                id: ev.id,
                name: ev.name,
                employeeId: ev.employeeId,
                availabilityStatus: ev.availabilityStatus,
                score: undefined as number | undefined,
                isSelf: false,
              }))).map((ev) => (
                <MenuItem key={ev.id} value={ev.id}>
                  {ev.isSelf ? 'You · ' : ''}
                  {ev.name} ({ev.employeeId})
                  {ev.score != null ? ` — ${ev.score}%` : ''}
                  {' — '}
                  {ev.availabilityStatus}
                  {ev.isSelf ? ' · Self-assignment' : isTechEvaluatorAdmin ? ' · Team member' : ''}
                </MenuItem>
              ))}
            </TextField>

            {isTechEvaluatorAdmin && (
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.5 }}>
                <TextField
                  label="Interview Date"
                  type="date"
                  slotProps={{ inputLabel: { shrink: true } }}
                  value={schedDate}
                  onChange={(e) => setSchedDate(e.target.value)}
                  required
                />
                <TextField
                  label="Start Time (UTC)"
                  type="time"
                  value={schedStartTime}
                  onChange={(e) => setSchedStartTime(e.target.value)}
                  required
                />
                <TextField
                  select
                  label="Duration"
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                >
                  {[30, 45, 60, 90, 120].map((d) => (
                    <MenuItem key={d} value={d}>{d} mins</MenuItem>
                  ))}
                </TextField>
              </Box>
            )}

            <Box sx={{ display: 'grid', gridTemplateColumns: isTechEvaluatorAdmin ? '1fr' : '1fr 1fr', gap: 1.5 }}>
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
              {submitting
                ? 'Scheduling...'
                : isTechEvaluatorAdmin && isSelfEvaluator(chosenEvaluatorId)
                  ? 'Confirm Self-Assignment & Schedule'
                  : 'Confirm Assignment & Schedule'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

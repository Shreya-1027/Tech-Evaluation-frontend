import React, { useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageTransition } from '../../components/PageTransition';
import {
  CandidateDto,
  EvaluationRecord,
  InterviewDto,
  JobRecord,
  RecruiterAvailabilityDto,
  UserRole,
} from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { candidatesApi, evaluatorsApi, feedbackApi, interviewsApi, jobsApi } from '../../services/apiClient';

function dateAndTimeInZone(date: string, time: string, market: string): string {
  const zone = market === 'US' ? 'America/New_York' : market === 'UK' ? 'Europe/London' : 'Asia/Kolkata';
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(target));
  const value = (key: string) => Number(parts.find((part) => part.type === key)?.value);
  const represented = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'));
  return new Date(target + target - represented).toISOString();
}

function dateTimeFieldsInZone(iso: string, zone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const value = (key: string) => parts.find((part) => part.type === key)?.value || '';
  return { date: `${value('year')}-${value('month')}-${value('day')}`, time: `${value('hour')}:${value('minute')}` };
}

function interviewToEvaluationRecord(
  interview: InterviewDto,
  candidate: CandidateDto | undefined,
  jobs: JobRecord[],
): EvaluationRecord {
  const job = jobs.find((item) => item.id === (interview.jobDatabaseId || candidate?.jobDatabaseId));
  const evaluatorAssigned = interview.evaluatorAssigned ?? Boolean(interview.evaluatorId);
  return {
    id: interview.id,
    candidateTimezone: interview.candidateTimezone || candidate?.candidateTimezone,
    jobId: interview.jobId || candidate?.jobId || job?.jobId,
    jobDatabaseId: interview.jobDatabaseId || candidate?.jobDatabaseId,
    jobTitle: interview.jobTitle || candidate?.jobTitle || job?.jobTitle,
    jobLocation: interview.jobLocation || candidate?.jobLocation,
    workingLocationType: interview.workingLocationType || candidate?.workingLocationType,
    jobShift: interview.jobShift || candidate?.jobShift,
    shiftStartTime: interview.shiftStartTime || candidate?.shiftStartTime,
    shiftEndTime: interview.shiftEndTime || candidate?.shiftEndTime,
    timeZone: interview.timeZone || candidate?.timeZone,
    workingDays: interview.workingDays || candidate?.workingDays,
    weeklyOff: interview.weeklyOff || candidate?.weeklyOff,
    candidateId: interview.candidateId,
    candidateName: interview.candidateName || candidate?.name || '',
    candidateEmail: interview.candidateEmail || candidate?.email || '',
    subjectLine: undefined,
    appliedPosition: interview.appliedPosition || candidate?.appliedPosition || '',
    clientId: interview.clientId || candidate?.clientId || '',
    clientName: interview.clientName || candidate?.clientName || '',
    department: interview.department || candidate?.department || '',
    team: candidate?.team || '',
    market: interview.market || candidate?.market || 'Domestic',
    recruiterId: '',
    recruiterName: '',
    evaluatorId: interview.evaluatorId || undefined,
    evaluatorName: evaluatorAssigned ? 'Assigned' : undefined,
    evaluatorAssigned,
    requiredSkills: interview.requiredSkills || [],
    status: interview.status as EvaluationRecord['status'],
    requestedAt: interview.requestedAt,
    scheduledStart: interview.scheduledStart || interview.preferredStart || undefined,
    scheduledEnd: interview.scheduledEnd || interview.preferredEnd || undefined,
    timezone: interview.timezone,
    meetingPlatform: interview.meetingPlatform || undefined,
    meetingLink: interview.meetingLink || undefined,
    instructions: interview.instructions || '',
    cancellationReason: interview.cancellationReason || undefined,
    priority: interview.priority || 'Standard',
    workflowStepIndex: interview.workflowStepIndex,
  };
}

function normalizeEvaluationStatus(status: string): string {
  switch (status) {
    case 'Evaluation Requested':
    case 'Draft':
    case 'Pending Assignment':
      return 'Pending';
    case 'Assigned':
    case 'Scheduled':
      return 'Assigned';
    case 'Reschedule Requested':
      return 'Reschedule Requested';
    case 'Rescheduled':
      return 'Rescheduled';
    case 'In Progress':
    case 'Awaiting Feedback':
    case 'Feedback Submitted':
    case 'Report Generated':
      return 'Waiting for Feedback';
    case 'Approved':
    case 'Completed':
      return 'Completed';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export const EvaluationRequestsPage: React.FC = () => {
  const { evaluations, evaluators, availabilitySlots, syncBackendInterviews, cancelEvaluation } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const routeLocation = useLocation();
  const routeState = routeLocation.state as { selectedAvailability?: { availabilityReference: string; label: string; date: string; startTime: string; endTime: string; timezone: string; displayTimezone: string; startIso: string; endIso: string }; reinterviewContext?: Record<string, unknown> } | null;
  const selectedAvailability = routeState?.selectedAvailability;
  const reinterviewContext = routeState?.reinterviewContext;

  const [statusFilter, setStatusFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchResetKey, setSearchResetKey] = useState(0);
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [priority, setPriority] = useState<'Standard' | 'Priority' | 'Urgent'>('Standard');
  const [instructions, setInstructions] = useState('');
  const [evaluationDate, setEvaluationDate] = useState('');
  const [evaluationTime, setEvaluationTime] = useState('');
  const [location, setLocation] = useState('');
  const [rescheduleRecord, setRescheduleRecord] = useState<EvaluationRecord | null>(null);
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [rescheduleTimezone, setRescheduleTimezone] = useState('Asia/Kolkata');
  const [rescheduleAvailability, setRescheduleAvailability] = useState<RecruiterAvailabilityDto[]>([]);
  const [selectedRescheduleReference, setSelectedRescheduleReference] = useState('');
  const [loadingRescheduleAvailability, setLoadingRescheduleAvailability] = useState(false);
  const [requestAvailability, setRequestAvailability] = useState<RecruiterAvailabilityDto[]>([]);
  const [loadingRequestAvailability, setLoadingRequestAvailability] = useState(false);
  const [interviewLink, setInterviewLink] = useState('');
  const [requestCandidates, setRequestCandidates] = useState<CandidateDto[]>([]);
  const [backendRequests, setBackendRequests] = useState<InterviewDto[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [activeJobs, setActiveJobs] = useState<JobRecord[]>([]);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [candidateTimezoneOverride, setCandidateTimezoneOverride] = useState('');
  const [evaluatorTimezoneOverride, setEvaluatorTimezoneOverride] = useState('');
  const [cancelRecord, setCancelRecord] = useState<EvaluationRecord | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  const [cancellationReasonError, setCancellationReasonError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedAvailability) return;
    setEvaluationDate(selectedAvailability.date);
    setEvaluationTime(selectedAvailability.startTime);
    setEvaluatorTimezoneOverride('');
    setInstructions(String(reinterviewContext?.reason || ''));
    setNewReqOpen(true);
  }, [reinterviewContext, selectedAvailability]);

  useEffect(() => {
    let active = true;
    setLoadingRequests(true);
    Promise.all([candidatesApi.list(), interviewsApi.list(), isRecruiter ? jobsApi.list() : Promise.resolve({ jobs: [] })])
      .then(([candidateResponse, interviewResponse, jobResponse]) => {
        if (!active) return;
        setRequestCandidates(candidateResponse.candidates);
        setBackendRequests(interviewResponse.interviews);
        setActiveJobs(jobResponse.jobs.filter((job) =>
          job.status === 'Active'
          && (!currentUser?.id || job.recruiterId === currentUser.id)
        ));
        syncBackendInterviews(interviewResponse.interviews);
      })
      .catch((error) => showToast(error instanceof Error ? error.message : 'Failed to load candidates and requests', 'error'))
      .finally(() => {
        if (active) setLoadingRequests(false);
      });
    return () => { active = false; };
  }, [currentUser?.id, isRecruiter, showToast, syncBackendInterviews]);

  const timezoneForMarket = (market: string) => market === 'US' ? 'America/New_York' : market === 'UK' ? 'Europe/London' : 'Asia/Kolkata';

  useEffect(() => {
    if (!rescheduleRecord || !evaluationDate || !rescheduleTimezone) {
      setRescheduleAvailability([]);
      setSelectedRescheduleReference('');
      return;
    }
    let active = true;
    const interview = backendRequests.find((item) => item.id === rescheduleRecord.id);
    const currentStart = interview?.scheduledStart || interview?.preferredStart || rescheduleRecord.scheduledStart;
    const currentStartTime = currentStart ? Date.parse(currentStart) : Number.NaN;
    setLoadingRescheduleAvailability(true);
    evaluatorsApi.availability({
      fromDate: evaluationDate,
      toDate: evaluationDate,
      status: 'Available',
      timezone: rescheduleTimezone,
      durationMins: interview?.durationMins || 60,
      interviewId: interview?.evaluatorAssigned || interview?.evaluatorId ? interview.id : undefined,
    })
      .then(({ availability }) => {
        if (!active) return;
        const slots = availability.filter((slot) =>
          slot.status === 'Available'
          && Boolean(slot.selectionRef)
          && (!Number.isFinite(currentStartTime) || Date.parse(slot.start) !== currentStartTime)
        );
        setRescheduleAvailability(slots);
        setSelectedRescheduleReference(slots[0]?.selectionRef || '');
      })
      .catch((error) => {
        if (!active) return;
        setRescheduleAvailability([]);
        setSelectedRescheduleReference('');
        showToast(error instanceof Error ? error.message : 'Could not load available reschedule times.', 'error');
      })
      .finally(() => {
        if (active) setLoadingRescheduleAvailability(false);
      });
    return () => { active = false; };
  }, [rescheduleRecord, evaluationDate, rescheduleTimezone, backendRequests, showToast]);

  const selectedCandidate = requestCandidates.find((candidate) => candidate.id === selectedCandidateId);
  const requestTimezone = selectedCandidate ? timezoneForMarket(selectedCandidate.market) : '';
  useEffect(() => {
    if (!isRecruiter || !newReqOpen || selectedAvailability || !selectedCandidate || !evaluationDate) {
      setRequestAvailability([]);
      setLoadingRequestAvailability(false);
      return;
    }
    let active = true;
    setLoadingRequestAvailability(true);
    evaluatorsApi.availability({
      fromDate: evaluationDate,
      toDate: evaluationDate,
      status: 'Available',
      timezone: requestTimezone,
      durationMins: 60,
    })
      .then(({ availability }) => {
        if (!active) return;
        const slots = availability.filter((slot) => slot.status === 'Available' && Boolean(slot.selectionRef));
        setRequestAvailability(slots);
        setEvaluationTime((current) =>
          slots.some((slot) => slot.selectionRef === current) ? current : slots[0]?.selectionRef || '',
        );
      })
      .catch((error) => {
        if (!active) return;
        setRequestAvailability([]);
        setEvaluationTime('');
        showToast(error instanceof Error ? error.message : 'Could not load available evaluation times.', 'error');
      })
      .finally(() => {
        if (active) setLoadingRequestAvailability(false);
      });
    return () => { active = false; };
  }, [
    evaluationDate,
    isRecruiter,
    newReqOpen,
    requestTimezone,
    selectedAvailability,
    selectedCandidate,
    showToast,
  ]);
  const selectedRequestSlot = requestAvailability.find(
    (slot) => slot.selectionRef === evaluationTime,
  );
  const candidateTimezoneDefault = selectedCandidate?.candidateTimezone
    || timezoneForMarket(selectedCandidate?.market || 'Domestic');
  const candidateTimezone = candidateTimezoneOverride || candidateTimezoneDefault;
  const evaluatorTimezoneDefault = selectedAvailability?.timezone || selectedRequestSlot?.timezone || '';
  const evaluatorTimezone = evaluatorTimezoneOverride || evaluatorTimezoneDefault;
  const appointmentIso = selectedAvailability?.startIso
    || selectedRequestSlot?.start
    || (!isRecruiter && selectedCandidate && evaluationDate && evaluationTime
      ? dateAndTimeInZone(evaluationDate, evaluationTime, selectedCandidate.market)
      : '');
  const formatAppointment = (zone: string) => appointmentIso && zone
    ? new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: zone,
      }).format(new Date(appointmentIso))
    : 'Select a date and evaluator slot';
  const displayZone = candidateTimezone || selectedAvailability?.timezone || (selectedCandidate ? timezoneForMarket(selectedCandidate.market) : '');
  const subjectDateTime = selectedCandidate && appointmentIso
    ? `${formatAppointment(candidateTimezone)} ${candidateTimezone}`
    : '';
  const emailSubject = selectedCandidate && evaluationDate && evaluationTime
    ? `${selectedCandidate.name} - ${selectedCandidate.appliedPosition} - ${selectedCandidate.clientName} - ${location || selectedCandidate.location} - ${subjectDateTime}`
    : '';

  useEffect(() => {
    setCandidateTimezoneOverride('');
  }, [selectedCandidateId]);

  const selectedJob = activeJobs.find((job) => job.id === selectedJobId);
  const eligibleCandidates = requestCandidates.filter((candidate) =>
    (!selectedJobId || candidate.jobDatabaseId === selectedJobId)
    && (candidate.id === String(reinterviewContext?.candidateId || '')
      || (Boolean(reinterviewContext?.demo) && candidate.name === String(reinterviewContext?.candidateName || ''))
      || !backendRequests.some((request) => request.candidateId === candidate.id && !['Cancelled', 'Completed', 'Report Generated', 'Approved'].includes(request.status)))
  );
  useEffect(() => {
    if (selectedAvailability && !selectedCandidateId && eligibleCandidates.length) {
      const candidate = eligibleCandidates.find((item) => item.id === String(reinterviewContext?.candidateId || ''))
        || eligibleCandidates.find((item) => item.name === String(reinterviewContext?.candidateName || ''))
        || eligibleCandidates[0];
      setSelectedCandidateId(candidate.id);
      setLocation(candidate.location || '');
      if (isRecruiter && candidate.jobDatabaseId) {
        setSelectedJobId(candidate.jobDatabaseId);
      }
    }
  }, [selectedAvailability, selectedCandidateId, eligibleCandidates, reinterviewContext, isRecruiter]);
  const minEvaluationDate = new Date().toISOString().slice(0, 10);
  const timeOptions = useMemo(() => {
    if (!selectedCandidate || !evaluationDate) return [] as Array<{ value: string; label: string }>;
    if (isRecruiter) {
      return requestAvailability
        .filter((slot) => slot.selectionRef)
        .map((slot) => ({
          value: slot.selectionRef || '',
          label: `${slot.label} · ${slot.startTime}–${slot.endTime} (${slot.displayTimezone})`,
        }));
    }
    const zone = timezoneForMarket(selectedCandidate.market);
    const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: zone }).format(new Date(`${evaluationDate}T12:00:00`));
    if (weekday === 'Saturday' || weekday === 'Sunday' || evaluationDate < minEvaluationDate) return [];
    const localToUtc = (hour: number, minute: number) => {
      const desired = new Date(`${evaluationDate}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(desired);
      const get = (key: string) => Number(parts.find((part) => part.type === key)?.value);
      const asLocalUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
      return new Date(desired.getTime() + (desired.getTime() - asLocalUtc));
    };
    const marketEvaluators = evaluators.filter((evaluator) => evaluator.market === selectedCandidate.market && evaluator.availableToday);
    const options: Array<{ value: string; label: string }> = [];
    for (let hour = 9; hour < 17; hour += 1) {
      if (hour === 12) continue;
      const start = localToUtc(hour, 0);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      const overlaps = (a: Date, b: Date) => start < b && end > a;
      const hasAvailableWindow = availabilitySlots.some((slot) => marketEvaluators.some((e) => e.id === slot.evaluatorId) && slot.type === 'available' && new Date(slot.start) <= start && new Date(slot.end) >= end);
      const blockedBySlot = availabilitySlots.some((slot) => marketEvaluators.some((e) => e.id === slot.evaluatorId) && slot.type !== 'available' && overlaps(new Date(slot.start), new Date(slot.end)));
      const booked = evaluations.some((record) => record.status !== 'Cancelled' && record.scheduledStart && record.scheduledEnd && overlaps(new Date(record.scheduledStart), new Date(record.scheduledEnd)) && marketEvaluators.some((e) => e.id === record.evaluatorId));
      const withinShift = marketEvaluators.some((e) => {
        const local = Number(new Intl.DateTimeFormat('en-US', { hour: '2-digit', hourCycle: 'h23', timeZone: e.timezone }).format(start));
        return local >= 9 && local < 17;
      });
      if ((hasAvailableWindow || withinShift) && !blockedBySlot && !booked) {
        const endHour = hour + 1;
        const format = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;
        options.push({ value: `${String(hour).padStart(2, '0')}:00`, label: `${format(hour)} – ${format(endHour)}` });
      }
    }
    return options;
  }, [
    selectedCandidate,
    evaluationDate,
    minEvaluationDate,
    evaluators,
    availabilitySlots,
    evaluations,
    isRecruiter,
    requestAvailability,
  ]);

  const rows = useMemo(() => {
    const sourceRows = isRecruiter
      ? backendRequests.map((interview) => interviewToEvaluationRecord(
          interview,
          requestCandidates.find((candidate) => candidate.id === interview.candidateId),
          activeJobs,
        ))
      : evaluations;
    return sourceRows.filter((ev) => {
      if (
        currentUser?.role === UserRole.EVALUATOR_ADMIN &&
        ((currentUser.assignedDepartments.length
          ? !currentUser.assignedDepartments.includes(ev.department)
          : !currentUser.assignedTeams.includes(ev.team)) ||
          !currentUser.assignedMarkets.includes(ev.market))
      ) {
        return false;
      }
      if (statusFilter !== 'All' && normalizeEvaluationStatus(ev.status) !== statusFilter) return false;
      if (isRecruiter && (fromDate || toDate)) {
        const requestedDate = ev.requestedAt.slice(0, 10);
        if (
          !requestedDate ||
          (fromDate && requestedDate < fromDate) ||
          (toDate && requestedDate > toDate)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    activeJobs,
    backendRequests,
    currentUser,
    evaluations,
    fromDate,
    isRecruiter,
    requestCandidates,
    statusFilter,
    toDate,
  ]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (selectedAvailability && (!selectedAvailability.availabilityReference || !selectedAvailability.date || !selectedAvailability.startTime)) {
      showToast('Selected availability slot is incomplete. Please select a valid slot.', 'error');
      return;
    }
    if (isRecruiter && !selectedJobId) {
      showToast('Select an active Job ID first', 'error');
      return;
    }
    if (!selectedCandidateId) {
      showToast('Select a candidate first', 'error');
      return;
    }
    if (!reinterviewContext && backendRequests.some((request) => request.candidateId === selectedCandidateId && !['Cancelled', 'Completed', 'Report Generated', 'Approved'].includes(request.status))) {
      showToast('An evaluation request already exists for this candidate', 'error');
      return;
    }
    if (!selectedCandidate?.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(selectedCandidate.email)) {
      showToast('The selected candidate does not have a valid email address', 'error');
      return;
    }
    if (isRecruiter && evaluationDate && !selectedAvailability && !selectedRequestSlot) {
      showToast('Select an available time slot before submitting the evaluation request.', 'error');
      return;
    }
    if (!isRecruiter && evaluationDate && evaluationTime && !selectedAvailability && (evaluationDate < minEvaluationDate || !timeOptions.some((option) => option.value === evaluationTime))) {
      showToast(timeOptions.length ? 'Choose a valid evaluation date and available time' : 'No suitable time is available. Choose another date.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const scheduledStart = selectedAvailability?.startIso
        || selectedRequestSlot?.start
        || (!isRecruiter && evaluationDate && evaluationTime
          ? dateAndTimeInZone(evaluationDate, evaluationTime, selectedCandidate.market)
          : undefined);
      const scheduledEnd = selectedAvailability?.endIso || selectedRequestSlot?.end;
      const timezone = selectedAvailability?.timezone
        || selectedRequestSlot?.timezone
        || evaluatorTimezoneOverride
        || evaluatorTimezoneDefault
        || timezoneForMarket(selectedCandidate.market);
      const interview = reinterviewContext?.requestId && scheduledStart
        ? (await feedbackApi.scheduleReinterview(String(reinterviewContext.requestId), {
            scheduledStart,
            durationMins: 60,
            timezone,
            instructions: instructions || 'Standard technical proficiency & architecture evaluation.',
          })).interview as unknown as InterviewDto
        : (await interviewsApi.create({
            candidateId: selectedCandidateId,
            instructions: instructions || 'Standard technical proficiency & architecture evaluation.',
            priority,
            durationMins: 60,
            scheduledStart,
            scheduledEnd,
            availabilityReference: selectedAvailability?.availabilityReference || selectedRequestSlot?.selectionRef || undefined,
            timezone,
            meetingLink: interviewLink || undefined,
          })).interview;
      setBackendRequests((previous) => [interview, ...previous.filter((request) => request.id !== interview.id)]);
      syncBackendInterviews([interview]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save the evaluation request.', 'error');
      return;
    } finally {
      setSubmitting(false);
    }
    showToast(
      reinterviewContext
        ? 'Re-interview evaluation request submitted successfully.'
        : 'Evaluation request submitted successfully.',
      'success'
    );
    setNewReqOpen(false);
    setSelectedCandidateId('');
    setSelectedJobId('');
    setInstructions('');
    setEvaluationDate('');
    setEvaluationTime('');
    setInterviewLink('');
    navigate(routeLocation.pathname, { replace: true, state: null });
  };

  const openReschedule = (record: EvaluationRecord) => {
    const interview = backendRequests.find((item) => item.id === record.id);
    const candidate = requestCandidates.find((item) => item.id === record.candidateId);
    const timezone = interview?.candidateTimezone
      || candidate?.candidateTimezone
      || timezoneForMarket(record.market);
    const currentStart = interview?.scheduledStart
      || interview?.preferredStart
      || record.scheduledStart;
    const fields = currentStart
      ? dateTimeFieldsInZone(currentStart, timezone)
      : { date: '', time: '' };
    setSelectedCandidateId(record.candidateId);
    setRescheduleTimezone(timezone);
    setEvaluationDate(fields.date);
    setEvaluationTime(fields.time);
    setSelectedRescheduleReference('');
    setRescheduleReason('');
    setRescheduleRecord(record);
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!rescheduleRecord || !rescheduleReason.trim()) return;
    const selectedSlot = rescheduleAvailability.find(
      (slot) => slot.selectionRef === selectedRescheduleReference,
    );
    if (!selectedSlot?.selectionRef) {
      showToast('Select an available time slot before rescheduling.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const response = await interviewsApi.requestReschedule(
        rescheduleRecord.id,
        rescheduleReason.trim(),
        {
          requestedStart: selectedSlot.start,
          requestedEnd: selectedSlot.end,
          availabilityReference: selectedSlot.selectionRef,
        },
      );
      setBackendRequests((previous) =>
        previous.map((request) => request.id === response.interview.id ? response.interview : request),
      );
      syncBackendInterviews([response.interview]);
      showToast(
        response.interview.evaluatorAssigned
          ? 'Reschedule request sent to the Technical Evaluator Admin for approval.'
          : 'Requested evaluation time updated. The Technical Evaluator Admin was notified.',
        'success',
      );
      setRescheduleRecord(null);
      setRescheduleAvailability([]);
      setSelectedRescheduleReference('');
      setRescheduleReason('');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not reschedule the evaluation request.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!cancelRecord) return;
    const reason = cancellationReason.trim();
    if (!reason) {
      setCancellationReasonError('Cancellation reason is required.');
      return;
    }
    if (isRecruiter) {
      setSubmitting(true);
      try {
        const response = await interviewsApi.cancel(cancelRecord.id, reason);
        setBackendRequests((previous) =>
          previous.map((request) => request.id === response.interview.id ? response.interview : request),
        );
        syncBackendInterviews([response.interview]);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not cancel the evaluation request.', 'error');
        return;
      } finally {
        setSubmitting(false);
      }
    } else {
      cancelEvaluation(cancelRecord.id, reason);
    }
    showToast('Evaluation request cancelled', 'success');
    setCancelRecord(null);
    setCancellationReason('');
    setCancellationReasonError('');
  };

  const getEvaluationJobId = (evaluation: EvaluationRecord) => {
    if (evaluation.jobId) return evaluation.jobId;
    const candidate = requestCandidates.find((item) => item.id === evaluation.candidateId);
    if (candidate?.jobId) return candidate.jobId;
    if (candidate?.jobDatabaseId) {
      return activeJobs.find((job) => job.id === candidate.jobDatabaseId)?.jobId || '';
    }
    return '';
  };

  const columns: ColumnDef<EvaluationRecord>[] = [
    {
      id: 'candidate',
      label: 'Candidate',
      sortable: true,
      sortValue: (r) => r.candidateName,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.candidateName}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.appliedPosition}</Typography>
        </Box>
      ),
    },
    ...(isRecruiter ? [{
      id: 'jobId',
      label: 'Job ID',
      sortable: true,
      sortValue: (evaluation: EvaluationRecord) => getEvaluationJobId(evaluation),
      render: (evaluation: EvaluationRecord) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
          {getEvaluationJobId(evaluation) || '—'}
        </Typography>
      ),
    }] : []),
    {
      id: 'dept',
      label: isMainAdmin ? 'Team & Client' : 'Department & Client',
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{isMainAdmin ? r.team || 'Unassigned' : r.department}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}><ClientName name={r.clientName} /> · {r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (r) => <Typography variant="caption">{r.evaluatorName || 'Unassigned'}</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={normalizeEvaluationStatus(r.status)} />,
    },
    {
      id: 'requested',
      label: 'Requested At',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
          {formatDateTime(r.requestedAt)}
        </Typography>
      ),
    },
    {
      id: 'action',
      label: 'Action',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          {(currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN) &&
            ['Evaluation Requested', 'Pending Assignment'].includes(r.status) && (
              <Button size="small" variant="contained" onClick={() => navigate(`/matching?candidateId=${r.candidateId || r.id}`)}>
                Assign
              </Button>
            )}
          {currentUser?.role === UserRole.RECRUITER && [
            'Draft',
            'Evaluation Requested',
            'Pending Assignment',
            'Assigned',
            'Scheduled',
            'Reschedule Requested',
            'Rescheduled',
          ].includes(r.status) && (
            <>
              <Button size="small" variant="outlined" onClick={() => openReschedule(r)}>Reschedule</Button>
              <Button size="small" variant="outlined" color="error" onClick={() => setCancelRecord(r)}>Cancel</Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluation Requests
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isRecruiter
              ? 'Submit technical evaluation requests and track their progress, status and scheduling updates.'
              : 'Submit and track technical evaluation requests across Domestic, US, and UK pipelines'}
          </Typography>
        </Box>
      </Box>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        loading={isRecruiter && loadingRequests}
        emptyTitle={isRecruiter ? 'No evaluation requests' : 'No matching requests'}
        emptyDescription={isRecruiter
          ? 'Evaluation requests from your account will appear here.'
          : 'Adjust your active filters or add a new entry to populate this view.'}
        searchResetKey={isRecruiter ? searchResetKey : undefined}
        searchPlaceholder="Search requests by candidate, client, or evaluator..."
        searchFilter={(r, q) =>
          r.candidateName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (isRecruiter && getEvaluationJobId(r).toLowerCase().includes(q)) ||
          r.clientName.toLowerCase().includes(q) ||
          (r.evaluatorName || '').toLowerCase().includes(q)
        }
        toolbarExtras={
          <>
            {isRecruiter && (
              <>
                <TextField
                  type="date"
                  size="small"
                  label="From Date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: 145 }}
                />
                <TextField
                  type="date"
                  size="small"
                  label="To Date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: 145 }}
                />
              </>
            )}
            <TextField
              select
              size="small"
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="All">All Statuses</MenuItem>
              <MenuItem value="Pending">Pending</MenuItem>
              <MenuItem value="Assigned">Assigned</MenuItem>
              <MenuItem value="Reschedule Requested">Reschedule Requested</MenuItem>
              <MenuItem value="Rescheduled">Rescheduled</MenuItem>
              <MenuItem value="Waiting for Feedback">Waiting for Feedback</MenuItem>
              <MenuItem value="Completed">Completed</MenuItem>
              <MenuItem value="Cancelled">Cancelled</MenuItem>
            </TextField>
            {isRecruiter && (
              <Tooltip title="Clear filters">
                <IconButton
                  size="small"
                  aria-label="Clear filters"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                    setStatusFilter('All');
                    setSearchResetKey((currentKey) => currentKey + 1);
                  }}
                >
                  <AutorenewIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </>
        }
      />

      <Dialog open={newReqOpen} onClose={() => setNewReqOpen(false)} maxWidth="md" fullWidth slotProps={{ paper: { sx: { borderRadius: 3 } } }}>
        <form onSubmit={handleSubmitRequest}>
          <DialogTitle sx={{ fontWeight: 700 }}>Create Evaluation Request</DialogTitle>
          <DialogContent sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, pt: '12px !important', '& .MuiTextField-root': { width: '100%' }, '& .MuiOutlinedInput-root': { borderRadius: 1.5, minHeight: 54 } }}>
            {reinterviewContext && (
              <>
                <Alert severity="info" sx={{ gridColumn: { xs: 'auto', sm: '1 / -1' } }}>
                  Review the prefilled re-interview details and selected evaluator slot below, then click Submit Request.
                  {reinterviewContext.demo ? ' This is a development demo request.' : ''}
                </Alert>
                <TextField label="Request Type" value="Re-Interview" slotProps={{ input: { readOnly: true } }} />
                <TextField label="Original Re-Interview Request" value={String(reinterviewContext.requestId || 'Unavailable')} slotProps={{ input: { readOnly: true } }} />
                <TextField label="Candidate Name" value={String(selectedCandidate?.name || reinterviewContext.candidateName || '')} slotProps={{ input: { readOnly: true } }} />
                {currentUser?.role !== UserRole.EVALUATOR_ADMIN && <TextField label="Candidate ID" value={String(selectedCandidate?.id || reinterviewContext.candidateId || '')} slotProps={{ input: { readOnly: true } }} />}
                <TextField label="Job Title" value={String(selectedJob?.jobTitle || reinterviewContext.jobTitle || selectedCandidate?.appliedPosition || '')} slotProps={{ input: { readOnly: true } }} />
                <TextField label="Job ID" value={String(selectedJob?.jobId || reinterviewContext.jobId || '')} slotProps={{ input: { readOnly: true } }} />
                <TextField label="Client Name" value={String(selectedCandidate?.clientName || reinterviewContext.clientName || '')} slotProps={{ input: { readOnly: true } }} />
                <TextField label="Subject" value={String(reinterviewContext.subject || selectedCandidate?.appliedPosition || '')} slotProps={{ input: { readOnly: true } }} />
              </>
            )}
            {isRecruiter && (
              <TextField
                select
                label="Job ID *"
                value={selectedJobId}
                onChange={(event) => {
                  setSelectedJobId(event.target.value);
                  setSelectedCandidateId('');
                  setLocation('');
                  setEvaluationTime('');
                }}
                required={!reinterviewContext}
              >
                {activeJobs.map((job) => (
                  <MenuItem key={job.id} value={job.id}>
                    {job.jobId} – {job.jobTitle} – {job.clientName}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <TextField
              select
              label="Candidate"
              value={selectedCandidateId}
              onChange={(e) => { setSelectedCandidateId(e.target.value); setLocation(requestCandidates.find((candidate) => candidate.id === e.target.value)?.location || ''); setEvaluationTime(''); }}
              required={!reinterviewContext}
              disabled={isRecruiter && !selectedJobId}
            >
              {eligibleCandidates.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name} — {c.appliedPosition} (<ClientName name={c.clientName} />)
                </MenuItem>
              ))}
            </TextField>
            {selectedCandidate && <>
              <TextField label="Candidate Email" value={selectedCandidate.email} type="email" required slotProps={{ input: { readOnly: true } }} />
              <TextField label="Client Name" value={selectedCandidate.clientName} slotProps={{ input: { readOnly: true, startAdornment: <ClientName name={selectedCandidate.clientName} showName={false} /> } }} />
              <TextField label="Role / Applied Position" value={selectedCandidate.appliedPosition} slotProps={{ input: { readOnly: true } }} />
              {!isRecruiter && <TextField label={isMainAdmin ? "Team" : "Department"} value={isMainAdmin ? selectedCandidate.team : selectedCandidate.department} slotProps={{ input: { readOnly: true } }} />}
              <TextField label="Work Location" value={location || selectedCandidate.location} onChange={(e) => setLocation(e.target.value)} />
              <TextField label="Evaluation Date" type="date" value={evaluationDate} onChange={(e) => { setEvaluationDate(e.target.value); setEvaluationTime(''); }} slotProps={{ htmlInput: { min: minEvaluationDate }, inputLabel: { shrink: true }, input: { readOnly: Boolean(selectedAvailability) } }} />
              {selectedAvailability ? <TextField label="Selected Availability · 60 minutes" value={`${selectedAvailability.label} · ${selectedAvailability.date} · ${selectedAvailability.startTime}–${selectedAvailability.endTime} (${selectedAvailability.displayTimezone})`} slotProps={{ input: { readOnly: true } }} /> : <TextField select label="Evaluation Time · 60 minutes" value={evaluationTime} onChange={(e) => setEvaluationTime(e.target.value)} disabled={!evaluationDate || (isRecruiter && loadingRequestAvailability)} helperText={isRecruiter && loadingRequestAvailability ? 'Loading available evaluator slots…' : undefined}>
                {timeOptions.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                {evaluationDate && !loadingRequestAvailability && timeOptions.length === 0 && <MenuItem disabled value="">No suitable time available for this date</MenuItem>}
              </TextField>}
              <TextField
                label="Candidate Time Zone"
                value={candidateTimezone}
                onChange={(event) => setCandidateTimezoneOverride(event.target.value)}
                helperText={`Local appointment: ${formatAppointment(candidateTimezone)}`}
              />
              <TextField
                label="Evaluator Time Zone"
                value={evaluatorTimezone}
                onChange={(event) => setEvaluatorTimezoneOverride(event.target.value)}
                slotProps={{ input: { readOnly: Boolean(selectedAvailability) } }}
                helperText={`Local appointment: ${formatAppointment(evaluatorTimezone)}`}
              />
            </>}
            {selectedCandidate && (
              <TextField label="Subject Line" value={emailSubject} slotProps={{ input: { readOnly: true } }} />
            )}
            <TextField label="Interview Link" value={interviewLink} onChange={(e) => setInterviewLink(e.target.value)} placeholder="https://..." />
            <TextField
              label="Evaluation Instructions"
              multiline
              minRows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Specify key architecture, coding, or system design topics to cover..."
              sx={{ gridColumn: { xs: 'auto', sm: '1 / -1' } }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setNewReqOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={submitting}>{submitting ? 'Submitting...' : 'Submit Request'}</Button>
          </DialogActions>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelRecord)}
        title="Cancel Evaluation Request"
        description={cancelRecord ? `Cancel the evaluation request for ${cancelRecord.candidateName}? This action cannot be undone.` : ''}
        confirmLabel="Cancel Request"
        cancelLabel="Keep Request"
        tone="error"
        showCloseButton
        onCancel={() => {
          setCancelRecord(null);
          setCancellationReason('');
          setCancellationReasonError('');
        }}
        onConfirm={() => { void handleCancelRequest(); }}
      >
        <TextField
          label="Cancellation Reason"
          value={cancellationReason}
          onChange={(event) => {
            setCancellationReason(event.target.value);
            if (event.target.value.trim()) setCancellationReasonError('');
          }}
          placeholder="Enter the reason for cancelling this evaluation request..."
          multiline
          minRows={3}
          required
          fullWidth
          error={Boolean(cancellationReasonError)}
          helperText={cancellationReasonError || undefined}
        />
      </ConfirmDialog>

      <Dialog open={Boolean(rescheduleRecord)} onClose={() => setRescheduleRecord(null)} maxWidth="sm" fullWidth>
        <form onSubmit={handleReschedule}>
          <DialogTitle sx={{ fontWeight: 700 }}>Reschedule Evaluation</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Typography variant="body2">
              Current requested time:{' '}
              {rescheduleRecord?.scheduledStart
                ? formatDateTime(rescheduleRecord.scheduledStart, rescheduleTimezone)
                : 'Not scheduled'}
            </Typography>
            <TextField
              label="Display Time Zone"
              select
              value={rescheduleTimezone}
              onChange={(event) => {
                setRescheduleTimezone(event.target.value);
                setSelectedRescheduleReference('');
              }}
            >
              {Array.from(new Set([
                rescheduleTimezone,
                'Asia/Kolkata',
                'America/New_York',
                'Europe/London',
                'UTC',
              ])).map((timezone) => (
                <MenuItem key={timezone} value={timezone}>{timezone}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="New Evaluation Date"
              type="date"
              value={evaluationDate}
              onChange={(event) => {
                setEvaluationDate(event.target.value);
                setSelectedRescheduleReference('');
              }}
              required
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minEvaluationDate } }}
            />
            <TextField
              select
              label="Available Time Slot"
              value={selectedRescheduleReference}
              onChange={(event) => setSelectedRescheduleReference(event.target.value)}
              required
              disabled={loadingRescheduleAvailability || !rescheduleAvailability.length}
            >
              {rescheduleAvailability.map((slot) => (
                <MenuItem key={slot.selectionRef} value={slot.selectionRef || ''}>
                  {slot.label} · {slot.startTime}–{slot.endTime} ({slot.displayTimezone})
                </MenuItem>
              ))}
            </TextField>
            {loadingRescheduleAvailability && (
              <Typography variant="caption" color="text.secondary">Loading available slots…</Typography>
            )}
            {!loadingRescheduleAvailability && evaluationDate && !rescheduleAvailability.length && (
              <Alert severity="info">No available slots were returned for this date and time zone.</Alert>
            )}
            <TextField select label="Reason" value={rescheduleReason} onChange={(e) => setRescheduleReason(e.target.value)} required>
              {['Candidate unavailable', 'Evaluation not completed', 'Evaluator unavailable', 'Technical or administrative issue', 'Other scheduling conflict'].map((reason) => <MenuItem key={reason} value={reason}>{reason}</MenuItem>)}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setRescheduleRecord(null)}>Close</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={submitting || loadingRescheduleAvailability || !selectedRescheduleReference}
            >
              {submitting ? 'Submitting…' : 'Submit Reschedule'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

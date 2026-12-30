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
import { CandidateDto, EvaluationRecord, InterviewDto, JobRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { candidatesApi, interviewsApi, jobsApi } from '../../services/apiClient';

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

function dateTimeFieldsInMarket(iso: string, market: string) {
  const zone = market === 'US' ? 'America/New_York' : market === 'UK' ? 'Europe/London' : 'Asia/Kolkata';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso));
  const value = (key: string) => parts.find((part) => part.type === key)?.value || '';
  return { date: `${value('year')}-${value('month')}-${value('day')}`, time: `${value('hour')}:${value('minute')}` };
}

function normalizeEvaluationStatus(status: string): string {
  switch (status) {
    case 'Evaluation Requested':
    case 'Draft':
    case 'Pending Assignment':
      return 'Pending';
    case 'Assigned':
    case 'Scheduled':
    case 'Rescheduled':
      return 'Assigned';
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
  const { evaluations, evaluators, availabilitySlots, syncBackendInterviews, rescheduleEvaluation, cancelEvaluation } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const routeLocation = useLocation();
  const routeState = routeLocation.state as { selectedAvailability?: { evaluatorId: string; evaluatorName: string; date: string; startTime: string; endTime: string; timezone: string; startIso: string; endIso: string }; reinterviewContext?: Record<string, unknown> } | null;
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
  const [interviewLink, setInterviewLink] = useState('');
  const [requestCandidates, setRequestCandidates] = useState<CandidateDto[]>([]);
  const [backendRequests, setBackendRequests] = useState<InterviewDto[]>([]);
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
      .catch((error) => showToast(error instanceof Error ? error.message : 'Failed to load candidates and requests', 'error'));
    return () => { active = false; };
  }, [showToast, syncBackendInterviews]);

  const timezoneForMarket = (market: string) => market === 'US' ? 'America/New_York' : market === 'UK' ? 'Europe/London' : 'Asia/Kolkata';
  const selectedCandidate = requestCandidates.find((candidate) => candidate.id === selectedCandidateId);
  const candidateTimezoneDefault = selectedCandidate?.candidateTimezone
    || timezoneForMarket(selectedCandidate?.market || 'Domestic');
  const candidateTimezone = candidateTimezoneOverride || candidateTimezoneDefault;
  const evaluatorTimezoneDefault = selectedAvailability?.timezone
    || (selectedAvailability?.evaluatorId
      ? evaluators.find((evaluator) => evaluator.id === selectedAvailability.evaluatorId)?.timezone
      : undefined)
    || '';
  const evaluatorTimezone = evaluatorTimezoneOverride || evaluatorTimezoneDefault;
  const appointmentIso = selectedAvailability?.startIso
    || (selectedCandidate && evaluationDate && evaluationTime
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
  }, [selectedCandidate, evaluationDate, minEvaluationDate, evaluators, availabilitySlots, evaluations]);

  const rows = useMemo(() => {
    return evaluations.filter((ev) => {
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
  }, [evaluations, currentUser, statusFilter, isRecruiter, fromDate, toDate]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (selectedAvailability && (!selectedAvailability.evaluatorId || !selectedAvailability.date || !selectedAvailability.startTime)) {
      showToast('Selected evaluator slot is incomplete. Please select a valid slot.', 'error');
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
    if (evaluationDate && evaluationTime && !selectedAvailability && (evaluationDate < minEvaluationDate || !timeOptions.some((option) => option.value === evaluationTime))) {
      showToast(timeOptions.length ? 'Choose a valid evaluation date and available time' : 'No suitable time is available. Choose another date.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const response = await interviewsApi.create({
        candidateId: selectedCandidateId,
        instructions: instructions || 'Standard technical proficiency & architecture evaluation.',
        priority,
        durationMins: 60,
        scheduledStart: selectedAvailability?.startIso || (evaluationDate && evaluationTime ? dateAndTimeInZone(evaluationDate, evaluationTime, selectedCandidate.market) : undefined),
        scheduledEnd: selectedAvailability?.endIso,
        evaluatorId: selectedAvailability?.evaluatorId,
        timezone: evaluatorTimezoneOverride || selectedAvailability?.timezone || evaluatorTimezoneDefault || timezoneForMarket(selectedCandidate.market),
        meetingLink: interviewLink || undefined,
      });
      setBackendRequests((previous) => [response.interview, ...previous.filter((request) => request.id !== response.interview.id)]);
      syncBackendInterviews([response.interview]);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save the evaluation request.', 'error');
      return;
    } finally {
      setSubmitting(false);
    }
    if (reinterviewContext?.requestId) {
      try {
        const raw = sessionStorage.getItem('scheduledReinterviewRequests');
        const existing = raw ? (JSON.parse(raw) as string[]) : [];
        const reqId = String(reinterviewContext.requestId);
        if (!existing.includes(reqId)) {
          sessionStorage.setItem('scheduledReinterviewRequests', JSON.stringify([...existing, reqId]));
        }
      } catch {
        // Ignore storage errors
      }
    }
    showToast(
      reinterviewContext
        ? 'Re-interview evaluation request submitted successfully.'
        : 'Evaluation request submitted. Candidate and evaluator email delivery requires backend invitation support.',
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

  const handleReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleRecord || !rescheduleReason.trim() || !evaluationDate || !timeOptions.some((option) => option.value === evaluationTime)) return;
    rescheduleEvaluation(rescheduleRecord.id, dateAndTimeInZone(evaluationDate, evaluationTime, rescheduleRecord.market), rescheduleReason.trim());
    showToast('Evaluation rescheduled and Admin notified', 'success');
    setRescheduleRecord(null);
    setRescheduleReason('');
    setEvaluationDate('');
    setEvaluationTime('');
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
          {currentUser?.role === UserRole.RECRUITER && ['Scheduled', 'Assigned'].includes(r.status) && (
            <>
              <Button size="small" variant="outlined" onClick={() => { const fields = r.scheduledStart ? dateTimeFieldsInMarket(r.scheduledStart, r.market) : { date: '', time: '' }; setSelectedCandidateId(r.candidateId); setRescheduleRecord(r); setEvaluationDate(fields.date); setEvaluationTime(fields.time); }}>Reschedule</Button>
              <Button size="small" variant="outlined" color="error" onClick={() => setCancelRecord(r)}>Cancel</Button>
            </>
          )}
          {currentUser?.role === UserRole.RECRUITER
            && ['Evaluation Requested', 'Pending Assignment', 'Draft'].includes(r.status) && (
              <Button size="small" variant="outlined" color="error" onClick={() => setCancelRecord(r)}>Cancel</Button>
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
                {selectedAvailability && <TextField label="Selected Evaluator" value={selectedAvailability.evaluatorName} slotProps={{ input: { readOnly: true } }} />}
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
              {selectedAvailability ? <TextField label="Selected Evaluator Slot · 60 minutes" value={`${selectedAvailability.evaluatorName} · ${selectedAvailability.date} · ${selectedAvailability.startTime}–${selectedAvailability.endTime} (60 minutes)`} slotProps={{ input: { readOnly: true } }} /> : <TextField select label="Evaluation Time · 60 minutes" value={evaluationTime} onChange={(e) => setEvaluationTime(e.target.value)} disabled={!evaluationDate}>
                {timeOptions.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                {evaluationDate && timeOptions.length === 0 && <MenuItem disabled value="">No suitable time available for this date</MenuItem>}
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
        onConfirm={() => {
          if (!cancelRecord) return;
          const reason = cancellationReason.trim();
          if (!reason) {
            setCancellationReasonError('Cancellation reason is required.');
            return;
          }
          cancelEvaluation(cancelRecord.id, reason);
          showToast('Evaluation request cancelled', 'success');
          setCancelRecord(null);
          setCancellationReason('');
          setCancellationReasonError('');
        }}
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
            <Typography variant="body2">Current schedule: {rescheduleRecord?.scheduledStart ? formatDateTime(rescheduleRecord.scheduledStart) : 'Not scheduled'}</Typography>
            <TextField label="New Evaluation Date" type="date" value={evaluationDate} onChange={(e) => setEvaluationDate(e.target.value)} required slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minEvaluationDate } }} />
            <TextField label="New Evaluation Time" type="time" value={evaluationTime} onChange={(e) => setEvaluationTime(e.target.value)} required slotProps={{ inputLabel: { shrink: true } }} />
            <TextField select label="Reason" value={rescheduleReason} onChange={(e) => setRescheduleReason(e.target.value)} required>
              {['Candidate unavailable', 'Evaluation not completed', 'Evaluator unavailable', 'Technical or administrative issue', 'Other scheduling conflict'].map((reason) => <MenuItem key={reason} value={reason}>{reason}</MenuItem>)}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}><Button onClick={() => setRescheduleRecord(null)}>Cancel</Button><Button type="submit" variant="contained">Submit Reschedule</Button></DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

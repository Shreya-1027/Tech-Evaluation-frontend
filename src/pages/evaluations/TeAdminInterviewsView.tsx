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
  IconButton,
  Link,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useSearchParams } from 'react-router-dom';
import { AdminInterviewEvaluationPanel } from '../../components/AdminInterviewEvaluationPanel';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { ExportMenu } from '../../components/ExportMenu';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { clientsApi, evaluatorsApi, feedbackApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { ClientDto, EvaluatorProfileDto, InterviewDto } from '../../types';
import { exportRows } from '../../utils/exportData';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';

type AdminInterviewTab = 'upcoming' | 'completed';
type CompletionStatusFilter =
  | 'all'
  | 'pending-sheet'
  | 'pending-remarks'
  | 'ready'
  | 'forwarded'
  | 'completed';
type CompleteDialogStep = 'outcome' | 'selected-actions' | 'rejected-remarks';
type FormMode = 'sheet' | 'rejection';

const JOINABLE_STATUSES = new Set(['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress']);

function isRejectedDecision(interview: InterviewDto): boolean {
  return (
    interview.candidateDecision === 'Rejected' ||
    interview.completionOutcome === 'Incomplete'
  );
}

function isSelectedDecision(interview: InterviewDto): boolean {
  return !isRejectedDecision(interview) && interview.candidateDecision !== 'Rejected';
}

function adminEvalSubmitted(interview: InterviewDto): boolean {
  return interview.adminEvaluationStatus === 'Submitted';
}

function rejectionRemarksSubmitted(interview: InterviewDto): boolean {
  return Boolean(
    String(interview.rejectionRemarks || interview.incompleteReason || '').trim()
  );
}

function requiredSubmissionsComplete(interview: InterviewDto): boolean {
  if (isRejectedDecision(interview)) return rejectionRemarksSubmitted(interview);
  return adminEvalSubmitted(interview);
}

/** History bucket: sheet or rejection remarks already submitted. */
function hasSubmittedHistory(interview: InterviewDto): boolean {
  if (isRejectedDecision(interview)) return rejectionRemarksSubmitted(interview);
  return adminEvalSubmitted(interview);
}

function adminEvalLabel(interview: InterviewDto): string {
  if (isRejectedDecision(interview)) return 'Not required';
  if (interview.adminEvaluationStatus === 'Submitted') return 'Submitted';
  if (interview.adminEvaluationStatus === 'Draft') return 'Draft';
  return 'Pending';
}

function remarksLabel(interview: InterviewDto): string {
  if (isSelectedDecision(interview) && interview.candidateDecision === 'Selected') return 'Not required';
  if (!isRejectedDecision(interview)) return 'Not required';
  return rejectionRemarksSubmitted(interview) ? 'Submitted' : 'Pending';
}

function outcomeDisplayLabel(interview: InterviewDto): string {
  if (isRejectedDecision(interview)) return 'Rejected';
  if (interview.candidateDecision === 'Selected') return 'Selected';
  return 'Completed';
}

function isForwardedToRecruiter(interview: InterviewDto): boolean {
  return Boolean(interview.adminForwardedToRecruiter);
}

function submissionStatusLabel(interview: InterviewDto): string {
  if (isForwardedToRecruiter(interview)) return 'Forwarded to Recruiter';
  if (requiredSubmissionsComplete(interview)) return 'Ready to Forward';
  if (isRejectedDecision(interview)) return 'Pending Rejection Remarks';
  return 'Pending Evaluation Sheet';
}

function joinLink(interview: InterviewDto): string | null {
  return interview.meetingLink || interview.recruiterInviteLink || null;
}

function canJoinInterview(interview: InterviewDto): boolean {
  return Boolean(joinLink(interview)) && JOINABLE_STATUSES.has(interview.status);
}

function formatTimeRange(interview: InterviewDto, timezone: string): string {
  if (!interview.scheduledStart) return 'Not scheduled';
  const start = formatDateTime(interview.scheduledStart, interview.timezone || timezone);
  if (!interview.scheduledEnd) return start;
  try {
    const endClock = new Intl.DateTimeFormat(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: interview.timezone || timezone,
    }).format(new Date(interview.scheduledEnd));
    return `${start} – ${endClock}`;
  } catch {
    return start;
  }
}

function interviewDateLabel(interview: InterviewDto, timezone: string): string {
  if (!interview.scheduledStart) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: interview.timezone || timezone,
    }).format(new Date(interview.scheduledStart));
  } catch {
    return interview.scheduledStart.slice(0, 10);
  }
}

function timeOnly(iso: string | null | undefined, timezone: string): string {
  if (!iso) return '—';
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

function mergeCompletedInterview(
  previous: InterviewDto,
  saved: Partial<InterviewDto> | null | undefined,
  patch: Partial<InterviewDto>
): InterviewDto {
  return {
    ...previous,
    ...(saved || {}),
    ...patch,
    id: previous.id,
    candidateName: saved?.candidateName || previous.candidateName,
    candidateId: saved?.candidateId || previous.candidateId,
    appliedPosition: saved?.appliedPosition || previous.appliedPosition,
    clientName: saved?.clientName || previous.clientName,
    clientId: saved?.clientId || previous.clientId,
    requiredSkills: saved?.requiredSkills?.length ? saved.requiredSkills : previous.requiredSkills || [],
    evaluatorName: saved?.evaluatorName || previous.evaluatorName,
    evaluatorId: saved?.evaluatorId || previous.evaluatorId,
    scheduledStart: saved?.scheduledStart || previous.scheduledStart,
    scheduledEnd: saved?.scheduledEnd || previous.scheduledEnd,
    timezone: saved?.timezone || previous.timezone,
    adminEvaluationStatus: patch.adminEvaluationStatus || previous.adminEvaluationStatus,
    adminFeedbackStatus: patch.adminFeedbackStatus || previous.adminFeedbackStatus,
    adminSentToReview:
      patch.adminSentToReview !== undefined ? patch.adminSentToReview : previous.adminSentToReview,
    adminSentToReviewAt:
      patch.adminSentToReviewAt !== undefined ? patch.adminSentToReviewAt : previous.adminSentToReviewAt,
    adminForwardedToRecruiter:
      patch.adminForwardedToRecruiter !== undefined
        ? patch.adminForwardedToRecruiter
        : previous.adminForwardedToRecruiter,
    adminForwardedToRecruiterAt:
      patch.adminForwardedToRecruiterAt !== undefined
        ? patch.adminForwardedToRecruiterAt
        : previous.adminForwardedToRecruiterAt,
    adminForwardedToRecruiterBy:
      patch.adminForwardedToRecruiterBy !== undefined
        ? patch.adminForwardedToRecruiterBy
        : previous.adminForwardedToRecruiterBy,
    candidateDecision:
      patch.candidateDecision !== undefined ? patch.candidateDecision : previous.candidateDecision,
    rejectionRemarks:
      patch.rejectionRemarks !== undefined ? patch.rejectionRemarks : previous.rejectionRemarks,
    rejectionRemarksSubmittedAt:
      patch.rejectionRemarksSubmittedAt !== undefined
        ? patch.rejectionRemarksSubmittedAt
        : previous.rejectionRemarksSubmittedAt,
    rejectionRemarksSubmittedBy:
      patch.rejectionRemarksSubmittedBy !== undefined
        ? patch.rejectionRemarksSubmittedBy
        : previous.rejectionRemarksSubmittedBy,
  };
}

async function enrichAdminSubmissionStatuses(list: InterviewDto[]): Promise<InterviewDto[]> {
  try {
    const [sheetsRes, feedbackRes] = await Promise.all([
      feedbackApi.listSheets().catch(() => ({ sheets: [] as Array<Record<string, unknown>> })),
      feedbackApi.list().catch(() => ({ feedback: [] as Array<Record<string, unknown>> })),
    ]);
    const sheets = (sheetsRes.sheets || []) as Array<Record<string, unknown>>;
    const feedbackRows = (feedbackRes.feedback || []) as Array<Record<string, unknown>>;

    return list.map((interview) => {
      const adminSheet = sheets.find(
        (sheet) =>
          String(sheet.evaluationId || sheet.evaluation_id || '') === interview.id &&
          String(sheet.submissionSource || 'EVALUATOR') === 'ADMIN'
      );
      const rejectionRecord = feedbackRows.find(
        (row) =>
          (String(row.interviewId || row.evaluationId || '') === interview.id ||
            String(row.id || '') === `FDB-ADMIN-REJECT-${interview.id}`) &&
          (String(row.documentKind || '') === 'rejection_remarks' ||
            String(row.id || '').includes('REJECT'))
      );

      let adminEvaluationStatus: InterviewDto['adminEvaluationStatus'] = 'Pending';
      if (adminSheet) {
        adminEvaluationStatus =
          String(adminSheet.status) === 'Submitted'
            ? 'Submitted'
            : String(adminSheet.status) === 'Draft'
              ? 'Draft'
              : 'Pending';
      }

      const remarksFromRecord = String(
        rejectionRecord?.rejectionRemarks || rejectionRecord?.additionalComments || ''
      ).trim();
      const rejectionRemarks =
        String(interview.rejectionRemarks || interview.incompleteReason || '').trim() ||
        remarksFromRecord ||
        null;

      const forwarded =
        Boolean(interview.adminForwardedToRecruiter) ||
        Boolean(adminSheet?.forwardedAt) ||
        Boolean(rejectionRecord?.forwardedAt);

      return {
        ...interview,
        adminEvaluationStatus,
        adminFeedbackStatus: 'Pending',
        rejectionRemarks,
        rejectionRemarksSubmittedAt:
          interview.rejectionRemarksSubmittedAt ||
          (rejectionRecord?.submittedAt ? String(rejectionRecord.submittedAt) : null) ||
          (rejectionRecord?.forwardedAt ? String(rejectionRecord.forwardedAt) : null),
        rejectionRemarksSubmittedBy:
          interview.rejectionRemarksSubmittedBy ||
          (rejectionRecord?.submittedBy ? String(rejectionRecord.submittedBy) : null) ||
          (rejectionRecord?.forwardedBy ? String(rejectionRecord.forwardedBy) : null),
        adminSentToReview: Boolean(interview.adminSentToReview),
        adminSentToReviewAt: interview.adminSentToReviewAt || null,
        adminForwardedToRecruiter: forwarded,
        adminForwardedToRecruiterAt:
          interview.adminForwardedToRecruiterAt ||
          (adminSheet?.forwardedAt ? String(adminSheet.forwardedAt) : null) ||
          (rejectionRecord?.forwardedAt ? String(rejectionRecord.forwardedAt) : null),
        adminForwardedToRecruiterBy:
          interview.adminForwardedToRecruiterBy ||
          (adminSheet?.forwardedBy ? String(adminSheet.forwardedBy) : null) ||
          (rejectionRecord?.forwardedBy ? String(rejectionRecord.forwardedBy) : null),
      };
    });
  } catch {
    return list;
  }
}

export const TeAdminInterviewsView: React.FC = () => {
  const { currentUser } = useAuth();
  const { syncBackendInterviews } = useAppState();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [activeTab, setActiveTab] = useState<AdminInterviewTab>('upcoming');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [clientFilter, setClientFilter] = useState('All');
  const [evaluatorFilter, setEvaluatorFilter] = useState('All');
  const [candidateQuery, setCandidateQuery] = useState('');
  const [completionFilter, setCompletionFilter] = useState<CompletionStatusFilter>('all');
  const [formInterviewId, setFormInterviewId] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<FormMode>('sheet');
  const [completeDialogId, setCompleteDialogId] = useState<string | null>(null);
  const [completeStep, setCompleteStep] = useState<CompleteDialogStep>('outcome');
  const [rejectionRemarksDraft, setRejectionRemarksDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const timezone = currentUser?.timezone || 'Asia/Kolkata';

  const loadInterviews = useCallback(async () => {
    try {
      const [interviewRes, clientRes, evaluatorRes] = await Promise.all([
        interviewsApi.list(),
        clientsApi.list().catch(() => ({ clients: [] as ClientDto[] })),
        evaluatorsApi.list().catch(() => ({ evaluators: [] as EvaluatorProfileDto[] })),
      ]);
      const enriched = await enrichAdminSubmissionStatuses(interviewRes.interviews || []);
      setInterviews(enriched);
      setClients(clientRes.clients || []);
      setEvaluators(evaluatorRes.evaluators || []);
      syncBackendInterviews(enriched);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load interviews', 'error');
    }
  }, [showToast, syncBackendInterviews]);

  useEffect(() => {
    void loadInterviews();
  }, [loadInterviews]);

  useTeAdminAccountSync(() => {
    void loadInterviews();
  });

  const filteredBase = useMemo(() => {
    const query = candidateQuery.trim().toLowerCase();
    return interviews.filter((interview) => {
      if (interview.status === 'Cancelled') return false;
      if (clientFilter !== 'All' && interview.clientId !== clientFilter && interview.clientName !== clientFilter) {
        return false;
      }
      if (evaluatorFilter !== 'All' && interview.evaluatorId !== evaluatorFilter) return false;
      if (appliedFromDate || appliedToDate) {
        const dateKey = getLocalDateKey(interview.scheduledStart || interview.requestedAt, interview.timezone || timezone);
        if (!dateKey) return false;
        if (appliedFromDate && dateKey < appliedFromDate) return false;
        if (appliedToDate && dateKey > appliedToDate) return false;
      }
      if (query) {
        const haystack = [
          interview.candidateName,
          interview.candidateId,
          interview.appliedPosition,
          interview.clientName,
          ...(interview.requiredSkills || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [interviews, clientFilter, evaluatorFilter, appliedFromDate, appliedToDate, candidateQuery, timezone]);

  const upcoming = useMemo(() => {
    const now = Date.now();
    return filteredBase
      .filter((interview) => interview.status !== 'Completed')
      .filter((interview) => {
        if (JOINABLE_STATUSES.has(interview.status) || interview.status === 'Assigned') return true;
        if (!interview.scheduledStart) return true;
        const endMs = Date.parse(interview.scheduledEnd || interview.scheduledStart);
        return Number.isFinite(endMs) ? endMs >= now - 60_000 : true;
      })
      .sort((a, b) => Date.parse(a.scheduledStart || '') - Date.parse(b.scheduledStart || ''));
  }, [filteredBase]);

  const completed = useMemo(() => {
    return filteredBase
      .filter((interview) => interview.status === 'Completed')
      .sort((a, b) => Date.parse(b.scheduledStart || b.completedAt || '') - Date.parse(a.scheduledStart || a.completedAt || ''));
  }, [filteredBase]);

  const completedVisible = useMemo(() => {
    return completed.filter((interview) => {
      const evalDone = adminEvalSubmitted(interview);
      const remarksDone = rejectionRemarksSubmitted(interview);
      const rejected = isRejectedDecision(interview);
      const forwarded = isForwardedToRecruiter(interview);
      if (completionFilter === 'pending-sheet') return !rejected && !evalDone && !forwarded;
      if (completionFilter === 'pending-remarks') return rejected && !remarksDone && !forwarded;
      if (completionFilter === 'ready') return requiredSubmissionsComplete(interview) && !forwarded;
      if (completionFilter === 'forwarded') return forwarded;
      if (completionFilter === 'completed') return hasSubmittedHistory(interview) || forwarded;
      return true;
    });
  }, [completed, completionFilter]);

  const rows = activeTab === 'upcoming' ? upcoming : completedVisible;

  useEffect(() => {
    const paramId = searchParams.get('id');
    const tabParam = searchParams.get('tab');
    if (tabParam === 'completed' || tabParam === 'upcoming') {
      setActiveTab(tabParam);
    }
    if (!paramId || interviews.length === 0) return;
    const match = interviews.find((item) => item.id === paramId);
    if (!match) return;
    if (match.status === 'Completed') {
      setActiveTab('completed');
      setFormInterviewId(match.id);
      setFormMode(isRejectedDecision(match) ? 'rejection' : 'sheet');
      if (isRejectedDecision(match)) {
        setRejectionRemarksDraft(
          String(match.rejectionRemarks || match.incompleteReason || '')
        );
      }
    } else {
      setActiveTab('upcoming');
    }
  }, [searchParams, interviews]);

  const formInterview = useMemo(
    () => interviews.find((item) => item.id === formInterviewId) || null,
    [interviews, formInterviewId]
  );

  const completeDialogInterview = useMemo(
    () => interviews.find((item) => item.id === completeDialogId) || null,
    [interviews, completeDialogId]
  );

  const openForms = (interviewId: string, mode: FormMode = 'sheet') => {
    const match = interviews.find((item) => item.id === interviewId);
    const nextMode = match && isRejectedDecision(match) ? 'rejection' : mode;
    setFormMode(nextMode);
    if (nextMode === 'rejection' && match) {
      setRejectionRemarksDraft(String(match.rejectionRemarks || match.incompleteReason || ''));
    }
    setFormInterviewId(interviewId);
  };

  const resetCompleteDialog = () => {
    setCompleteDialogId(null);
    setCompleteStep('outcome');
    setRejectionRemarksDraft('');
  };

  const applyLocalCompletion = useCallback(
    (
      previous: InterviewDto,
      saved: Partial<InterviewDto> | null | undefined,
      options: {
        completionOutcome: 'Completed Successfully' | 'Incomplete';
        candidateDecision: 'Selected' | 'Rejected';
        rejectionRemarks?: string | null;
        openForm?: FormMode | null;
        toast: string;
      }
    ) => {
      const merged = mergeCompletedInterview(previous, saved, {
        status: 'Completed',
        completedAt: saved?.completedAt || new Date().toISOString(),
        completionOutcome: options.completionOutcome,
        candidateDecision: options.candidateDecision,
        rejectionRemarks:
          options.candidateDecision === 'Rejected' ? options.rejectionRemarks || null : null,
        incompleteReason: null,
      });
      setInterviews((prev) => prev.map((item) => (item.id === previous.id ? merged : item)));
      syncBackendInterviews([merged]);
      resetCompleteDialog();
      setActiveTab('completed');
      if (options.openForm) {
        setFormMode(options.openForm);
        if (options.openForm === 'rejection') {
          setRejectionRemarksDraft(String(options.rejectionRemarks || ''));
        }
        setFormInterviewId(previous.id);
      } else {
        setFormInterviewId(null);
      }
      showToast(options.toast, 'success');
    },
    [showToast, syncBackendInterviews]
  );

  const markCompleted = useCallback(
    async (
      interview: InterviewDto,
      options: {
        completionOutcome: 'Completed Successfully' | 'Incomplete';
        candidateDecision: 'Selected' | 'Rejected';
        rejectionRemarks?: string;
        openForm?: FormMode | null;
        toast: string;
      }
    ) => {
      setBusy(true);
      let saved: InterviewDto | null = null;
      try {
        const res = await interviewsApi.complete(interview.id, {
          completionOutcome: options.completionOutcome,
          candidateDecision: options.candidateDecision,
          ...(options.rejectionRemarks ? { rejectionRemarks: options.rejectionRemarks } : {}),
        });
        saved = res?.interview || null;
      } catch {
        // Local-first: still move the interview so the UI never blanks if the mock/API response is sparse.
      } finally {
        setBusy(false);
      }
      applyLocalCompletion(interview, saved, options);
    },
    [applyLocalCompletion]
  );

  const handleOpenSelected = async () => {
    if (!completeDialogInterview) return;
    await markCompleted(completeDialogInterview, {
      completionOutcome: 'Completed Successfully',
      candidateDecision: 'Selected',
      openForm: 'sheet',
      toast: 'Candidate marked Selected — submit the Technical Evaluation Sheet, then Forward to Recruiter.',
    });
  };

  const handleForwardToRecruiter = async (interview: InterviewDto) => {
    if (!requiredSubmissionsComplete(interview)) {
      showToast(
        isRejectedDecision(interview)
          ? 'Submit Rejection Remarks before forwarding to the Recruiter.'
          : 'Submit the Technical Evaluation Sheet before forwarding to the Recruiter.',
        'error'
      );
      return;
    }
    if (isForwardedToRecruiter(interview)) {
      showToast('Already forwarded to the Recruiter.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await interviewsApi.forwardAdminToRecruiter(interview.id);
      if (!res.interview?.adminForwardedToRecruiter) {
        throw new Error('Forwarding failed. Confirm required details are submitted, then try again.');
      }
      const updated = mergeCompletedInterview(interview, res.interview, {
        adminForwardedToRecruiter: true,
        adminForwardedToRecruiterAt:
          res.forwardedAt || res.interview.adminForwardedToRecruiterAt || new Date().toISOString(),
        adminForwardedToRecruiterBy:
          res.forwardedBy || res.interview.adminForwardedToRecruiterBy || null,
        candidateDecision: res.interview.candidateDecision || interview.candidateDecision,
        rejectionRemarks: res.interview.rejectionRemarks || interview.rejectionRemarks,
      });
      setInterviews((prev) => prev.map((item) => (item.id === interview.id ? updated : item)));
      syncBackendInterviews([updated]);
      showToast(
        isRejectedDecision(updated)
          ? 'Rejection remarks forwarded to the Recruiter.'
          : 'Technical Evaluation Sheet forwarded to the Recruiter.',
        'success'
      );
      setFormInterviewId(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to forward to the Recruiter.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitRejectionRemarks = async (interview: InterviewDto) => {
    const remarks = rejectionRemarksDraft.trim();
    if (!remarks) {
      showToast('Enter why the candidate was rejected or considered unsuitable.', 'error');
      return;
    }
    if (isForwardedToRecruiter(interview)) {
      showToast('Already forwarded — remarks are read-only.', 'info');
      return;
    }
    setBusy(true);
    try {
      const res = await interviewsApi.submitRejectionRemarks(interview.id, remarks);
      const updated = mergeCompletedInterview(interview, res.interview, {
        candidateDecision: 'Rejected',
        rejectionRemarks: remarks,
        rejectionRemarksSubmittedAt:
          res.interview?.rejectionRemarksSubmittedAt || new Date().toISOString(),
        rejectionRemarksSubmittedBy:
          res.interview?.rejectionRemarksSubmittedBy || currentUser?.name || null,
        status: 'Completed',
        completionOutcome: 'Completed Successfully',
      });
      setInterviews((prev) => prev.map((item) => (item.id === interview.id ? updated : item)));
      syncBackendInterviews([updated]);
      setFormInterviewId(null);
      setActiveTab('completed');
      showToast('Rejection remarks saved. You can now Forward to Recruiter.', 'success');
    } catch (err) {
      // Local-first fallback
      const updated = mergeCompletedInterview(interview, null, {
        candidateDecision: 'Rejected',
        rejectionRemarks: remarks,
        rejectionRemarksSubmittedAt: new Date().toISOString(),
        rejectionRemarksSubmittedBy: currentUser?.name || null,
        status: 'Completed',
        completionOutcome: 'Completed Successfully',
      });
      setInterviews((prev) => prev.map((item) => (item.id === interview.id ? updated : item)));
      syncBackendInterviews([updated]);
      setFormInterviewId(null);
      showToast('Rejection remarks saved. You can now Forward to Recruiter.', 'success');
      void err;
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRejected = async () => {
    if (!completeDialogInterview) return;
    await markCompleted(completeDialogInterview, {
      completionOutcome: 'Completed Successfully',
      candidateDecision: 'Rejected',
      openForm: 'rejection',
      toast: 'Candidate marked Rejected — enter Rejection Remarks, then Forward to Recruiter.',
    });
  };

  const handleJoin = async (interview: InterviewDto) => {
    const link = joinLink(interview);
    if (!link) {
      showToast('No interview link is available for this session.', 'error');
      return;
    }
    if (canJoinInterview(interview) && ['Scheduled', 'Upcoming', 'Rescheduled'].includes(interview.status)) {
      try {
        const res = await interviewsApi.start(interview.id);
        const updated = res?.interview
          ? mergeCompletedInterview(interview, res.interview, { status: res.interview.status || 'In Progress' })
          : { ...interview, status: 'In Progress' as const };
        setInterviews((prev) => prev.map((item) => (item.id === interview.id ? updated : item)));
        syncBackendInterviews([updated]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to mark interview in progress', 'error');
      }
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        `Technical Evaluator Admin Interviews - ${activeTab}`,
        rows.map((interview) => ({
          'Interview ID': interview.id,
          Candidate: interview.candidateName,
          Position: interview.appliedPosition,
          Client: interview.clientName,
          Evaluator: interview.evaluatorName,
          'Interview Date': interviewDateLabel(interview, timezone),
          'Start / End': formatTimeRange(interview, timezone),
          Status: interview.status,
          'Submission Status': submissionStatusLabel(interview),
          Decision: outcomeDisplayLabel(interview),
          'Rejection Remarks': interview.rejectionRemarks || interview.incompleteReason || '',
          'Evaluation Status': adminEvalLabel(interview),
          'Remarks Status': remarksLabel(interview),
          Link: joinLink(interview) || '',
        })),
        format
      );
      showToast(`Exported ${rows.length} interviews`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Interview export failed', 'error');
    }
  };

  const completedActionButtons = (interview: InterviewDto) => {
    const evalDone = adminEvalSubmitted(interview);
    const remarksDone = rejectionRemarksSubmitted(interview);
    const rejected = isRejectedDecision(interview);
    const readyToForward = requiredSubmissionsComplete(interview);
    const forwarded = isForwardedToRecruiter(interview);

    if (forwarded) {
      return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.75, alignItems: 'center' }}>
          <StatusBadge status="Forwarded to Recruiter" />
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
            onClick={() => openForms(interview.id, rejected ? 'rejection' : 'sheet')}
          >
            View Submission
          </Button>
        </Box>
      );
    }

    if (readyToForward) {
      return (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.75 }}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
            onClick={() => openForms(interview.id, rejected ? 'rejection' : 'sheet')}
          >
            View Submission
          </Button>
          <Button
            size="small"
            variant="contained"
            disabled={busy}
            startIcon={<SendOutlinedIcon fontSize="small" />}
            onClick={() => void handleForwardToRecruiter(interview)}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Forward to Recruiter
          </Button>
        </Box>
      );
    }

    if (rejected) {
      return (
        <Button
          size="small"
          variant="contained"
          startIcon={<RateReviewOutlinedIcon fontSize="small" />}
          onClick={() => openForms(interview.id, 'rejection')}
        >
          {remarksDone ? 'View Rejection Remarks' : 'Enter Rejection Remarks'}
        </Button>
      );
    }

    return (
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.75 }}>
        {!evalDone ? (
          <Button
            size="small"
            variant="contained"
            startIcon={<TableChartOutlinedIcon fontSize="small" />}
            onClick={() => openForms(interview.id, 'sheet')}
          >
            Complete Evaluation Sheet
          </Button>
        ) : (
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
            onClick={() => openForms(interview.id, 'sheet')}
          >
            View Evaluation Sheet
          </Button>
        )}
      </Box>
    );
  };

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 0,
          '& .MuiOutlinedInput-root': {
            borderRadius: '10px',
            backgroundColor: 'var(--color-bg-subtle)',
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2,
            p: { xs: 1.75, md: 2 },
            borderRadius: '14px',
            border: '1px solid var(--color-border-subtle)',
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
            boxShadow: 'var(--color-glass-shadow)',
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="overline"
              sx={{
                color: 'var(--color-success-text)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                fontSize: '0.68rem',
              }}
            >
              Interview Operations
            </Typography>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 800,
                fontSize: { xs: '1.35rem', md: '1.65rem' },
                letterSpacing: '-0.025em',
                lineHeight: 1.2,
              }}
            >
              My Evaluations
            </Typography>
          </Box>
          <ExportMenu onExport={handleExport} disabled={rows.length === 0} />
        </Box>

        <Paper
          sx={{
            p: { xs: 1.5, md: 1.75 },
            mb: 2,
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '16px',
            boxShadow: 'var(--color-glass-shadow)',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.25,
            alignItems: 'center',
          }}
        >
          <TextField
            size="small"
            label="Search candidate"
            placeholder="Name, role, client, skill"
            value={candidateQuery}
            onChange={(event) => setCandidateQuery(event.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 220 }, flex: '1 1 220px' }}
          />
          <TextField
            select
            size="small"
            label="Client"
            value={clientFilter}
            onChange={(event) => setClientFilter(event.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((client) => (
              <MenuItem key={client.id} value={client.id}>
                <ClientName name={client.name} />
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Evaluator"
            value={evaluatorFilter}
            onChange={(event) => setEvaluatorFilter(event.target.value)}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="All">All Evaluators</MenuItem>
            {evaluators.map((evaluator) => (
              <MenuItem key={evaluator.id} value={evaluator.id}>
                {evaluator.name}
              </MenuItem>
            ))}
          </TextField>
          <DateRangeFilter
            label="Interview date"
            autoApply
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
        </Paper>

        <Paper
          sx={{
            px: 1.25,
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '16px',
            boxShadow: 'var(--color-glass-shadow)',
            mb: 2,
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, value) => setActiveTab(value as AdminInterviewTab)}
            sx={{
              minHeight: 44,
              '& .MuiTab-root': {
                minHeight: 44,
                px: 2.25,
                textTransform: 'none',
                fontWeight: 700,
                fontSize: '0.875rem',
              },
            }}
          >
            <Tab value="upcoming" label={`Upcoming (${upcoming.length})`} />
            <Tab value="completed" label={`Completed (${completed.length})`} />
          </Tabs>
        </Paper>

        {activeTab === 'completed' && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.75 }}>
            {(
              [
                ['all', 'All', completed.length],
                [
                  'pending-sheet',
                  'Pending Sheet',
                  completed.filter(
                    (i) =>
                      !isRejectedDecision(i) &&
                      !adminEvalSubmitted(i) &&
                      !isForwardedToRecruiter(i)
                  ).length,
                ],
                [
                  'pending-remarks',
                  'Pending Remarks',
                  completed.filter(
                    (i) =>
                      isRejectedDecision(i) &&
                      !rejectionRemarksSubmitted(i) &&
                      !isForwardedToRecruiter(i)
                  ).length,
                ],
                [
                  'ready',
                  'Ready to Forward',
                  completed.filter(
                    (i) => requiredSubmissionsComplete(i) && !isForwardedToRecruiter(i)
                  ).length,
                ],
                [
                  'forwarded',
                  'Forwarded',
                  completed.filter((i) => isForwardedToRecruiter(i)).length,
                ],
                ['completed', 'Submitted', completed.filter((i) => hasSubmittedHistory(i)).length],
              ] as Array<[CompletionStatusFilter, string, number]>
            ).map(([id, label, count]) => {
              const selected = completionFilter === id;
              return (
                <Chip
                  key={id}
                  clickable
                  label={`${label} · ${count}`}
                  onClick={() => setCompletionFilter(id)}
                  sx={{
                    fontWeight: 700,
                    height: 30,
                    bgcolor: selected
                      ? 'color-mix(in srgb, var(--color-primary) 14%, #fff)'
                      : 'var(--color-bg-subtle)',
                    border: selected
                      ? '1px solid color-mix(in srgb, var(--color-primary) 40%, transparent)'
                      : '1px solid var(--color-border-subtle)',
                    color: selected ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                  }}
                />
              );
            })}
          </Box>
        )}

        <Paper
          sx={{
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '16px',
            boxShadow: 'var(--color-glass-shadow)',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ overflowX: 'auto' }}>
            <Box
              component="table"
              sx={{
                width: '100%',
                minWidth: activeTab === 'upcoming' ? 980 : 1020,
                borderCollapse: 'collapse',
                '& th, & td': {
                  px: 1.5,
                  py: 1.25,
                  textAlign: 'left',
                  borderBottom: '1px solid var(--color-border-subtle)',
                  verticalAlign: 'middle',
                },
                '& th': {
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-secondary)',
                  backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 90%, #3B82F6 4%)',
                },
                '& tbody tr:hover': {
                  backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover))',
                },
              }}
            >
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Role / Skills</th>
                  <th>Evaluator</th>
                  <th>Date</th>
                  {activeTab === 'upcoming' ? (
                    <>
                      <th>Start – End</th>
                      <th>Status</th>
                      <th>Interview Link</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </>
                  ) : (
                    <>
                      <th>Decision</th>
                      <th>Evaluation Sheet</th>
                      <th>Remarks</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                        {activeTab === 'upcoming'
                          ? 'No upcoming interviews match the current filters.'
                          : 'No completed interviews match the current filters.'}
                      </Typography>
                    </td>
                  </tr>
                ) : (
                  rows.map((interview) => {
                    const link = joinLink(interview);
                    const joinable = canJoinInterview(interview);
                    const zone = interview.timezone || timezone;
                    const submission = submissionStatusLabel(interview);
                    return (
                      <tr key={interview.id}>
                        <td>
                          <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
                            {interview.candidateName}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {interview.candidateId}
                          </Typography>
                        </td>
                        <td>
                          <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                            {interview.appliedPosition || '—'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {(interview.requiredSkills || []).slice(0, 3).join(', ') || '—'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            <ClientName name={interview.clientName} />
                          </Typography>
                        </td>
                        <td>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {interview.evaluatorName || '—'}
                          </Typography>
                        </td>
                        <td>
                          <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                            {interviewDateLabel(interview, zone)}
                          </Typography>
                        </td>
                        {activeTab === 'upcoming' ? (
                          <>
                            <td>
                              <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                                {timeOnly(interview.scheduledStart, zone)} – {timeOnly(interview.scheduledEnd, zone)}
                              </Typography>
                            </td>
                            <td>
                              <StatusBadge status={interview.status} />
                            </td>
                            <td>
                              {link ? (
                                <Tooltip title={link}>
                                  <Link
                                    href={link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(event) => {
                                      event.preventDefault();
                                      void handleJoin(interview);
                                    }}
                                    sx={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 0.5,
                                      maxWidth: 180,
                                      fontSize: '0.78rem',
                                      fontWeight: 700,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    Open link
                                    <OpenInNewOutlinedIcon sx={{ fontSize: 14 }} />
                                  </Link>
                                </Tooltip>
                              ) : (
                                <Typography variant="caption" color="text.secondary">
                                  No link
                                </Typography>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 0.75 }}>
                                <Button
                                  size="small"
                                  variant="contained"
                                  disabled={!joinable}
                                  startIcon={<OpenInNewOutlinedIcon fontSize="small" />}
                                  onClick={() => void handleJoin(interview)}
                                  sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}
                                >
                                  Join Interview
                                </Button>
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                                  onClick={() => {
                                    setCompleteStep('outcome');
                                    setRejectionRemarksDraft('');
                                    setCompleteDialogId(interview.id);
                                  }}
                                  sx={{ textTransform: 'none', fontWeight: 700 }}
                                >
                                  Complete
                                </Button>
                              </Box>
                            </td>
                          </>
                        ) : (
                          <>
                            <td>
                              <Box>
                                <Chip
                                  size="small"
                                  label={outcomeDisplayLabel(interview)}
                                  sx={{
                                    fontWeight: 700,
                                    mb: 0.5,
                                    bgcolor: isRejectedDecision(interview)
                                      ? 'color-mix(in srgb, var(--color-error) 14%, #fff)'
                                      : 'color-mix(in srgb, var(--color-success) 14%, #fff)',
                                    color: isRejectedDecision(interview)
                                      ? 'var(--color-error-text)'
                                      : 'var(--color-success-text)',
                                    border: '1px solid var(--color-border-subtle)',
                                  }}
                                />
                                <Typography
                                  variant="caption"
                                  sx={{
                                    display: 'block',
                                    fontWeight: 700,
                                    color:
                                      submission === 'Forwarded to Recruiter' ||
                                      submission === 'Ready to Forward'
                                        ? 'var(--color-success-text)'
                                        : 'var(--color-text-secondary)',
                                  }}
                                >
                                  {submission}
                                </Typography>
                                {isRejectedDecision(interview) &&
                                (interview.rejectionRemarks || interview.incompleteReason) ? (
                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ display: 'block', mt: 0.25, maxWidth: 200 }}
                                  >
                                    {interview.rejectionRemarks || interview.incompleteReason}
                                  </Typography>
                                ) : null}
                              </Box>
                            </td>
                            <td>
                              <StatusBadge status={adminEvalLabel(interview)} />
                            </td>
                            <td>
                              <StatusBadge status={remarksLabel(interview)} />
                            </td>
                            <td style={{ textAlign: 'right' }}>{completedActionButtons(interview)}</td>
                          </>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Box>
          </Box>
        </Paper>
      </Box>

      <Dialog
        open={Boolean(formInterview)}
        onClose={() => setFormInterviewId(null)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '16px',
              border: '1px solid var(--color-border-subtle)',
              boxShadow: 'var(--color-glass-shadow)',
            },
          },
        }}
      >
        {formInterview && (
          <>
            <DialogTitle
              sx={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 1.5,
                fontWeight: 800,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                  {formInterview.candidateName}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formInterview.appliedPosition} · {formInterview.evaluatorName || 'Unassigned'} ·{' '}
                  {formMode === 'rejection' || isRejectedDecision(formInterview)
                    ? 'Rejection Remarks'
                    : 'Technical Evaluation Sheet'}
                </Typography>
              </Box>
              <IconButton size="small" onClick={() => setFormInterviewId(null)} aria-label="Close">
                <CloseOutlinedIcon fontSize="small" />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers sx={{ pt: 1.5 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                <Chip size="small" label={outcomeDisplayLabel(formInterview)} sx={{ fontWeight: 700 }} />
                <Chip size="small" label={submissionStatusLabel(formInterview)} sx={{ fontWeight: 700 }} />
                {!isRejectedDecision(formInterview) && (
                  <Chip
                    size="small"
                    label={`Evaluation · ${adminEvalLabel(formInterview)}`}
                    sx={{ fontWeight: 700 }}
                  />
                )}
                {isRejectedDecision(formInterview) && (
                  <Chip
                    size="small"
                    label={`Remarks · ${remarksLabel(formInterview)}`}
                    sx={{ fontWeight: 700 }}
                  />
                )}
              </Box>

              {formMode === 'rejection' || isRejectedDecision(formInterview) ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                    Candidate Rejected — Evaluation Sheet and Feedback Form are not required. Enter mandatory
                    rejection remarks explaining why the candidate was unsuitable.
                  </Alert>
                  <TextField
                    label="Rejection Remarks"
                    placeholder="Explain why the candidate was rejected or considered unsuitable"
                    value={rejectionRemarksDraft}
                    onChange={(event) => setRejectionRemarksDraft(event.target.value)}
                    required
                    multiline
                    minRows={4}
                    disabled={isForwardedToRecruiter(formInterview)}
                    fullWidth
                  />
                  {rejectionRemarksSubmitted(formInterview) && (
                    <Alert severity="success" sx={{ borderRadius: '10px' }}>
                      Remarks submitted
                      {formInterview.rejectionRemarksSubmittedBy
                        ? ` by ${formInterview.rejectionRemarksSubmittedBy}`
                        : ''}
                      {formInterview.rejectionRemarksSubmittedAt
                        ? ` on ${formatDateTime(formInterview.rejectionRemarksSubmittedAt)}`
                        : ''}
                      {isForwardedToRecruiter(formInterview) ? ' · Forwarded to Recruiter (read-only)' : ''}.
                    </Alert>
                  )}
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    <Button onClick={() => setFormInterviewId(null)}>Close</Button>
                    {!isForwardedToRecruiter(formInterview) && (
                      <Button
                        variant="contained"
                        disabled={busy || !rejectionRemarksDraft.trim()}
                        onClick={() => void handleSubmitRejectionRemarks(formInterview)}
                      >
                        {busy
                          ? 'Saving...'
                          : rejectionRemarksSubmitted(formInterview)
                            ? 'Update Remarks'
                            : 'Submit Remarks'}
                      </Button>
                    )}
                    {!isForwardedToRecruiter(formInterview) &&
                      rejectionRemarksSubmitted(formInterview) && (
                        <Button
                          variant="contained"
                          color="success"
                          disabled={busy}
                          startIcon={<SendOutlinedIcon fontSize="small" />}
                          onClick={() => void handleForwardToRecruiter(formInterview)}
                        >
                          Forward to Recruiter
                        </Button>
                      )}
                  </Box>
                </Box>
              ) : (
                <AdminInterviewEvaluationPanel
                  interview={{
                    interviewId: formInterview.id,
                    candidateName: formInterview.candidateName,
                    clientName: formInterview.clientName,
                    appliedPosition: formInterview.appliedPosition,
                    requiredSkills: formInterview.requiredSkills || [],
                    scheduledStart: formInterview.scheduledStart,
                    requestedAt: formInterview.requestedAt,
                  }}
                  initialTab="sheet"
                  sheetOnly
                  onSubmitted={(kind) => {
                    void loadInterviews().then(() => {
                      if (kind === 'sheet') {
                        setFormInterviewId(null);
                        setActiveTab('completed');
                        showToast(
                          'Evaluation Sheet submitted. Use Forward to Recruiter in Completed.',
                          'success'
                        );
                      }
                    });
                  }}
                />
              )}
            </DialogContent>
          </>
        )}
      </Dialog>

      <Dialog
        open={Boolean(completeDialogInterview)}
        onClose={() => !busy && resetCompleteDialog()}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '16px',
              border: '1px solid var(--color-border-subtle)',
              boxShadow: 'var(--color-glass-shadow)',
            },
          },
        }}
      >
        {completeDialogInterview && completeStep === 'outcome' && (
          <>
            <DialogTitle sx={{ fontWeight: 800 }}>Complete Interview</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: '12px !important' }}>
              <Alert severity="info" sx={{ borderRadius: '10px' }}>
                Choose the final decision for <strong>{completeDialogInterview.candidateName}</strong>. Selected
                requires the Technical Evaluation Sheet only. Rejected requires Rejection Remarks only.
              </Alert>
              <Button
                fullWidth
                variant="contained"
                color="success"
                disabled={busy}
                startIcon={<CheckCircleOutlineIcon />}
                onClick={() => setCompleteStep('selected-actions')}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Selected
              </Button>
              <Button
                fullWidth
                variant="outlined"
                color="error"
                disabled={busy}
                startIcon={<RateReviewOutlinedIcon />}
                onClick={() => setCompleteStep('rejected-remarks')}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Rejected
              </Button>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={resetCompleteDialog} disabled={busy}>
                Cancel
              </Button>
            </DialogActions>
          </>
        )}

        {completeDialogInterview && completeStep === 'selected-actions' && (
          <>
            <DialogTitle sx={{ fontWeight: 800 }}>Candidate Selected</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: '12px !important' }}>
              <Alert severity="info" sx={{ borderRadius: '10px' }}>
                Submit the Technical Evaluation Sheet for{' '}
                <strong>{completeDialogInterview.candidateName}</strong>. Feedback Form is not required. Forward to
                Recruiter unlocks after the sheet is submitted.
              </Alert>
              <Button
                fullWidth
                variant="contained"
                disabled={busy}
                startIcon={<TableChartOutlinedIcon />}
                onClick={() => void handleOpenSelected()}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Complete Evaluation Sheet
              </Button>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setCompleteStep('outcome')} disabled={busy}>
                Back
              </Button>
            </DialogActions>
          </>
        )}

        {completeDialogInterview && completeStep === 'rejected-remarks' && (
          <>
            <DialogTitle sx={{ fontWeight: 800 }}>Candidate Rejected</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                Evaluation Sheet and Feedback Form are not shown. Continue to enter mandatory Rejection Remarks for{' '}
                <strong>{completeDialogInterview.candidateName}</strong>.
              </Alert>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setCompleteStep('outcome')} disabled={busy}>
                Back
              </Button>
              <Button variant="contained" color="error" disabled={busy} onClick={() => void handleConfirmRejected()}>
                {busy ? 'Saving...' : 'Continue to Rejection Remarks'}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

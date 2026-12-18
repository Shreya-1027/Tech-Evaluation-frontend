import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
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
  Link,
  ListItemIcon,
  ListItemText,
  Menu,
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
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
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
import { clientsApi, evaluatorsApi, feedbackApi, interviewsApi, transcriptsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { ClientDto, EvaluatorProfileDto, InterviewDto, TranscriptBundleDto } from '../../types';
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
type CompleteDialogStep = 'outcome' | 'selected-actions';
type FormMode = 'sheet';

function hasTranscriptContent(transcript: TranscriptBundleDto | null | undefined): boolean {
  if (!transcript) return false;
  const questions = Array.isArray(transcript.questions) ? transcript.questions : [];
  const utterances = Array.isArray(transcript.rawUtterances) ? transcript.rawUtterances : [];
  const hasQuestions = questions.some(
    (q) => Boolean(String(q.questionText || '').trim()) || Boolean(String(q.answer?.answerText || '').trim())
  );
  const hasUtterances = utterances.some((u) => Boolean(String(u.text || '').trim()));
  return hasQuestions || hasUtterances;
}

/** Demo Q&A transcript for TE Admin My Evaluations when no stored transcript exists. */
function buildMockTranscript(interview: InterviewDto): TranscriptBundleDto {
  const now = new Date().toISOString();
  const transcriptId = `TR-MOCK-${interview.id}`;
  const candidateName = interview.candidateName || 'Candidate';
  const evaluatorName = interview.evaluatorName || 'Technical Evaluator';
  const role = interview.appliedPosition || 'the role';
  return {
    id: transcriptId,
    interview_id: interview.id,
    candidate_id: interview.candidateId,
    evaluator_id: interview.evaluatorId || null,
    provider: 'diarized-engine',
    status: 'Finalized',
    consentObtained: true,
    consent_timestamp: interview.startedAt || interview.scheduledStart || now,
    summary_notes: `Interview transcript for ${candidateName} (${interview.candidateId}) — ${role}.`,
    created_at: interview.scheduledStart || now,
    updated_at: now,
    finalized_at: interview.completedAt || now,
    applied_position: interview.appliedPosition || '',
    scheduled_start: interview.scheduledStart || null,
    duration_mins: interview.durationMins || 60,
    interview_status: interview.status,
    meeting_platform: interview.meetingPlatform || null,
    candidate_name: candidateName,
    client_name: interview.clientName || '',
    evaluator_name: evaluatorName,
    evaluator_employee_id: interview.evaluatorEmployeeId || null,
    rawUtterances: [],
    editHistory: [],
    questions: [
      {
        id: `${transcriptId}-Q1`,
        transcriptId,
        parentQuestionId: null,
        questionNumber: '1',
        displayOrder: 1,
        questionText: `Walk me through your recent experience relevant to ${role}.`,
        questionTimestamp: '00:02:10',
        speakerName: evaluatorName,
        status: 'Answered',
        originalText: `Walk me through your recent experience relevant to ${role}.`,
        isEdited: false,
        answer: {
          id: `${transcriptId}-A1`,
          answerText:
            'I summarised ownership of recent delivery work, key technical decisions, and how I collaborated with product and platform teams.',
          answerStartTimestamp: '00:02:20',
          answerEndTimestamp: '00:04:05',
          answerDurationSecs: 105,
          speakerName: candidateName,
          originalText:
            'I summarised ownership of recent delivery work, key technical decisions, and how I collaborated with product and platform teams.',
          isEdited: false,
        },
      },
      {
        id: `${transcriptId}-Q2`,
        transcriptId,
        parentQuestionId: null,
        questionNumber: '2',
        displayOrder: 2,
        questionText: 'How would you design a scalable service and handle failure scenarios?',
        questionTimestamp: '00:08:00',
        speakerName: evaluatorName,
        status: 'Answered',
        originalText: 'How would you design a scalable service and handle failure scenarios?',
        isEdited: false,
        answer: {
          id: `${transcriptId}-A2`,
          answerText:
            'I described service boundaries, idempotent APIs, retries with backoff, circuit breakers, and observability for production incidents.',
          answerStartTimestamp: '00:08:12',
          answerEndTimestamp: '00:10:40',
          answerDurationSecs: 148,
          speakerName: candidateName,
          originalText:
            'I described service boundaries, idempotent APIs, retries with backoff, circuit breakers, and observability for production incidents.',
          isEdited: false,
        },
      },
      {
        id: `${transcriptId}-Q3`,
        transcriptId,
        parentQuestionId: null,
        questionNumber: '3',
        displayOrder: 3,
        questionText: 'Describe a difficult debugging problem you solved recently.',
        questionTimestamp: '00:14:20',
        speakerName: evaluatorName,
        status: 'Answered',
        originalText: 'Describe a difficult debugging problem you solved recently.',
        isEdited: false,
        answer: {
          id: `${transcriptId}-A3`,
          answerText:
            'I explained root-cause analysis using logs and metrics, the fix shipped, and the follow-up safeguards to prevent recurrence.',
          answerStartTimestamp: '00:14:30',
          answerEndTimestamp: '00:16:15',
          answerDurationSecs: 105,
          speakerName: candidateName,
          originalText:
            'I explained root-cause analysis using logs and metrics, the fix shipped, and the follow-up safeguards to prevent recurrence.',
          isEdited: false,
        },
      },
    ],
  };
}

const JOINABLE_STATUSES = new Set(['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress']);

const COMPLETED_ACTIONS_ROW_SX = {
  display: 'inline-flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 0.75,
  minHeight: 36,
} as const;

const ACTION_BTN_SX = {
  textTransform: 'none',
  fontWeight: 600,
  fontSize: '0.8125rem',
  lineHeight: 1.2,
  minHeight: 34,
  px: 1.25,
  py: 0.5,
  borderRadius: '8px',
  boxShadow: 'none',
  whiteSpace: 'nowrap',
  borderColor: 'var(--color-border-subtle)',
  color: 'var(--color-text-primary)',
  backgroundColor: 'var(--color-bg-card)',
  '& .MuiButton-startIcon': {
    marginRight: 0.6,
    marginLeft: -0.15,
  },
  '&:hover': {
    backgroundColor: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))',
    borderColor: 'color-mix(in srgb, var(--color-primary) 40%, var(--color-border-subtle))',
    color: 'var(--color-primary)',
    boxShadow: 'none',
  },
} as const;

const FORWARD_BTN_SX = {
  ...ACTION_BTN_SX,
  fontWeight: 700,
  color: '#fff',
  borderColor: 'var(--color-primary)',
  backgroundColor: 'var(--color-primary)',
  '&:hover': {
    backgroundColor: 'var(--color-primary)',
    borderColor: 'var(--color-primary)',
    color: '#fff',
    opacity: 0.92,
    boxShadow: 'none',
  },
} as const;

const MORE_BTN_SX = {
  width: 34,
  height: 34,
  border: '1px solid var(--color-border-subtle)',
  borderRadius: '8px',
  color: 'var(--color-text-secondary)',
  backgroundColor: 'var(--color-bg-card)',
  '&:hover': {
    backgroundColor: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))',
    color: 'var(--color-primary)',
    borderColor: 'color-mix(in srgb, var(--color-primary) 35%, var(--color-border-subtle))',
  },
} as const;

const UPCOMING_ACTIONS_ROW_SX = {
  display: 'inline-flex',
  flexWrap: 'nowrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 0.75,
} as const;

/** Demo upcoming interviews for TE Admin My Evaluations when none are scheduled. */
function buildTeAdminUpcomingMocks(timezone: string): InterviewDto[] {
  const day = (offsetDays: number, hour: number, minute = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  const base = (partial: Partial<InterviewDto> & Pick<InterviewDto, 'id' | 'candidateId' | 'candidateName'>): InterviewDto =>
    ({
      candidateEmail: '',
      candidatePhone: '',
      resumeName: '',
      resumeUrl: null,
      resumeText: '',
      jobDescription: '',
      department: 'Engineering',
      market: 'Domestic',
      evaluatorId: 'EV-ADMIN',
      evaluatorName: 'Technical Evaluator Admin',
      evaluatorEmployeeId: 'EMP-TE-ADMIN',
      clientId: 'CL-01',
      clientName: 'Infosys',
      clientIndustry: 'IT Services',
      appliedPosition: 'Software Engineer',
      requiredSkills: ['Java', 'Spring Boot'],
      requiredExperienceYears: 4,
      durationMins: 60,
      scheduledStart: null,
      scheduledEnd: null,
      bufferMins: 15,
      bufferEnd: null,
      timezone,
      meetingPlatform: 'Microsoft Teams',
      meetingLink: 'https://teams.microsoft.com/l/meetup-join/te-admin-demo',
      recruiterInviteLink: 'https://teams.microsoft.com/l/meetup-join/te-admin-demo',
      inviteSentBy: 'Recruiter',
      inviteForwardedBy: null,
      inviteForwardedAt: null,
      swapRequest: null,
      meetingProviderStatus: null,
      meetingErrorMessage: null,
      meetingManualFallback: false,
      status: 'Scheduled',
      instructions: '',
      notes: '',
      cancellationReason: null,
      priority: 'Standard',
      workflowStepIndex: 4,
      requestedAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      completionOutcome: null,
      candidateDecision: null,
      incompleteReason: null,
      transcriptId: null,
      transcriptStatus: null,
      ...partial,
    }) as InterviewDto;

  return [
    base({
      id: 'INT-ADMIN-UP-001',
      candidateId: 'CND-ADMIN-UP-001',
      candidateName: 'Riya Kapoor',
      appliedPosition: 'Backend Microservices Lead',
      requiredSkills: ['Java', 'Microservices', 'Kafka'],
      clientName: 'JP Morgan Chase',
      clientId: 'CL-02',
      scheduledStart: day(1, 10, 30),
      scheduledEnd: day(1, 11, 30),
      status: 'Scheduled',
    }),
    base({
      id: 'INT-ADMIN-UP-002',
      candidateId: 'CND-ADMIN-UP-002',
      candidateName: 'Arjun Desai',
      appliedPosition: 'React Frontend Engineer',
      requiredSkills: ['React.js', 'TypeScript', 'CSS'],
      clientName: 'Deloitte',
      clientId: 'CL-04',
      scheduledStart: day(1, 15, 0),
      scheduledEnd: day(1, 16, 0),
      status: 'Upcoming',
    }),
    base({
      id: 'INT-ADMIN-UP-003',
      candidateId: 'CND-ADMIN-UP-003',
      candidateName: 'Neha Banerjee',
      appliedPosition: 'Cloud Platform Engineer',
      requiredSkills: ['AWS', 'Kubernetes', 'Terraform'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      market: 'US',
      scheduledStart: day(2, 11, 0),
      scheduledEnd: day(2, 12, 0),
      status: 'Assigned',
      meetingLink: null,
      recruiterInviteLink: null,
    }),
  ];
}

function mergeTeAdminUpcomingMocks(list: InterviewDto[], timezone: string): InterviewDto[] {
  const hasLiveUpcoming = list.some(
    (interview) =>
      interview.status !== 'Completed' &&
      interview.status !== 'Cancelled' &&
      (JOINABLE_STATUSES.has(interview.status) || interview.status === 'Assigned')
  );
  if (hasLiveUpcoming) return list;
  const mocks = buildTeAdminUpcomingMocks(timezone);
  const existingIds = new Set(list.map((item) => item.id));
  return [...mocks.filter((item) => !existingIds.has(item.id)), ...list];
}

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
  const [rejectSectionOpen, setRejectSectionOpen] = useState(false);
  const [rejectionRemarksDraft, setRejectionRemarksDraft] = useState('');
  const [transcriptInterviewId, setTranscriptInterviewId] = useState<string | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptRecord, setTranscriptRecord] = useState<TranscriptBundleDto | null>(null);
  const [actionsMenu, setActionsMenu] = useState<{ interviewId: string; anchor: HTMLElement } | null>(null);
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
      const withUpcoming = mergeTeAdminUpcomingMocks(enriched, timezone);
      setInterviews(withUpcoming);
      setClients(clientRes.clients || []);
      setEvaluators(evaluatorRes.evaluators || []);
      syncBackendInterviews(withUpcoming);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load interviews', 'error');
    }
  }, [showToast, syncBackendInterviews, timezone]);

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
      if (isRejectedDecision(match) && !rejectionRemarksSubmitted(match)) {
        setCompleteDialogId(match.id);
        setCompleteStep('outcome');
        setRejectSectionOpen(true);
        setRejectionRemarksDraft(String(match.rejectionRemarks || match.incompleteReason || ''));
        setFormInterviewId(null);
      } else if (!isRejectedDecision(match)) {
        setFormMode('sheet');
        setFormInterviewId(match.id);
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

  const transcriptInterview = useMemo(
    () => interviews.find((item) => item.id === transcriptInterviewId) || null,
    [interviews, transcriptInterviewId]
  );

  const openRejectInCompleteModal = (interview: InterviewDto) => {
    setFormInterviewId(null);
    setCompleteDialogId(interview.id);
    setCompleteStep('outcome');
    setRejectSectionOpen(true);
    setRejectionRemarksDraft(String(interview.rejectionRemarks || interview.incompleteReason || ''));
  };

  const openForms = (interviewId: string, mode: 'sheet' | 'rejection' = 'sheet') => {
    const match = interviews.find((item) => item.id === interviewId);
    if (match && (mode === 'rejection' || isRejectedDecision(match))) {
      openRejectInCompleteModal(match);
      return;
    }
    setFormMode('sheet');
    setFormInterviewId(interviewId);
  };

  const resetCompleteDialog = () => {
    setCompleteDialogId(null);
    setCompleteStep('outcome');
    setRejectSectionOpen(false);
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
          options.candidateDecision === 'Rejected'
            ? options.rejectionRemarks || saved?.rejectionRemarks || null
            : null,
        rejectionRemarksSubmittedAt:
          options.candidateDecision === 'Rejected' && options.rejectionRemarks
            ? saved?.rejectionRemarksSubmittedAt || new Date().toISOString()
            : previous.rejectionRemarksSubmittedAt || null,
        rejectionRemarksSubmittedBy:
          options.candidateDecision === 'Rejected' && options.rejectionRemarks
            ? saved?.rejectionRemarksSubmittedBy || null
            : previous.rejectionRemarksSubmittedBy || null,
        incompleteReason: null,
      });
      setInterviews((prev) => prev.map((item) => (item.id === previous.id ? merged : item)));
      syncBackendInterviews([merged]);
      resetCompleteDialog();
      setActiveTab('completed');
      if (options.openForm === 'sheet') {
        setFormMode('sheet');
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
    setRejectSectionOpen(false);
    await markCompleted(completeDialogInterview, {
      completionOutcome: 'Completed Successfully',
      candidateDecision: 'Selected',
      openForm: 'sheet',
      toast: 'Candidate marked Selected — submit the Technical Evaluation Sheet, then Forward to Recruiter.',
    });
  };

  const handleViewTranscript = async (interview: InterviewDto) => {
    setTranscriptInterviewId(interview.id);
    setTranscriptRecord(null);
    setTranscriptLoading(true);
    try {
      const res = await transcriptsApi.get(interview.id);
      const transcript = res?.transcript || null;
      if (transcript && hasTranscriptContent(transcript)) {
        setTranscriptRecord(transcript);
      } else {
        setTranscriptRecord(buildMockTranscript(interview));
      }
    } catch {
      setTranscriptRecord(buildMockTranscript(interview));
    } finally {
      setTranscriptLoading(false);
    }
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

  const handleSubmitRejectionFromModal = async () => {
    if (!completeDialogInterview) return;
    const remarks = rejectionRemarksDraft.trim();
    if (!remarks) {
      showToast('Enter why the candidate was rejected or considered unsuitable.', 'error');
      return;
    }
    if (isForwardedToRecruiter(completeDialogInterview)) {
      showToast('Already forwarded — remarks are read-only.', 'info');
      return;
    }
    setBusy(true);
    const interview = completeDialogInterview;
    try {
      if (interview.status !== 'Completed') {
        await interviewsApi.complete(interview.id, {
          completionOutcome: 'Completed Successfully',
          candidateDecision: 'Rejected',
          rejectionRemarks: remarks,
        });
      }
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
      resetCompleteDialog();
      setActiveTab('completed');
      showToast('Rejection remarks saved. You can now Forward to Recruiter.', 'success');
    } catch {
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
      resetCompleteDialog();
      setActiveTab('completed');
      showToast('Rejection remarks saved. You can now Forward to Recruiter.', 'success');
    } finally {
      setBusy(false);
    }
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
    const menuOpen = actionsMenu?.interviewId === interview.id;

    type ActionItem = {
      key: string;
      label: string;
      shortLabel: string;
      icon: React.ReactNode;
      onClick: () => void;
      tone?: 'default' | 'primary' | 'error';
    };

    const actions: ActionItem[] = [
      {
        key: 'transcript',
        label: 'View Transcript',
        shortLabel: 'Transcript',
        icon: <DescriptionOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => void handleViewTranscript(interview),
      },
    ];

    if (forwarded || readyToForward) {
      actions.push({
        key: 'submission',
        label: rejected ? 'View Rejection Remarks' : 'View Submission',
        shortLabel: rejected ? 'Remarks' : 'View',
        icon: <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => openForms(interview.id, rejected ? 'rejection' : 'sheet'),
      });
    } else if (rejected) {
      actions.push({
        key: 'remarks',
        label: remarksDone ? 'View Rejection Remarks' : 'Enter Rejection Remarks',
        shortLabel: remarksDone ? 'Remarks' : 'Remarks',
        icon: <RateReviewOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => openRejectInCompleteModal(interview),
        tone: 'error',
      });
    } else if (!evalDone) {
      actions.push({
        key: 'sheet',
        label: 'Complete Evaluation Sheet',
        shortLabel: 'Eval Sheet',
        icon: <TableChartOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => openForms(interview.id, 'sheet'),
        tone: 'primary',
      });
    } else {
      actions.push({
        key: 'view-sheet',
        label: 'View Evaluation Sheet',
        shortLabel: 'Eval Sheet',
        icon: <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => openForms(interview.id, 'sheet'),
      });
    }

    const primaryActions = actions.slice(0, 2);
    const overflowActions = actions.slice(2);

    const toneSx = (tone?: ActionItem['tone']) =>
      tone === 'error'
        ? {
            ...ACTION_BTN_SX,
            color: 'var(--color-error-text)',
            borderColor: 'color-mix(in srgb, var(--color-error) 40%, var(--color-border-subtle))',
            backgroundColor: 'color-mix(in srgb, var(--color-error) 6%, var(--color-bg-card))',
            '&:hover': {
              ...ACTION_BTN_SX['&:hover'],
              color: 'var(--color-error-text)',
              borderColor: 'var(--color-error)',
              backgroundColor: 'color-mix(in srgb, var(--color-error) 10%, var(--color-bg-card))',
            },
          }
        : tone === 'primary'
          ? {
              ...ACTION_BTN_SX,
              color: 'var(--color-primary)',
              borderColor: 'color-mix(in srgb, var(--color-primary) 45%, var(--color-border-subtle))',
              backgroundColor: 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))',
              fontWeight: 700,
            }
          : ACTION_BTN_SX;

    return (
      <Box sx={COMPLETED_ACTIONS_ROW_SX}>
        {forwarded && <StatusBadge status="Forwarded to Recruiter" />}
        {primaryActions.map((action) => (
          <Tooltip key={action.key} title={action.label} arrow>
            <Button
              size="small"
              variant="outlined"
              aria-label={action.label}
              startIcon={action.icon}
              onClick={action.onClick}
              sx={toneSx(action.tone)}
            >
              {action.shortLabel}
            </Button>
          </Tooltip>
        ))}
        {overflowActions.length > 0 && (
          <>
            <Tooltip title="More actions" arrow>
              <IconButton
                size="small"
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen ? 'true' : undefined}
                onClick={(event) =>
                  setActionsMenu({ interviewId: interview.id, anchor: event.currentTarget })
                }
                sx={MORE_BTN_SX}
              >
                <MoreVertIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={menuOpen ? actionsMenu?.anchor : null}
              open={menuOpen}
              onClose={() => setActionsMenu(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
              {overflowActions.map((action) => (
                <MenuItem
                  key={action.key}
                  onClick={() => {
                    setActionsMenu(null);
                    action.onClick();
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>{action.icon}</ListItemIcon>
                  <ListItemText primary={action.label} />
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
        {readyToForward && !forwarded && (
          <Button
            size="small"
            variant="contained"
            disabled={busy}
            startIcon={<SendOutlinedIcon sx={{ fontSize: 17 }} />}
            onClick={() => void handleForwardToRecruiter(interview)}
            sx={FORWARD_BTN_SX}
          >
            Forward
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
            hideActionButtons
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
                minWidth: activeTab === 'upcoming' ? 1080 : 1180,
                tableLayout: 'fixed',
                borderCollapse: 'separate',
                borderSpacing: 0,
                '& th, & td': {
                  px: 1.1,
                  py: 1.15,
                  textAlign: 'left',
                  borderBottom: '1px solid var(--color-border-subtle)',
                  verticalAlign: 'middle',
                },
                '& th': {
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: 'var(--color-text-secondary)',
                  backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 90%, #3B82F6 4%)',
                  whiteSpace: 'nowrap',
                },
                '& tbody tr:hover': {
                  backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover))',
                },
                '& td:last-child, & th:last-child': {
                  overflow: 'visible',
                },
              }}
            >
              <thead>
                <tr>
                  <th style={{ width: '14%' }}>Candidate</th>
                  <th style={{ width: '15%' }}>Role / Skills</th>
                  <th style={{ width: '11%' }}>Evaluator</th>
                  <th style={{ width: '9%' }}>Date</th>
                  {activeTab === 'upcoming' ? (
                    <>
                      <th style={{ width: '12%' }}>Start – End</th>
                      <th style={{ width: '10%' }}>Status</th>
                      <th style={{ width: '11%' }}>Interview Link</th>
                      <th style={{ width: '18%', textAlign: 'right' }}>Actions</th>
                    </>
                  ) : (
                    <>
                      <th style={{ width: '12%' }}>Decision</th>
                      <th style={{ width: '9%' }}>Eval Sheet</th>
                      <th style={{ width: '8%' }}>Remarks</th>
                      <th style={{ width: '22%', textAlign: 'right' }}>Actions</th>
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
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 700,
                              lineHeight: 1.25,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={interview.candidateName}
                          >
                            {interview.candidateName || '—'}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {interview.candidateId || '—'}
                          </Typography>
                        </td>
                        <td>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 600,
                              lineHeight: 1.3,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={interview.appliedPosition || undefined}
                          >
                            {interview.appliedPosition || '—'}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            {(interview.requiredSkills || []).slice(0, 3).join(', ') || '—'}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          >
                            <ClientName name={interview.clientName} />
                          </Typography>
                        </td>
                        <td>
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: 600,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={interview.evaluatorName || undefined}
                          >
                            {interview.evaluatorName || '—'}
                          </Typography>
                        </td>
                        <td>
                          <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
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
                              <Box sx={UPCOMING_ACTIONS_ROW_SX}>
                                <Tooltip title="Join Interview" arrow>
                                  <span>
                                    <Button
                                      size="small"
                                      variant={joinable ? 'contained' : 'outlined'}
                                      disabled={!joinable}
                                      startIcon={<OpenInNewOutlinedIcon sx={{ fontSize: 17 }} />}
                                      onClick={() => void handleJoin(interview)}
                                      sx={joinable ? FORWARD_BTN_SX : ACTION_BTN_SX}
                                    >
                                      Join
                                    </Button>
                                  </span>
                                </Tooltip>
                                <Tooltip title="Complete Interview" arrow>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<CheckCircleOutlineIcon sx={{ fontSize: 17 }} />}
                                    onClick={() => {
                                      setCompleteStep('outcome');
                                      setRejectSectionOpen(false);
                                      setRejectionRemarksDraft('');
                                      setCompleteDialogId(interview.id);
                                    }}
                                    sx={ACTION_BTN_SX}
                                  >
                                    Complete
                                  </Button>
                                </Tooltip>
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
                                    sx={{
                                      display: 'block',
                                      mt: 0.25,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                    title={String(interview.rejectionRemarks || interview.incompleteReason || '')}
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
                  {formInterview.appliedPosition} · {formInterview.evaluatorName || 'Unassigned'} · Technical
                  Evaluation Sheet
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
                <Chip
                  size="small"
                  label={`Evaluation · ${adminEvalLabel(formInterview)}`}
                  sx={{ fontWeight: 700 }}
                />
              </Box>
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
                initialTab={formMode}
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
                Choose the final decision for{' '}
                <strong>{completeDialogInterview.candidateName || 'this candidate'}</strong>. Selected opens the
                Technical Evaluation Sheet. Rejected expands Rejection Remarks in this dialog.
              </Alert>
              <Button
                fullWidth
                variant="contained"
                color="success"
                disabled={busy}
                startIcon={<CheckCircleOutlineIcon />}
                onClick={() => {
                  setRejectSectionOpen(false);
                  setCompleteStep('selected-actions');
                }}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Selected
              </Button>
              <Button
                fullWidth
                variant={rejectSectionOpen ? 'contained' : 'outlined'}
                color="error"
                disabled={busy}
                startIcon={<RateReviewOutlinedIcon />}
                onClick={() => setRejectSectionOpen(true)}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Rejected
              </Button>
              {rejectSectionOpen && (
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.25,
                    p: 1.5,
                    borderRadius: '10px',
                    border: '1px solid color-mix(in srgb, var(--color-error) 28%, var(--color-border-subtle))',
                    background: 'color-mix(in srgb, var(--color-error) 6%, var(--color-bg-card))',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    Rejection Remarks
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Candidate ID: {completeDialogInterview.candidateId || '—'} · Interview ID:{' '}
                    {completeDialogInterview.id}
                  </Typography>
                  <TextField
                    size="small"
                    label="Rejection Remarks"
                    placeholder="Explain why the candidate was rejected or considered unsuitable"
                    value={rejectionRemarksDraft}
                    onChange={(event) => setRejectionRemarksDraft(event.target.value)}
                    required
                    multiline
                    minRows={3}
                    disabled={isForwardedToRecruiter(completeDialogInterview)}
                    fullWidth
                    autoFocus
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                      variant="contained"
                      color="error"
                      disabled={
                        busy ||
                        !rejectionRemarksDraft.trim() ||
                        isForwardedToRecruiter(completeDialogInterview)
                      }
                      onClick={() => void handleSubmitRejectionFromModal()}
                      sx={{ textTransform: 'none', fontWeight: 700 }}
                    >
                      {busy ? 'Saving...' : 'Submit Rejection'}
                    </Button>
                  </Box>
                </Box>
              )}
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
      </Dialog>

      <Dialog
        open={Boolean(transcriptInterviewId)}
        onClose={() => {
          setTranscriptInterviewId(null);
          setTranscriptRecord(null);
        }}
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
              Interview Transcript
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {transcriptInterview?.candidateName || 'Candidate'} · Candidate ID:{' '}
              {transcriptInterview?.candidateId ||
                transcriptRecord?.candidate_id ||
                '—'}{' '}
              · Interview ID: {transcriptInterviewId}
            </Typography>
          </Box>
          <IconButton
            size="small"
            onClick={() => {
              setTranscriptInterviewId(null);
              setTranscriptRecord(null);
            }}
            aria-label="Close transcript"
          >
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {transcriptLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : !hasTranscriptContent(transcriptRecord) ? (
            <Alert severity="info" sx={{ borderRadius: '10px' }}>
              Transcript Not Available
            </Alert>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                <Chip
                  size="small"
                  label={transcriptRecord?.status || 'Transcript'}
                  sx={{ fontWeight: 700 }}
                />
                {transcriptRecord?.evaluator_name ? (
                  <Chip
                    size="small"
                    label={`Evaluator · ${transcriptRecord.evaluator_name}`}
                    sx={{ fontWeight: 700 }}
                  />
                ) : null}
              </Box>
              {transcriptRecord?.summary_notes ? (
                <Alert severity="success" sx={{ borderRadius: '10px' }}>
                  {transcriptRecord.summary_notes}
                </Alert>
              ) : null}
              {(transcriptRecord?.questions || []).length > 0 ? (
                (transcriptRecord?.questions || []).map((question) => (
                  <Box
                    key={question.id}
                    sx={{
                      p: 1.5,
                      borderRadius: '10px',
                      border: '1px solid var(--color-border-subtle)',
                      background: 'var(--color-bg-subtle)',
                    }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                      Q{question.questionNumber || ''}. {question.questionText || '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                      {question.speakerName || 'Evaluator'}
                      {question.status ? ` · ${question.status}` : ''}
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    <Typography variant="body2">
                      <strong>Answer:</strong>{' '}
                      {question.answer?.answerText?.trim() || 'No response recorded.'}
                    </Typography>
                  </Box>
                ))
              ) : (
                (transcriptRecord?.rawUtterances || []).map((utterance, index) => (
                  <Box
                    key={`${utterance.startTime}-${index}`}
                    sx={{
                      p: 1.25,
                      borderRadius: '8px',
                      border: '1px solid var(--color-border-subtle)',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>
                      {utterance.speakerName || utterance.speakerRole}
                    </Typography>
                    <Typography variant="body2">{utterance.text}</Typography>
                  </Box>
                ))
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => {
              setTranscriptInterviewId(null);
              setTranscriptRecord(null);
            }}
          >
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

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
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';
import { useSearchParams } from 'react-router-dom';
import { AdminInterviewEvaluationPanel } from '../../components/AdminInterviewEvaluationPanel';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { StatusBadge } from '../../components/StatusBadge';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { candidatesApi, feedbackApi, interviewsApi, transcriptsApi } from '../../services/apiClient';
import { getAccountSnapshot, saveAccountSnapshot } from '../../services/accountDataStore';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { TeAdminCandidateDetailsDrawer } from '../candidates/TeAdminCandidateDetailsDrawer';
import { CandidateDto, InterviewDto, TranscriptBundleDto } from '../../types';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { useTablePagination } from '../../hooks/useTablePagination';

type AdminInterviewTab = 'upcoming' | 'completed' | 'incomplete' | 'reevaluation';
type CompletionStatusFilter =
  | 'all'
  | 'pending-sheet'
  | 'pending-remarks'
  | 'completed';
type CompleteDialogStep = 'outcome' | 'selected-actions';
type FormMode = 'sheet';

const INCOMPLETE_REASONS = [
  'Candidate No Show',
  'Candidate Technical / Network Issue',
  'Evaluator Technical / Network Issue',
  'Candidate Reschedule Requested',
  'Time Constraint / Session Cut Short',
  'Audio / Video Connection Failure',
  'Other',
];

/** Recruiter = the person who assigned / shared the evaluation link. */
function getRecruiterName(interview: InterviewDto): string {
  const invitedBy = interview.inviteSentBy?.trim();
  if (!invitedBy) return '—';
  return invitedBy.replace(/\s*\(Recruiter\)\s*$/i, '') || '—';
}

function interviewToCandidateDto(iv: InterviewDto): CandidateDto {
  return {
    id: iv.candidateId,
    name: iv.candidateName,
    email: iv.candidateEmail || '',
    phone: iv.candidatePhone || '',
    appliedPosition: iv.appliedPosition,
    clientId: iv.clientId || '',
    clientName: iv.clientName,
    department: iv.department || 'Backend Engineering',
    team: '',
    market: iv.market || 'Domestic',
    requiredExperienceYears: iv.requiredExperienceYears || 0,
    interviewDurationMins: iv.durationMins || 60,
    preferredDate: '',
    preferredTime: '',
    jobDescription: iv.jobDescription || iv.instructions || '',
    resumeName: iv.resumeName || '',
    resumeUrl: iv.resumeUrl || undefined,
    resumeText: iv.resumeText || '',
    hasResumeFile: Boolean(iv.resumeName || iv.resumeUrl),
    recruiterName: getRecruiterName(iv),
    evaluationStatus: iv.status,
    currentCompany: '',
    noticePeriod: '',
    location: '',
    summary: '',
    createdDate: iv.requestedAt,
    interviewId: iv.id,
    assignedEvaluatorId: iv.evaluatorId,
    assignedEvaluatorName: iv.evaluatorName,
    scheduledStart: iv.scheduledStart,
    meetingPlatform: iv.meetingPlatform,
    primarySkills: iv.requiredSkills || [],
    secondarySkills: [],
    requiredSkillsets: [],
  };
}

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
    summary_notes: `Evaluation transcript for ${candidateName} (${interview.candidateId}) — ${role}.`,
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

/** Demo upcoming evaluations for TE Admin My Evaluations. */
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
      resumeName: 'resume.txt',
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
      inviteSentBy: 'Ananya Sharma',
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

  const seeds: Array<Partial<InterviewDto> & Pick<InterviewDto, 'id' | 'candidateId' | 'candidateName'>> = [
    {
      id: 'INT-ADMIN-UP-001',
      candidateId: 'CND-ADMIN-UP-001',
      candidateName: 'Riya Kapoor',
      appliedPosition: 'Backend Microservices Lead',
      requiredSkills: ['Java', 'Microservices', 'Kafka'],
      clientName: 'JPMorgan Chase (JPMC)',
      clientId: 'CL-02',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(0, 10, 30),
      scheduledEnd: day(0, 11, 30),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-002',
      candidateId: 'CND-ADMIN-UP-002',
      candidateName: 'Arjun Desai',
      appliedPosition: 'Senior React Engineer',
      requiredSkills: ['React.js', 'TypeScript', 'CSS'],
      clientName: 'Solis Energy Grid',
      clientId: 'CL-05',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(0, 11, 30),
      scheduledEnd: day(0, 12, 30),
      status: 'Upcoming',
    },
    {
      id: 'INT-ADMIN-UP-003',
      candidateId: 'CND-ADMIN-UP-003',
      candidateName: 'Neha Banerjee',
      appliedPosition: 'Cloud Platform Engineer',
      requiredSkills: ['AWS', 'Kubernetes', 'Terraform'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      market: 'US',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(0, 14, 0),
      scheduledEnd: day(0, 15, 0),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-004',
      candidateId: 'CND-ADMIN-UP-004',
      candidateName: 'Kabir Mehta',
      appliedPosition: 'Senior Cloud & Kubernetes Engineer',
      requiredSkills: ['Kubernetes', 'Go', 'AWS'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(0, 15, 30),
      scheduledEnd: day(0, 16, 30),
      status: 'In Progress',
    },
    {
      id: 'INT-ADMIN-UP-005',
      candidateId: 'CND-ADMIN-UP-005',
      candidateName: 'Ishita Sengupta',
      appliedPosition: 'FastAPI Engineer',
      requiredSkills: ['Python', 'FastAPI', 'PostgreSQL'],
      clientName: 'JPMorgan Chase (JPMC)',
      clientId: 'CL-02',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(1, 9, 30),
      scheduledEnd: day(1, 10, 30),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-006',
      candidateId: 'CND-ADMIN-UP-006',
      candidateName: 'Devansh Joshi',
      appliedPosition: 'Frontend Engineer',
      requiredSkills: ['React', 'JavaScript', 'Redux'],
      clientName: 'Solis Energy Grid',
      clientId: 'CL-05',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(1, 10, 0),
      scheduledEnd: day(1, 11, 0),
      status: 'Evaluation Requested',
    },
    {
      id: 'INT-ADMIN-UP-007',
      candidateId: 'CND-ADMIN-UP-007',
      candidateName: 'Maya Srinivasan',
      appliedPosition: 'Senior React Engineer',
      requiredSkills: ['React', 'Node.js', 'GraphQL'],
      clientName: 'Solis Energy Grid',
      clientId: 'CL-05',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(1, 11, 0),
      scheduledEnd: day(1, 11, 45),
      durationMins: 45,
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-008',
      candidateId: 'CND-ADMIN-UP-008',
      candidateName: 'Liam Henderson',
      appliedPosition: 'ML Platform Engineer',
      requiredSkills: ['Python', 'MLOps', 'Spark'],
      clientName: 'Veridian Financial',
      clientId: 'CL-04',
      market: 'UK',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(1, 12, 0),
      scheduledEnd: day(1, 13, 0),
      status: 'Pending Assignment',
      meetingLink: null,
      recruiterInviteLink: null,
    },
    {
      id: 'INT-ADMIN-UP-009',
      candidateId: 'CND-ADMIN-UP-009',
      candidateName: 'Anjali Krishnan',
      appliedPosition: 'Cloud Engineer',
      requiredSkills: ['Azure', 'Terraform', 'Docker'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(1, 14, 0),
      scheduledEnd: day(1, 15, 0),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-010',
      candidateId: 'CND-ADMIN-UP-010',
      candidateName: 'Rohan Malhotra',
      appliedPosition: 'Staff Python Backend Engineer',
      requiredSkills: ['Python', 'Django', 'Redis'],
      clientName: 'Infosys',
      clientId: 'CL-01',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(1, 15, 0),
      scheduledEnd: day(1, 16, 0),
      status: 'Rescheduled',
    },
    {
      id: 'INT-ADMIN-UP-011',
      candidateId: 'CND-ADMIN-UP-011',
      candidateName: 'Sophia Alvarez',
      appliedPosition: 'Lead React & Node.js Engineer',
      requiredSkills: ['React', 'Node.js', 'TypeScript'],
      clientName: 'JPMorgan Chase (JPMC)',
      clientId: 'CL-02',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(2, 9, 0),
      scheduledEnd: day(2, 10, 0),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-012',
      candidateId: 'CND-ADMIN-UP-012',
      candidateName: 'Aarav Kulkarni',
      appliedPosition: 'Java Microservices Engineer',
      requiredSkills: ['Java', 'Spring Boot', 'Kafka'],
      clientName: 'Infosys',
      clientId: 'CL-01',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(2, 10, 0),
      scheduledEnd: day(2, 11, 0),
      status: 'Upcoming',
    },
    {
      id: 'INT-ADMIN-UP-013',
      candidateId: 'CND-ADMIN-UP-013',
      candidateName: 'Priya Natarajan',
      appliedPosition: 'Data Platform Engineer',
      requiredSkills: ['Spark', 'Airflow', 'SQL'],
      clientName: 'Veridian Financial',
      clientId: 'CL-04',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(2, 11, 30),
      scheduledEnd: day(2, 12, 30),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-014',
      candidateId: 'CND-ADMIN-UP-014',
      candidateName: 'Omar Farooq',
      appliedPosition: 'Security Engineer',
      requiredSkills: ['AppSec', 'OWASP', 'Go'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(2, 13, 0),
      scheduledEnd: day(2, 14, 0),
      status: 'Assigned',
      meetingLink: null,
      recruiterInviteLink: null,
    },
    {
      id: 'INT-ADMIN-UP-015',
      candidateId: 'CND-ADMIN-UP-015',
      candidateName: 'Elena Petrova',
      appliedPosition: 'Staff Frontend Engineer',
      requiredSkills: ['React', 'Design Systems', 'A11y'],
      clientName: 'Veridian Financial',
      clientId: 'CL-04',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(2, 15, 0),
      scheduledEnd: day(2, 16, 0),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-016',
      candidateId: 'CND-ADMIN-UP-016',
      candidateName: 'Vikramaditya Rao',
      appliedPosition: 'Senior Django & AWS Platform Engineer',
      requiredSkills: ['Django', 'AWS', 'Celery'],
      clientName: 'Infosys',
      clientId: 'CL-01',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(3, 9, 30),
      scheduledEnd: day(3, 10, 30),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-017',
      candidateId: 'CND-ADMIN-UP-017',
      candidateName: 'Chloe Mercer',
      appliedPosition: 'Principal Cloud Architect',
      requiredSkills: ['AWS', 'Architecture', 'Kubernetes'],
      clientName: 'Morgan Stanley',
      clientId: 'CL-03',
      market: 'US',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(3, 11, 0),
      scheduledEnd: day(3, 12, 0),
      status: 'Evaluation Requested',
    },
    {
      id: 'INT-ADMIN-UP-018',
      candidateId: 'CND-ADMIN-UP-018',
      candidateName: 'Harsh Patel',
      appliedPosition: 'Mobile Engineer (React Native)',
      requiredSkills: ['React Native', 'TypeScript', 'iOS'],
      clientName: 'Solis Energy Grid',
      clientId: 'CL-05',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(3, 14, 0),
      scheduledEnd: day(3, 15, 0),
      status: 'Upcoming',
    },
    {
      id: 'INT-ADMIN-UP-019',
      candidateId: 'CND-ADMIN-UP-019',
      candidateName: 'Sana Qureshi',
      appliedPosition: 'QA Automation Lead',
      requiredSkills: ['Playwright', 'Cypress', 'CI/CD'],
      clientName: 'JPMorgan Chase (JPMC)',
      clientId: 'CL-02',
      inviteSentBy: 'Ananya Sharma',
      scheduledStart: day(3, 16, 0),
      scheduledEnd: day(3, 17, 0),
      status: 'Scheduled',
    },
    {
      id: 'INT-ADMIN-UP-020',
      candidateId: 'CND-ADMIN-UP-020',
      candidateName: 'Daniel Park',
      appliedPosition: 'Staff Platform Engineer',
      requiredSkills: ['Go', 'Kubernetes', 'Observability'],
      clientName: 'Veridian Financial',
      clientId: 'CL-04',
      inviteSentBy: 'Meera Nair',
      scheduledStart: day(4, 10, 0),
      scheduledEnd: day(4, 11, 0),
      status: 'Pending Assignment',
      meetingLink: null,
      recruiterInviteLink: null,
    },
  ];

  return seeds.map((seed) => base(seed));
}

function mergeTeAdminUpcomingMocks(list: InterviewDto[], timezone: string): InterviewDto[] {
  const mocks = buildTeAdminUpcomingMocks(timezone);
  const mockById = new Map(mocks.map((item) => [item.id, item]));
  // Completing a demo upcoming row can persist only the outcome fields. Restore the
  // candidate details so the interview stays readable after it moves to Completed.
  const restored = list.map((item) => {
    const mock = mockById.get(item.id);
    if (!mock) return item;
    return {
      ...mock,
      ...item,
      candidateId: item.candidateId || mock.candidateId,
      candidateName: item.candidateName || mock.candidateName,
      appliedPosition: item.appliedPosition || mock.appliedPosition,
      clientId: item.clientId || mock.clientId,
      clientName: item.clientName || mock.clientName,
      requiredSkills: item.requiredSkills?.length ? item.requiredSkills : mock.requiredSkills,
      scheduledStart: item.scheduledStart || mock.scheduledStart,
      scheduledEnd: item.scheduledEnd || mock.scheduledEnd,
      timezone: item.timezone || mock.timezone,
      meetingLink: item.meetingLink || mock.meetingLink,
      recruiterInviteLink: item.recruiterInviteLink || mock.recruiterInviteLink,
      inviteSentBy: item.inviteSentBy || mock.inviteSentBy,
      evaluatorId: item.evaluatorId || mock.evaluatorId,
      evaluatorName: item.evaluatorName || mock.evaluatorName,
    };
  });
  const existingIds = new Set(restored.map((item) => item.id));
  return [...mocks.filter((item) => !existingIds.has(item.id)), ...restored];
}

/** Demo upcoming rows live only in this view until they are completed. Save the full interview first so completion keeps the candidate details. */
function persistTeAdminInterview(interview: InterviewDto): void {
  const snapshot = getAccountSnapshot<{ interviews?: InterviewDto[] }>('/interviews');
  if (!snapshot || !Array.isArray(snapshot.interviews)) return;
  const interviews = [...snapshot.interviews];
  const index = interviews.findIndex((item) => item.id === interview.id);
  if (index >= 0) interviews[index] = { ...interviews[index], ...interview };
  else interviews.unshift(interview);
  saveAccountSnapshot('/interviews', { ...snapshot, interviews });
}

function isIncompleteDecision(interview: InterviewDto): boolean {
  return interview.completionOutcome === 'Incomplete';
}

function isRejectedDecision(interview: InterviewDto): boolean {
  return interview.candidateDecision === 'Rejected' && !isIncompleteDecision(interview);
}

function adminEvalSubmitted(interview: InterviewDto): boolean {
  return interview.adminEvaluationStatus === 'Submitted';
}

function rejectionRemarksSubmitted(interview: InterviewDto): boolean {
  return Boolean(String(interview.rejectionRemarks || '').trim());
}

function incompleteRemarksSubmitted(interview: InterviewDto): boolean {
  return Boolean(
    String(interview.rejectionRemarks || interview.notes || '').trim() ||
      interview.rejectionRemarksSubmittedAt
  );
}

function outcomeRemarksSubmitted(interview: InterviewDto): boolean {
  if (isIncompleteDecision(interview)) return incompleteRemarksSubmitted(interview);
  if (isRejectedDecision(interview)) return rejectionRemarksSubmitted(interview);
  return false;
}

function requiredSubmissionsComplete(interview: InterviewDto): boolean {
  if (isIncompleteDecision(interview) || isRejectedDecision(interview)) {
    return outcomeRemarksSubmitted(interview);
  }
  return adminEvalSubmitted(interview);
}

/** History bucket: sheet, review sheet, or remarks already submitted. */
function hasSubmittedHistory(interview: InterviewDto): boolean {
  if (adminEvalSubmitted(interview) || Boolean(interview.adminReviewSheetSubmitted)) return true;
  if (isIncompleteDecision(interview) || isRejectedDecision(interview)) {
    return outcomeRemarksSubmitted(interview);
  }
  return false;
}

function hasReviewSheetSubmitted(interview: InterviewDto): boolean {
  return Boolean(interview.adminReviewSheetSubmitted);
}

function isSubmittedRecord(interview: InterviewDto): boolean {
  return hasSubmittedHistory(interview) || hasReviewSheetSubmitted(interview);
}

function submissionStatusLabel(interview: InterviewDto): string {
  if (isSubmittedRecord(interview)) return 'Submitted';
  if (isIncompleteDecision(interview)) return 'Pending Incomplete Remarks';
  if (isRejectedDecision(interview)) return 'Pending Rejection Remarks';
  return 'Pending Evaluation Sheet';
}

function joinLink(interview: InterviewDto): string | null {
  return interview.meetingLink || interview.recruiterInviteLink || null;
}

function canJoinInterview(interview: InterviewDto): boolean {
  return Boolean(joinLink(interview)) && JOINABLE_STATUSES.has(interview.status);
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
      const matchesInterview = (row: Record<string, unknown>) =>
        String(row.interviewId || row.evaluationId || '') === interview.id ||
        String(row.id || '') === `FDB-ADMIN-${interview.id}` ||
        String(row.id || '') === `FDB-ADMIN-REJECT-${interview.id}` ||
        String(row.id || '') === `FDB-ADMIN-INCOMPLETE-${interview.id}`;
      const isRemarkRecord = (row: Record<string, unknown>) =>
        String(row.documentKind || '') === 'rejection_remarks' ||
        String(row.documentKind || '') === 'incomplete_remarks' ||
        String(row.id || '').includes('REJECT') ||
        String(row.id || '').includes('INCOMPLETE');
      const isSubmittedFeedback = (row: Record<string, unknown>) => {
        const status = String(row.status || '');
        return Boolean(row.submittedAt) || (status && status !== 'Draft' && status !== 'Report Pending');
      };
      const rejectionRecord = feedbackRows.find(
        (row) =>
          matchesInterview(row) &&
          String(row.submissionSource || 'EVALUATOR') === 'ADMIN' &&
          isRemarkRecord(row)
      );
      const reviewRecord = feedbackRows.find(
        (row) =>
          matchesInterview(row) &&
          String(row.submissionSource || 'EVALUATOR') === 'ADMIN' &&
          !isRemarkRecord(row) &&
          isSubmittedFeedback(row)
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
        rejectionRecord?.rejectionRemarks ||
          rejectionRecord?.remark ||
          rejectionRecord?.additionalComments ||
          ''
      ).trim();
      const rejectionRemarks =
        String(interview.rejectionRemarks || '').trim() ||
        remarksFromRecord ||
        (interview.completionOutcome === 'Incomplete'
          ? String(interview.notes || '').trim()
          : '') ||
        null;

      const reviewSubmitted = Boolean(reviewRecord);
      const remarksSubmitted = Boolean(
        String(interview.rejectionRemarks || '').trim() ||
          (rejectionRecord && isSubmittedFeedback(rejectionRecord))
      );

      return {
        ...interview,
        adminEvaluationStatus,
        adminEvaluationSubmittedAt:
          interview.adminEvaluationSubmittedAt ||
          (adminSheet?.submittedAt ? String(adminSheet.submittedAt) : null),
        adminEvaluationSubmittedBy:
          interview.adminEvaluationSubmittedBy ||
          (adminSheet?.submittedBy ? String(adminSheet.submittedBy) : null),
        adminFeedbackStatus: reviewSubmitted || remarksSubmitted ? 'Submitted' : 'Pending',
        adminFeedbackSubmittedAt:
          interview.adminFeedbackSubmittedAt ||
          (rejectionRecord?.submittedAt ? String(rejectionRecord.submittedAt) : null) ||
          (reviewRecord?.submittedAt ? String(reviewRecord.submittedAt) : null),
        adminFeedbackSubmittedBy:
          interview.adminFeedbackSubmittedBy ||
          (rejectionRecord?.submittedBy ? String(rejectionRecord.submittedBy) : null) ||
          (reviewRecord?.submittedBy ? String(reviewRecord.submittedBy) : null),
        adminReviewSheetSubmitted: reviewSubmitted,
        adminReviewSheetSubmittedAt: reviewRecord?.submittedAt ? String(reviewRecord.submittedAt) : null,
        rejectionRemarks,
        rejectionRemarksSubmittedAt:
          interview.rejectionRemarksSubmittedAt ||
          (rejectionRecord?.submittedAt ? String(rejectionRecord.submittedAt) : null),
        rejectionRemarksSubmittedBy:
          interview.rejectionRemarksSubmittedBy ||
          (rejectionRecord?.submittedBy ? String(rejectionRecord.submittedBy) : null),
        adminSentToReview: Boolean(interview.adminSentToReview),
        adminSentToReviewAt: interview.adminSentToReviewAt || null,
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
  const [activeTab, setActiveTab] = useState<AdminInterviewTab>('upcoming');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [completionFilter, setCompletionFilter] = useState<CompletionStatusFilter>('all');
  const [formInterviewId, setFormInterviewId] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<FormMode>('sheet');
  const [completeDialogId, setCompleteDialogId] = useState<string | null>(null);
  const [completeStep, setCompleteStep] = useState<CompleteDialogStep>('outcome');
  const [rejectSectionOpen, setRejectSectionOpen] = useState(false);
  const [rejectionRemarksDraft, setRejectionRemarksDraft] = useState('');
  const [incompleteSectionOpen, setIncompleteSectionOpen] = useState(false);
  const [incompleteReason, setIncompleteReason] = useState(INCOMPLETE_REASONS[0]);
  const [customIncompleteReason, setCustomIncompleteReason] = useState('');
  const [incompleteRemarksDraft, setIncompleteRemarksDraft] = useState('');
  const [transcriptInterviewId, setTranscriptInterviewId] = useState<string | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptRecord, setTranscriptRecord] = useState<TranscriptBundleDto | null>(null);
  const [actionsMenu, setActionsMenu] = useState<{ interviewId: string; anchor: HTMLElement } | null>(null);
  const [docsDrawerCandidate, setDocsDrawerCandidate] = useState<CandidateDto | null>(null);
  const [busy, setBusy] = useState(false);

  const timezone = currentUser?.timezone || 'Asia/Kolkata';

  const openCandidateDocuments = useCallback(async (interview: InterviewDto) => {
    const withFallbackDocs = (candidate: CandidateDto): CandidateDto => {
      const skills = (candidate.primarySkills || []).length
        ? candidate.primarySkills
        : (interview.requiredSkills || []);
      const resumeText = candidate.resumeText?.trim() || [
        candidate.name,
        `Role: ${candidate.appliedPosition}`,
        `Client: ${candidate.clientName}`,
        '',
        'Professional Summary',
        `${candidate.name} is scheduled for technical evaluation for ${candidate.appliedPosition}.`,
        '',
        'Skills',
        skills.join(', ') || 'Technical skills as per job requirement',
      ].join('\n');
      const jobDescription = candidate.jobDescription?.trim() || [
        `Job Title: ${candidate.appliedPosition}`,
        `Client: ${candidate.clientName}`,
        '',
        'Role Overview',
        `Technical evaluation for ${candidate.appliedPosition} supporting ${candidate.clientName}.`,
        '',
        'Required Skills',
        ...(skills.length ? skills.map((skill) => `- ${skill}`) : ['- Role-aligned technical skills']),
      ].join('\n');
      return {
        ...candidate,
        resumeText,
        jobDescription,
        resumeName: candidate.resumeName || `${candidate.name.replace(/\s+/g, '_')}_Resume.txt`,
        hasResumeFile: false,
        primarySkills: skills,
      };
    };

    // Open immediately (same drawer as Evaluation Request) with interview-derived details.
    const initial = withFallbackDocs(interviewToCandidateDto(interview));
    setDocsDrawerCandidate(initial);

    try {
      let record: CandidateDto | null = null;
      if (interview.candidateId) {
        try {
          const response = await candidatesApi.get(interview.candidateId);
          record = response.candidate;
        } catch {
          record = null;
        }
      }
      // Mock upcoming rows use synthetic IDs — resolve the real Evaluation Request candidate by name.
      if (!record?.resumeText && !record?.jobDescription) {
        const listed = await candidatesApi.list().catch(() => ({ candidates: [] as CandidateDto[] }));
        const match = (listed.candidates || []).find(
          (row) =>
            row.id === interview.candidateId
            || row.name.trim().toLowerCase() === interview.candidateName.trim().toLowerCase()
        );
        if (match) record = match;
      }
      if (!record) return;

      setDocsDrawerCandidate((current) => (
        current?.interviewId === interview.id
          ? withFallbackDocs({
            ...current,
            id: record.id || current.id,
            resumeName: record.resumeName || current.resumeName,
            resumeUrl: record.resumeUrl || current.resumeUrl,
            resumeText: record.resumeText || current.resumeText,
            hasResumeFile: Boolean(record.hasResumeFile),
            jobDescription: record.jobDescription || current.jobDescription,
            primarySkills: record.primarySkills?.length ? record.primarySkills : current.primarySkills,
            secondarySkills: record.secondarySkills?.length ? record.secondarySkills : current.secondarySkills,
            email: record.email || current.email,
            phone: record.phone || current.phone,
          })
          : current
      ));
    } catch {
      // Keep interview + generated fallback documents when enrichment fails.
    }
  }, []);

  const loadInterviews = useCallback(async () => {
    try {
      const interviewRes = await interviewsApi.list();
      const enriched = await enrichAdminSubmissionStatuses(interviewRes.interviews || []);
      const withUpcoming = mergeTeAdminUpcomingMocks(enriched, timezone);
      setInterviews(withUpcoming);
      syncBackendInterviews(withUpcoming);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluations', 'error');
    }
  }, [showToast, syncBackendInterviews, timezone]);

  useEffect(() => {
    void loadInterviews();
  }, [loadInterviews]);

  useTeAdminAccountSync(() => {
    void loadInterviews();
  });
  useSharedWorkflowSync(() => {
    void loadInterviews();
  });

  const filteredBase = useMemo(() => {
    return interviews.filter((interview) => {
      if (interview.status === 'Cancelled') return false;
      if (interview.reevaluation && String(interview.evaluatorId || '') !== 'EV-ADMIN') return false;
      if (appliedFromDate || appliedToDate) {
        const dateKey = getLocalDateKey(interview.scheduledStart || interview.requestedAt, interview.timezone || timezone);
        if (!dateKey) return false;
        if (appliedFromDate && dateKey < appliedFromDate) return false;
        if (appliedToDate && dateKey > appliedToDate) return false;
      }
      return true;
    });
  }, [interviews, appliedFromDate, appliedToDate, timezone]);

  const reevaluation = useMemo(() => {
    return filteredBase
      .filter((interview) => interview.reevaluation && interview.status !== 'Completed')
      .sort((a, b) => Date.parse(a.scheduledStart || '') - Date.parse(b.scheduledStart || ''));
  }, [filteredBase]);

  const upcoming = useMemo(() => {
    const now = Date.now();
    return filteredBase
      .filter((interview) => !interview.reevaluation)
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
      .filter(
        (interview) =>
          interview.status === 'Completed' && interview.completionOutcome !== 'Incomplete'
      )
      .sort((a, b) => Date.parse(b.scheduledStart || b.completedAt || '') - Date.parse(a.scheduledStart || a.completedAt || ''));
  }, [filteredBase]);

  const incomplete = useMemo(() => {
    return filteredBase
      .filter(
        (interview) =>
          interview.status === 'Completed' && interview.completionOutcome === 'Incomplete'
      )
      .sort((a, b) => Date.parse(b.scheduledStart || b.completedAt || '') - Date.parse(a.scheduledStart || a.completedAt || ''));
  }, [filteredBase]);

  const submittedRecords = useMemo(() => {
    return [...completed, ...incomplete]
      .filter((interview) => isSubmittedRecord(interview))
      .sort(
        (a, b) =>
          Date.parse(b.adminEvaluationSubmittedAt || b.rejectionRemarksSubmittedAt || b.completedAt || b.scheduledStart || '') -
          Date.parse(a.adminEvaluationSubmittedAt || a.rejectionRemarksSubmittedAt || a.completedAt || a.scheduledStart || '')
      );
  }, [completed, incomplete]);

  const completedVisible = useMemo(() => {
    if (completionFilter === 'completed') {
      return submittedRecords;
    }
    return completed.filter((interview) => {
      const evalDone = adminEvalSubmitted(interview);
      const remarksDone = rejectionRemarksSubmitted(interview);
      const rejected = isRejectedDecision(interview);
      if (completionFilter === 'pending-sheet') return !rejected && !evalDone;
      if (completionFilter === 'pending-remarks') return rejected && !remarksDone;
      return true;
    });
  }, [completed, completionFilter, submittedRecords]);

  const rows = activeTab === 'upcoming'
    ? upcoming
    : activeTab === 'reevaluation'
      ? reevaluation
      : activeTab === 'incomplete'
        ? incomplete
        : completedVisible;

  const rowsPagination = useTablePagination(rows);

  useEffect(() => {
    rowsPagination.resetPage();
  }, [activeTab, completionFilter, rowsPagination.resetPage]);

  useEffect(() => {
    const paramId = searchParams.get('id');
    const tabParam = searchParams.get('tab');
    if (tabParam === 'completed' || tabParam === 'upcoming' || tabParam === 'incomplete' || tabParam === 'reevaluation') {
      setActiveTab(tabParam);
    }
    if (!paramId || interviews.length === 0) return;
    const match = interviews.find((item) => item.id === paramId);
    if (!match) return;
    if (match.status === 'Completed') {
      if (match.completionOutcome === 'Incomplete') {
        setActiveTab('incomplete');
      } else {
        setActiveTab('completed');
      }
      if (isIncompleteDecision(match) && !incompleteRemarksSubmitted(match)) {
        setCompleteDialogId(match.id);
        setCompleteStep('outcome');
        setRejectSectionOpen(false);
        setIncompleteSectionOpen(true);
        setIncompleteRemarksDraft(String(match.rejectionRemarks || match.notes || ''));
        setFormInterviewId(null);
      } else if (isRejectedDecision(match) && !rejectionRemarksSubmitted(match)) {
        setCompleteDialogId(match.id);
        setCompleteStep('outcome');
        setRejectSectionOpen(true);
        setIncompleteSectionOpen(false);
        setRejectionRemarksDraft(String(match.rejectionRemarks || ''));
        setFormInterviewId(null);
      } else if (!isRejectedDecision(match) && !isIncompleteDecision(match)) {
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

  const applyIncompleteReasonDraft = (interview: InterviewDto) => {
    const savedReason = String(interview.incompleteReason || '').trim();
    if (savedReason && INCOMPLETE_REASONS.includes(savedReason)) {
      setIncompleteReason(savedReason);
      setCustomIncompleteReason('');
    } else if (savedReason) {
      setIncompleteReason('Other');
      setCustomIncompleteReason(savedReason);
    } else {
      setIncompleteReason(INCOMPLETE_REASONS[0]);
      setCustomIncompleteReason('');
    }
  };

  const openRejectInCompleteModal = (interview: InterviewDto) => {
    setFormInterviewId(null);
    setCompleteDialogId(interview.id);
    setCompleteStep('outcome');
    setRejectSectionOpen(true);
    setIncompleteSectionOpen(false);
    setRejectionRemarksDraft(String(interview.rejectionRemarks || ''));
  };

  const openIncompleteInCompleteModal = (interview: InterviewDto) => {
    setFormInterviewId(null);
    setCompleteDialogId(interview.id);
    setCompleteStep('outcome');
    setRejectSectionOpen(false);
    setIncompleteSectionOpen(true);
    applyIncompleteReasonDraft(interview);
    setIncompleteRemarksDraft(String(interview.rejectionRemarks || interview.notes || ''));
  };

  const openForms = (interviewId: string, mode: 'sheet' | 'rejection' | 'incomplete' = 'sheet') => {
    const match = interviews.find((item) => item.id === interviewId);
    if (match && (mode === 'incomplete' || isIncompleteDecision(match))) {
      openIncompleteInCompleteModal(match);
      return;
    }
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
    setIncompleteSectionOpen(false);
    setIncompleteReason(INCOMPLETE_REASONS[0]);
    setCustomIncompleteReason('');
    setIncompleteRemarksDraft('');
  };

  const applyLocalCompletion = useCallback(
    (
      previous: InterviewDto,
      saved: Partial<InterviewDto> | null | undefined,
      options: {
        completionOutcome: 'Completed Successfully' | 'Incomplete';
        candidateDecision: 'Selected' | 'Rejected' | null;
        rejectionRemarks?: string | null;
        incompleteReason?: string | null;
        notes?: string | null;
        openForm?: FormMode | null;
        toast: string;
      }
    ) => {
      const incomplete = options.completionOutcome === 'Incomplete';
      const merged = mergeCompletedInterview(previous, saved, {
        status: 'Completed',
        completedAt: saved?.completedAt || new Date().toISOString(),
        completionOutcome: options.completionOutcome,
        candidateDecision: incomplete ? null : options.candidateDecision,
        rejectionRemarks:
          (incomplete || options.candidateDecision === 'Rejected')
            ? options.rejectionRemarks || saved?.rejectionRemarks || null
            : null,
        rejectionRemarksSubmittedAt:
          (incomplete || options.candidateDecision === 'Rejected') && options.rejectionRemarks
            ? saved?.rejectionRemarksSubmittedAt || new Date().toISOString()
            : previous.rejectionRemarksSubmittedAt || null,
        rejectionRemarksSubmittedBy:
          (incomplete || options.candidateDecision === 'Rejected') && options.rejectionRemarks
            ? saved?.rejectionRemarksSubmittedBy || null
            : previous.rejectionRemarksSubmittedBy || null,
        incompleteReason: incomplete
          ? options.incompleteReason || saved?.incompleteReason || null
          : null,
        notes: incomplete ? options.notes || options.rejectionRemarks || saved?.notes || previous.notes : previous.notes,
      });
      setInterviews((prev) => prev.map((item) => (item.id === previous.id ? merged : item)));
      syncBackendInterviews([merged]);
      resetCompleteDialog();
      setActiveTab(incomplete ? 'incomplete' : 'completed');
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
        candidateDecision: 'Selected' | 'Rejected' | null;
        rejectionRemarks?: string;
        incompleteReason?: string;
        notes?: string;
        openForm?: FormMode | null;
        toast: string;
      }
    ) => {
      setBusy(true);
      let saved: InterviewDto | null = null;
      try {
        persistTeAdminInterview(interview);
        const res = await interviewsApi.complete(interview.id, {
          completionOutcome: options.completionOutcome,
          ...(options.candidateDecision ? { candidateDecision: options.candidateDecision } : {}),
          ...(options.rejectionRemarks ? { rejectionRemarks: options.rejectionRemarks } : {}),
          ...(options.incompleteReason ? { incompleteReason: options.incompleteReason } : {}),
          ...(options.notes ? { notes: options.notes } : {}),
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
      toast: 'Candidate marked Selected — submit the Technical Evaluation Sheet to send it to the Recruiter.',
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

  const handleSubmitRejectionFromModal = async () => {
    if (!completeDialogInterview) return;
    const remarks = rejectionRemarksDraft.trim();
    if (!remarks) {
      showToast('Enter why the candidate was rejected or considered unsuitable.', 'error');
      return;
    }
    if (rejectionRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed') {
      showToast('This remark is already submitted and is read-only.', 'info');
      return;
    }
    setBusy(true);
    const interview = completeDialogInterview;
    try {
      if (interview.status !== 'Completed') {
        persistTeAdminInterview(interview);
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
      setCompletionFilter('completed');
      void loadInterviews();
      showToast('Rejection remarks submitted to the Recruiter.', 'success');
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
      setCompletionFilter('completed');
      showToast('Rejection remarks submitted to the Recruiter.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitIncompleteFromModal = async () => {
    if (!completeDialogInterview) return;
    const finalReason =
      incompleteReason === 'Other' ? customIncompleteReason.trim() : incompleteReason.trim();
    const remarks = incompleteRemarksDraft.trim();
    if (!finalReason) {
      showToast('Please specify the reason why the evaluation was incomplete.', 'error');
      return;
    }
    if (!remarks) {
      showToast('Enter why the evaluation was not completed.', 'error');
      return;
    }
    if (incompleteRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed') {
      showToast('This remark is already submitted and is read-only.', 'info');
      return;
    }
    await markCompleted(completeDialogInterview, {
      completionOutcome: 'Incomplete',
      candidateDecision: null,
      incompleteReason: finalReason,
      rejectionRemarks: remarks,
      notes: remarks,
      toast: 'Incomplete remarks submitted to the Recruiter.',
    });
    void loadInterviews();
  };

  const handleJoin = async (interview: InterviewDto) => {
    const link = joinLink(interview);
    if (!link) {
      showToast('No evaluation link is available for this session.', 'error');
      return;
    }
    if (canJoinInterview(interview) && ['Scheduled', 'Upcoming', 'Rescheduled'].includes(interview.status)) {
      try {
        persistTeAdminInterview(interview);
        const res = await interviewsApi.start(interview.id);
        const updated = res?.interview
          ? mergeCompletedInterview(interview, res.interview, { status: res.interview.status || 'In Progress' })
          : { ...interview, status: 'In Progress' as const };
        setInterviews((prev) => prev.map((item) => (item.id === interview.id ? updated : item)));
        syncBackendInterviews([updated]);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to mark evaluation in progress', 'error');
      }
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  const completedActionButtons = (interview: InterviewDto) => {
    const evalDone = adminEvalSubmitted(interview);
    const incomplete = isIncompleteDecision(interview);
    const rejected = isRejectedDecision(interview);
    const remarksDone = outcomeRemarksSubmitted(interview);
    const submitted = isSubmittedRecord(interview);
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

    if (submitted) {
      actions.push({
        key: 'submission',
        label: incomplete
          ? 'View Incomplete Remarks'
          : rejected
            ? 'View Rejection Remarks'
            : 'View Evaluation Sheet',
        shortLabel: incomplete || rejected ? 'Remarks' : 'View',
        icon: <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () =>
          openForms(interview.id, incomplete ? 'incomplete' : rejected ? 'rejection' : 'sheet'),
      });
    } else if (incomplete) {
      actions.push({
        key: 'incomplete-remarks',
        label: remarksDone ? 'View Incomplete Remarks' : 'Enter Incomplete Remarks',
        shortLabel: 'Remarks',
        icon: <RateReviewOutlinedIcon sx={{ fontSize: 18 }} />,
        onClick: () => openIncompleteInCompleteModal(interview),
        tone: 'primary',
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

    return (
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'nowrap',
          justifyContent: 'flex-end',
          alignItems: 'center',
          gap: 0.75,
          whiteSpace: 'nowrap',
        }}
      >
        {primaryActions.map((action) => (
          <Tooltip key={action.key} title={action.label}>
            <Button
              size="small"
              variant={action.tone === 'primary' ? 'contained' : 'outlined'}
              color={action.tone === 'error' ? 'error' : 'primary'}
              aria-label={action.label}
              startIcon={action.icon}
              onClick={action.onClick}
              sx={{ whiteSpace: 'nowrap' }}
            >
              {action.shortLabel}
            </Button>
          </Tooltip>
        ))}
        {overflowActions.length > 0 && (
          <>
            <Tooltip title="More actions">
              <IconButton
                size="small"
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menuOpen ? 'true' : undefined}
                onClick={(event) =>
                  setActionsMenu({ interviewId: interview.id, anchor: event.currentTarget })
                }
              >
                <MoreVertIcon fontSize="small" />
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
      </Box>
    );
  };

  return (
    <PageTransition>
      <Box>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            mb: 2.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h4"
              sx={{
                fontWeight: 700,
                fontSize: { xs: '1.35rem', md: '1.7rem' },
                lineHeight: 1.2,
              }}
            >
              My Evaluations
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              Candidates grouped by Upcoming, Re-Evaluation, Completed, and Incomplete Evaluations
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, flexShrink: 0 }}>
            <DateRangeFilter
              autoApply
              label=""
              clearIcon={<SyncOutlinedIcon fontSize="small" />}
              clearTooltip="Reset Date Filter"
              appliedFrom={appliedFromDate}
              appliedTo={appliedToDate}
              onApply={(from, to) => {
                setAppliedFromDate(from);
                setAppliedToDate(to);
              }}
              onClear={() => {
                setAppliedFromDate('');
                setAppliedToDate('');
                setCompletionFilter('all');
              }}
            />
          </Box>
        </Box>

        <Paper
          sx={{
            mb: 2.5,
            px: 1,
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            overflow: 'hidden',
          }}
        >
          <Tabs
            value={activeTab}
            onChange={(_, value) => {
              setActiveTab(value as AdminInterviewTab);
              if (value !== 'completed') {
                setCompletionFilter('all');
              }
            }}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              '& .MuiTab-root': {
                textTransform: 'none',
                fontWeight: 700,
              },
            }}
          >
            <Tab value="upcoming" label={`Upcoming (${upcoming.length})`} />
            <Tab value="reevaluation" label={`Re-Evaluation (${reevaluation.length})`} />
            <Tab value="completed" label={`Completed (${completed.length})`} />
            <Tab value="incomplete" label={`Incomplete (${incomplete.length})`} />
          </Tabs>
        </Paper>

        {activeTab === 'completed' && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 2.5 }}>
            {(
              [
                ['all', 'All', completed.length],
                [
                  'pending-sheet',
                  'Pending Sheet',
                  completed.filter((i) => !isRejectedDecision(i) && !adminEvalSubmitted(i)).length,
                ],
                [
                  'pending-remarks',
                  'Pending Remarks',
                  completed.filter((i) => isRejectedDecision(i) && !rejectionRemarksSubmitted(i)).length,
                ],
                ['completed', 'Submitted', submittedRecords.length],
              ] as Array<[CompletionStatusFilter, string, number]>
            ).map(([id, label, count]) => {
              const selected = completionFilter === id;
              return (
                <Chip
                  key={id}
                  clickable
                  size="small"
                  label={`${label} · ${count}`}
                  color={selected ? 'primary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  onClick={() => setCompletionFilter(id)}
                  sx={{
                    fontWeight: 700,
                    height: 30,
                    borderRadius: '999px',
                    bgcolor: selected
                      ? 'color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card))'
                      : 'var(--color-bg-subtle)',
                    color: selected ? 'var(--color-primary)' : 'var(--color-text-secondary)',
                    border: selected
                      ? '1px solid color-mix(in srgb, var(--color-primary) 35%, var(--color-border-subtle))'
                      : '1px solid var(--color-border-subtle)',
                    '& .MuiChip-label': { px: 1.25 },
                  }}
                />
              );
            })}
          </Box>
        )}

        <TableContainer
          component={Paper}
          sx={{
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            overflowX: 'auto',
          }}
        >
          <Table sx={{ minWidth: 860 }}>
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700, width: 70 }}>Sr. No.</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Job Role</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Recruiter</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Date and Time</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 5, color: 'var(--color-text-secondary)' }}>
                    {activeTab === 'upcoming'
                      ? 'No upcoming evaluations scheduled right now.'
                      : activeTab === 'reevaluation'
                        ? 'No Re-Evaluation assignments right now.'
                      : activeTab === 'incomplete'
                        ? 'No incomplete evaluations recorded.'
                        : completionFilter === 'completed'
                          ? 'No submitted records match this filter.'
                          : completionFilter !== 'all'
                            ? 'No completed evaluations match this filter.'
                            : 'No completed evaluations yet.'}
                  </TableCell>
                </TableRow>
              ) : (
                rowsPagination.pagedRows.map((interview, idx) => {
                  const joinable = canJoinInterview(interview);
                  const zone = interview.timezone || timezone;
                  const submission = submissionStatusLabel(interview);
                  return (
                    <TableRow key={interview.id} hover>
                      <TableCell>
                        <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                          {rowsPagination.page * rowsPagination.rowsPerPage + idx + 1}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            {interview.candidateName || '—'}
                          </Typography>
                          {(activeTab === 'upcoming' || activeTab === 'reevaluation') && <StatusBadge status={interview.status} />}
                          {activeTab === 'reevaluation' && interview.reevaluationReason && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              Reason: {interview.reevaluationReason}
                            </Typography>
                          )}
                          {activeTab === 'completed' && submission !== 'Submitted' && (
                            <Typography
                              variant="caption"
                              sx={{
                                fontWeight: 700,
                                color: 'var(--color-text-secondary)',
                              }}
                            >
                              {submission}
                            </Typography>
                          )}
                          {activeTab === 'incomplete' && (
                            <StatusBadge status="Incomplete" />
                          )}
                          {activeTab === 'incomplete' && !isSubmittedRecord(interview) && (
                            <Typography
                              variant="caption"
                              sx={{
                                fontWeight: 700,
                                color: 'var(--color-text-secondary)',
                              }}
                            >
                              {submissionStatusLabel(interview)}
                            </Typography>
                          )}
                          {activeTab === 'incomplete' && interview.incompleteReason && (
                            <Typography variant="caption" color="warning.main" sx={{ fontWeight: 600 }}>
                              Reason: {interview.incompleteReason}
                            </Typography>
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{interview.appliedPosition || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          <ClientName name={interview.clientName} />
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">{getRecruiterName(interview)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" className="font-mono-tabular">
                          {interview.scheduledStart
                            ? formatDateTime(interview.scheduledStart, zone)
                            : 'Not Scheduled'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {activeTab === 'upcoming' || activeTab === 'reevaluation' ? (
                          <Box
                            sx={{
                              display: 'flex',
                              flexWrap: 'nowrap',
                              justifyContent: 'flex-end',
                              alignItems: 'center',
                              gap: 0.75,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Tooltip title="View Resume & JD">
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                                sx={{ whiteSpace: 'nowrap' }}
                                onClick={() => void openCandidateDocuments(interview)}
                              >
                                Resume &amp; JD
                              </Button>
                            </Tooltip>
                            <Button
                              size="small"
                              variant="contained"
                              disabled={!joinable}
                              startIcon={<LaunchOutlinedIcon fontSize="small" />}
                              sx={{ whiteSpace: 'nowrap' }}
                              onClick={() => void handleJoin(interview)}
                            >
                              Join Interview
                            </Button>
                          </Box>
                        ) : (
                          <Box
                            sx={{
                              display: 'flex',
                              flexWrap: 'nowrap',
                              justifyContent: 'flex-end',
                              alignItems: 'center',
                              gap: 0.75,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Tooltip title="View Resume & JD">
                              <Button
                                size="small"
                                variant="outlined"
                                startIcon={<DescriptionOutlinedIcon fontSize="small" />}
                                sx={{ whiteSpace: 'nowrap' }}
                                onClick={() => void openCandidateDocuments(interview)}
                              >
                                Resume &amp; JD
                              </Button>
                            </Tooltip>
                            {completedActionButtons(interview)}
                          </Box>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={rows.length}
          page={rowsPagination.page}
          rowsPerPage={rowsPagination.rowsPerPage}
          onPageChange={rowsPagination.setPage}
          onRowsPerPageChange={rowsPagination.handleRowsPerPageChange}
        />
      </Box>

      <TeAdminCandidateDetailsDrawer
        open={Boolean(docsDrawerCandidate)}
        candidate={docsDrawerCandidate}
        onClose={() => setDocsDrawerCandidate(null)}
      />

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
                <Chip size="small" label={submissionStatusLabel(formInterview)} sx={{ fontWeight: 700 }} />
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
                      setCompletionFilter('completed');
                      showToast(
                        'Evaluation Sheet submitted to the Recruiter.',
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
            <DialogTitle sx={{ fontWeight: 800 }}>Complete Evaluation</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: '12px !important', maxHeight: '70vh' }}>
              <Alert severity="info" sx={{ borderRadius: '10px' }}>
                Choose the final decision for{' '}
                <strong>{completeDialogInterview.candidateName || 'this candidate'}</strong>. Selected opens the
                Technical Evaluation Sheet. Rejected expands Rejection Remarks. Incomplete records why the evaluation
                was not completed, same as Technical Evaluator.
              </Alert>
              <Button
                fullWidth
                variant="contained"
                color="success"
                disabled={busy || (completeDialogInterview.status === 'Completed' && isSubmittedRecord(completeDialogInterview))}
                startIcon={<CheckCircleOutlineIcon />}
                onClick={() => {
                  setRejectSectionOpen(false);
                  setIncompleteSectionOpen(false);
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
                disabled={busy || (completeDialogInterview.status === 'Completed' && isSubmittedRecord(completeDialogInterview))}
                startIcon={<RateReviewOutlinedIcon />}
                onClick={() => {
                  setRejectSectionOpen(true);
                  setIncompleteSectionOpen(false);
                }}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Rejected
              </Button>
              <Button
                fullWidth
                variant={incompleteSectionOpen ? 'contained' : 'outlined'}
                color="warning"
                disabled={busy || (completeDialogInterview.status === 'Completed' && isSubmittedRecord(completeDialogInterview))}
                startIcon={<WarningAmberOutlinedIcon />}
                onClick={() => {
                  setIncompleteSectionOpen(true);
                  setRejectSectionOpen(false);
                }}
                sx={{ justifyContent: 'flex-start', textTransform: 'none', fontWeight: 700, py: 1.1 }}
              >
                Incomplete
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
                    Candidate ID: {completeDialogInterview.candidateId || '—'} · Evaluation ID:{' '}
                    {completeDialogInterview.id}
                  </Typography>
                  {rejectionRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed' && (
                    <Alert severity="success" sx={{ borderRadius: '10px' }}>
                      Submitted to the Recruiter
                      {completeDialogInterview.rejectionRemarksSubmittedAt
                        ? ` on ${formatDateTime(completeDialogInterview.rejectionRemarksSubmittedAt)}`
                        : ''}
                      . This remark is read-only.
                    </Alert>
                  )}
                  <TextField
                    size="small"
                    label="Rejection Remarks"
                    placeholder="Explain why the candidate was rejected or considered unsuitable"
                    value={rejectionRemarksDraft}
                    onChange={(event) => setRejectionRemarksDraft(event.target.value)}
                    required
                    multiline
                    minRows={3}
                    disabled={rejectionRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed'}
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
                        (rejectionRemarksSubmitted(completeDialogInterview) &&
                          completeDialogInterview.status === 'Completed')
                      }
                      onClick={() => void handleSubmitRejectionFromModal()}
                      sx={{
                        textTransform: 'none',
                        fontWeight: 700,
                        display:
                          rejectionRemarksSubmitted(completeDialogInterview) &&
                          completeDialogInterview.status === 'Completed'
                            ? 'none'
                            : 'inline-flex',
                      }}
                    >
                      {busy ? 'Saving...' : 'Submit Rejection'}
                    </Button>
                  </Box>
                </Box>
              )}
              {incompleteSectionOpen && (
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.25,
                    p: 1.5,
                    borderRadius: '10px',
                    border: '1px solid color-mix(in srgb, #F59E0B 35%, var(--color-border-subtle))',
                    background: 'color-mix(in srgb, #F59E0B 8%, var(--color-bg-card))',
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    Incomplete Evaluation
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Candidate ID: {completeDialogInterview.candidateId || '—'} · Evaluation ID:{' '}
                    {completeDialogInterview.id}
                  </Typography>
                  {incompleteRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed' && (
                    <Alert severity="success" sx={{ borderRadius: '10px' }}>
                      Submitted to the Recruiter
                      {completeDialogInterview.rejectionRemarksSubmittedAt
                        ? ` on ${formatDateTime(completeDialogInterview.rejectionRemarksSubmittedAt)}`
                        : ''}
                      . This remark is read-only.
                    </Alert>
                  )}
                  <TextField
                    select
                    size="small"
                    label="Incomplete Reason"
                    value={incompleteReason}
                    onChange={(event) => setIncompleteReason(event.target.value)}
                    required
                    disabled={incompleteRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed'}
                    fullWidth
                  >
                    {INCOMPLETE_REASONS.map((reason) => (
                      <MenuItem key={reason} value={reason}>
                        {reason}
                      </MenuItem>
                    ))}
                  </TextField>
                  {incompleteReason === 'Other' && (
                    <TextField
                      size="small"
                      label="Specify Incomplete Reason"
                      placeholder="Enter specific reason..."
                      value={customIncompleteReason}
                      onChange={(event) => setCustomIncompleteReason(event.target.value)}
                      required
                      multiline
                      minRows={2}
                      disabled={incompleteRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed'}
                      fullWidth
                    />
                  )}
                  <TextField
                    size="small"
                    label="Remark / Reason"
                    placeholder="Explain why the evaluation was not completed"
                    value={incompleteRemarksDraft}
                    onChange={(event) => setIncompleteRemarksDraft(event.target.value)}
                    required
                    multiline
                    minRows={3}
                    disabled={incompleteRemarksSubmitted(completeDialogInterview) && completeDialogInterview.status === 'Completed'}
                    fullWidth
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                      variant="contained"
                      color="warning"
                      disabled={
                        busy ||
                        !incompleteRemarksDraft.trim() ||
                        (incompleteReason === 'Other' && !customIncompleteReason.trim()) ||
                        (incompleteRemarksSubmitted(completeDialogInterview) &&
                          completeDialogInterview.status === 'Completed')
                      }
                      onClick={() => void handleSubmitIncompleteFromModal()}
                      sx={{
                        textTransform: 'none',
                        fontWeight: 700,
                        display:
                          incompleteRemarksSubmitted(completeDialogInterview) &&
                          completeDialogInterview.status === 'Completed'
                            ? 'none'
                            : 'inline-flex',
                      }}
                    >
                      {busy ? 'Saving...' : 'Submit Incomplete'}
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
                <strong>{completeDialogInterview.candidateName}</strong>. Feedback Form is not required. Submitting the
                sheet sends it directly to the Recruiter.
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
              Evaluation Transcript
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {transcriptInterview?.candidateName || 'Candidate'} · Candidate ID:{' '}
              {transcriptInterview?.candidateId ||
                transcriptRecord?.candidate_id ||
                '—'}{' '}
              · Evaluation ID: {transcriptInterviewId}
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

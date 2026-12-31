import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EventRepeatOutlinedIcon from '@mui/icons-material/EventRepeatOutlined';
import LaunchOutlinedIcon from '@mui/icons-material/LaunchOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import WorkOutlineOutlinedIcon from '@mui/icons-material/WorkOutlineOutlined';
import { useNavigate } from 'react-router-dom';
import { ClientName } from './ClientName';
import { StatusBadge } from './StatusBadge';
import { formatDateTime } from '../utils/formatters';
import {
  buildCandidateResumePdfBytes,
  buildJobDescriptionPdfBytes,
  triggerPdfDownload,
} from '../utils/pdfExport';
import { EvaluatorProfileDto, MeetingPlatformType, UserRole } from '../types';
import { evaluatorsApi } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';

export interface CandidateInterviewDetailData {
  interviewId: string;
  candidateName: string;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  appliedPosition: string;
  clientName: string;
  status: string;
  currentEvaluatorId?: string | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  durationMins?: number | null;
  timezone?: string;
  requiredSkills: string[];
  jobDescription?: string;
  instructions?: string;
  resumeName?: string;
  resumeText?: string;
  meetingPlatform?: MeetingPlatformType | null;
  meetingLink?: string | null;
  recruiterInviteLink?: string | null;
  inviteSentBy?: string | null;
  inviteForwardedBy?: string | null;
  completionOutcome?: string | null;
  candidateDecision?: string | null;
  incompleteReason?: string | null;
  adminEvaluationStatus?: string | null;
  adminFeedbackStatus?: string | null;
  swapRequest?: {
    id: string;
    reason: string;
    status: string;
    adminNotes?: string | null;
    createdAt: string;
  } | null;
}

interface CandidateInterviewDetailsProps {
  data: CandidateInterviewDetailData;
  displayTimezone?: string;
isSubmittedToAdmin?: boolean;
onJoinInterview?: (interviewId: string) => Promise<void>;

onRequestSwap: (
  interviewId: string,
  requestedEvaluatorId: string,
  reason: string
) => Promise<void>;

onAdminSwitchEvaluator?: (
  interviewId: string,
  replacementEvaluatorId: string
) => Promise<void>;
  onRequestReschedule?: (interviewId: string, reason?: string) => Promise<void>;
  onOpenAdminEvaluationSheet?: () => void;
  onOpenAdminFeedbackForm?: () => void;
  compact?: boolean;
}

export const CandidateInterviewDetails: React.FC<CandidateInterviewDetailsProps> = ({
  data,
  displayTimezone,
  isSubmittedToAdmin = false,
  onJoinInterview,
  onRequestSwap,
  onAdminSwitchEvaluator,
  onRequestReschedule,
  onOpenAdminEvaluationSheet,
  onOpenAdminFeedbackForm,
  compact = false,
}) => {
  const { currentUser } = useAuth();
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const navigate = useNavigate();
  const [infoTab, setInfoTab] = useState<'jd' | 'resume'>('jd');
  const [swapOpen, setSwapOpen] = useState(false);
  const [directSwitchOpen, setDirectSwitchOpen] = useState(false);
  const [swapReason, setSwapReason] = useState('');
  const [requestedEvaluatorId, setRequestedEvaluatorId] = useState('');
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [submittingSwap, setSubmittingSwap] = useState(false);
  const [submittingDirectSwitch, setSubmittingDirectSwitch] = useState(false);
  const [rescheduleSent, setRescheduleSent] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{ title: string; filename: string; url: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    return () => {
      if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url);
    };
  }, [pdfPreview?.url]);

  const closePdfPreview = () => {
    if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  };

  const tz = displayTimezone || data.timezone || 'Asia/Kolkata';
  const effectiveLink = data.meetingLink || data.recruiterInviteLink || null;
  const canRequestSwap =
    !['Completed', 'Cancelled'].includes(data.status) &&
    data.swapRequest?.status !== 'Pending Admin Review';

const handleJoinClick = () => {
  if (
    onJoinInterview &&
    ['Scheduled', 'Upcoming', 'Rescheduled'].includes(data.status)
  ) {
    void onJoinInterview(data.interviewId);
  }
};

React.useEffect(() => {
  if (!swapOpen && !directSwitchOpen) return;

  evaluatorsApi.list()
    .then((result) =>
      setEvaluators(
        result.evaluators.filter(
          (evaluator) =>
            evaluator.active &&
            evaluator.id !== data.currentEvaluatorId &&
            (directSwitchOpen ||
              evaluator.availabilityStatus === 'Available')
        )
      )
    )
    .catch(() => setEvaluators([]));
}, [swapOpen, directSwitchOpen, data.currentEvaluatorId]);

  const getResumePdfPayload = () => {
    const pdfBytes = buildCandidateResumePdfBytes({
      candidateName: data.candidateName,
      appliedPosition: data.appliedPosition,
      clientName: data.clientName,
      email: data.candidateEmail,
      phone: data.candidatePhone,
      requiredSkills: data.requiredSkills,
      resumeText: data.resumeText,
    });
    const baseName = (data.resumeName || `${data.candidateName.replace(/\s+/g, '_')}_Resume`).replace(/\.[^.]+$/, '');
    return { bytes: pdfBytes, filename: `${baseName}.pdf`, title: `Candidate Resume — ${data.candidateName}` };
  };

  const getJdPdfPayload = () => {
    const pdfBytes = buildJobDescriptionPdfBytes({
      candidateName: data.candidateName,
      appliedPosition: data.appliedPosition,
      clientName: data.clientName,
      requiredSkills: data.requiredSkills,
      jobDescription: data.jobDescription,
      instructions: data.instructions,
    });
    const safeRole = data.appliedPosition.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    return {
      bytes: pdfBytes,
      filename: `${safeRole || 'Job_Description'}_${data.clientName.replace(/[^a-zA-Z0-9]+/g, '_')}_JD.pdf`,
      title: `Job Description — ${data.appliedPosition} (${data.clientName})`,
    };
  };

  const openPdfPreview = (payload: { bytes: Uint8Array; filename: string; title: string }) => {
    if (pdfPreview?.url) URL.revokeObjectURL(pdfPreview.url);
    const blob = new Blob([new Uint8Array(payload.bytes)], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    setPdfPreview({ ...payload, url });
  };

  const handleViewResumePdf = () => openPdfPreview(getResumePdfPayload());

  const handleDownloadResumePdf = () => {
    const { bytes, filename } = getResumePdfPayload();
    triggerPdfDownload(bytes, filename);
  };

  const handleViewJdPdf = () => openPdfPreview(getJdPdfPayload());

  const handleDownloadJdPdf = () => {
    const { bytes, filename } = getJdPdfPayload();
    triggerPdfDownload(bytes, filename);
  };

  const handleSubmitSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapReason.trim()) return;
    setSubmittingSwap(true);
    try {
      await onRequestSwap(data.interviewId, requestedEvaluatorId, swapReason.trim());
      setSwapReason('');
      setRequestedEvaluatorId('');
      setSwapOpen(false);
    } finally {
      setSubmittingSwap(false);
    }
  };

  const handleDirectSwitch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdminSwitchEvaluator || !requestedEvaluatorId) return;
    setSubmittingDirectSwitch(true);
    try {
      await onAdminSwitchEvaluator(data.interviewId, requestedEvaluatorId);
      setRequestedEvaluatorId('');
      setDirectSwitchOpen(false);
    } catch {
      // The caller reports assignment validation and availability errors.
    } finally {
      setSubmittingDirectSwitch(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: compact ? 1.75 : 2 }}>
      {/* Candidate Name, Client Name & Swap Action */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant={compact ? 'h6' : 'h5'} sx={{ fontWeight: 700 }}>
              {data.candidateName}
            </Typography>
            <StatusBadge status={data.status} size={compact ? 'sm' : 'md'} />
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            Client Name: <strong><ClientName name={data.clientName} /></strong> · Role: {data.appliedPosition}
          </Typography>
          {data.scheduledStart && (
            <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 600, display: 'block', mt: 0.4 }}>
              {isEvaluatorAdmin ? 'Evaluation' : 'Interview'} Date & Time:{' '}
              {formatDateTime(data.scheduledStart, tz)}
              {data.durationMins ? ` (${data.durationMins} mins)` : ''}
            </Typography>
          )}
        </Box>

        {isEvaluatorAdmin && onAdminSwitchEvaluator && data.currentEvaluatorId && !['Completed', 'Cancelled'].includes(data.status) ? (
          <Button
            variant="outlined"
            color="primary"
            size="small"
            startIcon={<SwapHorizOutlinedIcon />}
            onClick={() => setDirectSwitchOpen(true)}
          >
            Switch Evaluator
          </Button>
        ) : canRequestSwap && !isEvaluatorAdmin && (
          <Button
            variant="outlined"
            color="warning"
            size="small"
            startIcon={<SwapHorizOutlinedIcon />}
            onClick={() => setSwapOpen(true)}
          >
            Request Evaluator Swap
          </Button>
        )}
      </Box>

      {data.swapRequest && (
        <Alert
          severity={
            data.swapRequest.status === 'Approved'
              ? 'success'
              : data.swapRequest.status === 'Declined'
              ? 'error'
              : 'warning'
          }
        >
          <strong>Evaluator Swap Status: {data.swapRequest.status}</strong> — Reason: {data.swapRequest.reason}
          {data.swapRequest.adminNotes ? ` (Admin note: ${data.swapRequest.adminNotes})` : ''}
        </Alert>
      )}

      {data.status === 'Completed' && (
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: '10px',
            backgroundColor: isSubmittedToAdmin ? 'var(--color-success-soft)' : 'var(--color-pending-soft)',
            borderColor: isSubmittedToAdmin ? 'var(--color-success-border)' : 'var(--color-pending-border)',
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {data.completionOutcome === 'Incomplete'
                ? `Incompleted${data.incompleteReason ? ` — ${data.incompleteReason}` : ''}`
                : `Completed Successfully${data.candidateDecision ? ` · Candidate ${data.candidateDecision}` : ''}`}
            </Typography>
            {!isEvaluatorAdmin && (
            <Chip
              size="small"
              icon={
                isSubmittedToAdmin ? (
                  <CheckCircleOutlineIcon fontSize="small" />
                ) : (
                  <Box
                    component="span"
                    sx={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      backgroundColor: 'var(--color-pending)',
                      ml: '8px !important',
                    }}
                  />
                )
              }
              variant="outlined"
              label={isSubmittedToAdmin ? 'Submitted to Tech Evaluator Admin' : 'Pending Submission to Tech Evaluator Admin'}
              sx={
                isSubmittedToAdmin
                  ? {
                      fontWeight: 700,
                      backgroundColor: 'var(--color-success-soft)',
                      borderColor: 'var(--color-success-border)',
                      color: 'var(--color-success-text)',
                      '& .MuiChip-icon': { color: 'var(--color-success-text)' },
                    }
                  : {
                      fontWeight: 600,
                      backgroundColor: 'var(--color-pending-soft)',
                      borderColor: 'var(--color-pending-border)',
                      color: 'var(--color-pending-text)',
                    }
              }
            />
            )}
          </Box>
          {isEvaluatorAdmin && (
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                gap: 1,
                mb: 1.25,
              }}
            >
              {[
                [isEvaluatorAdmin ? 'Evaluation Status' : 'Interview Status', 'Completed'],
                [
                  'Technical Evaluation',
                  data.adminEvaluationStatus === 'Submitted'
                    ? 'Submitted'
                    : data.adminEvaluationStatus === 'Draft'
                      ? 'Draft'
                      : 'Pending',
                ],
                [
                  'Feedback Form',
                  data.adminFeedbackStatus === 'Submitted'
                    ? 'Submitted'
                    : data.adminFeedbackStatus === 'Draft'
                      ? 'Draft'
                      : 'Pending',
                ],
              ].map(([label, status]) => (
                <Box
                  key={label}
                  sx={{
                    p: 1,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    background: 'var(--dk-subtle, rgba(255,255,255,0.55))',
                  }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 700 }}>
                    {label}
                  </Typography>
                  <StatusBadge status={status} />
                </Box>
              ))}
            </Box>
          )}
          {!isEvaluatorAdmin && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              {isSubmittedToAdmin
                ? 'Evaluation submission has been sent to the Technical Evaluator Admin.'
                : data.completionOutcome === 'Incomplete'
                ? 'Next step: Submit Feedback with incomplete interview details (or request reschedule).'
                : data.candidateDecision === 'Selected'
                ? 'Next step: Fill & submit Technical Evaluation Sheet to the Tech Evaluator Admin.'
                : data.candidateDecision === 'Rejected'
                ? 'Next step: Submit Feedback to the Tech Evaluator Admin.'
                : 'Next steps: Fill Technical Evaluation Sheet (if selected) or Submit Feedback.'}
            </Typography>
          )}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
            {isEvaluatorAdmin ? (
              <>
                <Button
                  size="small"
                  variant={data.adminEvaluationStatus === 'Submitted' ? 'outlined' : 'contained'}
                  startIcon={
                    data.adminEvaluationStatus === 'Submitted' ? (
                      <VisibilityOutlinedIcon fontSize="small" />
                    ) : (
                      <TableChartOutlinedIcon fontSize="small" />
                    )
                  }
                  onClick={() => onOpenAdminEvaluationSheet?.()}
                >
                  {data.adminEvaluationStatus === 'Submitted' ? 'View Evaluation Sheet' : 'Complete Evaluation Sheet'}
                </Button>
                <Button
                  size="small"
                  variant={data.adminFeedbackStatus === 'Submitted' ? 'outlined' : data.adminEvaluationStatus === 'Submitted' ? 'contained' : 'outlined'}
                  startIcon={
                    data.adminFeedbackStatus === 'Submitted' ? (
                      <VisibilityOutlinedIcon fontSize="small" />
                    ) : (
                      <RateReviewOutlinedIcon fontSize="small" />
                    )
                  }
                  onClick={() => onOpenAdminFeedbackForm?.()}
                >
                  {data.adminFeedbackStatus === 'Submitted' ? 'View Feedback' : 'Complete Feedback Form'}
                </Button>
                {data.completionOutcome === 'Incomplete' && onRequestReschedule && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="warning"
                    startIcon={<EventRepeatOutlinedIcon fontSize="small" />}
                    disabled={rescheduleSent}
                    onClick={async () => {
                      await onRequestReschedule(data.interviewId, data.incompleteReason || undefined);
                      setRescheduleSent(true);
                    }}
                  >
                    {rescheduleSent ? 'Reschedule Requested' : 'Request Reschedule'}
                  </Button>
                )}
              </>
            ) : data.completionOutcome === 'Incomplete' ? (
              <>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<RateReviewOutlinedIcon fontSize="small" />}
                  onClick={() => navigate(`/submit-feedback?evalId=${encodeURIComponent(data.interviewId)}`)}
                >
                  Submit Feedback
                </Button>
                {onRequestReschedule && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="warning"
                    startIcon={<EventRepeatOutlinedIcon fontSize="small" />}
                    disabled={rescheduleSent}
                    onClick={async () => {
                      await onRequestReschedule(data.interviewId, data.incompleteReason || undefined);
                      setRescheduleSent(true);
                    }}
                  >
                    {rescheduleSent ? 'Reschedule Requested' : 'Request Reschedule'}
                  </Button>
                )}
              </>
            ) : data.candidateDecision === 'Selected' ? (
              <Button
                size="small"
                variant="contained"
                startIcon={<TableChartOutlinedIcon fontSize="small" />}
                onClick={() => navigate(`/tech-evaluation-sheet?evalId=${encodeURIComponent(data.interviewId)}`)}
              >
                Fill Tech Evaluation Sheet
              </Button>
            ) : data.candidateDecision === 'Rejected' ? (
              <Button
                size="small"
                variant="contained"
                startIcon={<RateReviewOutlinedIcon fontSize="small" />}
                onClick={() => navigate(`/submit-feedback?evalId=${encodeURIComponent(data.interviewId)}`)}
              >
                Submit Feedback
              </Button>
            ) : (
              <>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<TableChartOutlinedIcon fontSize="small" />}
                  onClick={() => navigate(`/tech-evaluation-sheet?evalId=${encodeURIComponent(data.interviewId)}`)}
                >
                  Fill Tech Evaluation Sheet
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<RateReviewOutlinedIcon fontSize="small" />}
                  onClick={() => navigate(`/submit-feedback?evalId=${encodeURIComponent(data.interviewId)}`)}
                >
                  Submit Feedback
                </Button>
              </>
            )}
          </Box>
        </Paper>
      )}

      {/* Link to Join Interview (Read from Recruiter -> Tech Evaluator Admin -> Evaluator Invite) */}
      <Box
        sx={{
          p: 2,
          borderRadius: '10px',
          background: 'var(--color-primary-soft-bg)',
          border: '1px solid var(--color-border)',
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ minWidth: 0, flex: '1 1 260px' }}>
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)', display: 'block', mb: 0.25 }}>
              Link to Join {isEvaluatorAdmin ? 'Evaluation' : 'Interview'}{' '}
              {data.meetingPlatform ? `(${data.meetingPlatform})` : ''}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              Invite Chain: {data.inviteSentBy || 'Recruiter'} → {data.inviteForwardedBy || 'Tech Evaluator Admin'} → You
            </Typography>
            {effectiveLink ? (
              <Typography
                component="a"
                href={effectiveLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleJoinClick}
                variant="body2"
                sx={{
                  fontWeight: 600,
                  color: 'var(--color-primary)',
                  wordBreak: 'break-all',
                  textDecoration: 'underline',
                }}
              >
                {effectiveLink}
              </Typography>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No invite link attached yet.
              </Typography>
            )}
          </Box>

          {effectiveLink && (
            <Button
              variant="contained"
              size="small"
              startIcon={<LaunchOutlinedIcon />}
              href={effectiveLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleJoinClick}
              sx={{ flexShrink: 0 }}
            >
              {isEvaluatorAdmin ? 'Join Evaluation' : 'Join Interview'}
            </Button>
          )}
        </Box>
      </Box>

      {/* Two Separate Tabs: Job Description & Candidate Resume */}
      <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
        <Tabs
          value={infoTab}
          onChange={(_, v) => setInfoTab(v)}
          sx={{ borderBottom: '1px solid var(--color-border-subtle)', px: 1.5, backgroundColor: 'var(--color-bg-subtle)' }}
        >
          <Tab
            value="jd"
            icon={<WorkOutlineOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Job Description"
            sx={{ minHeight: 46, fontWeight: 600 }}
          />
          <Tab
            value="resume"
            icon={<DescriptionOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Candidate Resume"
            sx={{ minHeight: 46, fontWeight: 600 }}
          />
        </Tabs>

        <Box sx={{ p: 2.25 }}>
          {infoTab === 'jd' ? (
            <Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25 }}>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Job Description
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {data.appliedPosition} · <ClientName name={data.clientName} />
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                    onClick={handleViewJdPdf}
                  >
                    View JD (PDF)
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<DownloadOutlinedIcon fontSize="small" />}
                    onClick={handleDownloadJdPdf}
                  >
                    Download JD (PDF)
                  </Button>
                </Box>
              </Box>
              <Typography variant="body2" sx={{ lineHeight: 1.65, whiteSpace: 'pre-line', mb: 1.5 }}>
                {data.jobDescription || data.instructions || 'No job description provided.'}
              </Typography>
              {data.instructions && data.jobDescription && data.instructions !== data.jobDescription && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  <strong>{isEvaluatorAdmin ? 'Evaluation Focus' : 'Interview Focus'}:</strong>{' '}
                  {data.instructions}
                </Typography>
              )}
              {data.requiredSkills.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {data.requiredSkills.map((sk) => (
                    <Chip key={sk} size="small" label={sk} />
                  ))}
                </Box>
              )}
            </Box>
          ) : (
            <Box>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25 }}>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Candidate Resume
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {(data.resumeName || `${data.candidateName.replace(/\s+/g, '_')}_Resume.pdf`).replace(/\.[^.]+$/, '')}.pdf
                    {data.candidateEmail ? ` · ${data.candidateEmail}` : ''}
                    {data.candidatePhone ? ` · ${data.candidatePhone}` : ''}
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                    onClick={handleViewResumePdf}
                  >
                    View Resume (PDF)
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<DownloadOutlinedIcon fontSize="small" />}
                    onClick={handleDownloadResumePdf}
                  >
                    Download Resume (PDF)
                  </Button>
                </Box>
              </Box>
              <Paper
                variant="outlined"
                sx={{ p: 1.75, backgroundColor: 'var(--color-bg-subtle)', borderRadius: '8px' }}
              >
                <Typography variant="body2" sx={{ whiteSpace: 'pre-line', lineHeight: 1.7 }}>
                  {data.resumeText || 'No resume summary text provided.'}
                </Typography>
              </Paper>
            </Box>
          )}
        </Box>
      </Paper>

      {/* Request Evaluator Swap Dialog */}
      <Dialog open={swapOpen} onClose={() => setSwapOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSubmitSwap}>
          <DialogTitle sx={{ fontWeight: 700 }}>Request Evaluator Swap</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            <Alert severity="info">
              This sends a swap request for <strong>{data.candidateName}</strong> (<ClientName name={data.clientName} />) to the Tech Evaluator Admin.
            </Alert>
            <TextField select label="Requested replacement evaluator" value={requestedEvaluatorId} onChange={(event) => setRequestedEvaluatorId(event.target.value)} required>
              {evaluators.map((evaluator) => <MenuItem key={evaluator.id} value={evaluator.id}>{evaluator.name} · {currentUser?.role === UserRole.MAIN_ADMIN ? evaluator.team || 'Unassigned' : evaluator.department}</MenuItem>)}
            </TextField>
            <TextField
              label="Reason for Swap Request"
              placeholder="e.g., Overlapping priority conflict, skillset mismatch, or unavailability..."
              multiline
              minRows={3}
              value={swapReason}
              onChange={(e) => setSwapReason(e.target.value)}
              required
              autoFocus
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSwapOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" color="warning" disabled={submittingSwap || !swapReason.trim() || !requestedEvaluatorId}>
              {submittingSwap ? 'Sending...' : 'Send Swap Request'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* PDF Document Preview Dialog */}
      <Dialog open={Boolean(pdfPreview)} onClose={closePdfPreview} maxWidth="md" fullWidth>
        {pdfPreview && (
          <>
            <DialogTitle sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <span>{pdfPreview.title}</span>
              <Typography variant="caption" color="text.secondary" className="font-mono-tabular">
                {pdfPreview.filename}
              </Typography>
            </DialogTitle>
            <DialogContent dividers sx={{ p: 0, height: '72vh' }}>
              <iframe
                src={pdfPreview.url}
                title={pdfPreview.title}
                style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
              <Button onClick={closePdfPreview}>Close</Button>
              <Button
                variant="contained"
                startIcon={<DownloadOutlinedIcon fontSize="small" />}
                onClick={() => triggerPdfDownload(pdfPreview.bytes, pdfPreview.filename)}
              >
                Download PDF
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={directSwitchOpen} onClose={() => setDirectSwitchOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleDirectSwitch}>
          <DialogTitle sx={{ fontWeight: 700 }}>Switch Assigned Evaluator</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            <Alert severity="info">
              This immediately reassigns <strong>{data.candidateName}</strong> to the selected evaluator. Availability is checked and the assignment is recorded in history.
            </Alert>
            <TextField select label="Replacement evaluator" value={requestedEvaluatorId} onChange={(event) => setRequestedEvaluatorId(event.target.value)} required>
              {evaluators.map((evaluator) => <MenuItem key={evaluator.id} value={evaluator.id}>{evaluator.name} · {currentUser?.role === UserRole.MAIN_ADMIN ? evaluator.team || 'Unassigned' : evaluator.department}</MenuItem>)}
            </TextField>
            {!data.scheduledStart || !data.scheduledEnd ? (
              <Alert severity="warning">This interview has no scheduled time. Schedule it before switching evaluators.</Alert>
            ) : null}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setDirectSwitchOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={submittingDirectSwitch || !requestedEvaluatorId || !data.scheduledStart || !data.scheduledEnd}>
              {submittingDirectSwitch ? 'Switching...' : 'Confirm Switch'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
};

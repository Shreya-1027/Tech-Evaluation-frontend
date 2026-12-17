import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Paper,
  Typography,
} from '@mui/material';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import HourglassTopOutlinedIcon from '@mui/icons-material/HourglassTopOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import AddIcon from '@mui/icons-material/Add';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { candidatesApi, feedbackApi, interviewsApi } from '../../services/apiClient';
import { CandidateDto, InterviewDto } from '../../types';
import { formatDateOnly } from '../../utils/formatters';

const REQUEST_GRID_COLUMNS = 'minmax(280px, 2fr) minmax(180px, 1.15fr) 170px 240px';
const REQUEST_TABLE_MIN_WIDTH = 950;
const SUBMITTED_EVALUATION_STATUSES = new Set([
  'Evaluation Requested',
  'Pending Assignment',
  'Assigned',
  'Scheduled',
  'Rescheduled',
  'Upcoming',
  'In Progress',
  'Awaiting Feedback',
  'Feedback Submitted',
  'Under Review',
  'Correction Required',
  'Additional Information Requested',
  'Approved',
  'Report Generated',
  'Completed',
]);

export const RecruiterDashboard: React.FC = () => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [candidates, setCandidates] = useState<Array<CandidateDto & { recruiterId?: string }>>([]);
  const [evaluations, setEvaluations] = useState<InterviewDto[]>([]);
  const [feedbackRecords, setFeedbackRecords] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(true);
  const [feedbackLoadError, setFeedbackLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setCandidates([]);
    setEvaluations([]);
    setFeedbackRecords([]);
    setLoading(true);
    setLoadError(null);
    setFeedbackLoading(true);
    setFeedbackLoadError(null);
    Promise.all([candidatesApi.list(), interviewsApi.list()])
      .then(([candidateResult, interviewResult]) => {
        if (!active) return;
        setCandidates(Array.isArray(candidateResult.candidates) ? candidateResult.candidates : []);
        setEvaluations(Array.isArray(interviewResult.interviews) ? interviewResult.interviews : []);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : 'Unable to load recruiter dashboard data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    feedbackApi.list()
      .then((result) => {
        if (active) setFeedbackRecords(Array.isArray(result.feedback) ? result.feedback : []);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFeedbackLoadError(error instanceof Error ? error.message : 'Unable to load recruiter-visible feedback.');
      })
      .finally(() => {
        if (active) setFeedbackLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const recruiterCandidates = useMemo(() => {
    const recruiterName = typeof currentUser?.name === 'string'
      ? currentUser.name.trim().toLocaleLowerCase()
      : '';
    if (!currentUser?.id && !recruiterName) return [];
    return candidates.filter((candidate) =>
      candidate.recruiterId
        ? candidate.recruiterId === currentUser?.id
        : Boolean(recruiterName) &&
          typeof candidate.recruiterName === 'string' &&
          candidate.recruiterName.trim().toLocaleLowerCase() === recruiterName
    );
  }, [candidates, currentUser?.id, currentUser?.name]);

  const recruiterEvaluations = useMemo(() => {
    const candidateIds = new Set(recruiterCandidates.map((candidate) => candidate.id));
    return evaluations.filter((evaluation) => candidateIds.has(evaluation.candidateId));
  }, [evaluations, recruiterCandidates]);

  const submittedEvaluations = useMemo(() => {
    const uniqueEvaluations = new Map(
      recruiterEvaluations
        .filter((evaluation) => SUBMITTED_EVALUATION_STATUSES.has(evaluation.status))
        .map((evaluation) => [evaluation.id, evaluation])
    );
    return Array.from(uniqueEvaluations.values());
  }, [recruiterEvaluations]);

  const recentRequests = useMemo(() => {
    return recruiterEvaluations
      .filter((evaluation) => Number.isFinite(Date.parse(evaluation.requestedAt)))
      .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
      .slice(0, 5);
  }, [recruiterEvaluations]);

  const totalCandidates = new Set(recruiterCandidates.map((candidate) => candidate.id)).size;
  const completedEvaluations = submittedEvaluations.filter((evaluation) =>
    evaluation.status === 'Completed'
  ).length;
  const pendingEvaluations = submittedEvaluations.filter((evaluation) =>
    evaluation.status !== 'Completed'
  ).length;
  const feedbackReceived = useMemo(() => {
    const candidateIds = new Set(recruiterCandidates.map((candidate) => candidate.id));
    return feedbackRecords.filter((record) => {
      const status = String(record.status || '');
      const visible =
        status === 'Approved'
        || status === 'Forwarded to Recruiter'
        || Boolean(record.forwardedAt);
      return (
        visible &&
        typeof record.submittedAt === 'string' &&
        Number.isFinite(Date.parse(record.submittedAt)) &&
        typeof record.candidateId === 'string' &&
        candidateIds.has(record.candidateId)
      );
    }).length;
  }, [feedbackRecords, recruiterCandidates]);

  const metricValue = (value: number) => loading || loadError ? '—' : value;

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Recruiter Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Track recruiter-owned candidate requests and evaluation progress
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/availability')}>
            Check Evaluator Availability
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate('/candidates')}>
            Add Candidate
          </Button>
        </Box>
      </Box>

      {loadError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Dashboard data could not be loaded: {loadError}
        </Alert>
      )}
      {feedbackLoadError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Feedback received could not be loaded: {feedbackLoadError}
        </Alert>
      )}

      <Box className="metric-grid metrics-6">
        <StatCard
          label="Total Candidates"
          value={metricValue(totalCandidates)}
          helper="Assigned to you"
          icon={<BadgeOutlinedIcon fontSize="small" />}
          accentTone="pink"
          onClick={() => navigate('/candidates')}
        />
        <StatCard
          label="Total Submitted Requests"
          value={metricValue(submittedEvaluations.length)}
          helper="Successfully submitted requests"
          icon={<HourglassTopOutlinedIcon fontSize="small" />}
          accentTone="pending"
          onClick={() => navigate('/evaluation-requests')}
        />
        <StatCard
          label="Upcoming Evaluations"
          value={metricValue(recruiterEvaluations.filter(evaluation =>
            ['Scheduled', 'Upcoming', 'Rescheduled'].includes(evaluation.status)
          ).length)}
          helper="Scheduled sessions"
          icon={<CalendarMonthOutlinedIcon fontSize="small" />}
          accentTone="info"
          onClick={() => navigate('/calendar')}
        />
        <StatCard
          label="Completed Evaluations"
          value={metricValue(completedEvaluations)}
          helper="Status: Completed"
          icon={<CheckCircleOutlineIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Pending Evaluations"
          value={metricValue(pendingEvaluations)}
          helper="Submitted, not yet completed"
          icon={<RateReviewOutlinedIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Feedback Received"
          value={loading || loadError || feedbackLoading || feedbackLoadError ? '—' : feedbackReceived}
          helper="Shared by evaluator or admin"
          icon={<RateReviewOutlinedIcon fontSize="small" />}
          accentTone="success"
        />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1.75 }}>
        <Paper sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Recent Candidate Requests
            </Typography>
            <Button size="small" onClick={() => navigate('/evaluation-requests')}>
              View All
            </Button>
          </Box>
        <Divider sx={{ borderColor: 'var(--color-border)' }} />
        {loading ? (
          <Typography variant="body2" sx={{ p: 2.5, color: 'var(--color-text-secondary)' }}>
            Loading recent candidate requests…
          </Typography>
        ) : loadError ? (
          <Typography variant="body2" sx={{ p: 2.5, color: 'var(--color-text-secondary)' }}>
            Recent candidate requests are unavailable until dashboard data loads.
          </Typography>
        ) : recentRequests.length === 0 ? (
          <Box sx={{ py: 3, px: 2, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
              No recent candidate requests
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              Evaluation requests for your candidates will appear here.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ width: '100%', overflowX: 'auto' }}>
            <Box
              role="table"
              aria-label="Recent Candidate Requests"
              sx={{ width: '100%', minWidth: `${REQUEST_TABLE_MIN_WIDTH}px` }}
            >
              <Box role="rowgroup">
                <Box
                  role="row"
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: REQUEST_GRID_COLUMNS,
                    alignItems: 'center',
                    gap: 2,
                    px: 2,
                    py: 1.25,
                    backgroundColor: 'var(--color-bg-subtle)',
                  }}
                >
                  {['Candidate / Position', 'Client', 'Requested On', 'Request Status'].map((heading) => (
                    <Typography
                      key={heading}
                      role="columnheader"
                      variant="caption"
                      sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}
                    >
                      {heading}
                    </Typography>
                  ))}
                </Box>
              </Box>
              <Box role="rowgroup">
                {recentRequests.map((evaluation, index) => (
                  <Box
                    key={evaluation.id}
                    role="row"
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: REQUEST_GRID_COLUMNS,
                      alignItems: 'center',
                      gap: 2,
                      px: 2,
                      py: 2,
                      borderBottom: index < recentRequests.length - 1 ? '1px solid var(--color-border)' : 'none',
                    }}
                  >
                    <Box
                      role="cell"
                      aria-label={`Candidate / Position: ${evaluation.candidateName}, ${evaluation.appliedPosition}`}
                      sx={{ minWidth: 0 }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)', overflowWrap: 'anywhere' }}>
                        {evaluation.candidateName}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', overflowWrap: 'anywhere' }}>
                        {evaluation.appliedPosition}
                      </Typography>
                    </Box>
                    <Box role="cell" aria-label={`Client: ${evaluation.clientName || '—'}`} sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                        {evaluation.clientName || '—'}
                      </Typography>
                    </Box>
                    <Box role="cell" aria-label={`Requested On: ${formatDateOnly(evaluation.requestedAt)}`}>
                      <Typography variant="body2" className="font-mono-tabular" sx={{ whiteSpace: 'nowrap' }}>
                        {formatDateOnly(evaluation.requestedAt)}
                      </Typography>
                    </Box>
                    <Box role="cell" aria-label={`Request Status: ${evaluation.status}`}>
                      <StatusBadge status={evaluation.status} />
                    </Box>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>
        )}
        </Paper>
      </Box>
    </PageTransition>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Rating,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { feedbackApi, interviewsApi } from '../../services/apiClient';
import { RecommendationOption, UserRole } from '../../types';
import { formatDateOnly, formatDateTime } from '../../utils/formatters';

export const FeedbackSubmitPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { evaluations, evaluators, feedbacks, saveFeedback, syncBackendInterviews } = useAppState();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const isTechEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const adminBlankMode = isTechEvaluatorAdmin && searchParams.get('mode') === 'admin-blank';
  const [adminBackendFeedback, setAdminBackendFeedback] = useState<Array<Record<string, unknown>>>([]);

  // Admin blank form-filling belongs inside Interviews — redirect legacy deep links.
  useEffect(() => {
    if (!adminBlankMode) return;
    const evalId = searchParams.get('evalId');
    navigate(evalId ? `/interviews?id=${encodeURIComponent(evalId)}` : '/interviews', { replace: true });
  }, [adminBlankMode, navigate, searchParams]);

  useEffect(() => {
    if (currentUser?.role !== UserRole.EVALUATOR && !isTechEvaluatorAdmin) return;
    interviewsApi
      .list()
      .then((res) => syncBackendInterviews(res.interviews))
      .catch(() => {});
  }, [currentUser?.role, isTechEvaluatorAdmin, syncBackendInterviews]);

  useEffect(() => {
    const reloadFeedback = () => {
      feedbackApi.list().then((result) => setAdminBackendFeedback(result.feedback || [])).catch(() => setAdminBackendFeedback([]));
    };
    reloadFeedback();
    window.addEventListener('sylvaeval:shared-workflow-changed', reloadFeedback);
    window.addEventListener('sylvaeval:account-data-changed', reloadFeedback);
    return () => {
      window.removeEventListener('sylvaeval:shared-workflow-changed', reloadFeedback);
      window.removeEventListener('sylvaeval:account-data-changed', reloadFeedback);
    };
  }, []);

  const formRef = useRef<HTMLDivElement | null>(null);
  const myEvaluator = evaluators.find((e) => e.userId === currentUser?.id);
  const eligibleEvaluations = useMemo(() => {
    return evaluations.filter((ev) => {
      if (currentUser?.role === UserRole.EVALUATOR && myEvaluator) {
        return ev.evaluatorId === myEvaluator.id;
      }
      return Boolean(ev.evaluatorId);
    });
  }, [evaluations, currentUser, myEvaluator]);

  const interviewedCandidates = useMemo(() => {
    return eligibleEvaluations.filter((ev) => {
      const hasFb = feedbacks.some((f) => f.evaluationId === ev.id);
      return (
        hasFb ||
        [
          'Awaiting Feedback',
          'Feedback Submitted',
          'Under Review',
          'Correction Required',
          'Approved',
          'Report Generated',
          'Completed',
        ].includes(ev.status)
      );
    });
  }, [eligibleEvaluations, feedbacks]);

  const initialEvalId =
    searchParams.get('evalId') ||
    eligibleEvaluations.find((e) =>
      ['Awaiting Feedback', 'Scheduled', 'Correction Required'].includes(e.status)
    )?.id ||
    eligibleEvaluations[0]?.id ||
    '';

  const [selectedEvalId, setSelectedEvalId] = useState(initialEvalId);
  const [formOpen, setFormOpen] = useState(() => Boolean(searchParams.get('evalId')));
  const appliedParamRef = useRef<string | null>(null);
  const [fbTab, setFbTab] = useState<'pending' | 'submitted' | 'needsCorrection'>('pending');
  const [fbPage, setFbPage] = useState(0);
  const [fbRowsPerPage, setFbRowsPerPage] = useState(10);

  const getFeedbackApiRecord = useCallback(
    (evaluationId: string) =>
      adminBackendFeedback.find(
        (feedback) =>
          String(feedback.interviewId || feedback.evaluationId || '') === evaluationId &&
          String(feedback.submissionSource || 'EVALUATOR') !== 'ADMIN'
      ),
    [adminBackendFeedback]
  );

  const needsCorrectionFeedbackRows = useMemo(() => {
    return interviewedCandidates
      .map((ev) => {
        const api = getFeedbackApiRecord(ev.id);
        const state = feedbacks.find((f) => f.evaluationId === ev.id);
        const status = String(api?.status || state?.status || '');
        if (status !== 'Correction Required' && status !== 'Returned for Correction') return null;
        const versions = Array.isArray(api?.versions) ? (api!.versions as Array<Record<string, unknown>>) : state?.versions || [];
        const lastVersion = versions.length ? versions[versions.length - 1] : null;
        return {
          evaluation: ev,
          documentType: 'Feedback Form',
          correctionReason: String(
            api?.reviewComments
            || (lastVersion && typeof lastVersion === 'object' ? (lastVersion as { reviewComments?: string }).reviewComments : '')
            || state?.versions?.[state.versions.length - 1]?.reviewComments
            || 'Correction required'
          ),
          returnedAt: String(api?.reviewedAt || api?.updatedAt || state?.versions?.[state.versions.length - 1]?.reviewedAt || ''),
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }, [interviewedCandidates, getFeedbackApiRecord, feedbacks]);

  const submittedFeedbackCandidates = useMemo(
    () =>
      interviewedCandidates.filter((ev) => {
        const api = getFeedbackApiRecord(ev.id);
        const fb = feedbacks.find((f) => f.evaluationId === ev.id);
        const status = String(api?.status || fb?.status || '');
        if (!status || status === 'Draft') return false;
        return status !== 'Correction Required' && status !== 'Returned for Correction';
      }),
    [interviewedCandidates, feedbacks, getFeedbackApiRecord]
  );

  const pendingFeedbackCandidates = useMemo(
    () =>
      interviewedCandidates.filter((ev) => {
        const api = getFeedbackApiRecord(ev.id);
        const fb = feedbacks.find((f) => f.evaluationId === ev.id);
        const status = String(api?.status || fb?.status || '');
        return !status || status === 'Draft';
      }),
    [interviewedCandidates, feedbacks, getFeedbackApiRecord]
  );

  const activeFeedbackCandidates =
    fbTab === 'submitted'
      ? submittedFeedbackCandidates
      : fbTab === 'needsCorrection'
        ? needsCorrectionFeedbackRows.map((row) => row.evaluation)
        : pendingFeedbackCandidates;

  const paginatedCandidates = useMemo(
    () => activeFeedbackCandidates.slice(fbPage * fbRowsPerPage, fbPage * fbRowsPerPage + fbRowsPerPage),
    [activeFeedbackCandidates, fbPage, fbRowsPerPage]
  );

  useEffect(() => {
    const paramId = searchParams.get('evalId');
    if (paramId && appliedParamRef.current !== paramId && eligibleEvaluations.some((e) => e.id === paramId)) {
      appliedParamRef.current = paramId;
      setSelectedEvalId(paramId);
      setFormOpen(true);
    }
  }, [searchParams, eligibleEvaluations]);

  const handleSelectEvaluation = (id: string, openDialog = false) => {
    setSelectedEvalId(id);
    if (searchParams.get('evalId') || searchParams.get('mode')) {
      if (adminBlankMode) {
        setSearchParams({ evalId: id, mode: 'admin-blank' }, { replace: true });
      } else {
        setSearchParams({}, { replace: true });
      }
    }
    if (openDialog) {
      setFormOpen(true);
    }
  };

  const handleOpenNewFeedback = () => {
    setFormError('');
    const firstPending =
      eligibleEvaluations.find((ev) => !feedbacks.some((f) => f.evaluationId === ev.id && f.status !== 'Draft')) ||
      eligibleEvaluations[0];
    if (firstPending) {
      setSelectedEvalId(firstPending.id);
    }
    setFormOpen(true);
  };
  const selectedEval = evaluations.find((e) => e.id === selectedEvalId);
  const existingFbFromState = feedbacks.find((f) => f.evaluationId === selectedEvalId);
  const existingFbFromApi = adminBackendFeedback.find(
    (feedback) =>
      String(feedback.interviewId || feedback.evaluationId || '') === selectedEvalId &&
      String(feedback.submissionSource || 'EVALUATOR') !== 'ADMIN'
  );
  const apiStatus = existingFbFromApi ? String(existingFbFromApi.status || '') : '';
  const apiReviewComments = existingFbFromApi
    ? String(
        existingFbFromApi.reviewComments ||
          (Array.isArray(existingFbFromApi.versions)
            ? (existingFbFromApi.versions as Array<Record<string, unknown>>)[
                (existingFbFromApi.versions as Array<Record<string, unknown>>).length - 1
              ]?.reviewComments
            : '') ||
          ''
      )
    : '';
  const existingFb = existingFbFromState
    ? {
        ...existingFbFromState,
        ...(apiStatus
          ? {
              status: (apiStatus as typeof existingFbFromState.status),
              isLocked: apiStatus === 'Approved' || apiStatus === 'Forwarded to Recruiter',
            }
          : {}),
        versions:
          apiReviewComments && existingFbFromState.versions.length
            ? existingFbFromState.versions.map((version, index) =>
                index === existingFbFromState.versions.length - 1
                  ? { ...version, reviewComments: apiReviewComments || version.reviewComments }
                  : version
              )
            : existingFbFromState.versions,
      }
    : existingFbFromApi
      ? ({
          id: String(existingFbFromApi.id || `FDB-${selectedEvalId}`),
          evaluationId: selectedEvalId,
          candidateId: String(existingFbFromApi.candidateId || ''),
          candidateName: String(existingFbFromApi.candidateName || ''),
          clientName: String(existingFbFromApi.clientName || ''),
          appliedPosition: String(existingFbFromApi.appliedPosition || ''),
          evaluatorId: String(existingFbFromApi.evaluatorId || ''),
          evaluatorName: String(existingFbFromApi.evaluatorName || ''),
          interviewDate: existingFbFromApi.interviewDate ? String(existingFbFromApi.interviewDate) : null,
          durationMins: Number(existingFbFromApi.durationMins || 60),
          interviewStatus: String(existingFbFromApi.interviewStatus || ''),
          incompleteReason: null,
          incompleteRemarks: null,
          status: (apiStatus || 'Correction Required') as 'Correction Required',
          currentVersion: Number(existingFbFromApi.currentVersion || 1),
          isLocked: false,
          versions: [
            {
              version: 1,
              submittedAt: String(existingFbFromApi.submittedAt || new Date().toISOString()),
              submittedBy: String(existingFbFromApi.submittedBy || existingFbFromApi.evaluatorName || 'Evaluator'),
              ratings: {
                technicalSkills: 0,
                problemSolving: 0,
                communication: 0,
                relevantExperience: 0,
                technicalKnowledge: 0,
              },
              overallRating: Number(existingFbFromApi.overallRating || 0),
              recommendation: String(existingFbFromApi.recommendation || 'Recommended') as RecommendationOption,
              strengths: String(existingFbFromApi.strengths || ''),
              areasOfImprovement: String(existingFbFromApi.areasOfImprovement || ''),
              additionalComments: String(existingFbFromApi.additionalComments || ''),
              reviewAction: 'Returned for Correction' as const,
              reviewerName: String(existingFbFromApi.reviewedBy || 'Technical Evaluator Admin'),
              reviewedAt: String(existingFbFromApi.reviewedAt || ''),
              reviewComments: apiReviewComments,
            },
          ],
        } as NonNullable<typeof existingFbFromState>)
      : undefined;
  const adminOwnFeedback = adminBackendFeedback.find(
    (feedback) =>
      feedback.interviewId === selectedEvalId &&
      String(feedback.submissionSource || '') === 'ADMIN'
  );
  const backendDraft =
    adminOwnFeedback?.status === 'Draft'
      ? adminOwnFeedback
      : adminBackendFeedback.find(
          (feedback) =>
            feedback.interviewId === selectedEvalId &&
            feedback.status === 'Draft' &&
            (!adminBlankMode || String(feedback.submissionSource || '') === 'ADMIN')
        );
  const isLocked = adminBlankMode
    ? Boolean(adminOwnFeedback && (adminOwnFeedback.isLocked || adminOwnFeedback.status === 'Approved'))
    : Boolean(existingFb?.isLocked);
  const isViewOnly = Boolean(
    isLocked ||
      (existingFb &&
        ![
'Draft', 'Correction Required', 'Additional Information Requested'
].includes(existingFb.status))
  );

  const [technicalSkills, setTechnicalSkills] = useState<number | null>(adminBlankMode ? null : 4);
  const [problemSolving, setProblemSolving] = useState<number | null>(adminBlankMode ? null : 4);
  const [communication, setCommunication] = useState<number | null>(adminBlankMode ? null : 4);
  const [relevantExperience, setRelevantExperience] = useState<number | null>(adminBlankMode ? null : 4);
  const [technicalKnowledge, setTechnicalKnowledge] = useState<number | null>(adminBlankMode ? null : 4);
  const [recommendation, setRecommendation] = useState<RecommendationOption | ''>(adminBlankMode ? '' : 'Recommended');
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const resetBlankFeedbackForm = () => {
    setTechnicalSkills(null);
    setProblemSolving(null);
    setCommunication(null);
    setRelevantExperience(null);
    setTechnicalKnowledge(null);
    setRecommendation('');
    setStrengths('');
    setAreasOfImprovement('');
    setAdditionalComments('');
  };

  useEffect(() => {
    if (adminBlankMode) {
      // Never prefill another person's submitted feedback into Admin's blank form.
      if (backendDraft) {
        const ratings = Array.isArray(backendDraft.ratings)
          ? (backendDraft.ratings as Array<{ skillName: string; rating: number }>)
          : [];
        const findRating = (name: string) => ratings.find((rating) => rating.skillName === name)?.rating ?? null;
        setTechnicalSkills(findRating('Technical Skills'));
        setProblemSolving(findRating('Problem-Solving Skills'));
        setCommunication(findRating('Communication Skills'));
        setRelevantExperience(findRating('Relevant Experience'));
        setTechnicalKnowledge(findRating('Technical Knowledge'));
        setRecommendation(String(backendDraft.recommendation || '') as RecommendationOption | '');
        setStrengths(String(backendDraft.strengths || ''));
        setAreasOfImprovement(String(backendDraft.areasOfImprovement || ''));
        setAdditionalComments(String(backendDraft.additionalComments || ''));
      } else {
        resetBlankFeedbackForm();
      }
      return;
    }

    if (existingFb && existingFb.versions.length > 0) {
      const latest = existingFb.versions[existingFb.versions.length - 1];
      setTechnicalSkills(latest.ratings.technicalSkills);
      setProblemSolving(latest.ratings.problemSolving);
      setCommunication(latest.ratings.communication);
      setRelevantExperience(latest.ratings.relevantExperience);
      setTechnicalKnowledge(latest.ratings.technicalKnowledge);
      setRecommendation(latest.recommendation);
      setStrengths(latest.strengths);
      setAreasOfImprovement(latest.areasOfImprovement);
      setAdditionalComments(latest.additionalComments);
    } else if (backendDraft) {
      const ratings = Array.isArray(backendDraft.ratings) ? backendDraft.ratings as Array<{ skillName: string; rating: number }> : [];
      const findRating = (name: string) => ratings.find((rating) => rating.skillName === name)?.rating || 4;
      setTechnicalSkills(findRating('Technical Skills'));
      setProblemSolving(findRating('Problem-Solving Skills'));
      setCommunication(findRating('Communication Skills'));
      setRelevantExperience(findRating('Relevant Experience'));
      setTechnicalKnowledge(findRating('Technical Knowledge'));
      setRecommendation(String(backendDraft.recommendation || 'Recommended') as RecommendationOption);
      setStrengths(String(backendDraft.strengths || ''));
      setAreasOfImprovement(String(backendDraft.areasOfImprovement || ''));
      setAdditionalComments(String(backendDraft.additionalComments || ''));
    } else {
      setTechnicalSkills(4);
      setProblemSolving(4);
      setCommunication(4);
      setRelevantExperience(4);
      setTechnicalKnowledge(4);
      setRecommendation('Recommended');
      setStrengths('');
      setAreasOfImprovement('');
      setAdditionalComments('');
    }
  }, [selectedEvalId, existingFb, backendDraft, adminBlankMode]);

  const ratingValues = [technicalSkills, problemSolving, communication, relevantExperience, technicalKnowledge];
  const filledRatings = ratingValues.filter((value): value is number => typeof value === 'number' && value > 0);
  const overallRating = filledRatings.length
    ? Number((filledRatings.reduce((sum, value) => sum + value, 0) / filledRatings.length).toFixed(1))
    : 0;

  const buildPayload = () => ({
    ratings: {
      technicalSkills: technicalSkills || 0,
      problemSolving: problemSolving || 0,
      communication: communication || 0,
      relevantExperience: relevantExperience || 0,
      technicalKnowledge: technicalKnowledge || 0,
    },
    overallRating,
    recommendation: (recommendation || 'Recommended') as RecommendationOption,
    strengths: strengths.trim(),
    areasOfImprovement: areasOfImprovement.trim(),
    additionalComments: additionalComments.trim(),
  });

  const requireCompleteRatings = () => {
    if (
      technicalSkills == null ||
      problemSolving == null ||
      communication == null ||
      relevantExperience == null ||
      technicalKnowledge == null ||
      !recommendation
    ) {
      setFormError('Please fill all competency ratings and a recommendation before continuing.');
      return false;
    }
    return true;
  };

  const handleSaveDraft = async () => {
    if (!selectedEval || isLocked) return;
    if (!requireCompleteRatings()) return;
    if (isTechEvaluatorAdmin) {
      try {
        const payload = buildPayload();
        await feedbackApi.saveDraft(selectedEval.id, {
          ratings: [
            { skillName: 'Technical Skills', rating: Number(technicalSkills) },
            { skillName: 'Problem-Solving Skills', rating: Number(problemSolving) },
            { skillName: 'Communication Skills', rating: Number(communication) },
            { skillName: 'Relevant Experience', rating: Number(relevantExperience) },
            { skillName: 'Technical Knowledge', rating: Number(technicalKnowledge) },
          ],
          overallRating,
          recommendation: String(recommendation),
          strengths: payload.strengths,
          areasOfImprovement: payload.areasOfImprovement,
          additionalComments: payload.additionalComments,
        });
        const refreshed = await feedbackApi.list();
        setAdminBackendFeedback(refreshed.feedback || []);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to save feedback draft', 'error');
        return;
      }
    }
    if (!adminBlankMode) {
      saveFeedback(selectedEval.id, buildPayload(), true);
    }
    showToast('Feedback saved as draft', 'info');
  };

  const handleCancelFeedback = () => {
    setFormError('');
    if (adminBlankMode) {
      resetBlankFeedbackForm();
    } else if (existingFb && existingFb.versions.length > 0) {
      const latest = existingFb.versions[existingFb.versions.length - 1];
      setTechnicalSkills(latest.ratings.technicalSkills);
      setProblemSolving(latest.ratings.problemSolving);
      setCommunication(latest.ratings.communication);
      setRelevantExperience(latest.ratings.relevantExperience);
      setTechnicalKnowledge(latest.ratings.technicalKnowledge);
      setRecommendation(latest.recommendation);
      setStrengths(latest.strengths);
      setAreasOfImprovement(latest.areasOfImprovement);
      setAdditionalComments(latest.additionalComments);
    } else {
      setTechnicalSkills(4);
      setProblemSolving(4);
      setCommunication(4);
      setRelevantExperience(4);
      setTechnicalKnowledge(4);
      setRecommendation('Recommended');
      setStrengths('');
      setAreasOfImprovement('');
      setAdditionalComments('');
    }
    setFormOpen(false);
    showToast('Cancelled — unsaved feedback changes discarded', 'info');
  };

  const handleOpenSubmitConfirm = () => {
    setFormError('');
    if (!requireCompleteRatings()) return;
    if (!strengths.trim() || !areasOfImprovement.trim()) {
      setFormError('Please provide both Strengths and Areas of Improvement before submitting.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleFinalSubmit = async () => {
    if (!selectedEval || isLocked) return;
    if (!requireCompleteRatings()) return;
    setSubmitting(true);
    try {
      const wasCorrection =
        String(existingFb?.status || '') === 'Correction Required'
        || String(existingFb?.status || '') === 'Returned for Correction'
        || apiStatus === 'Correction Required'
        || apiStatus === 'Returned for Correction';
      await feedbackApi.submit(selectedEval.id, {
        ...(isTechEvaluatorAdmin
          ? {
              submissionSource: 'ADMIN',
              submittedBy: currentUser?.name || 'Technical Evaluator Admin',
              evaluatorId: currentUser?.evaluatorId || 'EV-ADMIN',
              evaluatorName: currentUser?.name || 'Technical Evaluator Admin',
            }
          : { submissionSource: 'EVALUATOR' }),
        overallRating,
        recommendation: String(recommendation),
        strengths: strengths.trim(),
        areasOfImprovement: areasOfImprovement.trim(),
        additionalComments: additionalComments.trim(),
        conclusion: String(recommendation),
        ratings: [
          { skillName: 'Technical Skills', rating: Number(technicalSkills), remarks: '' },
          { skillName: 'Problem-Solving Skills', rating: Number(problemSolving), remarks: '' },
          { skillName: 'Communication Skills', rating: Number(communication), remarks: '' },
          { skillName: 'Relevant Experience', rating: Number(relevantExperience), remarks: '' },
          { skillName: 'Technical Knowledge', rating: Number(technicalKnowledge), remarks: '' },
        ],
      });
      const refreshed = await feedbackApi.list();
      setAdminBackendFeedback(refreshed.feedback || []);
      if (!adminBlankMode) {
        saveFeedback(selectedEval.id, buildPayload(), false);
      }
      setConfirmOpen(false);
      setFormOpen(false);
      showToast(
        isTechEvaluatorAdmin
          ? `Admin feedback submitted for ${selectedEval.candidateName} — available in Evaluator Feedback`
          : wasCorrection
            ? `Corrected feedback resubmitted to Technical Evaluator Admin for ${selectedEval.candidateName}`
            : `Feedback submitted to Tech Evaluator Admin for ${selectedEval.candidateName}`,
        'success'
      );
      if (wasCorrection) {
        setFbTab('submitted');
      } else {
        navigate(isTechEvaluatorAdmin ? '/feedback-review' : '/my-evaluations');
      }
    } catch (err) {
      setConfirmOpen(false);
      showToast(err instanceof Error ? err.message : 'Failed to submit feedback', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const ratingRows = [
    { label: 'Technical Skills Rating', val: technicalSkills, setter: setTechnicalSkills },
    { label: 'Problem-Solving Ability', val: problemSolving, setter: setProblemSolving },
    { label: 'Communication Skills', val: communication, setter: setCommunication },
    { label: 'Relevant Experience', val: relevantExperience, setter: setRelevantExperience },
    { label: 'Technical Knowledge', val: technicalKnowledge, setter: setTechnicalKnowledge },
  ];

  if (adminBlankMode) {
    return null;
  }

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {adminBlankMode ? 'Evaluator Feedback Form' : 'Structured Evaluation Feedback'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {adminBlankMode
              ? 'Blank editable feedback form for Admin. Candidate and interview details are prefilled; ratings and comments start empty.'
              : 'View feedback records across all interviewed candidates, score competencies, and submit recommendations'}
          </Typography>
        </Box>
        {currentUser?.role === UserRole.EVALUATOR && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleOpenNewFeedback}
            disabled={eligibleEvaluations.length === 0}
          >
            Add New Feedback
          </Button>
        )}
      </Box>

      {adminBlankMode && (
        <Alert severity="info" sx={{ mb: 2.5, borderRadius: '8px', maxWidth: 920 }}>
          This is a fresh Admin feedback submission. Existing evaluator feedback is not loaded into this form.
        </Alert>
      )}

      <Paper sx={{ mb: 2.5, px: 1, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Tabs
          value={fbTab}
          onChange={(_, v) => {
            setFbTab(v);
            setFbPage(0);
          }}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab value="pending" label={`Pending (${pendingFeedbackCandidates.length})`} />
          <Tab value="submitted" label={`Submitted (${submittedFeedbackCandidates.length})`} />
          {!isTechEvaluatorAdmin && (
            <Tab value="needsCorrection" label={`Needs Correction (${needsCorrectionFeedbackRows.length})`} />
          )}
        </Tabs>
      </Paper>

      {/* Interviewed Candidates Feedback Summary */}
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Interviewed Candidates —{' '}
          {fbTab === 'submitted' ? 'Submitted' : fbTab === 'needsCorrection' ? 'Needs Correction' : 'Pending'} Feedbacks (
          {fbTab === 'needsCorrection' ? needsCorrectionFeedbackRows.length : activeFeedbackCandidates.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.75 }}>
          {fbTab === 'needsCorrection'
            ? 'Correct the returned feedback form using the admin reason, then resubmit to Technical Evaluator Admin.'
            : 'Click any interviewed candidate below to view or submit their feedback'}
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                {fbTab === 'needsCorrection' ? (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>Returned Document</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Correction Reason</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Return Date</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Interview Date</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Feedback Status</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Rating &amp; Recommendation</TableCell>
                  </>
                )}
                <TableCell sx={{ fontWeight: 700 }} align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {fbTab === 'needsCorrection' ? (
                needsCorrectionFeedbackRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                      No feedback forms need correction right now.
                    </TableCell>
                  </TableRow>
                ) : (
                  needsCorrectionFeedbackRows
                    .slice(fbPage * fbRowsPerPage, fbPage * fbRowsPerPage + fbRowsPerPage)
                    .map((row) => {
                      const ev = row.evaluation;
                      const isSelected = ev.id === selectedEvalId;
                      return (
                        <TableRow
                          key={ev.id}
                          hover
                          selected={isSelected}
                          onClick={() => handleSelectEvaluation(ev.id, true)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                            <Typography variant="caption" color="text.secondary">{ev.appliedPosition}</Typography>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status="Feedback Form" />
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{row.correctionReason}</Typography>
                          </TableCell>
                          <TableCell className="font-mono-tabular">
                            {row.returnedAt ? formatDateTime(row.returnedAt) : '—'}
                          </TableCell>
                          <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="small"
                              variant="contained"
                              color="warning"
                              onClick={() => handleSelectEvaluation(ev.id, true)}
                            >
                              Correct &amp; Resubmit
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                )
              ) : paginatedCandidates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    {fbTab === 'submitted' ? 'No submitted feedbacks yet.' : 'No pending feedbacks right now.'}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCandidates.map((ev) => {
                  const api = getFeedbackApiRecord(ev.id);
                  const fb = feedbacks.find((f) => f.evaluationId === ev.id);
                  const status = String(api?.status || fb?.status || '');
                  const latestVer = fb && fb.versions.length > 0 ? fb.versions[fb.versions.length - 1] : null;
                  const isSelected = ev.id === selectedEvalId;
                  return (
                    <TableRow
                      key={ev.id}
                      hover
                      selected={isSelected}
                      onClick={() => handleSelectEvaluation(ev.id, true)}
                      sx={{ cursor: 'pointer' }}
                    >
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{ev.candidateName}</Typography>
                        <Typography variant="caption" color="text.secondary">{ev.appliedPosition}</Typography>
                      </TableCell>
                      <TableCell><ClientName name={ev.clientName} /></TableCell>
                      <TableCell className="font-mono-tabular">
                        {formatDateOnly(ev.scheduledStart || ev.requestedAt)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={
                            status === 'Feedback Submitted' || status === 'Submitted'
                              ? 'Submitted'
                              : status || 'Awaiting Feedback'
                          }
                        />
                      </TableCell>
                      <TableCell>
                        {latestVer ? (
                          <Box>
                            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>
                              {latestVer.overallRating} / 5.0
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {latestVer.recommendation}
                            </Typography>
                          </Box>
                        ) : (
                          <Typography variant="caption" color="text.secondary">Not submitted</Typography>
                        )}
                      </TableCell>
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="small"
                          variant={isSelected ? 'contained' : 'outlined'}
                          onClick={() => handleSelectEvaluation(ev.id, true)}
                        >
                          {fb || api ? 'View' : 'Fill Feedback'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={fbTab === 'needsCorrection' ? needsCorrectionFeedbackRows.length : activeFeedbackCandidates.length}
          page={fbPage}
          onPageChange={(_, newPage) => setFbPage(newPage)}
          rowsPerPage={fbRowsPerPage}
          onRowsPerPageChange={(e) => {
            setFbRowsPerPage(parseInt(e.target.value, 10));
            setFbPage(0);
          }}
          rowsPerPageOptions={[10, 25, 50]}
        />
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <span>{selectedEval ? `${isViewOnly ? 'View Feedback' : 'Evaluation Feedback'} — ${selectedEval.candidateName}` : 'Add New Feedback'}</span>
          <IconButton size="small" aria-label="Close" onClick={() => setFormOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers ref={formRef} sx={{ pt: 2.5 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <Autocomplete
            size="small"
            options={eligibleEvaluations}
            value={selectedEval || null}
            onChange={(_, val) => {
              if (val) handleSelectEvaluation(val.id, false);
            }}
            getOptionLabel={(ev) => `${ev.id} — ${ev.candidateName} (${ev.clientName})`}
            isOptionEqualToValue={(option, value) => option.id === value.id}
            renderOption={(props, ev) => (
              <Box component="li" {...props}>
                {ev.id} — {ev.candidateName} (<ClientName name={ev.clientName} />)
              </Box>
            )}
            filterOptions={(options, { inputValue }) => {
              const q = inputValue.trim().toLowerCase();
              if (!q) return options;
              return options.filter(
                (o) =>
                  o.candidateName.toLowerCase().includes(q) ||
                  o.id.toLowerCase().includes(q) ||
                  o.clientName.toLowerCase().includes(q) ||
                  o.appliedPosition.toLowerCase().includes(q)
              );
            }}
            disableClearable={Boolean(selectedEval)}
            disabled={eligibleEvaluations.length === 0}
            sx={{ minWidth: { xs: '100%', sm: 420 } }}
            renderInput={(params) => (
              <TextField {...params} label="Search / Select Evaluation Record" placeholder="Type candidate name or ID..." />
            )}
          />

          {selectedEval && (
            <StatusBadge
              status={
                existingFb?.status === 'Feedback Submitted'
                  ? 'Submitted'
                  : existingFb?.status || selectedEval.status
              }
              size="md"
            />
          )}
        </Box>

        {isLocked && (
          <Alert severity="success" icon={<CheckCircleOutlineIcon fontSize="small" />} sx={{ mb: 2.5 }}>
            This feedback has been approved and locked. Direct editing is disabled to preserve audit traceability.
          </Alert>
        )}

        {!isLocked && isViewOnly && (
          <Alert severity="info" sx={{ mb: 2.5 }}>
            This feedback has been submitted to Tech Evaluator Admin (view only). Editing is only re-enabled if corrections are requested.
          </Alert>
        )}

        {existingFb?.status === 'Correction Required' && (
          <Alert severity="warning" sx={{ mb: 2.5 }}>
            Reviewer requested corrections:{' '}
            <strong>
              {existingFb.versions[existingFb.versions.length - 1]?.reviewComments || 'Please expand technical notes.'}
            </strong>
          </Alert>
        )}

        {formError && (
          <Alert severity="error" sx={{ mb: 2.5 }}>
            {formError}
          </Alert>
        )}

        <Divider sx={{ my: 2 }} />

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
          Competency Rubric Ratings
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, mb: 3 }}>
          {ratingRows.map((row) => (
            <Box
              key={row.label}
              sx={{
                p: 1.75,
                borderRadius: '8px',
                border: '1px solid var(--color-border-subtle)',
                backgroundColor: 'var(--color-bg-subtle)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.label}</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Rating
                  value={row.val}
                  precision={0.5}
                  readOnly={isViewOnly}
                  onChange={(_, v) => v !== null && row.setter(v)}
                  sx={{ '& .MuiRating-iconFilled': { color: 'var(--color-primary)' } }}
                />
                <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700, minWidth: 26 }}>
                  {row.val == null ? '—' : row.val.toFixed(1)}
                </Typography>
              </Box>
            </Box>
          ))}

          <Box
            sx={{
              p: 1.75,
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              background: 'var(--color-primary-soft-bg)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Calculated Overall Rating
            </Typography>
            <Typography variant="h6" className="tabular-nums" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
              {overallRating} / 5.0
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
          <TextField
            select
            label="Final Recommendation"
            value={recommendation}
            onChange={(e) => setRecommendation(e.target.value as RecommendationOption | '')}
            slotProps={{ select: { displayEmpty: true, readOnly: isViewOnly } }}
            sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
          >
            {adminBlankMode && <MenuItem value="">Select recommendation</MenuItem>}
            <MenuItem value="Recommended">Recommended</MenuItem>
            <MenuItem value="Recommended with Conditions">Recommended with Conditions</MenuItem>
            <MenuItem value="Not Recommended">Not Recommended</MenuItem>
          </TextField>

          <TextField
            label="Strengths"
            multiline
            minRows={3}
            slotProps={{ input: { readOnly: isViewOnly } }}
            sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
            required
            placeholder="Describe core technical strengths, architecture decisions, and coding quality..."
            value={strengths}
            onChange={(e) => setStrengths(e.target.value)}
          />

          <TextField
            label="Areas of Improvement"
            multiline
            minRows={3}
            slotProps={{ input: { readOnly: isViewOnly } }}
            sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
            required
            placeholder="Highlight gaps, edge cases missed, or topics requiring ramp-up..."
            value={areasOfImprovement}
            onChange={(e) => setAreasOfImprovement(e.target.value)}
          />

          <TextField
            label="Additional Comments"
            multiline
            minRows={2}
            slotProps={{ input: { readOnly: isViewOnly } }}
            sx={{ '& .MuiInputBase-input, & .MuiInputLabel-root': { color: 'var(--color-text-primary)' } }}
            placeholder="Optional context for recruiter or client hiring panel..."
            value={additionalComments}
            onChange={(e) => setAdditionalComments(e.target.value)}
          />
        </Box>

        {!isViewOnly ? (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 3 }}>
            <Button variant="text" onClick={handleCancelFeedback}>
              Cancel
            </Button>
            <Button variant="outlined" onClick={handleSaveDraft}>
              Save as Draft
            </Button>
            <Button variant="contained" disabled={submitting} onClick={handleOpenSubmitConfirm}>
              Submit Feedback
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
            <Button variant="outlined" onClick={() => setFormOpen(false)}>
              Close
            </Button>
          </Box>
        )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Final Feedback Submission"
        description={`Submit feedback for ${selectedEval?.candidateName} with recommendation "${recommendation}" (${overallRating}/5.0)? It will enter reviewer approval.`}
        confirmLabel={submitting ? 'Submitting...' : 'Submit Feedback'}
        onConfirm={() => void handleFinalSubmit()}
        onCancel={() => {
          if (!submitting) setConfirmOpen(false);
        }}
      />
    </PageTransition>
  );
};

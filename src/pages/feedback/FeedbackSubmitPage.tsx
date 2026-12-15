import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  Rating,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
<<<<<<< Updated upstream
import { feedbackApi, interviewsApi } from '../../services/apiClient';
=======
import { interviewsApi } from '../../services/apiClient';
>>>>>>> Stashed changes
import { RecommendationOption, UserRole } from '../../types';
import { formatDateOnly } from '../../utils/formatters';

export const FeedbackSubmitPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { evaluations, evaluators, feedbacks, saveFeedback, syncBackendInterviews } = useAppState();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (currentUser?.role !== UserRole.EVALUATOR) return;
    interviewsApi
      .list()
      .then((res) => syncBackendInterviews(res.interviews))
      .catch(() => {});
  }, [currentUser?.role, syncBackendInterviews]);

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
  const appliedParamRef = useRef<string | null>(null);
  const [fbPage, setFbPage] = useState(0);
  const [fbRowsPerPage, setFbRowsPerPage] = useState(10);

  const paginatedCandidates = useMemo(
    () => interviewedCandidates.slice(fbPage * fbRowsPerPage, fbPage * fbRowsPerPage + fbRowsPerPage),
    [interviewedCandidates, fbPage, fbRowsPerPage]
  );

  useEffect(() => {
    const paramId = searchParams.get('evalId');
    if (paramId && appliedParamRef.current !== paramId && eligibleEvaluations.some((e) => e.id === paramId)) {
      appliedParamRef.current = paramId;
      setSelectedEvalId(paramId);
    }
  }, [searchParams, eligibleEvaluations]);

  const handleSelectEvaluation = (id: string, shouldScroll = false) => {
    setSelectedEvalId(id);
    if (searchParams.get('evalId')) {
      setSearchParams({}, { replace: true });
    }
    if (shouldScroll) {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  const selectedEval = evaluations.find((e) => e.id === selectedEvalId);
  const existingFb = feedbacks.find((f) => f.evaluationId === selectedEvalId);
  const isLocked = Boolean(existingFb?.isLocked);
  const isViewOnly = Boolean(
    isLocked ||
      (existingFb &&
        !['Draft', 'Correction Required', 'Additional Information Requested'].includes(existingFb.status))
  );

  const [technicalSkills, setTechnicalSkills] = useState<number>(4);
  const [problemSolving, setProblemSolving] = useState<number>(4);
  const [communication, setCommunication] = useState<number>(4);
  const [relevantExperience, setRelevantExperience] = useState<number>(4);
  const [technicalKnowledge, setTechnicalKnowledge] = useState<number>(4);
  const [recommendation, setRecommendation] = useState<RecommendationOption>('Recommended');
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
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
  }, [selectedEvalId, existingFb]);

  const overallRating = Number(
    (
      (technicalSkills + problemSolving + communication + relevantExperience + technicalKnowledge) /
      5
    ).toFixed(1)
  );

  const buildPayload = () => ({
    ratings: {
      technicalSkills,
      problemSolving,
      communication,
      relevantExperience,
      technicalKnowledge,
    },
    overallRating,
    recommendation,
    strengths: strengths.trim(),
    areasOfImprovement: areasOfImprovement.trim(),
    additionalComments: additionalComments.trim(),
  });

  const handleSaveDraft = () => {
    if (!selectedEval || isLocked) return;
    saveFeedback(selectedEval.id, buildPayload(), true);
    showToast('Feedback saved as draft', 'info');
  };

  const handleCancelFeedback = () => {
    setFormError('');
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Cancelled — unsaved feedback changes discarded', 'info');
  };

  const handleOpenSubmitConfirm = () => {
    setFormError('');
    if (!strengths.trim() || !areasOfImprovement.trim()) {
      setFormError('Please provide both Strengths and Areas of Improvement before submitting.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleFinalSubmit = async () => {
    if (!selectedEval || isLocked) return;
    setSubmitting(true);
    try {
      await feedbackApi.submit(selectedEval.id, {
        overallRating,
        recommendation,
        strengths: strengths.trim(),
        areasOfImprovement: areasOfImprovement.trim(),
        additionalComments: additionalComments.trim(),
        conclusion: recommendation,
        ratings: [
          { skillName: 'Technical Skills', rating: technicalSkills, remarks: '' },
          { skillName: 'Problem-Solving Ability', rating: problemSolving, remarks: '' },
          { skillName: 'Communication Skills', rating: communication, remarks: '' },
          { skillName: 'Relevant Experience', rating: relevantExperience, remarks: '' },
          { skillName: 'Technical Knowledge', rating: technicalKnowledge, remarks: '' },
        ],
      });
      saveFeedback(selectedEval.id, buildPayload(), false);
      setConfirmOpen(false);
      showToast(`Feedback submitted to Tech Evaluator Admin for ${selectedEval.candidateName}`, 'success');
      navigate('/my-evaluations');
    } catch (err) {
      setConfirmOpen(false);
      showToast(err instanceof Error ? err.message : 'Failed to submit feedback to backend', 'error');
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

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Structured Evaluation Feedback
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          View feedback records across all interviewed candidates, score competencies, and submit recommendations
        </Typography>
      </Box>

      {/* All Interviewed Candidates Feedback Summary */}
<<<<<<< Updated upstream
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
=======
      <Paper sx={{ p: 2.5, mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', maxWidth: 920 }}>
>>>>>>> Stashed changes
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          Interviewed Candidates — Feedbacks ({interviewedCandidates.length})
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.75 }}>
          Click any interviewed candidate below to view or submit their feedback
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Interview Date</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Feedback Status</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Rating &amp; Recommendation</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paginatedCandidates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    No interviewed candidates recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCandidates.map((ev) => {
                  const fb = feedbacks.find((f) => f.evaluationId === ev.id);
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
                      <TableCell>{ev.clientName}</TableCell>
                      <TableCell className="font-mono-tabular">
                        {formatDateOnly(ev.scheduledStart || ev.requestedAt)}
                      </TableCell>
                      <TableCell>
<<<<<<< Updated upstream
                        <StatusBadge
                          status={
                            fb?.status === 'Feedback Submitted'
                              ? 'Submitted'
                              : fb?.status || 'Awaiting Feedback'
                          }
                        />
=======
                        <StatusBadge status={fb?.status || 'Awaiting Feedback'} />
>>>>>>> Stashed changes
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
<<<<<<< Updated upstream
                          {fb ? 'View' : 'Fill Feedback'}
=======
                          {fb ? 'View / Edit' : 'Fill Feedback'}
>>>>>>> Stashed changes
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
          count={interviewedCandidates.length}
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
<<<<<<< Updated upstream
=======

      <Paper ref={formRef} sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px', maxWidth: 920 }}>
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
>>>>>>> Stashed changes

      <Paper ref={formRef} sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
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
                  disabled={isViewOnly}
                  onChange={(_, v) => v !== null && row.setter(v)}
                  sx={{ '& .MuiRating-iconFilled': { color: 'var(--color-primary)' } }}
                />
                <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700, minWidth: 26 }}>
                  {row.val.toFixed(1)}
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
            disabled={isViewOnly}
            onChange={(e) => setRecommendation(e.target.value as RecommendationOption)}
          >
            <MenuItem value="Recommended">Recommended</MenuItem>
            <MenuItem value="Recommended with Conditions">Recommended with Conditions</MenuItem>
            <MenuItem value="Not Recommended">Not Recommended</MenuItem>
          </TextField>

          <TextField
            label="Strengths"
            multiline
            minRows={3}
            disabled={isViewOnly}
            required
            placeholder="Describe core technical strengths, architecture decisions, and coding quality..."
            value={strengths}
            onChange={(e) => setStrengths(e.target.value)}
          />

          <TextField
            label="Areas of Improvement"
            multiline
            minRows={3}
            disabled={isViewOnly}
            required
            placeholder="Highlight gaps, edge cases missed, or topics requiring ramp-up..."
            value={areasOfImprovement}
            onChange={(e) => setAreasOfImprovement(e.target.value)}
          />

          <TextField
            label="Additional Comments"
            multiline
            minRows={2}
            disabled={isViewOnly}
            placeholder="Optional context for recruiter or client hiring panel..."
            value={additionalComments}
            onChange={(e) => setAdditionalComments(e.target.value)}
          />
        </Box>

        {!isViewOnly && (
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
        )}
      </Paper>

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

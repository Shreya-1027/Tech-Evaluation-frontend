import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  Rating,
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
import { RecommendationOption, UserRole } from '../../types';

export const FeedbackSubmitPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { evaluations, evaluators, feedbacks, saveFeedback } = useAppState();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const myEvaluator = evaluators.find((e) => e.userId === currentUser?.id);
  const eligibleEvaluations = useMemo(() => {
    return evaluations.filter((ev) => {
      if (currentUser?.role === UserRole.EVALUATOR && myEvaluator) {
        return ev.evaluatorId === myEvaluator.id;
      }
      return Boolean(ev.evaluatorId);
    });
  }, [evaluations, currentUser, myEvaluator]);

  const initialEvalId =
    searchParams.get('evalId') ||
    eligibleEvaluations.find((e) =>
      ['Awaiting Feedback', 'Scheduled', 'Correction Required'].includes(e.status)
    )?.id ||
    eligibleEvaluations[0]?.id ||
    '';

  const [selectedEvalId, setSelectedEvalId] = useState(initialEvalId);
  const selectedEval = evaluations.find((e) => e.id === selectedEvalId);
  const existingFb = feedbacks.find((f) => f.evaluationId === selectedEvalId);
  const isLocked = Boolean(existingFb?.isLocked);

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

  const handleOpenSubmitConfirm = () => {
    setFormError('');
    if (!strengths.trim() || !areasOfImprovement.trim()) {
      setFormError('Please provide both Strengths and Areas of Improvement before submitting.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleFinalSubmit = () => {
    if (!selectedEval || isLocked) return;
    saveFeedback(selectedEval.id, buildPayload(), false);
    setConfirmOpen(false);
    showToast(`Feedback submitted for ${selectedEval.candidateName}`, 'success');
    navigate('/my-evaluations');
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
          Score candidate competencies, record actionable qualitative observations, and submit final hiring recommendations
        </Typography>
      </Box>

      <Paper sx={{ p: 3, border: '1px solid var(--color-border)', borderRadius: '10px', maxWidth: 920 }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5 }}>
          <TextField
            select
            label="Select Evaluation Record"
            size="small"
            value={selectedEvalId}
            onChange={(e) => setSelectedEvalId(e.target.value)}
            sx={{ minWidth: { xs: '100%', sm: 380 } }}
          >
            {eligibleEvaluations.map((ev) => (
              <MenuItem key={ev.id} value={ev.id}>
                {ev.id} — {ev.candidateName} ({ev.status})
              </MenuItem>
            ))}
          </TextField>

          {selectedEval && <StatusBadge status={existingFb?.status || selectedEval.status} size="md" />}
        </Box>

        {isLocked && (
          <Alert severity="success" icon={<CheckCircleOutlineIcon fontSize="small" />} sx={{ mb: 2.5 }}>
            This feedback has been approved and locked. Direct editing is disabled to preserve audit traceability.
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
                  disabled={isLocked}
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
            disabled={isLocked}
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
            disabled={isLocked}
            required
            placeholder="Describe core technical strengths, architecture decisions, and coding quality..."
            value={strengths}
            onChange={(e) => setStrengths(e.target.value)}
          />

          <TextField
            label="Areas of Improvement"
            multiline
            minRows={3}
            disabled={isLocked}
            required
            placeholder="Highlight gaps, edge cases missed, or topics requiring ramp-up..."
            value={areasOfImprovement}
            onChange={(e) => setAreasOfImprovement(e.target.value)}
          />

          <TextField
            label="Additional Comments"
            multiline
            minRows={2}
            disabled={isLocked}
            placeholder="Optional context for recruiter or client hiring panel..."
            value={additionalComments}
            onChange={(e) => setAdditionalComments(e.target.value)}
          />
        </Box>

        {!isLocked && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 3 }}>
            <Button variant="outlined" onClick={handleSaveDraft}>
              Save as Draft
            </Button>
            <Button variant="contained" onClick={handleOpenSubmitConfirm}>
              Submit Feedback
            </Button>
          </Box>
        )}
      </Paper>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Final Feedback Submission"
        description={`Submit feedback for ${selectedEval?.candidateName} with recommendation "${recommendation}" (${overallRating}/5.0)? It will enter reviewer approval.`}
        confirmLabel="Submit Feedback"
        onConfirm={handleFinalSubmit}
        onCancel={() => setConfirmOpen(false)}
      />
    </PageTransition>
  );
};

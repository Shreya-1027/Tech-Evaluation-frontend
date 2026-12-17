import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Rating,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import { ClientName } from './ClientName';
import { ConfirmDialog } from './ConfirmDialog';
import { StatusBadge } from './StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { feedbackApi } from '../services/apiClient';
import {
  RecommendationOption,
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
} from '../types';
import {
  createDefaultEvaluationSheetRows,
  isEvaluationSheetComplete,
} from '../utils/evaluationSheet';
import { formatDateOnly, formatDateTime } from '../utils/formatters';
import { TechEvaluationSheetImageAttachments } from '../pages/evaluations/TechEvaluationSheetImageAttachments';

type FormTab = 'sheet' | 'feedback';

interface InterviewContext {
  interviewId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
  requiredSkills: string[];
  scheduledStart?: string | null;
  requestedAt?: string | null;
}

interface AdminInterviewEvaluationPanelProps {
  interview: InterviewContext;
  initialTab?: FormTab;
  /** When true, only the Feedback Form is shown (legacy Incomplete path). */
  feedbackOnly?: boolean;
  /** When true, only the Technical Evaluation Sheet is shown (Selected path — no Feedback Form). */
  sheetOnly?: boolean;
  incompleteReason?: string | null;
  /** Called after a non-draft submit. Parent can chain sheet → feedback. */
  onSubmitted?: (kind: 'sheet' | 'feedback') => void;
}

interface AdminSheetRecord {
  id: string;
  status: string;
  criteria: TechEvaluationSheetCriterion[];
  images: TechEvaluationSheetImage[];
  overallRating: number;
  finalRecommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  submittedAt?: string;
  submittedBy?: string;
  reportStatus?: string;
  forwardedAt?: string | null;
}

interface AdminFeedbackRecord {
  id: string;
  status: string;
  isLocked?: boolean;
  currentVersion?: number;
  overallRating?: number;
  recommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  submittedAt?: string | null;
  submittedBy?: string | null;
  forwardedAt?: string | null;
  ratings?: Array<{ skillName: string; rating: number; remarks?: string }>;
}

export const AdminInterviewEvaluationPanel: React.FC<AdminInterviewEvaluationPanelProps> = ({
  interview,
  initialTab = 'sheet',
  feedbackOnly = false,
  sheetOnly = false,
  incompleteReason = null,
  onSubmitted,
}) => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [formTab, setFormTab] = useState<FormTab>(
    sheetOnly ? 'sheet' : feedbackOnly ? 'feedback' : initialTab
  );

  useEffect(() => {
    setFormTab(sheetOnly ? 'sheet' : feedbackOnly ? 'feedback' : initialTab);
  }, [initialTab, interview.interviewId, feedbackOnly, sheetOnly]);

  // —— Evaluation sheet state ——
  const [sheetRecord, setSheetRecord] = useState<AdminSheetRecord | null>(null);
  const [criteria, setCriteria] = useState<TechEvaluationSheetCriterion[]>(() => createDefaultEvaluationSheetRows());
  const [images, setImages] = useState<TechEvaluationSheetImage[]>([]);
  const [conclusion, setConclusion] = useState<'Fit' | 'Borderline Fit' | 'Not Fit'>('Fit');
  const [sheetStrengths, setSheetStrengths] = useState('');
  const [sheetAreas, setSheetAreas] = useState('');
  const [sheetComments, setSheetComments] = useState('');
  const [sheetBusy, setSheetBusy] = useState(false);

  // —— Feedback state ——
  const [feedbackRecord, setFeedbackRecord] = useState<AdminFeedbackRecord | null>(null);
  const [technicalSkills, setTechnicalSkills] = useState<number | null>(null);
  const [problemSolving, setProblemSolving] = useState<number | null>(null);
  const [communication, setCommunication] = useState<number | null>(null);
  const [relevantExperience, setRelevantExperience] = useState<number | null>(null);
  const [technicalKnowledge, setTechnicalKnowledge] = useState<number | null>(null);
  const [recommendation, setRecommendation] = useState<RecommendationOption | ''>('');
  const [fbStrengths, setFbStrengths] = useState('');
  const [fbAreas, setFbAreas] = useState('');
  const [fbComments, setFbComments] = useState('');
  const [fbError, setFbError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);

  const evaluationDate = formatDateOnly(interview.scheduledStart || interview.requestedAt || '');

  const ratedCriteria = criteria.filter((c) => c.criterion.trim() && c.rating !== null);
  const sheetOverall = ratedCriteria.length
    ? Number((ratedCriteria.reduce((sum, c) => sum + (c.rating ?? 0), 0) / ratedCriteria.length).toFixed(1))
    : 0;
  const completenessCheck = isEvaluationSheetComplete(criteria);
  // Once submitted, TE Admin forms stay read-only — no edit/overwrite/resubmit.
  const sheetSubmitted = sheetRecord?.status === 'Submitted';
  const sheetLocked =
    sheetSubmitted
    || sheetRecord?.reportStatus === 'Approved'
    || sheetRecord?.reportStatus === 'Forwarded to Recruiter'
    || Boolean(sheetRecord?.forwardedAt);

  const ratingValues = [technicalSkills, problemSolving, communication, relevantExperience, technicalKnowledge];
  const filledRatings = ratingValues.filter((v): v is number => typeof v === 'number' && v > 0);
  const feedbackOverall = filledRatings.length
    ? Number((filledRatings.reduce((sum, v) => sum + v, 0) / filledRatings.length).toFixed(1))
    : 0;
  const feedbackSubmitted = Boolean(
    feedbackRecord &&
      feedbackRecord.status !== 'Draft' &&
      feedbackRecord.status !== 'Report Pending' &&
      (Boolean(feedbackRecord.submittedAt) ||
        feedbackRecord.status === 'Submitted' ||
        feedbackRecord.status === 'Feedback Submitted' ||
        feedbackRecord.status === 'Pending Review' ||
        feedbackRecord.status === 'Forwarded to Recruiter' ||
        Boolean(feedbackRecord.forwardedAt))
  );
  // Once submitted, TE Admin feedback stays read-only — no edit/overwrite/resubmit.
  const feedbackLocked = Boolean(
    feedbackSubmitted
    || feedbackRecord?.isLocked
    || feedbackRecord?.status === 'Approved'
    || feedbackRecord?.status === 'Forwarded to Recruiter'
    || Boolean(feedbackRecord?.forwardedAt)
  );

  const resetBlankSheet = useCallback(() => {
    setCriteria(createDefaultEvaluationSheetRows());
    setImages([]);
    setConclusion('Fit');
    setSheetStrengths('');
    setSheetAreas('');
    setSheetComments('');
  }, []);

  const resetBlankFeedback = useCallback(() => {
    setTechnicalSkills(null);
    setProblemSolving(null);
    setCommunication(null);
    setRelevantExperience(null);
    setTechnicalKnowledge(null);
    setRecommendation('');
    setFbStrengths('');
    setFbAreas('');
    setFbComments('');
    setFbError('');
  }, []);

  const applySheetRecord = useCallback((record: AdminSheetRecord | null) => {
    if (!record || record.status === 'Draft') {
      if (record?.status === 'Draft') {
        setCriteria(
          Array.isArray(record.criteria) && record.criteria.length
            ? record.criteria
            : createDefaultEvaluationSheetRows()
        );
        setImages(Array.isArray(record.images) ? record.images : []);
        setConclusion((record.finalRecommendation as 'Fit' | 'Borderline Fit' | 'Not Fit') || 'Fit');
        setSheetStrengths(record.strengths || '');
        setSheetAreas(record.areasOfImprovement || '');
        setSheetComments(record.additionalComments || '');
      } else {
        resetBlankSheet();
      }
      return;
    }
    setCriteria(Array.isArray(record.criteria) && record.criteria.length ? record.criteria : createDefaultEvaluationSheetRows());
    setImages(Array.isArray(record.images) ? record.images : []);
    setConclusion((record.finalRecommendation as 'Fit' | 'Borderline Fit' | 'Not Fit') || 'Fit');
    setSheetStrengths(record.strengths || '');
    setSheetAreas(record.areasOfImprovement || '');
    setSheetComments(record.additionalComments || '');
  }, [resetBlankSheet]);

  const applyFeedbackRecord = useCallback((record: AdminFeedbackRecord | null) => {
    if (!record) {
      resetBlankFeedback();
      return;
    }
    const ratings = Array.isArray(record.ratings) ? record.ratings : [];
    const findRating = (name: string) => ratings.find((r) => r.skillName === name)?.rating ?? null;
    setTechnicalSkills(findRating('Technical Skills'));
    setProblemSolving(findRating('Problem-Solving Skills'));
    setCommunication(findRating('Communication Skills'));
    setRelevantExperience(findRating('Relevant Experience'));
    setTechnicalKnowledge(findRating('Technical Knowledge'));
    setRecommendation((record.recommendation || '') as RecommendationOption | '');
    setFbStrengths(record.strengths || '');
    setFbAreas(record.areasOfImprovement || '');
    setFbComments(record.additionalComments || '');
  }, [resetBlankFeedback]);

  const loadAdminRecords = useCallback(async () => {
    try {
      const [sheetsRes, feedbackRes] = await Promise.all([
        feedbackApi.listSheets(),
        feedbackApi.list(),
      ]);
      const adminSheet = (sheetsRes.sheets || []).find(
        (sheet) =>
          String(sheet.evaluationId || sheet.evaluation_id || '') === interview.interviewId &&
          String(sheet.submissionSource || 'EVALUATOR') === 'ADMIN'
      );
      const mappedSheet: AdminSheetRecord | null = adminSheet
        ? {
            id: String(adminSheet.id),
            status: String(adminSheet.status),
            criteria: Array.isArray(adminSheet.criteria) ? (adminSheet.criteria as TechEvaluationSheetCriterion[]) : [],
            images: Array.isArray(adminSheet.images) ? (adminSheet.images as TechEvaluationSheetImage[]) : [],
            overallRating: Number(adminSheet.overallRating || adminSheet.overall_rating || 0),
            finalRecommendation: String(adminSheet.finalRecommendation || ''),
            strengths: String(adminSheet.strengths || ''),
            areasOfImprovement: String(adminSheet.areasOfImprovement || ''),
            additionalComments: String(adminSheet.additionalComments || ''),
            submittedAt: adminSheet.submittedAt ? String(adminSheet.submittedAt) : adminSheet.submitted_at ? String(adminSheet.submitted_at) : undefined,
            submittedBy: adminSheet.submittedBy ? String(adminSheet.submittedBy) : adminSheet.submitted_by ? String(adminSheet.submitted_by) : undefined,
            reportStatus: String(adminSheet.reportStatus || adminSheet.status || ''),
            forwardedAt: adminSheet.forwardedAt ? String(adminSheet.forwardedAt) : null,
          }
        : null;
      setSheetRecord(mappedSheet);
      applySheetRecord(mappedSheet);

      const adminFeedback = (feedbackRes.feedback || []).find(
        (fb) =>
          String(fb.interviewId || '') === interview.interviewId &&
          String(fb.submissionSource || 'EVALUATOR') === 'ADMIN'
      ) as AdminFeedbackRecord | undefined;
      setFeedbackRecord(adminFeedback || null);
      applyFeedbackRecord(adminFeedback || null);
    } catch {
      setSheetRecord(null);
      setFeedbackRecord(null);
      resetBlankSheet();
      resetBlankFeedback();
    }
  }, [applyFeedbackRecord, applySheetRecord, interview.interviewId, resetBlankFeedback, resetBlankSheet]);

  useEffect(() => {
    void loadAdminRecords();
  }, [loadAdminRecords]);

  const updateCriterion = (id: string, patch: Partial<TechEvaluationSheetCriterion>) => {
    setCriteria((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addCriterion = () => {
    setCriteria((current) => [
      ...current,
      { id: `criterion-${Date.now()}-${current.length}`, criterion: '', rating: null, remarks: '' },
    ]);
  };

  const handleSaveSheet = async (asDraft: boolean) => {
    if (sheetLocked || sheetSubmitted) return;
    if (!asDraft && !completenessCheck.complete) {
      showToast(completenessCheck.error || 'Complete Criterion, Rating (1–5), and Remarks before submitting.', 'error');
      return;
    }
    setSheetBusy(true);
    try {
      await feedbackApi.submitSheet(interview.interviewId, {
        status: asDraft ? 'Draft' : 'Submitted',
        submissionSource: 'ADMIN',
        submittedBy: currentUser?.name || 'Technical Evaluator Admin',
        evaluatorId: currentUser?.evaluatorId || 'EV-ADMIN',
        evaluatorName: currentUser?.name || 'Technical Evaluator Admin',
        candidateName: interview.candidateName,
        clientName: interview.clientName,
        skills: interview.requiredSkills || [],
        evaluationDate: interview.scheduledStart || interview.requestedAt || new Date().toISOString(),
        overallRating: sheetOverall,
        criteria,
        images: images.map((image) => ({ name: image.name, type: image.type })),
        finalRecommendation: conclusion,
        strengths: sheetStrengths,
        areasOfImprovement: sheetAreas,
        additionalComments: sheetComments,
      });
      await loadAdminRecords();
      showToast(
        asDraft
          ? 'Admin evaluation sheet saved as draft'
          : 'Evaluation Sheet submitted. Feedback is still required before you can send for review.',
        asDraft ? 'info' : 'success'
      );
      if (!asDraft) onSubmitted?.('sheet');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save evaluation sheet', 'error');
    } finally {
      setSheetBusy(false);
    }
  };

  const requireFeedbackComplete = () => {
    if (
      technicalSkills == null ||
      problemSolving == null ||
      communication == null ||
      relevantExperience == null ||
      technicalKnowledge == null ||
      !recommendation
    ) {
      setFbError('Please fill all competency ratings and a recommendation before continuing.');
      return false;
    }
    return true;
  };

  const feedbackPayload = useMemo(
    () => ({
      submissionSource: 'ADMIN',
      submittedBy: currentUser?.name || 'Technical Evaluator Admin',
      evaluatorId: currentUser?.evaluatorId || 'EV-ADMIN',
      evaluatorName: currentUser?.name || 'Technical Evaluator Admin',
      candidateName: interview.candidateName,
      clientName: interview.clientName,
      appliedPosition: interview.appliedPosition,
      ratings: [
        { skillName: 'Technical Skills', rating: Number(technicalSkills) },
        { skillName: 'Problem-Solving Skills', rating: Number(problemSolving) },
        { skillName: 'Communication Skills', rating: Number(communication) },
        { skillName: 'Relevant Experience', rating: Number(relevantExperience) },
        { skillName: 'Technical Knowledge', rating: Number(technicalKnowledge) },
      ],
      overallRating: feedbackOverall,
      recommendation: String(recommendation),
      strengths: fbStrengths.trim(),
      areasOfImprovement: fbAreas.trim(),
      additionalComments: fbComments.trim(),
      conclusion: String(recommendation),
    }),
    [
      communication,
      currentUser?.evaluatorId,
      currentUser?.name,
      fbAreas,
      fbComments,
      fbStrengths,
      feedbackOverall,
      interview.appliedPosition,
      interview.candidateName,
      interview.clientName,
      problemSolving,
      recommendation,
      relevantExperience,
      technicalKnowledge,
      technicalSkills,
    ]
  );

  const handleSaveFeedbackDraft = async () => {
    if (feedbackLocked) return;
    if (!requireFeedbackComplete()) return;
    setFeedbackBusy(true);
    try {
      await feedbackApi.saveDraft(interview.interviewId, feedbackPayload);
      await loadAdminRecords();
      showToast('Admin feedback saved as draft', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save feedback draft', 'error');
    } finally {
      setFeedbackBusy(false);
    }
  };

  const handleSubmitFeedback = async () => {
    if (feedbackLocked || feedbackSubmitted) return;
    if (!requireFeedbackComplete()) return;
    if (!fbStrengths.trim() || !fbAreas.trim()) {
      setFbError('Please provide both Strengths and Areas of Improvement before submitting.');
      return;
    }
    setFeedbackBusy(true);
    try {
      await feedbackApi.submit(interview.interviewId, feedbackPayload);
      setConfirmOpen(false);
      await loadAdminRecords();
      showToast(
        'Feedback submitted. Use Send to Evaluation Review & Approval in Completed when ready.',
        'success'
      );
      onSubmitted?.('feedback');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit feedback', 'error');
    } finally {
      setFeedbackBusy(false);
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
    <Paper
      variant="outlined"
      sx={{ borderRadius: '10px', border: '1px solid var(--color-border)', overflow: 'hidden' }}
    >
      <Box sx={{ p: 2, borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-subtle)' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
          {sheetOnly ? 'Technical Evaluation Sheet' : feedbackOnly ? 'Feedback Form' : 'Admin Evaluation Forms'}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.25 }}>
          {!feedbackOnly && (
            <>
              <StatusBadge status={sheetSubmitted ? sheetRecord?.reportStatus || 'Submitted' : sheetRecord?.status === 'Draft' ? 'Draft' : 'Pending'} />
              <Typography variant="caption" color="text.secondary">
                Sheet{sheetRecord?.submittedBy ? ` · ${sheetRecord.submittedBy}` : ''}
                {sheetRecord?.submittedAt ? ` · ${formatDateTime(sheetRecord.submittedAt)}` : ''}
              </Typography>
            </>
          )}
          {!sheetOnly && (
            <>
              {!feedbackOnly && <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />}
              <StatusBadge status={feedbackSubmitted ? String(feedbackRecord?.status) : feedbackRecord?.status === 'Draft' ? 'Draft' : 'Pending'} />
              <Typography variant="caption" color="text.secondary">
                Feedback{feedbackRecord?.submittedBy ? ` · ${feedbackRecord.submittedBy}` : currentUser?.name ? ` · ${currentUser.name}` : ''}
                {feedbackRecord?.submittedAt ? ` · ${formatDateTime(String(feedbackRecord.submittedAt))}` : ''}
                {feedbackRecord?.currentVersion ? ` · v${feedbackRecord.currentVersion}` : ''}
              </Typography>
            </>
          )}
        </Box>
      </Box>

      {!feedbackOnly && !sheetOnly && (
        <Box sx={{ px: 1.25, pt: 1.25 }}>
          <Tabs
            value={formTab}
            onChange={(_, value) => setFormTab(value as FormTab)}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              minHeight: 44,
              '& .MuiTabs-indicator': { display: 'none' },
              '& .MuiTab-root': {
                minHeight: 40,
                px: 2,
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 700,
                color: 'var(--color-text-secondary)',
              },
              '& .Mui-selected': {
                color: '#FFFFFF !important',
                backgroundColor: 'var(--color-primary)',
              },
            }}
          >
            <Tab value="sheet" icon={<TableChartOutlinedIcon fontSize="small" />} iconPosition="start" label="Technical Evaluation Sheet" />
            <Tab value="feedback" icon={<RateReviewOutlinedIcon fontSize="small" />} iconPosition="start" label="Evaluator Feedback Form" />
          </Tabs>
        </Box>
      )}

      <Box sx={{ p: 2 }}>
        {feedbackOnly && (
          <Alert severity="warning" sx={{ mb: 1.5, borderRadius: '10px' }}>
            Interview Not Completed — Technical Evaluation Sheet is not required. Submit Feedback with the reason.
            {incompleteReason ? (
              <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 700 }}>
                Reason: {incompleteReason}
              </Typography>
            ) : null}
          </Alert>
        )}
        {sheetOnly && (
          <Alert severity="info" sx={{ mb: 1.5, borderRadius: '10px' }}>
            Candidate Selected — complete and submit the Technical Evaluation Sheet only. Feedback Form is not required.
          </Alert>
        )}
        <Box sx={{ mb: 2, p: 1.75, borderRadius: '8px', border: '1px solid var(--color-border)', background: 'var(--color-success-soft)' }}>
          <Typography variant="body2"><strong>Candidate:</strong> {interview.candidateName}</Typography>
          <Typography variant="body2"><strong>Position:</strong> {interview.appliedPosition}</Typography>
          <Typography variant="body2"><strong>Client:</strong> <ClientName name={interview.clientName} /></Typography>
          <Typography variant="body2"><strong>Skills:</strong> {(interview.requiredSkills || []).join(', ') || '—'}</Typography>
          <Typography variant="body2"><strong>Interview / Evaluation Date:</strong> {evaluationDate || '—'}</Typography>
          <Typography variant="body2"><strong>Interview ID:</strong> {interview.interviewId}</Typography>
        </Box>

        {formTab === 'sheet' && (
          <Box>
            {sheetSubmitted && (
              <Alert severity="success" sx={{ mb: 2 }}>
                Submitted by {sheetRecord?.submittedBy || currentUser?.name}
                {sheetRecord?.submittedAt ? ` on ${formatDateTime(sheetRecord.submittedAt)}` : ''}.
                {sheetOnly
                  ? ' Forward to Recruiter is now available in Completed.'
                  : ' Review and approval continue in Evaluation Review & Approval.'}
              </Alert>
            )}

            <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
              Rating (1–5): 1 Unsatisfactory · 2 Needs Improvement · 3 Meets Expectations · 4 Exceeds Expectations · 5 Outstanding
            </Typography>

            {!sheetSubmitted && !sheetLocked && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
                <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={addCriterion}>
                  Add Criterion
                </Button>
              </Box>
            )}

            <Box sx={{ overflowX: 'auto', border: '1px solid var(--color-border)', borderRadius: '8px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 720 }}>
                <thead>
                  <tr style={{ background: 'var(--color-bg-subtle)' }}>
                    <th style={{ textAlign: 'left', padding: 10, fontSize: 13 }}>Sr.</th>
                    <th style={{ textAlign: 'left', padding: 10, fontSize: 13 }}>Criteria</th>
                    <th style={{ textAlign: 'left', padding: 10, fontSize: 13 }}>Rating</th>
                    <th style={{ textAlign: 'left', padding: 10, fontSize: 13 }}>Remarks</th>
                    {!sheetSubmitted && !sheetLocked && <th style={{ width: 40 }} />}
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((row, index) => (
                    <tr key={row.id}>
                      <td style={{ padding: 10, verticalAlign: 'top' }}>{index + 1}</td>
                      <td style={{ padding: 10, verticalAlign: 'top' }}>
                        {sheetSubmitted || sheetLocked ? (
                          row.criterion || '—'
                        ) : (
                          <TextField
                            size="small"
                            fullWidth
                            placeholder="Enter criterion"
                            value={row.criterion}
                            onChange={(e) => updateCriterion(row.id, { criterion: e.target.value })}
                          />
                        )}
                      </td>
                      <td style={{ padding: 10, verticalAlign: 'top', minWidth: 120 }}>
                        {sheetSubmitted || sheetLocked ? (
                          `${row.rating ?? '—'}${row.rating != null ? ' / 5' : ''}`
                        ) : (
                          <TextField
                            select
                            size="small"
                            fullWidth
                            label="Rating"
                            value={row.rating ?? ''}
                            onChange={(e) =>
                              updateCriterion(row.id, {
                                rating: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                          >
                            <MenuItem value="">Not rated</MenuItem>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <MenuItem key={n} value={n}>{n}</MenuItem>
                            ))}
                          </TextField>
                        )}
                      </td>
                      <td style={{ padding: 10, verticalAlign: 'top' }}>
                        {sheetSubmitted || sheetLocked ? (
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{row.remarks || '—'}</Typography>
                        ) : (
                          <TextField
                            size="small"
                            fullWidth
                            multiline
                            minRows={1}
                            placeholder="Remarks / observations"
                            value={row.remarks}
                            onChange={(e) => updateCriterion(row.id, { remarks: e.target.value })}
                          />
                        )}
                      </td>
                      {!sheetSubmitted && !sheetLocked && (
                        <td style={{ padding: 4 }}>
                          <Tooltip title="Remove criterion">
                            <IconButton size="small" onClick={() => setCriteria((c) => c.filter((item) => item.id !== row.id))}>
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--color-primary-soft-bg)' }}>
                    <td colSpan={2} style={{ padding: 10, fontWeight: 700 }}>Calculated Overall Rating</td>
                    <td colSpan={sheetSubmitted || sheetLocked ? 2 : 3} style={{ padding: 10, fontWeight: 700, color: 'var(--color-primary)' }}>
                      {sheetOverall} / 5.0
                    </td>
                  </tr>
                </tbody>
              </table>
            </Box>

            <Box sx={{ mt: 2 }}>
              <TechEvaluationSheetImageAttachments
                images={images}
                onImagesChange={sheetSubmitted || sheetLocked ? undefined : setImages}
                readOnly={sheetSubmitted || sheetLocked}
              />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5, mt: 2 }}>
              <TextField
                select
                label="Final Conclusion"
                value={conclusion}
                disabled={sheetSubmitted || sheetLocked}
                onChange={(e) => setConclusion(e.target.value as 'Fit' | 'Borderline Fit' | 'Not Fit')}
              >
                <MenuItem value="Fit">Fit</MenuItem>
                <MenuItem value="Borderline Fit">Borderline Fit</MenuItem>
                <MenuItem value="Not Fit">Not Fit</MenuItem>
              </TextField>
              <TextField label="Strengths" value={sheetStrengths} disabled={sheetSubmitted || sheetLocked} onChange={(e) => setSheetStrengths(e.target.value)} multiline minRows={2} />
              <TextField label="Areas of Improvement" value={sheetAreas} disabled={sheetSubmitted || sheetLocked} onChange={(e) => setSheetAreas(e.target.value)} multiline minRows={2} />
              <TextField label="Additional Comments" value={sheetComments} disabled={sheetSubmitted || sheetLocked} onChange={(e) => setSheetComments(e.target.value)} multiline minRows={2} />
            </Box>

            {!sheetSubmitted && !sheetLocked && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 2.5 }}>
                <Button variant="text" onClick={resetBlankSheet}>Reset</Button>
                <Button variant="outlined" disabled={sheetBusy} onClick={() => void handleSaveSheet(true)}>Save Draft</Button>
                <Button variant="contained" disabled={sheetBusy || !completenessCheck.complete} onClick={() => void handleSaveSheet(false)}>
                  Submit Evaluation Sheet
                </Button>
              </Box>
            )}
          </Box>
        )}

        {formTab === 'feedback' && !sheetOnly && (
          <Box>
            {feedbackSubmitted && (
              <Alert severity="success" sx={{ mb: 2 }}>
                Submitted by {feedbackRecord?.submittedBy || currentUser?.name}
                {feedbackRecord?.submittedAt ? ` on ${formatDateTime(String(feedbackRecord.submittedAt))}` : ''}
                {feedbackRecord?.currentVersion ? ` · version ${feedbackRecord.currentVersion}` : ''}.
                Review continues in Evaluation Review &amp; Approval → Evaluator Feedback.
              </Alert>
            )}

            {fbError && <Alert severity="error" sx={{ mb: 2 }}>{fbError}</Alert>}

            <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.5 }}>Competency Rubric Ratings</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25, mb: 1.5 }}>
              {ratingRows.map((row) => (
                <Box
                  key={row.label}
                  sx={{
                    p: 1.5,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    backgroundColor: 'var(--color-bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.75,
                    minHeight: 84,
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
                    {row.label}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Rating
                      value={row.val}
                      disabled={feedbackLocked || feedbackSubmitted}
                      onChange={(_, v) => {
                        setFbError('');
                        row.setter(v);
                      }}
                      sx={{ '& .MuiRating-iconFilled': { color: 'var(--color-primary)' } }}
                    />
                    <Typography variant="body2" sx={{ fontWeight: 800, color: 'var(--color-primary)', minWidth: 28, textAlign: 'right' }}>
                      {row.val == null ? '—' : row.val}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>

            <Box
              sx={{
                p: 1.5,
                mb: 2,
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                background: 'var(--color-primary-soft-bg)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 1,
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700 }}>Calculated Overall Rating</Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, color: 'var(--color-primary)', m: 0 }}>
                {feedbackOverall} / 5.0
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                select
                fullWidth
                label="Final Recommendation"
                value={recommendation}
                disabled={feedbackLocked || feedbackSubmitted}
                onChange={(e) => {
                  setFbError('');
                  setRecommendation(e.target.value as RecommendationOption | '');
                }}
                slotProps={{
                  inputLabel: { shrink: true },
                  select: {
                    displayEmpty: true,
                    renderValue: (selected) => {
                      const value = String(selected || '');
                      if (!value) {
                        return (
                          <Typography component="span" sx={{ color: 'var(--color-text-secondary)' }}>
                            Select recommendation
                          </Typography>
                        );
                      }
                      return value;
                    },
                  },
                }}
              >
                <MenuItem value="" disabled>
                  <em>Select recommendation</em>
                </MenuItem>
                <MenuItem value="Recommended">Recommended</MenuItem>
                <MenuItem value="Recommended with Conditions">Recommended with Conditions</MenuItem>
                <MenuItem value="Not Recommended">Not Recommended</MenuItem>
              </TextField>
              <TextField
                label="Strengths"
                required
                fullWidth
                multiline
                minRows={3}
                disabled={feedbackLocked || feedbackSubmitted}
                value={fbStrengths}
                onChange={(e) => setFbStrengths(e.target.value)}
                placeholder="Describe core technical strengths and interview evidence..."
              />
              <TextField
                label="Areas of Improvement"
                required
                fullWidth
                multiline
                minRows={3}
                disabled={feedbackLocked || feedbackSubmitted}
                value={fbAreas}
                onChange={(e) => setFbAreas(e.target.value)}
                placeholder="Highlight gaps or topics requiring ramp-up..."
              />
              <TextField
                label="Additional Comments"
                fullWidth
                multiline
                minRows={2}
                disabled={feedbackLocked || feedbackSubmitted}
                value={fbComments}
                onChange={(e) => setFbComments(e.target.value)}
                placeholder="Optional context for reviewer or recruiter..."
              />
            </Box>

            {!feedbackLocked && !feedbackSubmitted && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1.5, mt: 2.5 }}>
                <Button variant="text" onClick={resetBlankFeedback}>Reset</Button>
                <Button variant="outlined" disabled={feedbackBusy} onClick={() => void handleSaveFeedbackDraft()}>Save Draft</Button>
                <Button
                  variant="contained"
                  disabled={feedbackBusy}
                  onClick={() => {
                    setFbError('');
                    if (!requireFeedbackComplete()) return;
                    if (!fbStrengths.trim() || !fbAreas.trim()) {
                      setFbError('Please provide both Strengths and Areas of Improvement before submitting.');
                      return;
                    }
                    setConfirmOpen(true);
                  }}
                >
                  Submit Feedback
                </Button>
              </Box>
            )}
          </Box>
        )}
      </Box>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Admin Feedback Submission"
        description={`Submit Admin feedback for ${interview.candidateName} with recommendation "${recommendation}" (${feedbackOverall}/5.0)? It will appear in Evaluation Review & Approval.`}
        confirmLabel="Submit Feedback"
        onConfirm={() => void handleSubmitFeedback()}
        onCancel={() => setConfirmOpen(false)}
      />
    </Paper>
  );
};

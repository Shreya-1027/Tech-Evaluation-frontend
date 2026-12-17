import React, { useState, useEffect } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import {
  MarketType,
  SheetCorrectionRequest,
  TechEvaluationProblemStatement,
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
  TechEvaluationSheetRecord,
} from '../../types';
import { formatDateTime } from '../../utils/formatters';

export interface CrossAccountSheetReview {
  sheetId?: string;
  evaluationId?: string;
  status: string;
  reportStatus: string;
  comments: string;
  updatedAt?: string;
}

export interface EvaluatorSheetState {
  sheet: TechEvaluationSheetRecord | null;
  isSubmitted: boolean;
  isReturned: boolean;
  returnComments: string;
  correctionRequest?: SheetCorrectionRequest;
  isCorrectionPending: boolean;
  displayStatus: string;
}

export function isSheetReturnedStatus(reportStatus?: string | null, status?: string | null): boolean {
  const values = [reportStatus, status]
    .map((v) => String(v || '').trim().toLowerCase())
    .filter(Boolean);
  return values.some(
    (v) =>
      v === 'correction required' ||
      v === 'returned for correction' ||
      v === 'returned' ||
      v === 'additional information requested'
  );
}

export function normalizeBackendSheetRecord(raw: Record<string, unknown>): TechEvaluationSheetRecord {
  const evaluationId = String(raw.evaluationId || raw.evaluation_id || raw.interviewId || '');
  const rawStatus = String(raw.status || 'Submitted');
  const normalizedStatus: TechEvaluationSheetRecord['status'] =
    rawStatus === 'Draft' ? 'Draft' : 'Submitted';
  return {
    id: String(raw.id || `TES-${evaluationId}`),
    evaluationId,
    candidateId: String(raw.candidateId || raw.candidate_id || ''),
    candidateName: String(raw.candidateName || raw.candidate_name || ''),
    evaluatorId: String(raw.evaluatorId || raw.evaluator_id || ''),
    evaluatorName: String(raw.evaluatorName || raw.evaluator_name || ''),
    department: String(raw.department || 'Backend Engineering'),
    market: (raw.market as MarketType) || 'Domestic',
    clientName: String(raw.clientName || raw.client_name || ''),
    skills: Array.isArray(raw.skills) ? (raw.skills as string[]) : [],
    evaluationDate: String(raw.evaluationDate || raw.evaluation_date || raw.updatedAt || raw.updated_at || ''),
    criteria: Array.isArray(raw.criteria) ? (raw.criteria as TechEvaluationSheetCriterion[]) : [],
    images: Array.isArray(raw.images) ? (raw.images as TechEvaluationSheetImage[]) : [],
    overallRating: Number(raw.overallRating ?? raw.overall_rating ?? 0),
    status: normalizedStatus,
    updatedAt: String(raw.updatedAt || raw.updated_at || ''),
    submittedAt: raw.submittedAt
      ? String(raw.submittedAt)
      : raw.submitted_at
        ? String(raw.submitted_at)
        : undefined,
    submittedBy: raw.submittedBy
      ? String(raw.submittedBy)
      : raw.submitted_by
        ? String(raw.submitted_by)
        : undefined,
    submissionSource: raw.submissionSource ? String(raw.submissionSource) : undefined,
    finalRecommendation: raw.finalRecommendation ? String(raw.finalRecommendation) : undefined,
    strengths: raw.strengths ? String(raw.strengths) : undefined,
    areasOfImprovement: raw.areasOfImprovement ? String(raw.areasOfImprovement) : undefined,
    additionalComments: raw.additionalComments ? String(raw.additionalComments) : undefined,
    problemStatements: Array.isArray(raw.problemStatements)
      ? (raw.problemStatements as TechEvaluationProblemStatement[])
      : undefined,
    reportStatus: String(raw.reportStatus || rawStatus || 'Submitted'),
    correctionComments: raw.comments
      ? String(raw.comments)
      : raw.reviewComments
        ? String(raw.reviewComments)
        : raw.correctionComments
          ? String(raw.correctionComments)
          : undefined,
  };
}

/**
 * Reads any Technical Evaluator Admin `/feedback/sheets/.../review` actions stored across
 * demo accounts in browser localStorage so an Evaluator sees returned sheets in single-browser testing.
 */
export function readCrossAccountSheetReviews(): CrossAccountSheetReview[] {
  const reviews: CrossAccountSheetReview[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('sylvaeval_account_api_v1_')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        mutations?: Array<{
          family?: string;
          path?: string;
          entityId?: string;
          entity?: Record<string, unknown>;
        }>;
      };
      if (!Array.isArray(parsed?.mutations)) continue;
      for (const mut of parsed.mutations) {
        if ((mut.family === 'sheets' || mut.path?.includes('/sheets/')) && mut.path?.includes('/review')) {
          const ent = mut.entity || {};
          reviews.push({
            sheetId: String(ent.id || mut.entityId || ''),
            evaluationId: ent.evaluationId
              ? String(ent.evaluationId)
              : ent.evaluation_id
                ? String(ent.evaluation_id)
                : undefined,
            status: String(ent.status || ''),
            reportStatus: String(ent.reportStatus || ent.status || ''),
            comments: String(ent.comments || ''),
            updatedAt: ent.updatedAt ? String(ent.updatedAt) : undefined,
          });
        }
      }
    }
  } catch {
    // Ignore unavailable storage.
  }
  return reviews;
}

export function resolveEvaluatorSheetState(params: {
  evaluationId: string;
  localSheets: TechEvaluationSheetRecord[];
  backendSheets: TechEvaluationSheetRecord[];
  crossAccountReviews?: CrossAccountSheetReview[];
}): EvaluatorSheetState {
  const { evaluationId, localSheets, backendSheets, crossAccountReviews = [] } = params;
  const localSheet = localSheets.find((s) => s.evaluationId === evaluationId) || null;
  const backendSheet =
    backendSheets.find(
      (s) => s.evaluationId === evaluationId && String(s.submissionSource || 'EVALUATOR') !== 'ADMIN'
    ) || null;

  const baseSheet = localSheet || backendSheet;
  const effectiveSheet: TechEvaluationSheetRecord | null = baseSheet
    ? {
        ...backendSheet,
        ...baseSheet,
        criteria: localSheet?.criteria?.length ? localSheet.criteria : backendSheet?.criteria || [],
        problemStatements:
          localSheet?.problemStatements !== undefined
            ? localSheet.problemStatements
            : backendSheet?.problemStatements,
      }
    : null;

  const matchedReviews = crossAccountReviews.filter(
    (r) =>
      (effectiveSheet?.id && r.sheetId === effectiveSheet.id) ||
      r.evaluationId === evaluationId ||
      (r.sheetId && r.sheetId === `TES-${evaluationId}`)
  );
  const latestReview = matchedReviews.length > 0 ? matchedReviews[matchedReviews.length - 1] : null;

  const localSubmittedMs = localSheet?.submittedAt ? Date.parse(localSheet.submittedAt) : 0;
  const reviewMs = latestReview?.updatedAt ? Date.parse(latestReview.updatedAt) : 0;
  const reviewStillActive = Boolean(
    latestReview &&
      isSheetReturnedStatus(latestReview.reportStatus, latestReview.status) &&
      (!localSubmittedMs || !reviewMs || reviewMs >= localSubmittedMs)
  );

  const backendUpdatedMs = backendSheet?.updatedAt ? Date.parse(backendSheet.updatedAt) : 0;
  const backendReturnStillActive = Boolean(
    backendSheet &&
      isSheetReturnedStatus(backendSheet.reportStatus, backendSheet.status) &&
      (!localSubmittedMs || !backendUpdatedMs || backendUpdatedMs >= localSubmittedMs)
  );

  const localReturned = Boolean(
    localSheet && isSheetReturnedStatus(localSheet.reportStatus, localSheet.status)
  );

  const isReturned = Boolean(localReturned || backendReturnStillActive || reviewStillActive);
  const returnComments =
    (reviewStillActive && latestReview?.comments) ||
    (backendReturnStillActive && backendSheet?.correctionComments) ||
    (localReturned && localSheet?.correctionComments) ||
    '';

  const correctionRequest = localSheet?.correctionRequest;
  const isCorrectionPending = Boolean(correctionRequest?.status === 'Pending' && !isReturned);
  const isSubmitted = Boolean(effectiveSheet && effectiveSheet.status === 'Submitted');

  let displayStatus = effectiveSheet?.status || 'Pending';
  if (isReturned) {
    displayStatus =
      (latestReview?.reportStatus || backendSheet?.reportStatus || localSheet?.reportStatus) ===
      'Additional Information Requested'
        ? 'Additional Information Requested'
        : 'Correction Required';
  } else if (isCorrectionPending) {
    displayStatus = 'Correction Requested';
  } else if (isSubmitted) {
    displayStatus = 'Submitted';
  }

  return {
    sheet: effectiveSheet,
    isSubmitted,
    isReturned,
    returnComments,
    correctionRequest,
    isCorrectionPending,
    displayStatus,
  };
}

export const SheetCorrectionBanner: React.FC<{
  sheetState: EvaluatorSheetState;
  timezone?: string;
}> = ({ sheetState, timezone }) => {
  if (sheetState.isReturned) {
    return (
      <Alert severity="warning" sx={{ mb: 1.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          Returned for Correction by Technical Evaluator Admin
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.25 }}>
          {sheetState.returnComments
            ? `Admin Comments: ${sheetState.returnComments}`
            : 'Technical Evaluator Admin has returned this Tech Evaluation Sheet for correction. Please update the details and resubmit.'}
        </Typography>
      </Alert>
    );
  }
  if (sheetState.isCorrectionPending && sheetState.correctionRequest) {
    return (
      <Alert severity="info" sx={{ mb: 1.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          Correction Request Sent to Technical Evaluator Admin
        </Typography>
        <Typography variant="body2" sx={{ mt: 0.25 }}>
          Reason: {sheetState.correctionRequest.reason} · Requested on{' '}
          {formatDateTime(sheetState.correctionRequest.requestedAt, timezone)} — awaiting Technical Evaluator Admin to return the sheet for editing.
        </Typography>
      </Alert>
    );
  }
  return null;
};

interface SheetCorrectionRequestDialogProps {
  open: boolean;
  candidateName: string;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}

export const SheetCorrectionRequestDialog: React.FC<SheetCorrectionRequestDialogProps> = ({
  open,
  candidateName,
  onClose,
  onSubmit,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    onSubmit(reason.trim());
    setReason('');
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={handleConfirm}>
        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
          <EditNoteOutlinedIcon color="warning" />
          <span>Request Tech Evaluation Sheet Correction</span>
        </DialogTitle>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Alert severity="info">
            Send a correction request to the Technical Evaluator Admin for <strong>{candidateName}</strong>&apos;s submitted Tech Evaluation Sheet. Once returned by the Admin, you can edit and resubmit it.
          </Alert>
          <TextField
            label="Reason for Correction Request"
            required
            multiline
            minRows={3}
            fullWidth
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe which criteria, ratings, remarks, problem statements, or conclusion need correction..."
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="text" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="warning"
            disabled={!reason.trim()}
            startIcon={<EditNoteOutlinedIcon fontSize="small" />}
          >
            Send Request to Admin
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

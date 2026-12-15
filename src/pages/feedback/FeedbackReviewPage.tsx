import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { TechEvaluationSheetRecord } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { formatDateOnly } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../../utils/evaluationSheet';
import { feedbackApi } from '../../services/apiClient';

interface BackendFeedbackDto {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
  evaluatorId: string;
  evaluatorName: string;
  interviewDate: string | null;
  interviewStatus: string;
  incompleteReason: string | null;
  status: string;
  overallRating: number;
  recommendation: string;
  strengths: string;
  areasOfImprovement: string;
  additionalComments: string;
  conclusion: string;
  currentVersion: number;
  isLocked: boolean;
  submittedAt: string | null;
  ratings: Array<{ skillName: string; rating: number; remarks: string }>;
  versions: Array<{
    id: string;
    version: number;
    submittedBy: string | null;
    submittedAt: string;
    reviewAction: string | null;
    reviewerName: string | null;
    reviewComments: string | null;
    reviewedAt: string | null;
  }>;
}

interface FeedbackReviewPageProps {
  approvalsOnly?: boolean;
}

export const FeedbackReviewPage: React.FC<FeedbackReviewPageProps> = ({ approvalsOnly = false }) => {
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState(approvalsOnly ? 'Pending Review' : 'All');
  const [tracking, setTracking] = useState<Array<Record<string, unknown>>>([]);
  const [submittedSheets, setSubmittedSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [submittedFeedbacks, setSubmittedFeedbacks] = useState<BackendFeedbackDto[]>([]);
  const [selectedFeedback, setSelectedFeedback] = useState<BackendFeedbackDto | null>(null);
  const [feedbackReviewComment, setFeedbackReviewComment] = useState('');
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
  const [sheetHistory, setSheetHistory] = useState<{versions:Array<Record<string,unknown>>;actions:Array<Record<string,unknown>>}>({versions:[],actions:[]});
  const [sheetVersion, setSheetVersion] = useState(0);
  const [sheetReviewComment, setSheetReviewComment] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  useEffect(() => {
    void feedbackApi.tracking()
      .then((res) => setTracking(Array.isArray(res.tracking) ? res.tracking : []))
      .catch(() => setTracking([]));
    void feedbackApi.listSheets()
      .then((res) => setSubmittedSheets(res.sheets as unknown as TechEvaluationSheetRecord[]))
      .catch(() => setSubmittedSheets([]));
    void feedbackApi.list()
      .then((res) => setSubmittedFeedbacks((res.feedback || []) as unknown as BackendFeedbackDto[]))
      .catch(() => setSubmittedFeedbacks([]));
  }, []);

  const filteredSubmittedSheets = useMemo(
    () => submittedSheets.filter((sheet) => {
      const date = (sheet.submittedAt || sheet.updatedAt || '').slice(0, 10);
      if (appliedFromDate && date && date < appliedFromDate) return false;
      if (appliedToDate && date && date > appliedToDate) return false;
      const sheetStatus = String((sheet as unknown as Record<string, unknown>).reportStatus || 'Submitted');
      if (statusFilter === 'All') return true;
      if (statusFilter === 'Pending Review') return sheetStatus === 'Submitted';
      if (statusFilter === 'Returned for Correction') return sheetStatus === 'Correction Required';
      if (statusFilter === 'Additional Information') return sheetStatus === 'Additional Information Requested';
      if (statusFilter === 'Approved') return sheetStatus === 'Approved';
      return true;
    }),
    [submittedSheets, appliedFromDate, appliedToDate, statusFilter]
  );

  const filteredFeedbacks = useMemo(
    () => submittedFeedbacks.filter((fb) => {
      const date = (fb.submittedAt || fb.interviewDate || '').slice(0, 10);
      if (appliedFromDate && date && date < appliedFromDate) return false;
      if (appliedToDate && date && date > appliedToDate) return false;
      if (statusFilter === 'All') return true;
      if (statusFilter === 'Pending Review') return fb.status === 'Feedback Submitted';
      if (statusFilter === 'Returned for Correction') return fb.status === 'Correction Required';
      if (statusFilter === 'Additional Information') return fb.status === 'Additional Information Requested';
      if (statusFilter === 'Approved') return fb.status === 'Approved';
      return true;
    }),
    [submittedFeedbacks, appliedFromDate, appliedToDate, statusFilter]
  );

  const handleFeedbackReview = async (
    fb: BackendFeedbackDto,
    action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested'
  ) => {
    if (action !== 'Approved' && !feedbackReviewComment.trim()) {
      showToast('Enter reviewer comments for correction or additional information.', 'error');
      return;
    }
    try {
      const res = await feedbackApi.review(fb.id, action, feedbackReviewComment.trim() || undefined);
      const updated = res.feedback as unknown as BackendFeedbackDto;
      setSubmittedFeedbacks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedFeedback(updated);
      setFeedbackReviewComment('');
      void feedbackApi.tracking().then((tr) => setTracking(Array.isArray(tr.tracking) ? tr.tracking : [])).catch(() => {});
      showToast(`Feedback ${action.toLowerCase()} for ${fb.candidateName}`, action === 'Approved' ? 'success' : 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update feedback review status', 'error');
    }
  };

  const downloadSubmittedSheet = async (sheet: TechEvaluationSheetRecord) => {
    const check = isEvaluationSheetComplete(sheet.criteria);
    if (!check.complete) {
      showToast('The submitted sheet is incomplete and cannot be exported.', 'error');
      return;
    }
    await exportEvaluationSheetToExcel({
      candidateName: sheet.candidateName,
      evaluationId: sheet.evaluationId,
      skills: sheet.skills.join(', '),
      evaluationDate: formatDateOnly(sheet.evaluationDate),
      rows: check.filledRows,
      images: sheet.images || [],
    });
    showToast(`Downloaded evaluation report for ${sheet.candidateName}`, 'success');
  };

  const handleSheetReview = async (
    sheet: TechEvaluationSheetRecord,
    action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested'
  ) => {
    if (action !== 'Approved' && !sheetReviewComment.trim()) {
      showToast('Enter reviewer comments for correction or additional information.', 'error');
      return;
    }
    try {
      await feedbackApi.reviewSheet(sheet.id, action, sheetReviewComment.trim() || undefined);
      const hist = await feedbackApi.sheetHistory(sheet.id); setSheetHistory(hist);
      const refreshed = await feedbackApi.listSheets(); setSubmittedSheets(refreshed.sheets as unknown as TechEvaluationSheetRecord[]);
      showToast(`Technical evaluation sheet ${action.toLowerCase()} for ${sheet.candidateName}`, action === 'Approved' ? 'success' : 'info');
      setSheetReviewComment('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update sheet review status', 'error');
    }
  };

  const openSheet = async (sheet: TechEvaluationSheetRecord) => {
    setSelectedSheet(sheet);
    setSheetReviewComment('');
    try {
      const history = await feedbackApi.sheetHistory(sheet.id);
      setSheetHistory(history);
      const latest = history.versions.reduce((best, version) =>
        Number(version.version) > Number(best?.version || 0) ? version : best,
      history.versions[0] || null);
      setSheetVersion(latest ? Number(latest.version) : 0);
    } catch {
      setSheetHistory({ versions: [], actions: [] });
      setSheetVersion(0);
    }
  };

  const displayedSheet = (() => {
    const v = sheetHistory.versions.find(x => Number(x.version) === sheetVersion);
    return selectedSheet && v ? {...selectedSheet, criteria:v.criteria as TechEvaluationSheetRecord['criteria'], images:v.images as TechEvaluationSheetRecord['images'], overallRating:Number(v.overallRating)} : selectedSheet;
  })();
  const versionChanges = (() => {
    if (!sheetVersion || sheetVersion === sheetHistory.versions.length) return [];
    const old = sheetHistory.versions.find(v => Number(v.version) === sheetVersion);
    const latest = sheetHistory.versions[sheetHistory.versions.length - 1];
    if (!old || !latest) return [];
    const before = old.criteria as TechEvaluationSheetRecord['criteria']; const after = latest.criteria as TechEvaluationSheetRecord['criteria'];
    const changes = before.flatMap((row, i) => { const newer=after[i]; if(!newer) return [`Removed: ${row.criterion}`]; const bits:string[]=[]; if(row.rating!==newer.rating) bits.push(`rating ${row.rating ?? '—'} → ${newer.rating ?? '—'}`); if(row.remarks!==newer.remarks) bits.push(`remarks “${row.remarks || '—'}” → “${newer.remarks || '—'}”`); if(row.criterion!==newer.criterion) bits.push(`criterion “${row.criterion}” → “${newer.criterion}”`); return bits.length?[`${row.criterion}: ${bits.join(', ')}`]:[]; });
    after.slice(before.length).forEach(row=>changes.push(`Added: ${row.criterion}`));
    if(Number(old.overallRating)!==Number(latest.overallRating)) changes.push(`Overall rating ${old.overallRating} → ${latest.overallRating}`);
    return changes;
  })();

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          {approvalsOnly ? 'Feedback Approvals' : 'Feedback Review & Approval'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Audit skill ratings, approve or return evaluations for correction, track version history, and generate reports
        </Typography>
      </Box>

      {tracking.length > 0 && (
        <Alert severity="info" sx={{ mb: 2, borderRadius: '8px' }}>
          Completed evaluations and report status: {tracking.filter((r) => r.interviewStatus === 'Completed').length} completed,
          {' '}{tracking.filter((r) => r.interviewStatus === 'Completed' && r.feedbackStatus === 'Report Pending').length} report pending,
          {' '}{tracking.filter((r) => r.feedbackStatus === 'Feedback Submitted' || r.feedbackStatus === 'Approved').length} report submitted.
        </Alert>
      )}

      <Box sx={{ mb: 2 }}>
        <DateRangeFilter
          label="Feedback / Submission / Approval Date"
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
      </Box>

      <Tabs
        value={statusFilter}
        onChange={(_, value) => setStatusFilter(value)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}
      >
        <Tab value="All" label="All Reviews" />
        <Tab value="Pending Review" label="Pending Review" />
        <Tab value="Returned for Correction" label="Returned for Correction" />
        <Tab value="Additional Information" label="Additional Information" />
        <Tab value="Approved" label="Approved" />
      </Tabs>

      {filteredSubmittedSheets.length > 0 && (
        <Paper sx={{ mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
          <Box sx={{ p: 2, borderBottom: '1px solid var(--color-border)' }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>Submitted Technical Evaluation Sheets</Typography>
            <Typography variant="caption" color="text.secondary">
              Exact evaluator-submitted reports available for review and download
            </Typography>
          </Box>
          <DataTable
            rows={filteredSubmittedSheets}
            columns={[
              {
                id: 'sheet',
                label: 'Sheet / Candidate',
                render: (sheet) => (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{sheet.id}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, display: 'block' }}>{sheet.candidateName}</Typography>
                    <Typography variant="caption" color="text.secondary">{sheet.clientName} · {sheet.skills.join(', ')}</Typography>
                  </Box>
                ),
              },
              {
                id: 'evaluator',
                label: 'Evaluator',
                render: (sheet) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{sheet.evaluatorName}</Typography>,
              },
              {
                id: 'rating',
                label: 'Calculated Rating',
                render: (sheet) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{sheet.overallRating} / 5.0</Typography>,
              },
              {
                id: 'submitted',
                label: 'Submitted',
                render: (sheet) => <Typography variant="caption">{formatDateTime(sheet.submittedAt || sheet.updatedAt)}</Typography>,
              },
              {
                id: 'actions',
                label: 'Actions',
                align: 'right',
                render: (sheet) => (
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    <Button size="small" variant="outlined" onClick={() => void openSheet(sheet)}>Review Sheet</Button>
                    <Button size="small" variant="contained" startIcon={<DownloadOutlinedIcon fontSize="small" />} onClick={() => void downloadSubmittedSheet(sheet)}>
                      Download
                    </Button>
                  </Box>
                ),
              },
            ]}
            getRowId={(sheet) => sheet.id}
            searchPlaceholder="Search submitted evaluation sheets..."
            searchFilter={(sheet, query) =>
              sheet.candidateName.toLowerCase().includes(query) ||
              sheet.evaluatorName.toLowerCase().includes(query) ||
              sheet.id.toLowerCase().includes(query)
            }
          />
        </Paper>
      )}
      {filteredSubmittedSheets.length === 0 && (
        <Paper sx={{ mb: 2.5, p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography color="text.secondary">
            No evaluation sheets match the selected status and date range.
          </Typography>
        </Paper>
      )}

      {/* Submitted Evaluator Feedbacks Section */}
      {filteredFeedbacks.length > 0 ? (
        <Paper sx={{ mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
          <Box sx={{ p: 2, borderBottom: '1px solid var(--color-border)' }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>Submitted Evaluation Feedbacks</Typography>
            <Typography variant="caption" color="text.secondary">
              Evaluator feedback reports (including Rejected &amp; Incomplete interviews) for Admin review and approval
            </Typography>
          </Box>
          <DataTable
            rows={filteredFeedbacks}
            columns={[
              {
                id: 'candidate',
                label: 'Feedback / Candidate',
                render: (fb) => (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{fb.id}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, display: 'block' }}>{fb.candidateName}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {fb.clientName} · {fb.appliedPosition}
                    </Typography>
                  </Box>
                ),
              },
              {
                id: 'evaluator',
                label: 'Evaluator',
                render: (fb) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{fb.evaluatorName}</Typography>,
              },
              {
                id: 'recommendation',
                label: 'Recommendation',
                render: (fb) => (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 700, display: 'block' }}>{fb.recommendation}</Typography>
                    <Typography variant="caption" color="text.secondary">{fb.overallRating} / 5.0</Typography>
                  </Box>
                ),
              },
              {
                id: 'status',
                label: 'Status',
                render: (fb) => <StatusBadge status={fb.status} />,
              },
              {
                id: 'submitted',
                label: 'Submitted',
                render: (fb) => <Typography variant="caption">{fb.submittedAt ? formatDateTime(fb.submittedAt) : '—'}</Typography>,
              },
              {
                id: 'actions',
                label: 'Actions',
                align: 'right',
                render: (fb) => (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      setSelectedFeedback(fb);
                      setFeedbackReviewComment('');
                    }}
                  >
                    Review Feedback
                  </Button>
                ),
              },
            ]}
            getRowId={(fb) => fb.id}
            searchPlaceholder="Search submitted feedbacks..."
            searchFilter={(fb, query) =>
              fb.candidateName.toLowerCase().includes(query) ||
              fb.evaluatorName.toLowerCase().includes(query) ||
              fb.clientName.toLowerCase().includes(query) ||
              fb.id.toLowerCase().includes(query)
            }
          />
        </Paper>
      ) : (
        <Paper sx={{ mb: 2.5, p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography color="text.secondary">
            No submitted feedbacks match the selected status and date range.
          </Typography>
        </Paper>
      )}

      <Dialog open={Boolean(selectedFeedback)} onClose={() => setSelectedFeedback(null)} maxWidth="md" fullWidth>
        {selectedFeedback && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluation Feedback — {selectedFeedback.candidateName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedFeedback.interviewId} · Evaluator: {selectedFeedback.evaluatorName} · Client: {selectedFeedback.clientName}
                </Typography>
              </Box>
              <StatusBadge status={selectedFeedback.status} size="md" />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {selectedFeedback.incompleteReason && (
                <Alert severity="warning">
                  <strong>Incomplete Interview Reason:</strong> {selectedFeedback.incompleteReason}
                </Alert>
              )}

              <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Overall Rating:</strong> {selectedFeedback.overallRating} / 5.0 · <strong>Recommendation:</strong> {selectedFeedback.recommendation}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Strengths:</strong> {selectedFeedback.strengths || '—'}
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  <strong>Areas of Improvement:</strong> {selectedFeedback.areasOfImprovement || '—'}
                </Typography>
                {selectedFeedback.additionalComments && (
                  <Typography variant="body2">
                    <strong>Additional Comments:</strong> {selectedFeedback.additionalComments}
                  </Typography>
                )}
              </Paper>

              {selectedFeedback.ratings.length > 0 && (
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                        <TableCell sx={{ fontWeight: 700 }}>Competency / Skill</TableCell>
                        <TableCell sx={{ fontWeight: 700 }} align="center">Rating</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {selectedFeedback.ratings.map((r, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ fontWeight: 600 }}>{r.skillName}</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700 }}>{r.rating} / 5</TableCell>
                          <TableCell>{r.remarks || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}

              {selectedFeedback.versions.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px' }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Submission &amp; Review History</Typography>
                  {selectedFeedback.versions.map((v) => (
                    <Typography key={v.id} variant="caption" sx={{ display: 'block', mb: 0.5 }}>
                      <strong>v{v.version}</strong> submitted by {v.submittedBy || 'Evaluator'} · {formatDateTime(v.submittedAt)}
                      {v.reviewAction ? ` → ${v.reviewAction} by ${v.reviewerName || 'Admin'}${v.reviewComments ? `: "${v.reviewComments}"` : ''}` : ''}
                    </Typography>
                  ))}
                </Paper>
              )}

              {selectedFeedback.isLocked ? (
                <Alert icon={<LockOutlinedIcon fontSize="small" />} severity="success">
                  This feedback is approved and locked.
                </Alert>
              ) : (
                <TextField
                  label="Admin Review Comments"
                  multiline
                  minRows={2}
                  fullWidth
                  value={feedbackReviewComment}
                  onChange={(e) => setFeedbackReviewComment(e.target.value)}
                  placeholder="Required for return or additional information; optional for approval"
                />
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => setSelectedFeedback(null)}>Close</Button>
              {!selectedFeedback.isLocked && (
                <>
                  <Button variant="outlined" color="error" onClick={() => void handleFeedbackReview(selectedFeedback, 'Returned for Correction')}>
                    Return for Correction
                  </Button>
                  <Button variant="outlined" onClick={() => void handleFeedbackReview(selectedFeedback, 'Additional Information Requested')}>
                    Request Information
                  </Button>
                  <Button variant="contained" startIcon={<CheckCircleOutlineIcon fontSize="small" />} onClick={() => void handleFeedbackReview(selectedFeedback, 'Approved')}>
                    Approve Feedback
                  </Button>
                </>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="lg" fullWidth>
        {displayedSheet && selectedSheet && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>Technical Evaluation Sheet — {selectedSheet.candidateName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName} · Client: {selectedSheet.clientName}
                </Typography>
              </Box>
              <StatusBadge status={String((selectedSheet as unknown as Record<string,unknown>).reportStatus || 'Submitted')} size="md" />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                <Typography variant="body2"><strong>Candidate:</strong> {selectedSheet.candidateName} ({selectedSheet.candidateId})</Typography>
                <Typography variant="body2"><strong>Interview ID:</strong> {selectedSheet.evaluationId}</Typography>
                <Typography variant="body2"><strong>Job Position:</strong> {selectedSheet.skills.join(', ')}</Typography>
                <Typography variant="body2"><strong>Interview Date:</strong> {formatDateOnly(selectedSheet.evaluationDate)}</Typography>
                <Typography variant="body2"><strong>Evaluator:</strong> {selectedSheet.evaluatorName}</Typography>
              </Box>

              <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto', mb: 2 }}>
                <Table size="small" sx={{ minWidth: 650 }}>
                  <TableHead>
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell sx={{ fontWeight: 700, width: 55 }}>Sr. No.</TableCell>
                      <TableCell sx={{ fontWeight: 700, minWidth: 220 }}>Criteria</TableCell>
                      <TableCell sx={{ fontWeight: 700, width: 130 }}>Evaluator Rating</TableCell>
                      <TableCell sx={{ fontWeight: 700, minWidth: 300 }}>Remarks / Notes / Observation</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {displayedSheet.criteria.map((criterion, index) => (
                      <TableRow key={criterion.id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{criterion.criterion || '—'}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{criterion.rating ?? '—'} / 5</TableCell>
                        <TableCell>{criterion.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Calculated Overall Rating</TableCell>
                      <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{displayedSheet.overallRating} / 5.0</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              {(selectedSheet.finalRecommendation || selectedSheet.strengths || selectedSheet.areasOfImprovement || selectedSheet.additionalComments) && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: '8px', mb: 2 }}>
                  {selectedSheet.finalRecommendation && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Final Recommendation:</strong> {selectedSheet.finalRecommendation}</Typography>
                  )}
                  {selectedSheet.strengths && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Strengths:</strong> {selectedSheet.strengths}</Typography>
                  )}
                  {selectedSheet.areasOfImprovement && (
                    <Typography variant="body2" sx={{ mb: 1 }}><strong>Areas of Improvement:</strong> {selectedSheet.areasOfImprovement}</Typography>
                  )}
                  {selectedSheet.additionalComments && (
                    <Typography variant="body2"><strong>Additional Comments:</strong> {selectedSheet.additionalComments}</Typography>
                  )}
                </Paper>
              )}

              <Alert severity="info" sx={{ borderRadius: '8px' }}>
                This report is preserved exactly as submitted by the evaluator. Administrative approval comments are tracked separately in version history.
              </Alert>
              <Paper variant="outlined" sx={{ mt: 2, p: 2, borderRadius: '8px' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>Evaluation History &amp; Feedback History</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                  {sheetHistory.versions.map(v => <Button key={String(v.version)} size="small" variant={sheetVersion===Number(v.version)?'contained':'outlined'} onClick={()=>setSheetVersion(Number(v.version))}>v{String(v.version)} · {formatDateTime(String(v.submittedAt))}</Button>)}
                </Box>
                {versionChanges.length>0 && <Alert severity="info" sx={{mb:1}}><strong>Changes in latest version:</strong><br/>{versionChanges.join(' · ')}</Alert>}
                {sheetHistory.actions.map((a,i)=><Typography key={i} variant="body2" sx={{mb:.5}}><strong>{String(a.action)}</strong> · {String(a.userName)} · {formatDateTime(String(a.createdAt))}{a.comments ? ` — ${String(a.comments)}` : ''}</Typography>)}
                {!sheetHistory.versions.length && <Typography variant="body2" color="text.secondary">No historical versions recorded.</Typography>}
              </Paper>
              <TextField
                label="Admin Review Comments"
                multiline
                minRows={2}
                fullWidth
                value={sheetReviewComment}
                onChange={(e) => setSheetReviewComment(e.target.value)}
                placeholder="Required for return or additional information; optional for approval"
                sx={{ mt: 2 }}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => setSelectedSheet(null)}>Close</Button>
              <Button
                variant="contained"
                startIcon={<DownloadOutlinedIcon fontSize="small" />}
                onClick={() => void downloadSubmittedSheet(displayedSheet)}
              >
                Download Complete Report
              </Button>
              <Button variant="outlined" color="error" onClick={() => void handleSheetReview(selectedSheet, 'Returned for Correction')}>
                Return for Correction
              </Button>
              <Button variant="outlined" onClick={() => void handleSheetReview(selectedSheet, 'Additional Information Requested')}>
                Request Information
              </Button>
              <Button variant="contained" startIcon={<CheckCircleOutlineIcon fontSize="small" />} onClick={() => void handleSheetReview(selectedSheet, 'Approved')}>
                Approve Sheet
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

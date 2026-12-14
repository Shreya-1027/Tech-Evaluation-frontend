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
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { FeedbackRecord, TechEvaluationSheetRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { formatDateOnly } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { exportEvaluationSheetToExcel, isEvaluationSheetComplete } from '../../utils/evaluationSheet';
import { feedbackApi } from '../../services/apiClient';

interface FeedbackReviewPageProps {
  approvalsOnly?: boolean;
}

export const FeedbackReviewPage: React.FC<FeedbackReviewPageProps> = ({ approvalsOnly = false }) => {
  const { feedbacks, reviewFeedback, generateReport } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState(approvalsOnly ? 'Feedback Submitted' : 'All');
  const [selectedFb, setSelectedFb] = useState<FeedbackRecord | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [tracking, setTracking] = useState<Array<Record<string, unknown>>>([]);
  const [submittedSheets, setSubmittedSheets] = useState<TechEvaluationSheetRecord[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<TechEvaluationSheetRecord | null>(null);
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
  }, []);

  const rows = useMemo(() => {
    return feedbacks.filter((fb) => {
      if (
        currentUser?.role === UserRole.EVALUATOR_ADMIN &&
        (!currentUser.assignedDepartments.includes(fb.department) ||
          !currentUser.assignedMarkets.includes(fb.market))
      ) {
        return false;
      }
      if (statusFilter !== 'All' && fb.status !== statusFilter) return false;
      const latest = fb.versions[fb.versions.length - 1];
      const date = latest?.submittedAt?.slice(0, 10) || fb.updatedAt?.slice(0, 10) || '';
      if (appliedFromDate && date && date < appliedFromDate) return false;
      if (appliedToDate && date && date > appliedToDate) return false;
      return true;
    });
  }, [feedbacks, currentUser, statusFilter, appliedFromDate, appliedToDate]);

  const activeFb = selectedFb ? feedbacks.find((f) => f.id === selectedFb.id) || selectedFb : null;
  const latestVersion = activeFb?.versions[activeFb.versions.length - 1];
  const filteredSubmittedSheets = useMemo(
    () => submittedSheets.filter((sheet) => {
      const date = (sheet.submittedAt || sheet.updatedAt || '').slice(0, 10);
      return (!appliedFromDate || (date && date >= appliedFromDate)) &&
        (!appliedToDate || (date && date <= appliedToDate));
    }),
    [submittedSheets, appliedFromDate, appliedToDate]
  );

  const handleAction = (action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested') => {
    if (!activeFb) return;
    if (action !== 'Approved' && !reviewComment.trim()) {
      showToast('Please enter the reason or information required', 'error');
      return;
    }
    reviewFeedback(
      activeFb.id,
      action,
      reviewComment.trim() || 'Reviewed and approved for client reporting.'
    );
    showToast(`Feedback ${action.toLowerCase()} for ${activeFb.candidateName}`, action === 'Approved' ? 'success' : 'info');
    setReviewComment('');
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
    const linkedFeedback = feedbacks.find((fb) => fb.evaluationId === sheet.evaluationId);
    if (!linkedFeedback) {
      showToast('No linked feedback record exists for this submitted sheet.', 'error');
      return;
    }
    try {
      await feedbackApi.review(linkedFeedback.id, action, sheetReviewComment.trim() || undefined);
      reviewFeedback(linkedFeedback.id, action, sheetReviewComment.trim() || 'Reviewed and approved.');
      showToast(`Technical evaluation sheet ${action.toLowerCase()} for ${sheet.candidateName}`, action === 'Approved' ? 'success' : 'info');
      setSheetReviewComment('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update sheet review status', 'error');
    }
  };

  const handleInitiateReport = () => {
    if (!activeFb) return;
    generateReport({
      title: `Candidate Evaluation Report — ${activeFb.candidateName}`,
      reportType: 'Candidate Evaluation Report',
      evaluationId: activeFb.evaluationId,
      candidateName: activeFb.candidateName,
      department: activeFb.department,
      market: activeFb.market,
      clientName: activeFb.clientName,
      evaluatorName: activeFb.evaluatorName,
    });
    showToast(`Report generation queued for ${activeFb.candidateName}`, 'success');
    setSelectedFb(null);
  };

  const columns: ColumnDef<FeedbackRecord>[] = [
    {
      id: 'id',
      label: 'Feedback ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      sortable: true,
      sortValue: (r) => r.candidateName,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.candidateName}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.clientName} · {r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.evaluatorName}</Typography>,
    },
    {
      id: 'rating',
      label: 'Overall & Rec.',
      render: (r) => {
        const v = r.versions[r.versions.length - 1];
        return (
          <Box>
            <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700, display: 'block' }}>
              {v.overallRating} / 5.0
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{v.recommendation}</Typography>
          </Box>
        );
      },
    },
    {
      id: 'version',
      label: 'Version',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
          v{r.currentVersion} {r.isLocked ? '· Locked' : ''}
        </Typography>
      ),
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button size="small" variant="contained" onClick={() => setSelectedFb(r)}>
          {r.isLocked ? 'View / Report' : 'Review'}
        </Button>
      ),
    },
  ];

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
                    <Button size="small" variant="outlined" onClick={() => setSelectedSheet(sheet)}>Review Sheet</Button>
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

      <Tabs
        value={statusFilter}
        onChange={(_, value) => setStatusFilter(value)}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}
      >
        <Tab value="All" label="All Reviews" />
        <Tab value="Feedback Submitted" label="Pending Review" />
        <Tab value="Correction Required" label="Returned for Correction" />
        <Tab value="Additional Information Requested" label="Additional Information" />
        <Tab value="Approved" label="Approved" />
      </Tabs>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search feedback by candidate or evaluator..."
        searchFilter={(r, q) =>
          r.candidateName.toLowerCase().includes(q) ||
          r.evaluatorName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
        }
      />

      <Dialog open={Boolean(activeFb)} onClose={() => setSelectedFb(null)} maxWidth="md" fullWidth>
        {activeFb && latestVersion && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {activeFb.candidateName} — {activeFb.id}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  Evaluator: {activeFb.evaluatorName} · {activeFb.department} · Version {activeFb.currentVersion}
                </Typography>
              </Box>
              <StatusBadge status={activeFb.status} size="md" />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              {activeFb.isLocked && (
                <Alert severity="success" icon={<LockOutlinedIcon fontSize="small" />} sx={{ mb: 2 }}>
                  Approved feedback is immutable. Further changes require a tracked revision workflow.
                </Alert>
              )}

              {/* Skill Ratings Breakdown */}
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5, mb: 2.5 }}>
                {[
                  { label: 'Technical Skills', val: latestVersion.ratings.technicalSkills },
                  { label: 'Problem Solving', val: latestVersion.ratings.problemSolving },
                  { label: 'Communication', val: latestVersion.ratings.communication },
                  { label: 'Relevant Experience', val: latestVersion.ratings.relevantExperience },
                  { label: 'Technical Knowledge', val: latestVersion.ratings.technicalKnowledge },
                  { label: 'Overall Rating', val: latestVersion.overallRating },
                ].map((item) => (
                  <Paper key={item.label} sx={{ p: 1.5, border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{item.label}</Typography>
                    <Typography variant="subtitle1" className="tabular-nums" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      {item.val} / 5.0
                    </Typography>
                  </Paper>
                ))}
              </Box>

              <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>Final Recommendation</Typography>
                <Box sx={{ mt: 0.5 }}>
                  <StatusBadge status={latestVersion.recommendation} size="md" />
                </Box>
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2.5 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>Strengths</Typography>
                  <Typography variant="body2" sx={{ mt: 0.25 }}>{latestVersion.strengths}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>Areas of Improvement</Typography>
                  <Typography variant="body2" sx={{ mt: 0.25 }}>{latestVersion.areasOfImprovement}</Typography>
                </Box>
                {latestVersion.additionalComments && (
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>Additional Comments</Typography>
                    <Typography variant="body2" sx={{ mt: 0.25 }}>{latestVersion.additionalComments}</Typography>
                  </Box>
                )}
              </Box>

              {/* Version & Approval History */}
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                Version & Approval History
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
                {activeFb.versions.map((ver) => (
                  <Box
                    key={ver.version}
                    sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border-subtle)', backgroundColor: 'var(--color-bg-subtle)' }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                        Version {ver.version} · {ver.recommendation} ({ver.overallRating}/5)
                      </Typography>
                      <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                        {formatDateTime(ver.submittedAt)}
                      </Typography>
                    </Box>
                    {ver.reviewAction && (
                      <Typography variant="caption" sx={{ color: 'var(--color-primary)', display: 'block', mt: 0.4 }}>
                        {ver.reviewAction} by {ver.reviewerName}: "{ver.reviewComments}"
                      </Typography>
                    )}
                  </Box>
                ))}
              </Box>

              {!activeFb.isLocked && (
                <TextField
                  label="Reviewer Approval / Correction Comments"
                  multiline
                  minRows={2}
                  fullWidth
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Enter approval remarks or specific items to revise..."
                />
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => setSelectedFb(null)}>Close</Button>
              {!activeFb.isLocked ? (
                <>
                  <Button
                    variant="outlined"
                    color="error"
                    onClick={() => handleAction('Returned for Correction')}
                  >
                    Return for Correction
                  </Button>
                  <Button
                    variant="outlined"
                    onClick={() => handleAction('Additional Information Requested')}
                  >
                    Request Additional Information
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<CheckCircleOutlineIcon fontSize="small" />}
                    onClick={() => handleAction('Approved')}
                  >
                    Approve Feedback
                  </Button>
                </>
              ) : (
                <Button
                  variant="contained"
                  startIcon={<AssessmentOutlinedIcon fontSize="small" />}
                  onClick={handleInitiateReport}
                >
                  Generate Candidate Report
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
      <Dialog open={Boolean(selectedSheet)} onClose={() => setSelectedSheet(null)} maxWidth="lg" fullWidth>
        {selectedSheet && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>Technical Evaluation Sheet — {selectedSheet.candidateName}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedSheet.evaluationId} · Evaluator: {selectedSheet.evaluatorName} · Client: {selectedSheet.clientName}
                </Typography>
              </Box>
              <StatusBadge status="Submitted" size="md" />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <Box sx={{ mb: 2, p: 2, border: '1px solid var(--color-border)', borderRadius: '8px', background: 'var(--color-success-soft)' }}>
                <Typography variant="body2"><strong>Candidate:</strong> {selectedSheet.candidateName} ({selectedSheet.candidateId})</Typography>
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
                    {selectedSheet.criteria.map((criterion, index) => (
                      <TableRow key={criterion.id}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>{criterion.criterion || '—'}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{criterion.rating ?? '—'} / 5</TableCell>
                        <TableCell>{criterion.remarks || '—'}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
                      <TableCell colSpan={2} sx={{ fontWeight: 800 }}>Calculated Overall Rating</TableCell>
                      <TableCell sx={{ fontWeight: 800, color: 'var(--color-primary)' }}>{selectedSheet.overallRating} / 5.0</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>

              <Alert severity="info" sx={{ borderRadius: '8px' }}>
                This report is preserved exactly as submitted by the evaluator. Administrative approval comments are tracked separately in version history.
              </Alert>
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
                onClick={() => void downloadSubmittedSheet(selectedSheet)}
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

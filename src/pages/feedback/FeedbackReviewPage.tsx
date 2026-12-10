import React, { useMemo, useState } from 'react';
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
  TextField,
  Typography,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { FeedbackRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';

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
      return true;
    });
  }, [feedbacks, currentUser, statusFilter]);

  const activeFb = selectedFb ? feedbacks.find((f) => f.id === selectedFb.id) || selectedFb : null;
  const latestVersion = activeFb?.versions[activeFb.versions.length - 1];

  const handleAction = (action: 'Approved' | 'Returned for Correction') => {
    if (!activeFb) return;
    if (action === 'Returned for Correction' && !reviewComment.trim()) {
      showToast('Please enter review comments explaining required corrections', 'error');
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
        toolbarExtras={
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 185 }}
          >
            <MenuItem value="All">All Feedback</MenuItem>
            <MenuItem value="Feedback Submitted">Feedback Submitted</MenuItem>
            <MenuItem value="Under Review">Under Review</MenuItem>
            <MenuItem value="Correction Required">Correction Required</MenuItem>
            <MenuItem value="Approved">Approved</MenuItem>
          </TextField>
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
    </PageTransition>
  );
};

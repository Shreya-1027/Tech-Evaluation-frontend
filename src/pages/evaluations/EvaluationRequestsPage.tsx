import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { EvaluationRecord, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const EvaluationRequestsPage: React.FC = () => {
  const { evaluations, candidates, requestEvaluation } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [statusFilter, setStatusFilter] = useState('All');
  const [newReqOpen, setNewReqOpen] = useState(false);
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [priority, setPriority] = useState<'Standard' | 'Priority' | 'Urgent'>('Standard');
  const [instructions, setInstructions] = useState('');

  const eligibleCandidates = candidates.filter((c) => c.evaluationStatus === 'Draft');

  const rows = useMemo(() => {
    return evaluations.filter((ev) => {
      if (
        currentUser?.role === UserRole.EVALUATOR_ADMIN &&
        (!currentUser.assignedDepartments.includes(ev.department) ||
          !currentUser.assignedMarkets.includes(ev.market))
      ) {
        return false;
      }
      if (statusFilter !== 'All' && ev.status !== statusFilter) return false;
      return true;
    });
  }, [evaluations, currentUser, statusFilter]);

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId) {
      showToast('Select a candidate first', 'error');
      return;
    }
    requestEvaluation(
      selectedCandidateId,
      instructions || 'Standard technical proficiency & architecture evaluation.',
      priority
    );
    showToast('Evaluation request submitted', 'success');
    setNewReqOpen(false);
    setSelectedCandidateId('');
    setInstructions('');
  };

  const columns: ColumnDef<EvaluationRecord>[] = [
    {
      id: 'id',
      label: 'Request ID',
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
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.appliedPosition}</Typography>
        </Box>
      ),
    },
    {
      id: 'dept',
      label: 'Department & Client',
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{r.department}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.clientName} · {r.market}</Typography>
        </Box>
      ),
    },
    {
      id: 'priority',
      label: 'Priority',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{r.priority}</Typography>,
    },
    {
      id: 'evaluator',
      label: 'Evaluator',
      render: (r) => <Typography variant="caption">{r.evaluatorName || 'Unassigned'}</Typography>,
    },
    {
      id: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: 'requested',
      label: 'Requested At',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
          {formatDateTime(r.requestedAt)}
        </Typography>
      ),
    },
    {
      id: 'action',
      label: 'Action',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Button size="small" variant="outlined" onClick={() => navigate(`/candidates/${r.candidateId}`)}>
            Profile
          </Button>
          {(currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN) &&
            ['Evaluation Requested', 'Pending Assignment'].includes(r.status) && (
              <Button size="small" variant="contained" onClick={() => navigate(`/matching?candidateId=${r.candidateId || r.id}`)}>
                Assign
              </Button>
            )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluation Requests
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Submit and track technical evaluation requests across Domestic, US, and UK pipelines
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          disabled={eligibleCandidates.length === 0}
          onClick={() => {
            setSelectedCandidateId(eligibleCandidates[0]?.id || '');
            setNewReqOpen(true);
          }}
        >
          New Evaluation Request
        </Button>
      </Box>

      <DataTable
        rows={rows}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search requests by candidate, client, or evaluator..."
        searchFilter={(r, q) =>
          r.candidateName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q) ||
          (r.evaluatorName || '').toLowerCase().includes(q)
        }
        toolbarExtras={
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="All">All Statuses</MenuItem>
            <MenuItem value="Evaluation Requested">Evaluation Requested</MenuItem>
            <MenuItem value="Pending Assignment">Pending Assignment</MenuItem>
            <MenuItem value="Scheduled">Scheduled</MenuItem>
            <MenuItem value="Awaiting Feedback">Awaiting Feedback</MenuItem>
            <MenuItem value="Feedback Submitted">Feedback Submitted</MenuItem>
            <MenuItem value="Approved">Approved</MenuItem>
          </TextField>
        }
      />

      <Dialog open={newReqOpen} onClose={() => setNewReqOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSubmitRequest}>
          <DialogTitle sx={{ fontWeight: 700 }}>Create Evaluation Request</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Draft Candidate"
              value={selectedCandidateId}
              onChange={(e) => setSelectedCandidateId(e.target.value)}
              required
            >
              {eligibleCandidates.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name} — {c.appliedPosition} ({c.clientName})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'Standard' | 'Priority' | 'Urgent')}
            >
              <MenuItem value="Standard">Standard</MenuItem>
              <MenuItem value="Priority">Priority</MenuItem>
              <MenuItem value="Urgent">Urgent</MenuItem>
            </TextField>
            <TextField
              label="Evaluation Instructions"
              multiline
              minRows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Specify key architecture, coding, or system design topics to cover..."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setNewReqOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Submit Request</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

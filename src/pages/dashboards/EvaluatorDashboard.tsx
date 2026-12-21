import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Box,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { StatCard } from '../../components/StatCard';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { useTablePagination } from '../../hooks/useTablePagination';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, InterviewDto } from '../../types';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';

type DashboardCardFilter = 'total' | 'pending' | 'completed';

function getRecruiterName(interview: InterviewDto): string {
  const invitedBy = interview.inviteSentBy?.trim();
  if (!invitedBy) return '—';
  return invitedBy.replace(/\s*\(Recruiter\)\s*$/i, '') || '—';
}

export const EvaluatorDashboard: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<EvaluatorProfileDto | null>(null);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [selectedCard, setSelectedCard] = useState<DashboardCardFilter>('total');

  const loadData = useCallback(async () => {
    try {
      const [evRes, intRes] = await Promise.all([
        evaluatorId ? evaluatorsApi.get(evaluatorId) : evaluatorsApi.list().then((r) => ({ evaluator: r.evaluators[0] })),
        interviewsApi.list(),
      ]);
      setProfile(evRes.evaluator || null);
      setInterviews(intRes.interviews);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluator dashboard', 'error');
    }
  }, [evaluatorId, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const evalTz = profile?.timezone || currentUser?.timezone || 'Asia/Kolkata';

  const filteredInterviews = useMemo(() => {
    return interviews.filter((ev) => {
      if (!appliedFromDate && !appliedToDate) return true;
      const dateKey = getLocalDateKey(ev.scheduledStart || ev.requestedAt, ev.timezone || evalTz);
      if (!dateKey) return false;
      if (appliedFromDate && dateKey < appliedFromDate) return false;
      if (appliedToDate && dateKey > appliedToDate) return false;
      return true;
    });
  }, [interviews, appliedFromDate, appliedToDate, evalTz]);

  const upcomingInterviews = useMemo(
    () => filteredInterviews.filter((i) => ['Scheduled', 'Upcoming', 'Rescheduled', 'In Progress'].includes(i.status)),
    [filteredInterviews]
  );

  const completedInterviews = useMemo(
    () => filteredInterviews.filter((i) => i.status === 'Completed'),
    [filteredInterviews]
  );

  const selectedCardHeading =
    selectedCard === 'pending'
      ? 'Pending Interviews'
      : selectedCard === 'completed'
        ? 'Completed Interviews'
        : 'Total Interviews';

  const visibleInterviews =
    selectedCard === 'pending'
      ? upcomingInterviews
      : selectedCard === 'completed'
        ? completedInterviews
        : filteredInterviews;

  const {
    page,
    rowsPerPage,
    pagedRows,
    setPage,
    resetPage,
    handleRowsPerPageChange,
  } = useTablePagination(visibleInterviews);

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {profile
              ? `${profile.name} · ${profile.employeeId} · ${profile.department} · ${profile.timezone} · Status: ${profile.availabilityStatus}`
              : 'Manage your profile, availability, and interviews'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 1.5 }}>
          <DateRangeFilter
            autoApply
            label=""
            clearIcon={<SyncOutlinedIcon fontSize="small" />}
            clearTooltip="Reset Date Filter"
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
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2, mb: 3 }}>
        <Box
          sx={{
            borderRadius: '12px',
            outline: selectedCard === 'total' ? '2px solid var(--color-primary)' : 'none',
            outlineOffset: '1px',
          }}
        >
          <StatCard
            label="Total Interviews"
            value={filteredInterviews.length}
            icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />}
            onClick={() => {
              setSelectedCard('total');
              resetPage();
            }}
          />
        </Box>
        <Box
          sx={{
            borderRadius: '12px',
            outline: selectedCard === 'pending' ? '2px solid var(--color-pending)' : 'none',
            outlineOffset: '1px',
          }}
        >
          <StatCard
            label="Pending Interviews"
            value={upcomingInterviews.length}
            icon={<CalendarMonthOutlinedIcon fontSize="small" />}
            accentTone="pending"
            onClick={() => {
              setSelectedCard('pending');
              resetPage();
            }}
          />
        </Box>
        <Box
          sx={{
            borderRadius: '12px',
            outline: selectedCard === 'completed' ? '2px solid var(--color-success)' : 'none',
            outlineOffset: '1px',
          }}
        >
          <StatCard
            label="Completed Interviews"
            value={completedInterviews.length}
            icon={<CheckCircleOutlineIcon fontSize="small" />}
            accentTone="success"
            onClick={() => {
              setSelectedCard('completed');
              resetPage();
            }}
          />
        </Box>
      </Box>

      <Paper sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
          {selectedCardHeading}
        </Typography>
        <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 720 }}>
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700, width: 70 }}>Sr. No.</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Candidate Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Client</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Recruiter Name</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Date and Time</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {pagedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                    No records found in {selectedCardHeading.toLowerCase()}.
                  </TableCell>
                </TableRow>
              ) : (
                pagedRows.map((ev, idx) => (
                  <TableRow key={ev.id} hover>
                    <TableCell className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                      {page * rowsPerPage + idx + 1}
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{ev.candidateName}</TableCell>
                    <TableCell>{ev.appliedPosition}</TableCell>
                    <TableCell><ClientName name={ev.clientName} /></TableCell>
                    <TableCell>{getRecruiterName(ev)}</TableCell>
                    <TableCell className="font-mono-tabular">
                      {ev.scheduledStart ? formatDateTime(ev.scheduledStart, ev.timezone || evalTz) : 'Awaiting Slot'}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={visibleInterviews.length}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={setPage}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      </Paper>
    </PageTransition>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Chip,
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
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { clientsApi, evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { TeAdminAssignCandidateDialog } from '../evaluators/TeAdminAssignCandidateDialog';

type WorkloadRange = 'today' | 'tomorrow' | 'week' | 'custom';

type WorkloadScheduleItem = {
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientId: string;
  clientName: string;
  appliedPosition: string;
  requiredExperienceYears: number;
  interviewStatus: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  durationMins: number;
  timezone: string;
  completionOutcome: string | null;
  candidateDecision: string | null;
  assignmentDate: string | null;
  localDate: string;
};

type WorkloadEvaluatorRow = {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  timezone: string;
  availabilityStatus: string;
  maxInterviewsPerDay: number;
  maxWeeklyLoad: number;
  currentLoad: number;
  primarySkills: string[];
  totalAssignedCandidates: number;
  assignedNotScheduled: number;
  scheduledToday: number;
  completedToday: number;
  pendingToday: number;
  inProgressToday: number;
  upcomingInterviews: number;
  remainingCapacity: number;
  atCapacity: boolean;
  schedule: WorkloadScheduleItem[];
};

type WorkloadSummary = {
  totalActiveEvaluators: number;
  candidatesScheduledToday: number;
  interviewsCompletedToday: number;
  interviewsPendingToday: number;
  unassignedCandidates: number;
  evaluatorsAtCapacity: number;
};

const SUMMARY_CARDS: Array<{
  key: keyof WorkloadSummary;
  label: string;
  hint: string;
  accent: string;
  soft: string;
}> = [
  {
    key: 'totalActiveEvaluators',
    label: 'Total Active Evaluators',
    hint: 'Active evaluator profiles',
    accent: 'var(--color-primary)',
    soft: 'color-mix(in srgb, var(--color-primary) 8%, #fff)',
  },
  {
    key: 'candidatesScheduledToday',
    label: 'Candidates Scheduled',
    hint: 'In selected period',
    accent: '#2563EB',
    soft: 'color-mix(in srgb, #2563EB 8%, #fff)',
  },
  {
    key: 'interviewsCompletedToday',
    label: 'Interviews Completed',
    hint: 'Excludes incomplete/cancelled',
    accent: '#15803D',
    soft: 'color-mix(in srgb, #15803D 8%, #fff)',
  },
  {
    key: 'interviewsPendingToday',
    label: 'Interviews Pending',
    hint: 'Scheduled / in progress',
    accent: '#B45309',
    soft: 'color-mix(in srgb, #F59E0B 10%, #fff)',
  },
  {
    key: 'unassignedCandidates',
    label: 'Unassigned Candidates',
    hint: 'Awaiting evaluator assignment',
    accent: '#C2410C',
    soft: 'color-mix(in srgb, #F97316 10%, #fff)',
  },
  {
    key: 'evaluatorsAtCapacity',
    label: 'Evaluators at Capacity',
    hint: 'At or over daily max',
    accent: '#7C3AED',
    soft: 'color-mix(in srgb, #8B5CF6 9%, #fff)',
  },
];

const STATUS_OPTIONS = [
  'All',
  'Scheduled',
  'In Progress',
  'Completed',
  'Cancelled',
  'Rescheduled',
  'Pending Assignment',
  'Evaluation Requested',
  'Upcoming',
];

export const EvaluatorDailyWorkloadPanel: React.FC<{
  hideTitle?: boolean;
  allowAssign?: boolean;
  selfEvaluatorId?: string | null;
}> = ({ hideTitle = false, allowAssign = false, selfEvaluatorId = null }) => {
  const { showToast } = useToast();
  const defaultTz = 'Asia/Kolkata';
  const [range, setRange] = useState<WorkloadRange>('today');
  const [dateFrom, setDateFrom] = useState(() => getLocalDateKey(new Date().toISOString(), defaultTz));
  const [dateTo, setDateTo] = useState(() => getLocalDateKey(new Date().toISOString(), defaultTz));
  const [evaluatorFilter, setEvaluatorFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [clientFilter, setClientFilter] = useState('All');
  const [jobIdFilter, setJobIdFilter] = useState('');
  const [search, setSearch] = useState('');
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);
  const [evaluatorOptions, setEvaluatorOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [summary, setSummary] = useState<WorkloadSummary | null>(null);
  const [evaluators, setEvaluators] = useState<WorkloadEvaluatorRow[]>([]);
  const [rangeLabel, setRangeLabel] = useState('Today');
  const [loading, setLoading] = useState(false);
  const [selectedEvaluator, setSelectedEvaluator] = useState<WorkloadEvaluatorRow | null>(null);
  const [selectedInterview, setSelectedInterview] = useState<WorkloadScheduleItem | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const loadWorkload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await interviewsApi.dailyWorkload({
        range,
        dateFrom: range === 'custom' ? dateFrom : undefined,
        dateTo: range === 'custom' ? dateTo : undefined,
        timezone: defaultTz,
        evaluatorId: evaluatorFilter !== 'All' ? evaluatorFilter : undefined,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        clientId: clientFilter !== 'All' ? clientFilter : undefined,
        jobId: jobIdFilter.trim() || undefined,
        search: search.trim() || undefined,
      });
      const nextEvaluators = Array.isArray(res.evaluators)
        ? res.evaluators.map((row) => ({
            ...row,
            primarySkills: Array.isArray(row.primarySkills) ? row.primarySkills : [],
            schedule: Array.isArray(row.schedule) ? row.schedule : [],
            totalAssignedCandidates: row.totalAssignedCandidates ?? 0,
            assignedNotScheduled: row.assignedNotScheduled ?? 0,
            scheduledToday: row.scheduledToday ?? 0,
            completedToday: row.completedToday ?? 0,
            pendingToday: row.pendingToday ?? 0,
            inProgressToday: row.inProgressToday ?? 0,
            upcomingInterviews: row.upcomingInterviews ?? 0,
            remainingCapacity: row.remainingCapacity ?? 0,
            maxInterviewsPerDay: row.maxInterviewsPerDay ?? 0,
            atCapacity: Boolean(row.atCapacity),
          }))
        : [];
      setSummary(
        res.summary || {
          totalActiveEvaluators: 0,
          candidatesScheduledToday: 0,
          interviewsCompletedToday: 0,
          interviewsPendingToday: 0,
          unassignedCandidates: 0,
          evaluatorsAtCapacity: 0,
        }
      );
      setEvaluators(nextEvaluators);
      setRangeLabel(res.rangeLabel || 'Today');
      setSelectedEvaluator((prev) => {
        if (!prev) return null;
        return nextEvaluators.find((row) => row.evaluatorId === prev.evaluatorId) || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluator workload', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, dateFrom, dateTo, evaluatorFilter, statusFilter, clientFilter, jobIdFilter, search, showToast]);

  useEffect(() => {
    void loadWorkload();
  }, [loadWorkload]);

  useTeAdminAccountSync(() => {
    void loadWorkload();
  });

  useEffect(() => {
    clientsApi
      .list()
      .then((res) => setClients((res.clients || []).map((client) => ({ id: client.id, name: client.name }))))
      .catch(() => setClients([]));
    evaluatorsApi
      .list()
      .then((res) =>
        setEvaluatorOptions(
          (res.evaluators || [])
            .filter((evaluator) => evaluator.active && evaluator.profileStatus === 'Active')
            .map((evaluator) => ({
              id: evaluator.id,
              label: `${evaluator.name} (${evaluator.employeeId || '—'})`,
            }))
        )
      )
      .catch(() => setEvaluatorOptions([]));
  }, []);

  const columns: ColumnDef<WorkloadEvaluatorRow>[] = [
    {
      id: 'evaluator',
      label: 'Evaluator',
      minWidth: 190,
      sortable: true,
      sortValue: (row) => row.evaluatorName,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.evaluatorName}</Typography>
          <Typography variant="caption" color="text.secondary" className="font-mono-tabular">
            {row.employeeId || '—'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'skills',
      label: 'Primary Skills',
      minWidth: 180,
      render: (row) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {(row.primarySkills || []).length === 0 ? (
            <Typography variant="caption" color="text.secondary">—</Typography>
          ) : (
            (row.primarySkills || []).map((skill) => (
              <Chip
                key={skill}
                size="small"
                label={skill}
                sx={{
                  height: 22,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  bgcolor: 'color-mix(in srgb, var(--color-primary) 7%, #F8FAF9)',
                  border: '1px solid color-mix(in srgb, var(--color-primary) 16%, var(--color-border-subtle))',
                  color: 'color-mix(in srgb, var(--color-primary) 55%, var(--color-text-primary))',
                  '& .MuiChip-label': { px: 0.7 },
                }}
              />
            ))
          )}
        </Box>
      ),
    },
    {
      id: 'assigned',
      label: 'Assigned',
      align: 'center',
      sortable: true,
      sortValue: (row) => row.totalAssignedCandidates,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.totalAssignedCandidates}</Typography>
          {row.assignedNotScheduled > 0 && (
            <Typography variant="caption" color="text.secondary">{row.assignedNotScheduled} unscheduled</Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'scheduled',
      label: 'Scheduled',
      align: 'center',
      sortable: true,
      sortValue: (row) => row.scheduledToday,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 700, color: row.scheduledToday > 0 ? '#2563EB' : 'inherit' }}>
          {row.scheduledToday}
        </Typography>
      ),
    },
    {
      id: 'completed',
      label: 'Completed',
      align: 'center',
      sortable: true,
      sortValue: (row) => row.completedToday,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 700, color: row.completedToday > 0 ? '#15803D' : 'var(--color-text-secondary)' }}>
          {row.completedToday}
        </Typography>
      ),
    },
    {
      id: 'pending',
      label: 'Pending',
      align: 'center',
      sortable: true,
      sortValue: (row) => row.pendingToday,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 700, color: row.pendingToday > 0 ? '#B45309' : 'var(--color-text-secondary)' }}>
          {row.pendingToday}
        </Typography>
      ),
    },
    {
      id: 'upcoming',
      label: 'Upcoming',
      align: 'center',
      sortable: true,
      sortValue: (row) => row.upcomingInterviews,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 600, color: row.upcomingInterviews > 0 ? '#0F766E' : 'var(--color-text-secondary)' }}>
          {row.upcomingInterviews}
        </Typography>
      ),
    },
    {
      id: 'capacity',
      label: 'Capacity',
      minWidth: 120,
      render: (row) => (
        <Box>
          <Typography
            variant="body2"
            sx={{ fontWeight: 700, color: row.atCapacity ? '#B45309' : 'color-mix(in srgb, var(--color-primary) 70%, var(--color-text-primary))' }}
          >
            {row.remainingCapacity} left
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.scheduledToday}/{row.maxInterviewsPerDay} used
          </Typography>
          {row.atCapacity && (
            <Chip
              size="small"
              label="At capacity"
              sx={{
                mt: 0.5,
                height: 20,
                fontSize: '0.65rem',
                fontWeight: 700,
                bgcolor: 'color-mix(in srgb, #F59E0B 14%, #fff)',
                border: '1px solid color-mix(in srgb, #F59E0B 35%, transparent)',
                color: '#B45309',
              }}
            />
          )}
        </Box>
      ),
    },
    {
      id: 'availability',
      label: 'Availability',
      render: (row) => <StatusBadge status={row.availabilityStatus} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Button
          size="small"
          variant="outlined"
          startIcon={<VisibilityOutlinedIcon fontSize="small" />}
          onClick={(event) => {
            event.stopPropagation();
            setSelectedEvaluator(row);
          }}
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            borderRadius: '8px',
            borderColor: 'color-mix(in srgb, var(--color-primary) 28%, var(--color-border))',
            color: 'var(--color-primary)',
            bgcolor: 'color-mix(in srgb, var(--color-primary) 5%, #fff)',
            '&:hover': {
              borderColor: 'var(--color-primary)',
              bgcolor: 'color-mix(in srgb, var(--color-primary) 10%, #fff)',
            },
          }}
        >
          View Details
        </Button>
      ),
    },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {!hideTitle && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.25 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluator Daily Workload & Candidate Schedule</Typography>
          {allowAssign && (
            <Button
              size="small"
              variant="contained"
              startIcon={<HowToRegOutlinedIcon />}
              onClick={() => setAssignOpen(true)}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', boxShadow: 'none' }}
            >
              Assign Candidate
            </Button>
          )}
        </Box>
      )}

      {hideTitle && allowAssign && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button
            size="small"
            variant="contained"
            startIcon={<HowToRegOutlinedIcon />}
            onClick={() => setAssignOpen(true)}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', boxShadow: 'none' }}
          >
            Assign Candidate
            {summary?.unassignedCandidates ? ` (${summary.unassignedCandidates})` : ''}
          </Button>
        </Box>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', xl: 'repeat(6, 1fr)' }, gap: 1.5 }}>
        {SUMMARY_CARDS.map((card) => (
          <Paper
            key={card.key}
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '14px',
              background: `linear-gradient(165deg, ${card.soft} 0%, #fff 72%)`,
              borderColor: `color-mix(in srgb, ${card.accent} 18%, var(--color-border-subtle))`,
              boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
            }}
          >
            <Typography variant="h5" sx={{ fontWeight: 800, color: card.accent, lineHeight: 1.1 }}>
              {summary?.[card.key] ?? (loading ? '—' : 0)}
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mt: 0.6, color: 'var(--color-text-primary)' }}>
              {card.label}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>{card.hint}</Typography>
          </Paper>
        ))}
      </Box>

      <Paper
        sx={{
          p: 2,
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '16px',
          background: 'linear-gradient(180deg, color-mix(in srgb, var(--color-primary) 3%, #fff) 0%, #fff 48%)',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          '& .MuiOutlinedInput-root': {
            borderRadius: '10px',
            backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, #fff)',
          },
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center', mb: 2 }}>
          {([
            ['today', 'Today'],
            ['tomorrow', 'Tomorrow'],
            ['week', 'This Week'],
            ['custom', 'Custom'],
          ] as Array<[WorkloadRange, string]>).map(([value, label]) => (
            <Button
              key={value}
              size="small"
              variant={range === value ? 'contained' : 'outlined'}
              onClick={() => setRange(value)}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                borderRadius: '8px',
                ...(range === value
                  ? { boxShadow: 'none' }
                  : {
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-text-secondary)',
                      bgcolor: '#fff',
                      '&:hover': {
                        borderColor: 'color-mix(in srgb, var(--color-primary) 35%, var(--color-border))',
                        bgcolor: 'color-mix(in srgb, var(--color-primary) 5%, #fff)',
                      },
                    }),
              }}
            >
              {label}
            </Button>
          ))}
          {range === 'custom' && (
            <>
              <TextField size="small" type="date" label="From" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              <TextField size="small" type="date" label="To" value={dateTo} onChange={(event) => setDateTo(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            </>
          )}
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(5, minmax(0, 1fr))' }, gap: 1.5 }}>
          <TextField size="small" label="Search" placeholder="Evaluator, employee ID, candidate..." value={search} onChange={(event) => setSearch(event.target.value)} />
          <TextField select size="small" label="Evaluator" value={evaluatorFilter} onChange={(event) => setEvaluatorFilter(event.target.value)}>
            <MenuItem value="All">All Evaluators</MenuItem>
            {evaluatorOptions.map((option) => (
              <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Interview Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {STATUS_OPTIONS.map((status) => (
              <MenuItem key={status} value={status}>{status === 'All' ? 'All Statuses' : status}</MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Client" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)}>
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((client) => (
              <MenuItem key={client.id} value={client.id}><ClientName name={client.name} /></MenuItem>
            ))}
          </TextField>
          <TextField size="small" label="Job ID" placeholder="Filter by job ID" value={jobIdFilter} onChange={(event) => setJobIdFilter(event.target.value)} />
        </Box>
      </Paper>

      <Paper
        sx={{
          p: { xs: 2, md: 2.5 },
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '16px',
          background: '#fff',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
        }}
      >
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }}>Evaluator-wise Workload</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
            One row per active evaluator for {rangeLabel}. Cancelled interviews are excluded from pending and completed counts.
          </Typography>
        </Box>
        <Box sx={{ overflowX: 'auto' }}>
          <DataTable
            rows={evaluators}
            columns={columns}
            getRowId={(row) => row.evaluatorId}
            searchPlaceholder="Search evaluator name or employee ID..."
            searchFilter={(row, query) =>
              (row.evaluatorName || '').toLowerCase().includes(query) ||
              (row.employeeId || '').toLowerCase().includes(query) ||
              (row.primarySkills || []).some((skill) => skill.toLowerCase().includes(query))
            }
            defaultRowsPerPage={8}
            onRowClick={(row) => setSelectedEvaluator(row)}
          />
        </Box>
      </Paper>

      <Dialog open={Boolean(selectedEvaluator)} onClose={() => setSelectedEvaluator(null)} maxWidth="lg" fullWidth>
        {selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              {selectedEvaluator.evaluatorName} · Daily Schedule
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                {selectedEvaluator.employeeId || 'No employee ID'} · {rangeLabel} · {selectedEvaluator.availabilityStatus} · Capacity {selectedEvaluator.scheduledToday}/{selectedEvaluator.maxInterviewsPerDay}
              </Typography>
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1, mb: 2 }}>
                {[
                  ['Scheduled', selectedEvaluator.scheduledToday],
                  ['Completed', selectedEvaluator.completedToday],
                  ['Pending', selectedEvaluator.pendingToday],
                  ['Unscheduled assigned', selectedEvaluator.assignedNotScheduled],
                ].map(([label, value]) => (
                  <Paper key={String(label)} variant="outlined" sx={{ p: 1.25, borderRadius: '8px' }}>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>{value}</Typography>
                  </Paper>
                ))}
              </Box>

              {(selectedEvaluator.schedule || []).length === 0 ? (
                <Alert severity="info">No candidate interviews in this period for the selected evaluator.</Alert>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {(selectedEvaluator.schedule || []).map((item) => (
                    <Paper
                      key={item.interviewId}
                      variant="outlined"
                      sx={{
                        p: 1.5,
                        borderRadius: '10px',
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', md: '1.4fr 1fr 1fr auto' },
                        gap: 1,
                        alignItems: 'center',
                      }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.candidateName}</Typography>
                        <Typography variant="caption" color="text.secondary" className="font-mono-tabular">
                          {item.candidateId} · {item.appliedPosition || 'Role not specified'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          <ClientName name={item.clientName} /> · Exp {item.requiredExperienceYears}y
                        </Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary">Interview</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {item.scheduledStart
                            ? formatDateTime(item.scheduledStart, item.timezone || defaultTz)
                            : 'Not scheduled'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {item.durationMins ? `${item.durationMins} mins` : '—'} · Assigned {item.assignmentDate ? formatDateTime(item.assignmentDate, defaultTz) : '—'}
                        </Typography>
                      </Box>
                      <Box>
                        <StatusBadge status={item.interviewStatus} />
                        {item.completionOutcome && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                            {item.completionOutcome}
                            {item.candidateDecision ? ` · ${item.candidateDecision}` : ''}
                          </Typography>
                        )}
                      </Box>
                      <Button size="small" variant="outlined" onClick={() => setSelectedInterview(item)}>
                        Open Details
                      </Button>
                    </Paper>
                  ))}
                </Box>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelectedEvaluator(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={Boolean(selectedInterview)} onClose={() => setSelectedInterview(null)} maxWidth="sm" fullWidth>
        {selectedInterview && selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Candidate Assignment Details</DialogTitle>
            <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              <Typography variant="body2"><strong>Candidate:</strong> {selectedInterview.candidateName} ({selectedInterview.candidateId})</Typography>
              <Typography variant="body2"><strong>Client / Role:</strong> <ClientName name={selectedInterview.clientName} /> · {selectedInterview.appliedPosition || '—'}</Typography>
              <Typography variant="body2"><strong>Required experience:</strong> {selectedInterview.requiredExperienceYears} years</Typography>
              <Divider />
              <Typography variant="body2"><strong>Assigned evaluator:</strong> {selectedEvaluator.evaluatorName} ({selectedEvaluator.employeeId || '—'})</Typography>
              <Typography variant="body2"><strong>Assignment date:</strong> {selectedInterview.assignmentDate ? formatDateTime(selectedInterview.assignmentDate, defaultTz) : '—'}</Typography>
              <Typography variant="body2"><strong>Interview schedule:</strong> {selectedInterview.scheduledStart ? formatDateTime(selectedInterview.scheduledStart, selectedInterview.timezone || defaultTz) : 'Not scheduled'}</Typography>
              <Typography variant="body2"><strong>Duration:</strong> {selectedInterview.durationMins ? `${selectedInterview.durationMins} minutes` : '—'}</Typography>
              <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <strong>Status:</strong> <StatusBadge status={selectedInterview.interviewStatus} />
              </Typography>
              {selectedInterview.completionOutcome && (
                <Typography variant="body2"><strong>Completion:</strong> {selectedInterview.completionOutcome}{selectedInterview.candidateDecision ? ` · ${selectedInterview.candidateDecision}` : ''}</Typography>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelectedInterview(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {allowAssign && (
        <TeAdminAssignCandidateDialog
          open={assignOpen}
          selfEvaluatorId={selfEvaluatorId}
          onClose={() => setAssignOpen(false)}
          onAssigned={async () => {
            setAssignOpen(false);
            await loadWorkload();
          }}
        />
      )}
    </Box>
  );
};

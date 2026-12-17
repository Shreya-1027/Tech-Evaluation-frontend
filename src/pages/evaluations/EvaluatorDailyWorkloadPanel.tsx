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
import { JOB_MASTER } from '../../mock-data/jobMaster';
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
  const [evaluators, setEvaluators] = useState<WorkloadEvaluatorRow[]>([]);
  const [rangeLabel, setRangeLabel] = useState('Today');
  const [selectedEvaluator, setSelectedEvaluator] = useState<WorkloadEvaluatorRow | null>(null);
  const [selectedInterview, setSelectedInterview] = useState<WorkloadScheduleItem | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<{
    evaluatorId: string;
    evaluatorName: string;
    timezone: string;
  } | null>(null);

  const canAssignFromRow = (row: WorkloadEvaluatorRow) =>
    allowAssign
    && row.availabilityStatus === 'Available'
    && !row.atCapacity
    && row.remainingCapacity > 0;

  const openAssignForEvaluator = (row: WorkloadEvaluatorRow) => {
    setAssignTarget({
      evaluatorId: row.evaluatorId,
      evaluatorName: row.evaluatorName,
      timezone: row.timezone || defaultTz,
    });
    setAssignOpen(true);
  };

  const loadWorkload = useCallback(async () => {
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
      setEvaluators(nextEvaluators);
      setRangeLabel(res.rangeLabel || 'Today');
      setSelectedEvaluator((prev) => {
        if (!prev) return null;
        return nextEvaluators.find((row) => row.evaluatorId === prev.evaluatorId) || null;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluator workload', 'error');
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
      render: (row) => {
        const noAssignments = row.totalAssignedCandidates === 0;
        const lowWorkload = !noAssignments && row.remainingCapacity > 0 && row.scheduledToday <= Math.max(1, Math.floor(row.maxInterviewsPerDay / 3));
        return (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.evaluatorName}</Typography>
            <Typography variant="caption" color="text.secondary" className="font-mono-tabular">
              {row.employeeId || '—'}
            </Typography>
            {allowAssign && (noAssignments || lowWorkload) && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                {noAssignments && (
                  <Chip
                    size="small"
                    label="No assignments"
                    sx={{
                      height: 18,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      bgcolor: 'color-mix(in srgb, #F97316 12%, #fff)',
                      border: '1px solid color-mix(in srgb, #F97316 30%, transparent)',
                      color: '#C2410C',
                      '& .MuiChip-label': { px: 0.6 },
                    }}
                  />
                )}
                {lowWorkload && (
                  <Chip
                    size="small"
                    label="Low workload"
                    sx={{
                      height: 18,
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      bgcolor: 'color-mix(in srgb, #0EA5E9 10%, #fff)',
                      border: '1px solid color-mix(in srgb, #0EA5E9 28%, transparent)',
                      color: '#0369A1',
                      '& .MuiChip-label': { px: 0.6 },
                    }}
                  />
                )}
              </Box>
            )}
          </Box>
        );
      },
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
      minWidth: 120,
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
            fontSize: '0.72rem',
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
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluator Daily Workload & Candidate Schedule</Typography>
        </Box>
      )}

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
          <TextField
            select
            size="small"
            label="Job ID"
            value={jobIdFilter}
            onChange={(event) => setJobIdFilter(event.target.value)}
          >
            <MenuItem value="">All Jobs</MenuItem>
            {JOB_MASTER.filter((job) => job.status === 'Open').map((job) => (
              <MenuItem key={job.id} value={job.id}>
                {job.id} · {job.title}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        {jobIdFilter && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
            {(() => {
              const job = JOB_MASTER.find((item) => item.id === jobIdFilter);
              if (!job) return null;
              return `${job.clientName} · ${job.department} · ${job.experienceYears}+ yrs · ${job.primarySkills.join(', ')}`;
            })()}
          </Typography>
        )}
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
              {selectedEvaluator.evaluatorName} · Workload & Schedule
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                {selectedEvaluator.employeeId || 'No employee ID'} · {rangeLabel} · {selectedEvaluator.timezone || defaultTz}
              </Typography>
            </DialogTitle>
            <DialogContent dividers>
              <Box
                sx={{
                  mb: 2,
                  p: 1.5,
                  borderRadius: '12px',
                  border: '1px solid var(--color-border-subtle)',
                  bgcolor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, #fff)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                }}
              >
                <Box sx={{ minWidth: 0, flex: '1 1 240px' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                    Skills
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.6 }}>
                    {(selectedEvaluator.primarySkills || []).length === 0 ? (
                      <Typography variant="body2" color="text.secondary">No primary skills listed</Typography>
                    ) : (
                      (selectedEvaluator.primarySkills || []).map((skill) => (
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
                          }}
                        />
                      ))
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                  <StatusBadge status={selectedEvaluator.availabilityStatus} />
                  <Chip
                    size="small"
                    label={`Capacity ${selectedEvaluator.remainingCapacity} left · ${selectedEvaluator.scheduledToday}/${selectedEvaluator.maxInterviewsPerDay}`}
                    sx={{
                      height: 24,
                      fontWeight: 700,
                      fontSize: '0.7rem',
                      bgcolor: selectedEvaluator.atCapacity
                        ? 'color-mix(in srgb, #F59E0B 14%, #fff)'
                        : 'color-mix(in srgb, var(--color-primary) 8%, #fff)',
                      border: '1px solid var(--color-border-subtle)',
                      color: selectedEvaluator.atCapacity ? '#B45309' : 'var(--color-text-primary)',
                    }}
                  />
                  <Chip
                    size="small"
                    label={`Assigned ${selectedEvaluator.totalAssignedCandidates}`}
                    sx={{ height: 24, fontWeight: 700, fontSize: '0.7rem', bgcolor: '#fff', border: '1px solid var(--color-border-subtle)' }}
                  />
                </Box>
              </Box>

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

              <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1 }}>
                Existing bookings · {rangeLabel}
              </Typography>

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

              {allowAssign && !canAssignFromRow(selectedEvaluator) && (
                <Alert severity="warning" sx={{ mt: 2, borderRadius: '10px' }}>
                  {selectedEvaluator.availabilityStatus !== 'Available'
                    ? `This evaluator is ${selectedEvaluator.availabilityStatus.toLowerCase()} and cannot receive new assignments right now.`
                    : 'This evaluator is at capacity for the selected period.'}
                </Alert>
              )}
            </DialogContent>
            <DialogActions>
              {canAssignFromRow(selectedEvaluator) && (
                <Button
                  variant="contained"
                  startIcon={<HowToRegOutlinedIcon />}
                  onClick={() => openAssignForEvaluator(selectedEvaluator)}
                  sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}
                >
                  Assign Candidate
                </Button>
              )}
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
          lockedEvaluatorId={assignTarget?.evaluatorId || null}
          lockedEvaluatorName={assignTarget?.evaluatorName || null}
          lockedTimezone={assignTarget?.timezone || null}
          onClose={() => {
            setAssignOpen(false);
            setAssignTarget(null);
          }}
          onAssigned={async () => {
            setAssignOpen(false);
            setAssignTarget(null);
            await loadWorkload();
          }}
        />
      )}
    </Box>
  );
};

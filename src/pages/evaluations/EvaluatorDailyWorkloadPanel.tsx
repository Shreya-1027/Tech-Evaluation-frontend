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
import { useDebounced, useReportQuery, useServerTable } from '../../hooks/useReportQuery';
import { PeriodQuery, ReportFilterOptions, reportCenterApi, WorkloadQuery } from '../../services/reportCenterApi';
import { JOB_MASTER } from '../../mock-data/jobMaster';
import { formatDateTime, getLocalDateKey } from '../../utils/formatters';
import { TeAdminAssignCandidateDialog } from '../evaluators/TeAdminAssignCandidateDialog';

type WorkloadRange = 'period' | 'today' | 'tomorrow' | 'week' | 'custom';

const REPORTING_RANGES: Record<Exclude<WorkloadRange, 'period'>, string> = {
  today: 'Today',
  tomorrow: 'Tomorrow',
  week: 'Next 7 Days',
  custom: 'Custom',
};

/** Opt-in mode used by the Reports & Analytics Center. */
export interface WorkloadReporting {
  /** Global reporting period, or null while the custom range is invalid. */
  period: PeriodQuery | null;
  version: number;
  onAssigned: () => void;
}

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
  rescheduled?: boolean;
};

type WorkloadEvaluatorRow = {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  timezone: string;
  availabilityStatus: string;
  workloadStatus?: string;
  availableSlots?: number;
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
  totalCapacity?: number;
  bookedInPeriod?: number;
  usedCapacity?: number;
  nextAvailableSlot?: string | null;
  unavailableReason?: string;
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
  reporting?: WorkloadReporting;
}> = ({ hideTitle = false, allowAssign = false, selfEvaluatorId = null, reporting }) => {
  const { showToast } = useToast();
  const defaultTz = 'Asia/Kolkata';
  const [range, setRange] = useState<WorkloadRange>(reporting ? 'period' : 'today');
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
    initialSlot?: string | null;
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
      initialSlot: reporting ? row.nextAvailableSlot : null,
    });
    setAssignOpen(true);
  };

  const reportingMode = Boolean(reporting);
  const globalKey = reportingMode ? JSON.stringify(reporting?.period ?? null) : '';
  const [followedKey, setFollowedKey] = useState(globalKey);
  if (followedKey !== globalKey) {
    // A change to the global reporting period takes over from any local range.
    setFollowedKey(globalKey);
    setRange('period');
  }
  const activeRange = followedKey !== globalKey ? 'period' : range;
  const reportPeriod: PeriodQuery | null = !reporting
    ? null
    : activeRange === 'period'
      ? reporting.period
      : activeRange === 'custom'
        ? (dateFrom ? { range: 'Custom', dateFrom, dateTo: dateFrom } : null)
        : { range: REPORTING_RANGES[activeRange] };
  const debouncedSearch = useDebounced(search.trim());
  const reportFilters = {
    ...reportPeriod,
    evaluatorId: evaluatorFilter !== 'All' ? evaluatorFilter : '',
    status: statusFilter !== 'All' ? statusFilter : '',
    clientId: clientFilter !== 'All' ? clientFilter : '',
    jobId: jobIdFilter,
  };
  const table = useServerTable(8, JSON.stringify([reportFilters, debouncedSearch]));
  const reportQuery = {
    ...reportFilters,
    ...table.query,
    search: debouncedSearch,
    tableSearch: table.query.search,
  } as WorkloadQuery;
  const report = useReportQuery(
    reportPeriod ? JSON.stringify(reportQuery) : null,
    () => reportCenterApi.workload(reportQuery),
    { version: reporting?.version, scope: JSON.stringify(reportFilters), fallback: 'Failed to load evaluator workload' }
  );
  const options = useReportQuery(reportingMode ? 'filters' : null, reportCenterApi.filters, {
    version: reporting?.version,
    fallback: 'Failed to load workload filters',
  });
  const jobs: ReportFilterOptions['jobs'] = options.data?.jobs ?? [];

  useEffect(() => {
    if (!reportingMode) return;
    const next: WorkloadEvaluatorRow[] = report.data?.evaluators ?? [];
    setEvaluators(next);
    setRangeLabel(report.data?.rangeLabel || 'the selected period');
    if (report.data) {
      setSelectedEvaluator((prev) => (prev ? next.find((row) => row.evaluatorId === prev.evaluatorId) || null : null));
    }
  }, [reportingMode, report.data]);

  useEffect(() => {
    if (!options.data) return;
    setClients(options.data.clients);
    setEvaluatorOptions(
      options.data.evaluators
        .filter((evaluator) => evaluator.active)
        .map((evaluator) => ({ id: evaluator.id, label: `${evaluator.name} (${evaluator.employeeId || '—'})` }))
    );
  }, [options.data]);

  const loadWorkload = useCallback(async () => {
    if (reportingMode) return;
    try {
      const res = await interviewsApi.dailyWorkload({
        range,
        dateFrom: range === 'custom' ? dateFrom : undefined,
        dateTo: range === 'custom' ? (dateFrom || dateTo) : undefined,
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
            availableSlots: row.availableSlots ?? row.remainingCapacity ?? 0,
            workloadStatus:
              row.workloadStatus
              || (row.atCapacity || row.availabilityStatus === 'Unavailable'
                ? 'Fully Occupied'
                : (row.scheduledToday ?? 0) > 0 || row.availabilityStatus === 'Busy'
                  ? 'Busy'
                  : 'Available'),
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
  }, [range, dateFrom, dateTo, evaluatorFilter, statusFilter, clientFilter, jobIdFilter, search, showToast, reportingMode]);

  useEffect(() => {
    void loadWorkload();
  }, [loadWorkload]);

  useTeAdminAccountSync(() => {
    if (reportingMode) report.retry();
    else void loadWorkload();
  });

  useEffect(() => {
    if (reportingMode) return;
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
  }, [reportingMode]);

  const columns: ColumnDef<WorkloadEvaluatorRow>[] = [
    {
      id: 'evaluator',
      label: 'Evaluator',
      minWidth: 130,
      sortable: true,
      sortValue: (row) => row.evaluatorName,
      render: (row) => {
        const noAssignments = (row.bookedInPeriod ?? row.totalAssignedCandidates) === 0 && row.totalAssignedCandidates === 0;
        const lowWorkload = !noAssignments && row.remainingCapacity > 0 && (row.usedCapacity ?? row.scheduledToday) <= Math.max(1, Math.floor((row.totalCapacity ?? row.maxInterviewsPerDay) / 3));
        return (
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.8rem', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {row.evaluatorName}
            </Typography>
            <Typography sx={{ fontSize: '0.68rem', color: 'var(--color-text-secondary)', lineHeight: 1.2 }} className="font-mono-tabular">
              {row.employeeId || '—'}
            </Typography>
            {allowAssign && (noAssignments || lowWorkload) && (
              <Typography sx={{ fontSize: '0.62rem', fontWeight: 600, color: noAssignments ? 'var(--dk-orange, #C2410C)' : 'var(--dk-accent, #0369A1)', mt: 0.15, lineHeight: 1.2 }}>
                {noAssignments ? 'No assignments' : 'Low workload'}
              </Typography>
            )}
          </Box>
        );
      },
    },
    {
      id: 'skills',
      label: 'Skills',
      minWidth: 120,
      render: (row) => {
        const skills = row.primarySkills || [];
        const visible = skills.slice(0, 2);
        const hidden = Math.max(0, skills.length - visible.length);
        return (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.35, maxWidth: '100%' }}>
            {visible.length === 0 ? (
              <Typography variant="caption" color="text.secondary">—</Typography>
            ) : (
              visible.map((skill) => (
                <Chip
                  key={skill}
                  size="small"
                  label={skill}
                  sx={{
                    height: 20,
                    maxWidth: 88,
                    fontSize: '0.65rem',
                    fontWeight: 600,
                    bgcolor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, var(--dk-surface, #fff))',
                    border: '1px solid color-mix(in srgb, var(--color-border) 70%, transparent)',
                    color: 'var(--color-text-secondary)',
                    '& .MuiChip-label': { px: 0.55, overflow: 'hidden', textOverflow: 'ellipsis' },
                  }}
                />
              ))
            )}
            {hidden > 0 && (
              <Typography sx={{ fontSize: '0.65rem', fontWeight: 600, color: 'var(--color-text-secondary)', alignSelf: 'center' }}>
                +{hidden}
              </Typography>
            )}
          </Box>
        );
      },
    },
    {
      id: 'assigned',
      label: 'Assigned',
      align: 'center',
      minWidth: 64,
      sortable: true,
      sortValue: (row) => row.totalAssignedCandidates,
      render: (row) => (
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: '0.8rem' }}>{row.totalAssignedCandidates}</Typography>
          {row.assignedNotScheduled > 0 && (
            <Typography sx={{ fontSize: '0.62rem', color: 'var(--color-text-secondary)' }}>{row.assignedNotScheduled} unsched.</Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'scheduled',
      label: 'Scheduled',
      align: 'center',
      minWidth: 64,
      sortable: true,
      sortValue: (row) => row.scheduledToday,
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.8rem', color: row.scheduledToday > 0 ? 'var(--dk-accent, #2563EB)' : 'inherit' }}>
          {row.scheduledToday}
        </Typography>
      ),
    },
    {
      id: 'completed',
      label: 'Done',
      align: 'center',
      minWidth: 52,
      sortable: true,
      sortValue: (row) => row.completedToday,
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.8rem', color: row.completedToday > 0 ? 'var(--dk-green, #15803D)' : 'var(--color-text-secondary)' }}>
          {row.completedToday}
        </Typography>
      ),
    },
    {
      id: 'pending',
      label: 'Pending',
      align: 'center',
      minWidth: 56,
      sortable: true,
      sortValue: (row) => row.pendingToday,
      render: (row) => (
        <Typography sx={{ fontWeight: 700, fontSize: '0.8rem', color: row.pendingToday > 0 ? 'var(--dk-amber, #B45309)' : 'var(--color-text-secondary)' }}>
          {row.pendingToday}
        </Typography>
      ),
    },
    {
      id: 'slots',
      label: 'Slots',
      align: 'center',
      minWidth: 56,
      sortable: true,
      sortValue: (row) => row.availableSlots ?? row.remainingCapacity,
      render: (row) => (
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: '0.8rem',
            color: (row.availableSlots ?? row.remainingCapacity) > 0
              ? 'color-mix(in srgb, var(--color-primary) 70%, var(--color-text-primary))'
              : 'var(--dk-amber, #B45309)',
          }}
        >
          {row.availableSlots ?? row.remainingCapacity}/{row.totalCapacity ?? row.maxInterviewsPerDay}
        </Typography>
      ),
    },
    {
      id: 'workloadStatus',
      label: 'Workload',
      minWidth: 96,
      render: (row) => <StatusBadge status={row.workloadStatus || row.availabilityStatus} />,
    },
    {
      id: 'actions',
      label: 'Action',
      align: 'right',
      minWidth: allowAssign ? 112 : 72,
      render: (row) => (
        <Box
          sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5, flexWrap: 'nowrap', whiteSpace: 'nowrap' }}
          onClick={(event) => event.stopPropagation()}
        >
          {canAssignFromRow(row) && (
            <Button
              size="small"
              variant="contained"
              startIcon={<HowToRegOutlinedIcon sx={{ fontSize: 14 }} />}
              onClick={() => openAssignForEvaluator(row)}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                boxShadow: 'none',
                fontSize: '0.68rem',
                borderRadius: '6px',
                px: 0.85,
                minWidth: 0,
                height: 28,
                whiteSpace: 'nowrap',
              }}
            >
              Assign
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 14 }} />}
            onClick={() => setSelectedEvaluator(row)}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              borderRadius: '6px',
              borderColor: 'color-mix(in srgb, var(--color-primary) 28%, var(--color-border))',
              color: 'var(--color-primary)',
              bgcolor: 'var(--dk-surface, #fff)',
              fontSize: '0.68rem',
              px: 0.75,
              minWidth: 0,
              height: 28,
              whiteSpace: 'nowrap',
              '&:hover': {
                borderColor: 'var(--color-primary)',
                bgcolor: 'color-mix(in srgb, var(--color-primary) 8%, var(--dk-surface, #fff))',
              },
            }}
          >
            View
          </Button>
        </Box>
      ),
    },
  ];

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: '100%', minWidth: 0 }}>
      {!hideTitle && (
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluator Daily Workload & Candidate Schedule</Typography>
        </Box>
      )}

      <Paper
        sx={{
          p: 1.75,
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '12px',
          background: 'var(--dk-surface, #fff)',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          '& .MuiOutlinedInput-root': {
            borderRadius: '8px',
            backgroundColor: 'var(--dk-surface, #fff)',
          },
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center', mb: 2 }}>
          {([
            ...(reportingMode ? [['period', 'Reporting Period']] : []),
            ['today', 'Today'],
            ['tomorrow', 'Tomorrow'],
            ['week', 'Next 7 Days'],
            ['custom', 'Custom Date'],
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
                      bgcolor: 'var(--dk-surface, #fff)',
                      '&:hover': {
                        borderColor: 'color-mix(in srgb, var(--color-primary) 35%, var(--color-border))',
                        bgcolor: 'color-mix(in srgb, var(--color-primary) 5%, var(--dk-surface, #fff))',
                      },
                    }),
              }}
            >
              {label}
            </Button>
          ))}
          {range === 'custom' && (
            <TextField
              size="small"
              type="date"
              label="Date"
              value={dateFrom}
              onChange={(event) => {
                const next = event.target.value;
                setDateFrom(next);
                setDateTo(next);
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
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
            {reportingMode && jobs.map((job) => (
              <MenuItem key={job.id} value={job.id}>
                {job.id.length > 12 ? job.id.slice(0, 8) : job.id} · {job.title}{job.active ? '' : ' (Inactive)'}
              </MenuItem>
            ))}
            {!reportingMode && JOB_MASTER.filter((job) => job.status === 'Open').map((job) => (
              <MenuItem key={job.id} value={job.id}>
                {job.id} · {job.title}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        {jobIdFilter && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
            {(() => {
              if (reportingMode) {
                const selected = jobs.find((item) => item.id === jobIdFilter);
                return selected
                  ? [selected.clientName, selected.department, selected.experience, selected.skills.join(', ')].filter(Boolean).join(' · ')
                  : null;
              }
              const job = JOB_MASTER.find((item) => item.id === jobIdFilter);
              if (!job) return null;
              return `${job.clientName} · ${job.department} · ${job.experienceYears}+ yrs · ${job.primarySkills.join(', ')}`;
            })()}
          </Typography>
        )}
      </Paper>

      <Paper
        sx={{
          p: { xs: 1.5, md: 2 },
          border: '1px solid var(--color-border-subtle)',
          borderRadius: '12px',
          background: 'var(--dk-surface, #fff)',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        <Box sx={{ mb: 1.5 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 800, letterSpacing: '-0.02em', fontSize: '1rem' }}>
            Evaluator-wise Workload
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.3 }}>
            One row per active evaluator for {rangeLabel}. Cancelled interviews are excluded from pending and completed counts.
          </Typography>
        </Box>
        <Box
          sx={{
            width: '100%',
            maxWidth: '100%',
            minWidth: 0,
            overflow: 'hidden',
            '& .MuiPaper-root': {
              width: '100%',
              maxWidth: '100%',
              boxShadow: 'none',
              border: '1px solid color-mix(in srgb, var(--color-border) 65%, transparent)',
              borderRadius: '10px',
            },
            '& .MuiTableContainer-root': {
              overflowX: 'hidden !important',
              width: '100%',
              maxWidth: '100%',
            },
            '& table': {
              width: '100% !important',
              minWidth: '0 !important',
              maxWidth: '100%',
              tableLayout: 'fixed',
            },
            '& .MuiTableHead .MuiTableCell-root, & .MuiTableBody .MuiTableCell-root': {
              minWidth: '0 !important',
              boxSizing: 'border-box',
              px: '8px !important',
              py: '8px !important',
            },
            '& .MuiTableHead .MuiTableCell-root': {
              fontSize: '0.66rem !important',
              fontWeight: '600 !important',
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
              color: 'var(--color-text-secondary) !important',
            },
            '& .MuiTableBody .MuiTableCell-root': {
              fontSize: '0.8rem',
              overflow: 'hidden',
              verticalAlign: 'middle',
            },
            '& .MuiTableCell-root:nth-of-type(1)': { width: '17%' },
            '& .MuiTableCell-root:nth-of-type(2)': { width: '15%' },
            '& .MuiTableCell-root:nth-of-type(3)': { width: '8%' },
            '& .MuiTableCell-root:nth-of-type(4)': { width: '8%' },
            '& .MuiTableCell-root:nth-of-type(5)': { width: '7%' },
            '& .MuiTableCell-root:nth-of-type(6)': { width: '8%' },
            '& .MuiTableCell-root:nth-of-type(7)': { width: '8%' },
            '& .MuiTableCell-root:nth-of-type(8)': { width: '14%' },
            '& .MuiTableCell-root:nth-of-type(9)': { width: allowAssign ? '15%' : '12%' },
            '& .MuiTableBody .MuiTableRow-root': {
              minHeight: 48,
            },
          }}
        >
          {reportingMode && options.error && !report.error && (
            <Alert severity="warning" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={options.retry}>Retry</Button>}>
              {options.error}
            </Alert>
          )}
          {reportingMode && !reportPeriod && (
            <Alert severity="info" sx={{ mb: 1.5 }}>Select a valid date to view evaluator workload.</Alert>
          )}
          {reportingMode && report.error && (
            <Alert severity="error" sx={{ mb: 1.5 }} action={<Button color="inherit" size="small" onClick={() => { report.retry(); if (options.error) options.retry(); }}>Retry</Button>}>
              {report.error}
            </Alert>
          )}
          {reportingMode && (report.data?.summary.unassignedCandidates ?? 0) > 0 && ['Evaluation Requested', 'Pending Assignment'].includes(statusFilter) && (
            <Alert severity="info" sx={{ mb: 1.5 }}>
              {report.data?.summary.unassignedCandidates} request(s) in this period are awaiting assignment. Only requests with a preferred evaluator appear below.
            </Alert>
          )}
          {!(reportingMode && (!reportPeriod || report.error)) && <DataTable
            server={reportingMode ? table.bind(report.data, report.loading) : undefined}
            loading={reportingMode && report.loading && !report.data}
            emptyTitle={reportingMode ? 'No evaluators found' : undefined}
            emptyDescription={reportingMode ? 'No evaluators match the selected period and filters.' : undefined}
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
          />}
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
                  bgcolor: 'color-mix(in srgb, var(--color-bg-subtle) 70%, var(--dk-surface, #fff))',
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
                            bgcolor: 'color-mix(in srgb, var(--color-primary) 7%, var(--dk-surface, #F8FAF9))',
                            border: '1px solid color-mix(in srgb, var(--color-primary) 16%, var(--color-border-subtle))',
                          }}
                        />
                      ))
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
                  <StatusBadge status={(reportingMode && selectedEvaluator.workloadStatus) || selectedEvaluator.availabilityStatus} />
                  <Chip
                    size="small"
                    label={`Capacity ${selectedEvaluator.remainingCapacity} left · ${selectedEvaluator.usedCapacity ?? selectedEvaluator.scheduledToday}/${selectedEvaluator.totalCapacity ?? selectedEvaluator.maxInterviewsPerDay}`}
                    sx={{
                      height: 24,
                      fontWeight: 700,
                      fontSize: '0.7rem',
                      bgcolor: selectedEvaluator.atCapacity
                        ? 'color-mix(in srgb, #F59E0B 14%, var(--dk-surface, #fff))'
                        : 'color-mix(in srgb, var(--color-primary) 8%, var(--dk-surface, #fff))',
                      border: '1px solid var(--color-border-subtle)',
                      color: selectedEvaluator.atCapacity ? 'var(--dk-amber, #B45309)' : 'var(--color-text-primary)',
                    }}
                  />
                  <Chip
                    size="small"
                    label={`Assigned ${selectedEvaluator.totalAssignedCandidates}`}
                    sx={{ height: 24, fontWeight: 700, fontSize: '0.7rem', bgcolor: 'var(--dk-surface, #fff)', border: '1px solid var(--color-border-subtle)' }}
                  />
                  {reportingMode && (
                    <Chip
                      size="small"
                      label={`Upcoming ${selectedEvaluator.upcomingInterviews}`}
                      sx={{ height: 24, fontWeight: 700, fontSize: '0.7rem', bgcolor: 'var(--dk-surface, #fff)', border: '1px solid var(--color-border-subtle)' }}
                    />
                  )}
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
                          {item.appliedPosition || 'Role not specified'}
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
                        {item.rescheduled && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Rescheduled</Typography>
                        )}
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
                  {selectedEvaluator.unavailableReason
                    ? selectedEvaluator.unavailableReason
                    : selectedEvaluator.availabilityStatus !== 'Available'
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
              <Typography variant="body2"><strong>Candidate:</strong> {selectedInterview.candidateName}</Typography>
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
          initialSlot={assignTarget?.initialSlot || null}
          onClose={() => {
            setAssignOpen(false);
            setAssignTarget(null);
          }}
          onAssigned={async () => {
            setAssignOpen(false);
            setAssignTarget(null);
            if (reporting) {
              reportCenterApi.invalidate();
              reporting.onAssigned();
              return;
            }
            await loadWorkload();
          }}
        />
      )}
    </Box>
  );
};

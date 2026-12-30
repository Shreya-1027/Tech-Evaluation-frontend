import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportMenu } from '../../components/ExportMenu';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import {
  EvaluatorAssignmentHistoryDto,
  EvaluatorCurrentAssignmentDto,
  EvaluatorProfileDto,
  InterviewDto,
  MeetingPlatformType,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { exportRows } from '../../utils/exportData';

export const AssignmentManagementPage: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [currentAssignments, setCurrentAssignments] = useState<EvaluatorCurrentAssignmentDto[]>([]);
  const [assignmentHistory, setAssignmentHistory] = useState<EvaluatorAssignmentHistoryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [mainTab, setMainTab] = useState(0);
  const [historyTab, setHistoryTab] = useState(0);
  const [currentEvaluatorFilter, setCurrentEvaluatorFilter] = useState('All');
  const [historyEvaluatorFilter, setHistoryEvaluatorFilter] = useState('All');
  const [historyCandidateFilter, setHistoryCandidateFilter] = useState('All');
  const [historyClientFilter, setHistoryClientFilter] = useState('All');
  const [historyPositionFilter, setHistoryPositionFilter] = useState('All');
  const [historyScopeFilter, setHistoryScopeFilter] = useState<'All' | 'Current' | 'Previous'>('All');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [historyDialogCandidateId, setHistoryDialogCandidateId] = useState<string | null>(null);
  const [visibleAssignments, setVisibleAssignments] = useState<InterviewDto[]>([]);
  const [visibleCurrentAssignments, setVisibleCurrentAssignments] = useState<EvaluatorCurrentAssignmentDto[]>([]);
  const [visibleHistory, setVisibleHistory] = useState<EvaluatorAssignmentHistoryDto[]>([]);

  // Schedule / Reschedule Dialog
  const [activeInterview, setActiveInterview] = useState<InterviewDto | null>(null);
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState('');
  const [schedDate, setSchedDate] = useState('2026-12-12');
  const [schedStartTime, setSchedStartTime] = useState('10:00');
  const [schedEndTime, setSchedEndTime] = useState('11:00');
  const [schedTz, setSchedTz] = useState('Asia/Kolkata');
  const [platform, setPlatform] = useState<MeetingPlatformType>('Zoom');
  const [manualLink, setManualLink] = useState('');
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  // Cancel Dialog
  const [cancelTarget, setCancelTarget] = useState<InterviewDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [intRes, evRes, trackingRes] = await Promise.all([
        interviewsApi.list(),
        evaluatorsApi.list(),
        interviewsApi.assignmentHistory(),
      ]);
      setInterviews(intRes.interviews);
      setEvaluators(evRes.evaluators);
      setCurrentAssignments(trackingRes.currentAssignments);
      setAssignmentHistory(trackingRes.history);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load assignments', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startIso = `${schedDate}T${schedStartTime}:00.000Z`;
  const endIso = `${schedDate}T${schedEndTime}:00.000Z`;

  useEffect(() => {
    if (!activeInterview || !selectedEvaluatorId) {
      setConflictMsg(null);
      return;
    }
    interviewsApi
      .validateSlot({
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        ignoreInterviewId: activeInterview.id,
      })
      .then((res) => setConflictMsg(res.valid ? null : res.reason || 'Scheduling conflict detected'))
      .catch(() => setConflictMsg(null));
  }, [activeInterview, selectedEvaluatorId, startIso, endIso]);

  const openScheduleModal = (iv: InterviewDto) => {
    setActiveInterview(iv);
    setSelectedEvaluatorId(
      iv.evaluatorId
      || evaluators.find((evaluator) => evaluator.id === iv.preferredEvaluatorId)?.id
      || evaluators[0]?.id
      || ''
    );
    const requestedStart = (iv.status === 'Reschedule Requested' && iv.rescheduleRequestedStart)
      || iv.scheduledStart
      || iv.preferredStart;
    const requestedEnd = (iv.status === 'Reschedule Requested' && iv.rescheduleRequestedEnd)
      || iv.scheduledEnd
      || iv.preferredEnd;
    setSchedDate(requestedStart ? requestedStart.slice(0, 10) : '2026-12-12');
    setSchedStartTime(requestedStart ? requestedStart.slice(11, 16) : '10:00');
    setSchedEndTime(requestedEnd ? requestedEnd.slice(11, 16) : '11:00');
    setSchedTz(
      (iv.status === 'Reschedule Requested' && iv.rescheduleRequestedTimezone)
      || iv.timezone
      || 'Asia/Kolkata',
    );
    setPlatform(iv.meetingPlatform || 'Zoom');
    setManualLink(iv.meetingLink || '');
  };

  const handleConfirmSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInterview || !selectedEvaluatorId) return;
    try {
      await interviewsApi.assignAndSchedule(activeInterview.id, {
        evaluatorId: selectedEvaluatorId,
        startIso,
        endIso,
        timezone: schedTz,
        meetingPlatform: platform,
        manualMeetingLink: manualLink.trim() || undefined,
      });
      showToast(`Scheduled ${activeInterview.candidateName} (${platform})`, 'success');
      setActiveInterview(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflict prevented scheduling', 'error');
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !cancelReason.trim()) {
      showToast('Provide a cancellation reason', 'error');
      return;
    }
    try {
      await interviewsApi.cancel(cancelTarget.id, cancelReason.trim());
      showToast(`Cancelled ${cancelTarget.id} and released evaluator slot & buffer`, 'info');
      setCancelTarget(null);
      setCancelReason('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed', 'error');
    }
  };

  const filtered = useMemo(
    () => interviews.filter((i) => statusFilter === 'All' || i.status === statusFilter),
    [interviews, statusFilter]
  );

  const currentAssignmentsFiltered = useMemo(
    () =>
      currentAssignments.filter(
        (assignment) =>
          currentEvaluatorFilter === 'All' || assignment.evaluatorId === currentEvaluatorFilter
      ),
    [currentAssignments, currentEvaluatorFilter]
  );

  const evaluatorAssignmentSummaries = useMemo(
    () =>
      evaluators.map((evaluator) => ({
        evaluator,
        assignments: currentAssignments.filter((assignment) => assignment.evaluatorId === evaluator.id),
      })),
    [currentAssignments, evaluators]
  );

  const historyFiltered = useMemo(
    () =>
      assignmentHistory.filter((record) => {
        const date = record.assignedAt.slice(0, 10);
        const scopeMatches =
          historyScopeFilter === 'All' ||
          (historyScopeFilter === 'Current' && record.isCurrent) ||
          (historyScopeFilter === 'Previous' && !record.isCurrent);
        return (
          scopeMatches &&
          (historyEvaluatorFilter === 'All' ||
            record.previousEvaluatorId === historyEvaluatorFilter ||
            record.newEvaluatorId === historyEvaluatorFilter ||
            record.evaluatorId === historyEvaluatorFilter) &&
          (historyCandidateFilter === 'All' || record.candidateId === historyCandidateFilter) &&
          (historyClientFilter === 'All' || record.clientId === historyClientFilter) &&
          (historyPositionFilter === 'All' || record.appliedPosition === historyPositionFilter) &&
          (!historyFromDate || date >= historyFromDate) &&
          (!historyToDate || date <= historyToDate)
        );
      }),
    [
      assignmentHistory,
      historyCandidateFilter,
      historyClientFilter,
      historyEvaluatorFilter,
      historyFromDate,
      historyPositionFilter,
      historyScopeFilter,
      historyToDate,
    ]
  );

  const historyDialogRecords = useMemo(
    () =>
      historyDialogCandidateId
        ? assignmentHistory.filter((record) => record.candidateId === historyDialogCandidateId)
        : [],
    [assignmentHistory, historyDialogCandidateId]
  );

  const historyDialogCandidate = historyDialogRecords[0];

  const handleAssignmentExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows('Technical Evaluator Admin Assignments', visibleAssignments.map((assignment) => ({
        'Interview ID': assignment.id,
        'Candidate ID': assignment.candidateId,
        Candidate: assignment.candidateName,
        Position: assignment.appliedPosition,
        Client: assignment.clientName,
        Evaluator: assignment.evaluatorName || 'Unassigned',
        'Scheduled Start': assignment.scheduledStart,
        'Scheduled End': assignment.scheduledEnd,
        Status: assignment.status,
        Platform: assignment.meetingPlatform,
        'Requested At': assignment.requestedAt,
      })), format);
      showToast(`Exported ${visibleAssignments.length} filtered assignments`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Assignment export failed', 'error');
    }
  };

  const handleCurrentAssignmentExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows('Technical Evaluator Admin Current Assignments', visibleCurrentAssignments.map((assignment) => ({
        'Interview ID': assignment.interviewId,
        'Candidate ID': assignment.candidateId,
        Candidate: assignment.candidateName,
        Position: assignment.appliedPosition,
        Client: assignment.clientName,
        Evaluator: assignment.evaluatorName,
        'Evaluator Employee ID': assignment.evaluatorEmployeeId,
        'Interview Status': assignment.interviewStatus,
        'Assigned At': assignment.assignedAt,
        'Assigned By': assignment.assignedByName,
      })), format);
      showToast(`Exported ${visibleCurrentAssignments.length} current assignments`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Current assignment export failed', 'error');
    }
  };

  const handleHistoryExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows('Technical Evaluator Admin Assignment History', visibleHistory.map((record) => ({
        'History ID': record.id,
        'Interview ID': record.interviewId,
        'Candidate ID': record.candidateId,
        Candidate: record.candidateName,
        Position: record.appliedPosition,
        Client: record.clientName,
        'Previous Evaluator': record.previousEvaluatorName || 'Unassigned',
        'New Evaluator': record.newEvaluatorName || 'Unassigned',
        Action: record.action,
        'Previous Status': record.previousStatus,
        'Updated Status': record.updatedStatus,
        'Changed At': record.assignedAt,
        'Changed By': record.changedByName,
        Reason: record.reason,
        Assignment: record.isCurrent ? 'Current' : 'Previous',
      })), format);
      showToast(`Exported ${visibleHistory.length} assignment history records`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Assignment history export failed', 'error');
    }
  };

  const openCandidateHistory = (candidateId: string, evaluatorId?: string) => {
    setHistoryCandidateFilter(candidateId);
    if (evaluatorId) setHistoryEvaluatorFilter(evaluatorId);
    setHistoryScopeFilter('All');
    setHistoryTab(1);
    setMainTab(1);
  };

  const openEvaluatorHistory = (evaluatorId: string) => {
    setHistoryEvaluatorFilter(evaluatorId);
    setHistoryCandidateFilter('All');
    setHistoryScopeFilter('All');
    setHistoryTab(1);
    setMainTab(1);
  };

  const columns: ColumnDef<InterviewDto>[] = [
    {
      id: 'id',
      label: 'Interview ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{r.id}</Typography>,
    },
    {
      id: 'candidate',
      label: 'Candidate & Client',
      minWidth: 200,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary">{r.appliedPosition} · <strong><ClientName name={r.clientName} /></strong></Typography>
        </Box>
      ),
    },
    {
      id: 'evaluator',
      label: 'Assigned Evaluator',
      render: (r) => <Typography variant="body2" sx={{ fontWeight: r.evaluatorName ? 600 : 400 }}>{r.evaluatorName || 'Unassigned'}</Typography>,
    },
    {
      id: 'slot',
      label: 'Schedule & Buffer',
      minWidth: 190,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
          {r.scheduledStart ? `${formatDateTime(r.scheduledStart, r.timezone)} (+${r.bufferMins}m buf)` : 'Not Scheduled'}
        </Typography>
      ),
    },
    {
      id: 'platform',
      label: 'Platform',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.meetingPlatform || 'TBD'}</Typography>,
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
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AutoAwesomeOutlinedIcon fontSize="small" />}
            onClick={() => navigate(`/matching?candidateId=${r.candidateId}`)}
          >
            Recommend
          </Button>
          {r.status !== 'Completed' && r.status !== 'Cancelled' && (
            <>
              <Button size="small" variant="contained" onClick={() => openScheduleModal(r)}>
                {r.evaluatorId ? 'Reschedule' : 'Assign'}
              </Button>
              <Button size="small" color="error" onClick={() => setCancelTarget(r)}>
                Cancel
              </Button>
            </>
          )}
        </Box>
      ),
    },
  ];

  const currentAssignmentColumns: ColumnDef<EvaluatorCurrentAssignmentDto>[] = [
    {
      id: 'evaluator',
      label: 'Evaluator',
      sortable: true,
      sortValue: (row) => row.evaluatorName,
      minWidth: 180,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.evaluatorName}</Typography>
          <Typography variant="caption" color="text.secondary">{row.evaluatorEmployeeId || row.evaluatorId}</Typography>
        </Box>
      ),
    },
    {
      id: 'candidate',
      label: 'Candidate',
      sortable: true,
      sortValue: (row) => row.candidateName,
      minWidth: 190,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary">{row.candidateId}</Typography>
        </Box>
      ),
    },
    {
      id: 'position',
      label: 'Position / Client',
      minWidth: 220,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{row.appliedPosition}</Typography>
          <Typography variant="caption" color="text.secondary"><ClientName name={row.clientName} /></Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Interview Status',
      render: (row) => <StatusBadge status={row.interviewStatus} />,
    },
    {
      id: 'assigned',
      label: 'Assignment',
      sortable: true,
      sortValue: (row) => row.assignedAt,
      minWidth: 190,
      render: (row) => (
        <Box>
          <Typography variant="caption" className="font-mono-tabular" sx={{ display: 'block', fontWeight: 600 }}>
            {formatDateTime(row.assignedAt)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            By {row.assignedByName || 'System'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }} onClick={(event) => event.stopPropagation()}>
          <Button size="small" onClick={() => openEvaluatorHistory(row.evaluatorId)}>
            Evaluator History
          </Button>
          <Button size="small" variant="outlined" onClick={() => openCandidateHistory(row.candidateId, row.evaluatorId)}>
            Candidate History
          </Button>
        </Box>
      ),
    },
  ];

  const historyColumns: ColumnDef<EvaluatorAssignmentHistoryDto>[] = [
    {
      id: 'candidate',
      label: 'Candidate',
      sortable: true,
      sortValue: (row) => row.candidateName,
      minWidth: 190,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.candidateName}</Typography>
          <Typography variant="caption" color="text.secondary">{row.candidateId} · <ClientName name={row.clientName} /></Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{row.appliedPosition}</Typography>
        </Box>
      ),
    },
    {
      id: 'assignment',
      label: 'Evaluator Assignment',
      minWidth: 250,
      render: (row) => (
        <Box>
          <Typography variant="caption" color="text.secondary">
            {row.previousEvaluatorName || 'Unassigned'}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            → {row.newEvaluatorName || 'Unassigned'}
          </Typography>
          <Chip
            size="small"
            label={row.action}
            color={row.action === 'Cancelled' ? 'error' : row.action === 'Reassigned' ? 'warning' : 'primary'}
            variant="outlined"
            sx={{ mt: 0.5 }}
          />
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Status Change',
      render: (row) => (
        <Box>
          <Typography variant="caption" color="text.secondary">{row.previousStatus}</Typography>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>→ {row.updatedStatus}</Typography>
        </Box>
      ),
    },
    {
      id: 'changed',
      label: 'Changed By / Date',
      sortable: true,
      sortValue: (row) => row.assignedAt,
      minWidth: 190,
      render: (row) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600 }}>{row.changedByName || 'System'}</Typography>
          <Typography variant="caption" className="font-mono-tabular" color="text.secondary" sx={{ display: 'block' }}>
            {formatDateTime(row.assignedAt)}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'reason',
      label: 'Reason',
      minWidth: 190,
      render: (row) => (
        <Typography variant="caption" color={row.reason ? 'text.primary' : 'text.secondary'}>
          {row.reason || '—'}
        </Typography>
      ),
    },
    {
      id: 'current',
      label: 'Current',
      render: (row) => (
        <Chip
          size="small"
          label={row.isCurrent ? 'Current' : 'Previous'}
          color={row.isCurrent ? 'success' : 'default'}
          variant={row.isCurrent ? 'filled' : 'outlined'}
        />
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Button
          size="small"
          startIcon={<HistoryOutlinedIcon fontSize="small" />}
          onClick={() => setHistoryDialogCandidateId(row.candidateId)}
        >
          View History
        </Button>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Interview Assignments & Buffer-Protected Scheduling
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Assign evaluators, prevent overlapping or back-to-back buffer violations, reschedule slots, and release cancelled reservations
        </Typography>
      </Box>

      <Tabs
        value={mainTab}
        onChange={(_, value) => setMainTab(value)}
        sx={{ mb: 2, borderBottom: '1px solid var(--color-border)' }}
      >
        <Tab label="Assignment & Scheduling" />
        <Tab label="Evaluator Assignment History" />
      </Tabs>

      {mainTab === 0 && (
        <Box>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1 }}>
            <ExportMenu onExport={handleAssignmentExport} disabled={visibleAssignments.length === 0} />
          </Box>
          <DataTable
            rows={filtered}
            columns={columns}
            getRowId={(r) => r.id}
            searchPlaceholder="Search candidate, client, evaluator, or interview ID..."
            searchFilter={(r, q) =>
              r.id.toLowerCase().includes(q) ||
              r.candidateName.toLowerCase().includes(q) ||
              r.clientName.toLowerCase().includes(q) ||
              (r.evaluatorName || '').toLowerCase().includes(q)
            }
            toolbarExtras={
              <TextField select size="small" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 175 }}>
                {['All', 'Evaluation Requested', 'Pending Assignment', 'Scheduled', 'Rescheduled', 'In Progress', 'Completed', 'Cancelled'].map((s) => (
                  <MenuItem key={s} value={s}>{s}</MenuItem>
                ))}
              </TextField>
            }
            onFilteredRowsChange={setVisibleAssignments}
          />
        </Box>
      )}

      {mainTab === 1 && (
        <Box>
          <Tabs
            value={historyTab}
            onChange={(_, value) => setHistoryTab(value)}
            sx={{ mb: 2 }}
          >
            <Tab label="Current Assignments" />
            <Tab label="Assignment History" />
          </Tabs>

          {historyTab === 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <ExportMenu onExport={handleCurrentAssignmentExport} disabled={visibleCurrentAssignments.length === 0} />
              </Box>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' },
                  gap: 1,
                }}
              >
                {evaluatorAssignmentSummaries.map(({ evaluator, assignments }) => (
                  <Box
                    key={evaluator.id}
                    onClick={() => setCurrentEvaluatorFilter(evaluator.id)}
                    sx={{
                      p: 1.25,
                      borderRadius: '8px',
                      border: currentEvaluatorFilter === evaluator.id
                        ? '1px solid var(--color-primary)'
                        : '1px solid var(--color-border-subtle)',
                      backgroundColor: 'var(--color-bg-subtle)',
                      cursor: 'pointer',
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{evaluator.name}</Typography>
                      <Chip size="small" label={`${assignments.length} active`} color={assignments.length ? 'primary' : 'default'} />
                    </Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      {assignments.length
                        ? assignments.map((assignment) => assignment.candidateName).join(', ')
                        : 'No currently assigned candidates'}
                    </Typography>
                  </Box>
                ))}
              </Box>

              <DataTable
                rows={currentAssignmentsFiltered}
                columns={currentAssignmentColumns}
                getRowId={(row) => row.interviewId}
                searchPlaceholder="Search evaluator, candidate, client, position, or candidate ID..."
                searchFilter={(row, query) =>
                  row.evaluatorName.toLowerCase().includes(query) ||
                  row.candidateName.toLowerCase().includes(query) ||
                  row.candidateId.toLowerCase().includes(query) ||
                  row.clientName.toLowerCase().includes(query) ||
                  row.appliedPosition.toLowerCase().includes(query)
                }
                toolbarExtras={
                  <TextField
                    select
                    size="small"
                    label="Evaluator"
                    value={currentEvaluatorFilter}
                    onChange={(event) => setCurrentEvaluatorFilter(event.target.value)}
                    sx={{ minWidth: 210 }}
                  >
                    <MenuItem value="All">All Evaluators</MenuItem>
                    {evaluators.map((evaluator) => (
                      <MenuItem key={evaluator.id} value={evaluator.id}>{evaluator.name}</MenuItem>
                    ))}
                  </TextField>
                }
                emptyTitle="No current evaluator assignments"
                emptyDescription="Assignments appear here when a candidate is actively assigned to an evaluator."
                onFilteredRowsChange={setVisibleCurrentAssignments}
              />
            </Box>
          )}

          {historyTab === 1 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, 1fr)' },
                  gap: 1,
                }}
              >
                <TextField
                  select
                  size="small"
                  label="Evaluator"
                  value={historyEvaluatorFilter}
                  onChange={(event) => setHistoryEvaluatorFilter(event.target.value)}
                >
                  <MenuItem value="All">All Evaluators</MenuItem>
                  {evaluators.map((evaluator) => (
                    <MenuItem key={evaluator.id} value={evaluator.id}>{evaluator.name}</MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Candidate"
                  value={historyCandidateFilter}
                  onChange={(event) => setHistoryCandidateFilter(event.target.value)}
                >
                  <MenuItem value="All">All Candidates</MenuItem>
                  {[...new Map(assignmentHistory.map((record) => [record.candidateId, record])).values()].map((record) => (
                    <MenuItem key={record.candidateId} value={record.candidateId}>
                      {record.candidateName} ({record.candidateId})
                    </MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Client"
                  value={historyClientFilter}
                  onChange={(event) => setHistoryClientFilter(event.target.value)}
                >
                  <MenuItem value="All">All Clients</MenuItem>
                  {[...new Map(assignmentHistory.map((record) => [record.clientId, record])).values()].map((record) => (
                    <MenuItem key={record.clientId} value={record.clientId}><ClientName name={record.clientName} /></MenuItem>
                  ))}
                </TextField>
                <TextField
                  select
                  size="small"
                  label="Job Position"
                  value={historyPositionFilter}
                  onChange={(event) => setHistoryPositionFilter(event.target.value)}
                >
                  <MenuItem value="All">All Positions</MenuItem>
                  {[...new Set(assignmentHistory.map((record) => record.appliedPosition))].sort().map((position) => (
                    <MenuItem key={position} value={position}>{position}</MenuItem>
                  ))}
                </TextField>
              </Box>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                <TextField
                  select
                  size="small"
                  label="Assignment Scope"
                  value={historyScopeFilter}
                  onChange={(event) => setHistoryScopeFilter(event.target.value as 'All' | 'Current' | 'Previous')}
                  sx={{ minWidth: 180 }}
                >
                  <MenuItem value="All">Current & Previous</MenuItem>
                  <MenuItem value="Current">Current Only</MenuItem>
                  <MenuItem value="Previous">Previous Only</MenuItem>
                </TextField>
                <TextField
                  size="small"
                  type="date"
                  label="From Date"
                  value={historyFromDate}
                  onChange={(event) => setHistoryFromDate(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <TextField
                  size="small"
                  type="date"
                  label="To Date"
                  value={historyToDate}
                  onChange={(event) => setHistoryToDate(event.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                />
                <Button
                  size="small"
                  onClick={() => {
                    setHistoryEvaluatorFilter('All');
                    setHistoryCandidateFilter('All');
                    setHistoryClientFilter('All');
                    setHistoryPositionFilter('All');
                    setHistoryScopeFilter('All');
                    setHistoryFromDate('');
                    setHistoryToDate('');
                  }}
                >
                  Clear Filters
                </Button>
              </Box>

              <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                <ExportMenu onExport={handleHistoryExport} disabled={visibleHistory.length === 0} />
              </Box>

              <DataTable
                rows={historyFiltered}
                columns={historyColumns}
                getRowId={(row) => row.id}
                searchPlaceholder="Search candidate, evaluator, client, position, reason, or ID..."
                searchFilter={(row, query) =>
                  row.candidateName.toLowerCase().includes(query) ||
                  row.candidateId.toLowerCase().includes(query) ||
                  row.clientName.toLowerCase().includes(query) ||
                  row.appliedPosition.toLowerCase().includes(query) ||
                  (row.previousEvaluatorName || '').toLowerCase().includes(query) ||
                  (row.newEvaluatorName || '').toLowerCase().includes(query) ||
                  row.reason.toLowerCase().includes(query)
                }
                emptyTitle="No assignment history"
                emptyDescription="Assignment changes will appear here after candidates are assigned, transferred, updated, or cancelled."
                onFilteredRowsChange={setVisibleHistory}
              />
            </Box>
          )}
        </Box>
      )}

      <Dialog
        open={Boolean(historyDialogCandidateId)}
        onClose={() => setHistoryDialogCandidateId(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          Assignment History — {historyDialogCandidate?.candidateName || 'Candidate'}
        </DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          {historyDialogCandidate && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {historyDialogCandidate.candidateId} · {historyDialogCandidate.appliedPosition}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                <ClientName name={historyDialogCandidate.clientName} />
              </Typography>
            </Box>
          )}

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {historyDialogRecords.map((record, index) => (
              <Box key={record.id}>
                <Box
                  sx={{
                    p: 1.5,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    backgroundColor: record.isCurrent ? 'var(--color-bg-subtle)' : 'transparent',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                    <Box>
                      <Chip
                        size="small"
                        label={record.action}
                        color={record.action === 'Cancelled' ? 'error' : record.action === 'Reassigned' ? 'warning' : 'primary'}
                        sx={{ mr: 0.75 }}
                      />
                      {record.isCurrent && <Chip size="small" label="Current" color="success" />}
                      <Typography variant="body2" sx={{ fontWeight: 700, mt: 0.75 }}>
                        {record.previousEvaluatorName || 'Unassigned'} → {record.newEvaluatorName || 'Unassigned'}
                      </Typography>
                    </Box>
                    <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
                      {formatDateTime(record.assignedAt)}
                    </Typography>
                  </Box>

                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                    Status: {record.previousStatus} → {record.updatedStatus}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    Changed by: {record.changedByName || 'System'}
                  </Typography>
                  {record.reason && (
                    <Typography variant="body2" sx={{ mt: 0.75 }}>
                      Reason: {record.reason}
                    </Typography>
                  )}
                </Box>
                {index < historyDialogRecords.length - 1 && <Divider sx={{ my: 1 }} />}
              </Box>
            ))}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setHistoryDialogCandidateId(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(activeInterview)} onClose={() => setActiveInterview(null)} maxWidth="sm" fullWidth>
        <form onSubmit={handleConfirmSchedule}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            Assign & Schedule — {activeInterview?.candidateName}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {conflictMsg && <Alert severity="error">{conflictMsg}</Alert>}

            <TextField select label="Evaluator" value={selectedEvaluatorId} onChange={(e) => setSelectedEvaluatorId(e.target.value)} required>
              {evaluators.map((ev) => (
                <MenuItem key={ev.id} value={ev.id}>
                  {ev.name} ({ev.availabilityStatus}) — {ev.skillsets.slice(0, 3).map((s) => `${s.skillName} ${s.experienceYears}y`).join(', ')}
                </MenuItem>
              ))}
            </TextField>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.5 }}>
              <TextField label="Date" type="date" slotProps={{ inputLabel: { shrink: true } }} value={schedDate} onChange={(e) => setSchedDate(e.target.value)} required />
              <TextField label="Start (UTC)" type="time" value={schedStartTime} onChange={(e) => setSchedStartTime(e.target.value)} required />
              <TextField label="End (UTC)" type="time" value={schedEndTime} onChange={(e) => setSchedEndTime(e.target.value)} required />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField select label="Meeting Platform" value={platform} onChange={(e) => setPlatform(e.target.value as MeetingPlatformType)}>
                {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
              </TextField>
              <TextField select label="Timezone" value={schedTz} onChange={(e) => setSchedTz(e.target.value)}>
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
            </Box>

            <TextField
              label="Manual Meeting Link Fallback (Optional)"
              value={manualLink}
              onChange={(e) => setManualLink(e.target.value)}
              placeholder="https://..."
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setActiveInterview(null)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={Boolean(conflictMsg)}>
              Confirm Schedule
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Cancel Interview & Release Slot</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            fullWidth
            label="Cancellation Reason"
            multiline
            minRows={2}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCancelTarget(null)}>Back</Button>
          <Button variant="contained" color="error" onClick={handleConfirmCancel}>
            Confirm Cancellation
          </Button>
        </DialogActions>
      </Dialog>
    </PageTransition>
  );
};

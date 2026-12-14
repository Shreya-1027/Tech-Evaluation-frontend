import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  Drawer,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { useToast } from '../../context/ToastContext';
import { adminApi } from '../../services/apiClient';
import { AuditLogEntry, ROLE_LABELS } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';

export const AuditLogsPage: React.FC = () => {
  const { showToast } = useToast();
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [moduleFilter, setModuleFilter] = useState('All');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [activityFilter, setActivityFilter] = useState('');

  const loadLogs = useCallback(async () => {
    try {
      const res = await adminApi.getAuditLogs(moduleFilter, {
        dateFrom: appliedFromDate,
        dateTo: appliedToDate,
        user: userFilter,
        activity: activityFilter,
      });
      setAuditLogs(res.auditLogs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load audit logs', 'error');
    }
  }, [moduleFilter, appliedFromDate, appliedToDate, userFilter, activityFilter, showToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const columns: ColumnDef<AuditLogEntry>[] = [
    {
      id: 'timestamp',
      label: 'Date & Time',
      sortable: true,
      sortValue: (r) => r.timestamp,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-muted)' }}>
          {formatDateTime(r.timestamp)}
        </Typography>
      ),
    },
    {
      id: 'user',
      label: 'User & Role',
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.userName}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            {ROLE_LABELS[r.userRole] || r.userRole}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'action',
      label: 'Action Performed',
      render: (r) => <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.action}</Typography>,
    },
    {
      id: 'module',
      label: 'Module',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{r.module}</Typography>,
    },
    {
      id: 'ref',
      label: 'Record Ref',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
          {r.recordReference}
        </Typography>
      ),
    },
    {
      id: 'change',
      label: 'Previous → Updated',
      minWidth: 210,
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-text-muted)' }}>
          {r.previousValue} → <strong>{r.updatedValue}</strong>
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Inspect',
      align: 'right',
      render: (r) => (
        <Button size="small" variant="outlined" onClick={() => setSelectedLog(r)}>
          Details
        </Button>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          System & Scheduling Audit Logs
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Immutable trail of evaluator assignments, manual overrides, availability updates, transcript edits, and access checks
        </Typography>
      </Box>

      <DataTable
        rows={auditLogs}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search action, user, record reference, or details..."
        searchFilter={(r, q) =>
          r.action.toLowerCase().includes(q) ||
          r.userName.toLowerCase().includes(q) ||
          r.recordReference.toLowerCase().includes(q) ||
          r.details.toLowerCase().includes(q)
        }
        toolbarExtras={
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <TextField select size="small" label="Module" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} sx={{ minWidth: 185 }}>
              {['All', 'Authentication', 'Candidates', 'Evaluations', 'Scheduling', 'Feedback', 'Reports', 'Settings & RBAC', 'Masters'].map((m) => (
                <MenuItem key={m} value={m}>{m}</MenuItem>
              ))}
            </TextField>
            <TextField size="small" label="User" value={userFilter} onChange={(e) => setUserFilter(e.target.value)} sx={{ minWidth: 150 }} />
            <TextField size="small" label="Activity" value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)} sx={{ minWidth: 160 }} />
            <DateRangeFilter
              label="Activity Date"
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
        }
      />

      <Drawer anchor="right" open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)}>
        {selectedLog && (
          <Box sx={{ width: { xs: 320, sm: 420 }, p: 3, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>{selectedLog.action}</Typography>
            <Typography variant="caption" className="font-mono-tabular" color="text.secondary">
              {selectedLog.id} · {formatDateTime(selectedLog.timestamp)}
            </Typography>
            <Divider />
            <Paper variant="outlined" sx={{ p: 1.75 }}>
              <Typography variant="caption" color="text.secondary">Actor</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedLog.userName} ({selectedLog.userRole})</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>Record Reference</Typography>
              <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>{selectedLog.recordReference}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>Transition</Typography>
              <Typography variant="body2">{selectedLog.previousValue} → <strong>{selectedLog.updatedValue}</strong></Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>Details</Typography>
              <Typography variant="body2">{selectedLog.details}</Typography>
            </Paper>
          </Box>
        )}
      </Drawer>
    </PageTransition>
  );
};

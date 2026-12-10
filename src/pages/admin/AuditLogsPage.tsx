import React, { useMemo, useState } from 'react';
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
import { useAppState } from '../../context/AppStateContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { AuditLogEntry, ROLE_LABELS } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const AuditLogsPage: React.FC = () => {
  const { auditLogs } = useAppState();
  const [moduleFilter, setModuleFilter] = useState('All');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((l) => (moduleFilter === 'All' ? true : l.module === moduleFilter));
  }, [auditLogs, moduleFilter]);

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
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{ROLE_LABELS[r.userRole]}</Typography>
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
          System & Billing Audit Logs
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Immutable trail of sign-ins, assignments, feedback approvals, report downloads, and billing sign-offs
        </Typography>
      </Box>

      <DataTable
        rows={filteredLogs}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search audit logs by user, action, or record ID..."
        searchFilter={(r, q) =>
          r.userName.toLowerCase().includes(q) ||
          r.action.toLowerCase().includes(q) ||
          r.recordReference.toLowerCase().includes(q) ||
          r.details.toLowerCase().includes(q)
        }
        onRowClick={(r) => setSelectedLog(r)}
        toolbarExtras={
          <TextField
            select
            size="small"
            label="Module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="All">All Modules</MenuItem>
            <MenuItem value="Authentication">Authentication</MenuItem>
            <MenuItem value="Candidates">Candidates</MenuItem>
            <MenuItem value="Evaluations">Evaluations</MenuItem>
            <MenuItem value="Scheduling">Scheduling</MenuItem>
            <MenuItem value="Feedback">Feedback</MenuItem>
            <MenuItem value="Reports">Reports</MenuItem>
            <MenuItem value="Billing">Billing</MenuItem>
            <MenuItem value="User Management">User Management</MenuItem>
            <MenuItem value="Settings & RBAC">Settings & RBAC</MenuItem>
            <MenuItem value="Masters">Masters</MenuItem>
          </TextField>
        }
      />

      <Drawer anchor="right" open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)}>
        {selectedLog && (
          <Box sx={{ width: { xs: 320, sm: 420 }, p: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
              Audit Event — {selectedLog.id}
            </Typography>
            <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
              {formatDateTime(selectedLog.timestamp)}
            </Typography>
            <Divider sx={{ mb: 2.5 }} />

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Actor</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {selectedLog.userName} ({ROLE_LABELS[selectedLog.userRole]})
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Action & Module</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {selectedLog.action} · {selectedLog.module}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Record Reference</Typography>
                <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                  {selectedLog.recordReference}
                </Typography>
              </Box>
              <Paper sx={{ p: 2, border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>Previous Value</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1.25 }}>{selectedLog.previousValue}</Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>Updated Value</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-success)' }}>{selectedLog.updatedValue}</Typography>
              </Paper>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Event Details</Typography>
                <Typography variant="body2">{selectedLog.details}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Source IP Address</Typography>
                <Typography variant="body2" className="font-mono-tabular">{selectedLog.ipAddress}</Typography>
              </Box>
            </Box>
          </Box>
        )}
      </Drawer>
    </PageTransition>
  );
};

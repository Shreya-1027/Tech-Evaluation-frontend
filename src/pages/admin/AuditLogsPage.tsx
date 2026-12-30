import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Collapse, Divider, Drawer, IconButton, InputAdornment,
  MenuItem, Paper, Stack, TextField, Typography, useMediaQuery,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import TuneIcon from '@mui/icons-material/Tune';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { useAuth } from '../../context/AuthContext';
import { adminApi, API_CONFIG } from '../../services/apiClient';
import { AuditLogEntry, ROLE_LABELS, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { auditChanges, auditSummary, parseAuditValue } from '../../utils/auditChanges';

const modules = ['Authentication', 'Candidates', 'Evaluations', 'Scheduling', 'Feedback',
  'Reports', 'Billing', 'User Management', 'Settings & RBAC', 'Masters'];
const initial = { module: 'All', user: '', activity: '', dateFrom: '', dateTo: '' };
const clamp = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' };

function LogDetails({ log, close }: { log: AuditLogEntry; close: () => void }) {
  const changes = auditChanges(log);
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 };
  return (
    <Stack spacing={2.5} sx={{ width: 'min(100vw, 560px)', boxSizing: 'border-box', p: { xs: 2, sm: 3 }, overflowWrap: 'anywhere' }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Box>
          <Typography variant="overline" color="text.secondary">Audit details</Typography>
          <Typography component="h2" variant="h5" sx={{ fontWeight: 700 }}>{log.action}</Typography>
          <Typography variant="body2" color="text.secondary">{formatDateTime(log.timestamp)} UTC</Typography>
        </Box>
        <IconButton aria-label="Close audit details" onClick={close}><CloseIcon /></IconButton>
      </Stack>
      <Divider />
      <Box sx={grid}>
        {[['User', log.userName], ['Role', ROLE_LABELS[log.userRole] || log.userRole],
        ['Module', log.module], ['Record reference', log.recordReference]].map(([label, value]) => (
          <Box key={label}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{value}</Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="body2">{log.details}</Typography>
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Box sx={{ ...grid, bgcolor: 'action.hover', px: 2, py: 1 }}>
          <Typography variant="subtitle2">Previous</Typography>
          <Typography variant="subtitle2">Updated</Typography>
        </Box>
        {!changes.length && <Typography variant="body2" sx={{ p: 2 }}>No value change</Typography>}
        {changes.map(({ label, from, to }) => (
          <Box key={label} sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Box sx={grid}>
              <Typography variant="body2">{from}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{to}</Typography>
            </Box>
          </Box>
        ))}
      </Paper>
      <Box component="details">
        <Typography component="summary" variant="subtitle2" sx={{ cursor: 'pointer' }}>Original values</Typography>
        {[['Previous', log.previousValue], ['Updated', log.updatedValue]].map(([label, text]) => {
          const value = parseAuditValue(text);
          return <Box key={label} sx={{ mt: 2 }}>
            <Typography variant="caption">{label}</Typography>
            <Box component="pre" sx={{ bgcolor: 'action.hover', p: 1.5, borderRadius: 1, whiteSpace: 'pre-wrap', fontSize: 12 }}>
              {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
            </Box>
          </Box>;
        })}
      </Box>
      <Typography variant="caption" color="text.secondary">Log ID {log.id}</Typography>
    </Stack>
  );
}

export const AuditLogsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const isSuperadmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isFinanceAuditor = currentUser?.role === UserRole.FINANCE_AUDITOR;
  const baseFilters = isFinanceAuditor ? { ...initial, module: 'Billing' } : initial;
  const compact = useMediaQuery('(max-width: 1240px)');
  const phone = useMediaQuery('(max-width: 599px)');
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const [filters, setFilters] = useState(baseFilters);
  const [draft, setDraft] = useState(baseFilters);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const invalidDates = Boolean(draft.dateFrom && draft.dateTo && draft.dateFrom > draft.dateTo);
  const count = Object.entries(filters).filter(
    ([key, value]) => value && value !== 'All' && !(isFinanceAuditor && key === 'module')
  ).length;

  const [search, setSearch] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    let pending = false;
    setSelected(null);
    setLoading(true);
    setError('');
    setLogs([]);

    async function load() {
      if (pending) return;
      pending = true;
      try {
        const result = await adminApi.getAuditLogs({ ...filters, search }, isSuperadmin);
        if (!active) return;
        setLogs(result.auditLogs);
        setError('');
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
      } finally {
        pending = false;
        if (active) setLoading(false);
      }
    }

    void load();
    const update = () => {
      if (!document.hidden) void load();
    };
    const timer = window.setInterval(update, 30000);
    window.addEventListener('focus', update);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [filters, search, isSuperadmin, currentUser?.id]);

  const rows = API_CONFIG.mock && search
    ? logs.filter(log => [log.action, log.userName, log.recordReference, log.details, log.module]
      .some(value => value?.toLowerCase().includes(search.toLowerCase())))
    : logs;
  const clear = () => {
    setQuery('');
    setSearch('');
    setDraft(initial);
    setFilters({ ...initial });
  };
  const columns: ColumnDef<AuditLogEntry>[] = [
    {
      id: 'timestamp', label: 'Date & time (UTC)', sortable: true, sortValue: r => r.timestamp,
      render: r => {
        const [date, time] = formatDateTime(r.timestamp).split(', ');
        return <Box sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          <Typography variant="body2">{date}</Typography>
          <Typography variant="caption" color="text.secondary">{time}</Typography>
        </Box>;
      },
    },
    {
      id: 'user', label: 'User & role', minWidth: 130,
      render: r => <Box>
        <Typography variant="body2" sx={{ ...clamp, fontWeight: 650 }}>{r.userName}</Typography>
        <Typography variant="caption" color="text.secondary">{ROLE_LABELS[r.userRole] || r.userRole}</Typography>
      </Box>,
    },
    {
      id: 'action', label: 'Activity', minWidth: 150,
      render: r => <Box>
        <Typography variant="body2" sx={{ ...clamp, fontWeight: 600 }}>{r.action}</Typography>
        <Typography variant="caption" color="text.secondary" sx={{ ...clamp, WebkitLineClamp: 1, maxWidth: 230 }}>{r.recordReference}</Typography>
      </Box>,
    },
    {
      id: 'module', label: 'Module',
      render: r => <Chip size="small" label={r.module} sx={{ fontWeight: 600, color: 'var(--color-primary)', bgcolor: 'action.hover' }} />,
    },
    {
      id: 'change', label: 'Change summary', minWidth: 175,
      render: r => <Typography variant="body2" sx={{ ...clamp, maxWidth: 320 }}>{auditSummary(r)}</Typography>,
    },
    {
      id: 'actions', label: 'Details', align: 'right',
      render: r => <Button size="small" endIcon={<ChevronRightIcon />} aria-label={'View ' + r.action + ' for ' + r.recordReference}
        onClick={() => setSelected(r)}>View</Button>,
    },
  ];

  const compactColumns: ColumnDef<AuditLogEntry>[] = [
    {
      id: 'timestamp', label: phone ? 'Activity' : 'Activity & time', sortable: true, sortValue: r => r.timestamp,
      render: r => <Box>
        <Typography variant="body2" sx={{ ...clamp, fontWeight: 650 }}>{r.action}</Typography>
        <Typography variant="caption" color="text.secondary">{formatDateTime(r.timestamp)}</Typography>
        {phone && <Typography variant="body2" sx={clamp}>{r.userName}</Typography>}
        {phone && <Typography variant="caption" sx={clamp}>{auditSummary(r)}</Typography>}
      </Box>,
    },
    {
      id: 'actor', label: 'User & module',
      render: r => <Box>
        <Typography variant="body2" sx={clamp}>{r.userName}</Typography>
        <Typography variant="caption" color="text.secondary">{r.module}</Typography>
      </Box>,
    },
    {
      id: 'summary', label: 'Change summary',
      render: r => <Typography variant="body2" sx={{ ...clamp, maxWidth: 240 }}>{auditSummary(r)}</Typography>,
    },
    {
      id: 'actions', label: 'View', align: 'right',
      render: r => <IconButton size="small" color="primary" aria-label={'View ' + r.action + ' for ' + r.recordReference}
        onClick={() => setSelected(r)}><ChevronRightIcon /></IconButton>,
    },
  ];

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 2,
          mb: isEvaluatorAdmin ? 2 : 2.5,
          ...(isEvaluatorAdmin
            ? {
              p: { xs: 1.75, md: 2 },
              borderRadius: '14px',
              border: '1px solid var(--color-border-subtle)',
              background:
                'linear-gradient(135deg, color-mix(in srgb, var(--color-success) 6%, var(--color-bg-card)) 0%, color-mix(in srgb, #3B82F6 5%, var(--color-bg-card)) 50%, var(--color-bg-card) 100%)',
              boxShadow: 'var(--color-glass-shadow)',
            }
            : {}),
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            component="h1"
            sx={{
              fontWeight: isEvaluatorAdmin ? 800 : 700,
              fontSize: { xs: '1.35rem', md: isEvaluatorAdmin ? '1.65rem' : '1.7rem' },
              letterSpacing: isEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.2,
            }}
          >
            {isFinanceAuditor ? 'Billing Audit History' : 'Audit Logs'}
          </Typography>
        </Box>
      </Box>

      <Paper
        component="form"
        variant="outlined"
        sx={{
          mb: 2,
          p: isEvaluatorAdmin ? { xs: 1.5, md: 1.75 } : 2,
          borderRadius: isEvaluatorAdmin ? '16px' : '12px',
          borderColor: isEvaluatorAdmin ? 'var(--color-border-subtle)' : undefined,
          boxShadow: isEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
          background: isEvaluatorAdmin ? 'var(--color-bg-card)' : undefined,
          ...(isEvaluatorAdmin
            ? {
              '& .MuiOutlinedInput-root': {
                borderRadius: '10px',
                backgroundColor: 'var(--color-bg-subtle)',
              },
            }
            : {}),
        }}
        onSubmit={event => {
          event.preventDefault();
          if (!invalidDates) setFilters({ ...draft });
        }}
      >
        <Stack direction="row" spacing={0} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
          <TextField size="small" placeholder="Search by user, activity or record ID" value={query}
            onChange={event => setQuery(event.target.value)} sx={{ flex: '1 1 300px' }}
            slotProps={{
              htmlInput: { 'aria-label': 'Search audit logs' }, input: {
                startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
              }
            }} />
          {!isFinanceAuditor && (
            <TextField select size="small" label="Module" value={filters.module} sx={{ minWidth: 175 }}
              onChange={event => {
                setDraft({ ...draft, module: event.target.value });
                setFilters({ ...filters, module: event.target.value });
              }}>
              <MenuItem value="All">All modules</MenuItem>
              {modules.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
            </TextField>
          )}
          <Button variant="outlined" startIcon={<TuneIcon />} aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}>Filters{count ? ' (' + count + ')' : ''}</Button>
          {!expanded && (query || count > 0) && <Button onClick={clear}>Clear all</Button>}
        </Stack>
        <Collapse in={expanded}>
          <Box sx={{ display: 'grid', gap: 1.5, mt: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr 1fr auto auto' } }}>
            {(['user', 'activity', 'dateFrom', 'dateTo'] as const).map(key => (
              <TextField key={key} size="small" label={{ user: 'User', activity: 'Activity', dateFrom: 'From date', dateTo: 'To date' }[key]}
                type={key.startsWith('date') ? 'date' : 'text'} value={draft[key]}
                slotProps={{ inputLabel: { shrink: true } }} error={key === 'dateTo' && invalidDates}
                onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
            ))}
            <Button variant="contained" type="submit" disabled={invalidDates}>Apply filters</Button>
            <Button onClick={clear}>Clear all</Button>
          </Box>
          {invalidDates && <Typography color="error" variant="caption">To date must be on or after From date.</Typography>}
        </Collapse>
      </Paper>

      <Box
        sx={
          isEvaluatorAdmin
            ? {
              '& > .MuiPaper-root': {
                border: '1px solid var(--color-border-subtle)',
                borderRadius: '16px',
                boxShadow: 'var(--color-glass-shadow)',
                overflow: 'hidden',
              },
              '& .MuiTableHead .MuiTableCell-root': {
                py: '12px !important',
                px: '12px !important',
                fontSize: '0.7rem !important',
                fontWeight: '700 !important',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: 'var(--color-text-secondary) !important',
                backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 90%, #3B82F6 4%)',
                borderBottom: '1px solid var(--color-border) !important',
                whiteSpace: 'nowrap',
              },
              '& .MuiTableBody .MuiTableCell-root': {
                py: '13px !important',
                px: '12px !important',
                verticalAlign: 'middle',
                borderBottom: '1px solid var(--color-border-subtle) !important',
                fontSize: '0.86rem',
              },
              '& .MuiTableBody .MuiTableRow-root:nth-of-type(even)': {
                backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 45%, transparent)',
              },
              '& .MuiTableBody .MuiTableRow-root:hover': {
                backgroundColor: 'color-mix(in srgb, var(--color-success) 5%, var(--color-bg-hover)) !important',
              },
              '& .MuiTablePagination-root': {
                borderTop: '1px solid var(--color-border-subtle)',
                backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 65%, transparent)',
              },
            }
            : undefined
        }
      >
        {error && logs.length > 0 && <Alert severity="warning">Showing earlier results. {error}</Alert>}
        {error && logs.length === 0 ? (
          <Alert severity="error" action={<Button onClick={() => setFilters({ ...filters })}>Retry</Button>}>{error}</Alert>
        ) : (
          <DataTable
            key={JSON.stringify([filters, search])}
            rows={rows}
            loading={loading}
            columns={phone ? [compactColumns[0], compactColumns[3]] : compact ? compactColumns : columns}
            getRowId={row => row.id}
            onRowClick={setSelected}
            emptyTitle="No matching audit logs"
            emptyDescription="Try a different search or clear the filters."
          />
        )}
      </Box>

      <Drawer anchor="right" open={Boolean(selected)} onClose={() => setSelected(null)}>
        {selected && <LogDetails log={selected} close={() => setSelected(null)} />}
      </Drawer>
    </PageTransition>
  );
};

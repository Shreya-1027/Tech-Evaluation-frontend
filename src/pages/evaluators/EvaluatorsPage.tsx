import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { CurrencyType, Evaluator, MarketType, TimesheetAccess, UserRole } from '../../types';
import { formatCurrency } from '../../utils/formatters';

const MARKET_DEFAULTS: Record<MarketType, { currency: CurrencyType; timezone: string; rate: number }> = {
  Domestic: { currency: 'INR', timezone: 'Asia/Kolkata', rate: 3200 },
  US: { currency: 'USD', timezone: 'America/New_York', rate: 85 },
  UK: { currency: 'GBP', timezone: 'Europe/London', rate: 65 },
};

export const EvaluatorsPage: React.FC = () => {
  const {
    evaluators,
    departments,
    marketConfigs,
    addEvaluator,
    removeEvaluator,
    updateEvaluatorTimesheetAccess,
  } = useAppState();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [marketFilter, setMarketFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [accessFilter, setAccessFilter] = useState('All');
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Evaluator | null>(null);

  // Add Evaluator modal state (Technical Evaluator Admin only)
  const isTechEvalAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const canManageEvaluators = isTechEvalAdmin;

  const allowedMarkets: MarketType[] = useMemo(() => {
    if (isTechEvalAdmin && currentUser?.assignedMarkets.length) {
      return currentUser.assignedMarkets;
    }
    return ['Domestic', 'US', 'UK'];
  }, [isTechEvalAdmin, currentUser]);

  const allowedDepartments = useMemo(() => {
    if (isTechEvalAdmin && currentUser?.assignedDepartments.length) {
      const matched = departments.filter((d) => currentUser.assignedDepartments.includes(d.name));
      return matched.length ? matched : departments;
    }
    return departments;
  }, [isTechEvalAdmin, currentUser, departments]);

  const [addOpen, setAddOpen] = useState(false);
  const [evName, setEvName] = useState('');
  const [evEmail, setEvEmail] = useState('');
  const [evPhone, setEvPhone] = useState('');
  const [evDept, setEvDept] = useState(allowedDepartments[0]?.name || 'Backend Engineering');
  const [evTeam, setEvTeam] = useState(allowedDepartments[0]?.teams[0] || 'Platform APIs');
  const [evMarket, setEvMarket] = useState<MarketType>(allowedMarkets[0] || 'Domestic');
  const [evTimezone, setEvTimezone] = useState(MARKET_DEFAULTS[allowedMarkets[0] || 'Domestic'].timezone);
  const [evSkills, setEvSkills] = useState('');
  const [evExpYears, setEvExpYears] = useState<number>(6);
  const [evMaxLoad, setEvMaxLoad] = useState<number>(6);
  const [evRate, setEvRate] = useState<number>(MARKET_DEFAULTS[allowedMarkets[0] || 'Domestic'].rate);
  const [evAccess, setEvAccess] = useState<TimesheetAccess>('write');
  const [evAvailableToday, setEvAvailableToday] = useState(true);
  const [evBio, setEvBio] = useState('');
  const [addError, setAddError] = useState('');

  const selectedEvaluator = useMemo(
    () => evaluators.find((e) => e.id === selectedEvaluatorId) || null,
    [evaluators, selectedEvaluatorId]
  );

  const scopedEvaluators = useMemo(() => {
    return evaluators.filter((ev) => {
      if (
        currentUser?.role === UserRole.EVALUATOR_ADMIN &&
        (!currentUser.assignedDepartments.includes(ev.department) ||
          !currentUser.assignedMarkets.includes(ev.market))
      ) {
        return false;
      }
      if (marketFilter !== 'All' && ev.market !== marketFilter) return false;
      if (deptFilter !== 'All' && ev.department !== deptFilter) return false;
      if (accessFilter !== 'All' && ev.timesheetAccess !== accessFilter) return false;
      return true;
    });
  }, [evaluators, currentUser, marketFilter, deptFilter, accessFilter]);

  const openAddDialog = () => {
    const defaultMarket = allowedMarkets[0] || 'Domestic';
    const mktCfg = marketConfigs.find((m) => m.market === defaultMarket);
    const defaultDept = allowedDepartments[0];
    setEvName('');
    setEvEmail('');
    setEvPhone(defaultMarket === 'Domestic' ? '+91 98100 00000' : defaultMarket === 'US' ? '+1 415 555 0100' : '+44 20 7946 0100');
    setEvDept(defaultDept?.name || 'Backend Engineering');
    setEvTeam(defaultDept?.teams[0] || 'Core Team');
    setEvMarket(defaultMarket);
    setEvTimezone(mktCfg?.defaultTimezone || MARKET_DEFAULTS[defaultMarket].timezone);
    setEvSkills('');
    setEvExpYears(6);
    setEvMaxLoad(6);
    setEvRate(mktCfg?.standardRate || MARKET_DEFAULTS[defaultMarket].rate);
    setEvAccess('write');
    setEvAvailableToday(true);
    setEvBio('');
    setAddError('');
    setAddOpen(true);
  };

  const handleMarketChange = (nextMarket: MarketType) => {
    setEvMarket(nextMarket);
    const mktCfg = marketConfigs.find((m) => m.market === nextMarket);
    setEvTimezone(mktCfg?.defaultTimezone || MARKET_DEFAULTS[nextMarket].timezone);
    setEvRate(mktCfg?.standardRate || MARKET_DEFAULTS[nextMarket].rate);
  };

  const handleDeptChange = (nextDeptName: string) => {
    setEvDept(nextDeptName);
    const deptObj = departments.find((d) => d.name === nextDeptName);
    setEvTeam(deptObj?.teams[0] || 'Core Team');
  };

  const handleCreateEvaluator = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evName.trim() || !evEmail.includes('@') || !evSkills.trim()) {
      setAddError('Enter evaluator name, valid corporate email, and at least one technical skill.');
      return;
    }
    const skills = evSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (skills.length === 0) {
      setAddError('Please provide comma-separated technical skills.');
      return;
    }

    const mktCfg = marketConfigs.find((m) => m.market === evMarket);
    const currency: CurrencyType = mktCfg?.currency || MARKET_DEFAULTS[evMarket].currency;

    const created = addEvaluator({
      name: evName.trim(),
      email: evEmail.trim(),
      phone: evPhone.trim() || '+91 98000 00000',
      department: evDept,
      team: evTeam,
      market: evMarket,
      timezone: evTimezone,
      skills,
      experienceYears: Math.max(1, Number(evExpYears) || 1),
      maxWeeklyLoad: Math.max(1, Number(evMaxLoad) || 5),
      ratePerEvaluation: Math.max(1, Number(evRate) || MARKET_DEFAULTS[evMarket].rate),
      currency,
      availableToday: evAvailableToday,
      bio:
        evBio.trim() ||
        `${evExpYears}+ years specialist in ${skills.slice(0, 3).join(', ')} supporting ${evDept} panels.`,
      timesheetAccess: evAccess,
    });

    showToast(`Added evaluator ${created.name} (${created.id})`, 'success');
    setAddOpen(false);
  };

  const handleConfirmRemove = () => {
    if (!removeTarget) return;
    const removedName = removeTarget.name;
    if (selectedEvaluatorId === removeTarget.id) {
      setSelectedEvaluatorId(null);
    }
    removeEvaluator(removeTarget.id);
    showToast(`Removed evaluator ${removedName}`, 'info');
    setRemoveTarget(null);
  };

  const handleTimesheetAccessChange = (ev: Evaluator, next: TimesheetAccess) => {
    if (ev.timesheetAccess === next) return;
    updateEvaluatorTimesheetAccess(ev.id, next);
    showToast(
      `${ev.name} timesheet set to ${next === 'write' ? 'Read & Write' : 'Read-Only'}`,
      next === 'write' ? 'success' : 'info'
    );
  };

  const columns: ColumnDef<Evaluator>[] = [
    {
      id: 'id',
      label: 'Evaluator ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'Evaluator',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 165,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.email}</Typography>
        </Box>
      ),
    },
    {
      id: 'dept',
      label: 'Department & Market',
      minWidth: 170,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{r.department}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.market} · {r.timezone}</Typography>
        </Box>
      ),
    },
    {
      id: 'skills',
      label: 'Expertise',
      minWidth: 190,
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-text-primary)' }}>
          {r.skills.slice(0, 3).join(' · ')}
          {r.skills.length > 3 ? ` +${r.skills.length - 3}` : ''}
        </Typography>
      ),
    },
    {
      id: 'workload',
      label: 'Weekly Load',
      minWidth: 140,
      render: (r) => {
        const pct = Math.round((r.currentLoad / r.maxWeeklyLoad) * 100);
        return (
          <Box sx={{ width: 120 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.4 }}>
              <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 600 }}>
                {r.currentLoad}/{r.maxWeeklyLoad} slots
              </Typography>
              <Typography variant="caption" className="tabular-nums" sx={{ color: 'var(--color-text-secondary)' }}>
                {pct}%
              </Typography>
            </Box>
            <LinearProgress variant="determinate" value={Math.min(100, pct)} sx={{ height: 6 }} />
          </Box>
        );
      },
    },
    {
      id: 'rate',
      label: 'Rate / Eval',
      align: 'right',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
          {formatCurrency(r.ratePerEvaluation, r.currency)}
        </Typography>
      ),
    },
    {
      id: 'timesheetAccess',
      label: 'Timesheet Permission',
      minWidth: 165,
      render: (r) =>
        isTechEvalAdmin ? (
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              display: 'inline-flex',
              p: 0.3,
              borderRadius: '7px',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-bg-subtle)',
              gap: 0.35,
            }}
          >
            {(['read', 'write'] as const).map((modeVal) => {
              const active = r.timesheetAccess === modeVal;
              return (
                <Button
                  key={modeVal}
                  size="small"
                  onClick={() => handleTimesheetAccessChange(r, modeVal)}
                  sx={{
                    minWidth: 56,
                    px: 1.1,
                    py: 0.25,
                    fontSize: '0.72rem',
                    fontWeight: active ? 700 : 500,
                    borderRadius: '5px',
                    whiteSpace: 'nowrap',
                    color: active ? '#FFFFFF' : 'var(--color-text-secondary)',
                    background: active
                      ? modeVal === 'write'
                        ? 'var(--color-success)'
                        : 'var(--color-primary-gloss)'
                      : 'transparent',
                    '&:hover': {
                      background: active
                        ? modeVal === 'write'
                          ? 'var(--color-success)'
                          : 'var(--color-primary-gloss)'
                        : 'var(--color-bg-hover)',
                    },
                  }}
                >
                  {modeVal === 'read' ? 'Read' : 'Write'}
                </Button>
              );
            })}
          </Box>
        ) : (
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              color: r.timesheetAccess === 'write' ? 'var(--color-success-text)' : 'var(--color-text-secondary)',
            }}
          >
            {r.timesheetAccess === 'write' ? 'Read & Write' : 'Read-Only'}
          </Typography>
        ),
    },
    {
      id: 'availability',
      label: 'Today',
      render: (r) => <StatusBadge status={r.availableToday ? 'Approved' : 'Pending'} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: canManageEvaluators ? 210 : 100,
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.75 }} onClick={(e) => e.stopPropagation()}>
          <Button size="small" variant="outlined" onClick={() => setSelectedEvaluatorId(r.id)}>
            Profile
          </Button>
          {!isMainAdmin && (
            <Button size="small" variant="text" onClick={() => navigate(`/availability?evaluatorId=${r.id}`)}>
              Timesheet
            </Button>
          )}
          {canManageEvaluators && (
            <Tooltip title="Remove Evaluator">
              <IconButton
                size="small"
                aria-label={`Remove ${r.name}`}
                onClick={() => setRemoveTarget(r)}
                sx={{
                  color: 'var(--color-error)',
                  '&:hover': { backgroundColor: 'var(--color-error-bg)' },
                }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      ),
    },
  ];

  const writeCount = scopedEvaluators.filter((e) => e.timesheetAccess === 'write').length;
  const readCount = scopedEvaluators.length - writeCount;
  const activeDeptTeams = departments.find((d) => d.name === evDept)?.teams || ['Core Team'];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Technical Evaluators
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isMainAdmin
              ? `Read-only evaluator directory across Domestic, US, and UK panels (${writeCount} Write · ${readCount} Read-Only)`
              : `Onboard or remove evaluators, monitor capacity, and manage Timesheet permissions (${writeCount} Write · ${readCount} Read-Only)`}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          {!isMainAdmin && (
            <Button variant="outlined" onClick={() => navigate('/availability')}>
              View Timesheet & Availability
            </Button>
          )}
          {canManageEvaluators && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={openAddDialog}>
              Add Evaluator
            </Button>
          )}
        </Box>
      </Box>

      <DataTable
        rows={scopedEvaluators}
        columns={isTechEvalAdmin ? columns.filter((column) => column.id !== 'workload' && column.id !== 'rate') : columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluators by name or technical skill..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          r.skills.some((s) => s.toLowerCase().includes(q))
        }
        onRowClick={(r) => setSelectedEvaluatorId(r.id)}
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Market"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              sx={{ minWidth: 120 }}
            >
              <MenuItem value="All">All Markets</MenuItem>
              <MenuItem value="Domestic">Domestic</MenuItem>
              <MenuItem value="US">US</MenuItem>
              <MenuItem value="UK">UK</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              sx={{ minWidth: 170 }}
            >
              <MenuItem value="All">All Departments</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Timesheet Access"
              value={accessFilter}
              onChange={(e) => setAccessFilter(e.target.value)}
              sx={{ minWidth: 155 }}
            >
              <MenuItem value="All">All Access</MenuItem>
              <MenuItem value="write">Read & Write</MenuItem>
              <MenuItem value="read">Read-Only</MenuItem>
            </TextField>
          </>
        }
      />

      {/* Evaluator Profile Dialog */}
      <Dialog open={Boolean(selectedEvaluator)} onClose={() => setSelectedEvaluatorId(null)} maxWidth="sm" fullWidth>
        {selectedEvaluator && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              {selectedEvaluator.name} — {selectedEvaluator.id}
            </DialogTitle>
            <DialogContent>
              <Typography variant="body2" sx={{ color: 'var(--color-text-muted)', mb: 2, lineHeight: 1.6 }}>
                {selectedEvaluator.bio}
              </Typography>
              <Paper sx={{ p: 2, border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)', mb: 2 }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Department & Team</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedEvaluator.department} · {selectedEvaluator.team}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Market & Timezone</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{selectedEvaluator.market} ({selectedEvaluator.timezone})</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Completed Evaluations</Typography>
                    <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 700 }}>{selectedEvaluator.completedCount}</Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Avg Quality Rating</Typography>
                    <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 700 }}>{selectedEvaluator.rating} / 5.0</Typography>
                  </Box>
                </Box>
              </Paper>

              {isTechEvalAdmin && (
                <Box
                  sx={{
                    p: 1.75,
                    mb: 2,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border)',
                    backgroundColor: 'var(--color-bg-subtle)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      Timesheet Edit Permission
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {selectedEvaluator.timesheetAccess === 'write'
                        ? 'Evaluator can add, modify, and remove timesheet slots.'
                        : 'Read-only: evaluator cannot modify their timesheet.'}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'inline-flex', gap: 0.75 }}>
                    <Button
                      size="small"
                      variant={selectedEvaluator.timesheetAccess === 'read' ? 'contained' : 'outlined'}
                      onClick={() => handleTimesheetAccessChange(selectedEvaluator, 'read')}
                    >
                      Read-Only
                    </Button>
                    <Button
                      size="small"
                      variant={selectedEvaluator.timesheetAccess === 'write' ? 'contained' : 'outlined'}
                      onClick={() => handleTimesheetAccessChange(selectedEvaluator, 'write')}
                      sx={
                        selectedEvaluator.timesheetAccess === 'write'
                          ? { background: 'var(--color-success)', '&:hover': { background: 'var(--color-success)' } }
                          : undefined
                      }
                    >
                      Read & Write
                    </Button>
                  </Box>
                </Box>
              )}

              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>
                Technical Skills
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>
                {selectedEvaluator.skills.join(' · ')}
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, justifyContent: 'space-between' }}>
              <Box>
                {canManageEvaluators && (
                  <Button
                    color="error"
                    startIcon={<DeleteOutlineIcon fontSize="small" />}
                    onClick={() => setRemoveTarget(selectedEvaluator)}
                  >
                    Remove Evaluator
                  </Button>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button onClick={() => setSelectedEvaluatorId(null)}>Close</Button>
                {!isMainAdmin && (
                  <Button
                    variant="contained"
                    onClick={() => {
                      const id = selectedEvaluator.id;
                      setSelectedEvaluatorId(null);
                      navigate(`/availability?evaluatorId=${id}`);
                    }}
                  >
                    Open Timesheet
                  </Button>
                )}
              </Box>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* Add Evaluator Modal (Tech Eval Admin only) */}
      <Dialog open={addOpen && canManageEvaluators} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleCreateEvaluator}>
          <DialogTitle sx={{ fontWeight: 700 }}>Add Technical Evaluator</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            {addError && (
              <Typography variant="caption" sx={{ color: 'var(--color-error)', fontWeight: 600 }}>
                {addError}
              </Typography>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.75 }}>
              <TextField
                label="Full Name"
                value={evName}
                onChange={(e) => setEvName(e.target.value)}
                required
              />
              <TextField
                label="Corporate Email"
                type="email"
                value={evEmail}
                onChange={(e) => setEvEmail(e.target.value)}
                required
              />
              <TextField
                label="Phone Number"
                value={evPhone}
                onChange={(e) => setEvPhone(e.target.value)}
              />
              <TextField
                select
                label="Market"
                value={evMarket}
                onChange={(e) => handleMarketChange(e.target.value as MarketType)}
              >
                {allowedMarkets.map((m) => (
                  <MenuItem key={m} value={m}>{m}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Department"
                value={evDept}
                onChange={(e) => handleDeptChange(e.target.value)}
              >
                {allowedDepartments.map((d) => (
                  <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Team"
                value={evTeam}
                onChange={(e) => setEvTeam(e.target.value)}
              >
                {activeDeptTeams.map((t) => (
                  <MenuItem key={t} value={t}>{t}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Experience (Years)"
                type="number"
                value={evExpYears}
                onChange={(e) => setEvExpYears(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 1, max: 35 } }}
              />
              <TextField
                label="Max Weekly Load (Slots)"
                type="number"
                value={evMaxLoad}
                onChange={(e) => setEvMaxLoad(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 1, max: 20 } }}
              />
              <TextField
                label={`Rate / Evaluation (${MARKET_DEFAULTS[evMarket].currency})`}
                type="number"
                value={evRate}
                onChange={(e) => setEvRate(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 1 } }}
              />
              <TextField
                select
                label="Timesheet Permission"
                value={evAccess}
                onChange={(e) => setEvAccess(e.target.value as TimesheetAccess)}
              >
                <MenuItem value="write">Read & Write (Can Edit Timesheet)</MenuItem>
                <MenuItem value="read">Read-Only (Locked)</MenuItem>
              </TextField>
            </Box>

            <TextField
              label="Technical Skills (comma-separated)"
              placeholder="e.g. Go, PostgreSQL, Kubernetes, System Design"
              value={evSkills}
              onChange={(e) => setEvSkills(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Specialization & Panel Bio"
              multiline
              minRows={2}
              value={evBio}
              onChange={(e) => setEvBio(e.target.value)}
              placeholder="Brief summary of interview rounds and architecture expertise..."
              fullWidth
            />
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 1.5,
                py: 1,
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                backgroundColor: 'var(--color-bg-subtle)',
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Mark Available Today
              </Typography>
              <Switch
                size="small"
                checked={evAvailableToday}
                onChange={(e) => setEvAvailableToday(e.target.checked)}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              Add Evaluator
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Remove Evaluator Confirmation Dialog */}
      <Dialog open={Boolean(removeTarget) && canManageEvaluators} onClose={() => setRemoveTarget(null)} maxWidth="xs" fullWidth>
        {removeTarget && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>Remove Technical Evaluator?</DialogTitle>
            <DialogContent>
              <Typography variant="body2" sx={{ color: 'var(--color-text-muted)', mb: 1.5 }}>
                Are you sure you want to remove <strong>{removeTarget.name}</strong> ({removeTarget.id}) from the active evaluator roster?
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                Department: {removeTarget.department} · Market: {removeTarget.market}
                {removeTarget.currentLoad > 0 ? ` · Currently assigned ${removeTarget.currentLoad} active slot(s)` : ''}
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setRemoveTarget(null)}>Cancel</Button>
              <Button variant="contained" color="error" onClick={handleConfirmRemove}>
                Remove Evaluator
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

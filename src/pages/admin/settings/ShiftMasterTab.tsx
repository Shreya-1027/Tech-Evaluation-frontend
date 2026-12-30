import React, { Dispatch, SetStateAction, useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, MenuItem, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useToast } from '../../../context/ToastContext';
import { evaluatorsApi } from '../../../services/apiClient';
import { workingShiftToMasterRecord } from '../../../services/shiftMasterStorage';
import { useAppState } from '../../../context/AppStateContext';
import { useAuth } from '../../../context/AuthContext';
import { MarketType, ShiftDayName, ShiftDayTiming, ShiftBreakRecord, ShiftMasterRecord, UserRole } from '../../../types';
import { TablePaginationFooter } from '../../../components/TablePaginationFooter';
import { useTablePagination } from '../../../hooks/useTablePagination';

const DAYS: ShiftDayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
type DayName = ShiftDayName;
type DayShift = ShiftDayTiming;
type ShiftBreak = ShiftBreakRecord;
export type ShiftMaster = ShiftMasterRecord;

const newDays = (): Record<DayName, DayShift> => Object.fromEntries(DAYS.map((day) => [day, {
  enabled: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].includes(day),
  start: '09:30', end: '18:30', type: 'Full Day' as const,
}])) as Record<DayName, DayShift>;
const freshShift = (): Omit<ShiftMaster, 'id'> => ({ code: '', name: '', market: 'Domestic', timezone: 'Asia/Kolkata', active: true, days: newDays(), breaks: [] });
const minutes = (value: string) => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };

interface Props { shifts: ShiftMaster[]; setShifts: Dispatch<SetStateAction<ShiftMaster[]>> }

export const ShiftMasterTab: React.FC<Props> = ({ shifts, setShifts }) => {
  const { zones } = useAppState();
  const { currentUser } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [marketFilter, setMarketFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dialog, setDialog] = useState<'closed' | 'edit' | 'view'>('closed');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ShiftMaster, 'id'>>(freshShift);
  const [copySourceDay, setCopySourceDay] = useState<DayName>('Monday');
  const [deleteTarget, setDeleteTarget] = useState<ShiftMaster | null>(null);
  const [saving, setSaving] = useState(false);
  const readOnly = dialog === 'view';

  const visibleShifts = useMemo(() => shifts.filter((shift) => {
    const q = search.trim().toLowerCase();
    return (!q || shift.name.toLowerCase().includes(q) || shift.code.toLowerCase().includes(q) || shift.timezone.toLowerCase().includes(q))
      && (marketFilter === 'All'
        || (marketFilter === 'US/UK' && (shift.market === 'US' || shift.market === 'UK'))
        || shift.market === marketFilter)
      && (statusFilter === 'All' || (statusFilter === 'Active') === shift.active);
  }), [shifts, search, marketFilter, statusFilter]);

  const pagination = useTablePagination(visibleShifts);

  useEffect(() => {
    pagination.resetPage();
  }, [search, marketFilter, statusFilter, pagination.resetPage]);

  const open = (kind: 'edit' | 'view', shift?: ShiftMaster) => {
    setEditingId(shift?.id || null);
    setForm(shift ? { code: shift.code, name: shift.name, market: shift.market, timezone: shift.timezone, active: shift.active,
      days: Object.fromEntries(DAYS.map((day) => [day, { ...shift.days[day] }])) as Record<DayName, DayShift>,
      breaks: shift.breaks.map((item) => ({ ...item, days: [...item.days] })) } : freshShift());
    setCopySourceDay('Monday');
    setDialog(kind);
  };

  const updateDay = (day: DayName, patch: Partial<DayShift>) => setForm((previous) => ({ ...previous, days: { ...previous.days, [day]: { ...previous.days[day], ...patch } },
    breaks: patch.enabled === false ? previous.breaks.map(item => ({ ...item, days: item.days.filter(d => d !== day) })) : previous.breaks,
  }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const code = form.code.trim().toUpperCase();
    if (!form.name.trim() || !code) { showToast('Shift name and code are required', 'error'); return; }
    if (shifts.some((shift) => shift.code.toLowerCase() === code.toLowerCase() && shift.id !== editingId)) { showToast('Shift code must be unique', 'error'); return; }
    if (!DAYS.some((day) => form.days[day].enabled)) { showToast('Select at least one working day', 'error'); return; }
    for (const day of DAYS) {
      const hours = form.days[day];
      if (hours.enabled && (!hours.start || !hours.end || minutes(hours.end) <= minutes(hours.start))) { showToast(`${day}: end time must be later than start time`, 'error'); return; }
      const applicable = form.breaks.filter((item) => item.days.includes(day));
      for (const item of applicable) {
        if (!item.start || !item.end || !hours.enabled || minutes(item.start) < minutes(hours.start) || minutes(item.end) > minutes(hours.end) || minutes(item.end) <= minutes(item.start)) {
          showToast(`${item.name || 'Break'} must fall within the ${day} shift`, 'error'); return;
        }
      }
      const sorted = applicable.slice().sort((a, b) => minutes(a.start) - minutes(b.start));
      if (sorted.some((item, index) => index > 0 && minutes(item.start) < minutes(sorted[index - 1].end))) {
        showToast(`Breaks cannot overlap on ${day}`, 'error'); return;
      }
    }
    if (form.breaks.some((item) => !item.name.trim() || !item.days.length)) { showToast('Each break needs a name and at least one applicable day', 'error'); return; }

    const workingDays = DAYS.filter((day) => form.days[day].enabled);
    const firstDay = workingDays[0];
    const payload = {
      code,
      name: form.name.trim(),
      market: form.market,
      timezone: form.timezone,
      active: form.active,
      workingDays,
      startTime: firstDay ? form.days[firstDay].start : '09:30',
      endTime: firstDay ? form.days[firstDay].end : '18:30',
      dayTimings: form.days,
      breakTimes: form.breaks.map((b) => ({
        id: b.id,
        label: b.name.trim(),
        name: b.name.trim(),
        startTime: b.start,
        endTime: b.end,
        type: b.type,
        days: b.days,
      })),
    };

    setSaving(true);
    try {
      if (editingId) {
        const res = await evaluatorsApi.updateShift(editingId, payload);
        const mapped = workingShiftToMasterRecord(res.shift);
        setShifts((previous) => previous.map((shift) => (shift.id === editingId ? mapped : shift)));
        showToast('Shift updated and synced to assigned evaluators', 'success');
      } else {
        const res = await evaluatorsApi.createShift(payload);
        const mapped = workingShiftToMasterRecord(res.shift);
        setShifts((previous) => [mapped, ...previous]);
        setSearch('');
        setMarketFilter('All');
        setStatusFilter('All');
        showToast('Shift created in Main Admin Shift Master', 'success');
      }

      setDialog('closed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save shift', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyHours = () => {
    const source = form.days[copySourceDay];
    setForm((previous) => ({ ...previous, days: Object.fromEntries(DAYS.map((day) => [day, previous.days[day].enabled ? { ...previous.days[day], start: source.start, end: source.end, type: source.type } : previous.days[day]])) as Record<DayName, DayShift> }));
    showToast(`Copied ${copySourceDay} timing to working days`, 'success');
  };

  const addBreak = () => setForm((previous) => ({ ...previous, breaks: [...previous.breaks, { id: `BR-${Date.now()}`, name: '', start: '11:00', end: '11:15', type: 'Tea', days: DAYS.filter((day) => previous.days[day].enabled) }] }));
  const patchBreak = (id: string, patch: Partial<ShiftBreak>) => setForm((previous) => ({ ...previous, breaks: previous.breaks.map((item) => item.id === id ? { ...item, ...patch } : item) }));

  return <Box>
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, mb: 1.5 }}>
      <TextField size="small" placeholder="Search shifts..." value={search} onChange={(event) => setSearch(event.target.value)} sx={{ minWidth: 190 }} />
      <TextField select size="small" label="Market" value={marketFilter} onChange={(event) => setMarketFilter(event.target.value)} sx={{ minWidth: 145 }}>
        {['All', 'Domestic', 'US/UK'].map((value) => <MenuItem key={value} value={value}>{value === 'All' ? 'All Markets' : value}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} sx={{ minWidth: 135 }}>
        {['All', 'Active', 'Inactive'].map((value) => <MenuItem key={value} value={value}>{value === 'All' ? 'All Statuses' : value}</MenuItem>)}
      </TextField>
      <Box sx={{ flex: 1 }} />
      <Button variant="contained" startIcon={<AddIcon />} onClick={() => open('edit')}>Add Shift</Button>
    </Box>
    <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
      <Table size="small" sx={{ minWidth: 980 }}>
        <TableHead><TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
          {['Shift Code', 'Shift Name', 'Market', 'Time Zone', 'Working Days', 'Shift Timing', 'Breaks', 'Status', 'Actions'].map((label) => <TableCell key={label} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</TableCell>)}
        </TableRow></TableHead>
        <TableBody>{pagination.pagedRows.map((shift) => {
          const days = DAYS.filter((day) => shift.days[day].enabled);
          const timing = days.map((day) => `${day.slice(0, 3)} ${shift.days[day].start}–${shift.days[day].end}`).join(' · ');
          return <TableRow key={shift.id} hover>
            <TableCell sx={{ color: 'var(--color-primary)', fontWeight: 700 }}>{shift.code}</TableCell><TableCell sx={{ fontWeight: 700 }}>{shift.name}</TableCell><TableCell>{shift.market}</TableCell>
            <TableCell>{shift.timezone}</TableCell><TableCell>{days.map((day) => day.slice(0, 3)).join(', ') || '—'}</TableCell>
            <TableCell><Typography variant="caption">{timing || 'No working days'}</Typography></TableCell><TableCell>{shift.breaks.length}</TableCell>
            <TableCell sx={{ color: shift.active ? 'success.main' : 'text.secondary', fontWeight: 600 }}>{shift.active ? 'Active' : 'Inactive'}</TableCell>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
              <Tooltip title="View"><IconButton size="small" onClick={() => open('view', shift)}><VisibilityOutlinedIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Edit"><IconButton size="small" onClick={() => open('edit', shift)}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Delete"><IconButton size="small" color="error" onClick={() => setDeleteTarget(shift)}><DeleteOutlineOutlinedIcon fontSize="small" /></IconButton></Tooltip>
            </TableCell>
          </TableRow>;
        })}
        {visibleShifts.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 5, color: 'text.secondary' }}>No shifts found. Add a shift to get started.</TableCell></TableRow>}</TableBody>
      </Table>
    </TableContainer>
    <TablePaginationFooter
      count={visibleShifts.length}
      page={pagination.page}
      rowsPerPage={pagination.rowsPerPage}
      onPageChange={pagination.setPage}
      onRowsPerPageChange={pagination.handleRowsPerPageChange}
    />

    <Dialog open={dialog !== 'closed'} onClose={() => !saving && setDialog('closed')} fullWidth maxWidth="md" slotProps={{ paper: { sx: { borderRadius: 2 } } }}>
      <form onSubmit={save}>
        <DialogTitle sx={{ fontWeight: 700 }}>{readOnly ? 'View Shift' : editingId ? 'Edit Shift' : 'Add Shift'}</DialogTitle>
        <DialogContent dividers sx={{ maxHeight: '72vh', overflowY: 'auto' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>Basic Shift Information</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
            <TextField label="Shift Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={readOnly} />
            <TextField label="Shift Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} disabled={readOnly} />
            <TextField select label="Market" value={form.market} onChange={(e) => { const market = e.target.value as MarketType; setForm({ ...form, market, timezone: market === 'US' ? 'America/New_York' : market === 'UK' ? 'Europe/London' : 'Asia/Kolkata' }); }} disabled={readOnly}>
              {(['Domestic', 'US', 'UK'] as MarketType[]).map((market) => <MenuItem key={market} value={market}>{market}</MenuItem>)}
            </TextField>
            <TextField select label="Time Zone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} disabled={readOnly}>
              {form.timezone && !zones.some(z => z.iana === form.timezone) && <MenuItem value={form.timezone}>{form.timezone}</MenuItem>}
              {zones.map((zone) => <MenuItem key={zone.iana} value={zone.iana}>{zone.label}</MenuItem>)}
            </TextField>
          </Box>

          <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 3, mb: 1 }}>Working Days & Day-Wise Shift Timings</Typography>
          {!readOnly && <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1, flexWrap: 'wrap' }}>
            <TextField select size="small" label="Copy timing from" value={copySourceDay} onChange={(e) => setCopySourceDay(e.target.value as DayName)} sx={{ minWidth: 180 }}>{DAYS.map((day) => <MenuItem key={day} value={day}>{day}</MenuItem>)}</TextField>
            <Button size="small" variant="outlined" onClick={copyHours}>Copy to selected working days</Button>
          </Box>}
          <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 1 }}><Table size="small">
            <TableHead><TableRow><TableCell>Day</TableCell><TableCell>Working</TableCell><TableCell>Start</TableCell><TableCell>End</TableCell><TableCell>Shift Type</TableCell></TableRow></TableHead>
            <TableBody>{DAYS.map((day) => <TableRow key={day}>
              <TableCell sx={{ fontWeight: 600 }}>{day}</TableCell><TableCell><Checkbox checked={form.days[day].enabled} disabled={readOnly} onChange={(e) => updateDay(day, { enabled: e.target.checked })} /></TableCell>
              <TableCell><TextField size="small" type="time" value={form.days[day].start} disabled={readOnly || !form.days[day].enabled} onChange={(e) => updateDay(day, { start: e.target.value })} /></TableCell>
              <TableCell><TextField size="small" type="time" value={form.days[day].end} disabled={readOnly || !form.days[day].enabled} onChange={(e) => updateDay(day, { end: e.target.value })} /></TableCell>
              <TableCell><TextField select size="small" value={form.days[day].type} disabled={readOnly || !form.days[day].enabled} onChange={(e) => updateDay(day, { type: e.target.value as DayShift['type'] })}><MenuItem value="Full Day">Full Day</MenuItem><MenuItem value="Half Day">Half Day</MenuItem></TextField></TableCell>
            </TableRow>)}</TableBody>
          </Table></TableContainer>

          {!isMainAdmin && (
            <>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 3, mb: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Break Schedule</Typography>
                {!readOnly && <Button size="small" startIcon={<AddIcon />} onClick={addBreak}>Add Break</Button>}
              </Box>
              {form.breaks.length === 0 && <Typography variant="body2" color="text.secondary">No breaks configured for this shift.</Typography>}
              {form.breaks.map((item) => <Paper key={item.id} variant="outlined" sx={{ p: 1.5, mb: 1.25, borderRadius: 1.5 }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.4fr 1fr 1fr 1fr auto' }, gap: 1.25, alignItems: 'center' }}>
                  <TextField size="small" label="Break Name" value={item.name} disabled={readOnly} onChange={(e) => patchBreak(item.id, { name: e.target.value })} />
                  <TextField size="small" label="Start" type="time" value={item.start} disabled={readOnly} onChange={(e) => patchBreak(item.id, { start: e.target.value })} />
                  <TextField size="small" label="End" type="time" value={item.end} disabled={readOnly} onChange={(e) => patchBreak(item.id, { end: e.target.value })} />
                  <TextField select size="small" label="Type" value={item.type} disabled={readOnly} onChange={(e) => patchBreak(item.id, { type: e.target.value as ShiftBreak['type'] })}><MenuItem value="Lunch">Lunch</MenuItem><MenuItem value="Tea">Tea</MenuItem><MenuItem value="Other">Other</MenuItem></TextField>
                  {!readOnly && <IconButton color="error" onClick={() => setForm((previous) => ({ ...previous, breaks: previous.breaks.filter((entry) => entry.id !== item.id) }))}><DeleteOutlineOutlinedIcon /></IconButton>}
                </Box>
                <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>Applicable days</Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>{DAYS.map((day) => <FormControlLabel key={day} sx={{ mr: 1 }} control={<Checkbox size="small" checked={item.days.includes(day)} disabled={readOnly || !form.days[day].enabled} onChange={(e) => patchBreak(item.id, { days: e.target.checked ? [...item.days, day] : item.days.filter((value) => value !== day) })} />} label={<Typography variant="caption">{day.slice(0, 3)}</Typography>} />)}</Box>
              </Paper>)}
            </>
          )}

          <Typography variant="subtitle2" sx={{ fontWeight: 700, mt: 3, mb: 1 }}>Shift Status</Typography>
          <FormControlLabel control={<Checkbox checked={form.active} disabled={readOnly} onChange={(e) => setForm({ ...form, active: e.target.checked })} />} label={form.active ? 'Active' : 'Inactive'} />
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}><Button disabled={saving} onClick={() => setDialog('closed')}>{readOnly ? 'Close' : 'Cancel'}</Button>{!readOnly && <Button type="submit" disabled={saving} variant="contained" startIcon={<SaveOutlinedIcon fontSize="small" />}>{saving ? 'Saving...' : 'Save Shift'}</Button>}</DialogActions>
      </form>
    </Dialog>
    <Dialog open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)}>
      <DialogTitle sx={{ fontWeight: 700 }}>Delete Shift?</DialogTitle><DialogContent><Typography>Delete “{deleteTarget?.name}” ({deleteTarget?.code})? This action cannot be undone.</Typography></DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}><Button onClick={() => setDeleteTarget(null)}>Cancel</Button><Button color="error" variant="contained" onClick={async () => {
        if (!deleteTarget) return;
        try {
          await evaluatorsApi.deleteShift(deleteTarget.id);
          setShifts((previous) => previous.filter((shift) => shift.id !== deleteTarget.id));

          showToast('Shift deleted', 'success');
          setDeleteTarget(null);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to delete shift', 'error');
        }
      }}>Delete Shift</Button></DialogActions>
    </Dialog>
  </Box>;
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi } from '../../services/apiClient';
import {
  CurrencyType,
  EvaluatorPayrollType,
  EvaluatorProfileDto,
  ExpertiseLevel,
  ShiftBreakTimeDto,
  WorkingShiftDto,
} from '../../types';
import { ALL_TIMEZONES } from '../../utils/formatters';

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

const format12h = (hhmm: string): string => {
  const [hStr, mStr] = (hhmm || '09:30').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const EvaluatorsPage: React.FC = () => {
  const { showToast } = useToast();

  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [shifts, setShifts] = useState<WorkingShiftDto[]>([]);
  const [editing, setEditing] = useState<EvaluatorProfileDto | null>(null);
  const [updatingIds, setUpdatingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('+91 98100 00000');
  const [department, setDepartment] = useState('Backend Engineering');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [overallExp, setOverallExp] = useState(6);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [primarySkillName, setPrimarySkillName] = useState('Python');
  const [primarySkillExp, setPrimarySkillExp] = useState(5);

  // Admin-decided Shift, Breaks & Payroll
  const [shiftId, setShiftId] = useState<string>('SHF-DAY');
  const [shiftName, setShiftName] = useState<string>('Day Shift (IST Standard)');
  const [workingHoursStart, setWorkingHoursStart] = useState('09:30');
  const [workingHoursEnd, setWorkingHoursEnd] = useState('18:30');
  const [workingDays, setWorkingDays] = useState<string[]>(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  const [breakTimes, setBreakTimes] = useState<ShiftBreakTimeDto[]>([]);
  const [payrollType, setPayrollType] = useState<EvaluatorPayrollType>('Per Evaluation');
  const [currency, setCurrency] = useState<CurrencyType>('INR');
  const [ratePerEvaluation, setRatePerEvaluation] = useState<number>(3200);
  const [monthlySalary, setMonthlySalary] = useState<number>(0);

  const loadEvaluators = useCallback(async () => {
    try {
      const [res, shiftRes] = await Promise.all([evaluatorsApi.list(), evaluatorsApi.listShifts()]);
      setEvaluators(res.evaluators);
      setShifts(shiftRes.shifts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluators', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadEvaluators();
  }, [loadEvaluators]);

  const applyShiftPreset = (selectedId: string) => {
    setShiftId(selectedId);
    if (selectedId === 'CUSTOM') {
      setShiftName('Custom Shift');
      return;
    }
    const found = shifts.find((s) => s.id === selectedId);
    if (found) {
      setShiftName(found.name);
      setWorkingHoursStart(found.startTime);
      setWorkingHoursEnd(found.endTime);
      setWorkingDays(found.workingDays);
      setBreakTimes(found.breakTimes);
    }
  };

  const openForm = (evaluator: EvaluatorProfileDto | null) => {
    setEditing(evaluator);
    setName(evaluator?.name ?? '');
    setEmail(evaluator?.email ?? '');
    setEmployeeId(evaluator?.employeeId ?? '');
    setContactNumber(evaluator?.contactNumber ?? '+91 98100 00000');
    setDepartment(evaluator?.department ?? 'Backend Engineering');
    setTimezone(evaluator?.timezone ?? 'Asia/Kolkata');
    setOverallExp(evaluator?.overallExperienceYears ?? 6);
    setExpertiseLevel(evaluator?.expertiseLevel ?? 'Advanced');
    setPrimarySkillName('Python');
    setPrimarySkillExp(5);

    const defaultShift = shifts.find((s) => s.id === (evaluator?.shiftId || 'SHF-DAY')) || shifts[0];
    setShiftId(evaluator?.shiftId || defaultShift?.id || 'SHF-DAY');
    setShiftName(evaluator?.shiftName || defaultShift?.name || 'Day Shift (IST Standard)');
    setWorkingHoursStart(evaluator?.workingHoursStart || defaultShift?.startTime || '09:30');
    setWorkingHoursEnd(evaluator?.workingHoursEnd || defaultShift?.endTime || '18:30');
    setWorkingDays(
      evaluator?.workingDays?.length
        ? evaluator.workingDays
        : defaultShift?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
    );
    setBreakTimes(evaluator?.breakTimes?.length ? evaluator.breakTimes : defaultShift?.breakTimes || []);
    setPayrollType(evaluator?.payrollType || 'Per Evaluation');
    setCurrency(evaluator?.currency || 'INR');
    setRatePerEvaluation(evaluator?.ratePerEvaluation ?? 3200);
    setMonthlySalary(evaluator?.monthlySalary ?? 0);
    setFormOpen(true);
  };

  const toggleActive = async (id: string, active: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);
    try {
      await evaluatorsApi.setActive(id, active);
      setEvaluators((rows) => rows.map((row) => row.id === id ? { ...row, active } : row));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update evaluator status', 'error');
    } finally {
      setUpdatingIds((ids) => ids.filter((pendingId) => pendingId !== id));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      showToast('Valid name and email are required', 'error');
      return;
    }
    const profile = {
      name: name.trim(),
      contactNumber: contactNumber.trim(),
      department,
      timezone,
      overallExperienceYears: Number(overallExp),
      expertiseLevel,
      shiftId: shiftId === 'CUSTOM' ? undefined : shiftId,
      shiftName: shiftName.trim() || 'Custom Shift',
      workingHoursStart,
      workingHoursEnd,
      workingDays: workingDays.length ? workingDays : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      breakTimes,
      payrollType,
      currency,
      ratePerEvaluation: Number(ratePerEvaluation || 0),
      monthlySalary: Number(monthlySalary || 0),
    };
    setSaving(true);
    try {
      if (editing) {
        const { evaluator } = await evaluatorsApi.updateProfile(editing.id, profile);
        setEvaluators((rows) => rows.map((row) => row.id === evaluator.id ? { ...evaluator, active: row.active } : row));
        showToast(`Updated evaluator ${profile.name}`, 'success');
        setFormOpen(false);
        return;
      }

      await evaluatorsApi.create({
        ...profile,
        email: email.trim(),
        employeeId: employeeId.trim() || undefined,
        market: 'Domestic',
        skillsets: primarySkillName.trim()
          ? [
              {
                skillName: primarySkillName.trim(),
                experienceYears: Number(primarySkillExp),
                expertiseLevel,
                isPrimary: true,
                preferenceRank: 1,
              },
            ]
          : [],
      });
      showToast(`Added evaluator ${name.trim()}`, 'success');
      setFormOpen(false);
      await loadEvaluators();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save evaluator', 'error');
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<EvaluatorProfileDto>[] = [
    {
      id: 'empId',
      label: 'Employee ID',
      sortable: true,
      sortValue: (r) => r.employeeId,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.employeeId}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'Evaluator',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 185,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          <Typography variant="caption" color="text.secondary">{r.email} · {r.contactNumber}</Typography>
        </Box>
      ),
    },
    {
      id: 'skills',
      label: 'Ranked Skillsets & Per-Skill Exp',
      minWidth: 260,
      render: (r) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {r.skillsets.slice(0, 4).map((s) => (
            <Chip
              key={s.id}
              size="small"
              variant={s.preferenceRank === 1 ? 'filled' : 'outlined'}
              color={s.preferenceRank === 1 ? 'primary' : 'default'}
              label={`#${s.preferenceRank} ${s.skillName} (${s.experienceYears}y)`}
            />
          ))}
        </Box>
      ),
    },
    {
      id: 'schedule',
      label: 'Assigned Shift & Breaks',
      minWidth: 230,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: 'var(--color-primary)' }}>
            {r.shiftName || 'Day Shift (IST Standard)'}
          </Typography>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>
            {format12h(r.workingHoursStart)} – {format12h(r.workingHoursEnd)} ({r.workingDays.length}d/wk) · {r.timezone}
          </Typography>
          {r.breakTimes?.length > 0 && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
              Breaks: {r.breakTimes.map((b) => `${b.label} (${format12h(b.startTime)}–${format12h(b.endTime)})`).join(', ')}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'payroll',
      label: 'Payroll',
      minWidth: 165,
      render: (r) => (
        <Box>
          <Chip size="small" label={r.payrollType || 'Per Evaluation'} variant="outlined" sx={{ mb: 0.4, fontWeight: 600 }} />
          <Typography variant="caption" className="font-mono-tabular" sx={{ display: 'block', fontWeight: 600 }}>
            {r.payrollType === 'Monthly Fixed'
              ? `${r.currency} ${Number(r.monthlySalary || 0).toLocaleString()} / mo`
              : r.payrollType === 'Hybrid'
              ? `${r.currency} ${Number(r.monthlySalary || 0).toLocaleString()} / mo + ${r.currency} ${Number(r.ratePerEvaluation || 0).toLocaleString()} / eval`
              : `${r.currency} ${Number(r.ratePerEvaluation || 0).toLocaleString()} / eval`}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit evaluator">
            <IconButton size="small" aria-label={`Edit ${r.name}`} onClick={() => openForm(r)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <FormControlLabel
            sx={{ m: 0, minWidth: 100 }}
            label={r.active ? 'Active' : 'Inactive'}
            control={
              <Switch
                size="small"
                checked={r.active}
                disabled={updatingIds.includes(r.id)}
                onChange={(_, active) => void toggleActive(r.id, active)}
                slotProps={{ input: { 'aria-label': `Active status for ${r.name}` } }}
              />
            }
          />
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Technical Evaluators Directory
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage evaluator profiles, ranked skills, and account status
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openForm(null)}>
          Add Evaluator
        </Button>
      </Box>

      <DataTable
        rows={evaluators}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name, employee ID, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.employeeId.toLowerCase().includes(q) ||
          r.skillsets.some((s) => s.skillName.toLowerCase().includes(q))
        }
      />

      <Dialog open={formOpen} onClose={() => !saving && setFormOpen(false)} maxWidth="md" fullWidth>
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editing ? 'Edit Evaluator' : 'Add Technical Evaluator'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Evaluator Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} slotProps={{ input: { readOnly: Boolean(editing) } }} required />
              <TextField label="Employee ID (Optional)" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} slotProps={{ input: { readOnly: Boolean(editing) } }} />
              <TextField label="Contact Number" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} />
              <TextField select label="Time Zone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
              <TextField label="Overall Experience (Yrs)" type="number" value={overallExp} onChange={(e) => setOverallExp(Number(e.target.value))} />
              <TextField select label="Expertise Level" value={expertiseLevel} onChange={(e) => setExpertiseLevel(e.target.value as ExpertiseLevel)}>
                {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map((lvl) => (
                  <MenuItem key={lvl} value={lvl}>{lvl}</MenuItem>
                ))}
              </TextField>
            </Box>
            {!editing && (
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Initial #1 Skillset" value={primarySkillName} onChange={(e) => setPrimarySkillName(e.target.value)} />
              <TextField label="Skill Experience (Yrs)" type="number" value={primarySkillExp} onChange={(e) => setPrimarySkillExp(Number(e.target.value))} />
            </Box>
            )}

            <Divider sx={{ my: 0.5 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Assigned Working Shift & Break Times
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr' }, gap: 1.25 }}>
              <TextField
                select
                size="small"
                label="Working Shift"
                value={shiftId}
                onChange={(e) => applyShiftPreset(e.target.value)}
                sx={{ gridColumn: { sm: 'span 2' } }}
              >
                {shifts.map((s) => (
                  <MenuItem key={s.id} value={s.id}>
                    {s.name} ({format12h(s.startTime)} – {format12h(s.endTime)})
                  </MenuItem>
                ))}
                <MenuItem value="CUSTOM">Custom Shift</MenuItem>
              </TextField>
              <TextField
                size="small"
                type="time"
                label="Shift Start"
                slotProps={{ inputLabel: { shrink: true } }}
                value={workingHoursStart}
                onChange={(e) => setWorkingHoursStart(e.target.value)}
              />
              <TextField
                size="small"
                type="time"
                label="Shift End"
                slotProps={{ inputLabel: { shrink: true } }}
                value={workingHoursEnd}
                onChange={(e) => setWorkingHoursEnd(e.target.value)}
              />
            </Box>
            {shiftId === 'CUSTOM' && (
              <TextField
                size="small"
                label="Custom Shift Name"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
              />
            )}

            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)', display: 'block', mb: 0.75 }}>
                Shift Working Days
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                {ALL_DAYS.map((day) => {
                  const selected = workingDays.includes(day);
                  return (
                    <Chip
                      key={day}
                      size="small"
                      clickable
                      label={day.slice(0, 3)}
                      color={selected ? 'primary' : 'default'}
                      variant={selected ? 'filled' : 'outlined'}
                      onClick={() =>
                        setWorkingDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]))
                      }
                    />
                  );
                })}
              </Box>
            </Box>

            <Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
                  Included Break Times
                </Typography>
                <Button
                  size="small"
                  variant="text"
                  startIcon={<AddIcon />}
                  onClick={() =>
                    setBreakTimes((prev) => [
                      ...prev,
                      { id: `BRK-${Date.now()}`, label: 'Break', startTime: '16:00', endTime: '16:15' },
                    ])
                  }
                >
                  Add Break
                </Button>
              </Box>
              {breakTimes.length === 0 ? (
                <Typography variant="caption" color="text.secondary">No break windows added to this shift.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {breakTimes.map((brk, idx) => (
                    <Box key={brk.id || idx} sx={{ display: 'grid', gridTemplateColumns: '1fr 120px 120px auto', gap: 1, alignItems: 'center' }}>
                      <TextField
                        size="small"
                        label="Break Label"
                        value={brk.label}
                        onChange={(e) =>
                          setBreakTimes((prev) => prev.map((b, i) => (i === idx ? { ...b, label: e.target.value } : b)))
                        }
                      />
                      <TextField
                        size="small"
                        type="time"
                        label="Start"
                        slotProps={{ inputLabel: { shrink: true } }}
                        value={brk.startTime}
                        onChange={(e) =>
                          setBreakTimes((prev) => prev.map((b, i) => (i === idx ? { ...b, startTime: e.target.value } : b)))
                        }
                      />
                      <TextField
                        size="small"
                        type="time"
                        label="End"
                        slotProps={{ inputLabel: { shrink: true } }}
                        value={brk.endTime}
                        onChange={(e) =>
                          setBreakTimes((prev) => prev.map((b, i) => (i === idx ? { ...b, endTime: e.target.value } : b)))
                        }
                      />
                      <IconButton
                        size="small"
                        color="error"
                        aria-label="Remove break"
                        onClick={() => setBreakTimes((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <DeleteOutlineOutlinedIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              )}
            </Box>

            <Divider sx={{ my: 0.5 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Evaluator Payroll Setup
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.25 }}>
              <TextField
                select
                size="small"
                label="Payroll Type"
                value={payrollType}
                onChange={(e) => setPayrollType(e.target.value as EvaluatorPayrollType)}
              >
                <MenuItem value="Per Evaluation">Per Evaluation</MenuItem>
                <MenuItem value="Monthly Fixed">Monthly Fixed</MenuItem>
                <MenuItem value="Hybrid">Hybrid (Salary + Per Eval)</MenuItem>
              </TextField>
              <TextField
                select
                size="small"
                label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyType)}
              >
                <MenuItem value="INR">INR</MenuItem>
                <MenuItem value="USD">USD</MenuItem>
                <MenuItem value="GBP">GBP</MenuItem>
              </TextField>
              {payrollType !== 'Monthly Fixed' && (
                <TextField
                  size="small"
                  type="number"
                  label="Rate per Evaluation"
                  value={ratePerEvaluation}
                  onChange={(e) => setRatePerEvaluation(Number(e.target.value))}
                />
              )}
              {payrollType !== 'Per Evaluation' && (
                <TextField
                  size="small"
                  type="number"
                  label="Monthly Salary"
                  value={monthlySalary}
                  onChange={(e) => setMonthlySalary(Number(e.target.value))}
                />
              )}
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button disabled={saving} onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{editing ? 'Save Changes' : 'Create Evaluator'}</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

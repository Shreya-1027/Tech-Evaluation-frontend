
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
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
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';

import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi } from '../../services/apiClient';
import {
  CurrencyType,
  EvaluatorPayrollType,
  EvaluatorProfileDto,
  EvaluatorSkillsetDto,
  ExpertiseLevel,
  MarketType,
  ShiftBreakTimeDto,
  UserRole,
  WorkingShiftDto,
} from '../../types';
import { ALL_TIMEZONES } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useShiftMasterStore } from '../../services/shiftMasterStorage';
import { ShiftDayName, ShiftMasterRecord } from '../../types';

const SHIFT_DAYS: ShiftDayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHIFT_DAY_SHORT: Record<ShiftDayName, string> = { Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu', Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun' };
const shiftWorkingDays = (shift: ShiftMasterRecord) => SHIFT_DAYS.filter((day) => shift.days[day].enabled);
const formatShiftTime = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
};
const compactDayList = (days: ShiftDayName[]) => {
  const indexes = days.map((day) => SHIFT_DAYS.indexOf(day)).sort((a, b) => a - b);
  const ranges: number[][] = [];
  indexes.forEach((index) => {
    const current = ranges[ranges.length - 1];
    if (current && current[current.length - 1] === index - 1) current.push(index);
    else ranges.push([index]);
  });
  return ranges.map((range) => range.length > 1
    ? `${SHIFT_DAY_SHORT[SHIFT_DAYS[range[0]]]}-${SHIFT_DAY_SHORT[SHIFT_DAYS[range[range.length - 1]]]}`
    : SHIFT_DAY_SHORT[SHIFT_DAYS[range[0]]]).join(', ');
};
const shiftTimingGroups = (shift: ShiftMasterRecord) => {
  const groups = new Map<string, ShiftDayName[]>();
  shiftWorkingDays(shift).forEach((day) => {
    const timing = shift.days[day];
    const key = `${timing.start}|${timing.end}`;
    groups.set(key, [...(groups.get(key) || []), day]);
  });
  return [...groups.entries()].map(([key, days]) => {
    const [start, end] = key.split('|');
    return { days: compactDayList(days), timing: `${formatShiftTime(start)} – ${formatShiftTime(end)}` };
  });
};
const shiftTimingSummary = (shift: ShiftMasterRecord) => shiftTimingGroups(shift).map((group) => `${group.days} ${group.timing}`).join('; ');
const shiftDaysSummary = (shift: ShiftMasterRecord) => compactDayList(shiftWorkingDays(shift));
const shiftBreakSummary = (shift: ShiftMasterRecord) => shift.breaks.map((item) => `${item.name}: ${formatShiftTime(item.start)} – ${formatShiftTime(item.end)} (${item.days.map((day) => SHIFT_DAY_SHORT[day]).join(', ')})`).join('; ');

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
  const { currentUser } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const { showToast } = useToast();
  const [shiftMaster] = useShiftMasterStore();
  const navigate = useNavigate();

  // Evaluator states
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [shifts, setShifts] = useState<WorkingShiftDto[]>([]);
  const [editing, setEditing] = useState<EvaluatorProfileDto | null>(null);
  const [selectedEvaluator, setSelectedEvaluator] =
    useState<EvaluatorProfileDto | null>(null);

  const [updatingIds, setUpdatingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  // Profile dialog states
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [department, setDepartment] = useState('Backend Engineering');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [overallExp, setOverallExp] = useState(6);
  const [expertiseLevel, setExpertiseLevel] =
    useState<ExpertiseLevel>('Advanced');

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

  const [employmentType, setEmploymentType] =
    useState<'Full-Time' | 'Freelance'>('Full-Time');
  const [highestQualification, setHighestQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [certifications, setCertifications] = useState('');
  const [maxInterviewsPerDay, setMaxInterviewsPerDay] = useState(4);
  const [profileStatus, setProfileStatus] =
    useState<'Active' | 'Inactive'>('Active');
  const activeShifts = shiftMaster.filter((shift) => shift.active);
  const selectedShift = shiftMaster.find((shift) => shift.id === shiftId);
  const selectedApiShift = shifts.find((shift) => shift.id === shiftId);
  const assignedShift = (evaluator: EvaluatorProfileDto) => shiftMaster.find((shift) =>
    shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.workingShift || shift.name === evaluator.shiftName
  );

  // Skillset states
  const [skillDialogOpen, setSkillDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] =
    useState<EvaluatorSkillsetDto | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState('Backend');
  const [skillExperience, setSkillExperience] = useState(3);
  const [skillExpertise, setSkillExpertise] =
    useState<ExpertiseLevel>('Advanced');
  const [skillPrimary, setSkillPrimary] = useState(true);

  // Load evaluators
  const loadEvaluators = useCallback(async () => {
    try {
      const [res, shiftRes] = await Promise.all([evaluatorsApi.list(), evaluatorsApi.listShifts()]);
      setEvaluators(res.evaluators);
      setShifts(shiftRes.shifts);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load evaluators',
        'error'
      );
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
    const masterShift = shiftMaster.find((shift) => shift.id === selectedId);
    if (masterShift) {
      const days = shiftWorkingDays(masterShift);
      const firstDay = days[0];
      setShiftName(masterShift.name);
      setTimezone(masterShift.timezone);
      setMarket(masterShift.market);
      setWorkingDays(days);
      if (firstDay) {
        setWorkingHoursStart(masterShift.days[firstDay].start);
        setWorkingHoursEnd(masterShift.days[firstDay].end);
      }
      setBreakTimes(masterShift.breaks.map((item) => ({ id: item.id, label: item.name, startTime: item.start, endTime: item.end })));
      return;
    }
    const found = shifts.find((s) => s.id === selectedId);
    if (found) {
      setShiftName(found.name);
      setTimezone(found.timezone);
      setWorkingHoursStart(found.startTime);
      setWorkingHoursEnd(found.endTime);
      setWorkingDays(found.workingDays);
      setBreakTimes(found.breakTimes);
    }
  };

  const selectedShiftLabel = () => {
    if (selectedShift) {
      const timings = shiftTimingGroups(selectedShift);
      return `${selectedShift.name} (${selectedShift.code}) – ${timings.length === 1 ? timings[0].timing : 'Varies by day'}`;
    }
    if (selectedApiShift) return `${selectedApiShift.name} – ${format12h(selectedApiShift.startTime)} to ${format12h(selectedApiShift.endTime)}`;
    return shiftId === 'CUSTOM' ? shiftName : '';
  };

  // Filter evaluators
  const filtered = useMemo(
    () =>
      evaluators.filter(
        (ev) =>
          (statusFilter === 'All' || ev.availabilityStatus === statusFilter) &&
          (!appliedFromDate || !ev.createdAt || ev.createdAt.slice(0, 10) >= appliedFromDate) &&
          (!appliedToDate || !ev.createdAt || ev.createdAt.slice(0, 10) <= appliedToDate)
      ),
    [evaluators, statusFilter, appliedFromDate, appliedToDate]
  );

  // Open Add/Edit form
  const openForm = (evaluator: EvaluatorProfileDto | null) => {
    setEditing(evaluator);

    setName(evaluator?.name ?? '');
    setEmail(evaluator?.email ?? '');
    setEmployeeId(evaluator?.employeeId ?? '');
    setContactNumber(evaluator?.contactNumber ?? '');

    setDepartment(evaluator?.department ?? 'Backend Engineering');
    setMarket(evaluator?.market ?? 'Domestic');
    const storedShift = evaluator ? shiftMaster.find((shift) => shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.workingShift || shift.name === evaluator.shiftName) : undefined;
    const defaultShift = shifts.find((shift) => shift.id === evaluator?.shiftId) || shifts[0];
    const preferredMasterShift = activeShifts.find((shift) => shift.market === (evaluator?.market ?? 'Domestic'));
    const selectedMasterForForm = storedShift || (!evaluator ? preferredMasterShift : undefined);
    const initialShiftId = selectedMasterForForm?.id || evaluator?.shiftId || defaultShift?.id || 'CUSTOM';
    setTimezone(selectedMasterForForm?.timezone ?? evaluator?.timezone ?? defaultShift?.timezone ?? 'Asia/Kolkata');
    if (selectedMasterForForm) setMarket(selectedMasterForForm.market);

    setOverallExp(evaluator?.overallExperienceYears ?? 6);
    setExpertiseLevel(evaluator?.expertiseLevel ?? 'Advanced');

    setPrimarySkillName('Python');
    setPrimarySkillExp(5);

    setShiftId(initialShiftId);
    setShiftName(selectedMasterForForm?.name || evaluator?.shiftName || defaultShift?.name || 'Custom Shift');
    const masterDays = selectedMasterForForm ? shiftWorkingDays(selectedMasterForForm) : [];
    const firstMasterDay = masterDays[0];
    setWorkingHoursStart(firstMasterDay ? selectedMasterForForm!.days[firstMasterDay].start : evaluator?.workingHoursStart || defaultShift?.startTime || '09:30');
    setWorkingHoursEnd(firstMasterDay ? selectedMasterForForm!.days[firstMasterDay].end : evaluator?.workingHoursEnd || defaultShift?.endTime || '18:30');
    setWorkingDays(masterDays.length ? masterDays : evaluator?.workingDays?.length ? evaluator.workingDays : defaultShift?.workingDays || [...ALL_DAYS.slice(0, 5)]);
    setBreakTimes(selectedMasterForForm
      ? selectedMasterForForm.breaks.map((item) => ({ id: item.id, label: item.name, startTime: item.start, endTime: item.end }))
      : evaluator?.breakTimes?.length ? evaluator.breakTimes : defaultShift?.breakTimes || []);
    setPayrollType(evaluator?.payrollType || 'Per Evaluation');
    setCurrency(evaluator?.currency || 'INR');
    setRatePerEvaluation(evaluator?.ratePerEvaluation ?? 3200);
    setMonthlySalary(evaluator?.monthlySalary ?? 0);

    setEmploymentType(evaluator?.employmentType ?? 'Full-Time');
    setHighestQualification(evaluator?.highestQualification ?? '');
    setSpecialization(evaluator?.specialization ?? '');
    setCertifications(evaluator?.certifications?.join(', ') ?? '');
    setMaxInterviewsPerDay(evaluator?.maxInterviewsPerDay ?? 4);
    setProfileStatus(evaluator?.profileStatus ?? 'Active');
    setFormOpen(true);
  };

  // Update selected evaluator
  const replaceSelectedEvaluator = (updated: EvaluatorProfileDto) => {
    setEvaluators((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e))
    );

    setSelectedEvaluator(updated);
  };

  // Save evaluator
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim() || !email.includes('@')) {
      showToast('Valid name and email are required', 'error');
      return;
    }
    const unchangedInactiveShift = Boolean(editing && editing.shiftId === shiftId && shiftMaster.some((shift) => shift.id === shiftId && !shift.active));
    const shiftIsValid = shiftId === 'CUSTOM' || activeShifts.some((shift) => shift.id === shiftId) || shifts.some((shift) => shift.id === shiftId) || unchangedInactiveShift || Boolean(editing?.shiftId === shiftId);
    if (!shiftIsValid) {
      showToast('Select an active Shift Master record', 'error');
      return;
    }

    const profile: Record<string, unknown> = {
      name: name.trim(),
      contactNumber: contactNumber.trim(),
      department,
      timezone,
      overallExperienceYears: Number(overallExp),
      expertiseLevel,
    };

    if (isMainAdmin) {
      Object.assign(profile, {
        workingShift: shiftName.trim() || selectedShift?.name || selectedApiShift?.name || 'Custom Shift',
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
      });
    }

    setSaving(true);

    try {
      if (editing) {
        const { evaluator } = await evaluatorsApi.updateProfile(
          editing.id,
          profile
        );

        const updated = {
          ...evaluator,
          active: editing.active,
        };

        setEvaluators((rows) =>
          rows.map((row) =>
            row.id === evaluator.id ? updated : row
          )
        );

        if (selectedEvaluator?.id === evaluator.id) {
          setSelectedEvaluator(updated);
        }

        showToast(`Updated evaluator ${profile.name}`, 'success');
        setFormOpen(false);
        return;
      }

      await evaluatorsApi.create({
        ...profile,
        email: email.trim(),
        employeeId: employeeId.trim() || undefined,
        market,
        employmentType,
        highestQualification: highestQualification.trim(),
        specialization: specialization.trim(),
        certifications: certifications
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        maxInterviewsPerDay: Number(maxInterviewsPerDay),
        profileStatus,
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
      showToast(
        err instanceof Error ? err.message : 'Failed to save evaluator',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  // Toggle active status
  const toggleActive = async (id: string, active: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);

    try {
      await evaluatorsApi.setActive(id, active);

      setEvaluators((rows) =>
        rows.map((row) =>
          row.id === id ? { ...row, active } : row
        )
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update evaluator status',
        'error'
      );
    } finally {
      setUpdatingIds((ids) =>
        ids.filter((pendingId) => pendingId !== id)
      );
    }
  };

  const toggleCandidateSwitch = async (id: string, enabled: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);
    try {
      const res = await evaluatorsApi.setCandidateSwitchPermission(id, enabled);
      setEvaluators((rows) => rows.map((row) => (row.id === id ? res.evaluator : row)));
      showToast(`Candidate switching ${enabled ? 'enabled' : 'disabled'} for ${res.evaluator.name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update candidate switching permission', 'error');
    } finally {
      setUpdatingIds((ids) => ids.filter((pendingId) => pendingId !== id));
    }
  };

  // Open Add Skill dialog
  const openAddSkill = () => {
    setEditingSkill(null);
    setSkillName('');
    setSkillCategory('Backend');
    setSkillExperience(3);
    setSkillExpertise('Advanced');
    setSkillPrimary(true);
    setSkillDialogOpen(true);
  };

  // Open Edit Skill dialog
  const openEditSkill = (skill: EvaluatorSkillsetDto) => {
    setEditingSkill(skill);
    setSkillName(skill.skillName);
    setSkillCategory(skill.category);
    setSkillExperience(skill.experienceYears);
    setSkillExpertise(skill.expertiseLevel);
    setSkillPrimary(skill.isPrimary);
    setSkillDialogOpen(true);
  };

  // Save Skill
  const handleSaveSkill = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedEvaluator || !skillName.trim()) return;

    try {
      const payload = {
        skillName: skillName.trim(),
        category: skillCategory,
        experienceYears: Number(skillExperience),
        expertiseLevel: skillExpertise,
        isPrimary: skillPrimary,
      };

      const result = editingSkill
        ? await evaluatorsApi.updateSkillset(
            selectedEvaluator.id,
            editingSkill.id,
            payload
          )
        : await evaluatorsApi.addSkillset(
            selectedEvaluator.id,
            payload
          );

      replaceSelectedEvaluator(result.evaluator);

      showToast(
        editingSkill
          ? `Updated ${skillName.trim()}`
          : `Added ${skillName.trim()}`,
        'success'
      );

      setSkillDialogOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to save skill',
        'error'
      );
    }
  };

  // Delete Skill
  const handleDeleteSkill = async (skill: EvaluatorSkillsetDto) => {
    if (!selectedEvaluator) return;

    try {
      const result = await evaluatorsApi.deleteSkillset(
        selectedEvaluator.id,
        skill.id
      );

      replaceSelectedEvaluator(result.evaluator);
      showToast(`Removed ${skill.skillName}`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove skill',
        'error'
      );
    }
  };

  // Reorder Skills
  const handleMoveSkill = async (
    skill: EvaluatorSkillsetDto,
    direction: -1 | 1
  ) => {
    if (!selectedEvaluator) return;

    const ordered = [...selectedEvaluator.skillsets].sort(
      (a, b) => a.preferenceRank - b.preferenceRank
    );

    const index = ordered.findIndex((item) => item.id === skill.id);
    const targetIndex = index + direction;

    if (
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= ordered.length
    ) {
      return;
    }

    [ordered[index], ordered[targetIndex]] = [
      ordered[targetIndex],
      ordered[index],
    ];

    try {
      const result = await evaluatorsApi.reorderPreferences(
        selectedEvaluator.id,
        ordered.map((item) => item.id)
      );

      replaceSelectedEvaluator(result.evaluator);
      showToast('Skill preference ranking updated', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to reorder skills',
        'error'
      );
    }
  };

  // Table columns
  const columns: ColumnDef<EvaluatorProfileDto>[] = [
    {
      id: 'empId',
      label: 'Employee ID',
      sortable: true,
      sortValue: (r) => r.employeeId,
      render: (r) => (
        <Typography
          variant="caption"
          className="font-mono-tabular"
          sx={{ fontWeight: 700, color: 'var(--color-primary)' }}
        >
          {r.employeeId || '—'}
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
          <Button
            variant="text"
            onClick={() => setSelectedEvaluator(r)}
            sx={{
              p: 0,
              minWidth: 0,
              textTransform: 'none',
              fontWeight: 700,
              justifyContent: 'flex-start',
            }}
          >
            {r.name}
          </Button>

          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {r.email} · {r.contactNumber}
          </Typography>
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

          {r.skillsets.length > 4 && (
            <Chip
              size="small"
              variant="outlined"
              label={`+${r.skillsets.length - 4}`}
            />
          )}
        </Box>
      ),
    },
    {
      id: 'schedule',
      label: 'Assigned Shift & Breaks',
      minWidth: 230,
      render: (r) => (
        <Box>
          {assignedShift(r) ? <>
            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: 'var(--color-primary)' }}>{assignedShift(r)!.name} ({assignedShift(r)!.code})</Typography>
            <Typography variant="caption" sx={{ display: 'block' }}>{shiftTimingSummary(assignedShift(r)!)}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{assignedShift(r)!.timezone} · {shiftDaysSummary(assignedShift(r)!)}</Typography>
            {assignedShift(r)!.breaks.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Breaks: {shiftBreakSummary(assignedShift(r)!)}</Typography>}
          </> : <>
            <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', color: 'var(--color-primary)' }}>{r.shiftName || r.workingShift || 'Shift not assigned'}</Typography>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>{format12h(r.workingHoursStart)} – {format12h(r.workingHoursEnd)} ({r.workingDays.length}d/wk) · {r.timezone}</Typography>
            {r.breakTimes?.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Breaks: {r.breakTimes.map((item) => `${item.label} (${format12h(item.startTime)}–${format12h(item.endTime)})`).join(', ')}</Typography>}
          </>}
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
      id: 'candidateSwitch',
      label: 'Candidate Switching',
      render: (r) => (
        <Tooltip title={r.candidateSwitchPermission ? 'Switching Permission Enabled' : 'Switching Permission Disabled'}>
          <Switch
            size="small"
            color={r.candidateSwitchPermission ? 'secondary' : 'default'}
            checked={Boolean(r.candidateSwitchPermission)}
            disabled={updatingIds.includes(r.id)}
            onChange={(_, enabled) => void toggleCandidateSwitch(r.id, enabled)}
            sx={{
              '& .MuiSwitch-switchBase.Mui-checked': {
                color: 'var(--color-primary)',
              },
              '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                backgroundColor: 'var(--color-primary)',
              },
            }}
            slotProps={{ input: { 'aria-label': `Candidate switching permission for ${r.name}` } }}
          />
        </Tooltip>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 0.5,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip title="Edit evaluator">
            <IconButton
              size="small"
              aria-label={`Edit ${r.name}`}
              onClick={() => openForm(r)}
            >
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          <Tooltip title={r.active ? 'Active' : 'Inactive'}>
            <Switch
              size="small"
              checked={r.active}
              disabled={updatingIds.includes(r.id)}
              onChange={(_, active) =>
                void toggleActive(r.id, active)
              }
              slotProps={{
                input: {
                  'aria-label': `${r.active ? 'Active' : 'Inactive'} status for ${r.name}`,
                },
              }}
            />
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      {/* Page Header */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              fontSize: { xs: '1.4rem', md: '1.7rem' },
            }}
          >
            Technical Evaluators Directory
          </Typography>

          <Typography
            variant="body2"
            sx={{ color: 'var(--color-text-secondary)' }}
          >
            Manage evaluator profiles, ranked skills, and account status
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => openForm(null)}
        >
          Add Evaluator
        </Button>
      </Box>

      {/* Status Filter */}
      <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
        {['All', 'Available', 'Busy', 'Unavailable'].map((status) => (
          <Chip
            key={status}
            label={status}
            clickable
            color={statusFilter === status ? 'primary' : 'default'}
            variant={statusFilter === status ? 'filled' : 'outlined'}
            onClick={() => setStatusFilter(status)}
          />
        ))}
      </Box>

      <Box sx={{ mb: 2 }}>
        <DateRangeFilter
          label="Joining / Creation Date"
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

      {/* Evaluator Table */}
      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name, employee ID, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          (r.employeeId || '').toLowerCase().includes(q) ||
          r.skillsets.some((s) =>
            s.skillName.toLowerCase().includes(q)
          )
        }
      />

      {/* Add / Edit Evaluator Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editing ? 'Edit Evaluator' : 'Add Technical Evaluator'}
          </DialogTitle>

          <DialogContent
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1.75,
              pt: '12px !important',
            }}
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                label="Evaluator Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                slotProps={{
                  input: { readOnly: Boolean(editing) },
                }}
                required
              />

              <TextField
                label="Employee ID (Optional)"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                slotProps={{
                  input: { readOnly: Boolean(editing) },
                }}
              />

              <TextField
                label="Contact Number"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
              />
            </Box>

            <Divider />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />

              <TextField
                select
                label="Market"
                value={market}
                onChange={(e) => {
                  const next = e.target.value as MarketType;
                  setMarket(next);
                  if (!editing) {
                    setCurrency(next === 'US' ? 'USD' : next === 'UK' ? 'GBP' : 'INR');
                  }
                  const marketShift = activeShifts.find((shift) => shift.market === next);
                  if (marketShift && isMainAdmin) applyShiftPreset(marketShift.id);
                }}
              >
                <MenuItem value="Domestic">Domestic</MenuItem>
                <MenuItem value="US">US</MenuItem>
                <MenuItem value="UK">UK</MenuItem>
              </TextField>

              <TextField
                select
                label="Time Zone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>
                    {tz.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Overall Experience (Yrs)"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 50 } }}
                value={overallExp}
                onChange={(e) => setOverallExp(Number(e.target.value))}
              />

              <TextField
                select
                label="Expertise Level"
                value={expertiseLevel}
                onChange={(e) =>
                  setExpertiseLevel(e.target.value as ExpertiseLevel)
                }
              >
                {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map(
                  (lvl) => (
                    <MenuItem key={lvl} value={lvl}>
                      {lvl}
                    </MenuItem>
                  )
                )}
              </TextField>
            </Box>

            {!editing && (
              <>
                <Divider />

                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Initial Primary Skill
                </Typography>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.5,
                  }}
                >
                  <TextField
                    label="Initial #1 Skillset"
                    value={primarySkillName}
                    onChange={(e) =>
                      setPrimarySkillName(e.target.value)
                    }
                  />

                  <TextField
                    label="Skill Experience (Yrs)"
                    type="number"
                    value={primarySkillExp}
                    onChange={(e) =>
                      setPrimarySkillExp(Number(e.target.value))
                    }
                  />
                </Box>
              </>
            )}

            <Divider sx={{ my: 0.5 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Assigned Working Shift & Break Times {isMainAdmin ? '' : '(Managed by Main Admin)'}
            </Typography>
            {!isMainAdmin ? (
              <Box sx={{ p: 1.5, borderRadius: '8px', bgcolor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {editing ? `${shiftName} · ${format12h(workingHoursStart)} – ${format12h(workingHoursEnd)}` : 'Default Main Admin Shift will be assigned'}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
                  Shift timings, break windows, and payroll structure can only be updated by Main Admin.
                </Typography>
              </Box>
            ) : (
            <>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr' }, gap: 1.25 }}>
              <TextField
                select
                size="small"
                label="Working Shift"
                value={shiftId}
                onChange={(e) => applyShiftPreset(e.target.value)}
                sx={{ gridColumn: { sm: 'span 2' } }}
                required
                slotProps={{ select: {
                  renderValue: selectedShiftLabel,
                  MenuProps: {
                    slotProps: {
                      paper: {
                        sx: {
                          maxHeight: 'min(360px, calc(100vh - 96px))',
                          borderRadius: 2,
                          '& .MuiMenuItem-root': { whiteSpace: 'normal' },
                        },
                      },
                    },
                  },
                } }}
              >
                {editing && selectedShift && !selectedShift.active && (
                  <MenuItem value={selectedShift.id} disabled sx={{ whiteSpace: 'normal' }}>
                    {selectedShift.name} ({selectedShift.code}) — Inactive (currently assigned)
                  </MenuItem>
                )}
                {activeShifts.map((shift) => (
                  <MenuItem key={shift.id} value={shift.id} sx={{ py: 1.25, px: 1.5, alignItems: 'flex-start', borderBottom: '1px solid var(--color-border-subtle)', '&:last-of-type': { borderBottom: 0 } }}>
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{shift.name} ({shift.code})</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>{shift.market} | {shift.timezone} | {shiftDaysSummary(shift) || 'No working days configured'}</Typography>
                      <Box sx={{ mt: 0.5 }}>
                        {shiftTimingGroups(shift).map((group) => <Typography key={`${group.days}-${group.timing}`} variant="caption" sx={{ display: 'block', fontWeight: 600 }}>{group.days}: {group.timing}</Typography>)}
                      </Box>
                      {shift.breaks.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>Breaks: {shiftBreakSummary(shift)}</Typography>}
                    </Box>
                  </MenuItem>
                ))}
                {shifts.filter((shift) => !activeShifts.some((masterShift) => masterShift.id === shift.id)).map((shift) => (
                  <MenuItem key={shift.id} value={shift.id} sx={{ py: 1.25, px: 1.5, alignItems: 'flex-start', borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{shift.name} ({shift.id})</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{market} | {shift.timezone} | {shift.workingDays.map((day) => SHIFT_DAY_SHORT[day as ShiftDayName] || day.slice(0, 3)).join(', ')}</Typography>
                      <Typography variant="caption" sx={{ display: 'block', fontWeight: 600 }}>{format12h(shift.startTime)} – {format12h(shift.endTime)}</Typography>
                    </Box>
                  </MenuItem>
                ))}
                <MenuItem value="CUSTOM">Custom Shift</MenuItem>
              </TextField>
              {selectedShift ? (
                <Box sx={{ gridColumn: '1 / -1', px: 0.5, minWidth: 0 }}>
                  <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>{selectedShift.market} | {selectedShift.timezone} | {shiftDaysSummary(selectedShift)}</Typography>
                  {shiftTimingGroups(selectedShift).map((group) => <Typography key={`${group.days}-${group.timing}`} variant="caption" color="text.secondary" sx={{ display: 'block' }}>{group.days}: {group.timing}</Typography>)}
                  {selectedShift.breaks.length > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Breaks: {shiftBreakSummary(selectedShift)}</Typography>}
                </Box>
              ) : <>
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
              </>}
            </Box>
            {!selectedShift && shiftId === 'CUSTOM' && (
              <TextField
                size="small"
                label="Custom Shift Name"
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
              />
            )}

            {!selectedShift && <Box>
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
            </Box>}

            {!selectedShift && <Box>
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
            </Box>}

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
            </>
            )}

            {!isMainAdmin && (
              <>
                <Divider sx={{ my: 0.5 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Evaluator Payroll Setup (Managed by Main Admin)
                </Typography>
                <Box sx={{ p: 1.5, borderRadius: '8px', bgcolor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {payrollType} ·{' '}
                    {payrollType === 'Monthly Fixed'
                      ? `${currency} ${Number(monthlySalary || 0).toLocaleString()} / month`
                      : payrollType === 'Hybrid'
                      ? `${currency} ${Number(monthlySalary || 0).toLocaleString()} / month + ${currency} ${Number(ratePerEvaluation || 0).toLocaleString()} / evaluation`
                      : `${currency} ${Number(ratePerEvaluation || 0).toLocaleString()} / evaluation`}
                  </Typography>
                </Box>
              </>
            )}

            <Divider />

            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Employment & Availability Details
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                select
                size="small"
                label="Employment Type"
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(
                    e.target.value as 'Full-Time' | 'Freelance'
                  )
                }
              >
                <MenuItem value="Full-Time">Full-Time</MenuItem>
                <MenuItem value="Freelance">Freelance</MenuItem>
              </TextField>

              <TextField
                size="small"
                label="Highest Qualification"
                value={highestQualification}
                onChange={(e) =>
                  setHighestQualification(e.target.value)
                }
              />

              <TextField
                size="small"
                label="Specialization"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
              />

              <TextField
                size="small"
                label="Certifications (comma-separated)"
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
              />

              <TextField
                size="small"
                label="Maximum Interviews / Day"
                type="number"
                slotProps={{
                  htmlInput: { min: 1, max: 20 },
                }}
                value={maxInterviewsPerDay}
                onChange={(e) =>
                  setMaxInterviewsPerDay(Number(e.target.value))
                }
              />

              <TextField
                select
                size="small"
                label="Profile Status"
                value={profileStatus}
                onChange={(e) =>
                  setProfileStatus(
                    e.target.value as 'Active' | 'Inactive'
                  )
                }
              >
                <MenuItem value="Active">Active</MenuItem>
                <MenuItem value="Inactive">Inactive</MenuItem>
              </TextField>
            </Box>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="contained"
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : editing
                  ? 'Save Changes'
                  : 'Create Evaluator'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Evaluator Details Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(selectedEvaluator)}
        onClose={() => setSelectedEvaluator(null)}
      >
        {selectedEvaluator && (
          <Box
            sx={{
              width: { xs: 330, sm: 440 },
              p: 3,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              overflowY: 'auto',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {selectedEvaluator.name}
                </Typography>

                <Typography variant="caption" color="text.secondary">
                  {selectedEvaluator.employeeId} ·{' '}
                  {selectedEvaluator.department} ·{' '}
                  {selectedEvaluator.timezone}
                </Typography>
              </Box>

              <Chip
                size="small"
                label={selectedEvaluator.availabilityStatus}
                color={
                  selectedEvaluator.availabilityStatus === 'Available'
                    ? 'success'
                    : selectedEvaluator.availabilityStatus === 'Busy'
                      ? 'warning'
                      : 'default'
                }
              />
            </Box>

            <Typography variant="body2" color="text.secondary">
              {selectedEvaluator.bio || 'No profile description available.'}
            </Typography>

            <Divider />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 1.25,
              }}
            >
              {[
                ['Employment', selectedEvaluator.employmentType || 'Full-Time'],
                ['Market', selectedEvaluator.market],
                ['Working Shift', assignedShift(selectedEvaluator)?.name || selectedEvaluator.workingShift || '—'],
                ['Shift Code', assignedShift(selectedEvaluator)?.code || '—'],
                ['Working Days & Timings', assignedShift(selectedEvaluator) ? shiftTimingSummary(assignedShift(selectedEvaluator)!) : `${selectedEvaluator.workingDays.join(', ')} · ${selectedEvaluator.workingHoursStart}–${selectedEvaluator.workingHoursEnd}`],
                ['Shift Time Zone', assignedShift(selectedEvaluator)?.timezone || selectedEvaluator.timezone],
                ['Break Timings', assignedShift(selectedEvaluator) ? (shiftBreakSummary(assignedShift(selectedEvaluator)!) || 'No breaks configured') : '—'],
                ['Profile Status', selectedEvaluator.profileStatus || 'Active'],
                ['Overall Experience', `${selectedEvaluator.overallExperienceYears} years`],
                ['Max Interviews / Day', String(selectedEvaluator.maxInterviewsPerDay || 4)],
                ['Qualification', selectedEvaluator.highestQualification || '—'],
                ['Specialization', selectedEvaluator.specialization || '—'],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">
                    {label}
                  </Typography>

                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {value}
                  </Typography>
                </Box>
              ))}
            </Box>

            {selectedEvaluator.certifications?.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Certifications
                </Typography>

                <Typography variant="body2">
                  {selectedEvaluator.certifications.join(', ')}
                </Typography>
              </Box>
            )}

            <Divider />

            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Primary & Secondary Skills
              </Typography>

              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openAddSkill}
              >
                Add Skill
              </Button>
            </Box>

            {[...selectedEvaluator.skillsets]
              .sort((a, b) => a.preferenceRank - b.preferenceRank)
              .map((s, index, ordered) => (
                <Box
                  key={s.id}
                  sx={{
                    p: 1.25,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 1,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        #{s.preferenceRank} {s.skillName}
                      </Typography>

                      <Typography variant="caption" color="text.secondary">
                        {s.isPrimary ? 'Primary' : 'Secondary'} ·{' '}
                        {s.expertiseLevel} · {s.experienceYears} years
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                      <Tooltip title="Move up">
                        <span>
                          <IconButton
                            size="small"
                            disabled={index === 0}
                            onClick={() => void handleMoveSkill(s, -1)}
                          >
                            <ArrowUpwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>

                      <Tooltip title="Move down">
                        <span>
                          <IconButton
                            size="small"
                            disabled={index === ordered.length - 1}
                            onClick={() => void handleMoveSkill(s, 1)}
                          >
                            <ArrowDownwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>

                      <Tooltip title="Edit skill">
                        <IconButton
                          size="small"
                          onClick={() => openEditSkill(s)}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip title="Remove skill">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => void handleDeleteSkill(s)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Box>
                </Box>
              ))}

            <Box sx={{ display: 'flex', gap: 1.25, mt: 1 }}>
              <Button
                variant="contained"
                fullWidth
                onClick={() =>
                  navigate(
                    `/availability?evaluatorId=${selectedEvaluator.id}`
                  )
                }
              >
                Manage Availability
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>

      {/* Add / Edit Skill Dialog */}
      <Dialog
        open={skillDialogOpen}
        onClose={() => setSkillDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <form onSubmit={handleSaveSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingSkill ? 'Edit Evaluator Skill' : 'Add Evaluator Skill'}
          </DialogTitle>

          <DialogContent
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1.75,
              pt: '12px !important',
            }}
          >
            <TextField
              label="Technical Skill"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              required
            />

            <TextField
              select
              label="Category"
              value={skillCategory}
              onChange={(e) => setSkillCategory(e.target.value)}
            >
              {[
                'Backend',
                'Frontend',
                'Cloud & DevOps',
                'Data & AI',
                'Security & QA',
                'Architecture',
              ].map((category) => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Experience in Skill (Years)"
              type="number"
              slotProps={{
                htmlInput: { min: 0, max: 50 },
              }}
              value={skillExperience}
              onChange={(e) =>
                setSkillExperience(Number(e.target.value))
              }
              required
            />

            <TextField
              select
              label="Expertise Level"
              value={skillExpertise}
              onChange={(e) =>
                setSkillExpertise(e.target.value as ExpertiseLevel)
              }
            >
              {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map(
                (level) => (
                  <MenuItem key={level} value={level}>
                    {level}
                  </MenuItem>
                )
              )}
            </TextField>

            <TextField
              select
              label="Skill Classification"
              value={skillPrimary ? 'Primary' : 'Secondary'}
              onChange={(e) =>
                setSkillPrimary(e.target.value === 'Primary')
              }
            >
              <MenuItem value="Primary">Primary</MenuItem>
              <MenuItem value="Secondary">Secondary</MenuItem>
            </TextField>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSkillDialogOpen(false)}>
              Cancel
            </Button>

            <Button type="submit" variant="contained">
              {editingSkill ? 'Save Changes' : 'Add Skill'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

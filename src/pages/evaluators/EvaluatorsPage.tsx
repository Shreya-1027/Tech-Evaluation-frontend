
import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Drawer,
  IconButton,
  MenuItem,
  Paper,
  Popover,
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
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';

import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { ExportMenu } from '../../components/ExportMenu';
import { PageTransition } from '../../components/PageTransition';
import { adminApi, evaluatorsApi } from '../../services/apiClient';
import {
  CurrencyType,
  EvaluatorPayrollType,
  EvaluatorProfileDto,
  EvaluatorSkillsetDto,
  ExpertiseLevel,
  MarketType,
  ShiftBreakTimeDto,
  UserRole,
  SkillCategory,
  WorkingShiftDto,
} from '../../types';
import { ALL_TIMEZONES } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useShiftMasterStore } from '../../services/shiftMasterStorage';
import { useEmployeeTypeStore } from '../../services/employeeTypeStorage';
import { exportRows } from '../../utils/exportData';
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
const SKILL_CATEGORIES: SkillCategory[] = [
  'Backend',
  'Frontend',
  'Cloud & DevOps',
  'Data & AI',
  'Security & QA',
  'Architecture',
];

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
  const { currentUser, hasPermission } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const { showToast } = useToast();
  const [shiftMaster] = useShiftMasterStore();
  const [employeeTypes] = useEmployeeTypeStore();
  const navigate = useNavigate();
  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;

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
  const [visibleEvaluators, setVisibleEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [skillPopover, setSkillPopover] = useState<{
    anchorEl: HTMLElement;
    evaluator: EvaluatorProfileDto;
  } | null>(null);

  // Profile dialog states
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [department, setDepartment] = useState('Backend Engineering');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [totalExp, setTotalExp] = useState(6);
  const [relevantExp, setRelevantExp] = useState(0);
  const [expertiseLevel, setExpertiseLevel] =
    useState<ExpertiseLevel>('Advanced');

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

  const [employmentType, setEmploymentType] = useState('Full-Time');
  const [highestQualification, setHighestQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [certifications, setCertifications] = useState('');
  const [maxInterviewsPerDay, setMaxInterviewsPerDay] = useState(4);
  const [profileStatus, setProfileStatus] =
    useState<'Active' | 'Inactive'>('Active');
  const activeShifts = shiftMaster.filter((shift) => shift.active);
  const activeEmployeeTypes = employeeTypes.filter((type) => type.active);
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

  const [directoryError, setDirectoryError] = useState('');
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const canViewShifts = hasPermission('Scheduling', 'view');

  // Edit-form skill management
  const [skillMaster, setSkillMaster] = useState<Array<{ id: string; name: string; category: string; proficiencyLevels: string[] }>>([]);
  const [formSkills, setFormSkills] = useState<EvaluatorSkillsetDto[]>([]);
  const [formSkillDialogOpen, setFormSkillDialogOpen] = useState(false);
  const [editingFormSkill, setEditingFormSkill] = useState<EvaluatorSkillsetDto | null>(null);
  const [formSkillName, setFormSkillName] = useState('');
  const [formSkillCategory, setFormSkillCategory] = useState<SkillCategory>('Backend');
  const [formSkillExperience, setFormSkillExperience] = useState(3);
  const [formSkillExpertise, setFormSkillExpertise] = useState<ExpertiseLevel>('Advanced');
  const [formSkillPrimary, setFormSkillPrimary] = useState(true);
  const [draggedFormSkillId, setDraggedFormSkillId] = useState<string | null>(null);

  // Load evaluators
  const loadEvaluators = useCallback(async () => {
    setDirectoryLoading(true);
    setDirectoryError('');
    try {
      const res = await evaluatorsApi.list();
      setEvaluators(res.evaluators);
    } catch (err) {
      setEvaluators([]);
      setDirectoryError(err instanceof Error ? err.message : 'Failed to load evaluators');
    } finally {
      setDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvaluators();
  }, [loadEvaluators]);

  useEffect(() => {
    if (!canViewShifts) {
      setShifts([]);
      return;
    }
    let active = true;
    evaluatorsApi.listShifts().then(result => {
      if (active) setShifts(result.shifts);
    }).catch(() => {
      if (active) showToast('Unable to load shift presets.', 'warning');
    });
    return () => { active = false; };
  }, [canViewShifts, showToast]);

  useEffect(() => {
    adminApi
      .getSkillsMaster()
      .then((res) => setSkillMaster(res.skills))
      .catch((err) => {
        showToast(
          err instanceof Error ? err.message : 'Failed to load skill categories',
          'error'
        );
      });
  }, [showToast]);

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

  const handleExport = (format: 'xlsx' | 'pdf' | 'docx') => {
    try {
      exportRows(
        'Technical Evaluator Admin Evaluators',
        visibleEvaluators.map((evaluator) => ({
          'Employee ID': evaluator.employeeId,
          Evaluator: evaluator.name,
          Email: evaluator.email,
          'Contact Number': evaluator.contactNumber,
          Department: evaluator.department,
          Market: evaluator.market,
          'Employment Type': evaluator.employmentType,
          'Overall Experience (Years)': evaluator.overallExperienceYears,
          'Expertise Level': evaluator.expertiseLevel,
          Skills: evaluator.skillsets.map((skill) => `#${skill.preferenceRank} ${skill.skillName} (${skill.experienceYears}y, ${skill.expertiseLevel})`),
          'Availability Status': evaluator.availabilityStatus,
          'Profile Status': evaluator.profileStatus,
          'Working Shift': evaluator.shiftName || evaluator.workingShift,
          Timezone: evaluator.timezone,
          'Max Interviews / Day': evaluator.maxInterviewsPerDay,
          'Payroll Type': evaluator.payrollType,
          Currency: evaluator.currency,
          'Rate / Evaluation': evaluator.ratePerEvaluation,
          'Monthly Salary': evaluator.monthlySalary,
        })),
        format
      );
      showToast(`Exported ${visibleEvaluators.length} filtered evaluators`, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Evaluator export failed', 'error');
    }
  };

  // Open Add/Edit form
  const openForm = (evaluator: EvaluatorProfileDto | null) => {
    setEditing(evaluator);
    setFormSkills(evaluator ? evaluator.skillsets.map((skill) => ({ ...skill })) : []);

    setName(evaluator?.name ?? '');
    setEmail(evaluator?.email ?? '');
    setEmployeeId(evaluator?.employeeId ?? '');
    setContactNumber(evaluator?.contactNumber ?? '');

    setDepartment(evaluator?.department ?? 'Backend Engineering');
    setMarket(evaluator?.market ?? 'Domestic');
    const storedShift = evaluator ? shiftMaster.find((shift) => shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.workingShift || shift.name === evaluator.shiftName) : undefined;
    const defaultShift = evaluator
      ? shifts.find((shift) => shift.id === evaluator.shiftId) || shifts[0]
      : undefined;
    const preferredMasterShift = activeShifts.find((shift) => shift.market === (evaluator?.market ?? 'Domestic'))
      || (!evaluator ? activeShifts[0] : undefined);
    const selectedMasterForForm = storedShift || (!evaluator ? preferredMasterShift : undefined);
    const initialShiftId = selectedMasterForForm?.id || evaluator?.shiftId || defaultShift?.id || 'CUSTOM';
    setTimezone(selectedMasterForForm?.timezone ?? evaluator?.timezone ?? defaultShift?.timezone ?? 'Asia/Kolkata');
    if (selectedMasterForForm) setMarket(selectedMasterForForm.market);

    setTotalExp(evaluator?.overallExperienceYears ?? 6);
    setRelevantExp(evaluator?.relevantExperienceYears ?? 0);
    setExpertiseLevel(evaluator?.expertiseLevel ?? 'Advanced');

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

    setEmploymentType(evaluator?.employmentType ?? activeEmployeeTypes[0]?.name ?? 'Full-Time');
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
    if (totalExp < 0 || relevantExp < 0 || relevantExp > totalExp) {
      showToast('Relevant experience must be between 0 and total experience.', 'error');
      return;
    }
    if (!activeEmployeeTypes.some((type) => type.name === employmentType) && editing?.employmentType !== employmentType) {
      showToast('Select an active employee type from Employee Type Master.', 'error');
      return;
    }
    const unchangedInactiveShift = Boolean(editing && editing.shiftId === shiftId && shiftMaster.some((shift) => shift.id === shiftId && !shift.active));
    const shiftIsValid = shiftId === 'CUSTOM' || activeShifts.some((shift) => shift.id === shiftId) || unchangedInactiveShift || Boolean(editing?.shiftId === shiftId);
    if (!shiftIsValid) {
      showToast('Select an active Shift Master record', 'error');
      return;
    }

    const profile: Record<string, unknown> = {
      name: name.trim(),
      contactNumber: contactNumber.trim(),
      department,
      timezone,
      workingShift: shiftName.trim() || selectedShift?.name || selectedApiShift?.name || 'Custom Shift',
      overallExperienceYears: Number(totalExp),
      relevantExperienceYears: Number(relevantExp),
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
        const profileResult = await evaluatorsApi.updateProfile(
          editing.id,
          profile
        );

        let evaluator = profileResult.evaluator;
        const originalSkills = new Map(editing.skillsets.map((skill) => [skill.id, skill]));
        const draftSkills = [...formSkills].sort((a, b) => a.preferenceRank - b.preferenceRank);
        const draftIds = new Set(draftSkills.map((skill) => skill.id));
        const persistedIds = new Map<string, string>();

        for (const skill of editing.skillsets) {
          if (!draftIds.has(skill.id)) {
            evaluator = (await evaluatorsApi.deleteSkillset(editing.id, skill.id)).evaluator;
          }
        }

        for (const skill of draftSkills) {
          const original = originalSkills.get(skill.id);
          if (original) {
            if (
              original.skillName !== skill.skillName ||
              original.category !== skill.category ||
              original.experienceYears !== skill.experienceYears ||
              original.expertiseLevel !== skill.expertiseLevel ||
              original.isPrimary !== skill.isPrimary
            ) {
              evaluator = (
                await evaluatorsApi.updateSkillset(editing.id, skill.id, {
                  skillName: skill.skillName,
                  category: skill.category,
                  experienceYears: skill.experienceYears,
                  expertiseLevel: skill.expertiseLevel,
                  isPrimary: skill.isPrimary,
                })
              ).evaluator;
            }
            persistedIds.set(skill.id, skill.id);
          } else {
            const result = await evaluatorsApi.addSkillset(editing.id, {
              skillName: skill.skillName,
              category: skill.category,
              experienceYears: skill.experienceYears,
              expertiseLevel: skill.expertiseLevel,
              isPrimary: skill.isPrimary,
              preferenceRank: skill.preferenceRank,
            });
            evaluator = result.evaluator;
            persistedIds.set(skill.id, result.skillId);
          }
        }

        if (draftSkills.length > 0) {
          evaluator = (
            await evaluatorsApi.reorderPreferences(
              editing.id,
              draftSkills.map((skill) => persistedIds.get(skill.id)!).filter(Boolean)
            )
          ).evaluator;
        }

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

  const openAddFormSkill = () => {
    const firstMasterSkill = skillMaster[0];
    setEditingFormSkill(null);
    setFormSkillName(firstMasterSkill?.name ?? '');
    setFormSkillCategory((firstMasterSkill?.category as SkillCategory) ?? 'Backend');
    setFormSkillExperience(3);
    setFormSkillExpertise('Advanced');
    setFormSkillPrimary(true);
    setFormSkillDialogOpen(true);
  };

  const openEditFormSkill = (skill: EvaluatorSkillsetDto) => {
    setEditingFormSkill(skill);
    setFormSkillName(skill.skillName);
    setFormSkillCategory(skill.category as SkillCategory);
    setFormSkillExperience(skill.experienceYears);
    setFormSkillExpertise(skill.expertiseLevel);
    setFormSkillPrimary(skill.isPrimary);
    setFormSkillDialogOpen(true);
  };

  const handleSaveFormSkill = (event: React.FormEvent) => {
    event.preventDefault();

    const normalizedName = formSkillName.trim().toLowerCase();
    const duplicate = formSkills.some(
      (skill) =>
        skill.id !== editingFormSkill?.id &&
        skill.skillName.trim().toLowerCase() === normalizedName
    );
    if (!normalizedName || duplicate) {
      showToast(
        duplicate ? 'This skill is already assigned to the evaluator' : 'Enter a skill name',
        'error'
      );
      return;
    }

    if (editingFormSkill) {
      setFormSkills((skills) =>
        skills.map((skill) =>
          skill.id === editingFormSkill.id
            ? {
                ...skill,
                skillName: formSkillName.trim(),
                category: formSkillCategory,
                experienceYears: Number(formSkillExperience),
                expertiseLevel: formSkillExpertise,
                isPrimary: formSkillPrimary,
              }
            : skill
        )
      );
    } else {
      setFormSkills((skills) => [
        ...skills,
        {
          id: `NEW-${Date.now()}-${skills.length}`,
          evaluatorId: editing?.id ?? '',
          skillName: formSkillName.trim(),
          category: formSkillCategory,
          experienceYears: Number(formSkillExperience),
          expertiseLevel: formSkillExpertise,
          isPrimary: formSkillPrimary,
          preferenceRank: skills.length + 1,
        },
      ]);
    }

    setFormSkillDialogOpen(false);
  };

  const removeFormSkill = (skillId: string) => {
    setFormSkills((skills) =>
      skills
        .filter((skill) => skill.id !== skillId)
        .map((skill, index) => ({ ...skill, preferenceRank: index + 1 }))
    );
  };

  const reorderFormSkill = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setFormSkills((skills) => {
      const ordered = [...skills].sort((a, b) => a.preferenceRank - b.preferenceRank);
      const sourceIndex = ordered.findIndex((skill) => skill.id === sourceId);
      const targetIndex = ordered.findIndex((skill) => skill.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return skills;
      const [moved] = ordered.splice(sourceIndex, 1);
      ordered.splice(targetIndex, 0, moved);
      return ordered.map((skill, rank) => ({ ...skill, preferenceRank: rank + 1 }));
    });
  };

  // Table columns
  const renderEvaluatorSkills = (evaluator: EvaluatorProfileDto) => {
    const orderedSkills = [...evaluator.skillsets].sort(
      (a, b) => a.preferenceRank - b.preferenceRank
    );
    const visibleSkills = orderedSkills.slice(0, 3);
    const hiddenCount = Math.max(0, orderedSkills.length - 3);

    if (visibleSkills.length === 0) {
      return (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', letterSpacing: '0.01em' }}
        >
          No skills assigned
        </Typography>
      );
    }

    return (
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 0.5,
          width: '100%',
          minWidth: 0,
        }}
      >
        {visibleSkills.map((skill, index) => {
          const isPrimary = index === 0;
          return (
            <Box
              key={skill.id}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.45,
                maxWidth: '100%',
                minWidth: 0,
                px: 0.85,
                py: 0.3,
                borderRadius: '7px',
                backgroundColor: isPrimary
                  ? 'color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card))'
                  : 'var(--color-bg-subtle)',
                border: isPrimary
                  ? '1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border))'
                  : '1px solid var(--color-border-subtle)',
                borderLeft: isPrimary ? '3px solid var(--color-primary)' : undefined,
              }}
            >
              <Typography
                sx={{
                  fontWeight: isPrimary ? 700 : 600,
                  fontSize: '0.72rem',
                  lineHeight: 1.2,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  color: 'var(--color-text-primary)',
                }}
              >
                {skill.skillName}
              </Typography>
              <Typography
                sx={{
                  flexShrink: 0,
                  fontSize: '0.64rem',
                  fontWeight: 600,
                  color: 'var(--color-text-secondary)',
                  fontVariantNumeric: 'tabular-nums',
                  whiteSpace: 'nowrap',
                }}
              >
                {isPrimary
                  ? `${skill.experienceYears}y · ${skill.expertiseLevel}`
                  : `${skill.experienceYears}y`}
              </Typography>
            </Box>
          );
        })}

        {hiddenCount > 0 && (
          <Button
            size="small"
            variant="text"
            onClick={(event) =>
              setSkillPopover({ anchorEl: event.currentTarget, evaluator })
            }
            sx={{
              minWidth: 0,
              px: 0.65,
              py: 0.15,
              fontSize: '0.68rem',
              fontWeight: 700,
              lineHeight: 1.2,
              textTransform: 'none',
              color: 'var(--color-primary)',
              borderRadius: '6px',
              '&:hover': {
                backgroundColor: 'var(--color-primary-soft-bg)',
              },
            }}
          >
            +{hiddenCount} more
          </Button>
        )}
      </Box>
    );
  };

  const columns: ColumnDef<EvaluatorProfileDto>[] = [
    {
      id: 'empId',
      label: 'Employee ID',
      sortable: true,
      sortValue: (r) => r.employeeId,
      minWidth: 108,
      render: (r) => (
        <Typography
          variant="caption"
          className="font-mono-tabular"
          sx={{ fontWeight: 700, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}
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
      minWidth: 128,
      render: (r) => (
        <Button
          variant="text"
          onClick={() => setSelectedEvaluator(r)}
          sx={{
            p: 0,
            minWidth: 0,
            maxWidth: '100%',
            textTransform: 'none',
            fontWeight: 700,
            fontSize: '0.84rem',
            lineHeight: 1.25,
            justifyContent: 'flex-start',
            textAlign: 'left',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            display: 'block',
          }}
        >
          {r.name}
        </Button>
      ),
    },
    {
      id: 'skills',
      label: 'Technical Expertise',
      minWidth: 280,
      render: renderEvaluatorSkills,
    },
    {
      id: 'schedule',
      label: 'Working Shift',
      minWidth: 148,
      render: (r) => {
        const shift = assignedShift(r);
        const shiftName = shift?.name || r.shiftName || r.workingShift || 'Shift not assigned';
        const timing = shift
          ? shiftTimingGroups(shift)[0]?.timing || 'Timing not configured'
          : `${format12h(r.workingHoursStart)} – ${format12h(r.workingHoursEnd)}`;

        return (
          <Box sx={{ minWidth: 0, maxWidth: 180 }}>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                display: 'block',
                color: 'var(--color-primary)',
                lineHeight: 1.25,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {shiftName}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                fontWeight: 600,
                lineHeight: 1.25,
                color: 'var(--color-text-secondary)',
                whiteSpace: 'nowrap',
              }}
            >
              {timing}
            </Typography>
          </Box>
        );
      },
    },
    {
      id: 'accountStatus',
      label: 'Status',
      minWidth: 100,
      render: (r) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.35 }}>
          <Switch
            size="small"
            checked={r.active}
            disabled={updatingIds.includes(r.id)}
            onChange={(_, active) => void toggleActive(r.id, active)}
            slotProps={{
              input: {
                'aria-label': `${r.active ? 'Active' : 'Inactive'} account status for ${r.name}`,
              },
            }}
          />
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              color: r.active ? 'var(--color-success-text)' : 'var(--color-text-secondary)',
              whiteSpace: 'nowrap',
            }}
          >
            {r.active ? 'Active' : 'Inactive'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 52,
      render: (r) => (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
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
          mb: 2.5,
          p: { xs: 2, md: 2.5 },
          border: '1px solid var(--color-border)',
          borderRadius: '12px',
          background: 'var(--color-card-gloss)',
          boxShadow: 'var(--color-glass-shadow)',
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

        <Box sx={{ display: 'flex', gap: 1 }}>
          <ExportMenu onExport={handleExport} disabled={visibleEvaluators.length === 0} />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            disabled={!hasPermission('Evaluations', 'create')}
            onClick={() => openForm(null)}
          >
            Add Evaluator
          </Button>
        </Box>
      </Box>

      {/* Status Filter */}
      <Paper
        sx={{
          mb: 2,
          p: { xs: 1.5, md: 1.75 },
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
          background: 'var(--color-card-gloss)',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
            {['All', 'Available', 'Busy', 'Unavailable'].map((status) => (
              <Chip
                key={status}
                label={status}
                clickable
                color={statusFilter === status ? 'primary' : 'default'}
                variant={statusFilter === status ? 'filled' : 'outlined'}
                onClick={() => setStatusFilter(status)}
                sx={{ fontWeight: 700, height: 30 }}
              />
            ))}
          </Box>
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
      </Paper>

      {/* Evaluator Table */}
      <Box
        sx={{
          '& .MuiTableContainer-root': { overflowX: { xs: 'auto', lg: 'hidden' } },
          '& table': {
            width: '100%',
            minWidth: { xs: 760, lg: 0 },
            tableLayout: { lg: 'fixed' },
          },
          '& .MuiTableCell-root': {
            py: 0.9,
            px: { xs: 1, md: 1.1 },
            verticalAlign: 'middle',
          },
          '& .MuiTableCell-head': {
            whiteSpace: 'nowrap',
          },
          '& .MuiTableRow-root:hover': {
            backgroundColor: 'var(--color-bg-hover)',
          },
          // Give Technical Expertise the remaining width; keep other cols tight
          '& .MuiTableCell-root:nth-of-type(1)': { width: '12%' },
          '& .MuiTableCell-root:nth-of-type(2)': { width: '14%' },
          '& .MuiTableCell-root:nth-of-type(3)': { width: '38%' },
          '& .MuiTableCell-root:nth-of-type(4)': { width: '18%' },
          '& .MuiTableCell-root:nth-of-type(5)': { width: '12%' },
          '& .MuiTableCell-root:nth-of-type(6)': { width: '6%' },
        }}
      >
        {directoryError ? (
          <Alert severity="error" action={<Button onClick={loadEvaluators}>Retry</Button>}>
            Unable to load evaluators. {directoryError}
          </Alert>
        ) : (
          <DataTable
            loading={directoryLoading}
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
            onFilteredRowsChange={setVisibleEvaluators}
          />
        )}
      </Box>

      <Popover
        open={Boolean(skillPopover)}
        anchorEl={skillPopover?.anchorEl}
        onClose={() => setSkillPopover(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              p: 0,
              width: 300,
              maxWidth: 'calc(100vw - 32px)',
              borderRadius: '12px',
              border: '1px solid var(--color-border)',
              boxShadow: '0 12px 32px color-mix(in srgb, var(--color-text-primary) 10%, transparent)',
              overflow: 'hidden',
            },
          },
        }}
      >
        {skillPopover && (() => {
          const remainingSkills = [...skillPopover.evaluator.skillsets]
            .sort((a, b) => a.preferenceRank - b.preferenceRank)
            .slice(3);

          return (
            <Box>
              <Box
                sx={{
                  px: 2,
                  py: 1.5,
                  borderBottom: '1px solid var(--color-border-subtle)',
                  backgroundColor: 'var(--color-bg-subtle)',
                }}
              >
                <Typography sx={{ fontWeight: 700, fontSize: '0.8125rem', letterSpacing: '-0.01em' }}>
                  Additional skills
                </Typography>
                <Typography sx={{ mt: 0.25, fontSize: '0.7rem', color: 'var(--color-text-secondary)' }}>
                  {skillPopover.evaluator.name} · {remainingSkills.length} more
                </Typography>
              </Box>
              <Box sx={{ px: 1.25, py: 1.1, display: 'flex', flexDirection: 'column', gap: 0.65, maxHeight: 280, overflowY: 'auto' }}>
                {remainingSkills.map((skill) => (
                  <Box
                    key={skill.id}
                    sx={{
                      px: 1.15,
                      py: 0.9,
                      borderRadius: '9px',
                      backgroundColor: 'var(--color-bg-card)',
                      border: '1px solid var(--color-border-subtle)',
                    }}
                  >
                    <Typography
                      sx={{
                        fontWeight: 700,
                        fontSize: '0.78rem',
                        letterSpacing: '-0.01em',
                        lineHeight: 1.3,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {skill.skillName}
                    </Typography>
                    <Typography
                      sx={{
                        mt: 0.3,
                        fontSize: '0.68rem',
                        color: 'var(--color-text-secondary)',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {skill.experienceYears} yrs · {skill.expertiseLevel}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          );
        })()}
      </Popover>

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
                label="Employee ID (Optional)"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                slotProps={{
                  input: { readOnly: Boolean(editing) },
                }}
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
                select
                label="Employment Type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
              >
                {editing && !activeEmployeeTypes.some((type) => type.name === editing.employmentType) && (
                  <MenuItem value={editing.employmentType} disabled>
                    {editing.employmentType} (inactive)
                  </MenuItem>
                )}
                {activeEmployeeTypes.map((type) => (
                  <MenuItem key={type.id} value={type.name}>{type.name}</MenuItem>
                ))}
              </TextField>

              <Box sx={{ gridColumn: { sm: '1 / -1' }, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                <TextField
                  label="Total Experience (Yrs)"
                  type="number"
                  slotProps={{ htmlInput: { min: 0, max: 50 } }}
                  value={totalExp}
                  onChange={(e) => setTotalExp(Number(e.target.value))}
                />
                <TextField
                  label="Relevant Experience (Yrs)"
                  type="number"
                  slotProps={{ htmlInput: { min: 0, max: 50 } }}
                  value={relevantExp}
                  onChange={(e) => setRelevantExp(Number(e.target.value))}
                />
              </Box>
            </Box>

            {editing && (
              <>
                <Divider />

                <Box
                  sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  <Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      Skill Management / Skill Preferences
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Assign multiple skills and drag them to set matching preference.
                    </Typography>
                  </Box>

                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={openAddFormSkill}
                  >
                    Add Skill
                  </Button>
                </Box>

                {formSkills.length === 0 ? (
                  <Typography variant="caption" color="text.secondary">
                    No skills assigned. Add one or more skills to improve evaluator matching.
                  </Typography>
                ) : (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    {[...formSkills]
                      .sort((a, b) => a.preferenceRank - b.preferenceRank)
                      .map((skill) => (
                        <Box
                          key={skill.id}
                          draggable
                          onDragStart={() => setDraggedFormSkillId(skill.id)}
                          onDragEnd={() => setDraggedFormSkillId(null)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => {
                            if (draggedFormSkillId) reorderFormSkill(draggedFormSkillId, skill.id);
                            setDraggedFormSkillId(null);
                          }}
                          sx={{
                            p: 1.25,
                            borderRadius: '8px',
                            border: '1px solid var(--color-border-subtle)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 1,
                            cursor: 'grab',
                            opacity: draggedFormSkillId === skill.id ? 0.55 : 1,
                            transition: 'opacity 120ms ease',
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                            <DragIndicatorIcon fontSize="small" sx={{ color: 'var(--color-text-secondary)', flexShrink: 0 }} />
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                #{skill.preferenceRank} {skill.skillName}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {skill.category} · {skill.isPrimary ? 'Primary' : 'Secondary'} · {skill.expertiseLevel} · {skill.experienceYears} years
                              </Typography>
                            </Box>
                          </Box>

                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                            <Tooltip title="Edit skill">
                              <IconButton
                                size="small"
                                onClick={() => openEditFormSkill(skill)}
                                aria-label={`Edit ${skill.skillName}`}
                              >
                                <EditOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Remove skill">
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => removeFormSkill(skill.id)}
                                aria-label={`Remove ${skill.skillName}`}
                              >
                                <DeleteOutlineIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </Box>
                      ))}
                  </Box>
                )}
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
                {editing && selectedApiShift && !activeShifts.some((shift) => shift.id === selectedApiShift.id) && (
                  <MenuItem value={selectedApiShift.id} disabled sx={{ whiteSpace: 'normal' }}>
                    {selectedApiShift.name} ({selectedApiShift.id}) — Currently assigned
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
                <MenuItem value="CUSTOM">Custom Shift</MenuItem>
              </TextField>
              {selectedShift ? (
                <Box sx={{ gridColumn: { xs: '1 / -1', sm: 'span 2' }, alignSelf: 'center', px: 0.5, minWidth: 0 }}>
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
            </>
            )}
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
                ['Total Experience', `${selectedEvaluator.overallExperienceYears} years`],
                ['Relevant Experience', `${selectedEvaluator.relevantExperienceYears} years`],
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

      {/* Edit-form Skill Management Dialog */}
      <Dialog
        open={formSkillDialogOpen}
        onClose={() => setFormSkillDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <form onSubmit={handleSaveFormSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingFormSkill ? 'Edit Skill Preference' : 'Add Skill Preference'}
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
              value={formSkillName}
              onChange={(event) => {
                const name = event.target.value;
                const masterSkill = skillMaster.find((skill) => skill.name === name);
                setFormSkillName(name);
                if (masterSkill) setFormSkillCategory(masterSkill.category as SkillCategory);
              }}
              slotProps={{ htmlInput: { list: 'evaluator-skill-options' } }}
              helperText="Choose a catalog skill or enter an existing assigned skill."
              required
            />
            <datalist id="evaluator-skill-options">
              {[...new Map(
                [
                  ...skillMaster.map((skill) => ({ name: skill.name, category: skill.category })),
                  ...formSkills.map((skill) => ({ name: skill.skillName, category: skill.category })),
                ].map((skill) => [skill.name, skill])
              ).values()].map((skill) => (
                <option key={skill.name} value={skill.name} />
              ))}
            </datalist>

            <TextField
              select
              label="Category"
              value={formSkillCategory}
              onChange={(event) => setFormSkillCategory(event.target.value as SkillCategory)}
            >
              {SKILL_CATEGORIES.map((category) => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Experience in Skill (Years)"
              type="number"
              slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
              value={formSkillExperience}
              onChange={(event) => setFormSkillExperience(Number(event.target.value))}
              required
            />

            <TextField
              select
              label="Expertise / Proficiency Level"
              value={formSkillExpertise}
              onChange={(event) => setFormSkillExpertise(event.target.value as ExpertiseLevel)}
            >
              {(['Beginner', 'Intermediate', 'Advanced', 'Expert'] as ExpertiseLevel[]).map((level) => (
                <MenuItem key={level} value={level}>
                  {level}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Skill Classification"
              value={formSkillPrimary ? 'Primary' : 'Secondary'}
              onChange={(event) => setFormSkillPrimary(event.target.value === 'Primary')}
            >
              <MenuItem value="Primary">Primary</MenuItem>
              <MenuItem value="Secondary">Secondary</MenuItem>
            </TextField>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setFormSkillDialogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editingFormSkill ? 'Save Changes' : 'Add Skill'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

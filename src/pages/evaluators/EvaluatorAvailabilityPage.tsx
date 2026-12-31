import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  Divider,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import AddIcon from '@mui/icons-material/Add';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { StatusBadge } from '../../components/StatusBadge';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { useTablePagination } from '../../hooks/useTablePagination';
import { EvaluatorAvailabilityStatus, EvaluatorProfileDto, InterviewDto, RecruiterAvailabilityDto, ShiftDayName, ShiftMasterRecord, UserRole, WeeklyAvailabilityDto, WorkingShiftDto } from '../../types';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { EvaluatorDayEditTarget, RecruiterAvailabilityGrid } from './RecruiterAvailabilityGrid';
import {
  EvaluatorDayAvailabilityPayload,
  TeAdminEvaluatorAvailabilityDialog,
} from './TeAdminEvaluatorAvailabilityDialog';
import {
  AvailabilitySlotSelection,
  TeAdminAssignFromAvailabilityDialog,
} from './TeAdminAssignFromAvailabilityDialog';
import { TeAdminAssignCandidateDialog } from './TeAdminAssignCandidateDialog';
import {
  TeAdminSlotEditorPopover,
  TeAdminSlotEditPayload,
} from './TeAdminSlotEditorPopover';
import type { AvailabilityGridSelection } from './RecruiterAvailabilityGrid';
import { RecruiterAvailabilityResults } from './RecruiterAvailabilityResults';

function zonedWallTimeToIso(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    guess += desired - represented;
  }
  const converted = new Date(guess);
  const parts = formatter.formatToParts(converted);
  const actual = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  if (
    actual('year') !== year
    || actual('month') !== month
    || actual('day') !== day
    || actual('hour') !== hour
    || actual('minute') !== minute
  ) {
    throw new Error(`The selected local time does not exist in ${timezone}.`);
  }
  return converted.toISOString();
}

const ALL_DAYS: ShiftDayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
type RecruiterCalendarView = 'day' | 'week' | 'month';
const recruiterDateKey = (value: Date) =>
  `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
const recruiterDate = (key: string) => new Date(`${key}T12:00:00Z`);
const recruiterAddDays = (key: string, amount: number) => {
  const value = recruiterDate(key);
  value.setUTCDate(value.getUTCDate() + amount);
  return recruiterDateKey(value);
};
const recruiterViewRange = (key: string, view: RecruiterCalendarView) => {
  if (view === 'day') return { fromDate: key, toDate: key };
  if (view === 'week') {
    const first = recruiterDate(key);
    first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
    const fromDate = recruiterDateKey(first);
    return { fromDate, toDate: recruiterAddDays(fromDate, 6) };
  }
  const selected = recruiterDate(key);
  return {
    fromDate: recruiterDateKey(new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth(), 1))),
    toDate: recruiterDateKey(new Date(Date.UTC(selected.getUTCFullYear(), selected.getUTCMonth() + 1, 0))),
  };
};
const toAvailabilityShift = (shift: WorkingShiftDto): ShiftMasterRecord => ({
  id: shift.id,
  code: shift.code || shift.id,
  name: shift.name,
  market: shift.market || 'Domestic',
  timezone: shift.timezone,
  active: shift.active !== false,
  days: Object.fromEntries(ALL_DAYS.map((day) => {
    const timing = shift.dayTimings?.[day];
    return [day, {
      enabled: Boolean(timing?.enabled),
      start: timing?.start || '',
      end: timing?.end || '',
      type: timing?.type || 'Full Day',
    }];
  })) as ShiftMasterRecord['days'],
  breaks: shift.breakTimes.map((item, index) => ({
    id: item.id || `${shift.id}-break-${index}`,
    name: item.name || item.label || 'Break',
    start: item.startTime,
    end: item.endTime,
    type: item.type || 'Other',
    days: (item.days?.length ? item.days : ALL_DAYS) as ShiftDayName[],
  })),
});

interface CalendarEventDetail {
  title?: string;
  start?: string;
  end?: string;
  kind?: string;
  status?: string;
  name?: string;
  clientName?: string;
  jobRole?: string;
  meetingPlatform?: string;
  meetingLink?: string;
  timezone?: string;
  interviewId?: string;
  reason?: string;
  bufferMinutes?: number;
}

export const EvaluatorAvailabilityPage: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { tokens } = useAppTheme();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const routeLocation = useLocation();
  const navigate = useNavigate();
  const reinterviewContext = (routeLocation.state as { reinterviewContext?: Record<string, unknown> } | null)?.reinterviewContext;

  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isTechEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  const selfEvaluatorId = isTechEvaluatorAdmin
    ? (evaluatorId || currentUser?.evaluatorId || null)
    : null;

  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [assignSlot, setAssignSlot] = useState<AvailabilitySlotSelection | null>(null);
  const [assignCandidateOpen, setAssignCandidateOpen] = useState(false);
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState<string>(
    searchParams.get('evaluatorId') || evaluatorId || ''
  );
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [availabilityStatus, setAvailabilityStatus] = useState<EvaluatorAvailabilityStatus>('Available');
  const [recruiterTimezone, setRecruiterTimezone] = useState(currentUser?.timezone || 'Asia/Kolkata');
  const [recruiterStatus, setRecruiterStatus] = useState('All');
  const [recruiterCalendarDate, setRecruiterCalendarDate] = useState(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: currentUser?.timezone || 'Asia/Kolkata' }).format(new Date())
  );
  const [recruiterCalendarView, setRecruiterCalendarView] = useState<RecruiterCalendarView>('day');
  const [recruiterAvailability, setRecruiterAvailability] = useState<RecruiterAvailabilityDto[]>([]);
  const [recruiterAvailabilityLoading, setRecruiterAvailabilityLoading] = useState(false);
  const [recruiterAvailabilityError, setRecruiterAvailabilityError] = useState('');
  const [availabilityShifts, setAvailabilityShifts] = useState<ShiftMasterRecord[]>([]);
  const [weeklyDays, setWeeklyDays] = useState<WeeklyAvailabilityDto[]>([]);

  // Add slot modal
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [slotType, setSlotType] = useState<'available' | 'unavailable' | 'leave' | 'holiday'>('available');
  const [slotTitle, setSlotTitle] = useState('Open Evaluation Window');
  const [slotDate, setSlotDate] = useState('2026-12-12');
  const [endDate, setEndDate] = useState('2026-12-12');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('12:30');
  const [slotReason, setSlotReason] = useState('');
  const [selectedCalendarEvent, setSelectedCalendarEvent] = useState<CalendarEventDetail | null>(null);
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [interviewDurationMins, setInterviewDurationMins] = useState(60);
  const [evaluatorDayEdit, setEvaluatorDayEdit] = useState<EvaluatorDayEditTarget | null>(null);
  const [savingEvaluatorDay, setSavingEvaluatorDay] = useState(false);
  const [slotEditor, setSlotEditor] = useState<{
    selection: AvailabilityGridSelection;
    anchorEl: HTMLElement;
  } | null>(null);
  const recruiterViewDates = recruiterViewRange(recruiterCalendarDate, recruiterCalendarView);
  const loadAll = useCallback(async () => {
    try {
      if (isRecruiter) {
        setRecruiterAvailabilityLoading(true);
        setRecruiterAvailabilityError('');
        const fromDate = appliedFromDate || recruiterViewDates.fromDate;
        const toDate = appliedToDate || recruiterViewDates.toDate;
        const availabilityRes = await evaluatorsApi.availability({
          fromDate,
          toDate,
          status: recruiterStatus,
          timezone: recruiterTimezone,
          durationMins: 60,
        });
        setRecruiterAvailability(availabilityRes.availability);
        setEvaluators([]);
        return;
      }
      const [evRes, intRes, shiftRes] = await Promise.all([
        evaluatorsApi.list(),
        interviewsApi.list(),
        isAdmin ? evaluatorsApi.listShifts() : Promise.resolve({ shifts: [] as WorkingShiftDto[] }),
      ]);
      setEvaluators(evRes.evaluators);
      setInterviews(intRes.interviews);
      setAvailabilityShifts(shiftRes.shifts.map(toAvailabilityShift));
      if (evRes.evaluators.length > 0) {
        const targetId =
          (!isAdmin && evaluatorId) ||
          (selectedEvaluatorId && evRes.evaluators.some((e) => e.id === selectedEvaluatorId)
            ? selectedEvaluatorId
            : searchParams.get('evaluatorId') || evRes.evaluators[0].id);
        setSelectedEvaluatorId(targetId);
      }
    } catch (err) {
      if (isRecruiter) {
        setRecruiterAvailability([]);
        setRecruiterAvailabilityError(err instanceof Error ? err.message : 'Failed to load availability');
      }
      showToast(err instanceof Error ? err.message : 'Failed to load availability', 'error');
    } finally {
      if (isRecruiter) setRecruiterAvailabilityLoading(false);
    }
  }, [
    appliedFromDate,
    appliedToDate,
    evaluatorId,
    isAdmin,
    isRecruiter,
    recruiterStatus,
    recruiterTimezone,
    recruiterViewDates.fromDate,
    recruiterViewDates.toDate,
    searchParams,
    selectedEvaluatorId,
    showToast,
  ]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isRecruiter) return undefined;
    const timer = window.setInterval(() => void loadAll(), 30_000);
    return () => window.clearInterval(timer);
  }, [isRecruiter, loadAll]);

  useTeAdminAccountSync(() => {
    void loadAll();
  }, isTechEvaluatorAdmin);

  const activeEvaluator = useMemo(
    () => evaluators.find((e) => e.id === selectedEvaluatorId) || evaluators[0] || null,
    [evaluators, selectedEvaluatorId]
  );

  const slotPagination = useTablePagination(activeEvaluator?.slots || []);
  const evaluatorScheduleTimezone = useMemo(() => {
    if (!activeEvaluator) return timezone;
    const assignedShift = availabilityShifts.find((shift) =>
      shift.id === activeEvaluator.shiftId
      || shift.id === activeEvaluator.workingShift
      || shift.name === activeEvaluator.shiftName
      || shift.name === activeEvaluator.workingShift
    );
    return assignedShift?.timezone || timezone || activeEvaluator.timezone;
  }, [activeEvaluator, availabilityShifts, timezone]);

  useEffect(() => {
    if (!activeEvaluator) return;
    if (isTechEvaluatorAdmin) {
      const assignedShift = availabilityShifts.find((shift) => shift.id === activeEvaluator.shiftId
        || shift.id === activeEvaluator.workingShift
        || shift.name === activeEvaluator.shiftName
        || shift.name === activeEvaluator.workingShift);
      setTimezone(assignedShift?.timezone || activeEvaluator.timezone || 'Asia/Kolkata');
    } else if (currentUser?.role !== UserRole.RECRUITER) {
      setTimezone(activeEvaluator.timezone);
      setAvailabilityStatus(activeEvaluator.availabilityStatus);
    }
    const ordered = ALL_DAYS.map((day) => {
      const found = activeEvaluator.weeklyAvailability.find((w) => w.dayOfWeek === day);
      return (
        found || {
          id: day,
          dayOfWeek: day,
          startTime: activeEvaluator.workingHoursStart || '09:30',
          endTime: activeEvaluator.workingHoursEnd || '18:30',
          isAvailable: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].includes(day),
          timezone: activeEvaluator.timezone,
        }
      );
    });
    setWeeklyDays(ordered);
  }, [activeEvaluator, availabilityShifts, currentUser?.role, isTechEvaluatorAdmin]);

  const calendarEvents = useMemo(() => {
    if (!activeEvaluator) return [];
    const slotEvents = activeEvaluator.slots
      .filter((s) => s.slotType !== 'booked')
      .filter((s) => {
        const date = s.start.slice(0, 10);
        return (!appliedFromDate || date >= appliedFromDate) &&
          (!appliedToDate || date <= appliedToDate);
      })
      .map((s) => {
        const isOpen = s.slotType === 'available';
        return {
          id: s.id,
          title: s.title,
          start: s.start,
          end: s.end,
          backgroundColor: isOpen ? tokens.secondarySoft : tokens.errorSoft,
          borderColor: isOpen ? tokens.secondary : tokens.error,
          textColor: isOpen ? tokens.textPrimary : tokens.errorText,
          extendedProps: {
            kind: s.slotType === 'available' ? 'Open Slot' : s.slotType === 'leave' ? 'Leave' : s.slotType === 'holiday' ? 'Holiday' : 'Blocked',
            status: s.slotType === 'available' ? 'Open' : s.slotType === 'leave' ? 'Leave' : s.slotType === 'holiday' ? 'Holiday' : 'Blocked',
            name: s.title,
            reason: s.reason,
            recurring: s.recurring,
            timezone: s.timezone,
          },
        };
      });

    const evalEvents = interviews
      .filter((iv) => iv.evaluatorId === activeEvaluator.id && iv.scheduledStart && iv.status !== 'Cancelled')
      .filter((iv) => {
        const date = iv.scheduledStart!.slice(0, 10);
        return (!appliedFromDate || date >= appliedFromDate) &&
          (!appliedToDate || date <= appliedToDate);
      })
      .flatMap((iv) => {
        const items: Array<Record<string, unknown>> = [
          {
            id: iv.id,
            title: iv.candidateName,
            start: iv.scheduledStart!,
            end: iv.scheduledEnd || iv.scheduledStart!,
            backgroundColor: tokens.primarySolid,
            borderColor: tokens.primaryDark,
            textColor: 'var(--dk-surface, #FFFFFF)',
            extendedProps: {
              kind: isTechEvaluatorAdmin ? 'Evaluation' : 'Interview',
              status: iv.status,
              name: iv.candidateName,
              clientName: iv.clientName,
              jobRole: iv.appliedPosition,
              meetingPlatform: iv.meetingPlatform,
              meetingLink: iv.meetingLink,
              timezone: iv.timezone,
              interviewId: iv.id,
            },
          },
        ];
        if (iv.bufferEnd && iv.scheduledEnd) {
          items.push({
            id: `${iv.id}-buf`,
            title: `Buffer · ${iv.bufferMins}m`,
            start: iv.scheduledEnd,
            end: iv.bufferEnd,
            backgroundColor: tokens.pendingSoft,
            borderColor: tokens.pendingBorder,
            textColor: tokens.textPrimary,
            extendedProps: {
              kind: 'Buffer',
              status: 'Reserved',
              name: iv.candidateName,
              clientName: iv.clientName,
              jobRole: iv.appliedPosition,
              bufferMinutes: iv.bufferMins,
              interviewId: iv.id,
              timezone: iv.timezone,
            },
          });
        }
        return items;
      });

    return [...slotEvents, ...evalEvents];
  }, [activeEvaluator, interviews, tokens, appliedFromDate, appliedToDate, isTechEvaluatorAdmin]);

  const handleSaveWeeklySchedule = async () => {
    if (!activeEvaluator) return;
    try {
      const res = await evaluatorsApi.updateWeeklyAvailability(activeEvaluator.id, {
        availabilityStatus,
        timezone: evaluatorScheduleTimezone,
        days: weeklyDays.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          startTime: d.startTime,
          endTime: d.endTime,
          isAvailable: d.isAvailable,
        })),
      });
      setEvaluators((prev) => prev.map((e) => (e.id === res.evaluator.id ? res.evaluator : e)));
      showToast('Working days, hours, and availability status saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update weekly schedule', 'error');
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEvaluator) return;
    try {
      const startIso = zonedWallTimeToIso(slotDate, startTime, evaluatorScheduleTimezone);
      const endIso = zonedWallTimeToIso(endDate || slotDate, endTime, evaluatorScheduleTimezone);
      if (new Date(endIso) <= new Date(startIso)) {
        showToast('End time must be after start time.', 'error');
        return;
      }
      if (Date.parse(startIso) < Date.now()) {
        showToast('Past time slots cannot be edited.', 'error');
        return;
      }
      const res = await evaluatorsApi.addSlot(activeEvaluator.id, {
        title: slotTitle.trim() || slotType,
        slotType,
        start: startIso,
        end: endIso,
        timezone: evaluatorScheduleTimezone,
        reason: slotReason.trim(),
      });
      setEvaluators((prev) => prev.map((e) => (e.id === res.evaluator.id ? res.evaluator : e)));
      showToast(`Added ${slotType} window`, 'success');
      setSlotModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflict adding availability slot', 'error');
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!activeEvaluator) return;
    const existing = activeEvaluator.slots.find((slot) => slot.id === slotId);
    if (existing && Date.parse(existing.start) < Date.now()) {
      showToast('Past time slots cannot be edited.', 'error');
      return;
    }
    try {
      const res = await evaluatorsApi.deleteSlot(activeEvaluator.id, slotId);
      setEvaluators((prev) => prev.map((e) => (e.id === res.evaluator.id ? res.evaluator : e)));
      showToast('Slot removed', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete slot', 'error');
    }
  };

  const handleTeAdminSaveSlotEdit = async (
    selection: AvailabilityGridSelection,
    payload: TeAdminSlotEditPayload
  ) => {
    const evaluator = evaluators.find((item) => item.id === selection.evaluatorId);
    if (!evaluator) return;
    if (selection.isPast || selection.state === 'Past' || Date.parse(selection.startIso) < Date.now()) {
      showToast('Past time slots cannot be edited.', 'error');
      return;
    }

    let startIso: string;
    let endIso: string;
    let startMs: number;
    let endMs: number;
    try {
      startIso = zonedWallTimeToIso(selection.date, payload.startTime, selection.timezone);
      endIso = zonedWallTimeToIso(selection.date, payload.endTime, selection.timezone);
      startMs = Date.parse(startIso);
      endMs = Date.parse(endIso);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to convert the selected local time.', 'error');
      return;
    }
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      showToast('End time must be after start time.', 'error');
      return;
    }

    const interviewConflict = interviews.find((item) => {
      if (item.evaluatorId !== evaluator.id || !item.scheduledStart || item.status === 'Cancelled') return false;
      const existingStart = Date.parse(item.scheduledStart);
      const existingEnd = Date.parse(item.scheduledEnd || item.scheduledStart);
      return startMs < existingEnd && endMs > existingStart;
    });
    if (interviewConflict) {
      showToast(
        isTechEvaluatorAdmin
          ? `Cannot change this slot — confirmed evaluation with ${interviewConflict.candidateName} is scheduled. Reschedule that evaluation first.`
          : `Cannot change this slot — confirmed interview with ${interviewConflict.candidateName} is scheduled. Reschedule that interview first.`,
        'error'
      );
      return;
    }

    setInterviewDurationMins(payload.durationMins);
    try {
      const overlapping = (evaluator.slots || []).filter((slot) => {
        if (slot.slotType === 'booked') return false;
        const slotStart = Date.parse(slot.start);
        const slotEnd = Date.parse(slot.end);
        return Number.isFinite(slotStart) && Number.isFinite(slotEnd) && startMs < slotEnd && endMs > slotStart;
      });
      const slotType = payload.status === 'busy' ? 'unavailable' : payload.status;
      const title = payload.status === 'leave' ? 'Leave' : payload.status === 'busy' ? 'Busy' : 'Open Evaluation Window';
      const reason = `${title} set from Availability grid`;
      const exactMatch = overlapping.length === 1
        && Date.parse(overlapping[0].start) === startMs
        && Date.parse(overlapping[0].end) === endMs
        ? overlapping[0]
        : null;
      if (exactMatch && Date.parse(exactMatch.start) >= Date.now()) {
        await evaluatorsApi.updateSlot(evaluator.id, exactMatch.id, {
          title,
          slotType,
          start: startIso,
          end: endIso,
          timezone: selection.timezone,
          reason,
        });
      } else {
        for (const slot of overlapping) {
          if (Date.parse(slot.start) < Date.now()) continue;
          await evaluatorsApi.deleteSlot(evaluator.id, slot.id);
        }
      }

      if (!exactMatch && payload.status === 'available') {
        await evaluatorsApi.addSlot(evaluator.id, {
          title: 'Open Evaluation Window',
          slotType: 'available',
          start: startIso,
          end: endIso,
          timezone: selection.timezone,
          reason: 'Date-specific availability from grid',
        });
      } else if (!exactMatch) {
        await evaluatorsApi.addSlot(evaluator.id, {
          title,
          slotType,
          start: startIso,
          end: endIso,
          timezone: selection.timezone,
          reason: `${title} set from Availability grid`,
        });
      }

      setSelectedEvaluatorId(selection.evaluatorId);
      setSlotEditor(null);
      await loadAll();
      showToast(
        `${selection.evaluatorName}: ${payload.startTime}–${payload.endTime} marked ${
          payload.status === 'leave' ? 'Leave' : payload.status === 'busy' ? 'Busy' : 'Available'
        }.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update slot.', 'error');
    }
  };

  const handleSaveEvaluatorDay = async (payload: EvaluatorDayAvailabilityPayload) => {
    const target = evaluatorDayEdit;
    if (!target || payload.ranges.length === 0) return;
    const evaluator = evaluators.find((item) => item.id === target.evaluatorId);
    if (!evaluator) return;

    const toMinutes = (time: string) => {
      const [hours, minutes] = time.split(':').map(Number);
      return hours * 60 + minutes;
    };
    const toClock = (minutes: number) =>
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const zonedMinute = (iso: string) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: target.timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(new Date(iso));
      const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
      return {
        date: `${get('year')}-${get('month')}-${get('day')}`,
        minute: Number(get('hour')) * 60 + Number(get('minute')),
      };
    };

    const nowParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date());
    const nowPart = (type: string) => nowParts.find((part) => part.type === type)?.value || '0';
    const today = `${nowPart('year')}-${nowPart('month')}-${nowPart('day')}`;
    const pastCutoff = target.date < today ? 24 * 60 : target.date > today ? 0 : Number(nowPart('hour')) * 60 + Number(nowPart('minute'));

    type Piece = { start: number; end: number; status: 'available' | 'leave' | 'busy' };
    const managed = (evaluator.slots || []).filter((slot) => {
      if (slot.recurring === 'weekly') return false;
      if (!['available', 'unavailable', 'leave'].includes(slot.slotType)) return false;
      const label = `${slot.title || ''} ${slot.reason || ''}`.toLowerCase();
      if (label.includes('break')) return false;
      if (zonedMinute(slot.start).date !== target.date) return false;
      return (slot.reason || '').startsWith('Grid range')
        || slot.reason === 'Marked from availability grid'
        || slot.title === 'Unavailable';
    });

    let pieces: Piece[] = managed
      .map((slot) => ({
        start: zonedMinute(slot.start).minute,
        end: zonedMinute(slot.end).minute,
        status: (slot.slotType === 'leave' ? 'leave' : slot.slotType === 'available' ? 'available' : 'busy') as Piece['status'],
      }))
      .filter((item) => item.end > item.start);

    let clippedPast = false;
    const appliedRanges: Array<{ start: number; end: number; status: Piece['status'] }> = [];
    for (const range of payload.ranges) {
      const start = toMinutes(range.startTime);
      const end = toMinutes(range.endTime);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
        showToast('End time must be after start time.', 'error');
        return;
      }
      if (end <= pastCutoff) continue;
      const nextStart = Math.max(start, pastCutoff);
      if (nextStart > start) clippedPast = true;
      pieces = pieces.flatMap((item) => {
        if (item.end <= nextStart || item.start >= end) return [item];
        const kept: Piece[] = [];
        if (item.start < nextStart) kept.push({ ...item, end: nextStart });
        if (item.end > end) kept.push({ ...item, start: end });
        return kept;
      });
      pieces.push({ start: nextStart, end, status: range.status });
      appliedRanges.push({ start: nextStart, end, status: range.status });
    }
    if (appliedRanges.length === 0) {
      showToast('That time has already passed. Available, Leave, and Busy cannot be applied.', 'info');
      return;
    }

    pieces.sort((a, b) => a.start - b.start);
    const merged: Piece[] = [];
    for (const item of pieces) {
      const last = merged[merged.length - 1];
      if (last && last.status === item.status && item.start <= last.end) last.end = Math.max(last.end, item.end);
      else merged.push({ ...item });
    }

    setSavingEvaluatorDay(true);
    try {
      for (const slot of managed) {
        await evaluatorsApi.deleteSlot(evaluator.id, slot.id);
      }
      for (const piece of merged) {
        const slotType = piece.status === 'leave' ? 'leave' : piece.status === 'available' ? 'available' : 'unavailable';
        const title = piece.status === 'leave' ? 'Leave' : piece.status === 'available' ? 'Available' : 'Busy';
        await evaluatorsApi.addSlot(evaluator.id, {
          title,
          slotType,
          start: zonedWallTimeToIso(target.date, toClock(piece.start), target.timezone),
          end: zonedWallTimeToIso(target.date, toClock(piece.end), target.timezone),
          timezone: target.timezone,
          reason: `Grid range · ${title}`,
        });
      }
      setSelectedEvaluatorId(evaluator.id);
      setEvaluatorDayEdit(null);
      await loadAll();
      const summary = appliedRanges
        .map((range) => `${toClock(range.start)}–${toClock(range.end)} ${range.status}`)
        .join(', ');
      showToast(
        `${target.evaluatorName}: ${summary}. ${clippedPast ? 'Past time in the range stays Past. ' : ''}Slots still ahead are updated.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update availability.', 'error');
    } finally {
      setSavingEvaluatorDay(false);
    }
  };

  const slotEditorBookedLabel = useMemo(() => {
    if (!slotEditor) return null;
    const selection = slotEditor.selection;
    const startMs = Date.parse(selection.startIso);
    const endMs = Date.parse(selection.endIso);
    const booking = interviews.find((item) => {
      if (item.evaluatorId !== selection.evaluatorId || !item.scheduledStart || item.status === 'Cancelled') return false;
      const existingStart = Date.parse(item.scheduledStart);
      const existingEnd = Date.parse(item.scheduledEnd || item.scheduledStart);
      return startMs < existingEnd && endMs > existingStart;
    });
    return booking ? `${booking.candidateName} · ${booking.appliedPosition} · ${booking.status}` : null;
  }, [slotEditor, interviews]);

  if (currentUser?.role === UserRole.RECRUITER) {
    const timezoneChoices = [
      { value: 'Asia/Kolkata', label: 'IST – India (Asia/Kolkata)' },
      { value: 'Europe/London', label: 'UK – Europe/London' },
      { value: 'America/New_York', label: 'US Eastern – America/New_York' },
      ...(recruiterTimezone && !['Asia/Kolkata', 'Europe/London', 'America/New_York'].includes(recruiterTimezone)
        ? [{ value: recruiterTimezone, label: `${recruiterTimezone} (account timezone)` }]
        : []),
    ];
    return (
      <PageTransition>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>Evaluator Availability</Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>View current evaluator availability without exposing evaluator identities.</Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<AutorenewIcon />}
            onClick={() => void loadAll()}
            disabled={recruiterAvailabilityLoading}
          >
            Refresh
          </Button>
        </Box>
        <Paper sx={{ p: 1.25, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'minmax(190px, 1.5fr) minmax(150px, 1fr) minmax(145px, 1fr) minmax(145px, 1fr) auto' }, gap: 1, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Timezone"
            value={recruiterTimezone}
            onChange={(e) => setRecruiterTimezone(e.target.value)}
            sx={{ minWidth: 0, width: '100%', '& .MuiInputBase-root': { height: 40 } }}
          >
            {timezoneChoices.map((choice) => <MenuItem key={choice.value} value={choice.value}>{choice.label}</MenuItem>)}
          </TextField>

          <TextField
            select
            size="small"
            label="Availability Status"
            value={recruiterStatus}
            onChange={(e) => setRecruiterStatus(e.target.value)}
            sx={{ minWidth: 0, width: '100%', '& .MuiInputBase-root': { height: 40 } }}
          >
            <MenuItem value="All">All statuses</MenuItem>
            <MenuItem value="Available">Available</MenuItem>
            <MenuItem value="Busy">Busy</MenuItem>
            <MenuItem value="Break">Break</MenuItem>
            <MenuItem value="Leave">Leave</MenuItem>
          </TextField>

          <TextField
            size="small"
            type="date"
            label="From Date"
            value={appliedFromDate}
            onChange={(e) => {
              const next = e.target.value;
              if (!next || !appliedToDate || next <= appliedToDate) {
                setAppliedFromDate(next);
                if (next && recruiterCalendarDate < next) setRecruiterCalendarDate(next);
              }
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 0, width: '100%', '& .MuiInputBase-root': { height: 40 } }}
          />
          <TextField
            size="small"
            type="date"
            label="To Date"
            value={appliedToDate}
            onChange={(e) => {
              const next = e.target.value;
              if (!next || !appliedFromDate || next >= appliedFromDate) {
                setAppliedToDate(next);
                if (next && recruiterCalendarDate > next) setRecruiterCalendarDate(next);
              }
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 0, width: '100%', '& .MuiInputBase-root': { height: 40 } }}
          />

          <Tooltip title="Clear filters">
            <IconButton
              aria-label="Clear filters"
              size="small"
              onClick={() => {
                setAppliedFromDate('');
                setAppliedToDate('');
                setRecruiterStatus('All');
                setRecruiterTimezone(currentUser?.timezone || 'Asia/Kolkata');
                setRecruiterCalendarDate(new Intl.DateTimeFormat('en-CA', { timeZone: currentUser?.timezone || 'Asia/Kolkata' }).format(new Date()));
              }}
              sx={{ justifySelf: 'center', border: '1px solid var(--color-border)', width: 36, height: 36 }}
            >
              <AutorenewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Paper>

        {recruiterAvailabilityError && (
          <Alert severity="error" sx={{ mb: 2.5, borderRadius: '8px' }}>
            {recruiterAvailabilityError}
          </Alert>
        )}
        {recruiterAvailabilityLoading && recruiterAvailability.length === 0 ? (
          <Paper sx={{ p: 4, textAlign: 'center', color: 'var(--color-text-secondary)' }}>Loading availability…</Paper>
        ) : (
          <RecruiterAvailabilityResults
            availability={recruiterAvailability}
            selectedDate={recruiterCalendarDate}
            view={recruiterCalendarView}
            fromDate={appliedFromDate}
            toDate={appliedToDate}
            timezone={recruiterTimezone}
            onDateChange={setRecruiterCalendarDate}
            onViewChange={setRecruiterCalendarView}
            onSelect={(slot) => navigate('/evaluation-requests', {
              state: {
                selectedAvailability: {
                  availabilityReference: slot.selectionRef,
                  label: slot.label,
                  date: slot.date,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  timezone: slot.timezone,
                  displayTimezone: slot.displayTimezone,
                  startIso: slot.start,
                  endIso: slot.end,
                },
                reinterviewContext,
              },
            })}
          />
        )}
      </PageTransition>
    );
  }

  const timezoneLabel = ALL_TIMEZONES.find((item) => item.iana === timezone)?.label || timezone;
  const formatFilterDate = (value: string) => {
    const [year, month, day] = value.split('-').map(Number);
    if (!year || !month || !day) return value;
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(year, month - 1, day));
  };
  const dateSummary = appliedFromDate || appliedToDate
    ? `${appliedFromDate ? formatFilterDate(appliedFromDate) : 'Start'} – ${appliedToDate ? formatFilterDate(appliedToDate) : 'End'}`
    : 'All dates';
  const filterSummary = `${availabilityStatus} · ${timezoneLabel} · ${dateSummary}`;
  const activeFilterCount = [
    availabilityStatus !== 'Available',
    timezone !== 'Asia/Kolkata',
    Boolean(appliedFromDate || appliedToDate),
  ].filter(Boolean).length;

  return (
    <PageTransition>
      <Box sx={isTechEvaluatorAdmin ? { height: 'calc(100dvh - 132px)', minHeight: 520, display: 'flex', flexDirection: 'column', minWidth: 0 } : undefined}>
      {isTechEvaluatorAdmin ? (
        <Box
          sx={{
            position: 'relative',
            overflow: 'hidden',
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto' },
            alignItems: 'center',
            gap: 1.5,
            mb: 1,
            flexShrink: 0,
            px: { xs: 1.5, md: 2 },
            py: 1.25,
            borderRadius: '22px',
            border: '1px solid var(--dk-border, #E3ECF8)',
            backgroundColor: 'var(--dk-subtle, #E7EEFE)',
            backgroundImage: 'var(--dk-hero, linear-gradient(100deg, rgba(247,249,255,0.88) 0%, rgba(231,238,254,0.42) 58%, rgba(197,214,252,0.28) 100%), var(--color-bg-app-mesh))',
            backgroundRepeat: 'no-repeat',
            backgroundSize: 'cover',
            backgroundPosition: 'right center',
            boxShadow: '0 10px 30px rgba(37, 99, 235, 0.06)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0, position: 'relative', zIndex: 1 }}>
            <Box
              sx={{
                width: 36,
                height: 36,
                flex: '0 0 auto',
                borderRadius: '12px',
                display: 'grid',
                placeItems: 'center',
                color: tokens.primary,
                backgroundColor: tokens.primarySoftBg,
                boxShadow: `inset 0 0 0 1px ${tokens.primarySoftBorder}`,
              }}
            >
              <CalendarMonthOutlinedIcon sx={{ fontSize: 20 }} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.03em', lineHeight: 1.2, color: 'var(--dk-text, #0F172A)' }}>
                Evaluator Availability Management
              </Typography>
            </Box>
          </Box>
          <Button
            variant="contained"
            startIcon={<PersonAddAlt1OutlinedIcon />}
            endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 18 }} />}
            onClick={() => setAssignCandidateOpen(true)}
            sx={{
              position: 'relative',
              zIndex: 1,
              textTransform: 'none',
              fontWeight: 700,
              height: 36,
              borderRadius: '999px',
              px: 1.75,
              py: 0,
              boxShadow: `0 8px 18px ${tokens.primarySoftBorder}`,
              background: tokens.primaryGloss,
              '&:hover': { background: tokens.primaryGlossHover },
            }}
          >
            Assign Candidate
          </Button>
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isAdmin ? 'Evaluator Availability Management' : 'My Availability & Working Hours'}
          </Typography>
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setSlotModalOpen(true)} disabled={!activeEvaluator}>
            Add Slot / Leave / Block
          </Button>
        </Box>
      )}

      {/* Controls Strip */}
      <Paper
        elevation={0}
        sx={{
          p: isTechEvaluatorAdmin ? 0 : 2,
          mb: isTechEvaluatorAdmin ? 1 : 2.5,
          flexShrink: 0,
          border: isTechEvaluatorAdmin ? '1px solid var(--dk-border, #E6EDF5)' : '1px solid var(--color-border)',
          borderRadius: isTechEvaluatorAdmin ? '14px' : '10px',
          boxShadow: isTechEvaluatorAdmin ? '0 8px 24px rgba(15, 23, 42, 0.04)' : undefined,
          background: isTechEvaluatorAdmin ? 'var(--dk-surface, #fff)' : undefined,
          overflow: 'hidden',
          ...(isTechEvaluatorAdmin
            ? {
                background: 'linear-gradient(180deg, var(--dk-surface, #FFFFFF) 0%, var(--dk-surface, #FBFCFE) 100%)',
                '& .MuiOutlinedInput-root': {
                  height: 42,
                  borderRadius: '12px',
                  backgroundColor: 'var(--dk-subtle, #F8FAFC)',
                  transition: 'background-color 140ms ease, box-shadow 140ms ease',
                },
                '& .MuiOutlinedInput-input': { fontWeight: 600 },
                '& .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--dk-border, #E6EDF5)' },
                '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'var(--dk-border-strong, #CBD5E1)' },
                '& .MuiOutlinedInput-root.Mui-focused': {
                  backgroundColor: 'var(--dk-surface, #fff)',
                  boxShadow: `0 0 0 3px ${tokens.primarySoftBorder}`,
                },
                '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
                  borderColor: tokens.primary,
                  borderWidth: '1.5px',
                },
                '& input[type="date"]::-webkit-calendar-picker-indicator': { opacity: 0.45, cursor: 'pointer' },
                '& .MuiButton-contained': {
                  height: 42,
                  borderRadius: '12px',
                  textTransform: 'none',
                  fontWeight: 700,
                  px: 2,
                  boxShadow: `0 8px 16px ${tokens.primarySoftBorder}`,
                  background: tokens.primaryGloss,
                },
                '& .MuiButton-text': {
                  height: 42,
                  borderRadius: '12px',
                  textTransform: 'none',
                  fontWeight: 700,
                  color: 'var(--dk-text-2, #475569)',
                  border: '1px solid var(--dk-border, #E6EDF5)',
                  backgroundColor: 'var(--dk-surface, #fff)',
                  px: 1.75,
                  '&.Mui-disabled': { color: 'var(--dk-disabled, #CBD5E1)', borderColor: 'var(--dk-border, #F1F5F9)' },
                  '&:hover': { backgroundColor: 'var(--dk-subtle, #F8FAFC)', borderColor: 'var(--dk-border-strong, #CBD5E1)' },
                },
                '& .MuiIconButton-root': {
                  width: 32,
                  height: 32,
                  mb: '5px',
                  borderRadius: '10px',
                  color: 'var(--dk-text-2, #64748B)',
                  border: '1px solid var(--dk-border, #E6EDF5)',
                  backgroundColor: 'var(--dk-surface, #fff)',
                  '&.Mui-disabled': { color: 'var(--dk-disabled, #CBD5E1)', borderColor: 'var(--dk-border, #F1F5F9)', backgroundColor: 'var(--dk-surface, #fff)' },
                  '&:hover': { backgroundColor: 'var(--dk-subtle, #F8FAFC)', borderColor: 'var(--dk-border-strong, #CBD5E1)' },
                },
              }
            : {}),
        }}
      >
        {isTechEvaluatorAdmin && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, minHeight: 44 }}>
            <Button
              size="small"
              aria-expanded={filtersOpen}
              aria-controls="availability-filters"
              startIcon={<FilterAltOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={() => setFiltersOpen((open) => !open)}
              sx={{
                height: 32,
                px: 1.25,
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 700,
                color: filtersOpen ? '#fff' : `var(--dk-accent, ${tokens.primaryDark})`,
                background: filtersOpen ? tokens.primaryGloss : tokens.primarySoftBg,
                boxShadow: 'none',
                '&:hover': { background: filtersOpen ? tokens.primaryGlossHover : tokens.primarySoftBg, boxShadow: 'none' },
              }}
            >
              Filters
            </Button>
            <Box
              sx={{
                minWidth: 22,
                height: 22,
                px: 0.6,
                borderRadius: 999,
                display: 'grid',
                placeItems: 'center',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: activeFilterCount ? '#fff' : 'var(--dk-text-2, #475569)',
                backgroundColor: activeFilterCount ? `var(--dk-solid, ${tokens.primary})` : 'var(--dk-subtle, #E8EEF6)',
              }}
            >
              {activeFilterCount}
            </Box>
            <Typography noWrap sx={{ flex: 1, minWidth: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--dk-text-2, #475569)' }}>
              {filterSummary}
            </Typography>
          </Box>
        )}
        <Collapse in={!isTechEvaluatorAdmin || filtersOpen} timeout={180} id="availability-filters">
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: isTechEvaluatorAdmin ? 1.25 : 2,
            alignItems: isTechEvaluatorAdmin ? 'flex-end' : 'center',
            p: isTechEvaluatorAdmin ? 1.25 : 0,
            pt: isTechEvaluatorAdmin ? 0.5 : 0,
            borderTop: isTechEvaluatorAdmin ? '1px solid var(--dk-border, #EEF2F6)' : 'none',
          }}
        >
        {isAdmin && !isTechEvaluatorAdmin && (
          <TextField
            select
            size="small"
            label="Evaluator"
            value={selectedEvaluatorId}
            onChange={(e) => setSelectedEvaluatorId(e.target.value)}
            sx={{ minWidth: 240 }}
          >
            {evaluators.map((ev) => (
              <MenuItem key={ev.id} value={ev.id}>
                {ev.name} ({ev.availabilityStatus})
              </MenuItem>
            ))}
          </TextField>
        )}

        <Box sx={isTechEvaluatorAdmin ? { display: 'flex', flexDirection: 'column', flex: '1 1 190px', minWidth: 190 } : undefined}>
          {isTechEvaluatorAdmin && (
            <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--dk-muted, #94A3B8)', mb: 0.6 }}>
              Availability Status
            </Typography>
          )}
          <TextField
            select
            size="small"
            label={isTechEvaluatorAdmin ? undefined : 'Availability Status'}
            hiddenLabel={isTechEvaluatorAdmin}
            value={availabilityStatus}
            onChange={(e) => setAvailabilityStatus(e.target.value as EvaluatorAvailabilityStatus)}
            sx={{ minWidth: isTechEvaluatorAdmin ? 0 : 180, width: isTechEvaluatorAdmin ? '100%' : undefined }}
            slotProps={isTechEvaluatorAdmin ? {
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: availabilityStatus === 'Busy' ? '#E11D48' : availabilityStatus === 'Unavailable' ? '#94A3B8' : '#22C55E', boxShadow: availabilityStatus === 'Busy' ? '0 0 0 3px rgba(225, 29, 72, 0.15)' : availabilityStatus === 'Unavailable' ? '0 0 0 3px rgba(148, 163, 184, 0.2)' : '0 0 0 3px rgba(34, 197, 94, 0.16)' }} />
                  </InputAdornment>
                ),
              },
            } : undefined}
          >
            <MenuItem value="Available">Available</MenuItem>
            <MenuItem value="Unavailable">Unavailable</MenuItem>
            <MenuItem value="Busy">Busy</MenuItem>
          </TextField>
        </Box>

        <Box sx={isTechEvaluatorAdmin ? { display: 'flex', flexDirection: 'column', flex: '1.3 1 240px', minWidth: 220 } : undefined}>
          {isTechEvaluatorAdmin && (
            <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--dk-muted, #94A3B8)', mb: 0.6 }}>
              Time Zone
            </Typography>
          )}
          <TextField
            select
            size="small"
            label={isTechEvaluatorAdmin ? undefined : 'Time Zone'}
            hiddenLabel={isTechEvaluatorAdmin}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            sx={{ minWidth: isTechEvaluatorAdmin ? 0 : 230, width: isTechEvaluatorAdmin ? '100%' : undefined }}
            slotProps={isTechEvaluatorAdmin ? {
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <PublicOutlinedIcon sx={{ fontSize: 18, color: 'var(--dk-text-2, #64748B)' }} />
                  </InputAdornment>
                ),
              },
            } : undefined}
          >
          {ALL_TIMEZONES.map((tz) => (
            <MenuItem key={tz.iana} value={tz.iana}>
              {tz.label}
            </MenuItem>
          ))}
          </TextField>
        </Box>

        <DateRangeFilter
          appearance={isTechEvaluatorAdmin ? 'soft' : 'default'}
          label={isTechEvaluatorAdmin ? '' : 'Availability / Blocked Slot Date'}
          autoApply={isTechEvaluatorAdmin}
          clearIcon={isTechEvaluatorAdmin ? <FilterAltOffOutlinedIcon sx={{ fontSize: 18 }} /> : undefined}
          clearTooltip="Clear filter"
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

        {!isTechEvaluatorAdmin && (
          <Button variant="contained" startIcon={<SaveOutlinedIcon />} onClick={handleSaveWeeklySchedule} disabled={!activeEvaluator}>
            Save Working Schedule
          </Button>
        )}
        </Box>
        </Collapse>
      </Paper>

      {availabilityStatus === 'Unavailable' && (
        <Alert severity="warning" sx={{ mb: isTechEvaluatorAdmin ? 1 : 2.5, flexShrink: 0, borderRadius: isTechEvaluatorAdmin ? '10px' : '8px' }}>
          This evaluator is marked <strong>Unavailable</strong> and will be automatically excluded from intelligent evaluator recommendations until marked Available.
        </Alert>
      )}

      {/* Same evaluator hour-slot grid recruiters use — same list APIs / live evaluator state */}
      {isAdmin && (
          <Box sx={{ mb: isTechEvaluatorAdmin ? 0 : 3, flex: isTechEvaluatorAdmin ? 1 : undefined, minHeight: isTechEvaluatorAdmin ? 0 : undefined, display: isTechEvaluatorAdmin ? 'flex' : undefined }}>
          <RecruiterAvailabilityGrid
            evaluators={evaluators}
            interviews={interviews}
            shifts={availabilityShifts}
            fromDate={appliedFromDate}
            toDate={appliedToDate}
            includeSunday={isTechEvaluatorAdmin}
            protectPastSlots={isTechEvaluatorAdmin}
            referenceTimezone={timezone}
            allowBreakOverrideSelect={isTechEvaluatorAdmin}
            preferProfileSchedule={isTechEvaluatorAdmin}
            enableSlotStatusEdit={isTechEvaluatorAdmin}
            onEditSlot={
              isTechEvaluatorAdmin
                ? (selection, anchorEl) => {
                    setSelectedEvaluatorId(selection.evaluatorId);
                    setSlotEditor({ selection, anchorEl });
                  }
                : undefined
            }
            onEditEvaluatorDay={isTechEvaluatorAdmin ? setEvaluatorDayEdit : undefined}
            onSelectAvailableSlot={(selectedAvailability) => {
              setSelectedEvaluatorId(selectedAvailability.evaluatorId);
              if (isTechEvaluatorAdmin) {
                if (selectedAvailability.isPast) {
                  showToast('Past time slots cannot be edited.', 'info');
                  return;
                }
                setAssignSlot(selectedAvailability);
                return;
              }
              showToast(
                `Focused ${selectedAvailability.evaluatorName} · ${selectedAvailability.date} ${selectedAvailability.startTime}–${selectedAvailability.endTime}`,
                'info'
              );
            }}
          />
        </Box>
      )}

      {isTechEvaluatorAdmin && (
        <>
          <TeAdminSlotEditorPopover
            open={Boolean(slotEditor)}
            anchorEl={slotEditor?.anchorEl || null}
            selection={slotEditor?.selection || null}
            defaultDurationMins={interviewDurationMins}
            bookedLabel={slotEditorBookedLabel}
            onClose={() => setSlotEditor(null)}
            onSave={(selection, payload) => {
              void handleTeAdminSaveSlotEdit(selection, payload);
            }}
            onAssign={(selection, durationMins) => {
              setInterviewDurationMins(durationMins);
              setSlotEditor(null);
              setAssignSlot({
                ...selection,
                isBreak: selection.state === 'Break' || selection.isBreak,
                endIso: new Date(Date.parse(selection.startIso) + durationMins * 60_000).toISOString(),
              });
            }}
          />

          <TeAdminAssignFromAvailabilityDialog
            open={Boolean(assignSlot)}
            slot={assignSlot}
            evaluator={evaluators.find((item) => item.id === assignSlot?.evaluatorId) || null}
            selfEvaluatorId={selfEvaluatorId}
            interviews={interviews}
            onClose={() => setAssignSlot(null)}
            onAssigned={async () => {
              setAssignSlot(null);
              await loadAll();
            }}
          />

          <TeAdminEvaluatorAvailabilityDialog
            target={evaluatorDayEdit}
            referenceTimezone={timezone}
            saving={savingEvaluatorDay}
            onClose={() => {
              if (!savingEvaluatorDay) setEvaluatorDayEdit(null);
            }}
            onSave={(payload) => {
              void handleSaveEvaluatorDay(payload);
            }}
          />

          <TeAdminAssignCandidateDialog
            open={assignCandidateOpen}
            selfEvaluatorId={selfEvaluatorId}
            onClose={() => setAssignCandidateOpen(false)}
            onAssigned={async () => {
              setAssignCandidateOpen(false);
              await loadAll();
            }}
          />
        </>
      )}

      {!isTechEvaluatorAdmin && (
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.1fr 1.3fr' }, gap: 2.5, mb: 3 }}>
        {/* Weekly Working Hours */}
        <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Weekly Working Days & Hours
          </Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Day</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Available From</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Available Until</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="center">Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {weeklyDays.map((row, idx) => (
                  <TableRow key={row.dayOfWeek}>
                    <TableCell sx={{ fontWeight: 600 }}>{row.dayOfWeek}</TableCell>
                    <TableCell>
                      <TextField
                        type="time"
                        size="small"
                        value={row.startTime}
                        disabled={!row.isAvailable}
                        onChange={(e) =>
                          setWeeklyDays((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, startTime: e.target.value } : d))
                          )
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="time"
                        size="small"
                        value={row.endTime}
                        disabled={!row.isAvailable}
                        onChange={(e) =>
                          setWeeklyDays((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, endTime: e.target.value } : d))
                          )
                        }
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
                        <Switch
                          size="small"
                          checked={row.isAvailable}
                          onChange={(e) =>
                            setWeeklyDays((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, isAvailable: e.target.checked } : d))
                            )
                          }
                        />
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          {row.isAvailable ? 'Available' : 'Off'}
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>

        {/* Calendar Preview */}
        <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.25, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {isTechEvaluatorAdmin
                ? 'Synchronized Slot & Evaluation Timeline'
                : 'Synchronized Slot & Interview Timeline'}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
              {[
                { label: isTechEvaluatorAdmin ? 'Evaluation' : 'Interview', color: tokens.primarySolid },
                { label: 'Open', color: tokens.secondary },
                { label: 'Blocked', color: tokens.error },
                { label: 'Buffer', color: tokens.pendingBorder },
              ].map((item) => (
                <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: item.color }} />
                  <Typography variant="caption" color="text.secondary">{item.label}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
          <Box
            sx={{
              '& .fc': { fontSize: '0.78rem' },
              '& .fc-toolbar-title': { fontSize: '1.15rem', fontWeight: 700 },
              '& .fc-button': { borderRadius: '6px', textTransform: 'none', boxShadow: 'none' },
              '& .fc-button-primary': {
                backgroundColor: 'var(--color-bg-card)',
                borderColor: 'var(--color-border)',
                color: 'var(--color-text-primary)',
              },
              '& .fc-button-primary:not(:disabled).fc-button-active': {
                backgroundColor: 'var(--dk-solid, var(--color-primary))',
                borderColor: 'var(--color-primary)',
                color: '#fff',
              },
              '& .fc-today': { backgroundColor: 'color-mix(in srgb, var(--color-primary) 6%, transparent)' },
              '& .fc-day-today .fc-col-header-cell-cushion': {
                color: 'var(--color-primary)',
                fontWeight: 800,
              },
              '& .fc-event': {
                borderRadius: '5px',
                borderLeftWidth: '3px',
                padding: '1px 2px',
                cursor: 'pointer',
                overflow: 'hidden',
              },
              '& .fc-timegrid-event': { margin: '1px 2px', minHeight: 20 },
              '& .fc-event-main': { minWidth: 0, overflow: 'hidden' },
              '& .fc-event-time': { fontWeight: 700, opacity: 0.88 },
              '& .fc-event-title': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
              '& .fc-theme-standard td, & .fc-theme-standard th': { borderColor: 'var(--color-border-subtle)' },
            }}
          >
            <FullCalendar
              plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, interactionPlugin]}
              initialView="timeGridWeek"
              initialDate={new Date()}
              nowIndicator
              height={420}
              headerToolbar={{
                left: 'prev,next today',
                center: 'title',
                right: 'timeGridDay,timeGridWeek,dayGridMonth',
              }}
              timeZone={timezone === 'UTC' ? 'UTC' : 'local'}
              events={calendarEvents}
              eventContent={(arg) => {
                const props = arg.event.extendedProps as Record<string, unknown>;
                const status = String(props.status || '');
                const name = String(props.name || arg.event.title || '');
                return (
                  <Box sx={{ px: 0.35, py: 0.15, minWidth: 0, lineHeight: 1.05, overflow: 'hidden' }}>
                    <Typography
                      component="div"
                      sx={{ fontSize: '0.68rem', fontWeight: 800, lineHeight: 1.1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {name}
                    </Typography>
                    <Typography
                      component="div"
                      sx={{ fontSize: '0.62rem', lineHeight: 1.15, opacity: 0.9, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {arg.timeText}{status ? ` · ${status}` : ''}
                    </Typography>
                  </Box>
                );
              }}
              eventClick={(info) => {
                setSelectedCalendarEvent({
                  title: info.event.title,
                  start: info.event.start?.toISOString(),
                  end: info.event.end?.toISOString(),
                  ...info.event.extendedProps,
                } as CalendarEventDetail);
              }}
            />
          </Box>
        </Paper>
      </Box>
      )}

      {!isTechEvaluatorAdmin && (
      <Drawer
        anchor="right"
        open={Boolean(selectedCalendarEvent)}
        onClose={() => setSelectedCalendarEvent(null)}
        slotProps={{ paper: { sx: { width: { xs: '92vw', sm: 420 }, p: 0 } } }}
      >
        {selectedCalendarEvent && (
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ px: 3, py: 2.25, borderBottom: '1px solid var(--color-border)' }}>
              <Typography variant="overline" sx={{ color: 'var(--color-primary)', fontWeight: 800, letterSpacing: '0.08em' }}>
                {String(selectedCalendarEvent.kind || 'Calendar Event')}
              </Typography>
              <Typography variant="h6" sx={{ fontWeight: 800, mt: 0.25 }}>
                {String(selectedCalendarEvent.name || selectedCalendarEvent.title || 'Event')}
              </Typography>
              {selectedCalendarEvent.status && (
                <Box sx={{ mt: 1 }}>
                  <StatusBadge status={String(selectedCalendarEvent.status)} />
                </Box>
              )}
            </Box>

            <Box sx={{ px: 3, py: 2.25, display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }}>
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Date & Time</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {selectedCalendarEvent.start ? formatDateTime(String(selectedCalendarEvent.start), timezone) : 'Not set'}
                </Typography>
                {selectedCalendarEvent.end && (
                  <Typography variant="caption" color="text.secondary">
                    Ends {formatDateTime(String(selectedCalendarEvent.end), timezone)}
                  </Typography>
                )}
              </Box>

              {selectedCalendarEvent.clientName && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Client</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}><ClientName name={String(selectedCalendarEvent.clientName)} /></Typography>
                </Box>
              )}
              {selectedCalendarEvent.jobRole && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Job Role</Typography>
                  <Typography variant="body2">{String(selectedCalendarEvent.jobRole)}</Typography>
                </Box>
              )}
              {selectedCalendarEvent.meetingPlatform && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Meeting Platform</Typography>
                  <Typography variant="body2">{String(selectedCalendarEvent.meetingPlatform)}</Typography>
                </Box>
              )}
              {selectedCalendarEvent.meetingLink && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Meeting Link</Typography>
                  <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{String(selectedCalendarEvent.meetingLink)}</Typography>
                </Box>
              )}
              {selectedCalendarEvent.reason && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Reason</Typography>
                  <Typography variant="body2">{String(selectedCalendarEvent.reason)}</Typography>
                </Box>
              )}
              {selectedCalendarEvent.bufferMinutes && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Buffer Duration</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{String(selectedCalendarEvent.bufferMinutes)} minutes</Typography>
                </Box>
              )}

              <Divider />
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Evaluator</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{activeEvaluator?.name || '—'}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Timezone</Typography>
                  <Typography variant="body2">{timezone}</Typography>
                </Box>
              </Box>
              {selectedCalendarEvent.interviewId && (
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                  {isTechEvaluatorAdmin ? 'Evaluation ID' : 'Interview ID'}:{' '}
                  {String(selectedCalendarEvent.interviewId)}
                </Typography>
              )}
            </Box>

            <Box sx={{ mt: 'auto', p: 2.25, borderTop: '1px solid var(--color-border)' }}>
              <Button fullWidth variant="outlined" onClick={() => setSelectedCalendarEvent(null)}>
                Close
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>
      )}

      {!isTechEvaluatorAdmin && (
      <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          {isTechEvaluatorAdmin
            ? 'Configured Slots, Blocked Times, Leave & Reserved Evaluations'
            : 'Configured Slots, Blocked Times, Leave & Reserved Interviews'}
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Type</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Title / Details</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Start</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>End</TableCell>
                <TableCell sx={{ fontWeight: 700 }} align="right">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!activeEvaluator || activeEvaluator.slots.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                    No custom slots, leave blocks, or bookings recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                slotPagination.pagedRows.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell>
                      <StatusBadge
                        status={
                          s.slotType === 'available'
                            ? 'Available'
                            : s.slotType === 'booked'
                            ? 'Scheduled'
                            : 'Cancelled'
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.title}</Typography>
                      {s.reason && (
                        <Typography variant="caption" color="text.secondary">
                          {s.reason}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell className="font-mono-tabular">{formatDateTime(s.start, timezone)}</TableCell>
                    <TableCell className="font-mono-tabular">{formatDateTime(s.end, timezone)}</TableCell>
                    <TableCell align="right">
                      {s.slotType === 'booked' ? (
                        <Chip
                          size="small"
                          label={isTechEvaluatorAdmin ? 'Reserved by Evaluation' : 'Reserved by Interview'}
                          variant="outlined"
                        />
                      ) : (
                        <Tooltip title="Delete slot">
                          <IconButton size="small" color="error" onClick={() => handleDeleteSlot(s.id)}>
                            <DeleteOutlineOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={activeEvaluator?.slots.length || 0}
          page={slotPagination.page}
          rowsPerPage={slotPagination.rowsPerPage}
          onPageChange={slotPagination.setPage}
          onRowsPerPageChange={slotPagination.handleRowsPerPageChange}
        />
      </Paper>
      )}

      {!isTechEvaluatorAdmin && (
      <Dialog open={slotModalOpen} onClose={() => setSlotModalOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleAddSlot}>
          <DialogTitle sx={{ fontWeight: 700 }}>Add Availability / Block / Leave</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Slot Type"
              value={slotType}
              onChange={(e) => setSlotType(e.target.value as typeof slotType)}
            >
              <MenuItem value="available">
                {isTechEvaluatorAdmin ? 'Available Evaluation Window' : 'Available Interview Window'}
              </MenuItem>
              <MenuItem value="unavailable">Blocked Time Slot</MenuItem>
              <MenuItem value="leave">Leave Period</MenuItem>
              <MenuItem value="holiday">Holiday</MenuItem>
            </TextField>
            <TextField label="Title" value={slotTitle} onChange={(e) => setSlotTitle(e.target.value)} required />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                label="Start Date"
                type="date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={slotDate}
                onChange={(e) => {
                  setSlotDate(e.target.value);
                  if (endDate < e.target.value) setEndDate(e.target.value);
                }}
                required
              />
              <TextField
                label="End Date"
                type="date"
                slotProps={{ inputLabel: { shrink: true } }}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Start Time (UTC)" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              <TextField label="End Time (UTC)" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
            </Box>
            <TextField label="Notes / Reason (Optional)" value={slotReason} onChange={(e) => setSlotReason(e.target.value)} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSlotModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Save Slot</Button>
          </DialogActions>
        </form>
      </Dialog>
      )}
      </Box>
    </PageTransition>
  );
};

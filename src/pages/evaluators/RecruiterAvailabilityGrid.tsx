import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Popover,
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
import AccessTimeOutlinedIcon from '@mui/icons-material/AccessTimeOutlined';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PersonOutlinedIcon from '@mui/icons-material/PersonOutlined';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import SaveIcon from '@mui/icons-material/Save';
import { useAppTheme } from '../../context/ThemeContext';
import { EvaluatorProfileDto, InterviewDto, ShiftDayName, ShiftMasterRecord } from '../../types';

type ViewMode = 'day' | 'week' | 'month';
type AvailabilityState = 'Available' | 'Busy' | 'Break' | 'Blocked' | 'Leave' | 'Not Applicable' | 'Past' | 'Completed';
export type AvailabilityGridSelection = {
  evaluatorId: string;
  evaluatorName: string;
  date: string;
  startTime: string;
  endTime: string;
  timezone: string;
  startIso: string;
  endIso: string;
  state: AvailabilityState;
  detail: string;
  isPast: boolean;
  isBreak: boolean;
};
interface Props {
  evaluators: EvaluatorProfileDto[];
  interviews: InterviewDto[];
  shifts: ShiftMasterRecord[];
  fromDate: string;
  toDate: string;
  showShiftMetadata?: boolean;
  /** Hide evaluator identities in the grid header for recruiter viewing. */
  hideEvaluatorNames?: boolean;
  /** Slot grid step in minutes (independent of interview duration). Default 60. */
  slotIntervalMins?: number;
  /** Include Sunday columns in week view. */
  includeSunday?: boolean;
  /** Disable selection and mute slots whose start is already in the past. */
  protectPastSlots?: boolean;
  /** Clock used to decide Past for every column. Falls back to each evaluator timezone. */
  referenceTimezone?: string;
  /** Allow clicking Break cells (TE Admin may override with confirmation). */
  allowBreakOverrideSelect?: boolean;
  /** Prefer each evaluator's weeklyAvailability / breakTimes over Shift Master hours. */
  preferProfileSchedule?: boolean;
  /** TE Admin: open compact inline editor for a slot. */
  enableSlotStatusEdit?: boolean;
  toolbarExtras?: React.ReactNode;
  onSelectAvailableSlot?: (slot: AvailabilityGridSelection) => void;
  onEditSlot?: (slot: AvailabilityGridSelection, anchorEl: HTMLElement) => void;
  onEditEvaluatorDay?: (target: EvaluatorDayEditTarget) => void;
}
export type EvaluatorDayEditTarget = {
  evaluatorId: string;
  evaluatorName: string;
  date: string;
  timezone: string;
  defaultStart: string;
  defaultEnd: string;
};
interface SlotRow { start: number; end: number; key: string }
interface ShiftDay { start: string; end: string; timezone: string; enabled: boolean; breaks: Array<{ name: string; start: string; end: string }> }
type RowTimeOverrides = Record<string, { start: number; end: number }>;

const TE_ADMIN_ROW_TIME_OVERRIDES_KEY = 'sylvaeval.te-admin.availability-row-times.v1';

function loadRowTimeOverrides(): RowTimeOverrides {
  if (typeof window === 'undefined') return {};
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(TE_ADMIN_ROW_TIME_OVERRIDES_KEY) || '{}');
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    return Object.fromEntries(
      Object.entries(stored).filter(([, value]) => {
        if (!value || typeof value !== 'object') return false;
        const row = value as { start?: unknown; end?: unknown };
        return typeof row.start === 'number' && Number.isInteger(row.start)
          && typeof row.end === 'number' && Number.isInteger(row.end)
          && Number(row.start) >= 0 && Number(row.end) <= 1440 && Number(row.end) > Number(row.start);
      })
    ) as RowTimeOverrides;
  } catch {
    return {};
  }
}

const DAY_NAMES: ShiftDayName[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateAtNoon = (key: string) => new Date(`${key}T12:00:00`);
const addDays = (key: string, count: number) => { const date = dateAtNoon(key); date.setDate(date.getDate() + count); return dateKey(date); };
const minutesOf = (time: string) => { const [hours, minutes] = (time || '00:00').split(':').map(Number); return hours * 60 + minutes; };
const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const formatSlotRange = (start: number, end: number) =>
  `${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(start / 60), start % 60)))} – ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(end / 60), end % 60)))}`;
const overlap = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

function datePartsInZone(value: string, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
  return { date: `${get('year')}-${String(get('month')).padStart(2, '0')}-${String(get('day')).padStart(2, '0')}`, minute: get('hour') * 60 + get('minute') };
}

function zonedTimeToUtc(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    guess += desired - represented;
  }
  return guess;
}

function getProfileShiftDay(evaluator: EvaluatorProfileDto, weekday: ShiftDayName): ShiftDay {
  const weekly = evaluator.weeklyAvailability.find((day) => day.dayOfWeek === weekday);
  const dayTiming = evaluator.dayTimings?.[weekday];
  const breaks = (evaluator.breakTimes || [])
    .filter((item) => {
      const days = item.days?.length ? item.days : evaluator.workingDays;
      return !days?.length || days.includes(weekday);
    })
    .map((item) => ({
      name: item.name || item.label || 'Break',
      start: item.startTime,
      end: item.endTime,
    }));
  return {
    start: dayTiming?.start || weekly?.startTime || evaluator.workingHoursStart || '09:30',
    end: dayTiming?.end || weekly?.endTime || evaluator.workingHoursEnd || '18:30',
    timezone: weekly?.timezone || evaluator.timezone || 'UTC',
    enabled: dayTiming ? dayTiming.enabled : (weekly?.isAvailable ?? evaluator.workingDays.includes(weekday)),
    breaks,
  };
}

function getShiftDay(
  evaluator: EvaluatorProfileDto,
  shifts: ShiftMasterRecord[],
  weekday: ShiftDayName,
  preferProfileSchedule = false
): ShiftDay {
  if (preferProfileSchedule) {
    const profileDay = getProfileShiftDay(evaluator, weekday);
    const assigned = shifts.find((shift) =>
      shift.id === evaluator.shiftId
      || shift.id === evaluator.workingShift
      || shift.name === evaluator.shiftName
      || shift.name === evaluator.workingShift
    );
    if (!assigned) return profileDay;
    const hours = assigned.days[weekday];
    const start = hours.start
      ? timeOf(Math.max(minutesOf(profileDay.start), minutesOf(hours.start)))
      : profileDay.start;
    const end = hours.end
      ? timeOf(Math.min(minutesOf(profileDay.end), minutesOf(hours.end)))
      : profileDay.end;
    return {
      start,
      end,
      timezone: assigned.timezone || profileDay.timezone,
      enabled: assigned.active && hours.enabled && profileDay.enabled && minutesOf(end) > minutesOf(start),
      breaks: assigned.breaks
        .filter((item) => item.days.includes(weekday))
        .map((item) => ({ name: item.name || 'Break', start: item.start, end: item.end })),
    };
  }

  const assigned = shifts.find((shift) => shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.shiftName || shift.name === evaluator.workingShift);
  if (assigned) {
    const hours = assigned.days[weekday];
    return {
      start: hours.start,
      end: hours.end,
      timezone: assigned.timezone || evaluator.timezone || 'UTC',
      enabled: assigned.active && hours.enabled,
      breaks: assigned.breaks.filter((item) => item.days.includes(weekday)).map((item) => ({ name: item.name || 'Break', start: item.start, end: item.end })),
    };
  }

  // Legacy evaluator schedule fields are the available frontend fallback for profiles
  // that have not been assigned a Shift Master record.
  return getProfileShiftDay(evaluator, weekday);
}

function makeSlots(shift: ShiftDay, intervalMins = 60): SlotRow[] {
  const step = Math.max(15, intervalMins || 60);
  const start = minutesOf(shift.start);
  const end = minutesOf(shift.end);
  const slots: SlotRow[] = [];
  for (let minute = start; minute + step <= end; minute += step) {
    slots.push({ start: minute, end: minute + step, key: `${minute}-${step}` });
  }
  return slots;
}

const POLISHED_PILL: Partial<Record<AvailabilityState, { bg: string; color: string; ring: string; shadow?: string }>> = {
  Available: { bg: 'var(--dk-green-bg, linear-gradient(180deg, #F7FDF9 0%, #E6F8ED 100%))', color: 'var(--dk-green, #128A42)', ring: 'var(--dk-green-ring, rgba(18, 138, 66, 0.16))', shadow: '0 8px 16px rgba(18, 138, 66, 0.08)' },
  Busy: { bg: 'var(--dk-red-bg, linear-gradient(180deg, #FFF8F8 0%, #FDECEC 100%))', color: 'var(--dk-red, #E11D48)', ring: 'var(--dk-red-ring, rgba(225, 29, 72, 0.16))', shadow: '0 8px 16px rgba(225, 29, 72, 0.06)' },
  Leave: { bg: 'var(--dk-violet-bg, linear-gradient(180deg, #F9F6FF 0%, #EFE7FF 100%))', color: 'var(--dk-violet, #6D28D9)', ring: 'var(--dk-violet-ring, rgba(109, 40, 217, 0.16))', shadow: '0 8px 16px rgba(109, 40, 217, 0.08)' },
  Past: { bg: 'var(--dk-subtle, linear-gradient(180deg, #FFFFFF 0%, #F4F6F9 100%))', color: 'var(--dk-muted, #8B97A8)', ring: 'var(--dk-border, rgba(148, 163, 184, 0.32))' },
  Completed: { bg: 'var(--dk-subtle, linear-gradient(180deg, #FFFFFF 0%, #F4F6F9 100%))', color: 'var(--dk-muted, #8B97A8)', ring: 'var(--dk-border, rgba(148, 163, 184, 0.32))' },
  'Not Applicable': { bg: 'var(--dk-subtle, #F8FAFC)', color: 'var(--dk-muted, #94A3B8)', ring: 'var(--dk-border, rgba(148, 163, 184, 0.2))' },
  Break: { bg: 'var(--dk-amber-bg, linear-gradient(180deg, #FFFBF3 0%, #FEF3D7 100%))', color: 'var(--dk-amber, #B45309)', ring: 'var(--dk-amber-ring, rgba(180, 83, 9, 0.16))' },
  Blocked: { bg: 'var(--dk-subtle, linear-gradient(180deg, #FFFFFF 0%, #F4F6F9 100%))', color: 'var(--dk-text-2, #64748B)', ring: 'var(--dk-border, rgba(148, 163, 184, 0.28))' },
};

const polishedTooltipSlot = {
  tooltip: {
    sx: {
      bgcolor: '#111827',
      color: '#F8FAFC',
      borderRadius: '10px',
      fontSize: '0.75rem',
      fontWeight: 600,
      letterSpacing: '0.01em',
      px: 1.25,
      py: 0.7,
      boxShadow: '0 12px 28px rgba(15, 23, 42, 0.22)',
    },
  },
  arrow: { sx: { color: '#111827' } },
};

const STATUS_STYLE: Record<AvailabilityState, { bg: string; color: string; border: string }> = {
  Available: { bg: 'var(--color-success-soft)', color: 'var(--color-success-text)', border: 'var(--color-success-border)' },
  Busy: { bg: 'var(--color-error-soft)', color: 'var(--color-error-text)', border: 'var(--color-error-border)' },
  Break: { bg: 'var(--color-pending-soft)', color: 'var(--color-pending-text)', border: 'var(--color-pending-border)' },
  Blocked: { bg: 'var(--color-neutral-soft)', color: 'var(--color-text-secondary)', border: 'var(--color-neutral-border)' },
  Leave: { bg: 'var(--color-primary-soft-bg)', color: 'var(--color-primary)', border: 'var(--color-primary-soft-border)' },
  Past: { bg: 'color-mix(in srgb, var(--color-bg-subtle) 88%, #94a3b8)', color: 'var(--color-text-muted)', border: 'var(--color-border-subtle)' },
  Completed: { bg: 'color-mix(in srgb, var(--color-neutral-soft) 80%, #cbd5e1)', color: 'var(--color-text-secondary)', border: 'var(--color-neutral-border)' },
  'Not Applicable': { bg: 'var(--color-bg-subtle)', color: 'var(--color-text-muted)', border: 'var(--color-border-subtle)' },
};

export const RecruiterAvailabilityGrid: React.FC<Props> = ({
  evaluators,
  interviews,
  shifts,
  fromDate,
  toDate,
  showShiftMetadata = true,
  hideEvaluatorNames = false,
  slotIntervalMins = 60,
  includeSunday = false,
  protectPastSlots = false,
  referenceTimezone,
  allowBreakOverrideSelect = false,
  preferProfileSchedule = false,
  enableSlotStatusEdit = false,
  toolbarExtras,
  onSelectAvailableSlot,
  onEditSlot,
  onEditEvaluatorDay,
}) => {
  const { tokens } = useAppTheme();
  const [view, setView] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [displayMonth, setDisplayMonth] = useState(() => new Date());
  const [rowTimeOverrides, setRowTimeOverrides] = useState<RowTimeOverrides>(loadRowTimeOverrides);
  const [timeEditor, setTimeEditor] = useState<{
    anchorEl: HTMLElement;
    overrideKey: string;
    label: string;
    start: string;
    end: string;
  } | null>(null);
  const [timeEditError, setTimeEditError] = useState('');
  const polished = enableSlotStatusEdit;
  const dateAllowed = (key: string) => (!fromDate || key >= fromDate) && (!toDate || key <= toDate);
  useEffect(() => {
    if (fromDate && selectedDate < fromDate) {
      setSelectedDate(fromDate);
      setDisplayMonth(dateAtNoon(fromDate));
    } else if (toDate && selectedDate > toDate) {
      setSelectedDate(toDate);
      setDisplayMonth(dateAtNoon(toDate));
    }
  }, [fromDate, toDate, selectedDate]);
  const weekDays = useMemo(() => {
    const day = dateAtNoon(selectedDate).getDay();
    const monday = addDays(selectedDate, day === 0 ? -6 : 1 - day);
    return Array.from({ length: includeSunday ? 7 : 6 }, (_, index) => addDays(monday, index)).filter(dateAllowed);
  }, [selectedDate, fromDate, toDate, includeSunday]);
  const monthDays = useMemo(() => {
    const year = displayMonth.getFullYear();
    const month = displayMonth.getMonth();
    const first = new Date(year, month, 1);
    const gridStart = new Date(year, month, 1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + index);
      return dateKey(day);
    });
  }, [displayMonth]);

  const evaluatorsWithShifts = useMemo(() => evaluators, [evaluators]);

  const stateFor = (
    evaluator: EvaluatorProfileDto,
    key: string,
    slot: SlotRow
  ): { state: AvailabilityState; detail: string; isPast: boolean; lockedByInterview: boolean } => {
    if (!evaluator.active || evaluator.profileStatus === 'Inactive') {
      return { state: 'Not Applicable', detail: 'Evaluator profile is inactive.', isPast: false, lockedByInterview: false };
    }
    const weekday = DAY_NAMES[dateAtNoon(key).getDay()];
    const shift = getShiftDay(evaluator, shifts, weekday, preferProfileSchedule);
    const zone = shift.timezone;
    const slotStart = slot.start;
    const slotEnd = slot.end;
    const slotStartUtc = zonedTimeToUtc(key, timeOf(slotStart), zone);
    const slotEndUtc = zonedTimeToUtc(key, timeOf(slotEnd), zone);
    const pastZone = protectPastSlots && referenceTimezone ? referenceTimezone : zone;
    const isPast = protectPastSlots && zonedTimeToUtc(key, timeOf(slotStart), pastZone) < Date.now();

    const outsideShift = !shift.enabled || slotStart < minutesOf(shift.start) || slotEnd > minutesOf(shift.end);
    if (outsideShift && !enableSlotStatusEdit) {
      return {
        state: isPast ? 'Past' : 'Not Applicable',
        detail: isPast ? 'Past time slots cannot be edited.' : 'Outside the assigned working schedule.',
        isPast,
        lockedByInterview: false,
      };
    }

    if (isPast) {
      return { state: 'Past', detail: 'Past time slots cannot be edited.', isPast: true, lockedByInterview: false };
    }

    const availability = evaluator.slots || [];
    const recurringInterval = (item: EvaluatorProfileDto['slots'][number]) => {
      const itemZone = item.timezone || zone;
      const anchor = datePartsInZone(item.start, itemZone);
      const slotLocalDate = datePartsInZone(new Date(slotStartUtc).toISOString(), itemZone).date;
      if (DAY_NAMES[dateAtNoon(anchor.date).getDay()] !== DAY_NAMES[dateAtNoon(slotLocalDate).getDay()]) return null;
      const startTime = timeOf(anchor.minute);
      const endParts = datePartsInZone(item.end, itemZone);
      const endDate = endParts.date !== anchor.date && endParts.minute <= anchor.minute ? addDays(slotLocalDate, 1) : slotLocalDate;
      return [zonedTimeToUtc(slotLocalDate, startTime, itemZone), zonedTimeToUtc(endDate, timeOf(endParts.minute), itemZone)] as const;
    };
    const slotMatches = (item: EvaluatorProfileDto['slots'][number]) => {
      const itemZone = item.timezone || zone;
      if (item.recurring === 'weekly') {
        const interval = recurringInterval(item);
        return Boolean(interval && overlap(slotStartUtc, slotEndUtc, interval[0], interval[1]));
      }
      const start = new Date(item.start).getTime();
      const end = new Date(item.end).getTime();
      return overlap(slotStartUtc, slotEndUtc, start, end);
    };
    const openWindows = availability.filter((item) => {
      if (item.slotType !== 'available') return false;
      const itemZone = item.timezone || zone;
      if (item.recurring === 'weekly') return Boolean(recurringInterval(item));
      return datePartsInZone(item.start, itemZone).date === key;
    });
    const openIntervals = openWindows.map((item) => {
      const itemZone = item.timezone || zone;
      if (item.recurring === 'weekly') {
        const interval = recurringInterval(item);
        return interval;
      }
      return [new Date(item.start).getTime(), new Date(item.end).getTime()] as const;
    }).filter((interval): interval is readonly [number, number] => Boolean(interval)).sort((a, b) => a[0] - b[0]);
    let coveredUntil = slotStartUtc;
    for (const [start, end] of openIntervals) {
      if (start > coveredUntil) break;
      if (end > coveredUntil) coveredUntil = end;
      if (coveredUntil >= slotEndUtc) break;
    }
    const fullyInsideOpenWindow = coveredUntil >= slotEndUtc;

    const coversCell = (item: EvaluatorProfileDto['slots'][number]) => {
      if (!(item.reason || '').startsWith('Grid range')) return slotMatches(item);
      const itemZone = item.timezone || zone;
      const start = datePartsInZone(item.start, itemZone);
      const end = datePartsInZone(item.end, itemZone);
      if (start.date !== key) return false;
      return slotStart >= start.minute && slotStart < end.minute;
    };

    const leave = availability.find((item) => ['leave', 'holiday'].includes(item.slotType) && coversCell(item));
    if (leave) {
      return {
        state: 'Leave',
        detail: `${leave.title || 'Leave'}${leave.reason ? `: ${leave.reason}` : ''}.`,
        isPast: false,
        lockedByInterview: false,
      };
    }

    const breakOverride = !enableSlotStatusEdit
      ? availability.find((item) => {
          if (item.slotType !== 'unavailable' || !slotMatches(item)) return false;
          const label = `${item.title || ''} ${item.reason || ''}`.toLowerCase();
          return label.includes('break');
        })
      : undefined;
    if (breakOverride) {
      return {
        state: 'Break',
        detail: 'This period overlaps a configured break.',
        isPast: false,
        lockedByInterview: false,
      };
    }

    const availableOverride = availability.find(
      (item) => item.slotType === 'available' && item.recurring !== 'weekly' && coversCell(item)
    );

    const blocked = availability.find((item) => {
      if (item.slotType !== 'unavailable' || !coversCell(item)) return false;
      const label = `${item.title || ''} ${item.reason || ''}`.toLowerCase();
      return !label.includes('break');
    });
    if (blocked && !availableOverride) {
      return {
        state: 'Busy',
        detail: `${blocked.title || 'Busy'}${blocked.reason ? `: ${blocked.reason}` : ''}.`,
        isPast: false,
        lockedByInterview: false,
      };
    }

    const breakMatch = enableSlotStatusEdit
      ? undefined
      : shift.breaks.find((item) => overlap(slotStart, slotEnd, minutesOf(item.start), minutesOf(item.end)));
    if (breakMatch && !availableOverride) {
      return {
        state: 'Break',
        detail: `${breakMatch.name} break.`,
        isPast: false,
        lockedByInterview: false,
      };
    }
    const reserved = availability.find((item) => item.slotType === 'booked' && slotMatches(item));
    if (reserved) {
      return {
        state: 'Busy',
        detail: `${reserved.title || 'Reserved evaluation slot'}.`,
        isPast: false,
        lockedByInterview: true,
      };
    }

    const booking = interviews.find((item) => {
      if (item.evaluatorId !== evaluator.id || !item.scheduledStart || item.status === 'Cancelled') return false;
      const start = new Date(item.scheduledStart).getTime();
      const end = new Date(item.bufferEnd || item.scheduledEnd || (start + (item.durationMins || 60) * 60_000)).getTime();
      return overlap(slotStartUtc, slotEndUtc, start, end);
    });
    if (booking) {
      const completed = ['Completed', 'Approved', 'Report Generated'].includes(String(booking.status || ''));
      const ongoing = slotStartUtc <= Date.now() && Date.now() < new Date(booking.scheduledEnd || booking.scheduledStart!).getTime();
      if (completed) {
        return {
          state: 'Completed',
          detail: `${booking.candidateName} · ${booking.appliedPosition} · ${booking.status}.`,
          isPast: false,
          lockedByInterview: true,
        };
      }
      return {
        state: 'Busy',
        detail: `${booking.candidateName} · ${booking.appliedPosition} · ${booking.status}${ongoing ? ' (ongoing)' : ''}.`,
        isPast: false,
        lockedByInterview: true,
      };
    }

    if (!enableSlotStatusEdit && openWindows.length && !fullyInsideOpenWindow && !availableOverride) {
      return {
        state: 'Not Applicable',
        detail: `This ${slotIntervalMins}-minute slot is outside the evaluator’s open availability windows.`,
        isPast: false,
        lockedByInterview: false,
      };
    }
    if (!enableSlotStatusEdit && evaluator.availabilityStatus === 'Unavailable' && !availableOverride) {
      return { state: 'Busy', detail: 'Evaluator is marked unavailable.', isPast: false, lockedByInterview: false };
    }
    if (!enableSlotStatusEdit && evaluator.availabilityStatus === 'Busy' && !availableOverride) {
      return { state: 'Busy', detail: 'Evaluator is marked busy.', isPast: false, lockedByInterview: false };
    }
    return {
      state: 'Available',
      detail: availableOverride
        ? `Open window override · ${availableOverride.title || 'Available'}.`
        : `Available for a ${slotIntervalMins}-minute slot.`,
      isPast: false,
      lockedByInterview: false,
    };
  };

  const slotsForDate = (key: string) => {
    const minutes = new Map<number, SlotRow>();
    evaluatorsWithShifts.forEach((evaluator) => {
      const weekday = DAY_NAMES[dateAtNoon(key).getDay()];
      makeSlots(getShiftDay(evaluator, shifts, weekday, preferProfileSchedule), slotIntervalMins)
        .forEach((slot) => minutes.set(slot.start, slot));
    });
    return [...minutes.values()].sort((a, b) => a.start - b.start);
  };

  const navigateDate = (amount: number) => {
    let next = addDays(selectedDate, amount * (view === 'week' ? 7 : 1));
    if (view === 'month') {
      const targetMonth = new Date(displayMonth.getFullYear(), displayMonth.getMonth() + amount, 1);
      const day = Number(selectedDate.slice(-2)) || 1;
      const lastDay = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
      next = dateKey(new Date(targetMonth.getFullYear(), targetMonth.getMonth(), Math.min(day, lastDay), 12));
    }
    if (fromDate && next < fromDate) next = fromDate;
    if (toDate && next > toDate) next = toDate;
    setSelectedDate(next);
    setDisplayMonth(dateAtNoon(next));
  };

  const goToday = () => {
    const today = dateKey(new Date());
    const next = fromDate && today < fromDate ? fromDate : toDate && today > toDate ? toDate : today;
    setSelectedDate(next);
    setDisplayMonth(dateAtNoon(next));
  };

  const displayedDates = view === 'day' ? [selectedDate].filter(dateAllowed) : view === 'week' ? weekDays : [];
  const todayKey = dateKey(new Date());
  const dayOffsetLabel = view !== 'day'
    ? null
    : selectedDate === todayKey
      ? 'Today'
      : selectedDate === addDays(todayKey, 1)
        ? 'Tomorrow'
        : selectedDate === addDays(todayKey, -1)
          ? 'Yesterday'
          : null;
  const heading = view === 'month'
    ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(displayMonth)
    : view === 'week'
      ? weekDays.length ? `${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(dateAtNoon(weekDays[0]))} – ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(dateAtNoon(weekDays[weekDays.length - 1]))}` : 'No dates in selected range'
      : polished
        ? `${dayOffsetLabel ? `${dayOffsetLabel}, ` : ''}${new Intl.DateTimeFormat('en-GB', { weekday: dayOffsetLabel ? undefined : 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(dateAtNoon(selectedDate))}`
        : dayOffsetLabel
          ? `${dayOffsetLabel}, ${new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' }).format(dateAtNoon(selectedDate))}`
          : new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(dateAtNoon(selectedDate));

  const saveTimeEditor = () => {
    if (!timeEditor) return;
    const start = minutesOf(timeEditor.start);
    const end = minutesOf(timeEditor.end);
    if (!timeEditor.start || !timeEditor.end || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
      setTimeEditError('End time must be after start time.');
      return;
    }
    const next = { ...rowTimeOverrides, [timeEditor.overrideKey]: { start, end } };
    try {
      window.localStorage.setItem(TE_ADMIN_ROW_TIME_OVERRIDES_KEY, JSON.stringify(next));
    } catch {
      setTimeEditError('Unable to save this time in browser storage.');
      return;
    }
    setRowTimeOverrides(next);
    setTimeEditor(null);
    setTimeEditError('');
  };

  const renderGrid = (key: string) => {
    const rows = slotsForDate(key);
    return (
      <TableContainer key={key} sx={{ border: polished ? 'none' : '1px solid var(--color-border)', borderRadius: polished ? 0 : '8px', overflow: polished ? 'visible' : 'auto' }}>
        <Table stickyHeader={polished} size="small" sx={{ minWidth: Math.max(600, 220 + evaluatorsWithShifts.length * (polished ? 168 : 150)), borderCollapse: polished ? 'separate' : undefined, borderSpacing: polished ? '0 6px' : undefined }}>
          <TableHead>
            <TableRow sx={{ backgroundColor: polished ? 'var(--dk-surface, #fff)' : 'var(--color-bg-subtle)' }}>
              <TableCell sx={{ fontWeight: 700, position: 'sticky', left: 0, top: polished ? 0 : undefined, backgroundColor: polished ? 'var(--dk-surface, #fff)' : 'var(--color-bg-subtle)', zIndex: polished ? 4 : 2, minWidth: enableSlotStatusEdit ? 188 : 150, color: polished ? 'var(--dk-text-2, #64748B)' : undefined, borderBottom: polished ? '1px solid var(--dk-border, #EEF2F6)' : undefined, fontSize: polished ? '0.75rem' : undefined, letterSpacing: polished ? '0.01em' : undefined, boxShadow: polished ? '0 1px 0 var(--dk-border, #EEF2F6)' : undefined }}>Local time</TableCell>
              {evaluatorsWithShifts.map((evaluator, index) => {
                const shift = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()], preferProfileSchedule);
                const zone = shift.timezone;
                const assignedShift = shifts.find((item) => item.id === evaluator.shiftId || item.id === evaluator.workingShift || item.name === evaluator.shiftName || item.name === evaluator.workingShift);
                return <TableCell key={evaluator.id} align="center" sx={{ minWidth: polished ? 156 : 150, fontWeight: 700, whiteSpace: 'nowrap', position: polished ? 'sticky' : undefined, top: polished ? 0 : undefined, zIndex: polished ? 3 : undefined, backgroundColor: polished ? 'var(--dk-surface, #fff)' : undefined, borderBottom: polished ? '1px solid var(--dk-border, #EEF2F6)' : undefined, color: polished ? 'var(--dk-text, #1E293B)' : undefined, py: polished ? 0.75 : undefined, boxShadow: polished ? '0 1px 0 var(--dk-border, #EEF2F6)' : undefined }}>
                  <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 0.6 }}>
                    {polished && !hideEvaluatorNames && (
                      <Box sx={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', backgroundColor: tokens.primarySoftBg, color: tokens.primary, flex: '0 0 auto', boxShadow: `inset 0 0 0 1px ${tokens.primarySoftBorder}` }}>
                        <PersonOutlinedIcon sx={{ fontSize: 14 }} />
                      </Box>
                    )}
                    {!hideEvaluatorNames && <Typography variant="body2" sx={{ fontWeight: 700, letterSpacing: '-0.01em' }}>{evaluator.name}</Typography>}
                    {enableSlotStatusEdit && onEditEvaluatorDay && (
                      <Tooltip title="Update availability" arrow slotProps={polished ? polishedTooltipSlot : undefined}>
                        <IconButton
                          size="small"
                          aria-label={`Update availability for ${evaluator.name}`}
                          onClick={() => onEditEvaluatorDay({
                            evaluatorId: evaluator.id,
                            evaluatorName: evaluator.name,
                            date: key,
                            timezone: zone,
                            defaultStart: shift.start || '09:30',
                            defaultEnd: shift.end || '18:30',
                          })}
                          sx={{ color: 'var(--color-text-secondary)', p: 0.15, width: 16, height: 16, flex: '0 0 auto' }}
                        >
                          <EditOutlinedIcon sx={{ fontSize: 12 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                  {!enableSlotStatusEdit && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {preferProfileSchedule ? `Profile · ${zone}` : showShiftMetadata
                        ? (assignedShift ? `${assignedShift.name} · ${zone}` : `Profile · ${zone}`)
                        : `Slot ${index + 1}`}
                    </Typography>
                  )}
                </TableCell>;
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={evaluatorsWithShifts.length + 1} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>
                  No {slotIntervalMins}-minute shift slots for this date.
                </TableCell>
              </TableRow>
            ) : rows.map((slot) => {
              const override = enableSlotStatusEdit ? rowTimeOverrides[`${key}|${slot.key}`] : undefined;
              const displaySlot: SlotRow = override ? { ...slot, start: override.start, end: override.end } : slot;
              const rangeLabel = formatSlotRange(displaySlot.start, displaySlot.end);
              const shownRange = polished ? rangeLabel.replace(/\b(AM|PM)\b/g, (part) => part.toLowerCase()) : rangeLabel;
              return (
              <TableRow key={slot.key} hover={!polished} sx={polished ? { '& td': { borderBottom: 'none', transition: 'background-color 160ms ease' }, '&:hover td': { backgroundColor: 'var(--dk-subtle, #F8FAFC)' } } : undefined}>
                <TableCell sx={{ fontWeight: 650, whiteSpace: 'nowrap', position: 'sticky', left: 0, backgroundColor: polished ? 'var(--dk-surface, #fff)' : 'var(--color-bg-card)', zIndex: 1, color: polished ? 'var(--dk-text, #334155)' : undefined, fontSize: polished ? '0.82rem' : undefined, letterSpacing: polished ? '-0.01em' : undefined, 'tr:hover &': polished ? { backgroundColor: 'var(--dk-subtle, #F8FAFC)' } : undefined }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
                    <span>{shownRange}</span>
                    {enableSlotStatusEdit && (
                      <Tooltip title="Edit time slot" arrow slotProps={polished ? polishedTooltipSlot : undefined}>
                        <IconButton
                          size="small"
                          aria-label={`Edit ${rangeLabel}`}
                          onClick={(event) => {
                            setTimeEditError('');
                            setTimeEditor({
                              anchorEl: event.currentTarget,
                              overrideKey: `${key}|${slot.key}`,
                              label: rangeLabel,
                              start: timeOf(displaySlot.start),
                              end: timeOf(displaySlot.end),
                            });
                          }}
                          sx={{ color: 'var(--color-text-secondary)', p: 0.15, width: 16, height: 16 }}
                        >
                          <EditOutlinedIcon sx={{ fontSize: 12 }} />
                        </IconButton>
                      </Tooltip>
                    )}
                  </Box>
                </TableCell>
                {evaluatorsWithShifts.map((evaluator) => {
                  const shift = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()], preferProfileSchedule);
                  const evaluatorSlots = makeSlots(shift, slotIntervalMins);
                  const alignedOriginal = evaluatorSlots.find((item) => item.start === slot.start);
                  const alignedSlot = alignedOriginal ? displaySlot : undefined;
                  const pastZone = protectPastSlots && referenceTimezone ? referenceTimezone : shift.timezone;
                  const unalignedPast = Boolean(enableSlotStatusEdit && protectPastSlots && zonedTimeToUtc(key, timeOf(displaySlot.start), pastZone) < Date.now());
                  const result = alignedSlot
                    ? stateFor(evaluator, key, displaySlot)
                    : enableSlotStatusEdit
                      ? {
                          state: (unalignedPast ? 'Past' : 'Available') as AvailabilityState,
                          detail: unalignedPast ? 'Past time slots cannot be edited.' : `Available for a ${slotIntervalMins}-minute slot.`,
                          isPast: unalignedPast,
                          lockedByInterview: false,
                        }
                      : {
                          state: 'Not Applicable' as const,
                          detail: `No ${slotIntervalMins}-minute slot at this local time.`,
                          isPast: false,
                          lockedByInterview: false,
                        };
                  const slotForSelection = alignedSlot || (enableSlotStatusEdit ? displaySlot : undefined);
                  const style = STATUS_STYLE[result.state];
                  const pill = polished ? (POLISHED_PILL[result.state] || { bg: 'var(--dk-subtle, #F8FAFC)', color: 'var(--dk-text-2, #64748B)', ring: 'rgba(148, 163, 184, 0.2)' }) : null;
                  const selection: AvailabilityGridSelection | null = slotForSelection
                    ? {
                        evaluatorId: evaluator.id,
                        evaluatorName: evaluator.name,
                        date: key,
                        startTime: timeOf(slotForSelection.start),
                        endTime: timeOf(slotForSelection.end),
                        timezone: shift.timezone,
                        startIso: new Date(zonedTimeToUtc(key, timeOf(slotForSelection.start), shift.timezone)).toISOString(),
                        endIso: new Date(zonedTimeToUtc(key, timeOf(slotForSelection.end), shift.timezone)).toISOString(),
                        state: result.state,
                        detail: result.detail,
                        isPast: result.isPast,
                        isBreak: result.state === 'Break',
                      }
                    : null;
                  const canOpenEditor = Boolean(enableSlotStatusEdit) && Boolean(selection) && Boolean(onEditSlot) && !result.isPast && result.state !== 'Past';
                  const canAssign = Boolean(onSelectAvailableSlot)
                    && Boolean(selection)
                    && !result.isPast
                    && !result.lockedByInterview
                    && (result.state === 'Available' || (result.state === 'Break' && allowBreakOverrideSelect));
                  const selectable = canOpenEditor || canAssign;
                  const locked = result.isPast || result.state === 'Past' || result.lockedByInterview || result.state === 'Completed';
                  const tooltip = result.isPast || result.state === 'Past'
                    ? 'Past time slots cannot be edited'
                    : result.lockedByInterview || result.state === 'Completed'
                      ? 'Confirmed or ongoing interviews cannot be edited here'
                      : canOpenEditor
                        ? `${result.state} · ${result.detail} · Click to edit`
                        : `${result.state} · ${result.detail}`;
                  return (
                    <TableCell key={evaluator.id} align="center" sx={{ p: polished ? '5px 6px' : 0.75, backgroundColor: 'transparent' }}>
                      <Tooltip
                        title={polished && (result.state === 'Past' || result.isPast) ? (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                            <LockOutlinedIcon sx={{ fontSize: 13 }} />
                            Past time slots cannot be edited
                          </Box>
                        ) : tooltip}
                        arrow
                        slotProps={polished ? polishedTooltipSlot : undefined}
                      >
                        <Box
                          component={selectable ? 'button' : 'div'}
                          type={selectable ? 'button' : undefined}
                          onClick={selectable && selection ? (event: React.MouseEvent<HTMLButtonElement>) => {
                            if (canOpenEditor) {
                              onEditSlot?.(selection, event.currentTarget);
                              return;
                            }
                            onSelectAvailableSlot?.(selection);
                          } : undefined}
                          aria-label={selectable ? (hideEvaluatorNames
                            ? `Select available slot, ${key}, ${selection!.startTime} to ${selection!.endTime}`
                            : `Edit ${evaluator.name}, ${key}, ${selection!.startTime} to ${selection!.endTime}`) : undefined}
                          sx={{
                            width: '100%',
                            minHeight: polished ? 34 : undefined,
                            px: polished ? 1.25 : 1,
                            py: polished ? 0.7 : 0.75,
                            borderRadius: polished ? '999px' : '8px',
                            border: pill ? 'none' : `1px solid ${style.border}`,
                            background: pill ? pill.bg : style.bg,
                            color: pill ? pill.color : style.color,
                            boxShadow: pill ? `${pill.shadow ? `${pill.shadow}, ` : ''}inset 0 0 0 1px ${pill.ring}` : undefined,
                            fontSize: polished ? '0.78rem' : '0.75rem',
                            fontWeight: 700,
                            letterSpacing: polished ? '0.01em' : undefined,
                            whiteSpace: 'nowrap',
                            fontFamily: 'inherit',
                            opacity: polished ? 1 : locked ? 0.72 : 1,
                            cursor: selectable ? 'pointer' : 'default',
                            transition: 'transform 140ms ease, box-shadow 140ms ease',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.6,
                            '&:hover': selectable ? { transform: 'translateY(-1px)' } : undefined,
                          }}
                        >
                          {(result.state === 'Past' || (locked && result.state !== 'Leave')) && polished && (
                            <Box sx={{ width: 16, height: 16, borderRadius: '50%', display: 'grid', placeItems: 'center', backgroundColor: 'rgba(148, 163, 184, 0.16)' }}>
                              <LockOutlinedIcon sx={{ fontSize: 11 }} />
                            </Box>
                          )}
                          {result.state === 'Leave' && polished && <CalendarTodayOutlinedIcon sx={{ fontSize: 14 }} />}
                          {!polished && locked && enableSlotStatusEdit && <LockOutlinedIcon sx={{ fontSize: 12 }} />}
                          {result.state}
                        </Box>
                      </Tooltip>
                    </TableCell>
                  );
                })}
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  return (
    <Box sx={polished ? { flex: 1, minHeight: 0, width: '100%', display: 'flex' } : undefined}>
      <Paper elevation={0} sx={{ p: polished ? 1.25 : 2, border: polished ? '1px solid var(--dk-border, #E6EDF5)' : '1px solid var(--color-border)', borderRadius: polished ? '14px' : '10px', boxShadow: polished ? '0 8px 24px rgba(15, 23, 42, 0.04)' : undefined, backgroundColor: polished ? 'var(--dk-surface, #fff)' : undefined, ...(polished ? { flex: 1, minHeight: 0, width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' } : {}) }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: polished ? 1 : 1.5, flexShrink: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {polished && (
                <Box sx={{ width: 28, height: 28, borderRadius: '8px', display: 'grid', placeItems: 'center', backgroundColor: tokens.primarySoftBg, color: tokens.primary }}>
                  <GroupsOutlinedIcon sx={{ fontSize: 16 }} />
                </Box>
              )}
              <Typography variant="h6" sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, fontSize: polished ? '0.95rem' : undefined }}>Evaluator Availability</Typography>
            </Box>
            {polished && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
                {([
                  ['Available', '#22C55E'],
                  ['Busy', '#EF4444'],
                  ['Leave', '#8B5CF6'],
                ] as const).map(([status, color]) => (
                  <Box key={status} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.55, color: 'var(--dk-text-2, #475569)', fontSize: '0.75rem', fontWeight: 600 }}>
                    <Box sx={{ width: 7, height: 7, borderRadius: '50%', backgroundColor: color }} />
                    {status}
                  </Box>
                ))}
              </Box>
            )}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
            {toolbarExtras}
            <Button aria-label={view === 'week' ? 'Previous week' : view === 'month' ? 'Previous month' : 'Previous day'} size="small" variant="outlined" onClick={() => navigateDate(-1)} sx={polished ? { minWidth: 30, width: 30, height: 30, borderRadius: '8px', borderColor: 'var(--dk-border, #E2E8F0)', color: 'var(--dk-text-2, #475569)' } : undefined}><ArrowBackIosNewIcon sx={{ fontSize: 12 }} /></Button>
            <Button
              size="small"
              variant="outlined"
              onClick={dayOffsetLabel === 'Yesterday' || dayOffsetLabel === 'Tomorrow' ? undefined : goToday}
              sx={polished ? { borderRadius: '8px', textTransform: 'none', fontWeight: 700, borderColor: 'var(--dk-border, #E2E8F0)', color: 'var(--dk-text, #0F172A)', px: 1.25, height: 30, minWidth: 0 } : undefined}
            >
              {dayOffsetLabel || 'Today'}
            </Button>
            <Button aria-label={view === 'week' ? 'Next week' : view === 'month' ? 'Next month' : 'Next day'} size="small" variant="outlined" onClick={() => navigateDate(1)} sx={polished ? { minWidth: 30, width: 30, height: 30, borderRadius: '8px', borderColor: 'var(--dk-border, #E2E8F0)', color: 'var(--dk-text-2, #475569)' } : undefined}><ArrowForwardIosIcon sx={{ fontSize: 12 }} /></Button>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, px: polished ? 0.25 : 0 }}>
              {polished && <CalendarTodayOutlinedIcon sx={{ fontSize: 15, color: 'var(--dk-text-2, #64748B)' }} />}
              <Typography variant="subtitle1" sx={{ fontWeight: 700, textAlign: 'center', fontSize: polished ? '0.84rem' : undefined, whiteSpace: 'nowrap' }}>{heading}</Typography>
            </Box>
            {polished ? (
              <Box sx={{ display: 'inline-flex', p: '3px', borderRadius: '9px', backgroundColor: 'var(--dk-subtle, #F1F5F9)' }}>
                {(['day', 'week', 'month'] as ViewMode[]).map((mode) => (
                  <Button
                    key={mode}
                    size="small"
                    onClick={() => setView(mode)}
                    sx={{
                      textTransform: 'capitalize',
                      minWidth: 52,
                      height: 26,
                      px: 1,
                      borderRadius: '7px',
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      color: view === mode ? '#fff' : 'var(--dk-text-2, #64748B)',
                      backgroundColor: view === mode ? `var(--dk-solid, ${tokens.primary})` : 'transparent',
                      boxShadow: 'none',
                      '&:hover': { backgroundColor: view === mode ? tokens.primaryDark : 'var(--dk-hover, rgba(255,255,255,0.7))' },
                    }}
                  >
                    {mode}
                  </Button>
                ))}
              </Box>
            ) : (['day', 'week', 'month'] as ViewMode[]).map((mode) => <Button key={mode} size="small" variant={view === mode ? 'contained' : 'outlined'} onClick={() => setView(mode)} sx={{ textTransform: 'capitalize' }}>{mode}</Button>)}
          </Box>
        </Box>

        {!polished && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
          {([
                'Available',
                'Busy',
                'Leave',
                'Completed',
                ...(protectPastSlots ? (['Past'] as AvailabilityState[]) : []),
                'Not Applicable',
              ] as AvailabilityState[]).map((status) => (
            <Chip
              key={status}
              size="small"
              label={status}
              sx={{
                backgroundColor: STATUS_STYLE[status].bg,
                color: STATUS_STYLE[status].color,
                border: `1px solid ${STATUS_STYLE[status].border}`,
                fontWeight: 600,
              }}
            />
          ))}
        </Box>}

        {evaluatorsWithShifts.length === 0 ? <Box sx={{ py: 5, textAlign: 'center', color: 'var(--color-text-secondary)' }}>No evaluator availability records are available.</Box> : view === 'month' ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(90px, 1fr))', overflowX: 'auto', borderTop: '1px solid var(--color-border)', borderLeft: '1px solid var(--color-border)' }}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <Box key={day} sx={{ p: 1, fontWeight: 700, textAlign: 'center', backgroundColor: 'var(--color-bg-subtle)', borderRight: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)' }}>{day}</Box>)}
            {monthDays.map((key) => {
              const inMonth = dateAtNoon(key).getMonth() === displayMonth.getMonth();
              const enabled = inMonth && dateAllowed(key);
              const available = enabled ? slotsForDate(key).reduce((sum, slot) => sum + evaluatorsWithShifts.filter((evaluator) => stateFor(evaluator, key, slot).state === 'Available').length, 0) : 0;
              const busy = enabled ? slotsForDate(key).reduce((sum, slot) => sum + evaluatorsWithShifts.filter((evaluator) => stateFor(evaluator, key, slot).state === 'Busy').length, 0) : 0;
              return <Button key={key} disabled={!enabled} onClick={() => { setSelectedDate(key); setView('day'); }} sx={{ minHeight: 92, p: 1, display: 'block', textAlign: 'left', verticalAlign: 'top', borderRadius: 0, borderRight: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)', color: inMonth ? 'var(--color-text-primary)' : 'var(--color-text-muted)', backgroundColor: key === selectedDate ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-card)', opacity: enabled ? 1 : 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{dateAtNoon(key).getDate()}</Typography>
                {enabled && <Typography variant="caption" sx={{ display: 'block', mt: 0.75, color: tokens.successText }}>{available} available</Typography>}
                {enabled && busy > 0 && <Typography variant="caption" sx={{ display: 'block', color: tokens.errorText }}>{busy} busy</Typography>}
              </Button>;
            })}
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: polished ? 1 : 2, flex: polished ? 1 : undefined, minHeight: polished ? 0 : undefined, overflow: polished ? 'auto' : undefined, ...(polished ? { '&::-webkit-scrollbar': { width: 8, height: 8 }, '&::-webkit-scrollbar-thumb': { backgroundColor: 'var(--dk-thumb, #D5DEE9)', borderRadius: 99 }, '&::-webkit-scrollbar-track': { backgroundColor: 'var(--dk-subtle, #F4F7FB)', borderRadius: 99 } } : {}) }}>
            {displayedDates.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>No dates in the selected range.</Typography> : displayedDates.map((key) => (
              <Box key={key}>
                {view === 'week' && <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(dateAtNoon(key))}</Typography>}
                {renderGrid(key)}
              </Box>
            ))}
          </Box>
        )}
      </Paper>

      <Popover
        open={Boolean(timeEditor)}
        anchorEl={timeEditor?.anchorEl || null}
        onClose={() => {
          setTimeEditor(null);
          setTimeEditError('');
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              width: 340,
              p: 2,
              borderRadius: '18px',
              border: '1px solid var(--color-border-subtle)',
              boxShadow: '0 16px 40px rgba(15, 23, 42, 0.12)',
              backgroundColor: 'var(--color-bg-card)',
            },
          },
        }}
      >
        {timeEditor && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.75 }}>
              <AccessTimeOutlinedIcon sx={{ fontSize: 20, color: 'var(--color-primary)' }} />
              <Typography sx={{ fontWeight: 700, fontSize: '1rem', flex: 1 }}>
                Edit time slot
              </Typography>
              <IconButton
                size="small"
                aria-label="Close"
                onClick={() => {
                  setTimeEditor(null);
                  setTimeEditError('');
                }}
                sx={{ color: 'var(--color-text-secondary)' }}
              >
                <CloseIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.75, color: 'var(--color-text-secondary)' }}>
              <AccessTimeOutlinedIcon sx={{ fontSize: 16 }} />
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {timeEditor.label.replace(/\b(AM|PM)\b/g, (part) => part.toLowerCase())}
              </Typography>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
              {([
                { key: 'start' as const, label: 'Start', icon: <PlayArrowRoundedIcon sx={{ fontSize: 16 }} /> },
                { key: 'end' as const, label: 'End', icon: <FlagOutlinedIcon sx={{ fontSize: 15 }} /> },
              ]).map((field) => (
                <Box key={field.key}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.6, color: 'var(--color-text-secondary)' }}>
                    {field.icon}
                    <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: 0.1 }}>
                      {field.label}
                    </Typography>
                  </Box>
                  <TextField
                    type="time"
                    size="small"
                    fullWidth
                    value={timeEditor[field.key]}
                    onChange={(event) => {
                      setTimeEditError('');
                      setTimeEditor({ ...timeEditor, [field.key]: event.target.value });
                    }}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        borderRadius: '14px',
                        backgroundColor: 'var(--color-bg-card)',
                      },
                      '& .MuiOutlinedInput-notchedOutline': {
                        borderColor: 'var(--color-primary)',
                        borderWidth: '1.5px',
                      },
                      '& .MuiOutlinedInput-root:hover .MuiOutlinedInput-notchedOutline': {
                        borderColor: 'var(--color-primary)',
                      },
                      '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': {
                        borderColor: 'var(--color-primary)',
                        borderWidth: '1.5px',
                      },
                      '& input': { fontWeight: 600, fontSize: '0.95rem', py: 1.05 },
                    }}
                  />
                </Box>
              ))}
            </Box>
            {timeEditError && (
              <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                {timeEditError}
              </Typography>
            )}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5, mt: 2 }}>
              <Button
                size="small"
                onClick={() => {
                  setTimeEditor(null);
                  setTimeEditError('');
                }}
                sx={{ textTransform: 'none', fontWeight: 600, color: 'var(--color-text-secondary)', borderRadius: '10px', px: 1.5 }}
              >
                Cancel
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<SaveIcon sx={{ fontSize: 16 }} />}
                onClick={saveTimeEditor}
                sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none', borderRadius: '12px', px: 1.75, minWidth: 88 }}
              >
                Save
              </Button>
            </Box>
          </Box>
        )}
      </Popover>
    </Box>
  );
};

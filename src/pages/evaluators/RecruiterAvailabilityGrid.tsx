import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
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
  /** Slot grid step in minutes (independent of interview duration). Default 60. */
  slotIntervalMins?: number;
  /** Include Sunday columns in week view. */
  includeSunday?: boolean;
  /** Disable selection and mute slots whose start is already in the past (evaluator TZ). */
  protectPastSlots?: boolean;
  /** Allow clicking Break cells (TE Admin may override with confirmation). */
  allowBreakOverrideSelect?: boolean;
  /** Prefer each evaluator's weeklyAvailability / breakTimes over Shift Master hours. */
  preferProfileSchedule?: boolean;
  /** TE Admin: open compact inline editor for a slot. */
  enableSlotStatusEdit?: boolean;
  toolbarExtras?: React.ReactNode;
  onSelectAvailableSlot?: (slot: AvailabilityGridSelection) => void;
  onEditSlot?: (slot: AvailabilityGridSelection, anchorEl: HTMLElement) => void;
}
interface SlotRow { start: number; end: number; key: string }
interface ShiftDay { start: string; end: string; timezone: string; enabled: boolean; breaks: Array<{ name: string; start: string; end: string }> }

const DAY_NAMES: ShiftDayName[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateAtNoon = (key: string) => new Date(`${key}T12:00:00`);
const addDays = (key: string, count: number) => { const date = dateAtNoon(key); date.setDate(date.getDate() + count); return dateKey(date); };
const minutesOf = (time: string) => { const [hours, minutes] = (time || '00:00').split(':').map(Number); return hours * 60 + minutes; };
const timeOf = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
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
    return getProfileShiftDay(evaluator, weekday);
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
  slotIntervalMins = 60,
  includeSunday = false,
  protectPastSlots = false,
  allowBreakOverrideSelect = false,
  preferProfileSchedule = false,
  enableSlotStatusEdit = false,
  toolbarExtras,
  onSelectAvailableSlot,
  onEditSlot,
}) => {
  const { tokens } = useAppTheme();
  const [view, setView] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const [displayMonth, setDisplayMonth] = useState(() => new Date());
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
    const isPast = protectPastSlots && slotStartUtc < Date.now();

    if (!shift.enabled || slotStart < minutesOf(shift.start) || slotEnd > minutesOf(shift.end)) {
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

    const leave = availability.find((item) => ['leave', 'holiday'].includes(item.slotType) && slotMatches(item));
    if (leave) {
      return {
        state: 'Leave',
        detail: `${leave.title || 'Leave'}${leave.reason ? `: ${leave.reason}` : ''}.`,
        isPast: false,
        lockedByInterview: false,
      };
    }

    const breakOverride = availability.find((item) => {
      if (item.slotType !== 'unavailable' || !slotMatches(item)) return false;
      const label = `${item.title || ''} ${item.reason || ''}`.toLowerCase();
      return label.includes('break');
    });
    if (breakOverride) {
      return {
        state: 'Break',
        detail: `${breakOverride.title || 'Break'}${breakOverride.reason ? `: ${breakOverride.reason}` : ''}.`,
        isPast: false,
        lockedByInterview: false,
      };
    }

    const availableOverride = availability.find(
      (item) => item.slotType === 'available' && item.recurring !== 'weekly' && slotMatches(item)
    );

    const breakMatch = shift.breaks.find((item) => overlap(slotStart, slotEnd, minutesOf(item.start), minutesOf(item.end)));
    if (breakMatch && !availableOverride) {
      return {
        state: 'Break',
        detail: `${breakMatch.name}: ${breakMatch.start}–${breakMatch.end} (${zone}).`,
        isPast: false,
        lockedByInterview: false,
      };
    }

    const blocked = availability.find((item) => {
      if (item.slotType !== 'unavailable' || !slotMatches(item)) return false;
      const label = `${item.title || ''} ${item.reason || ''}`.toLowerCase();
      return !label.includes('break');
    });
    if (blocked) {
      return {
        state: 'Busy',
        detail: `${blocked.title || 'Unavailable'}${blocked.reason ? `: ${blocked.reason}` : ''}.`,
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

    if (openWindows.length && !fullyInsideOpenWindow && !availableOverride) {
      return {
        state: 'Not Applicable',
        detail: `This ${slotIntervalMins}-minute slot is outside the evaluator’s open availability windows.`,
        isPast: false,
        lockedByInterview: false,
      };
    }
    if (evaluator.availabilityStatus === 'Unavailable' && !availableOverride) {
      return { state: 'Busy', detail: 'Evaluator is marked unavailable.', isPast: false, lockedByInterview: false };
    }
    if (evaluator.availabilityStatus === 'Busy' && !availableOverride) {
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
  const heading = view === 'month'
    ? new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(displayMonth)
    : view === 'week'
      ? weekDays.length ? `${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(dateAtNoon(weekDays[0]))} – ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(dateAtNoon(weekDays[weekDays.length - 1]))}` : 'No dates in selected range'
      : new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(dateAtNoon(selectedDate));

  const renderGrid = (key: string) => {
    const rows = slotsForDate(key);
    return (
      <TableContainer key={key} sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: Math.max(600, 190 + evaluatorsWithShifts.length * 150) }}>
          <TableHead>
            <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
              <TableCell sx={{ fontWeight: 700, position: 'sticky', left: 0, backgroundColor: 'var(--color-bg-subtle)', zIndex: 2, minWidth: 150 }}>Local time</TableCell>
              {evaluatorsWithShifts.map((evaluator, index) => {
                const zone = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()], preferProfileSchedule).timezone;
                const assignedShift = shifts.find((shift) => shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.shiftName || shift.name === evaluator.workingShift);
                return <TableCell key={evaluator.id} align="center" sx={{ minWidth: 150, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{evaluator.name}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {preferProfileSchedule ? `Profile · ${zone}` : showShiftMetadata
                      ? (assignedShift ? `${assignedShift.name} · ${zone}` : `Profile · ${zone}`)
                      : `Slot ${index + 1}`}
                  </Typography>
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
            ) : rows.map((slot) => (
              <TableRow key={slot.key} hover>
                <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap', position: 'sticky', left: 0, backgroundColor: 'var(--color-bg-card)', zIndex: 1 }}>
                  {`${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(slot.start / 60), slot.start % 60)))} – ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(slot.end / 60), slot.end % 60)))}`}
                </TableCell>
                {evaluatorsWithShifts.map((evaluator) => {
                  const shift = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()], preferProfileSchedule);
                  const evaluatorSlots = makeSlots(shift, slotIntervalMins);
                  const alignedSlot = evaluatorSlots.find((item) => item.start === slot.start);
                  const result = alignedSlot
                    ? stateFor(evaluator, key, alignedSlot)
                    : {
                        state: 'Not Applicable' as const,
                        detail: `No ${slotIntervalMins}-minute slot at this local time.`,
                        isPast: false,
                        lockedByInterview: false,
                      };
                  const style = STATUS_STYLE[result.state];
                  const selection: AvailabilityGridSelection | null = alignedSlot
                    ? {
                        evaluatorId: evaluator.id,
                        evaluatorName: evaluator.name,
                        date: key,
                        startTime: timeOf(alignedSlot.start),
                        endTime: timeOf(alignedSlot.end),
                        timezone: shift.timezone,
                        startIso: new Date(zonedTimeToUtc(key, timeOf(alignedSlot.start), shift.timezone)).toISOString(),
                        endIso: new Date(zonedTimeToUtc(key, timeOf(alignedSlot.end), shift.timezone)).toISOString(),
                        state: result.state,
                        detail: result.detail,
                        isPast: result.isPast,
                        isBreak: result.state === 'Break',
                      }
                    : null;
                  const canOpenEditor = Boolean(enableSlotStatusEdit) && Boolean(selection) && Boolean(onEditSlot);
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
                    <TableCell key={evaluator.id} align="center" sx={{ p: 0.75 }}>
                      <Tooltip title={tooltip} arrow>
                        <Box
                          component={selectable ? 'button' : 'div'}
                          type={selectable ? 'button' : undefined}
                          onClick={selectable && selection ? (event) => {
                            if (canOpenEditor) {
                              onEditSlot?.(selection, event.currentTarget);
                              return;
                            }
                            onSelectAvailableSlot?.(selection);
                          } : undefined}
                          aria-label={selectable ? `Edit ${evaluator.name}, ${key}, ${selection!.startTime} to ${selection!.endTime}` : undefined}
                          sx={{
                            width: '100%',
                            px: 1,
                            py: 0.75,
                            borderRadius: '8px',
                            border: `1px solid ${style.border}`,
                            backgroundColor: style.bg,
                            color: style.color,
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                            fontFamily: 'inherit',
                            opacity: locked ? 0.72 : 1,
                            cursor: selectable ? 'pointer' : 'default',
                            transition: 'filter 120ms ease',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.4,
                            '&:hover': selectable ? { filter: 'brightness(0.96)' } : undefined,
                          }}
                        >
                          {locked && enableSlotStatusEdit && <LockOutlinedIcon sx={{ fontSize: 12 }} />}
                          {result.state}
                        </Box>
                      </Tooltip>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  return (
    <Box>
      <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>Evaluator Availability</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            {toolbarExtras}
            <Button aria-label={view === 'week' ? 'Previous week' : view === 'month' ? 'Previous month' : 'Previous day'} size="small" variant="outlined" onClick={() => navigateDate(-1)}><ArrowBackIosNewIcon fontSize="inherit" /></Button>
            <Button size="small" variant="outlined" onClick={goToday}>Today</Button>
            <Button aria-label={view === 'week' ? 'Next week' : view === 'month' ? 'Next month' : 'Next day'} size="small" variant="outlined" onClick={() => navigateDate(1)}><ArrowForwardIosIcon fontSize="inherit" /></Button>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, minWidth: { sm: 180 }, textAlign: 'center' }}>{heading}</Typography>
            {(['day', 'week', 'month'] as ViewMode[]).map((mode) => <Button key={mode} size="small" variant={view === mode ? 'contained' : 'outlined'} onClick={() => setView(mode)} sx={{ textTransform: 'capitalize' }}>{mode}</Button>)}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
          {([
            'Available',
            'Busy',
            'Break',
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
        </Box>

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
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {displayedDates.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>No dates in the selected range.</Typography> : displayedDates.map((key) => (
              <Box key={key}>
                {view === 'week' && <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(dateAtNoon(key))}</Typography>}
                {renderGrid(key)}
              </Box>
            ))}
          </Box>
        )}
      </Paper>

    </Box>
  );
};

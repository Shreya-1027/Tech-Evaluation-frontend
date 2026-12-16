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
import { useAppTheme } from '../../context/ThemeContext';
import { EvaluatorProfileDto, InterviewDto, ShiftDayName, ShiftMasterRecord } from '../../types';

type ViewMode = 'day' | 'week' | 'month';
type AvailabilityState = 'Available' | 'Busy' | 'Break' | 'Blocked' | 'Leave' | 'Not Applicable';
interface Props {
  evaluators: EvaluatorProfileDto[];
  interviews: InterviewDto[];
  shifts: ShiftMasterRecord[];
  fromDate: string;
  toDate: string;
  showShiftMetadata?: boolean;
  onSelectAvailableSlot?: (slot: { evaluatorId: string; evaluatorName: string; date: string; startTime: string; endTime: string; timezone: string; startIso: string; endIso: string }) => void;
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

function getShiftDay(evaluator: EvaluatorProfileDto, shifts: ShiftMasterRecord[], weekday: ShiftDayName): ShiftDay {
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
  const weekly = evaluator.weeklyAvailability.find((day) => day.dayOfWeek === weekday);
  const legacyBreaks = evaluator.breakTimes.map((item) => ({ name: item.label || 'Break', start: item.startTime, end: item.endTime }));
  return {
    start: weekly?.startTime || evaluator.workingHoursStart || '09:30',
    end: weekly?.endTime || evaluator.workingHoursEnd || '18:30',
    timezone: weekly?.timezone || evaluator.timezone || 'UTC',
    enabled: weekly?.isAvailable ?? evaluator.workingDays.includes(weekday),
    breaks: legacyBreaks,
  };
}

function makeSlots(shift: ShiftDay): SlotRow[] {
  const start = minutesOf(shift.start);
  const end = minutesOf(shift.end);
  const slots: SlotRow[] = [];
  for (let minute = start; minute + 60 <= end; minute += 60) {
    slots.push({ start: minute, end: minute + 60, key: `${minute}` });
  }
  return slots;
}

const STATUS_STYLE: Record<AvailabilityState, { bg: string; color: string; border: string }> = {
  Available: { bg: 'var(--color-success-soft)', color: 'var(--color-success-text)', border: 'var(--color-success-border)' },
  Busy: { bg: 'var(--color-error-soft)', color: 'var(--color-error-text)', border: 'var(--color-error-border)' },
  Break: { bg: 'var(--color-pending-soft)', color: 'var(--color-pending-text)', border: 'var(--color-pending-border)' },
  Blocked: { bg: 'var(--color-neutral-soft)', color: 'var(--color-text-secondary)', border: 'var(--color-neutral-border)' },
  Leave: { bg: 'var(--color-primary-soft-bg)', color: 'var(--color-primary)', border: 'var(--color-primary-soft-border)' },
  'Not Applicable': { bg: 'var(--color-bg-subtle)', color: 'var(--color-text-muted)', border: 'var(--color-border-subtle)' },
};

export const RecruiterAvailabilityGrid: React.FC<Props> = ({ evaluators, interviews, shifts, fromDate, toDate, showShiftMetadata = true, onSelectAvailableSlot }) => {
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
    return Array.from({ length: 6 }, (_, index) => addDays(monday, index)).filter(dateAllowed);
  }, [selectedDate, fromDate, toDate]);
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

  const stateFor = (evaluator: EvaluatorProfileDto, key: string, slot: SlotRow): { state: AvailabilityState; detail: string } => {
    if (!evaluator.active || evaluator.profileStatus === 'Inactive') return { state: 'Not Applicable', detail: 'Evaluator profile is inactive.' };
    const weekday = DAY_NAMES[dateAtNoon(key).getDay()];
    const shift = getShiftDay(evaluator, shifts, weekday);
    const zone = shift.timezone;
    const slotStart = slot.start;
    const slotEnd = slot.end;
    if (!shift.enabled || slotStart < minutesOf(shift.start) || slotEnd > minutesOf(shift.end)) return { state: 'Not Applicable', detail: 'Outside the assigned working schedule.' };

    const breakMatch = shift.breaks.find((item) => overlap(slotStart, slotEnd, minutesOf(item.start), minutesOf(item.end)));
    if (breakMatch) return { state: 'Break', detail: `${breakMatch.name}: ${breakMatch.start}–${breakMatch.end} (${zone}).` };

    const slotStartUtc = zonedTimeToUtc(key, timeOf(slotStart), zone);
    const slotEndUtc = zonedTimeToUtc(key, timeOf(slotEnd), zone);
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
    if (leave) return { state: 'Leave', detail: `${leave.title || 'Leave'}${leave.reason ? `: ${leave.reason}` : ''}.` };
    const blocked = availability.find((item) => item.slotType === 'unavailable' && slotMatches(item));
    if (blocked) return { state: 'Busy', detail: `${blocked.title || 'Unavailable'}${blocked.reason ? `: ${blocked.reason}` : ''}.` };
    const reserved = availability.find((item) => item.slotType === 'booked' && slotMatches(item));
    if (reserved) return { state: 'Busy', detail: `${reserved.title || 'Reserved evaluation slot'}.` };

    const booking = interviews.find((item) => {
      if (item.evaluatorId !== evaluator.id || !item.scheduledStart || item.status === 'Cancelled') return false;
      const start = new Date(item.scheduledStart).getTime();
      const end = new Date(item.bufferEnd || item.scheduledEnd || (start + (item.durationMins || 60) * 60_000)).getTime();
      return overlap(slotStartUtc, slotEndUtc, start, end);
    });
    if (booking) return { state: 'Busy', detail: `${booking.candidateName} · ${booking.appliedPosition} · ${booking.status}.` };

    if (openWindows.length && !fullyInsideOpenWindow) {
      return { state: 'Not Applicable', detail: 'This full hour is outside the evaluator’s open availability windows.' };
    }
    if (evaluator.availabilityStatus === 'Unavailable') {
      return { state: 'Busy', detail: 'Evaluator is marked unavailable.' };
    }
    if (evaluator.availabilityStatus === 'Busy') return { state: 'Busy', detail: 'Evaluator is marked busy.' };
    return { state: 'Available', detail: 'Available for the full one-hour slot.' };
  };

  const slotsForDate = (key: string) => {
    const minutes = new Map<number, SlotRow>();
    evaluatorsWithShifts.forEach((evaluator) => {
      const weekday = DAY_NAMES[dateAtNoon(key).getDay()];
      makeSlots(getShiftDay(evaluator, shifts, weekday)).forEach((slot) => minutes.set(slot.start, slot));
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
  const timezones = [...new Set(evaluatorsWithShifts.map((evaluator) => {
    const shift = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(selectedDate).getDay()]);
    return shift.timezone;
  }))];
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
                const zone = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()]).timezone;
                const assignedShift = shifts.find((shift) => shift.id === evaluator.shiftId || shift.id === evaluator.workingShift || shift.name === evaluator.shiftName || shift.name === evaluator.workingShift);
                return <TableCell key={evaluator.id} align="center" sx={{ minWidth: 150, fontWeight: 700, whiteSpace: 'nowrap' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>Slot {index + 1}</Typography>
                  {showShiftMetadata && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'normal' }}>
                      {assignedShift ? `${assignedShift.name} (${assignedShift.code}) · ${assignedShift.market} · ${zone}${assignedShift.active ? '' : ' · Inactive'}` : `Profile schedule · ${zone}`}
                    </Typography>
                  )}
                </TableCell>;
              })}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 ? <TableRow><TableCell colSpan={evaluatorsWithShifts.length + 1} align="center" sx={{ py: 3, color: 'var(--color-text-secondary)' }}>No full one-hour shift slots for this date.</TableCell></TableRow> : rows.map((slot) => (
              <TableRow key={slot.key} hover>
                <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap', position: 'sticky', left: 0, backgroundColor: 'var(--color-bg-card)', zIndex: 1 }}>
                  {`${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(slot.start / 60), slot.start % 60)))} – ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, Math.floor(slot.end / 60), slot.end % 60)))}`}
                </TableCell>
                {evaluatorsWithShifts.map((evaluator) => {
                  const evaluatorSlots = makeSlots(getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()]));
                  const alignedSlot = evaluatorSlots.find((item) => item.start === slot.start);
                  const result = alignedSlot ? stateFor(evaluator, key, alignedSlot) : { state: 'Not Applicable' as const, detail: 'This evaluator has no full one-hour slot at this local time.' };
                  const style = STATUS_STYLE[result.state];
                  const shift = getShiftDay(evaluator, shifts, DAY_NAMES[dateAtNoon(key).getDay()]);
                  const selectable = result.state === 'Available' && Boolean(onSelectAvailableSlot) && Boolean(alignedSlot);
                  return <TableCell key={evaluator.id} align="center" sx={{ p: 0.75 }}>
                    <Tooltip title={`${result.state} · ${result.detail}`} arrow>
                      <Box
                        component={selectable ? 'button' : 'div'}
                        type={selectable ? 'button' : undefined}
                        onClick={selectable && alignedSlot ? () => onSelectAvailableSlot?.({
                          evaluatorId: evaluator.id,
                          evaluatorName: evaluator.name,
                          date: key,
                          startTime: timeOf(alignedSlot.start),
                          endTime: timeOf(alignedSlot.end),
                          timezone: shift.timezone,
                          startIso: new Date(zonedTimeToUtc(key, timeOf(alignedSlot.start), shift.timezone)).toISOString(),
                          endIso: new Date(zonedTimeToUtc(key, timeOf(alignedSlot.end), shift.timezone)).toISOString(),
                        }) : undefined}
                        aria-label={selectable ? `Select ${evaluator.name}, ${key}, ${timeOf(alignedSlot!.start)} to ${timeOf(alignedSlot!.end)} ${shift.timezone}` : undefined}
                        sx={{ width: '100%', px: 1, py: 0.75, borderRadius: '8px', border: `1px solid ${style.border}`, backgroundColor: style.bg, color: style.color, fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap', fontFamily: 'inherit', cursor: selectable ? 'pointer' : 'default', '&:hover': selectable ? { filter: 'brightness(0.96)' } : undefined }}
                      >
                        {result.state}
                      </Box>
                    </Tooltip>
                  </TableCell>;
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
            <Typography variant="caption" color="text.secondary">One-hour slots · Times shown in each evaluator’s shift time zone{timezones.length ? ` · ${timezones.join(', ')}` : ''}</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Button aria-label={view === 'week' ? 'Previous week' : view === 'month' ? 'Previous month' : 'Previous day'} size="small" variant="outlined" onClick={() => navigateDate(-1)}><ArrowBackIosNewIcon fontSize="inherit" /></Button>
            <Button size="small" variant="outlined" onClick={goToday}>Today</Button>
            <Button aria-label={view === 'week' ? 'Next week' : view === 'month' ? 'Next month' : 'Next day'} size="small" variant="outlined" onClick={() => navigateDate(1)}><ArrowForwardIosIcon fontSize="inherit" /></Button>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, minWidth: { sm: 180 }, textAlign: 'center' }}>{heading}</Typography>
            {(['day', 'week', 'month'] as ViewMode[]).map((mode) => <Button key={mode} size="small" variant={view === mode ? 'contained' : 'outlined'} onClick={() => setView(mode)} sx={{ textTransform: 'capitalize' }}>{mode}</Button>)}
          </Box>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
          {(['Available', 'Busy', 'Break', 'Leave', 'Not Applicable'] as AvailabilityState[]).map((status) => (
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

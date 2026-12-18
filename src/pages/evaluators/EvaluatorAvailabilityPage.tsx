import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClientName } from '../../components/ClientName';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  Divider,
  IconButton,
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
import AutorenewIcon from '@mui/icons-material/Autorenew';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import HowToRegOutlinedIcon from '@mui/icons-material/HowToRegOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { EvaluatorAvailabilityStatus, EvaluatorProfileDto, InterviewDto, ShiftDayName, UserRole, WeeklyAvailabilityDto } from '../../types';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { useShiftMasterStore } from '../../services/shiftMasterStorage';
import { RecruiterAvailabilityGrid } from './RecruiterAvailabilityGrid';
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

function zonedWallTimeToIso(date: string, time: string, timezone: string) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(guess));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value || 0);
    const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    guess += desired - represented;
  }
  return new Date(guess).toISOString();
}

const ALL_DAYS: ShiftDayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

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
  const navigate = useNavigate();
  const [shiftMaster] = useShiftMasterStore();

  const isAdmin = currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isTechEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const selfEvaluatorId = isTechEvaluatorAdmin
    ? (evaluatorId || currentUser?.evaluatorId || (currentUser?.id === 'USR-03' ? 'EV-ADMIN' : null))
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
  const [selectedRecruiterShiftId, setSelectedRecruiterShiftId] = useState('');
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
  const [slotIntervalMins, setSlotIntervalMins] = useState(60);
  const [interviewDurationMins, setInterviewDurationMins] = useState(60);
  const [slotEditor, setSlotEditor] = useState<{
    selection: AvailabilityGridSelection;
    anchorEl: HTMLElement;
  } | null>(null);
  const loadAll = useCallback(async () => {
    try {
      const [evRes, intRes] = await Promise.all([evaluatorsApi.list(), interviewsApi.list()]);
      setEvaluators(evRes.evaluators);
      setInterviews(intRes.interviews);
      if (evRes.evaluators.length > 0) {
        const targetId =
          (!isAdmin && evaluatorId) ||
          (selectedEvaluatorId && evRes.evaluators.some((e) => e.id === selectedEvaluatorId)
            ? selectedEvaluatorId
            : searchParams.get('evaluatorId') || evRes.evaluators[0].id);
        setSelectedEvaluatorId(targetId);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load availability', 'error');
    }
  }, [evaluatorId, isAdmin, searchParams, selectedEvaluatorId, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useTeAdminAccountSync(() => {
    void loadAll();
  }, isTechEvaluatorAdmin);

  const activeEvaluator = useMemo(
    () => evaluators.find((e) => e.id === selectedEvaluatorId) || evaluators[0] || null,
    [evaluators, selectedEvaluatorId]
  );

  const recruiterShifts = useMemo(() => {
    const validTime = (value: string | undefined) => Boolean(value && /^([01]\d|2[0-3]):[0-5]\d$/.test(value));
    const records: typeof shiftMaster = [];
    for (const evaluator of evaluators) {
      const shiftName = evaluator.shiftName || evaluator.workingShift;
      const shiftId = evaluator.shiftId || shiftName;
      if (!shiftName || !shiftId) continue;
      const assignedMasterShift = shiftMaster.find((shift) => shift.id === evaluator.shiftId
        || shift.id === evaluator.workingShift || shift.name === evaluator.shiftName || shift.name === evaluator.workingShift);
      if (assignedMasterShift) {
        if (!records.some((shift) => shift.id === assignedMasterShift.id)) records.push(assignedMasterShift);
        continue;
      }
      if (records.some((shift) => shift.id === shiftId)) continue;

      const hasProfileHours = validTime(evaluator.workingHoursStart) && validTime(evaluator.workingHoursEnd)
        && evaluator.workingDays.length > 0;
      const days = Object.fromEntries(ALL_DAYS.map((day) => {
        const configured = evaluator.dayTimings?.[day];
        const start = configured?.start || (hasProfileHours ? evaluator.workingHoursStart : '');
        const end = configured?.end || (hasProfileHours ? evaluator.workingHoursEnd : '');
        return [day, {
          enabled: configured ? configured.enabled : evaluator.workingDays.includes(day),
          start,
          end,
          type: configured?.type || 'Full Day',
        }];
      }));
      const hasUsableHours = Object.values(days).some((day) => day.enabled && validTime(day.start) && validTime(day.end));
      if (!hasUsableHours) continue;
      records.push({
        id: shiftId,
        code: evaluator.shiftCode || shiftId,
        name: shiftName,
        market: evaluator.market,
        timezone: evaluator.timezone,
        active: evaluator.active && evaluator.profileStatus === 'Active',
        days: days as typeof shiftMaster[number]['days'],
        breaks: evaluator.breakTimes
          .filter((item) => validTime(item.startTime) && validTime(item.endTime))
          .map((item, index) => ({
            id: item.id || `${shiftId}-break-${index}`,
            name: item.name || item.label || 'Break',
            start: item.startTime,
            end: item.endTime,
            type: item.type || 'Other',
            days: (item.days?.length ? item.days : evaluator.workingDays) as typeof shiftMaster[number]['breaks'][number]['days'],
          })),
      });
    }
    return records.filter((shift, index, all) => all.findIndex((candidate) => candidate.id === shift.id) === index
      && Object.values(shift.days).some((day) => day.enabled && validTime(day.start) && validTime(day.end)));
  }, [evaluators, shiftMaster]);

  useEffect(() => {
    if (recruiterShifts.length && !recruiterShifts.some((shift) => shift.id === selectedRecruiterShiftId)) {
      setSelectedRecruiterShiftId(recruiterShifts[0].id);
    }
  }, [recruiterShifts, selectedRecruiterShiftId]);

  const selectedRecruiterShift = recruiterShifts.find((shift) => shift.id === selectedRecruiterShiftId);
  const recruiterShiftEvaluators = useMemo(() => {
    if (!selectedRecruiterShift) return [];
    return evaluators.filter((evaluator) => {
      const assignedShift = shiftMaster.find((shift) => shift.id === evaluator.shiftId
        || shift.id === evaluator.workingShift || shift.name === evaluator.shiftName || shift.name === evaluator.workingShift);
      const matchesShift = assignedShift?.id === selectedRecruiterShift.id
        || evaluator.shiftId === selectedRecruiterShift.id
        || evaluator.shiftName === selectedRecruiterShift.name
        || evaluator.workingShift === selectedRecruiterShift.name;
      return matchesShift && evaluator.availabilityStatus === availabilityStatus;
    });
  }, [availabilityStatus, evaluators, selectedRecruiterShift, shiftMaster]);

  useEffect(() => {
    if (!activeEvaluator) return;
    if (currentUser?.role !== UserRole.RECRUITER) {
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
  }, [activeEvaluator, currentUser?.role]);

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
            textColor: '#FFFFFF',
            extendedProps: {
              kind: 'Interview',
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
  }, [activeEvaluator, interviews, tokens, appliedFromDate, appliedToDate]);

  const handleSaveWeeklySchedule = async () => {
    if (!activeEvaluator) return;
    try {
      const res = await evaluatorsApi.updateWeeklyAvailability(activeEvaluator.id, {
        availabilityStatus,
        timezone,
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
    const startIso = `${slotDate}T${startTime}:00.000Z`;
    const endIso = `${endDate || slotDate}T${endTime}:00.000Z`;
    if (new Date(endIso) <= new Date(startIso)) {
      showToast('End time must be after start time.', 'error');
      return;
    }
    if (Date.parse(startIso) < Date.now()) {
      showToast('Past time slots cannot be edited.', 'error');
      return;
    }
    try {
      const res = await evaluatorsApi.addSlot(activeEvaluator.id, {
        title: slotTitle.trim() || slotType,
        slotType,
        start: startIso,
        end: endIso,
        timezone,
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
    if (selection.isPast || Date.parse(selection.startIso) < Date.now()) {
      showToast('Past time slots cannot be edited.', 'error');
      return;
    }

    const startIso = zonedWallTimeToIso(selection.date, payload.startTime, selection.timezone);
    const endIso = zonedWallTimeToIso(selection.date, payload.endTime, selection.timezone);
    const startMs = Date.parse(startIso);
    const endMs = Date.parse(endIso);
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
        `Cannot change this slot — confirmed interview with ${interviewConflict.candidateName} is scheduled. Reschedule that interview first.`,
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
      for (const slot of overlapping) {
        if (Date.parse(slot.start) < Date.now()) continue;
        await evaluatorsApi.deleteSlot(evaluator.id, slot.id);
      }

      if (payload.status === 'available') {
        await evaluatorsApi.addSlot(evaluator.id, {
          title: 'Open Evaluation Window',
          slotType: 'available',
          start: startIso,
          end: endIso,
          timezone: selection.timezone,
          reason: 'Date-specific availability from grid',
        });
      } else {
        const slotType = payload.status === 'break' ? 'unavailable' : payload.status;
        const title =
          payload.status === 'break' ? 'Break' : payload.status === 'leave' ? 'Leave' : 'Unavailable';
        await evaluatorsApi.addSlot(evaluator.id, {
          title,
          slotType,
          start: startIso,
          end: endIso,
          timezone: selection.timezone,
          reason: payload.status === 'break' ? 'Break' : `${title} set from Availability grid`,
        });
      }

      setSelectedEvaluatorId(selection.evaluatorId);
      setSlotEditor(null);
      await loadAll();
      showToast(
        `${selection.evaluatorName}: ${payload.startTime}–${payload.endTime} marked ${
          payload.status === 'break'
            ? 'Break'
            : payload.status === 'leave'
              ? 'Leave'
              : payload.status === 'unavailable'
                ? 'Unavailable'
                : 'Available'
        }.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update slot.', 'error');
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
    return (
      <PageTransition>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>Evaluator Availability</Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>Check evaluator availability by shift, including available slots, busy periods, breaks, blocked time and leave.</Typography>
          </Box>
        </Box>

        <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexWrap: { xs: 'wrap', xl: 'nowrap' }, gap: 1.5, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Shift"
            value={selectedRecruiterShiftId}
            onChange={(e) => setSelectedRecruiterShiftId(e.target.value)}
            sx={{ flex: '1 1 300px', minWidth: { xs: '100%', sm: 260, xl: 280 } }}
            disabled={!recruiterShifts.length}
          >
            {recruiterShifts.map((shift) => {
              const firstDay = ALL_DAYS.map((day) => shift.days[day]).find((day) => day.enabled);
              const hours = firstDay ? `${firstDay.start}–${firstDay.end}` : '';
              return <MenuItem key={shift.id} value={shift.id}>{shift.name} · {hours} · {shift.timezone}</MenuItem>;
            })}
          </TextField>

          <TextField
            select
            size="small"
            label="Availability Status"
            value={availabilityStatus}
            onChange={(e) => setAvailabilityStatus(e.target.value as EvaluatorAvailabilityStatus)}
            sx={{ flex: '0 1 180px', minWidth: 160 }}
          >
            <MenuItem value="Available">Available</MenuItem>
            <MenuItem value="Unavailable">Unavailable</MenuItem>
            <MenuItem value="Busy">Busy</MenuItem>
          </TextField>

          <Box sx={{
            flex: '1 1 520px',
            minWidth: { xs: '100%', md: 500 },
            '& > .MuiBox-root': { flexWrap: 'nowrap', gap: 1, width: '100%' },
            '& .MuiTextField-root': { flex: '1 1 145px', minWidth: { xs: 110, md: 125 } },
            '& .MuiButton-root': { flex: '0 0 auto', whiteSpace: 'nowrap' },
          }}>
            <DateRangeFilter
              label=""
              autoApply
              appliedFrom={appliedFromDate}
              appliedTo={appliedToDate}
              clearIcon={<AutorenewIcon fontSize="small" />}
              clearTooltip="Clear filters"
              onApply={(from, to) => { setAppliedFromDate(from); setAppliedToDate(to); }}
              onClear={() => {
                setAppliedFromDate('');
                setAppliedToDate('');
                setSelectedRecruiterShiftId(recruiterShifts[0]?.id || '');
                setAvailabilityStatus('Available');
              }}
            />
          </Box>

        </Paper>

        {availabilityStatus === 'Unavailable' && (
          <Alert severity="warning" sx={{ mb: 2.5, borderRadius: '8px' }}>
            This evaluator is marked <strong>Unavailable</strong> and will be automatically excluded from intelligent evaluator recommendations until marked Available.
          </Alert>
        )}

        {!recruiterShifts.length ? (
          <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px', color: 'var(--color-text-secondary)' }}>
            Shift information is not available for recruiter viewing.
          </Paper>
        ) : recruiterShiftEvaluators.length === 0 ? (
          <Paper sx={{ p: 4, textAlign: 'center', border: '1px solid var(--color-border)', borderRadius: '10px', color: 'var(--color-text-secondary)' }}>
            No evaluator availability matches this shift and status filter.
          </Paper>
        ) : (
          <RecruiterAvailabilityGrid
            evaluators={recruiterShiftEvaluators}
            interviews={interviews}
            shifts={recruiterShifts}
            fromDate={appliedFromDate}
            toDate={appliedToDate}
            showShiftMetadata={false}
            onSelectAvailableSlot={(selectedAvailability) => navigate('/evaluation-requests', { state: { selectedAvailability } })}
          />
        )}
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: isTechEvaluatorAdmin ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: isTechEvaluatorAdmin ? 2 : 2.5,
          ...(isTechEvaluatorAdmin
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
          {isTechEvaluatorAdmin && (
            <Typography
              variant="overline"
              sx={{
                color: 'var(--color-success-text)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                fontSize: '0.68rem',
              }}
            >
              Availability Management
            </Typography>
          )}
          <Typography
            variant="h4"
            sx={{
              fontWeight: isTechEvaluatorAdmin ? 800 : 700,
              fontSize: { xs: '1.35rem', md: isTechEvaluatorAdmin ? '1.65rem' : '1.7rem' },
              letterSpacing: isTechEvaluatorAdmin ? '-0.025em' : undefined,
              lineHeight: 1.2,
            }}
          >
            {isAdmin ? 'Evaluator Availability Management' : 'My Availability & Working Hours'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          {isTechEvaluatorAdmin && (
            <Button
              size="small"
              variant="contained"
              startIcon={<HowToRegOutlinedIcon />}
              onClick={() => setAssignCandidateOpen(true)}
              sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '8px', boxShadow: 'none' }}
            >
              Assign Candidate
            </Button>
          )}
          {!isTechEvaluatorAdmin && (
            <Button variant="contained" startIcon={<AddIcon />} onClick={() => setSlotModalOpen(true)} disabled={!activeEvaluator}>
              Add Slot / Leave / Block
            </Button>
          )}
        </Box>
      </Box>

      {/* Controls Strip */}
      <Paper
        sx={{
          p: isTechEvaluatorAdmin ? { xs: 1.5, md: 1.75 } : 2,
          mb: isTechEvaluatorAdmin ? 2 : 2.5,
          border: isTechEvaluatorAdmin ? '1px solid var(--color-border-subtle)' : '1px solid var(--color-border)',
          borderRadius: isTechEvaluatorAdmin ? '16px' : '10px',
          boxShadow: isTechEvaluatorAdmin ? 'var(--color-glass-shadow)' : undefined,
          background: isTechEvaluatorAdmin ? 'var(--color-bg-card)' : undefined,
          display: 'flex',
          flexWrap: 'wrap',
          gap: isTechEvaluatorAdmin ? 1.5 : 2,
          alignItems: 'center',
          ...(isTechEvaluatorAdmin
            ? {
                '& .MuiOutlinedInput-root': {
                  borderRadius: '10px',
                  backgroundColor: 'var(--color-bg-subtle)',
                },
              }
            : {}),
        }}
      >
        {isAdmin && (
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

        <TextField
          select
          size="small"
          label="Availability Status"
          value={availabilityStatus}
          onChange={(e) => setAvailabilityStatus(e.target.value as EvaluatorAvailabilityStatus)}
          sx={{ minWidth: 180 }}
        >
          <MenuItem value="Available">Available</MenuItem>
          <MenuItem value="Unavailable">Unavailable</MenuItem>
          <MenuItem value="Busy">Busy</MenuItem>
        </TextField>

        <TextField
          select
          size="small"
          label="Time Zone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          sx={{ minWidth: 230 }}
        >
          {ALL_TIMEZONES.map((tz) => (
            <MenuItem key={tz.iana} value={tz.iana}>
              {tz.label}
            </MenuItem>
          ))}
        </TextField>

        <DateRangeFilter
          label="Availability / Blocked Slot Date"
          autoApply={isTechEvaluatorAdmin}
          hideActionButtons={isTechEvaluatorAdmin}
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
      </Paper>

      {availabilityStatus === 'Unavailable' && (
        <Alert severity="warning" sx={{ mb: isTechEvaluatorAdmin ? 2 : 2.5, borderRadius: isTechEvaluatorAdmin ? '10px' : '8px' }}>
          This evaluator is marked <strong>Unavailable</strong> and will be automatically excluded from intelligent evaluator recommendations until marked Available.
        </Alert>
      )}

      {/* Same evaluator hour-slot grid recruiters use — same list APIs / live evaluator state */}
      {isAdmin && (
        <Box
          sx={{
            mb: isTechEvaluatorAdmin ? 2 : 3,
            ...(isTechEvaluatorAdmin
              ? {
                  '& > .MuiPaper-root, & > .MuiBox-root > .MuiPaper-root': {
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '16px',
                    boxShadow: 'var(--color-glass-shadow)',
                  },
                }
              : {}),
          }}
        >
          <RecruiterAvailabilityGrid
            evaluators={evaluators}
            interviews={interviews}
            shifts={shiftMaster}
            fromDate={appliedFromDate}
            toDate={appliedToDate}
            slotIntervalMins={isTechEvaluatorAdmin ? slotIntervalMins : 60}
            includeSunday={isTechEvaluatorAdmin}
            protectPastSlots={isTechEvaluatorAdmin}
            allowBreakOverrideSelect={isTechEvaluatorAdmin}
            preferProfileSchedule={isTechEvaluatorAdmin}
            enableSlotStatusEdit={isTechEvaluatorAdmin}
            toolbarExtras={
              isTechEvaluatorAdmin ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mr: 0.5 }}>
                  <TextField
                    select
                    size="small"
                    label="Interval"
                    value={slotIntervalMins}
                    onChange={(event) => setSlotIntervalMins(Number(event.target.value))}
                    sx={{ minWidth: 110 }}
                  >
                    {[30, 45, 60, 90].map((mins) => (
                      <MenuItem key={mins} value={mins}>{mins}m</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    size="small"
                    label="Duration"
                    value={interviewDurationMins}
                    onChange={(event) => setInterviewDurationMins(Number(event.target.value))}
                    sx={{ minWidth: 120 }}
                  >
                    {[30, 45, 60, 90].map((mins) => (
                      <MenuItem key={mins} value={mins}>{mins}m</MenuItem>
                    ))}
                  </TextField>
                </Box>
              ) : undefined
            }
            onEditSlot={
              isTechEvaluatorAdmin
                ? (selection, anchorEl) => {
                    setSelectedEvaluatorId(selection.evaluatorId);
                    setSlotEditor({ selection, anchorEl });
                  }
                : undefined
            }
            onSelectAvailableSlot={(selectedAvailability) => {
              setSelectedEvaluatorId(selectedAvailability.evaluatorId);
              if (isTechEvaluatorAdmin) {
                if (selectedAvailability.isPast) {
                  showToast('Past time slots cannot be edited.', 'info');
                  return;
                }
                setAssignSlot({
                  ...selectedAvailability,
                  endIso: new Date(
                    Date.parse(selectedAvailability.startIso) + interviewDurationMins * 60_000
                  ).toISOString(),
                });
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
              Synchronized Slot & Interview Timeline
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
              {[
                { label: 'Interview', color: tokens.primarySolid },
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
                backgroundColor: 'var(--color-primary)',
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
                  Interview ID: {String(selectedCalendarEvent.interviewId)}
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
          Configured Slots, Blocked Times, Leave & Reserved Interviews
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
                activeEvaluator.slots.map((s) => (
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
                        <Chip size="small" label="Reserved by Interview" variant="outlined" />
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
              <MenuItem value="available">Available Interview Window</MenuItem>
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
    </PageTransition>
  );
};

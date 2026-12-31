import { useMeetingPlatforms } from '../../services/useMeetingPlatforms';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Divider,
  IconButton,
  MenuItem,
  Paper,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import FullCalendar from '@fullcalendar/react';
import classicThemePlugin from '@fullcalendar/react/themes/classic';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import listPlugin from '@fullcalendar/react/list';
import interactionPlugin from '@fullcalendar/react/interaction';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppState } from '../../context/AppStateContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { CandidateInterviewDetails } from '../../components/CandidateInterviewDetails';
import { DateRangeFilter } from '../../components/DateRangeFilter';
import { StatusBadge } from '../../components/StatusBadge';
import { calendarApi, clientsApi, evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { useTeAdminAccountSync } from '../../hooks/useTeAdminAccountSync';
import { ThemePaletteTokens } from '../../theme/theme';
import {
  CalendarEventDto,
  ClientDto,
  EvaluatorAvailabilityStatus,
  EvaluatorProfileDto,
  MeetingPlatformType,
  ShiftBreakTimeDto,
  UserRole,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime, getLocalDateKey as getTimezoneDateKey } from '../../utils/formatters';

/**
 * Consistent status-based styling ONLY.
 * Client-based calendar color coding is strictly prohibited (Sections 10.2, 13, 16.18).
 */
function getEvaluatorStatusColors(tokens: ThemePaletteTokens) {
  return {
    scheduled: { bg: tokens.informationSoft, border: tokens.informationBorder, text: tokens.informationText },
    inProgress: { bg: tokens.primarySoftBg, border: tokens.primarySoftBorder, text: tokens.primary },
    completed: { bg: tokens.successSoft, border: tokens.successBorder, text: tokens.successText },
    available: { bg: tokens.secondarySoft, border: tokens.secondary, text: tokens.secondary },
    unavailable: { bg: tokens.errorSoft, border: tokens.errorBorder, text: tokens.errorText },
    shiftBreak: { bg: tokens.neutralSoft, border: tokens.neutralBorder, text: tokens.textSecondary },
  };
}

function getEvaluatorStatusCategory(
  eventType: CalendarEventDto['eventType'],
  status: string
): 'scheduled' | 'inProgress' | 'completed' | 'unavailable' {
  if (
    eventType === 'unavailable' ||
    eventType === 'leave' ||
    eventType === 'holiday' ||
    status === 'Unavailable' ||
    status === 'Cancelled'
  ) {
    return 'unavailable';
  }
  if (status === 'Completed') return 'completed';
  if (status === 'In Progress') return 'inProgress';
  return 'scheduled';
}

function getStatusEventPalette(
  eventType: CalendarEventDto['eventType'],
  status: string,
  tokens: ThemePaletteTokens,
  isEvaluatorView = false
): { bg: string; border: string; text: string } {
  if (isEvaluatorView) {
    const palette = getEvaluatorStatusColors(tokens);
    if (eventType === 'break') {
      return palette.shiftBreak;
    }
    if (eventType === 'buffer') {
      return { bg: tokens.pendingSoft, border: tokens.pendingBorder, text: tokens.textPrimary };
    }
    if (eventType === 'available' || status === 'Available') {
      return palette.available;
    }
    if (eventType === 'unavailable' || eventType === 'leave' || eventType === 'holiday' || status === 'Unavailable' || status === 'Cancelled') {
      return palette.unavailable;
    }
    if (status === 'Completed') {
      return palette.completed;
    }
    if (status === 'In Progress') {
      return palette.inProgress;
    }
    return palette.scheduled;
  }

  if (eventType === 'break') {
    return { bg: tokens.neutralSoft, border: tokens.neutralBorder, text: tokens.textSecondary };
  }
  if (eventType === 'buffer') {
    return { bg: tokens.pendingSoft, border: tokens.pendingBorder, text: tokens.textPrimary };
  }
  if (eventType === 'available') {
    return { bg: tokens.secondarySoft, border: tokens.secondary, text: tokens.textPrimary };
  }
  if (eventType === 'unavailable' || eventType === 'leave' || eventType === 'holiday') {
    return { bg: tokens.errorSoft, border: tokens.error, text: tokens.errorText };
  }
  switch (status) {
    case 'Completed':
      return { bg: tokens.successSoft, border: tokens.successBorder, text: tokens.successText };
    case 'In Progress':
      return { bg: tokens.primarySoftBg, border: tokens.primarySoftBorder, text: tokens.primary };
    case 'Cancelled':
      return { bg: tokens.errorSoft, border: tokens.errorBorder, text: tokens.errorText };
    case 'Scheduled':
    case 'Rescheduled':
    case 'Upcoming':
    default:
      return { bg: tokens.informationSoft, border: tokens.informationBorder, text: tokens.informationText };
  }
}

function getRecruiterEventPalette(status: string, tokens: ThemePaletteTokens): { bg: string; border: string; text: string } {
  if (['Pending', 'Pending Assignment', 'Evaluation Requested'].includes(status)) {
    return { bg: tokens.pendingSoft, border: tokens.pendingBorder, text: tokens.textPrimary };
  }
  return getStatusEventPalette('interview', status, tokens);
}

interface RecruiterEvaluationScheduleProps {
  events: CalendarEventDto[];
  clients: ClientDto[];
  clientFilter: string;
  setClientFilter: (value: string) => void;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  dateFilter: string;
  setDateFilter: (value: string) => void;
  onClearFilters: () => void;
  /** When true, skip PageTransition wrapper so the view can nest under admin chrome. */
  embedded?: boolean;
}

const getLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTime12h = (hhmm: string): string => {
  const [hStr, mStr] = (hhmm || '09:30').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
};

const zonedDateTimeToIso = (dateStr: string, timeStr: string, timeZone: string): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (timeZone === 'UTC') {
    return new Date(Date.UTC(y, m - 1, d, hh, mm, 0, 0)).toISOString();
  }
  const utcGuess = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const parts = dtf.formatToParts(new Date(utcGuess));
    const map: Record<string, number> = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const tzAsUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour === 24 ? 0 : map.hour, map.minute, map.second, 0);
    const offsetMs = tzAsUtc - utcGuess;
    return new Date(utcGuess - offsetMs).toISOString();
  } catch {
    return new Date(`${dateStr}T${timeStr}:00.000Z`).toISOString();
  }
};

const getTimeInTimezone = (isoString: string, timeZone: string): string => {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(isoString));
  } catch {
    return isoString.slice(11, 16);
  }
};

const formatScheduleTime = (value: string): string =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));

const RecruiterEvaluationSchedule: React.FC<RecruiterEvaluationScheduleProps> = ({
  events,
  clients,
  clientFilter,
  setClientFilter,
  statusFilter,
  setStatusFilter,
  dateFilter,
  setDateFilter,
  onClearFilters,
  embedded = false,
}) => {
  const { tokens } = useAppTheme();
  const calendarRef = useRef<React.ComponentRef<typeof FullCalendar> | null>(null);
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateKey(new Date()));
  const [displayedMonth, setDisplayedMonth] = useState(() => new Date());
  const [candidateSearch, setCandidateSearch] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDto | null>(null);

  const filteredEvents = useMemo(() => {
    const query = candidateSearch.trim().toLowerCase();
    const uniqueEvents = new Map(
      events
        .filter((event) => event.eventType === 'interview')
        .map((event) => [event.id, event])
    );

    return [...uniqueEvents.values()].filter((event) => {
      if (query && !(event.candidateName || event.title).toLowerCase().includes(query)) return false;
      if (clientFilter !== 'All' && event.clientId !== clientFilter && event.clientName !== clientFilter) return false;
      if (statusFilter !== 'All' && event.status !== statusFilter) return false;
      return true;
    });
  }, [candidateSearch, clientFilter, events, statusFilter]);

  const today = getLocalDateKey(new Date());
  const todayCount = filteredEvents.filter((event) => getLocalDateKey(new Date(event.start)) === today).length;
  const scheduledCount = filteredEvents.filter((event) => ['Scheduled', 'Rescheduled'].includes(event.status)).length;
  const upcomingCount = filteredEvents.filter((event) =>
    getLocalDateKey(new Date(event.start)) >= today && !['Completed', 'Cancelled'].includes(event.status)
  ).length;
  const pendingCount = filteredEvents.filter((event) =>
    ['Pending', 'Pending Assignment', 'Evaluation Requested'].includes(event.status)
  ).length;
  const selectedDateEvents = filteredEvents
    .filter((event) => getLocalDateKey(new Date(event.start)) === selectedDate)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  const selectedDateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(`${selectedDate}T12:00:00`));
  const displayedMonthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(displayedMonth);

  const calendarEvents = filteredEvents.map((event) => {
    const palette = getRecruiterEventPalette(event.status, tokens);
    return {
      id: event.id,
      title: event.candidateName || event.title,
      start: event.start,
      end: event.end,
      backgroundColor: palette.bg,
      borderColor: palette.border,
      textColor: palette.text,
      extendedProps: { record: event },
    };
  });
  const selectDate = (date: string) => {
    setSelectedDate(date);
    if (calendarRef.current) setDisplayedMonth(calendarRef.current.getApi().getDate());
    setDateFilter(date);
  };

  const navigateMonth = (direction: -1 | 1) => {
    const calendar = calendarRef.current?.getApi();
    if (!calendar) return;
    if (direction < 0) calendar.prev();
    else calendar.next();
    const monthDate = calendar.getDate();
    setDisplayedMonth(monthDate);
    const currentDay = Number(selectedDate.slice(-2)) || 1;
    const lastDay = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
    setSelectedDate(getLocalDateKey(new Date(monthDate.getFullYear(), monthDate.getMonth(), Math.min(currentDay, lastDay))));
    if (dateFilter) setDateFilter('');
  };

  const goToToday = () => {
    const calendar = calendarRef.current?.getApi();
    const todayDate = getLocalDateKey(new Date());
    calendar?.today();
    if (calendar) setDisplayedMonth(calendar.getDate());
    setSelectedDate(todayDate);
    if (dateFilter) setDateFilter('');
  };

  const clearFilters = () => {
    setCandidateSearch('');
    onClearFilters();
    goToToday();
  };

  const summaryItems = [
    { label: "Today's Evaluations", count: todayCount, color: tokens.primarySolid },
    { label: 'Scheduled Evaluations', count: scheduledCount, color: tokens.information },
    { label: 'Upcoming Evaluations', count: upcomingCount, color: tokens.success },
    { label: 'Pending Evaluations', count: pendingCount, color: tokens.pending },
  ];

  const content = (
    <>
      {!embedded && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
              Evaluation Schedule
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              View scheduled evaluations by month and review the agenda for any date.
            </Typography>
          </Box>
        </Box>
      )}

      <Paper sx={{ p: 1.75, mb: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 1.25, alignItems: 'center' }}>
          <TextField
            size="small"
            label="Search candidate"
            placeholder="Candidate name"
            value={candidateSearch}
            onChange={(event) => setCandidateSearch(event.target.value)}
          />
          <TextField select size="small" label="Client" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)}>
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((client) => <MenuItem key={client.id} value={client.id}><ClientName name={client.name} /></MenuItem>)}
          </TextField>
          <TextField select size="small" label="Evaluation Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {['All', 'Scheduled', 'In Progress', 'Completed', 'Pending', 'Pending Assignment', 'Evaluation Requested', 'Rescheduled', 'Cancelled'].map((status) => (
              <MenuItem key={status} value={status}>{status === 'All' ? 'All Statuses' : status}</MenuItem>
            ))}
          </TextField>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextField
              fullWidth
              size="small"
              type="date"
              label="Date"
              slotProps={{ inputLabel: { shrink: true } }}
              value={dateFilter}
              onChange={(event) => {
                const date = event.target.value;
                setDateFilter(date);
                if (date) {
                  setSelectedDate(date);
                  const calendar = calendarRef.current?.getApi();
                  calendar?.gotoDate(date);
                  if (calendar) setDisplayedMonth(calendar.getDate());
                }
              }}
            />
            <Button size="small" onClick={clearFilters} sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>Clear Filters</Button>
          </Box>
        </Box>
      </Paper>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, minmax(0, 1fr))' }, gap: 1.25, mb: 2 }}>
        {summaryItems.map((item) => (
          <Paper key={item.label} sx={{ p: 1.5, border: '1px solid var(--color-border)', borderLeft: `4px solid ${item.color}`, borderRadius: '10px' }}>
            <Typography variant="caption" color="text.secondary">{item.label}</Typography>
            <Typography variant="h5" sx={{ mt: 0.25, fontWeight: 700 }}>{item.count}</Typography>
          </Paper>
        ))}
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 340px' }, gap: 2, alignItems: 'stretch' }}>
        <Paper
          sx={{
            p: { xs: 1, sm: 1.75 },
            minWidth: 0,
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            '& .fc .fc-button-primary': {
              backgroundColor: 'var(--color-primary)',
              borderColor: 'var(--color-primary)',
              '&:hover': { backgroundColor: tokens.primaryDark, borderColor: tokens.primaryDark },
              '&:focus': { boxShadow: '0 0 0 2px var(--color-primary)' },
            },
            '& .fc .fc-header-toolbar': { display: 'none' },
            '& .fc .fc-daygrid-day.fc-day-today': { backgroundColor: 'var(--color-bg-subtle)' },
            '& .fc .fc-daygrid-day.fc-day-today .fc-daygrid-day-number': { color: 'var(--color-primary)', fontWeight: 700 },
            [`& .fc .fc-daygrid-day[data-date="${selectedDate}"]`]: { boxShadow: 'inset 0 0 0 2px var(--color-primary)' },
            [`& .fc .fc-daygrid-day[data-date="${selectedDate}"] .fc-daygrid-day-number`]: {
              color: 'var(--color-primary)',
              fontWeight: 700,
            },
            '& .fc .fc-daygrid-event': { whiteSpace: 'normal', marginTop: '2px' },
            '& .fc .fc-daygrid-event-harness': { cursor: 'pointer' },
            '& .fc .fc-daygrid-day-frame': { minHeight: { xs: 82, sm: 105 } },
            '& .fc .fc-col-header-cell-cushion, & .fc .fc-daygrid-day-number': { color: 'var(--color-text-primary)' },
            '& .fc .fc-toolbar-title': { fontSize: { xs: '1.1rem', sm: '1.25rem' }, fontWeight: 700 },
          }}
        >
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>{displayedMonthLabel}</Typography>
            <Box sx={{ display: 'flex', gap: 0.75 }}>
              <Button size="small" variant="outlined" aria-label="Previous month" onClick={() => navigateMonth(-1)}>Previous</Button>
              <Button size="small" variant="outlined" onClick={goToToday}>Today</Button>
              <Button size="small" variant="outlined" aria-label="Next month" onClick={() => navigateMonth(1)}>Next</Button>
            </Box>
          </Box>
          <FullCalendar
            ref={calendarRef}
            plugins={[classicThemePlugin, dayGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            initialDate={getLocalDateKey(new Date())}
            headerToolbar={{ left: '', center: '', right: '' }}
            height={640}
            dayMaxEvents={3}
            events={calendarEvents}
            dateClick={(arg) => selectDate(arg.dateStr)}
            eventClick={(arg) => {
              const record = arg.event.extendedProps.record as CalendarEventDto | undefined;
              if (record) setSelectedEvent(record);
            }}
            eventContent={(arg) => {
              const record = arg.event.extendedProps.record as CalendarEventDto;
              return (
                <Box sx={{ overflow: 'hidden', lineHeight: 1.25 }}>
                  <Typography component="span" variant="caption" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                    {arg.timeText} {record.candidateName || record.title}
                  </Typography>
                  {record.clientName && (
                    <Typography component="span" variant="caption" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <ClientName name={record.clientName} />
                    </Typography>
                  )}
                </Box>
              );
            }}
          />
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mt: 1.5 }}>
            {[
              { label: 'Scheduled', status: 'Scheduled' },
              { label: 'In Progress', status: 'In Progress' },
              { label: 'Completed', status: 'Completed' },
              { label: 'Pending', status: 'Pending Assignment' },
              { label: 'Cancelled', status: 'Cancelled' },
            ].map((item) => {
              const palette = getRecruiterEventPalette(item.status, tokens);
              return (
                <Box key={item.label} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: '3px', backgroundColor: palette.bg, border: `1px solid ${palette.border}` }} />
                  <Typography variant="caption" color="text.secondary">{item.label}</Typography>
                </Box>
              );
            })}
          </Box>
        </Paper>

        <Paper sx={{ p: 1.75, border: '1px solid var(--color-border)', borderRadius: '10px', minWidth: 0 }}>
          <Box sx={{ mb: 1.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Daily Agenda</Typography>
            <Typography variant="caption" color="text.secondary">
              {selectedDateLabel} · {selectedDateEvents.length} {selectedDateEvents.length === 1 ? 'evaluation' : 'evaluations'}
            </Typography>
          </Box>
          <Box sx={{ maxHeight: { xs: 420, lg: 600 }, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.25, pr: 0.5 }}>
            {selectedDateEvents.length === 0 ? (
              <Box sx={{ py: 4, px: 1, textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                <Typography variant="body2">No evaluations scheduled for this date.</Typography>
              </Box>
            ) : selectedDateEvents.map((event) => {
              const palette = getRecruiterEventPalette(event.status, tokens);
              return (
                <Paper
                  key={event.id}
                  variant="outlined"
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedEvent(event)}
                  onKeyDown={(keyboardEvent) => {
                    if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
                      keyboardEvent.preventDefault();
                      setSelectedEvent(event);
                    }
                  }}
                  sx={{
                    p: 1.5,
                    borderLeft: `4px solid ${palette.border}`,
                    cursor: 'pointer',
                    '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 0.75 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {event.candidateName || event.title}
                    </Typography>
                    <StatusBadge status={event.status} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {event.appliedPosition || 'Position not specified'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                    {event.clientName ? <ClientName name={event.clientName} /> : 'Client not specified'}
                  </Typography>
                  {event.meetingLink && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, overflowWrap: 'anywhere' }}>Location / meeting link: {event.meetingLink}</Typography>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                    Date: {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(event.start))}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontWeight: 600 }}>
                    Time: {formatScheduleTime(event.start)} – {formatScheduleTime(event.end)}
                  </Typography>
                  {event.meetingPlatform && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Meeting: {event.meetingPlatform}</Typography>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                    Evaluator: {event.evaluatorName || 'Not assigned'}
                  </Typography>
                </Paper>
              );
            })}
          </Box>
        </Paper>
      </Box>

      <Dialog open={Boolean(selectedEvent)} onClose={() => setSelectedEvent(null)} maxWidth="sm" fullWidth>
        {selectedEvent && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, fontWeight: 700 }}>
              <span>{selectedEvent.candidateName || selectedEvent.title}</span>
              <StatusBadge status={selectedEvent.status} />
            </DialogTitle>
            <DialogContent>
              <Typography variant="body2" sx={{ mb: 1 }}>
                {selectedEvent.appliedPosition || 'Position not specified'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                Client: {selectedEvent.clientName ? <ClientName name={selectedEvent.clientName} /> : 'Not specified'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                Evaluator: {selectedEvent.evaluatorName || 'Not assigned'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(selectedEvent.start))}
                {' · '}{formatScheduleTime(selectedEvent.start)} – {formatScheduleTime(selectedEvent.end)}
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedEvent(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </>
  );

  if (embedded) return content;
  return <PageTransition>{content}</PageTransition>;
};

export const SchedulingCalendarPage: React.FC = () => {
  const meetingApps = useMeetingPlatforms();
  const { currentUser, evaluatorId } = useAuth();
  const { feedbacks, techEvaluationSheets } = useAppState();
  const { tokens } = useAppTheme();
  const evaluatorStatusColors = getEvaluatorStatusColors(tokens);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;
  const isAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN || currentUser?.role === UserRole.MAIN_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;
  /** Shared calendar chrome/layout with Technical Evaluator Calendar (minus Request Evaluator Swap for TE Admin). */
  const useEvaluatorCalendarChrome = isEvaluator || isEvaluatorAdmin;

  const [events, setEvents] = useState<CalendarEventDto[]>([]);
  const [evaluators, setEvaluators] = useState<
    Array<{
      id: string;
      name: string;
      availabilityStatus: string;
      workingDays?: string[];
      workingHoursStart?: string;
      workingHoursEnd?: string;
      shiftName?: string;
      breakTimes?: ShiftBreakTimeDto[];
      timezone: string;
    }>
  >([]);
  const [clients, setClients] = useState<ClientDto[]>([]);
  const [evaluatorProfile, setEvaluatorProfile] = useState<EvaluatorProfileDto | null>(null);
  const calendarActorId = evaluatorId || evaluatorProfile?.id || null;

  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [blockCategory, setBlockCategory] = useState<'meeting' | 'holiday' | 'leave' | 'available'>('meeting');
  const [blockAllDay, setBlockAllDay] = useState(false);
  const [blockTitle, setBlockTitle] = useState('Meeting');
  const [blockTitleCustom, setBlockTitleCustom] = useState(false);
  const [blockStartDate, setBlockStartDate] = useState(() => getLocalDateKey(new Date()));
  const [blockEndDate, setBlockEndDate] = useState(() => getLocalDateKey(new Date()));
  const [blockStartTime, setBlockStartTime] = useState('10:00');
  const [blockEndTime, setBlockEndTime] = useState('11:00');
  const [blockReason, setBlockReason] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blockSaving, setBlockSaving] = useState(false);
  const [swapDialogOpen, setSwapDialogOpen] = useState(false);
  const [swapInterviewId, setSwapInterviewId] = useState('');
  const [swapPreferredEvaluatorId, setSwapPreferredEvaluatorId] = useState('');
  const [swapReason, setSwapReason] = useState('');
  const [swapCandidateEvaluators, setSwapCandidateEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [swapSubmitting, setSwapSubmitting] = useState(false);

  const [evaluatorFilter, setEvaluatorFilter] = useState('All');
  const [evaluatorSearch, setEvaluatorSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [skillFilter, setSkillFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [timezone, setTimezone] = useState(currentUser?.timezone || 'UTC');
  // Admin Calendar Management mirrors the Technical Evaluator calendar (day-first), not Recruiter schedule.
  const [activeCalendarView, setActiveCalendarView] = useState<string>(
    isEvaluator || isEvaluatorAdmin ? 'timeGridDay' : 'timeGridWeek'
  );
  const [sidebarScope, setSidebarScope] = useState<'day' | 'week' | 'month'>('day');
  const [activeViewRange, setActiveViewRange] = useState<{ start: string; end: string; title: string }>({
    start: '',
    end: '',
    title: '',
  });
  const [focusedDay, setFocusedDay] = useState(
    () => getTimezoneDateKey(new Date().toISOString(), currentUser?.timezone || 'Asia/Kolkata') || getLocalDateKey(new Date())
  );
  const [showBufferAndAvailability, setShowBufferAndAvailability] = useState(true);

  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDto | null>(null);
  const mainCalendarRef = useRef<React.ComponentRef<typeof FullCalendar> | null>(null);
  const pendingDaySelectRef = useRef(false);
  const timezoneManuallySetRef = useRef(false);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [newDate, setNewDate] = useState('2026-12-12');
  const [newStart, setNewStart] = useState('10:00');
  const [newEnd, setNewEnd] = useState('11:00');
  const [newPlatform, setNewPlatform] = useState<MeetingPlatformType>('Zoom');
  const rescheduleTimezoneLabel = ALL_TIMEZONES.find((item) => item.iana === timezone)?.label.split(' ')[0] || timezone;

  const loadCalendar = useCallback(async () => {
    try {
      const [calRes, clRes, evRes] = await Promise.all([
        calendarApi.getCalendar({
          evaluatorId:
            (isAdmin || isRecruiter) && evaluatorFilter !== 'All' ? evaluatorFilter : undefined,
          clientId: clientFilter !== 'All' ? clientFilter : undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          skill: skillFilter.trim() || undefined,
          availabilityStatus:
            isAdmin && availabilityFilter !== 'All' ? availabilityFilter : undefined,
          // Evaluator chrome (TE + TE Admin) focuses locally via FullCalendar; don't constrain API by jump date.
          date: isRecruiter || useEvaluatorCalendarChrome ? undefined : dateFilter || undefined,
        }),
        clientsApi.list(),
        isEvaluator && evaluatorId
          ? evaluatorsApi.get(evaluatorId)
          : isEvaluatorAdmin && evaluatorId
            ? evaluatorsApi.get(evaluatorId).catch(() => null)
            : isEvaluatorAdmin && evaluatorFilter !== 'All'
              ? evaluatorsApi.get(evaluatorFilter).catch(() => null)
              : Promise.resolve(null),
      ]);
      setEvents(calRes.events);
      setEvaluators(calRes.evaluators);
      setClients(clRes.clients);
      if (evRes?.evaluator) {
        setEvaluatorProfile(evRes.evaluator);
        if (!timezoneManuallySetRef.current && evRes.evaluator.timezone) {
          setTimezone(evRes.evaluator.timezone);
        }
      } else if (isEvaluatorAdmin && !evaluatorId) {
        const self =
          calRes.evaluators.find((ev) => ev.name === currentUser?.name) ||
          calRes.evaluators.find((ev) => ev.timezone === (currentUser?.timezone || 'Asia/Kolkata')) ||
          calRes.evaluators[0];
        if (self) {
          const full = await evaluatorsApi.get(self.id).catch(() => null);
          if (full?.evaluator) {
            setEvaluatorProfile(full.evaluator);
            if (!timezoneManuallySetRef.current && full.evaluator.timezone) {
              setTimezone(full.evaluator.timezone);
            }
          }
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load calendar', 'error');
    }
  }, [
    isAdmin,
    isRecruiter,
    isEvaluator,
    isEvaluatorAdmin,
    useEvaluatorCalendarChrome,
    evaluatorId,
    evaluatorFilter,
    clientFilter,
    statusFilter,
    skillFilter,
    availabilityFilter,
    dateFilter,
    currentUser?.name,
    currentUser?.timezone,
    showToast,
  ]);

  useEffect(() => {
    void loadCalendar();
    const refresh = () => {
      void loadCalendar();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('sylvaeval-shifts-updated', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('sylvaeval-shifts-updated', refresh);
    };
  }, [loadCalendar]);

  useTeAdminAccountSync(() => {
    void loadCalendar();
  }, isEvaluatorAdmin);

  const calendarEvents = useMemo(() => {
    const interviewDayKeys = new Set(
      events
        .filter((ev) => ev.eventType === 'interview')
        .map((ev) => getTimezoneDateKey(ev.start, timezone))
    );
    const visibleBase = events.filter((ev) => {
      if (useEvaluatorCalendarChrome) {
        if (ev.eventType === 'buffer' || ev.eventType === 'available' || ev.eventType === 'break') return false;
        if (
          activeCalendarView === 'dayGridMonth' &&
          ev.eventType !== 'interview' &&
          ev.eventType !== 'unavailable' &&
          ev.eventType !== 'leave' &&
          ev.eventType !== 'holiday' &&
          !interviewDayKeys.has(getTimezoneDateKey(ev.start, timezone))
        ) {
          return false;
        }
        return true;
      }
      if (!(showBufferAndAvailability || ev.eventType === 'interview')) return false;
      const date = ev.start.slice(0, 10);
      if ((appliedFromDate && date < appliedFromDate) || (appliedToDate && date > appliedToDate)) {
        return false;
      }
      const query = evaluatorSearch.trim().toLowerCase();
      if (query) {
        const matchesSearch =
          ev.evaluatorName.toLowerCase().includes(query) ||
          (ev.candidateName || '').toLowerCase().includes(query) ||
          (ev.clientName || '').toLowerCase().includes(query);
        if (!matchesSearch) return false;
      }
      return true;
    });

    // Reflect assigned shift break windows on Day/Week views (never clutter Month view)
    // Hidden for Evaluator / TE Admin chrome; preserved for Main Admin calendar view
    const breakEvents: CalendarEventDto[] = [];
    const showBreaksInView = activeCalendarView === 'timeGridDay' || activeCalendarView === 'timeGridWeek';
    const breakSource = useEvaluatorCalendarChrome
      ? null
      : isAdmin && evaluatorFilter !== 'All' && showBufferAndAvailability
      ? (() => {
          const found = evaluators.find((e) => e.id === evaluatorFilter);
          return found
            ? {
                id: found.id,
                name: found.name,
                availabilityStatus: found.availabilityStatus,
                timezone: found.timezone,
                workingDays: found.workingDays || [],
                breakTimes: found.breakTimes || [],
              }
            : null;
        })()
      : null;

    if (showBreaksInView && breakSource && breakSource.breakTimes.length > 0) {
      const startDay = activeViewRange.start || dateFilter || focusedDay;
      const endDay = activeViewRange.end;
      const daysList: string[] = [];
      if (startDay && endDay && endDay > startDay) {
        const cur = new Date(`${startDay}T12:00:00.000Z`);
        const stop = new Date(`${endDay}T12:00:00.000Z`);
        let guard = 0;
        while (cur < stop && guard < 14) {
          daysList.push(cur.toISOString().slice(0, 10));
          cur.setUTCDate(cur.getUTCDate() + 1);
          guard++;
        }
      } else if (startDay) {
        daysList.push(startDay);
      }

      for (const dayKey of daysList) {
        const weekdayName = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(
          new Date(`${dayKey}T12:00:00.000Z`)
        );
        if (!breakSource.workingDays.includes(weekdayName)) continue;
        for (const brk of breakSource.breakTimes) {
          if (brk.days?.length && !brk.days.includes(weekdayName)) continue;
          const bStartIso = zonedDateTimeToIso(dayKey, brk.startTime, breakSource.timezone);
          const bEndIso = zonedDateTimeToIso(dayKey, brk.endTime, breakSource.timezone);
          breakEvents.push({
            id: `BRK-${breakSource.id}-${dayKey}-${brk.id}`,
            interviewId: null,
            evaluatorId: breakSource.id,
            evaluatorName: breakSource.name,
            evaluatorAvailabilityStatus: breakSource.availabilityStatus,
            evaluatorTimezone: breakSource.timezone,
            clientId: null,
            clientName: '',
            candidateId: null,
            candidateName: null,
            appliedPosition: null,
            durationMins: null,
            requiredSkills: [],
            title: brk.label,
            eventType: 'break',
            start: bStartIso,
            end: bEndIso,
            status: 'Shift Break',
            meetingPlatform: null,
            meetingLink: null,
          });
        }
      }
    }

    return [...visibleBase, ...breakEvents].map((ev) => {
      const pal = getStatusEventPalette(ev.eventType, ev.status, tokens, useEvaluatorCalendarChrome);
      const label =
        ev.eventType === 'interview'
          ? useEvaluatorCalendarChrome || !isAdmin
            ? `${ev.candidateName || ev.title} · Client: ${ev.clientName} [${ev.status}]`
            : `${ev.candidateName || ev.title} · Client: ${ev.clientName} · ${ev.evaluatorName} [${ev.status}]`
          : ev.eventType === 'break'
          ? `${ev.title} [Shift Break]`
          : ev.eventType === 'buffer'
          ? `${ev.title}${isAdmin && !useEvaluatorCalendarChrome ? ` (${ev.evaluatorName})` : ''}`
          : `${ev.title}${useEvaluatorCalendarChrome ? ` [${ev.status}]` : isAdmin ? ` (${ev.evaluatorName})` : ''}`;

      return {
        id: ev.id,
        title: label,
        start: ev.start,
        end: ev.end,
        ...(useEvaluatorCalendarChrome ? { color: pal.bg, contrastColor: pal.text } : {}),
        backgroundColor: pal.bg,
        borderColor: pal.border,
        textColor: pal.text,
        extendedProps: { record: ev },
      };
    });
  }, [
    events,
    showBufferAndAvailability,
    isEvaluator,
    useEvaluatorCalendarChrome,
    isAdmin,
    tokens,
    activeCalendarView,
    timezone,
    evaluatorProfile,
    evaluatorFilter,
    evaluators,
    activeViewRange,
    dateFilter,
    focusedDay,
    appliedFromDate,
    appliedToDate,
    evaluatorSearch,
  ]);

  const getFcMarkerDateKey = useCallback(
    (d: Date) => (timezone === 'UTC' ? d.toISOString().slice(0, 10) : getLocalDateKey(d)),
    [timezone]
  );

  const allottedWorkTitle = useMemo(() => {
    if (sidebarScope === 'week') {
      return `Weekly Allotted Work${activeViewRange.title ? ` (${activeViewRange.title})` : ''}`;
    }
    if (sidebarScope === 'month') {
      return `Monthly Allotted Work${activeViewRange.title ? ` (${activeViewRange.title})` : ''}`;
    }
    return `Daily Allotted Work (${dateFilter || focusedDay})`;
  }, [sidebarScope, activeViewRange.title, dateFilter, focusedDay]);

  const selectedDateKey = dateFilter || focusedDay;
  const selectedDateLabel = useMemo(() => {
    if (!selectedDateKey) return '';
    const date = new Date(`${selectedDateKey}T12:00:00.000Z`);
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: timezone,
    }).format(date);
  }, [selectedDateKey, timezone]);

  const dailyAllottedInterviews = useMemo(() => {
    if (!useEvaluatorCalendarChrome) return [];
    const interviews = events.filter((ev) => {
      if (ev.eventType !== 'interview') return false;
      if (isEvaluatorAdmin && evaluatorFilter !== 'All' && ev.evaluatorId !== evaluatorFilter) return false;
      return true;
    });

    if (sidebarScope === 'week' || sidebarScope === 'month') {
      if (!activeViewRange.start || !activeViewRange.end) {
        return [...interviews].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
      }
      return interviews
        .filter((ev) => {
          const dayKey = getTimezoneDateKey(ev.start, timezone);
          return dayKey >= activeViewRange.start && dayKey < activeViewRange.end;
        })
        .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    }

    const targetDay = dateFilter || focusedDay;
    return interviews
      .filter((ev) => getTimezoneDateKey(ev.start, timezone) === targetDay)
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  }, [
    useEvaluatorCalendarChrome,
    isEvaluatorAdmin,
    evaluatorFilter,
    events,
    sidebarScope,
    activeViewRange,
    dateFilter,
    focusedDay,
    timezone,
  ]);

  const selectedDateStatusSummary = useMemo(() => {
    const counts = {
      scheduled: 0,
      inProgress: 0,
      completed: 0,
      unavailable: 0,
    };
    for (const interview of dailyAllottedInterviews) {
      counts[getEvaluatorStatusCategory(interview.eventType, interview.status)] += 1;
    }
    return [
      { key: 'scheduled' as const, label: 'Scheduled', count: counts.scheduled },
      { key: 'inProgress' as const, label: 'In Progress', count: counts.inProgress },
      { key: 'completed' as const, label: 'Completed', count: counts.completed },
      { key: 'unavailable' as const, label: 'Unavailable / Cancelled', count: counts.unavailable },
    ].filter((item) => item.count > 0);
  }, [dailyAllottedInterviews]);

  const evaluatorShiftBounds = useMemo(() => {
    const parseHm = (hm: string, fallback: number): number => {
      const [hStr, mStr] = (hm || '').split(':');
      const h = Number(hStr);
      const m = Number(mStr);
      return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : fallback;
    };
    const toHms = (totalMins: number): string => {
      const clamped = Math.max(0, Math.min(24 * 60, totalMins));
      const hh = Math.floor(clamped / 60);
      const mm = clamped % 60;
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
    };

    const defaultStart = parseHm(evaluatorProfile?.workingHoursStart || '09:30', 9 * 60 + 30);
    const defaultEnd = parseHm(evaluatorProfile?.workingHoursEnd || '18:30', 18 * 60 + 30);
    const targetDayKey = dateFilter || focusedDay;
    const focusedWeekday = targetDayKey
      ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long' }).format(
          new Date(`${targetDayKey}T12:00:00.000Z`)
        )
      : '';

    let minMins = defaultStart;
    let maxMins = defaultEnd;

    const dayTimings = evaluatorProfile?.dayTimings;
    const activeWeekly = (evaluatorProfile?.weeklyAvailability || []).filter((d) => d.isAvailable);

    if (activeCalendarView === 'timeGridDay' && focusedWeekday) {
      const dayTiming = dayTimings?.[focusedWeekday as keyof typeof dayTimings];
      const weeklyEntry = activeWeekly.find((d) => d.dayOfWeek === focusedWeekday);
      if (dayTiming?.enabled) {
        minMins = parseHm(dayTiming.start, defaultStart);
        maxMins = parseHm(dayTiming.end, defaultEnd);
      } else if (weeklyEntry) {
        minMins = parseHm(weeklyEntry.startTime, defaultStart);
        maxMins = parseHm(weeklyEntry.endTime, defaultEnd);
      }
    } else if (dayTimings) {
      const enabledDays = Object.values(dayTimings).filter((d) => d?.enabled);
      if (enabledDays.length > 0) {
        minMins = Math.min(...enabledDays.map((d) => parseHm(d.start, defaultStart)));
        maxMins = Math.max(...enabledDays.map((d) => parseHm(d.end, defaultEnd)));
      }
    } else if (activeWeekly.length > 0) {
      minMins = Math.min(...activeWeekly.map((d) => parseHm(d.startTime, defaultStart)));
      maxMins = Math.max(...activeWeekly.map((d) => parseHm(d.endTime, defaultEnd)));
    }

    if (maxMins <= minMins) maxMins = Math.min(24 * 60, minMins + 60);
    return { slotMinTime: toHms(minMins), slotMaxTime: toHms(maxMins) };
  }, [evaluatorProfile, activeCalendarView, dateFilter, focusedDay]);

  const handleQuickStatusChange = async (nextStatus: EvaluatorAvailabilityStatus) => {
    if (!calendarActorId) return;
    try {
      const res = await evaluatorsApi.updateWeeklyAvailability(calendarActorId, { availabilityStatus: nextStatus });
      setEvaluatorProfile(res.evaluator);
      showToast(`Status updated to ${nextStatus} — reflected in Admin & Recruiter calendars`, 'success');
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update availability status', 'error');
    }
  };

  const openBlockTimeDialog = (preset: 'meeting' | 'holiday' | 'leave' | 'available' = 'meeting') => {
    const defaultDay = dateFilter || focusedDay || getLocalDateKey(new Date());
    const defaults: Record<typeof preset, { title: string; allDay: boolean }> = {
      meeting: { title: 'Meeting', allDay: false },
      holiday: { title: 'Holiday', allDay: true },
      leave: { title: 'Vacation / Leave', allDay: true },
      available: { title: 'Extra Available Slot', allDay: false },
    };
    setBlockCategory(preset);
    setBlockAllDay(defaults[preset].allDay);
    setBlockTitle(defaults[preset].title);
    setBlockTitleCustom(false);
    setBlockStartDate(defaultDay);
    setBlockEndDate(defaultDay);
    const shiftStart = evaluatorProfile?.workingHoursStart || '09:30';
    const [sh, sm] = shiftStart.split(':').map(Number);
    const defaultStartMins = Number.isFinite(sh) && Number.isFinite(sm) ? sh * 60 + sm : 9 * 60 + 30;
    const defaultEndMins = Math.min(23 * 60 + 59, defaultStartMins + 60);
    const pad2 = (n: number) => String(n).padStart(2, '0');
    setBlockStartTime(`${pad2(Math.floor(defaultStartMins / 60))}:${pad2(defaultStartMins % 60)}`);
    setBlockEndTime(`${pad2(Math.floor(defaultEndMins / 60))}:${pad2(defaultEndMins % 60)}`);
    setBlockReason('');
    setBlockError(null);
    setBlockDialogOpen(true);
  };

  const handleSaveBlockTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calendarActorId) return;
    setBlockError(null);
    const activeTz = evaluatorProfile?.timezone || timezone;
    const startIso = zonedDateTimeToIso(blockStartDate, blockAllDay ? '00:00' : blockStartTime, activeTz);
    const endIso = zonedDateTimeToIso(
      blockAllDay ? (blockEndDate >= blockStartDate ? blockEndDate : blockStartDate) : blockStartDate,
      blockAllDay ? '23:59' : blockEndTime,
      activeTz
    );

    if (new Date(endIso) <= new Date(startIso)) {
      setBlockError('End date/time must be after start date/time.');
      return;
    }

    const slotType = blockCategory === 'meeting' ? 'unavailable' : blockCategory;
    setBlockSaving(true);
    try {
      const res = await evaluatorsApi.addSlot(calendarActorId, {
        title: blockTitle.trim() || blockCategory,
        slotType,
        start: startIso,
        end: endIso,
        timezone: activeTz,
        reason: blockReason.trim(),
      });
      setEvaluatorProfile(res.evaluator);
      showToast('Calendar updated — Admin & Recruiter see this change immediately', 'success');
      setBlockDialogOpen(false);
      await loadCalendar();
    } catch (err) {
      setBlockError(err instanceof Error ? err.message : 'Unable to save schedule block');
    } finally {
      setBlockSaving(false);
    }
  };

  const handleRemoveAvailabilitySlot = async (slotId: string) => {
    if (!calendarActorId) return;
    try {
      const res = await evaluatorsApi.deleteSlot(calendarActorId, slotId);
      setEvaluatorProfile(res.evaluator);
      if (selectedEvent && selectedEvent.id.replace(/^CAL-/, '') === slotId) {
        setSelectedEvent(null);
      }
      showToast('Removed from calendar — Admin & Recruiter availability updated', 'info');
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to remove slot', 'error');
    }
  };

  const handleEvaluatorRequestSwap = async (interviewId: string, requestedEvaluatorId: string, reason: string) => {
    try {
      const res = await interviewsApi.requestSwap(interviewId, requestedEvaluatorId, reason);
      showToast('Swap request sent to Tech Evaluator Admin', 'success');
      if (selectedEvent && selectedEvent.interviewId === interviewId) {
        setSelectedEvent({
          ...selectedEvent,
          swapRequest: res.swapRequest,
        });
      }
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit swap request', 'error');
      throw err;
    }
  };

  const swappableInterviews = useMemo(
    () =>
      events.filter(
        (ev) =>
          ev.eventType === 'interview' &&
          ev.interviewId &&
          !['Completed', 'Cancelled'].includes(ev.status) &&
          ev.swapRequest?.status !== 'Pending Admin Review'
      ),
    [events]
  );

  useEffect(() => {
    if (!swapDialogOpen || !isEvaluator) return;
    evaluatorsApi
      .list()
      .then((res) =>
        setSwapCandidateEvaluators(
          res.evaluators.filter(
            (ev) => ev.active && ev.id !== evaluatorProfile?.id && ev.availabilityStatus === 'Available'
          )
        )
      )
      .catch(() => setSwapCandidateEvaluators([]));
  }, [swapDialogOpen, isEvaluator, evaluatorProfile?.id]);

  const openSwapDialog = (preselectedInterviewId?: string) => {
    const fallbackId =
      preselectedInterviewId ||
      dailyAllottedInterviews.find(
        (ev) =>
          ev.interviewId &&
          !['Completed', 'Cancelled'].includes(ev.status) &&
          ev.swapRequest?.status !== 'Pending Admin Review'
      )?.interviewId ||
      swappableInterviews[0]?.interviewId ||
      '';
    setSwapInterviewId(fallbackId);
    setSwapPreferredEvaluatorId('');
    setSwapReason('');
    setSwapDialogOpen(true);
  };

  const handleSubmitCalendarSwap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapInterviewId || !swapReason.trim()) return;
    setSwapSubmitting(true);
    try {
      await handleEvaluatorRequestSwap(swapInterviewId, swapPreferredEvaluatorId, swapReason.trim());
      setSwapDialogOpen(false);
      setSwapReason('');
      setSwapPreferredEvaluatorId('');
    } finally {
      setSwapSubmitting(false);
    }
  };

  const handleEventClick: NonNullable<React.ComponentProps<typeof FullCalendar>['eventClick']> = (arg) => {
    const rec = arg.event.extendedProps?.record as CalendarEventDto | undefined;
    if (!rec) return;
    if (isEvaluator) {
      const eventDay = getTimezoneDateKey(rec.start, timezone);
      if (eventDay) {
        setFocusedDay(eventDay);
        setDateFilter(eventDay);
      }
    }
    setSelectedEvent(rec);
    setRescheduleMode(false);
    setNewDate(isEvaluatorAdmin ? (getTimezoneDateKey(rec.start, timezone) || rec.start.slice(0, 10)) : rec.start.slice(0, 10));
    setNewStart(isEvaluatorAdmin ? getTimeInTimezone(rec.start, timezone) : rec.start.slice(11, 16));
    setNewEnd(isEvaluatorAdmin ? getTimeInTimezone(rec.end, timezone) : rec.end.slice(11, 16));
    setNewPlatform(rec.meetingPlatform || 'Zoom');
  };

  const handleSaveReschedule = async () => {
    if (!selectedEvent?.interviewId) return;
    try {
      await interviewsApi.assignAndSchedule(selectedEvent.interviewId, {
        evaluatorId: selectedEvent.evaluatorId,
        startIso: isEvaluatorAdmin ? zonedDateTimeToIso(newDate, newStart, timezone) : `${newDate}T${newStart}:00.000Z`,
        endIso: isEvaluatorAdmin ? zonedDateTimeToIso(newDate, newEnd, timezone) : `${newDate}T${newEnd}:00.000Z`,
        timezone,
        meetingPlatform: newPlatform,
      });
      showToast(
        `${isEvaluatorAdmin ? 'Evaluation' : 'Interview'} rescheduled and buffer re-synchronized`,
        'success'
      );
      setSelectedEvent(null);
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reschedule conflict detected', 'error');
    }
  };

  if (isRecruiter) {
    return (
      <RecruiterEvaluationSchedule
        events={events}
        clients={clients}
        clientFilter={clientFilter}
        setClientFilter={setClientFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        dateFilter={dateFilter}
        setDateFilter={setDateFilter}
        onClearFilters={() => {
          setClientFilter('All');
          setStatusFilter('All');
          setSkillFilter('');
          setAvailabilityFilter('All');
          setDateFilter('');
        }}
      />
    );
  }

  return (
    <PageTransition>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: 2.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              fontSize: { xs: '1.35rem', md: '1.7rem' },
              lineHeight: 1.2,
            }}
          >
            {isEvaluator ? 'Calendar' : isEvaluatorAdmin ? 'Calendar Management' : 'All Evaluator Calendars'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {useEvaluatorCalendarChrome
              ? evaluatorProfile
                ? `Shift: ${evaluatorProfile.shiftName} · ${formatTime12h(evaluatorProfile.workingHoursStart)} – ${formatTime12h(evaluatorProfile.workingHoursEnd)}`
                : 'View your assigned shift schedule and allotted evaluations'
              : 'Consolidated and individual evaluator schedules with client names, buffer periods, and conflict visibility'}
          </Typography>
        </Box>
        {useEvaluatorCalendarChrome ? (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}>
            {evaluatorProfile && (
              <TextField
                select
                size="small"
                label="My Status"
                value={evaluatorProfile.availabilityStatus}
                onChange={(e) => void handleQuickStatusChange(e.target.value as EvaluatorAvailabilityStatus)}
                sx={{ minWidth: 145 }}
              >
                <MenuItem value="Available">Available</MenuItem>
                <MenuItem value="Busy">Busy</MenuItem>
                <MenuItem value="Unavailable">Unavailable</MenuItem>
              </TextField>
            )}
            {isEvaluator && (
              <Button
                variant="outlined"
                color="warning"
                size="small"
                startIcon={<SwapHorizOutlinedIcon />}
                disabled={swappableInterviews.length === 0}
                onClick={() => openSwapDialog()}
              >
                Request Evaluator Swap
              </Button>
            )}
            <Button variant="contained" size="small" onClick={() => openBlockTimeDialog('meeting')}>
              Holiday / Meeting / Vacation
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center', flexShrink: 0 }}>
            <Button variant="outlined" onClick={() => setShowBufferAndAvailability((v) => !v)}>
              {showBufferAndAvailability ? 'Hide Buffers & Availability' : 'Show Buffers & Availability'}
            </Button>
          </Box>
        )}
      </Box>

      {/* Filters & Status Legend */}
      <Paper
        sx={{
          p: 1,
          mb: 2,
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
          backgroundColor: 'var(--color-bg-subtle)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 1,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1,
            flex: '1 1 720px',
            minWidth: 0,
          }}
        >
          {isAdmin && !isEvaluatorAdmin && (
            <TextField
              size="small"
              label="Search Evaluator / Candidate / Client"
              placeholder="Start typing..."
              value={evaluatorSearch}
              onChange={(e) => setEvaluatorSearch(e.target.value)}
              sx={{ minWidth: 245, flex: '1 1 245px' }}
            />
          )}
          {isAdmin && !isEvaluatorAdmin && (
            <TextField
              select
              size="small"
              label="Evaluator View"
              value={evaluatorFilter}
              onChange={(e) => setEvaluatorFilter(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="All">All Evaluators Calendar</MenuItem>
              {evaluators.map((ev) => (
                <MenuItem key={ev.id} value={ev.id}>{ev.name} (Individual)</MenuItem>
              ))}
            </TextField>
          )}

          <TextField
            select
            size="small"
            label="Client"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{
              minWidth: 150,
              width: 150,
              '& .MuiOutlinedInput-root': { height: 46 },
              '& .MuiOutlinedInput-input': { fontSize: '0.82rem', fontWeight: 500 },
              '& .MuiInputLabel-root': {
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--color-text-primary)',
              },
              '& .MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.82)',
                backgroundColor: 'var(--color-bg-subtle)',
                px: 0.5,
              },
            }}
          >
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((cl) => (
              <MenuItem key={cl.id} value={cl.id}><ClientName name={cl.name} /></MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label={useEvaluatorCalendarChrome ? 'Evaluation Status' : 'Interview Status'}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{
              minWidth: 150,
              width: 150,
              '& .MuiOutlinedInput-root': { height: 46 },
              '& .MuiOutlinedInput-input': { fontSize: '0.82rem', fontWeight: 500 },
              '& .MuiInputLabel-root': {
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--color-text-primary)',
              },
              '& .MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.82)',
                backgroundColor: 'var(--color-bg-subtle)',
                px: 0.5,
              },
            }}
          >
            {(useEvaluatorCalendarChrome
              ? ['All', 'Scheduled', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled', 'Unavailable']
              : ['All', 'Scheduled', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled', 'Buffer', 'Available', 'Unavailable']
            ).map((st) => (
              <MenuItem key={st} value={st}>{st}</MenuItem>
            ))}
          </TextField>

          {isAdmin && !isEvaluatorAdmin && (
            <TextField
              size="small"
              label="Skillset Filter"
              placeholder="e.g. Python, React..."
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              sx={{ minWidth: 160 }}
            />
          )}

          {isAdmin && !isEvaluatorAdmin && (
            <TextField select size="small" label="Availability" value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)} sx={{ minWidth: 155 }}>
              <MenuItem value="All">All Statuses</MenuItem>
              <MenuItem value="Available">Available</MenuItem>
              <MenuItem value="Unavailable">Unavailable</MenuItem>
              <MenuItem value="Busy">Busy</MenuItem>
            </TextField>
          )}

          <TextField
            size="small"
            type="date"
            label="Jump / Filter Date"
            slotProps={{ inputLabel: { shrink: true } }}
            value={dateFilter}
            sx={{
              minWidth: 165,
              width: 165,
              '& .MuiOutlinedInput-root': { height: 46 },
              '& .MuiOutlinedInput-input': { fontSize: '0.82rem', fontWeight: 500 },
              '& .MuiInputLabel-root': {
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--color-text-primary)',
              },
              '& .MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.82)',
                backgroundColor: 'var(--color-bg-subtle)',
                px: 0.5,
              },
            }}
            onChange={(e) => {
              const val = e.target.value;
              setDateFilter(val);
              if (useEvaluatorCalendarChrome && val) {
                pendingDaySelectRef.current = true;
                setFocusedDay(val);
                setSidebarScope('day');
                mainCalendarRef.current?.getApi().gotoDate(val);
              }
            }}
          />

          {isAdmin && !isEvaluatorAdmin && (
            <DateRangeFilter
              label="Schedule Date"
              appliedFrom={appliedFromDate}
              appliedTo={appliedToDate}
              onApply={(from, to) => {
                setAppliedFromDate(from);
                setAppliedToDate(to);
                if (from) setDateFilter(from);
              }}
              onClear={() => {
                setAppliedFromDate('');
                setAppliedToDate('');
                setDateFilter('');
              }}
            />
          )}

          <TextField
            select
            size="small"
            label="Timezone"
            value={timezone}
            onChange={(e) => { timezoneManuallySetRef.current = true; setTimezone(e.target.value); }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{
              minWidth: 180,
              width: 180,
              '& .MuiOutlinedInput-root': { height: 46 },
              '& .MuiOutlinedInput-input': { fontSize: '0.82rem', fontWeight: 500 },
              '& .MuiInputLabel-root': {
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--color-text-primary)',
              },
              '& .MuiInputLabel-shrink': {
                transform: 'translate(14px, -9px) scale(0.82)',
                backgroundColor: 'var(--color-bg-subtle)',
                px: 0.5,
              },
            }}
          >
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
            ))}
          </TextField>

          {useEvaluatorCalendarChrome && (
            <Tooltip title="Reset filters">
              <IconButton
                size="small"
                aria-label="Reset filters"
                onClick={() => {
                  setClientFilter('All');
                  setStatusFilter('All');
                  setDateFilter('');
                  setAppliedFromDate('');
                  setAppliedToDate('');
                  timezoneManuallySetRef.current = false;
                  setTimezone(evaluatorProfile?.timezone || currentUser?.timezone || 'UTC');
                }}
                sx={{
                  border: '1px solid var(--color-border-subtle)',
                  borderRadius: '10px',
                  backgroundColor: 'var(--color-bg-card)',
                  color: 'var(--color-text-secondary)',
                  width: 34,
                  height: 34,
                }}
              >
                <SyncOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1,
            alignItems: 'center',
            justifyContent: 'flex-end',
            flex: '0 1 auto',
            ml: 'auto',
          }}
        >
          {(useEvaluatorCalendarChrome
            ? [
                { label: 'Scheduled', color: evaluatorStatusColors.scheduled.bg },
                { label: 'In Progress', color: evaluatorStatusColors.inProgress.bg },
                { label: 'Completed', color: evaluatorStatusColors.completed.bg },
                { label: 'Unavailable / Cancelled', color: evaluatorStatusColors.unavailable.bg },
              ]
            : [
                { label: 'Scheduled', color: tokens.primarySolid },
                { label: 'In Progress', color: tokens.pending },
                { label: 'Completed', color: tokens.success },
                { label: 'Buffer Period', color: tokens.pendingBorder },
                { label: 'Available Window', color: tokens.secondary },
                { label: 'Unavailable / Cancelled', color: tokens.error },
              ]
          ).map((item) => (
            <Box key={item.label} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.45 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '2px', backgroundColor: item.color, flexShrink: 0 }} />
              <Typography variant="caption" sx={{ fontSize: '0.68rem', lineHeight: 1.2, fontWeight: 600 }} color="text.secondary">
                {item.label}
              </Typography>
            </Box>
          ))}
        </Box>
      </Paper>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: useEvaluatorCalendarChrome
            ? { xs: '1fr', lg: 'minmax(0, 3fr) minmax(320px, 2fr)' }
            : '1fr',
          gap: 2.5,
          alignItems: 'start',
        }}
      >
        <Paper
          sx={{
            p: 2,
            minWidth: 0,
            border: '1px solid var(--color-border)',
            borderRadius: '10px',
            '& .selected-eval-day': {
              backgroundColor: 'var(--color-primary-soft-bg) !important',
              boxShadow: 'inset 0 0 0 2px var(--color-primary) !important',
            },
            '& .fc .fc-event-main, & .fc .fc-daygrid-block-event .fc-event-time, & .fc .fc-daygrid-block-event .fc-event-title': {
              color: 'inherit',
            },
            ...(useEvaluatorCalendarChrome
              ? {
                  '& .fc-dayGridMonth-view .fc-scrollgrid-sync-table': {
                    tableLayout: 'fixed',
                    width: '100% !important',
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-day': {
                    width: 'calc(100% / 7)',
                    minWidth: 0,
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-day-frame': {
                    height: { xs: '72px', sm: '76px' },
                    minHeight: 0,
                    overflow: 'hidden',
                    transition: 'background-color 150ms ease',
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-day-frame:hover': {
                    backgroundColor: 'var(--color-bg-hover)',
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-day-events': {
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    paddingInline: '2px',
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-event': {
                    height: '22px',
                    minHeight: '22px',
                    maxHeight: '22px',
                    overflow: 'hidden',
                    fontSize: '0.68rem',
                    lineHeight: '22px',
                    padding: 0,
                  },
                  '& .fc-dayGridMonth-view .fc-daygrid-more-link': {
                    display: 'block',
                    height: '16px',
                    lineHeight: '16px',
                    paddingInline: '4px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  },
                }
              : {}),
          }}
        >
          <FullCalendar
            ref={mainCalendarRef}
            plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView={useEvaluatorCalendarChrome ? 'timeGridDay' : 'timeGridWeek'}
            initialDate={
              /^\d{4}-\d{2}-\d{2}$/.test(dateFilter || focusedDay || '')
                ? dateFilter || focusedDay
                : new Date().toISOString().slice(0, 10)
            }
            headerToolbar={{
              left: useEvaluatorCalendarChrome ? 'prev' : 'prev,next today',
              center: 'title',
              right: useEvaluatorCalendarChrome
                ? 'next timeGridDay,timeGridWeek,dayGridMonth,listWeek'
                : 'timeGridDay,timeGridWeek,dayGridMonth,listWeek',
            }}
            height={
              useEvaluatorCalendarChrome
                ? 'clamp(500px, calc(100vh - 300px), 620px)'
                : 640
            }
            fixedWeekCount
            dayMaxEvents={1}
            moreLinkClick="popover"
            moreLinkContent={(arg) => (
              <Box component="span" sx={{ display: 'block', width: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                +{arg.num} more
              </Box>
            )}
            timeZone={timezone === 'UTC' ? 'UTC' : 'local'}
            eventDisplay={useEvaluatorCalendarChrome ? 'block' : undefined}
            events={calendarEvents.filter(
              (ev) =>
                typeof ev.start === 'string' &&
                typeof ev.end === 'string' &&
                !Number.isNaN(Date.parse(ev.start)) &&
                !Number.isNaN(Date.parse(ev.end))
            )}
            eventContent={(arg) => {
              const record = arg.event.extendedProps.record as CalendarEventDto | undefined;
              if (!record || record.eventType !== 'interview') return arg.event.title;

              if (arg.view.type === 'dayGridMonth') {
                const dayKey = getTimezoneDateKey(record.start, timezone);
                const dayRecords = calendarEvents
                  .map((event) => event.extendedProps.record as CalendarEventDto | undefined)
                  .filter(
                    (dayRecord): dayRecord is CalendarEventDto =>
                      Boolean(dayRecord) && getTimezoneDateKey(dayRecord.start, timezone) === dayKey
                  );
                const interviewCount = dayRecords.filter((dayRecord) => dayRecord.eventType === 'interview').length;
                const unavailableCount = dayRecords.filter(
                  (dayRecord) =>
                    dayRecord.eventType === 'unavailable' ||
                    dayRecord.eventType === 'leave' ||
                    dayRecord.eventType === 'holiday'
                ).length;
                const statusCategories = Array.from(
                  new Set(dayRecords.map((dayRecord) =>
                    getEvaluatorStatusCategory(dayRecord.eventType, dayRecord.status)
                  ))
                );
                const statusPalette = getEvaluatorStatusColors(tokens);
                const statusColors: Record<'scheduled' | 'inProgress' | 'completed' | 'unavailable', string> = {
                  scheduled: statusPalette.scheduled.border,
                  inProgress: statusPalette.inProgress.border,
                  completed: statusPalette.completed.border,
                  unavailable: statusPalette.unavailable.border,
                };
                const candidateName = record.candidateName || record.title;
                const tooltipDetails = (
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>
                      {arg.timeText} {candidateName}
                    </Typography>
                    <Typography variant="caption">Client: {record.clientName || '—'}</Typography>
                    <Typography variant="caption">Status: {record.status}</Typography>
                    <Typography variant="caption">Start: {formatDateTime(record.start, timezone)}</Typography>
                    <Typography variant="caption">End: {formatDateTime(record.end, timezone)}</Typography>
                  </Box>
                );

                return (
                  <Tooltip title={tooltipDetails} arrow placement="top" enterDelay={350}>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.65,
                        width: '100%',
                        height: '22px',
                        overflow: 'hidden',
                        px: 0.75,
                        lineHeight: '22px',
                      }}
                    >
                      <Typography
                        component="span"
                        noWrap
                        sx={{ minWidth: 0, fontSize: '0.68rem', lineHeight: 'inherit', fontWeight: 700 }}
                      >
                        {interviewCount > 0
                          ? `${interviewCount} ${interviewCount === 1 ? 'Interview' : 'Interviews'}`
                          : unavailableCount === 1
                          ? 'Unavailable'
                          : `${unavailableCount} Unavailable`}
                      </Typography>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.45, flexShrink: 0 }}>
                        {statusCategories.map((category) => (
                          <Box
                            key={category}
                            sx={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              backgroundColor: statusColors[category],
                              boxShadow: '0 0 0 1px var(--color-bg-card)',
                            }}
                          />
                        ))}
                      </Box>
                    </Box>
                  </Tooltip>
                );
              }

              return (
                <Box sx={{ overflow: 'hidden', lineHeight: 1.25 }}>
                  <Typography component="span" variant="caption" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                    {arg.timeText} {record.candidateName || record.title}
                  </Typography>
                  {record.clientName && (
                    <Typography component="span" variant="caption" sx={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      Client: <ClientName name={record.clientName} />
                      {isAdmin && !useEvaluatorCalendarChrome
                        ? ` · ${record.evaluatorName} [${record.status}]`
                        : ` [${record.status}]`}
                    </Typography>
                  )}
                </Box>
              );
            }}
            dayCellContent={(arg) => {
              if (arg.view.type !== 'dayGridMonth') return arg.dayNumberText;

              return (
                <Box
                  sx={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    minHeight: 0,
                  }}
                >
                  <Box
                    component="span"
                    sx={{
                      position: 'absolute',
                      top: 4,
                      left: 6,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: arg.isToday ? 26 : 'auto',
                      height: arg.isToday ? 26 : 'auto',
                      borderRadius: arg.isToday ? '50%' : 0,
                      backgroundColor: arg.isToday ? 'var(--dk-solid, var(--color-primary))' : 'transparent',
                      color: arg.isToday ? '#fff' : 'var(--color-text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: arg.isToday ? 700 : 600,
                      lineHeight: 1,
                    }}
                  >
                    {arg.dayNumberText}
                  </Box>
                </Box>
              );
            }}
            // Avoid passing undefined FullCalendar duration/format props — they wipe defaults and crash.
            {...(useEvaluatorCalendarChrome
              ? {
                  allDaySlot: false,
                  eventTimeFormat: { hour: 'numeric', minute: '2-digit', meridiem: true, hour12: true },
                  slotHeaderFormat: { hour: 'numeric', minute: '2-digit', meridiem: true, hour12: true },
                  slotMinTime: evaluatorShiftBounds.slotMinTime,
                  slotMaxTime: evaluatorShiftBounds.slotMaxTime,
                  slotEventOverlap: false,
                  expandRows: true,
                  dayHeaderContent: (arg: { view: { type: string }; date: Date; text: string }) => {
                    if (arg.view.type === 'timeGridWeek' || arg.view.type === 'timeGridDay') {
                      const headerKey = getFcMarkerDateKey(arg.date);
                      const isSelectedDay = sidebarScope === 'day' && headerKey === (dateFilter || focusedDay);
                      return (
                        <Box
                          component="button"
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedDay(headerKey);
                            setDateFilter(headerKey);
                            setSidebarScope('day');
                          }}
                          sx={{
                            border: 'none',
                            background: isSelectedDay ? 'var(--color-primary-soft-bg)' : 'transparent',
                            color: isSelectedDay ? 'var(--color-primary)' : 'inherit',
                            fontWeight: 700,
                            fontSize: 'inherit',
                            fontFamily: 'inherit',
                            px: 1,
                            py: 0.35,
                            borderRadius: '6px',
                            cursor: 'pointer',
                            width: '100%',
                            '&:hover': {
                              backgroundColor: 'var(--color-bg-hover)',
                              color: 'var(--color-primary)',
                            },
                          }}
                          title={`Show ${isEvaluatorAdmin ? 'evaluations' : 'interviews'} on ${headerKey}`}
                        >
                          {arg.text}
                        </Box>
                      );
                    }
                    return arg.text;
                  },
                  dateClick: (arg: { allDay: boolean; view: { type: string }; dateStr: string }) => {
                    if (arg.allDay && arg.view.type !== 'dayGridMonth') return;
                    const clickedDate = arg.dateStr.slice(0, 10);
                    setFocusedDay(clickedDate);
                    setDateFilter(clickedDate);
                    setSidebarScope('day');
                  },
                  dayCellClass: (arg: { date: Date }) => {
                    if (sidebarScope !== 'day') return '';
                    const cellKey = getFcMarkerDateKey(arg.date);
                    return cellKey === (dateFilter || focusedDay) ? 'selected-eval-day' : '';
                  },
                }
              : {})}
            eventClick={handleEventClick}
            datesSet={(arg) => {
              setActiveCalendarView(arg.view.type);
              const rangeStart = getFcMarkerDateKey(arg.view.currentStart);
              const rangeEnd = getFcMarkerDateKey(arg.view.currentEnd);
              setActiveViewRange({ start: rangeStart, end: rangeEnd, title: arg.view.title });

              if (useEvaluatorCalendarChrome) {
                if (arg.view.type === 'timeGridDay') {
                  setFocusedDay(rangeStart);
                  setDateFilter('');
                  setSidebarScope('day');
                } else if (pendingDaySelectRef.current) {
                  pendingDaySelectRef.current = false;
                  setSidebarScope('day');
                } else if (arg.view.type === 'dayGridMonth') {
                  setDateFilter('');
                  setSidebarScope('month');
                } else {
                  setDateFilter('');
                  setSidebarScope('week');
                }
              }
            }}
          />
        </Paper>

        {useEvaluatorCalendarChrome && (
          <Paper
            sx={{
              p: 2,
              border: '1px solid var(--color-border)',
              borderRadius: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 1.25,
              height: 'clamp(500px, calc(100vh - 300px), 620px)',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {allottedWorkTitle}
                </Typography>
                {sidebarScope === 'day' && activeCalendarView !== 'timeGridDay' && (
                  <Button
                    size="small"
                    variant="text"
                    sx={{ minWidth: 'auto', px: 0.75, fontSize: '0.75rem' }}
                    onClick={() => {
                      setDateFilter('');
                      setSidebarScope(activeCalendarView === 'dayGridMonth' ? 'month' : 'week');
                    }}
                  >
                    {activeCalendarView === 'dayGridMonth' ? 'Full Month' : 'Full Week'}
                  </Button>
                )}
              </Box>
              <Typography variant="caption" color="text.secondary">
                {isEvaluator
                  ? 'Click any candidate link below or in the calendar to view job description, resume, join invite link, or request a swap'
                  : 'Click any candidate link below or in the calendar to view job description, resume, or join invite link'}
              </Typography>
            </Box>
            <Divider />
            {sidebarScope === 'day' && (
              <Box
                sx={{
                  p: 1.25,
                  borderRadius: '8px',
                  backgroundColor: 'var(--color-bg-subtle)',
                  border: '1px solid var(--color-border-subtle)',
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Selected date
                </Typography>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {selectedDateLabel}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                  {dailyAllottedInterviews.length}{' '}
                  {dailyAllottedInterviews.length === 1 ? 'interview' : 'interviews'}
                </Typography>
                {selectedDateStatusSummary.length > 0 && (
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.75 }}>
                    {selectedDateStatusSummary.map((item) => {
                      const statusPalette = getEvaluatorStatusColors(tokens);
                      const statusColor =
                        item.key === 'scheduled'
                          ? statusPalette.scheduled.border
                          : item.key === 'inProgress'
                          ? statusPalette.inProgress.border
                          : item.key === 'completed'
                          ? statusPalette.completed.border
                          : statusPalette.unavailable.border;
                      return (
                        <Box key={item.key} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.45 }}>
                          <Box
                            sx={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              backgroundColor: statusColor,
                            }}
                          />
                          <Typography variant="caption" color="text.secondary">
                            {item.label}: {item.count}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            )}
            <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pr: 0.5 }}>
              {dailyAllottedInterviews.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  {sidebarScope === 'week'
                    ? 'No interviews allotted this week.'
                    : sidebarScope === 'month'
                    ? 'No interviews allotted this month.'
                    : `No interviews allotted on ${selectedDateLabel || selectedDateKey}.`}
                </Typography>
              ) : (
                dailyAllottedInterviews.map((ev) => (
                <Box
                  key={ev.id}
                  onClick={() => {
                    setSelectedEvent(ev);
                    setRescheduleMode(false);
                  }}
                  sx={{
                    p: 1.5,
                    mb: 1,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                    backgroundColor: 'var(--color-bg-subtle)',
                    cursor: 'pointer',
                    '&:hover': {
                      borderColor: 'var(--color-primary)',
                      backgroundColor: 'var(--color-bg-hover)',
                    },
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.4 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-primary)', textDecoration: 'underline' }}>
                      {ev.candidateName || ev.title}
                    </Typography>
                    <StatusBadge status={ev.status} />
                  </Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {ev.appliedPosition} · Client: <strong><ClientName name={ev.clientName} /></strong>
                  </Typography>
                  <Typography variant="caption" className="font-mono-tabular" sx={{ display: 'block', fontWeight: 600, mt: 0.4 }}>
                    {formatDateTime(ev.start, timezone)} ({ev.durationMins || 60}m)
                    {ev.meetingPlatform ? ` · ${ev.meetingPlatform}` : ''}
                  </Typography>
                  {isEvaluator && ev.swapRequest && (
                    <Chip size="small" color="warning" variant="outlined" label={`Swap: ${ev.swapRequest.status}`} sx={{ mt: 0.75 }} />
                  )}
                  {isEvaluator &&
                    ev.interviewId &&
                    !['Completed', 'Cancelled'].includes(ev.status) &&
                    ev.swapRequest?.status !== 'Pending Admin Review' && (
                      <Box sx={{ mt: 1 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<SwapHorizOutlinedIcon fontSize="small" />}
                          onClick={(e) => {
                            e.stopPropagation();
                            openSwapDialog(ev.interviewId || undefined);
                          }}
                        >
                          Request Evaluator Swap
                        </Button>
                      </Box>
                    )}
                </Box>
                ))
              )}
            </Box>
          </Paper>
        )}
      </Box>

      <Dialog
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        maxWidth={isEvaluator && selectedEvent?.eventType === 'interview' ? 'md' : 'sm'}
        fullWidth
      >
        {selectedEvent && (
          isEvaluator && selectedEvent.eventType === 'interview' && selectedEvent.interviewId ? (
            <>
              <DialogTitle sx={{ fontWeight: 700 }}>
                Allotted Candidate & Evaluator Details
              </DialogTitle>
              <DialogContent dividers>
                <CandidateInterviewDetails
                  compact
                  isSubmittedToAdmin={
                    techEvaluationSheets.some((s) => s.evaluationId === selectedEvent.interviewId && s.status === 'Submitted') ||
                    feedbacks.some((f) => f.evaluationId === selectedEvent.interviewId && f.status !== 'Draft')
                  }
                  onJoinInterview={async (intId) => {
                    const res = await interviewsApi.start(intId);
                    setSelectedEvent((prev) => (prev ? { ...prev, status: res.interview.status } : prev));
                    await loadCalendar();
                  }}
                  data={{
                    interviewId: selectedEvent.interviewId,
                    candidateName: selectedEvent.candidateName || selectedEvent.title,
                    candidateEmail: selectedEvent.candidateEmail,
                    candidatePhone: selectedEvent.candidatePhone,
                    appliedPosition: selectedEvent.appliedPosition || 'Technical Interview',
                    clientName: selectedEvent.clientName,
                    status: selectedEvent.status,
                    currentEvaluatorId: selectedEvent.evaluatorId,
                    scheduledStart: selectedEvent.start,
                    scheduledEnd: selectedEvent.end,
                    durationMins: selectedEvent.durationMins,
                    timezone,
                    requiredSkills: selectedEvent.requiredSkills,
                    jobDescription: selectedEvent.jobDescription,
                    instructions: selectedEvent.instructions,
                    resumeName: selectedEvent.resumeName,
                    resumeText: selectedEvent.resumeText,
                    meetingPlatform: selectedEvent.meetingPlatform,
                    meetingLink: selectedEvent.meetingLink,
                    recruiterInviteLink: selectedEvent.recruiterInviteLink,
                    inviteSentBy: selectedEvent.inviteSentBy,
                    inviteForwardedBy: selectedEvent.inviteForwardedBy,
                    completionOutcome: selectedEvent.completionOutcome,
                    candidateDecision: selectedEvent.candidateDecision,
                    incompleteReason: selectedEvent.incompleteReason,
                    swapRequest: selectedEvent.swapRequest,
                  }}
                  displayTimezone={timezone}
                  onRequestSwap={handleEvaluatorRequestSwap}
                  onRequestReschedule={async (interviewId, reason) => {
                    await interviewsApi.requestReschedule(interviewId, reason);
                    showToast('Reschedule request sent to Tech Evaluator Admin', 'success');
                  }}
                />
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2.5 }}>
                <Button onClick={() => setSelectedEvent(null)}>Close</Button>
                <Button
                  variant="outlined"
                  onClick={() => {
                    navigate(`/my-evaluations?id=${selectedEvent.interviewId}`);
                  }}
                >
                  Open in Evaluation
                </Button>
              </DialogActions>
            </>
          ) : (
            <>
              <DialogTitle sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{selectedEvent.candidateName || selectedEvent.title}</span>
                <StatusBadge status={selectedEvent.status} />
              </DialogTitle>
              <DialogContent>
                {selectedEvent.clientName && (
                  <Chip label={<>Client: <ClientName name={selectedEvent.clientName} /></>} sx={{ mb: 1.5, fontWeight: 700 }} />
                )}
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                  Evaluator: <strong>{selectedEvent.evaluatorName}</strong>
                  {selectedEvent.appliedPosition ? ` · Position: ${selectedEvent.appliedPosition}` : ''}
                </Typography>
                <Typography variant="body2" className="font-mono-tabular" sx={{ mb: 1.5 }}>
                  {formatDateTime(selectedEvent.start, timezone)} – {formatDateTime(selectedEvent.end, timezone)}
                </Typography>
                {selectedEvent.meetingPlatform && (
                  <Alert severity="info" sx={{ mb: 1.5 }}>
                    Platform: <strong>{selectedEvent.meetingPlatform}</strong>
                    <br />
                    Link:{' '}
                    {selectedEvent.meetingLink ||
                      (isEvaluatorAdmin
                        ? 'Not configured — enter manual link in My Evaluations'
                        : 'Not configured — enter manual link in Interview Management')}
                  </Alert>
                )}

                {isAdmin && selectedEvent.interviewId && rescheduleMode && (
                  <>
                    <Divider sx={{ my: 2 }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                      {isEvaluatorAdmin
                        ? 'Reschedule Evaluation (with automatic buffer re-check)'
                        : 'Reschedule Interview (with automatic buffer re-check)'}
                    </Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                      <TextField label="Date" type="date" size="small" slotProps={{ inputLabel: { shrink: true } }} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                      <TextField select label="Platform" size="small" value={newPlatform} onChange={(e) => setNewPlatform(e.target.value as MeetingPlatformType)}>
                        {meetingApps.map(name => <MenuItem key={name} value={name}>{name}</MenuItem>)}
                      </TextField>
                      <TextField label={`Start (${isEvaluatorAdmin ? rescheduleTimezoneLabel : 'UTC'})`} type="time" size="small" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
                      <TextField label={`End (${isEvaluatorAdmin ? rescheduleTimezoneLabel : 'UTC'})`} type="time" size="small" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
                    </Box>
                  </>
                )}
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2.5 }}>
                <Button onClick={() => setSelectedEvent(null)}>Close</Button>
                {isEvaluator &&
                  !selectedEvent.interviewId &&
                  evaluatorProfile?.slots.some(
                    (s) => s.id === selectedEvent.id.replace(/^CAL-/, '') && s.slotType !== 'booked'
                  ) && (
                    <Button
                      color="error"
                      variant="outlined"
                      onClick={() => void handleRemoveAvailabilitySlot(selectedEvent.id.replace(/^CAL-/, ''))}
                    >
                      Remove from Calendar
                    </Button>
                  )}
                {selectedEvent.interviewId && (
                  <Button
                    variant="outlined"
                    onClick={() => {
                      const targetPath = isEvaluator ? `/my-evaluations?id=${selectedEvent.interviewId}` : `/interviews?id=${selectedEvent.interviewId}`;
                      navigate(targetPath);
                    }}
                  >
                    {isEvaluatorAdmin ? 'Open Evaluation Workspace' : 'Open Interview Workspace'}
                  </Button>
                )}
                {isAdmin && selectedEvent.interviewId && !rescheduleMode && (
                  <Button variant="contained" onClick={() => setRescheduleMode(true)}>
                    Reschedule
                  </Button>
                )}
                {isAdmin && selectedEvent.interviewId && rescheduleMode && (
                  <Button variant="contained" onClick={handleSaveReschedule}>
                    Save Reschedule
                  </Button>
                )}
              </DialogActions>
            </>
          )
        )}
      </Dialog>

      {useEvaluatorCalendarChrome && (
        <>
          <Dialog open={blockDialogOpen} onClose={() => setBlockDialogOpen(false)} maxWidth="sm" fullWidth>
            <form onSubmit={handleSaveBlockTime}>
              <DialogTitle sx={{ fontWeight: 700 }}>Mark Holiday / Meeting / Vacation</DialogTitle>
              <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
                <Alert severity="info">
                  Marked time off or meetings immediately block interview assignment in Tech Evaluator Admin & Recruiter calendars.
                </Alert>
                {blockError && <Alert severity="error">{blockError}</Alert>}

                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {(
                    [
                      { id: 'meeting', label: 'Meeting', defaultTitle: 'Meeting', allDay: false },
                      { id: 'holiday', label: 'Holiday', defaultTitle: 'Holiday', allDay: true },
                      { id: 'leave', label: 'Vacation / Leave', defaultTitle: 'Vacation / Leave', allDay: true },
                      { id: 'available', label: 'Extra Available Slot', defaultTitle: 'Extra Available Slot', allDay: false },
                    ] as const
                  ).map((opt) => (
                    <Chip
                      key={opt.id}
                      clickable
                      label={opt.label}
                      color={blockCategory === opt.id ? 'primary' : 'default'}
                      variant={blockCategory === opt.id ? 'filled' : 'outlined'}
                      onClick={() => {
                        setBlockCategory(opt.id);
                        setBlockAllDay(opt.allDay);
                        if (!blockTitleCustom) setBlockTitle(opt.defaultTitle);
                      }}
                    />
                  ))}
                </Box>

                <TextField
                  size="small"
                  required
                  label="Title"
                  value={blockTitle}
                  onChange={(e) => {
                    setBlockTitle(e.target.value);
                    setBlockTitleCustom(true);
                  }}
                />

                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Chip
                    size="small"
                    clickable
                    label="Specific Hours"
                    variant={!blockAllDay ? 'filled' : 'outlined'}
                    color={!blockAllDay ? 'primary' : 'default'}
                    onClick={() => setBlockAllDay(false)}
                  />
                  <Chip
                    size="small"
                    clickable
                    label="Full Day / Multi-Day"
                    variant={blockAllDay ? 'filled' : 'outlined'}
                    color={blockAllDay ? 'primary' : 'default'}
                    onClick={() => setBlockAllDay(true)}
                  />
                </Box>

                {blockAllDay ? (
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                    <TextField
                      type="date"
                      size="small"
                      required
                      label="Start Date"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={blockStartDate}
                      onChange={(e) => {
                        setBlockStartDate(e.target.value);
                        if (blockEndDate < e.target.value) setBlockEndDate(e.target.value);
                      }}
                    />
                    <TextField
                      type="date"
                      size="small"
                      required
                      label="End Date"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={blockEndDate}
                      onChange={(e) => setBlockEndDate(e.target.value)}
                    />
                  </Box>
                ) : (
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.25 }}>
                    <TextField
                      type="date"
                      size="small"
                      required
                      label="Date"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={blockStartDate}
                      onChange={(e) => {
                        setBlockStartDate(e.target.value);
                        setBlockEndDate(e.target.value);
                      }}
                    />
                    <TextField
                      type="time"
                      size="small"
                      required
                      label="Start Time"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={blockStartTime}
                      onChange={(e) => setBlockStartTime(e.target.value)}
                    />
                    <TextField
                      type="time"
                      size="small"
                      required
                      label="End Time"
                      slotProps={{ inputLabel: { shrink: true } }}
                      value={blockEndTime}
                      onChange={(e) => setBlockEndTime(e.target.value)}
                    />
                  </Box>
                )}

                <TextField
                  size="small"
                  label="Notes / Reason (Optional)"
                  placeholder="Visible to Tech Evaluator Admin & Recruiter"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                />
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={() => setBlockDialogOpen(false)}>Cancel</Button>
                <Button type="submit" variant="contained" disabled={blockSaving}>
                  {blockSaving ? 'Saving...' : 'Update Calendar'}
                </Button>
              </DialogActions>
            </form>
          </Dialog>

          {isEvaluator && (
            <Dialog open={swapDialogOpen} onClose={() => setSwapDialogOpen(false)} maxWidth="xs" fullWidth>
              <form onSubmit={handleSubmitCalendarSwap}>
                <DialogTitle sx={{ fontWeight: 700 }}>Request Evaluator Swap</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
                  <Alert severity="info">
                    Send a swap request to the Tech Evaluator Admin for an allotted interview.
                  </Alert>
                  <TextField
                    select
                    required
                    label="Select Allotted Interview"
                    value={swapInterviewId}
                    onChange={(e) => setSwapInterviewId(e.target.value)}
                  >
                    {swappableInterviews.map((ev) => (
                      <MenuItem key={ev.id} value={ev.interviewId || ''}>
                        {ev.candidateName || ev.title} · {ev.clientName} ({formatDateTime(ev.start, timezone)})
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    select
                    label="Preferred Available Evaluator (Optional)"
                    value={swapPreferredEvaluatorId}
                    onChange={(e) => setSwapPreferredEvaluatorId(e.target.value)}
                  >
                    <MenuItem value="">Let Admin choose best match</MenuItem>
                    {swapCandidateEvaluators.map((ev) => (
                      <MenuItem key={ev.id} value={ev.id}>
                        {ev.name} ({ev.skillsets.slice(0, 2).map((s) => s.skillName).join(', ')})
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Reason for Swap"
                    multiline
                    minRows={3}
                    required
                    placeholder="Explain scheduling conflict or domain mismatch..."
                    value={swapReason}
                    onChange={(e) => setSwapReason(e.target.value)}
                  />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                  <Button onClick={() => setSwapDialogOpen(false)}>Cancel</Button>
                  <Button
                    type="submit"
                    variant="contained"
                    disabled={swapSubmitting || !swapInterviewId || !swapReason.trim()}
                  >
                    {swapSubmitting ? 'Submitting...' : 'Submit Swap Request'}
                  </Button>
                </DialogActions>
              </form>
            </Dialog>
          )}
        </>
      )}
    </PageTransition>
  );
};

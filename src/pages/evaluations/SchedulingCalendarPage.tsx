import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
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
import listPlugin from '@fullcalendar/react/list';
import interactionPlugin from '@fullcalendar/react/interaction';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { calendarApi, clientsApi, evaluatorsApi, interviewsApi } from '../../services/apiClient';
import { ThemePaletteTokens } from '../../theme/theme';
import {
  CalendarEventDto,
  ClientDto,
  EvaluatorAvailabilityStatus,
  EvaluatorProfileDto,
  MeetingPlatformType,
  UserRole,
  WeeklyAvailabilityDto,
} from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';

/**
 * Consistent status-based styling ONLY.
 * Client-based calendar color coding is strictly prohibited (Sections 10.2, 13, 16.18).
 */
function getStatusEventPalette(
  eventType: CalendarEventDto['eventType'],
  status: string,
  tokens: ThemePaletteTokens
): { bg: string; border: string; text: string } {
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
      return { bg: tokens.success, border: tokens.successText, text: '#FFFFFF' };
    case 'In Progress':
      return { bg: tokens.pending, border: tokens.pendingBorder, text: '#1F1807' };
    case 'Cancelled':
      return { bg: tokens.error, border: tokens.errorText, text: '#FFFFFF' };
    case 'Scheduled':
    case 'Rescheduled':
    case 'Upcoming':
    default:
      return { bg: tokens.primarySolid, border: tokens.primaryDark, text: '#FFFFFF' };
  }
}

function getRecruiterEventPalette(status: string, tokens: ThemePaletteTokens): { bg: string; border: string; text: string } {
  if (['Pending', 'Pending Assignment', 'Evaluation Requested'].includes(status)) {
    return { bg: tokens.pendingSoft, border: tokens.pendingBorder, text: tokens.textPrimary };
  }
  return getStatusEventPalette('interview', status, tokens);
}

const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface RecruiterEvaluationScheduleProps {
  events: CalendarEventDto[];
  clients: ClientDto[];
  evaluators: Array<{ id: string; name: string; availabilityStatus: string; timezone: string }>;
  clientFilter: string;
  setClientFilter: (value: string) => void;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  evaluatorFilter: string;
  setEvaluatorFilter: (value: string) => void;
  dateFilter: string;
  setDateFilter: (value: string) => void;
  onClearFilters: () => void;
}

const getLocalDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatScheduleTime = (value: string): string =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));

const RecruiterEvaluationSchedule: React.FC<RecruiterEvaluationScheduleProps> = ({
  events,
  clients,
  evaluators,
  clientFilter,
  setClientFilter,
  statusFilter,
  setStatusFilter,
  evaluatorFilter,
  setEvaluatorFilter,
  dateFilter,
  setDateFilter,
  onClearFilters,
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
      if (evaluatorFilter !== 'All' && event.evaluatorId !== evaluatorFilter) return false;
      return true;
    });
  }, [candidateSearch, clientFilter, evaluatorFilter, events, statusFilter]);

  const today = getLocalDateKey(new Date());
  const todayCount = filteredEvents.filter((event) => getLocalDateKey(new Date(event.start)) === today).length;
  const scheduledCount = filteredEvents.filter((event) => ['Scheduled', 'Rescheduled'].includes(event.status)).length;
  const upcomingCount = filteredEvents.filter((event) =>
    getLocalDateKey(new Date(event.start)) >= today && !['Completed', 'Cancelled'].includes(event.status)
  ).length;
  const pendingCount = filteredEvents.filter((event) =>
    ['Pending', 'Pending Assignment', 'Evaluation Requested'].includes(event.status)
  ).length;
  const selectedDateEvents = filteredEvents.filter((event) => getLocalDateKey(new Date(event.start)) === selectedDate);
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
    setSelectedDate(getLocalDateKey(new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)));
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
    { label: 'Scheduled Evaluations', count: scheduledCount, color: tokens.secondary },
    { label: 'Upcoming Evaluations', count: upcomingCount, color: tokens.success },
    { label: 'Pending Evaluations', count: pendingCount, color: tokens.pending },
  ];

  return (
    <PageTransition>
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

      <Paper sx={{ p: 1.75, mb: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' }, gap: 1.25, alignItems: 'center' }}>
          <TextField
            size="small"
            label="Search candidate"
            placeholder="Candidate name"
            value={candidateSearch}
            onChange={(event) => setCandidateSearch(event.target.value)}
          />
          <TextField select size="small" label="Client" value={clientFilter} onChange={(event) => setClientFilter(event.target.value)}>
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((client) => <MenuItem key={client.id} value={client.id}>{client.name}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Evaluation Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {['All', 'Scheduled', 'In Progress', 'Completed', 'Pending', 'Pending Assignment', 'Evaluation Requested', 'Rescheduled', 'Cancelled'].map((status) => (
              <MenuItem key={status} value={status}>{status === 'All' ? 'All Statuses' : status}</MenuItem>
            ))}
          </TextField>
          <TextField select size="small" label="Evaluator" value={evaluatorFilter} onChange={(event) => setEvaluatorFilter(event.target.value)}>
            <MenuItem value="All">All Evaluators</MenuItem>
            {evaluators.map((evaluator) => <MenuItem key={evaluator.id} value={evaluator.id}>{evaluator.name}</MenuItem>)}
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
            <Button size="small" onClick={clearFilters} sx={{ whiteSpace: 'nowrap' }}>Clear Filters</Button>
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
                      {record.clientName}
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
                <Typography variant="body2">No evaluations scheduled for this date and client.</Typography>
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
                    {event.clientName || 'Client not specified'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                    Date: {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(event.start))}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontWeight: 600 }}>
                    Time: {formatScheduleTime(event.start)} – {formatScheduleTime(event.end)}
                  </Typography>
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
                Client: {selectedEvent.clientName || 'Not specified'}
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
    </PageTransition>
  );
};

export const SchedulingCalendarPage: React.FC = () => {
  const { currentUser, evaluatorId } = useAuth();
  const { tokens } = useAppTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;
  const isAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN || currentUser?.role === UserRole.MAIN_ADMIN;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isRecruiter = currentUser?.role === UserRole.RECRUITER;

  const [events, setEvents] = useState<CalendarEventDto[]>([]);
  const [evaluators, setEvaluators] = useState<Array<{ id: string; name: string; availabilityStatus: string; timezone: string }>>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);

  // Evaluator availability management inside Calendar
  const [myProfile, setMyProfile] = useState<EvaluatorProfileDto | null>(null);
  const [availabilityStatus, setAvailabilityStatus] = useState<EvaluatorAvailabilityStatus>('Available');
  const [weeklyDays, setWeeklyDays] = useState<WeeklyAvailabilityDto[]>([]);
  const [weeklyDialogOpen, setWeeklyDialogOpen] = useState(false);
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [slotType, setSlotType] = useState<'available' | 'unavailable' | 'leave' | 'holiday'>('available');
  const [slotTitle, setSlotTitle] = useState('Open Evaluation Window');
  const [slotDate, setSlotDate] = useState('2026-12-12');
  const [endDate, setEndDate] = useState('2026-12-12');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('12:30');
  const [slotReason, setSlotReason] = useState('');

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
  const [showBufferAndAvailability, setShowBufferAndAvailability] = useState(true);

  const [selectedEvent, setSelectedEvent] = useState<CalendarEventDto | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [newDate, setNewDate] = useState('2026-12-12');
  const [newStart, setNewStart] = useState('10:00');
  const [newEnd, setNewEnd] = useState('11:00');
  const [newPlatform, setNewPlatform] = useState<MeetingPlatformType>('Zoom');

  const loadCalendar = useCallback(async () => {
    try {
      const [calRes, clRes] = await Promise.all([
        calendarApi.getCalendar({
          evaluatorId: (isAdmin || isRecruiter) && evaluatorFilter !== 'All' ? evaluatorFilter : undefined,
          clientId: clientFilter !== 'All' ? clientFilter : undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          skill: skillFilter.trim() || undefined,
          availabilityStatus: isAdmin && availabilityFilter !== 'All' ? availabilityFilter : undefined,
          date: isRecruiter ? undefined : dateFilter || undefined,
        }),
        clientsApi.list(),
      ]);
      setEvents(calRes.events);
      setEvaluators(calRes.evaluators);
      setClients(clRes.clients);

      if (isEvaluator) {
        const targetId = evaluatorId || calRes.evaluatorId;
        if (targetId) {
          const evRes = await evaluatorsApi.get(targetId);
          setMyProfile(evRes.evaluator);
          setAvailabilityStatus(evRes.evaluator.availabilityStatus);
          setWeeklyDays(
            ALL_DAYS.map((day) => {
              const found = evRes.evaluator.weeklyAvailability.find((w) => w.dayOfWeek === day);
              return (
                found || {
                  id: day,
                  dayOfWeek: day,
                  startTime: evRes.evaluator.workingHoursStart || '09:30',
                  endTime: evRes.evaluator.workingHoursEnd || '18:30',
                  isAvailable: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].includes(day),
                  timezone: evRes.evaluator.timezone,
                }
              );
            })
          );
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load calendar', 'error');
    }
  }, [isAdmin, isEvaluator, isRecruiter, evaluatorId, evaluatorFilter, clientFilter, statusFilter, skillFilter, availabilityFilter, dateFilter, showToast]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const calendarEvents = useMemo(() => {
    return events
      .filter((ev) => showBufferAndAvailability || ev.eventType === 'interview')
      .filter((ev) => {
        const date = ev.start.slice(0, 10);
        return (!appliedFromDate || date >= appliedFromDate) &&
          (!appliedToDate || date <= appliedToDate);
      })
      .filter((ev) => {
        const query = evaluatorSearch.trim().toLowerCase();
        if (!query) return true;
        return (
          ev.evaluatorName.toLowerCase().includes(query) ||
          (ev.candidateName || '').toLowerCase().includes(query) ||
          (ev.clientName || '').toLowerCase().includes(query)
        );
      })
      .map((ev) => {
        const pal = getStatusEventPalette(ev.eventType, ev.status, tokens);
        const label = ev.evaluatorName || ev.title;

        return {
          id: ev.id,
          title: label,
          start: ev.start,
          end: ev.end,
          backgroundColor: pal.bg,
          borderColor: pal.border,
          textColor: pal.text,
          extendedProps: { record: ev },
        };
      });
  }, [events, showBufferAndAvailability, evaluatorSearch, isAdmin, tokens, appliedFromDate, appliedToDate]);

  const handleEventClick: NonNullable<React.ComponentProps<typeof FullCalendar>['eventClick']> = (arg) => {
    const rec = arg.event.extendedProps?.record as CalendarEventDto | undefined;
    if (!rec) return;
    setSelectedEvent(rec);
    setRescheduleMode(false);
    setNewDate(rec.start.slice(0, 10));
    setNewStart(rec.start.slice(11, 16));
    setNewEnd(rec.end.slice(11, 16));
    setNewPlatform(rec.meetingPlatform || 'Zoom');
  };

  const handleSaveReschedule = async () => {
    if (!selectedEvent?.interviewId) return;
    try {
      await interviewsApi.assignAndSchedule(selectedEvent.interviewId, {
        evaluatorId: selectedEvent.evaluatorId,
        startIso: `${newDate}T${newStart}:00.000Z`,
        endIso: `${newDate}T${newEnd}:00.000Z`,
        timezone,
        meetingPlatform: newPlatform,
      });
      showToast('Interview rescheduled and buffer re-synchronized', 'success');
      setSelectedEvent(null);
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reschedule conflict detected', 'error');
    }
  };

  const handleSaveWeeklyAvailability = async () => {
    if (!myProfile) return;
    try {
      await evaluatorsApi.updateWeeklyAvailability(myProfile.id, {
        availabilityStatus,
        timezone,
        days: weeklyDays.map((d) => ({
          dayOfWeek: d.dayOfWeek,
          startTime: d.startTime,
          endTime: d.endTime,
          isAvailable: d.isAvailable,
        })),
      });
      showToast('Availability & working schedule updated', 'success');
      setWeeklyDialogOpen(false);
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update availability', 'error');
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myProfile) return;
    const startIso = `${slotDate}T${startTime}:00.000Z`;
    const endIso = `${endDate || slotDate}T${endTime}:00.000Z`;
    if (new Date(endIso) <= new Date(startIso)) {
      showToast('End time must be after start time.', 'error');
      return;
    }
    try {
      await evaluatorsApi.addSlot(myProfile.id, {
        title: slotTitle.trim() || slotType,
        slotType,
        start: startIso,
        end: endIso,
        timezone,
        reason: slotReason.trim(),
      });
      showToast(`Added ${slotType} window to calendar`, 'success');
      setSlotModalOpen(false);
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Conflict adding availability slot', 'error');
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!myProfile) return;
    try {
      await evaluatorsApi.deleteSlot(myProfile.id, slotId);
      showToast('Availability slot removed', 'info');
      await loadCalendar();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete slot', 'error');
    }
  };

  if (isRecruiter) {
    return (
      <RecruiterEvaluationSchedule
        events={events}
        clients={clients}
        evaluators={evaluators}
        clientFilter={clientFilter}
        setClientFilter={setClientFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        evaluatorFilter={evaluatorFilter}
        setEvaluatorFilter={setEvaluatorFilter}
        dateFilter={dateFilter}
        setDateFilter={setDateFilter}
        onClearFilters={() => {
          setClientFilter('All');
          setStatusFilter('All');
          setEvaluatorFilter('All');
          setSkillFilter('');
          setAvailabilityFilter('All');
          setDateFilter('');
        }}
      />
    );
  }

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isEvaluator ? 'Calendar' : 'All Evaluator Calendars'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isEvaluator
              ? 'View scheduled interviews, buffer periods, and manage your availability windows, working hours, leave, and blocked slots'
              : 'Consolidated and individual evaluator schedules with client names, buffer periods, and conflict visibility'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25 }}>
          {isEvaluator && myProfile && (
            <>
              <Button variant="outlined" startIcon={<EventAvailableOutlinedIcon />} onClick={() => setWeeklyDialogOpen(true)}>
                Working Hours ({availabilityStatus})
              </Button>
              <Button variant="contained" startIcon={<AddIcon />} onClick={() => setSlotModalOpen(true)}>
                Add Availability / Leave / Block
              </Button>
            </>
          )}
          <Button variant="outlined" onClick={() => setShowBufferAndAvailability((v) => !v)}>
            {showBufferAndAvailability ? 'Hide Buffers & Availability' : 'Show Buffers & Availability'}
          </Button>
        </Box>
      </Box>

      {/* Filters & Status Legend */}
      <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 1.75 }}>
          {isAdmin && (
            <TextField
              size="small"
              label="Search Evaluator / Candidate / Client"
              placeholder="Start typing..."
              value={evaluatorSearch}
              onChange={(e) => setEvaluatorSearch(e.target.value)}
              sx={{ minWidth: 245, flex: '1 1 245px' }}
            />
          )}
          {isAdmin && (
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

          <TextField select size="small" label="Client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} sx={{ minWidth: 185 }}>
            <MenuItem value="All">All Clients</MenuItem>
            {clients.map((cl) => (
              <MenuItem key={cl.id} value={cl.id}>{cl.name}</MenuItem>
            ))}
          </TextField>

          <TextField select size="small" label="Interview Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 165 }}>
            {['All', 'Scheduled', 'In Progress', 'Completed', 'Rescheduled', 'Cancelled', 'Buffer', 'Available', 'Unavailable'].map((st) => (
              <MenuItem key={st} value={st}>{st}</MenuItem>
            ))}
          </TextField>

          <TextField
            size="small"
            label="Skillset Filter"
            placeholder="e.g. Python, React..."
            value={skillFilter}
            onChange={(e) => setSkillFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          />

          {isAdmin && (
            <TextField select size="small" label="Availability" value={availabilityFilter} onChange={(e) => setAvailabilityFilter(e.target.value)} sx={{ minWidth: 155 }}>
              <MenuItem value="All">All Statuses</MenuItem>
              <MenuItem value="Available">Available</MenuItem>
              <MenuItem value="Unavailable">Unavailable</MenuItem>
              <MenuItem value="Busy">Busy</MenuItem>
            </TextField>
          )}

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

          <TextField select size="small" label="Timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)} sx={{ minWidth: 195 }}>
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
            ))}
          </TextField>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
            Status Indicators (Consistent styling — no client color coding):
          </Typography>
          {[
            { label: 'Scheduled', color: tokens.primarySolid },
            { label: 'In Progress', color: tokens.pending },
            { label: 'Completed', color: tokens.success },
            { label: 'Buffer Period', color: tokens.pendingBorder },
            { label: 'Available Window', color: tokens.secondary },
            { label: 'Unavailable / Cancelled', color: tokens.error },
          ].map((item) => (
            <Box key={item.label} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}>
              <Box sx={{ width: 10, height: 10, borderRadius: '3px', backgroundColor: item.color }} />
              <Typography variant="caption" color="text.secondary">{item.label}</Typography>
            </Box>
          ))}
        </Box>
      </Paper>

      <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box
          sx={{
            '& .fc': { fontSize: '0.78rem' },
            '& .fc-toolbar': { mb: 2, alignItems: 'center', gap: 1 },
            '& .fc-toolbar-chunk': { display: 'flex', alignItems: 'center', gap: 0.75 },
            '& .fc-toolbar-title': { fontSize: { xs: '1.05rem', md: '1.25rem' }, fontWeight: 800, letterSpacing: '-0.01em' },
            '& .fc-button': {
              height: 34,
              borderRadius: '7px',
              border: '1px solid var(--color-border)',
              textTransform: 'none',
              boxShadow: 'none',
              fontSize: '0.78rem',
              fontWeight: 700,
            },
            '& .fc-button-primary': {
              backgroundColor: 'var(--color-bg-card)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text-primary)',
            },
            '& .fc-button-primary:hover': {
              backgroundColor: 'var(--color-bg-subtle)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text-primary)',
            },
            '& .fc-button-primary:not(:disabled).fc-button-active': {
              backgroundColor: 'var(--color-primary)',
              borderColor: 'var(--color-primary)',
              color: '#FFFFFF',
            },
            '& .fc-today': { backgroundColor: 'color-mix(in srgb, var(--color-primary) 5%, transparent)' },
            '& .fc-day-today .fc-col-header-cell-cushion': {
              color: 'var(--color-primary)',
              fontWeight: 900,
            },
            '& .fc-theme-standard td, & .fc-theme-standard th': { borderColor: 'var(--color-border-subtle)' },
            '& .fc-col-header-cell-cushion': { py: 1, fontSize: '0.75rem', fontWeight: 750, textDecoration: 'none' },
            '& .fc-timegrid-slot-label-cushion': { fontSize: '0.72rem', color: 'var(--color-text-secondary)' },
            '& .fc-event': {
              borderRadius: '6px',
              borderLeftWidth: '3px',
              boxShadow: '0 1px 4px rgba(31, 24, 27, 0.10)',
              cursor: 'pointer',
              overflow: 'hidden',
            },
            '& .fc-timegrid-event': { margin: '1px 3px' },
            '& .fc-event-main': { minWidth: 0, overflow: 'hidden' },
            '& .fc-event-title': { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
          }}
        >
          <FullCalendar
            plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView={isEvaluator ? 'timeGridDay' : 'timeGridWeek'}
            initialDate={dateFilter || new Date()}
            nowIndicator
            headerToolbar={{
              left: 'prev,next today',
              center: 'title',
              right: 'timeGridDay,timeGridWeek,dayGridMonth,listWeek',
            }}
            height={640}
            timeZone={timezone === 'UTC' ? 'UTC' : 'local'}
            events={calendarEvents}
            eventClick={handleEventClick}
            eventContent={(arg) => {
              const rec = arg.event.extendedProps?.record as CalendarEventDto | undefined;
              if (!rec) return null;
              const evaluatorName = rec.evaluatorName || arg.event.title;
              const status = rec.eventType === 'buffer'
                ? 'Buffer'
                : rec.eventType === 'available'
                ? 'Available'
                : rec.eventType === 'unavailable' || rec.eventType === 'leave' || rec.eventType === 'holiday'
                ? 'Unavailable'
                : rec.status;

              return (
                <Box sx={{ px: 0.45, py: 0.25, minWidth: 0, lineHeight: 1.1, overflow: 'hidden' }}>
                  <Typography
                    component="div"
                    sx={{ fontSize: '0.69rem', fontWeight: 900, lineHeight: 1.12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {evaluatorName}
                  </Typography>
                  {rec.eventType === 'interview' && (
                    <Typography
                      component="div"
                      sx={{ mt: 0.15, fontSize: '0.62rem', lineHeight: 1.15, opacity: 0.92, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {rec.candidateName || 'Candidate'} · {rec.clientName || 'Client'}
                    </Typography>
                  )}
                  <Typography
                    component="div"
                    sx={{ mt: 0.15, fontSize: '0.61rem', lineHeight: 1.1, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {arg.timeText}{status ? ` · ${status}` : ''}
                  </Typography>
                </Box>
              );
            }}
          />
        </Box>
      </Paper>

      <Drawer
        anchor="right"
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        slotProps={{ paper: { sx: { width: { xs: '94vw', sm: 440 }, p: 0 } } }}
      >
        {selectedEvent && (
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ px: 3, py: 2.5, borderBottom: '1px solid var(--color-border)' }}>
              <Typography variant="overline" sx={{ color: 'var(--color-primary)', fontWeight: 900, letterSpacing: '0.08em' }}>
                {selectedEvent.eventType === 'interview' ? 'Interview Schedule' : selectedEvent.eventType === 'buffer' ? 'Interview Buffer' : 'Availability Slot'}
              </Typography>
              <Typography variant="h5" sx={{ mt: 0.25, fontWeight: 900, lineHeight: 1.2 }}>
                {selectedEvent.evaluatorName}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {selectedEvent.evaluatorAvailabilityStatus} · {selectedEvent.evaluatorTimezone}
              </Typography>
              <Box sx={{ mt: 1.25 }}>
                <StatusBadge status={selectedEvent.status} size="md" />
              </Box>
            </Box>

            <Box sx={{ px: 3, py: 2.25, display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto' }}>
              {selectedEvent.eventType === 'interview' && (
                <Box sx={{ p: 1.5, borderRadius: '8px', backgroundColor: 'var(--color-bg-subtle)', border: '1px solid var(--color-border-subtle)' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>Candidate</Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{selectedEvent.candidateName || 'Not assigned'}</Typography>
                  {selectedEvent.clientName && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
                      {selectedEvent.clientName}
                    </Typography>
                  )}
                </Box>
              )}

              {selectedEvent.appliedPosition && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Job Role</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedEvent.appliedPosition}</Typography>
                </Box>
              )}

              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Interview Timing</Typography>
                <Typography variant="body2" sx={{ fontWeight: 800 }}>
                  {formatDateTime(selectedEvent.start, timezone)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Ends {formatDateTime(selectedEvent.end, timezone)}
                </Typography>
              </Box>

              {selectedEvent.durationMins && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Duration</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedEvent.durationMins} minutes</Typography>
                </Box>
              )}

              {selectedEvent.clientName && selectedEvent.eventType !== 'interview' && (
                <Box>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.35 }}>Client</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedEvent.clientName}</Typography>
                </Box>
              )}

              {selectedEvent.meetingPlatform && (
                <Alert severity="info" sx={{ borderRadius: '8px' }}>
                  <Typography variant="caption" sx={{ display: 'block', fontWeight: 800 }}>Meeting Platform</Typography>
                  {selectedEvent.meetingPlatform}
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.35 }}>
                    {selectedEvent.meetingLink || 'Manual meeting link not configured'}
                  </Typography>
                </Alert>
              )}

              {isAdmin && !isEvaluatorAdmin && selectedEvent.interviewId && rescheduleMode && (
                <>
                  <Divider />
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    Reschedule Interview
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                    <TextField label="Date" type="date" size="small" slotProps={{ inputLabel: { shrink: true } }} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
                    <TextField select label="Platform" size="small" value={newPlatform} onChange={(e) => setNewPlatform(e.target.value as MeetingPlatformType)}>
                      <MenuItem value="Zoom">Zoom</MenuItem>
                      <MenuItem value="Microsoft Teams">Microsoft Teams</MenuItem>
                      <MenuItem value="Google Meet">Google Meet</MenuItem>
                    </TextField>
                    <TextField label="Start (UTC)" type="time" size="small" value={newStart} onChange={(e) => setNewStart(e.target.value)} />
                    <TextField label="End (UTC)" type="time" size="small" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} />
                  </Box>
                </>
              )}
            </Box>

            <Box sx={{ mt: 'auto', p: 2.25, borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 1 }}>
              <Button onClick={() => setSelectedEvent(null)}>Close</Button>
              {selectedEvent.interviewId && !isEvaluatorAdmin && (
                <Button
                  variant="outlined"
                  onClick={() => {
                    const targetPath = isEvaluator ? `/my-evaluations?id=${selectedEvent.interviewId}` : `/interviews?id=${selectedEvent.interviewId}`;
                    navigate(targetPath);
                  }}
                >
                  Open Interview Workspace
                </Button>
              )}
              {isAdmin && !isEvaluatorAdmin && selectedEvent.interviewId && !rescheduleMode && (
                <Button variant="contained" onClick={() => setRescheduleMode(true)}>
                  Reschedule
                </Button>
              )}
              {isAdmin && !isEvaluatorAdmin && selectedEvent.interviewId && rescheduleMode && (
                <Button variant="contained" onClick={handleSaveReschedule}>
                  Save Reschedule
                </Button>
              )}
            </Box>
          </Box>
        )}
      </Drawer>

      {isEvaluator && myProfile && (
        <Paper sx={{ p: 2, mt: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Availability Windows, Blocked Times & Leave
            </Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" variant="outlined" onClick={() => setWeeklyDialogOpen(true)}>
                Edit Working Hours
              </Button>
              <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={() => setSlotModalOpen(true)}>
                Add Slot / Leave
              </Button>
            </Box>
          </Box>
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
                {myProfile.slots.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 2.5, color: 'var(--color-text-secondary)' }}>
                      No custom availability slots, leave blocks, or bookings recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  myProfile.slots.map((s) => (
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
                          <Typography variant="caption" color="text.secondary">{s.reason}</Typography>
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

      {isEvaluator && (
        <>
          <Dialog open={weeklyDialogOpen} onClose={() => setWeeklyDialogOpen(false)} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 700 }}>Working Hours & Availability Status</DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
              <TextField
                select
                size="small"
                label="Availability Status"
                value={availabilityStatus}
                onChange={(e) => setAvailabilityStatus(e.target.value as EvaluatorAvailabilityStatus)}
              >
                <MenuItem value="Available">Available</MenuItem>
                <MenuItem value="Unavailable">Unavailable</MenuItem>
                <MenuItem value="Busy">Busy</MenuItem>
              </TextField>

              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700 }}>Day</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>From</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Until</TableCell>
                      <TableCell sx={{ fontWeight: 700 }} align="center">Working</TableCell>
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
                          <Switch
                            size="small"
                            checked={row.isAvailable}
                            onChange={(e) =>
                              setWeeklyDays((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, isAvailable: e.target.checked } : d))
                              )
                            }
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setWeeklyDialogOpen(false)}>Cancel</Button>
              <Button variant="contained" startIcon={<SaveOutlinedIcon />} onClick={handleSaveWeeklyAvailability}>
                Save Working Schedule
              </Button>
            </DialogActions>
          </Dialog>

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
        </>
      )}
    </PageTransition>
  );
};

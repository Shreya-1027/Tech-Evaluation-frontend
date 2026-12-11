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
  MenuItem,
  Paper,
  TextField,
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
import { calendarApi, clientsApi, interviewsApi } from '../../services/apiClient';
import { ThemePaletteTokens } from '../../theme/theme';
import { CalendarEventDto, ClientDto, MeetingPlatformType, UserRole } from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';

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

export const SchedulingCalendarPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { tokens } = useAppTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;
  const isAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN || currentUser?.role === UserRole.MAIN_ADMIN;

  const [events, setEvents] = useState<CalendarEventDto[]>([]);
  const [evaluators, setEvaluators] = useState<Array<{ id: string; name: string; availabilityStatus: string; timezone: string }>>([]);
  const [clients, setClients] = useState<ClientDto[]>([]);

  const [evaluatorFilter, setEvaluatorFilter] = useState('All');
  const [clientFilter, setClientFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [skillFilter, setSkillFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('');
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
          evaluatorId: isAdmin && evaluatorFilter !== 'All' ? evaluatorFilter : undefined,
          clientId: clientFilter !== 'All' ? clientFilter : undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          skill: skillFilter.trim() || undefined,
          availabilityStatus: isAdmin && availabilityFilter !== 'All' ? availabilityFilter : undefined,
          date: dateFilter || undefined,
        }),
        clientsApi.list(),
      ]);
      setEvents(calRes.events);
      setEvaluators(calRes.evaluators);
      setClients(clRes.clients);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load calendar', 'error');
    }
  }, [isAdmin, evaluatorFilter, clientFilter, statusFilter, skillFilter, availabilityFilter, dateFilter, showToast]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const calendarEvents = useMemo(() => {
    return events
      .filter((ev) => showBufferAndAvailability || ev.eventType === 'interview')
      .map((ev) => {
        const pal = getStatusEventPalette(ev.eventType, ev.status, tokens);
        // Always include Client Name as text (never client-based colors)
        const label =
          ev.eventType === 'interview'
            ? isAdmin
              ? `${ev.candidateName || ev.title} · Client: ${ev.clientName} · ${ev.evaluatorName} [${ev.status}]`
              : `${ev.candidateName || ev.title} · Client: ${ev.clientName} [${ev.status}]`
            : ev.eventType === 'buffer'
            ? `${ev.title}${isAdmin ? ` (${ev.evaluatorName})` : ''}`
            : `${ev.title}${isAdmin ? ` (${ev.evaluatorName})` : ''}`;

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
  }, [events, showBufferAndAvailability, isAdmin, tokens]);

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

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isEvaluator ? 'My Daily Work Calendar' : 'All Evaluator Calendars'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isEvaluator
              ? 'Strictly scoped to your own scheduled interviews, buffer periods, available windows, and blocked slots'
              : 'Consolidated and individual evaluator schedules with client names, buffer periods, and conflict visibility'}
          </Typography>
        </Box>
        <Button variant="outlined" onClick={() => setShowBufferAndAvailability((v) => !v)}>
          {showBufferAndAvailability ? 'Hide Buffers & Availability' : 'Show Buffers & Availability'}
        </Button>
      </Box>

      {/* Filters & Status Legend */}
      <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 1.75 }}>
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

          <TextField
            size="small"
            type="date"
            label="Jump / Filter Date"
            slotProps={{ inputLabel: { shrink: true } }}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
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
        <FullCalendar
          plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView={isEvaluator ? 'timeGridDay' : 'timeGridWeek'}
          initialDate={dateFilter || '2026-12-11'}
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth,listWeek',
          }}
          height={640}
          timeZone={timezone === 'UTC' ? 'UTC' : 'local'}
          events={calendarEvents}
          eventClick={handleEventClick}
        />
      </Paper>

      <Dialog open={Boolean(selectedEvent)} onClose={() => setSelectedEvent(null)} maxWidth="sm" fullWidth>
        {selectedEvent && (
          <>
            <DialogTitle sx={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>{selectedEvent.candidateName || selectedEvent.title}</span>
              <StatusBadge status={selectedEvent.status} />
            </DialogTitle>
            <DialogContent>
              {selectedEvent.clientName && (
                <Chip label={`Client: ${selectedEvent.clientName}`} sx={{ mb: 1.5, fontWeight: 700 }} />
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
                  Link: {selectedEvent.meetingLink || 'Not configured — enter manual link in Interview Management'}
                </Alert>
              )}

              {isAdmin && selectedEvent.interviewId && rescheduleMode && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                    Reschedule Interview (with automatic buffer re-check)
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
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedEvent(null)}>Close</Button>
              {selectedEvent.interviewId && (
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
        )}
      </Dialog>
    </PageTransition>
  );
};

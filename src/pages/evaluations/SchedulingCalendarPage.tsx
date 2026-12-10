import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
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
import { useAppState } from '../../context/AppStateContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { ThemePaletteTokens } from '../../theme/theme';
import { EvaluationRecord } from '../../types';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';

function getCalendarEventPalette(status: string, tokens: ThemePaletteTokens): { bg: string; border: string; text: string } {
  switch (status) {
    case 'Approved':
    case 'Report Generated':
    case 'Completed':
      return { bg: tokens.success, border: tokens.successText, text: '#FFFFFF' };
    case 'Scheduled':
    case 'Assigned':
      return { bg: tokens.primarySolid, border: tokens.primaryDark, text: '#FFFFFF' };
    case 'Awaiting Feedback':
    case 'Feedback Submitted':
    case 'Under Review':
      return { bg: tokens.pending, border: tokens.pendingBorder, text: '#1F1807' };
    case 'Correction Required':
    case 'Cancelled':
      return { bg: tokens.error, border: tokens.errorText, text: '#FFFFFF' };
    default:
      return { bg: tokens.textSecondary, border: tokens.textMuted, text: '#FFFFFF' };
  }
}

export const SchedulingCalendarPage: React.FC = () => {
  const { evaluations, evaluators, departments, availabilitySlots, assignAndScheduleEvaluation, checkConflict } =
    useAppState();
  const { tokens } = useAppTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [evaluatorFilter, setEvaluatorFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [marketFilter, setMarketFilter] = useState('All');
  const [timezone, setTimezone] = useState('UTC');
  const [showAvailableSlots, setShowAvailableSlots] = useState(true);

  const [selectedEval, setSelectedEval] = useState<EvaluationRecord | null>(null);
  const [rescheduleMode, setRescheduleMode] = useState(false);
  const [newDate, setNewDate] = useState('2026-12-10');
  const [newStart, setNewStart] = useState('10:00');
  const [newEnd, setNewEnd] = useState('11:00');

  const events = useMemo(() => {
    const evalEvents = evaluations
      .filter((ev) => {
        if (!ev.scheduledStart) return false;
        if (evaluatorFilter !== 'All' && ev.evaluatorId !== evaluatorFilter) return false;
        if (deptFilter !== 'All' && ev.department !== deptFilter) return false;
        if (marketFilter !== 'All' && ev.market !== marketFilter) return false;
        return true;
      })
      .map((ev) => {
        const pal = getCalendarEventPalette(ev.status, tokens);
        return {
          id: ev.id,
          title: `${ev.candidateName} (${ev.evaluatorName || 'TBD'})`,
          start: ev.scheduledStart!,
          end: ev.scheduledEnd || ev.scheduledStart!,
          backgroundColor: pal.bg,
          borderColor: pal.border,
          textColor: pal.text,
          extendedProps: { kind: 'evaluation', record: ev },
        };
      });

    const availEvents = showAvailableSlots
      ? availabilitySlots
          .filter((s) => {
            if (evaluatorFilter !== 'All' && s.evaluatorId !== evaluatorFilter) return false;
            const owner = evaluators.find((e) => e.id === s.evaluatorId);
            if (deptFilter !== 'All' && owner?.department !== deptFilter) return false;
            if (marketFilter !== 'All' && owner?.market !== marketFilter) return false;
            return true;
          })
          .map((s) => {
            const owner = evaluators.find((e) => e.id === s.evaluatorId);
            return {
              id: s.id,
              title: `${owner?.name.split(' ')[0] || 'Eval'}: ${s.title}`,
              start: s.start,
              end: s.end,
              backgroundColor: s.type === 'available' ? tokens.secondarySoft : tokens.errorSoft,
              borderColor: s.type === 'available' ? tokens.secondary : tokens.error,
              textColor: s.type === 'available' ? tokens.textPrimary : tokens.errorText,
              extendedProps: { kind: 'slot' },
            };
          })
      : [];

    return [...evalEvents, ...availEvents];
  }, [evaluations, availabilitySlots, evaluators, evaluatorFilter, deptFilter, marketFilter, showAvailableSlots, tokens]);

  const conflictCheck = useMemo(() => {
    if (!selectedEval || !rescheduleMode || !selectedEval.evaluatorId) return { conflict: false };
    return checkConflict(
      selectedEval.evaluatorId,
      `${newDate}T${newStart}:00Z`,
      `${newDate}T${newEnd}:00Z`,
      selectedEval.id
    );
  }, [selectedEval, rescheduleMode, newDate, newStart, newEnd, checkConflict]);

  const handleEventClick: NonNullable<React.ComponentProps<typeof FullCalendar>['eventClick']> = (arg) => {
    if (arg.event.extendedProps?.kind === 'evaluation') {
      const rec = arg.event.extendedProps.record as EvaluationRecord;
      setSelectedEval(rec);
      setRescheduleMode(false);
      setNewDate(rec.scheduledStart?.slice(0, 10) || '2026-12-10');
      setNewStart(rec.scheduledStart?.slice(11, 16) || '10:00');
      setNewEnd(rec.scheduledEnd?.slice(11, 16) || '11:00');
    }
  };

  const handleSaveReschedule = () => {
    if (!selectedEval || !selectedEval.evaluatorId) return;
    const res = assignAndScheduleEvaluation(
      selectedEval.id,
      selectedEval.evaluatorId,
      `${newDate}T${newStart}:00Z`,
      `${newDate}T${newEnd}:00Z`,
      timezone,
      selectedEval.meetingLink
    );
    if (!res.ok) {
      showToast(res.error || 'Booking conflict detected', 'error');
      return;
    }
    showToast(`Rescheduled ${selectedEval.candidateName}`, 'success');
    setSelectedEval(null);
    setRescheduleMode(false);
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Centralized Evaluation Scheduling
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Month, week, day, and list schedules with evaluator, department, market, and IANA timezone controls
          </Typography>
        </Box>
        <Button variant="outlined" onClick={() => setShowAvailableSlots((v) => !v)}>
          {showAvailableSlots ? 'Hide Availability Windows' : 'Show Availability Windows'}
        </Button>
      </Box>

      {/* Filter & Legend Strip */}
      <Paper sx={{ p: 2, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 1.75 }}>
          <TextField
            select
            size="small"
            label="Evaluator"
            value={evaluatorFilter}
            onChange={(e) => setEvaluatorFilter(e.target.value)}
            sx={{ minWidth: 190 }}
          >
            <MenuItem value="All">All Evaluators</MenuItem>
            {evaluators.map((ev) => (
              <MenuItem key={ev.id} value={ev.id}>{ev.name}</MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            sx={{ minWidth: 185 }}
          >
            <MenuItem value="All">All Departments</MenuItem>
            {departments.map((d) => (
              <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Market"
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value)}
            sx={{ minWidth: 130 }}
          >
            <MenuItem value="All">All Markets</MenuItem>
            <MenuItem value="Domestic">Domestic</MenuItem>
            <MenuItem value="US">US</MenuItem>
            <MenuItem value="UK">UK</MenuItem>
          </TextField>

          <TextField
            select
            size="small"
            label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            sx={{ minWidth: 215 }}
          >
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
            ))}
          </TextField>
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2.25 }}>
          {[
            { label: 'Scheduled', color: tokens.primarySolid },
            { label: 'Completed / Approved', color: tokens.success },
            { label: 'Pending Feedback / Review', color: tokens.pending },
            { label: 'Available Slot', color: tokens.secondary },
            { label: 'Unavailable / Cancelled', color: tokens.error },
          ].map((item) => (
            <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box sx={{ width: 11, height: 11, borderRadius: '3px', backgroundColor: item.color }} />
              <Typography variant="caption" sx={{ fontWeight: 600, color: 'var(--color-text-muted)' }}>{item.label}</Typography>
            </Box>
          ))}
        </Box>
      </Paper>

      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <FullCalendar
          plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          initialDate="2026-12-09"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek',
          }}
          events={events}
          eventClick={handleEventClick}
          height="auto"
          dayMaxEvents={3}
        />
      </Paper>

      {/* Evaluation Event Popup */}
      <Dialog open={Boolean(selectedEval)} onClose={() => setSelectedEval(null)} maxWidth="sm" fullWidth>
        {selectedEval && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{selectedEval.candidateName}</Typography>
                <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                  {selectedEval.id} · {selectedEval.appliedPosition}
                </Typography>
              </Box>
              <StatusBadge status={selectedEval.status} />
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 2 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Evaluator</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedEval.evaluatorName || 'Unassigned'}</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Client & Market</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{selectedEval.clientName} ({selectedEval.market})</Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>Scheduled Time ({timezone})</Typography>
                  <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 600 }}>
                    {formatDateTime(selectedEval.scheduledStart, timezone)}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>External Meeting Bridge</Typography>
                  <Typography variant="caption" sx={{ display: 'block', color: 'var(--color-primary)', wordBreak: 'break-all' }}>
                    {selectedEval.meetingLink || 'External link pending'}
                  </Typography>
                </Box>
              </Box>

              {rescheduleMode && (
                <Paper sx={{ p: 2, border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)', mt: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                    Reschedule Session
                  </Typography>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 1.25 }}>
                    <TextField
                      label="Date"
                      type="date"
                      size="small"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      label="Start"
                      type="time"
                      size="small"
                      value={newStart}
                      onChange={(e) => setNewStart(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      label="End"
                      type="time"
                      size="small"
                      value={newEnd}
                      onChange={(e) => setNewEnd(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Box>
                  {conflictCheck.conflict && (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                      {conflictCheck.reason}
                    </Alert>
                  )}
                </Paper>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
              <Button onClick={() => navigate(`/candidates/${selectedEval.candidateId}`)}>
                Candidate Profile
              </Button>
              {!rescheduleMode ? (
                <Button variant="outlined" onClick={() => setRescheduleMode(true)}>
                  Reschedule
                </Button>
              ) : (
                <Button
                  variant="contained"
                  disabled={conflictCheck.conflict}
                  onClick={handleSaveReschedule}
                >
                  Save New Time
                </Button>
              )}
              <Button variant="contained" onClick={() => setSelectedEval(null)}>
                Close
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useSearchParams } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAuth } from '../../context/AuthContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { PageTransition } from '../../components/PageTransition';
import { StatusBadge } from '../../components/StatusBadge';
import { ALL_TIMEZONES, formatDateTime } from '../../utils/formatters';
import { EvaluatorAvailabilitySlot, TimesheetAccess, UserRole } from '../../types';

export const EvaluatorAvailabilityPage: React.FC = () => {
  const {
    evaluators,
    availabilitySlots,
    evaluations,
    addAvailabilitySlot,
    updateAvailabilitySlot,
    removeAvailabilitySlot,
    updateEvaluatorTimesheetAccess,
  } = useAppState();
  const { currentUser } = useAuth();
  const { tokens } = useAppTheme();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const defaultEvalId =
    searchParams.get('evaluatorId') ||
    (currentUser?.role === UserRole.EVALUATOR
      ? evaluators.find((e) => e.userId === currentUser.id)?.id || evaluators[0].id
      : evaluators[0].id);

  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState(defaultEvalId);
  const [timezone, setTimezone] = useState('UTC');

  // Add / Edit slot modal
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [slotType, setSlotType] = useState<'available' | 'unavailable'>('available');
  const [slotDate, setSlotDate] = useState('2026-12-10');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [recurring, setRecurring] = useState<'none' | 'weekly'>('none');
  const [slotTitle, setSlotTitle] = useState('Open Evaluation Window');

  // Clicked event modal
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const activeEvaluator = evaluators.find((e) => e.id === selectedEvaluatorId) || evaluators[0];
  const isAdminOrEvalAdmin =
    currentUser?.role === UserRole.MAIN_ADMIN || currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const isEvaluatorSelf =
    currentUser?.role === UserRole.EVALUATOR && activeEvaluator.userId === currentUser.id;
  const hasWriteAccess = activeEvaluator.timesheetAccess === 'write';

  // Only admins/eval-admins OR evaluators explicitly granted Write access on their own timesheet can edit
  const canEdit = isAdminOrEvalAdmin || (isEvaluatorSelf && hasWriteAccess);

  const evaluatorSlots = useMemo(
    () =>
      availabilitySlots
        .filter((s) => s.evaluatorId === selectedEvaluatorId)
        .sort((a, b) => a.start.localeCompare(b.start)),
    [availabilitySlots, selectedEvaluatorId]
  );

  const calendarEvents = useMemo(() => {
    const slotEvents = evaluatorSlots.map((s) => ({
      id: s.id,
      title: s.recurring === 'weekly' ? `${s.title} (Weekly)` : s.title,
      start: s.start,
      end: s.end,
      backgroundColor: s.type === 'available' ? tokens.secondarySoft : tokens.error,
      borderColor: s.type === 'available' ? tokens.secondary : tokens.errorText,
      textColor: s.type === 'available' ? tokens.textPrimary : '#FFFFFF',
      extendedProps: { kind: 'slot', slot: s },
    }));

    const bookedEvents = evaluations
      .filter((ev) => ev.evaluatorId === selectedEvaluatorId && ev.scheduledStart && ev.status !== 'Cancelled')
      .map((ev) => ({
        id: ev.id,
        title: `Booked: ${ev.candidateName}`,
        start: ev.scheduledStart!,
        end: ev.scheduledEnd || ev.scheduledStart!,
        backgroundColor: tokens.primarySolid,
        borderColor: tokens.primaryDark,
        textColor: '#FFFFFF',
        extendedProps: { kind: 'eval', evalRecord: ev },
      }));

    return [...slotEvents, ...bookedEvents];
  }, [evaluatorSlots, evaluations, selectedEvaluatorId, tokens]);

  const openAddSlotModal = (date = '2026-12-10', start = '09:00', end = '12:00') => {
    if (!canEdit) {
      showToast('Read-only timesheet: Write permission from Technical Evaluator Admin is required.', 'error');
      return;
    }
    setEditingSlotId(null);
    setSlotType('available');
    setSlotTitle('Open Evaluation Window');
    setSlotDate(date);
    setStartTime(start);
    setEndTime(end);
    setRecurring('none');
    setSlotModalOpen(true);
  };

  const openEditSlotModal = (slot: EvaluatorAvailabilitySlot) => {
    if (!canEdit) {
      showToast('Read-only timesheet: Write permission from Technical Evaluator Admin is required.', 'error');
      return;
    }
    setEditingSlotId(slot.id);
    setSlotType(slot.type === 'unavailable' ? 'unavailable' : 'available');
    setSlotTitle(slot.title);
    setSlotDate(slot.start.slice(0, 10));
    setStartTime(slot.start.slice(11, 16) || '09:00');
    setEndTime(slot.end.slice(11, 16) || '12:00');
    setRecurring(slot.recurring || 'none');
    setSlotModalOpen(true);
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      showToast('Write access is required to modify timesheet entries.', 'error');
      return;
    }
    const startIso = `${slotDate}T${startTime}:00Z`;
    const endIso = `${slotDate}T${endTime}:00Z`;
    if (new Date(endIso) <= new Date(startIso)) {
      showToast('End time must be after start time', 'error');
      return;
    }

    if (editingSlotId) {
      updateAvailabilitySlot(editingSlotId, {
        title: slotTitle.trim() || (slotType === 'available' ? 'Available Slot' : 'Unavailable'),
        start: startIso,
        end: endIso,
        type: slotType,
        recurring,
        timezone,
      });
      showToast('Timesheet entry updated', 'success');
    } else {
      addAvailabilitySlot({
        evaluatorId: selectedEvaluatorId,
        title: slotTitle.trim() || (slotType === 'available' ? 'Available Slot' : 'Unavailable'),
        start: startIso,
        end: endIso,
        type: slotType,
        recurring,
        timezone,
      });
      showToast(`Added ${slotType} timesheet slot for ${activeEvaluator.name}`, 'success');
    }
    setSlotModalOpen(false);
    setEditingSlotId(null);
  };

  const handlePermissionToggle = (next: TimesheetAccess) => {
    if (!isAdminOrEvalAdmin || activeEvaluator.timesheetAccess === next) return;
    updateEvaluatorTimesheetAccess(activeEvaluator.id, next);
    showToast(
      `${activeEvaluator.name}: timesheet permission set to ${next === 'write' ? 'Read & Write' : 'Read-Only'}`,
      next === 'write' ? 'success' : 'info'
    );
  };

  const handleEventClick: NonNullable<React.ComponentProps<typeof FullCalendar>['eventClick']> = (arg) => {
    const kind = arg.event.extendedProps?.kind;
    if (kind === 'slot') {
      setSelectedSlotId(arg.event.id);
    } else {
      const ev = arg.event.extendedProps?.evalRecord;
      if (ev) {
        showToast(`${ev.candidateName} (${ev.status}) — ${formatDateTime(ev.scheduledStart, timezone)}`, 'info');
      }
    }
  };

  const selectedSlot = availabilitySlots.find((s) => s.id === selectedSlotId);

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Timesheet & Availability
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage evaluation timesheet windows, recurring availability, and unavailable blocks across Domestic, US & UK time zones
          </Typography>
        </Box>
        {canEdit ? (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => openAddSlotModal()}>
            Add Timesheet Slot
          </Button>
        ) : (
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              px: 1.5,
              py: 0.85,
              borderRadius: '8px',
              border: '1px solid var(--color-border)',
              backgroundColor: 'var(--color-bg-subtle)',
              color: 'var(--color-text-secondary)',
            }}
          >
            <LockOutlinedIcon fontSize="small" />
            <Typography variant="caption" sx={{ fontWeight: 700 }}>
              Read-Only Timesheet
            </Typography>
          </Box>
        )}
      </Box>

      {/* Read-Only / Write Access Status Banner for Evaluators */}
      {isEvaluatorSelf && !hasWriteAccess && (
        <Alert
          severity="warning"
          icon={<LockOutlinedIcon fontSize="small" />}
          sx={{
            mb: 2.5,
            borderRadius: '10px',
            border: '1px solid var(--color-pending-border)',
            background: 'var(--color-pending-bg)',
            color: 'var(--color-text-primary)',
            '& .MuiAlert-icon': { color: 'var(--color-pending-text)' },
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            Timesheet Editing Locked (Read-Only Access)
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            Your Technical Evaluator Admin has currently granted <strong>Read</strong> access only. You can view your scheduled evaluations and timesheet windows, while adding or editing slots requires <strong>Write</strong> permission from your Evaluator Admin.
          </Typography>
        </Alert>
      )}

      {isEvaluatorSelf && hasWriteAccess && (
        <Alert
          severity="success"
          sx={{
            mb: 2.5,
            borderRadius: '10px',
            border: '1px solid var(--color-success)',
            background: 'var(--color-success-bg)',
            color: 'var(--color-text-primary)',
            '& .MuiAlert-icon': { color: 'var(--color-success)' },
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            Read & Write Timesheet Access Active — You are authorized by your Technical Evaluator Admin to add, update, and remove your timesheet availability slots.
          </Typography>
        </Alert>
      )}

      {/* Filter, Permission & Legend Toolbar */}
      <Paper
        sx={{
          p: 2,
          mb: 2.5,
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          <TextField
            select
            size="small"
            label="Evaluator"
            value={selectedEvaluatorId}
            onChange={(e) => setSelectedEvaluatorId(e.target.value)}
            disabled={currentUser?.role === UserRole.EVALUATOR}
            sx={{ minWidth: 220 }}
          >
            {evaluators.map((ev) => (
              <MenuItem key={ev.id} value={ev.id}>
                {ev.name} ({ev.market})
              </MenuItem>
            ))}
          </TextField>

          <TextField
            select
            size="small"
            label="Display Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            sx={{ minWidth: 220 }}
          >
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>
                {tz.label}
              </MenuItem>
            ))}
          </TextField>

          {isAdminOrEvalAdmin && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>
                Timesheet Permission:
              </Typography>
              <Box
                sx={{
                  display: 'inline-flex',
                  p: 0.3,
                  borderRadius: '7px',
                  border: '1px solid var(--color-border)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  gap: 0.35,
                }}
              >
                {(['read', 'write'] as const).map((perm) => {
                  const active = activeEvaluator.timesheetAccess === perm;
                  return (
                    <Button
                      key={perm}
                      size="small"
                      onClick={() => handlePermissionToggle(perm)}
                      sx={{
                        minWidth: 56,
                        px: 1.1,
                        py: 0.3,
                        fontSize: '0.73rem',
                        fontWeight: active ? 700 : 500,
                        borderRadius: '5px',
                        whiteSpace: 'nowrap',
                        color: active ? '#FFFFFF' : 'var(--color-text-secondary)',
                        background: active
                          ? perm === 'write'
                            ? 'var(--color-success)'
                            : 'var(--color-primary-gloss)'
                          : 'transparent',
                        '&:hover': {
                          background: active
                            ? perm === 'write'
                              ? 'var(--color-success)'
                              : 'var(--color-primary-gloss)'
                            : 'var(--color-bg-hover)',
                        },
                      }}
                    >
                      {perm === 'read' ? 'Read' : 'Write'}
                    </Button>
                  );
                })}
              </Box>
            </Box>
          )}
        </Box>

        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', backgroundColor: tokens.secondarySoft, border: `1px solid ${tokens.secondary}` }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Available</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', backgroundColor: tokens.primarySolid }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Booked Evaluation</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '3px', backgroundColor: tokens.error }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>Unavailable</Typography>
          </Box>
        </Box>
      </Paper>

      <Paper sx={{ p: 2.5, mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <FullCalendar
          plugins={[classicThemePlugin, dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          initialDate="2026-12-09"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth',
          }}
          events={calendarEvents}
          eventClick={handleEventClick}
          height="auto"
          slotMinTime="06:00:00"
          slotMaxTime="22:00:00"
          selectable={canEdit}
          select={(info) => {
            if (!canEdit) return;
            openAddSlotModal(
              info.startStr.slice(0, 10),
              info.startStr.slice(11, 16) || '09:00',
              info.endStr.slice(11, 16) || '11:00'
            );
          }}
        />
      </Paper>

      {/* Timesheet Entries Table */}
      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Timesheet Entries — {activeEvaluator.name}
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              Access Mode: <strong>{hasWriteAccess ? 'Read & Write' : 'Read-Only'}</strong> · {evaluatorSlots.length} logged window(s)
              {activeEvaluator.timesheetAccessUpdatedBy ? ` · Updated by ${activeEvaluator.timesheetAccessUpdatedBy}` : ''}
            </Typography>
          </Box>
          {canEdit && (
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => openAddSlotModal()}>
              New Timesheet Entry
            </Button>
          )}
        </Box>

        <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                <TableCell sx={{ fontWeight: 700 }}>Window Label</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Type</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Start ({timezone})</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>End ({timezone})</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Recurrence</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {evaluatorSlots.map((slot) => (
                <TableRow key={slot.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{slot.title}</TableCell>
                  <TableCell>
                    <StatusBadge status={slot.type === 'available' ? 'Approved' : 'Cancelled'} />
                  </TableCell>
                  <TableCell className="font-mono-tabular">{formatDateTime(slot.start, timezone)}</TableCell>
                  <TableCell className="font-mono-tabular">{formatDateTime(slot.end, timezone)}</TableCell>
                  <TableCell sx={{ textTransform: 'capitalize' }}>
                    {slot.recurring === 'weekly' ? 'Weekly' : 'One-time'}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canEdit ? (
                      <Box sx={{ display: 'inline-flex', gap: 0.5 }}>
                        <Tooltip title="Edit Timesheet Slot">
                          <IconButton size="small" onClick={() => openEditSlotModal(slot)}>
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Remove Timesheet Slot">
                          <IconButton
                            size="small"
                            sx={{ color: 'var(--color-error)' }}
                            onClick={() => {
                              removeAvailabilitySlot(slot.id);
                              showToast('Timesheet slot removed', 'info');
                            }}
                          >
                            <DeleteOutlineOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    ) : (
                      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                        View Only
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {evaluatorSlots.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                    <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                      No timesheet windows recorded for this evaluator.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Add / Edit Slot Dialog */}
      <Dialog open={slotModalOpen} onClose={() => setSlotModalOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleSaveSlot}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingSlotId ? 'Edit Timesheet Window' : 'Add Timesheet Window'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Slot Type"
              value={slotType}
              onChange={(e) => {
                const v = e.target.value as 'available' | 'unavailable';
                setSlotType(v);
                if (!editingSlotId) {
                  setSlotTitle(v === 'available' ? 'Open Evaluation Window' : 'Unavailable Block');
                }
              }}
            >
              <MenuItem value="available">Available for Evaluations</MenuItem>
              <MenuItem value="unavailable">Mark Unavailable</MenuItem>
            </TextField>
            <TextField label="Label" value={slotTitle} onChange={(e) => setSlotTitle(e.target.value)} required />
            <TextField
              label="Date"
              type="date"
              value={slotDate}
              onChange={(e) => setSlotDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              required
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                label="Start Time"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                required
              />
              <TextField
                label="End Time"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                required
              />
            </Box>
            <TextField
              select
              label="Recurrence"
              value={recurring}
              onChange={(e) => setRecurring(e.target.value as 'none' | 'weekly')}
            >
              <MenuItem value="none">One-time slot</MenuItem>
              <MenuItem value="weekly">Repeat weekly</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSlotModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editingSlotId ? 'Update Slot' : 'Save Slot'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Slot Detail / Edit / Remove Dialog */}
      <Dialog open={Boolean(selectedSlot)} onClose={() => setSelectedSlotId(null)} maxWidth="xs" fullWidth>
        {selectedSlot && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>{selectedSlot.title}</DialogTitle>
            <DialogContent>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 1 }}>
                Evaluator: <strong>{activeEvaluator.name}</strong>
              </Typography>
              <Typography variant="body2" className="font-mono-tabular">
                {formatDateTime(selectedSlot.start, timezone)} — {formatDateTime(selectedSlot.end, timezone)}
              </Typography>
              {!canEdit && (
                <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'var(--color-text-secondary)' }}>
                  Read-only access: contact your Technical Evaluator Admin for Write access to edit or remove this timesheet slot.
                </Typography>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSelectedSlotId(null)}>Close</Button>
              {canEdit && (
                <>
                  <Button
                    variant="outlined"
                    onClick={() => {
                      const target = selectedSlot;
                      setSelectedSlotId(null);
                      openEditSlotModal(target);
                    }}
                  >
                    Edit Slot
                  </Button>
                  <Button
                    color="error"
                    variant="outlined"
                    onClick={() => {
                      removeAvailabilitySlot(selectedSlot.id);
                      setSelectedSlotId(null);
                      showToast('Timesheet slot removed', 'info');
                    }}
                  >
                    Remove Slot
                  </Button>
                </>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

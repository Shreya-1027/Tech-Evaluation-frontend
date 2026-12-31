import React, { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  IconButton,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { EvaluatorDayEditTarget } from './RecruiterAvailabilityGrid';

export type DayRangeStatus = 'available' | 'leave' | 'busy';

export type EvaluatorDayAvailabilityPayload = {
  ranges: Array<{
    status: DayRangeStatus;
    startTime: string;
    endTime: string;
  }>;
};

const STATUS_OPTIONS: Array<{ value: DayRangeStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'leave', label: 'Leave' },
  { value: 'busy', label: 'Busy' },
];

type DraftRange = {
  id: string;
  startTime: string;
  endTime: string;
  status: DayRangeStatus;
};

interface Props {
  target: EvaluatorDayEditTarget | null;
  saving: boolean;
  referenceTimezone?: string;
  onClose: () => void;
  onSave: (payload: EvaluatorDayAvailabilityPayload) => void;
}

function dateLabel(date: string) {
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00`));
}

function clockLabel(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return time;
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2020, 0, 1, hours, minutes))
  );
}

const blankDraft = (start = '09:30'): Omit<DraftRange, 'id'> => ({
  startTime: start,
  endTime: '12:00',
  status: 'available',
});

function minutesOf(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function timeOf(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function pastCutoffMinute(date: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '0';
  const today = `${get('year')}-${get('month')}-${get('day')}`;
  if (date < today) return 24 * 60;
  if (date > today) return 0;
  return Number(get('hour')) * 60 + Number(get('minute'));
}

function statusLabel(status: DayRangeStatus) {
  return status === 'leave' ? 'Leave' : status === 'busy' ? 'Busy' : 'Available';
}

function pastNote(startTime: string, endTime: string, status: DayRangeStatus, cutoff: number) {
  const start = minutesOf(startTime);
  const end = minutesOf(endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || cutoff <= 0 || start >= cutoff) return '';
  if (end <= cutoff) return 'This time has already passed. It cannot be marked Available, Leave, or Busy.';
  return `Past until ${clockLabel(timeOf(cutoff))} stays Past. ${statusLabel(status)} applies from ${clockLabel(timeOf(cutoff))}.`;
}

export const TeAdminEvaluatorAvailabilityDialog: React.FC<Props> = ({ target, saving, referenceTimezone = 'Asia/Kolkata', onClose, onSave }) => {
  const [ranges, setRanges] = useState<DraftRange[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(blankDraft());
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    setRanges([]);
    setAdding(false);
    setDraft(blankDraft(target.defaultStart || '09:30'));
    setError('');
  }, [target]);

  const cutoff = target ? pastCutoffMinute(target.date, referenceTimezone) : 0;
  const draftNote = pastNote(draft.startTime, draft.endTime, draft.status, cutoff);

  const addDraft = () => {
    if (!draft.startTime || !draft.endTime || draft.endTime <= draft.startTime) {
      setError('End time must be after the start time.');
      return;
    }
    if (minutesOf(draft.endTime) <= cutoff) {
      setError('This time has already passed. It cannot be marked Available, Leave, or Busy.');
      return;
    }
    setRanges((current) => [...current, { ...draft, id: `${draft.startTime}-${draft.endTime}-${current.length}` }]);
    setDraft(blankDraft(draft.endTime));
    setAdding(false);
    setError('');
  };

  return (
    <Dialog
      open={Boolean(target)}
      onClose={saving ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{ sx: { borderRadius: '14px', maxWidth: 440 } }}
    >
      {target && (
        <DialogContent sx={{ p: 2.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                Add availability
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {target.evaluatorName} · {dateLabel(target.date)}
              </Typography>
            </Box>
            <IconButton size="small" aria-label="Close" onClick={onClose} disabled={saving}>
              <CloseOutlinedIcon fontSize="small" />
            </IconButton>
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
            Click + , set the from and to time, then choose Available, Leave, or Busy. Every remaining slot in that window is marked. Add another range for the rest of the day.
          </Typography>
          {cutoff > 0 && (
            <Typography variant="caption" sx={{ display: 'block', mb: 1.25, color: 'var(--dk-amber, #B45309)', fontWeight: 650 }}>
              Times that have already passed stay Past. Available, Leave, and Busy apply only to the slots that are still ahead.
            </Typography>
          )}

          {ranges.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, mb: 1.25 }}>
              {ranges.map((range) => (
                <Box
                  key={range.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    px: 1.25,
                    py: 0.75,
                    borderRadius: '10px',
                    border: '1px solid var(--color-border-subtle)',
                    backgroundColor: 'var(--color-bg-subtle)',
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {clockLabel(range.startTime)} – {clockLabel(range.endTime)}
                    </Typography>
                    {pastNote(range.startTime, range.endTime, range.status, cutoff) && (
                      <Typography variant="caption" sx={{ display: 'block', color: 'var(--dk-amber, #B45309)', fontWeight: 650 }}>
                        {pastNote(range.startTime, range.endTime, range.status, cutoff)}
                      </Typography>
                    )}
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'capitalize' }}>
                    {range.status}
                  </Typography>
                  <IconButton
                    size="small"
                    aria-label={`Remove ${clockLabel(range.startTime)} to ${clockLabel(range.endTime)}`}
                    disabled={saving}
                    onClick={() => setRanges((current) => current.filter((item) => item.id !== range.id))}
                    sx={{ width: 22, height: 22 }}
                  >
                    <CloseOutlinedIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Box>
              ))}
            </Box>
          )}

          {adding ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1, mb: 1.25 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                <TextField
                  type="time"
                  size="small"
                  label="From"
                  value={draft.startTime}
                  onChange={(event) => { setError(''); setDraft((current) => ({ ...current, startTime: event.target.value })); }}
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  type="time"
                  size="small"
                  label="To"
                  value={draft.endTime}
                  onChange={(event) => { setError(''); setDraft((current) => ({ ...current, endTime: event.target.value })); }}
                  InputLabelProps={{ shrink: true }}
                />
              </Box>
              <TextField
                select
                size="small"
                label="Status"
                value={draft.status}
                onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as DayRangeStatus }))}
                fullWidth
              >
                {STATUS_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
              {draftNote && (
                <Typography variant="caption" sx={{ color: minutesOf(draft.endTime) <= cutoff ? 'error.main' : 'var(--dk-amber, #B45309)', fontWeight: 650 }}>
                  {draftNote}
                </Typography>
              )}
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }}>
                <Button size="small" onClick={() => { setAdding(false); setError(''); }} sx={{ textTransform: 'none' }}>
                  Cancel
                </Button>
                <Button size="small" variant="contained" onClick={addDraft} sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}>
                  Add range
                </Button>
              </Box>
            </Box>
          ) : (
            <Button
              startIcon={<AddIcon />}
              onClick={() => {
                setError('');
                const start = ranges.length ? ranges[ranges.length - 1].endTime : (target.defaultStart || '09:30');
                const shiftEnd = target.defaultEnd && target.defaultEnd > start ? target.defaultEnd : '18:30';
                setDraft({
                  startTime: start,
                  endTime: start < '12:00' ? '12:00' : shiftEnd,
                  status: ranges.length ? 'leave' : 'available',
                });
                setAdding(true);
              }}
              disabled={saving}
              sx={{ textTransform: 'none', fontWeight: 700, mb: 1.25 }}
            >
              Add range
            </Button>
          )}

          {error && (
            <Typography variant="caption" color="error" sx={{ display: 'block', mb: 1 }}>
              {error}
            </Typography>
          )}

          <Button
            fullWidth
            variant="contained"
            disabled={saving}
            onClick={() => {
              const pending = adding ? [draft] : [];
              const next = [...ranges, ...pending.map((item) => ({ ...item, id: 'pending' }))];
              if (next.length === 0) {
                setError('Click + and add a from and to time first.');
                return;
              }
              if (next.some((item) => !item.startTime || !item.endTime || item.endTime <= item.startTime)) {
                setError('Each range needs an end time after the start time.');
                return;
              }
              if (next.some((item) => minutesOf(item.endTime) <= cutoff)) {
                setError('A selected range has already passed. It cannot be marked Available, Leave, or Busy.');
                return;
              }
              onSave({
                ranges: next.map((item) => ({
                  status: item.status,
                  startTime: item.startTime,
                  endTime: item.endTime,
                })),
              });
            }}
            sx={{ textTransform: 'none', fontWeight: 700, borderRadius: '10px', py: 1.1, boxShadow: 'none' }}
          >
            {saving ? 'Saving…' : 'Save availability'}
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
};

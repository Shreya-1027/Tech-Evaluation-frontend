import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  MenuItem,
  Popover,
  TextField,
  Typography,
} from '@mui/material';
import { AvailabilityGridSelection } from './RecruiterAvailabilityGrid';

export type TeAdminSlotEditPayload = {
  status: 'available' | 'break' | 'unavailable' | 'leave';
  startTime: string;
  endTime: string;
  durationMins: number;
};

interface Props {
  open: boolean;
  anchorEl: HTMLElement | null;
  selection: AvailabilityGridSelection | null;
  defaultDurationMins: number;
  bookedLabel?: string | null;
  onClose: () => void;
  onSave: (selection: AvailabilityGridSelection, payload: TeAdminSlotEditPayload) => void;
  onAssign: (selection: AvailabilityGridSelection, durationMins: number) => void;
}

const STATUS_OPTIONS: Array<{ value: TeAdminSlotEditPayload['status']; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'break', label: 'Break' },
  { value: 'unavailable', label: 'Unavailable' },
  { value: 'leave', label: 'Leave' },
];

function inferStatus(selection: AvailabilityGridSelection | null): TeAdminSlotEditPayload['status'] {
  if (!selection) return 'available';
  if (selection.state === 'Break' || selection.isBreak) return 'break';
  if (selection.state === 'Leave') return 'leave';
  if (selection.state === 'Busy') return 'unavailable';
  return 'available';
}

export const TeAdminSlotEditorPopover: React.FC<Props> = ({
  open,
  anchorEl,
  selection,
  defaultDurationMins,
  bookedLabel,
  onClose,
  onSave,
  onAssign,
}) => {
  const [status, setStatus] = useState<TeAdminSlotEditPayload['status']>('available');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('10:30');
  const [durationMins, setDurationMins] = useState(60);
  const [useCustomDuration, setUseCustomDuration] = useState(false);
  const [customDuration, setCustomDuration] = useState(75);

  const locked = Boolean(selection?.isPast || bookedLabel);

  useEffect(() => {
    if (!selection || !open) return;
    setStatus(inferStatus(selection));
    setStartTime(selection.startTime);
    setEndTime(selection.endTime);
    const preset = [30, 45, 60, 90].includes(defaultDurationMins);
    setUseCustomDuration(!preset);
    setDurationMins(preset ? defaultDurationMins : 60);
    setCustomDuration(preset ? 75 : defaultDurationMins);
  }, [selection, open, defaultDurationMins]);

  const effectiveDuration = useCustomDuration ? Math.max(15, customDuration) : durationMins;

  const summary = useMemo(() => {
    if (!selection) return '';
    return `${selection.evaluatorName} · ${selection.date} · ${selection.timezone}`;
  }, [selection]);

  if (!selection) return null;

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        paper: {
          sx: {
            width: 320,
            p: 1.5,
            borderRadius: '12px',
            border: '1px solid var(--color-border-subtle)',
            boxShadow: 'var(--color-glass-shadow)',
          },
        },
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 0.25 }}>
        Edit slot
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
        {summary}
      </Typography>

      {locked ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {selection.isPast ? 'Past time slots cannot be edited' : 'Booked / protected slot'}
          </Typography>
          {bookedLabel && (
            <Typography variant="caption" color="text.secondary">
              {bookedLabel}
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary">
            {selection.detail}
          </Typography>
          <Button size="small" onClick={onClose} sx={{ alignSelf: 'flex-end', textTransform: 'none' }}>
            Close
          </Button>
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.1 }}>
          <TextField
            select
            size="small"
            label="Status"
            value={status}
            onChange={(event) => setStatus(event.target.value as TeAdminSlotEditPayload['status'])}
            fullWidth
          >
            {STATUS_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
            <TextField
              type="time"
              size="small"
              label="Start"
              value={startTime}
              InputLabelProps={{ shrink: true }}
              onChange={(event) => setStartTime(event.target.value)}
            />
            <TextField
              type="time"
              size="small"
              label="End"
              value={endTime}
              InputLabelProps={{ shrink: true }}
              onChange={(event) => setEndTime(event.target.value)}
            />
          </Box>

          <TextField
            select
            size="small"
            label="Interview duration"
            value={useCustomDuration ? 'custom' : String(durationMins)}
            onChange={(event) => {
              const value = event.target.value;
              if (value === 'custom') {
                setUseCustomDuration(true);
                return;
              }
              setUseCustomDuration(false);
              setDurationMins(Number(value));
            }}
            fullWidth
          >
            {[30, 45, 60, 90].map((mins) => (
              <MenuItem key={mins} value={String(mins)}>
                {mins} minutes
              </MenuItem>
            ))}
            <MenuItem value="custom">Custom</MenuItem>
          </TextField>

          {useCustomDuration && (
            <TextField
              size="small"
              type="number"
              label="Custom minutes"
              value={customDuration}
              onChange={(event) => setCustomDuration(Math.max(15, Number(event.target.value) || 15))}
              inputProps={{ min: 15, step: 5 }}
              fullWidth
            />
          )}

          <Divider sx={{ my: 0.25 }} />

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, justifyContent: 'flex-end' }}>
            <Button size="small" onClick={onClose} sx={{ textTransform: 'none', fontWeight: 600 }}>
              Cancel
            </Button>
            {(status === 'available' || status === 'break') && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => onAssign(selection, effectiveDuration)}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Assign
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              onClick={() =>
                onSave(selection, {
                  status,
                  startTime,
                  endTime,
                  durationMins: effectiveDuration,
                })
              }
              sx={{ textTransform: 'none', fontWeight: 700, boxShadow: 'none' }}
            >
              Save
            </Button>
          </Box>
        </Box>
      )}
    </Popover>
  );
};

import React, { useMemo } from 'react';
import { Box, Button, Chip, Paper, Typography } from '@mui/material';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import { RecruiterAvailabilityDto } from '../../types';

type CalendarView = 'day' | 'week' | 'month';

interface Props {
  availability: RecruiterAvailabilityDto[];
  selectedDate: string;
  view: CalendarView;
  fromDate: string;
  toDate: string;
  timezone: string;
  onDateChange: (date: string) => void;
  onViewChange: (view: CalendarView) => void;
  onSelect: (slot: RecruiterAvailabilityDto) => void;
}

const dateObject = (key: string) => new Date(`${key}T12:00:00Z`);
const dateKey = (value: Date) =>
  `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}-${String(value.getUTCDate()).padStart(2, '0')}`;
const addDays = (key: string, amount: number) => {
  const value = dateObject(key);
  value.setUTCDate(value.getUTCDate() + amount);
  return dateKey(value);
};
const mondayOf = (key: string) => {
  const value = dateObject(key);
  const offset = (value.getUTCDay() + 6) % 7;
  value.setUTCDate(value.getUTCDate() - offset);
  return dateKey(value);
};
const monthBounds = (key: string) => {
  const value = dateObject(key);
  const first = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), 1));
  const last = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth() + 1, 0));
  return { first: dateKey(first), last: dateKey(last) };
};
const formatDate = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(dateObject(key));

export const RecruiterAvailabilityResults: React.FC<Props> = ({
  availability,
  selectedDate,
  view,
  fromDate,
  toDate,
  timezone,
  onDateChange,
  onViewChange,
  onSelect,
}) => {
  const viewRange = useMemo(() => {
    if (view === 'week') {
      const first = mondayOf(selectedDate);
      return { first, last: addDays(first, 6) };
    }
    if (view === 'month') return monthBounds(selectedDate);
    return { first: selectedDate, last: selectedDate };
  }, [selectedDate, view]);
  const allowedRange = {
    first: fromDate ? (fromDate > viewRange.first ? fromDate : viewRange.first) : viewRange.first,
    last: toDate ? (toDate < viewRange.last ? toDate : viewRange.last) : viewRange.last,
  };
  const itemsInRange = availability.filter((slot) =>
    slot.date >= allowedRange.first && slot.date <= allowedRange.last
  );
  const groupedDays = useMemo(() => {
    const dates = [...new Set(itemsInRange.map((slot) => slot.date))].sort();
    return dates.map((date) => ({
      date,
      slots: itemsInRange.filter((slot) => slot.date === date).sort((a, b) => a.start.localeCompare(b.start)),
    }));
  }, [itemsInRange]);

  const calendarMonth = dateObject(selectedDate);
  const firstOfMonth = new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth(), 1));
  firstOfMonth.setUTCDate(firstOfMonth.getUTCDate() - firstOfMonth.getUTCDay());
  const monthGrid = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstOfMonth);
    day.setUTCDate(firstOfMonth.getUTCDate() + index);
    return dateKey(day);
  });
  const navigate = (direction: number) => {
    if (view === 'month') {
      const target = dateObject(selectedDate);
      const monthStart = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + direction, 1));
      onDateChange(dateKey(monthStart));
      return;
    }
    onDateChange(addDays(selectedDate, direction * (view === 'week' ? 7 : 1)));
  };
  const dayGroups = view === 'day'
    ? groupedDays.filter((group) => group.date === selectedDate)
    : groupedDays;
  const availabilityLabel = view === 'month'
    ? formatDate(selectedDate, { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `${formatDate(viewRange.first, { day: 'numeric', month: 'short' })} – ${formatDate(viewRange.last, { day: 'numeric', month: 'short', year: 'numeric' })}`
      : formatDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <Paper sx={{ p: { xs: 1.25, md: 2 }, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Button aria-label="Previous availability period" size="small" onClick={() => navigate(-1)}><ArrowBackIosNewIcon fontSize="small" /></Button>
          <Button size="small" onClick={() => onDateChange(new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date()))}>Today</Button>
          <Button aria-label="Next availability period" size="small" onClick={() => navigate(1)}><ArrowForwardIosIcon fontSize="small" /></Button>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, ml: 0.5 }}>{availabilityLabel}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          {(['day', 'week', 'month'] as const).map((item) => (
            <Button key={item} size="small" variant={view === item ? 'contained' : 'outlined'} onClick={() => onViewChange(item)}>
              {item[0].toUpperCase() + item.slice(1)}
            </Button>
          ))}
        </Box>
      </Box>

      {view === 'month' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(54px, 1fr))', overflowX: 'auto' }}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <Typography key={day} variant="caption" sx={{ p: 1, textAlign: 'center', fontWeight: 700 }}>{day}</Typography>
          ))}
          {monthGrid.map((date) => {
            const inMonth = date.slice(0, 7) === selectedDate.slice(0, 7);
            const count = availability.filter((slot) => slot.date === date).length;
            const allowed = (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
            return (
              <Button
                key={date}
                disabled={!inMonth || !allowed}
                onClick={() => onDateChange(date)}
                sx={{
                  minHeight: 76,
                  p: 0.75,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-start',
                  alignItems: 'flex-start',
                  borderRadius: 0,
                  borderTop: '1px solid var(--color-border)',
                  borderLeft: '1px solid var(--color-border)',
                  color: date === selectedDate ? 'var(--color-primary)' : undefined,
                }}
              >
                <Typography variant="body2">{dateObject(date).getUTCDate()}</Typography>
                {inMonth && <Typography variant="caption" sx={{ mt: 0.5 }}>{count} slots</Typography>}
              </Button>
            );
          })}
        </Box>
      ) : dayGroups.length === 0 ? (
        <Typography sx={{ py: 4, textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No availability is configured for this date range.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          {dayGroups.map(({ date, slots }) => (
            <Box key={date}>
              {view === 'week' && (
                <Typography variant="subtitle2" sx={{ mb: 0.75, fontWeight: 700 }}>
                  {formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}
                </Typography>
              )}
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 1 }}>
                {slots.map((slot, index) => {
                  const selectable = slot.status === 'Available' && Boolean(slot.selectionRef);
                  return (
                    <Button
                      key={`${slot.start}-${index}`}
                      variant="outlined"
                      disabled={!selectable}
                      onClick={() => onSelect(slot)}
                      sx={{
                        minHeight: 64,
                        justifyContent: 'space-between',
                        gap: 1,
                        textAlign: 'left',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-text-primary)',
                      }}
                    >
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{slot.label}</Typography>
                        <Typography variant="caption">{slot.startTime}–{slot.endTime} · {slot.displayTimezone}</Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={slot.status}
                        color={slot.status === 'Available' ? 'success' : slot.status === 'Break' ? 'warning' : slot.status === 'Leave' ? 'secondary' : 'default'}
                      />
                    </Button>
                  );
                })}
              </Box>
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
};

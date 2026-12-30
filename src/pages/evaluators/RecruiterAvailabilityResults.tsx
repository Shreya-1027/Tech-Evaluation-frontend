import React, { useMemo } from 'react';
import { Box, Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import ArrowBackIosNewIcon from '@mui/icons-material/ArrowBackIosNew';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import { RecruiterAvailabilityDto } from '../../types';

type CalendarView = 'day' | 'week' | 'month';
type GridCellStatus = 'Available' | 'Busy' | 'Break' | 'Leave' | 'Past' | 'Unavailable';

const GRID_STATUS_STYLE: Record<GridCellStatus, { backgroundColor: string; color: string; borderColor: string }> = {
  Available: {
    backgroundColor: 'var(--color-success-soft)',
    color: 'var(--color-success-text)',
    borderColor: 'var(--color-success-border)',
  },
  Busy: {
    backgroundColor: 'var(--color-error-soft)',
    color: 'var(--color-error-text)',
    borderColor: 'var(--color-error-border)',
  },
  Break: {
    backgroundColor: 'var(--color-pending-soft)',
    color: 'var(--color-pending-text)',
    borderColor: 'var(--color-pending-border)',
  },
  Leave: {
    backgroundColor: 'var(--color-primary-soft-bg)',
    color: 'var(--color-primary)',
    borderColor: 'var(--color-primary-soft-border)',
  },
  Past: {
    backgroundColor: 'var(--color-bg-subtle)',
    color: 'var(--color-text-muted)',
    borderColor: 'var(--color-border-subtle)',
  },
  Unavailable: {
    backgroundColor: 'var(--color-bg-subtle)',
    color: 'var(--color-text-muted)',
    borderColor: 'var(--color-border-subtle)',
  },
};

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
    return dates.map((date) => {
      const slots = itemsInRange.filter((slot) => slot.date === date);
      const labels = [...new Set(slots.map((slot) => slot.label))]
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const intervals = new Map<string, typeof slots>();
      slots.forEach((slot) => {
        const key = `${slot.start}|${slot.end}`;
        const interval = intervals.get(key);
        if (interval) interval.push(slot);
        else intervals.set(key, [slot]);
      });
      const rows = [...intervals.entries()]
        .map(([key, interval]) => ({
          key,
          start: interval[0].start,
          startTime: interval[0].startTime,
          endTime: interval[0].endTime,
          cells: new Map(interval.map((slot) => [slot.label, slot])),
        }))
        .sort((a, b) => a.start.localeCompare(b.start));
      return { date, labels, rows };
    });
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
  const dayGroups = view === 'week'
    ? Array.from({ length: 7 }, (_, index) => {
        const date = addDays(viewRange.first, index);
        return groupedDays.find((group) => group.date === date) || { date, labels: [], rows: [] };
      })
    : view === 'day'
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
      ) : view === 'day' && dayGroups.length === 0 ? (
        <Typography sx={{ py: 4, textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          No availability is configured for this date range.
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          {dayGroups.map(({ date, labels, rows }) => (
            <Box key={date}>
              {view === 'week' && (
                <Typography variant="subtitle2" sx={{ mb: 0.75, fontWeight: 700 }}>
                  {formatDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}
                </Typography>
              )}
              <TableContainer
                sx={{
                  maxWidth: '100%',
                  overflowX: 'auto',
                  border: '1px solid var(--color-border)',
                  borderRadius: '10px',
                }}
              >
                <Table
                  size="small"
                  aria-label={`Evaluator availability for ${date}`}
                  sx={{
                    minWidth: labels.length ? Math.max(560, 190 + labels.length * 150) : '100%',
                    borderCollapse: 'separate',
                    borderSpacing: '0 4px',
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell
                        sx={{
                          position: 'sticky',
                          left: 0,
                          zIndex: 3,
                          minWidth: 180,
                          backgroundColor: 'var(--color-bg-card)',
                          borderBottom: '1px solid var(--color-border)',
                        }}
                      >
                        <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, textTransform: 'uppercase' }}>
                          Local time
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                          {timezone}
                        </Typography>
                      </TableCell>
                      {labels.map((label) => (
                        <TableCell
                          key={label}
                          align="center"
                          scope="col"
                          sx={{
                            minWidth: 150,
                            position: 'sticky',
                            top: 0,
                            zIndex: 2,
                            backgroundColor: 'var(--color-bg-card)',
                            borderBottom: '1px solid var(--color-border)',
                            fontWeight: 700,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {label}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={labels.length + 1}
                          align="center"
                          sx={{ py: 2, color: 'var(--color-text-secondary)' }}
                        >
                          No availability matches the selected filters for this day.
                        </TableCell>
                      </TableRow>
                    ) : rows.map((row) => (
                      <TableRow key={row.key} hover>
                        <TableCell
                          component="th"
                          scope="row"
                          sx={{
                            position: 'sticky',
                            left: 0,
                            zIndex: 1,
                            backgroundColor: 'var(--color-bg-card)',
                            fontWeight: 650,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.startTime}–{row.endTime}
                        </TableCell>
                        {labels.map((label) => {
                          const slot = row.cells.get(label);
                          const isPast = new Date(row.start).getTime() <= Date.now();
                          const selectable = Boolean(
                            slot
                            && slot.status === 'Available'
                            && slot.selectionRef
                            && !isPast
                          );
                          const status: GridCellStatus = isPast
                            ? 'Past'
                            : slot?.status === 'Available' && !slot.selectionRef
                              ? 'Unavailable'
                              : slot?.status || 'Unavailable';
                          const style = GRID_STATUS_STYLE[status];
                          const cellLabel = `${label}, ${row.startTime} to ${row.endTime} ${timezone}: ${status}`;
                          return (
                            <TableCell key={label} align="center" sx={{ px: 0.75, py: 0.5 }}>
                              {selectable && slot ? (
                                <Button
                                  aria-label={cellLabel}
                                  onClick={() => onSelect(slot)}
                                  sx={{
                                    width: '100%',
                                    minHeight: 36,
                                    px: 1,
                                    py: 0.65,
                                    borderRadius: '999px',
                                    border: `1px solid ${style.borderColor}`,
                                    backgroundColor: style.backgroundColor,
                                    color: style.color,
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    textTransform: 'none',
                                    whiteSpace: 'nowrap',
                                    '&:hover': {
                                      backgroundColor: style.backgroundColor,
                                      filter: 'brightness(0.97)',
                                    },
                                  }}
                                >
                                  Available
                                </Button>
                              ) : (
                                <Box
                                  component="span"
                                  role="status"
                                  aria-label={cellLabel}
                                  sx={{
                                    width: '100%',
                                    minHeight: 36,
                                    px: 1,
                                    py: 0.65,
                                    boxSizing: 'border-box',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '999px',
                                    border: `1px solid ${style.borderColor}`,
                                    backgroundColor: style.backgroundColor,
                                    color: style.color,
                                    fontSize: '0.78rem',
                                    fontWeight: 700,
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {status}
                                </Box>
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
};

import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material';

interface DateRangeFilterProps {
  appliedFrom?: string;
  appliedTo?: string;
  label?: string;
  /** When true, date changes apply immediately and the Apply Filter button is hidden. */
  autoApply?: boolean;
  /**
   * When true, both Apply Filter and Clear Filter actions are hidden and date
   * changes apply immediately. Use for TE Admin sections that must filter live.
   */
  hideActionButtons?: boolean;
  clearIcon?: React.ReactNode;
  clearTooltip?: string;
  onApply: (from: string, to: string) => void;
  onClear: () => void;
}

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  appliedFrom = '',
  appliedTo = '',
  label = 'Date Range',
  autoApply = false,
  hideActionButtons = false,
  clearIcon,
  clearTooltip = 'Clear filter',
  onApply,
  onClear,
}) => {
  const [from, setFrom] = useState(appliedFrom);
  const [to, setTo] = useState(appliedTo);
  const [error, setError] = useState('');
  const instantApply = autoApply || hideActionButtons;

  useEffect(() => {
    setFrom(appliedFrom);
    setTo(appliedTo);
  }, [appliedFrom, appliedTo]);

  const validateAndSync = (nextFrom: string, nextTo: string, triggerApply: boolean) => {
    if (nextFrom && nextTo && nextFrom > nextTo) {
      setError('From Date cannot be later than To Date.');
      return;
    }
    setError('');
    if (triggerApply) {
      onApply(nextFrom, nextTo);
    }
  };

  const apply = () => {
    validateAndSync(from, to, true);
  };

  const clear = () => {
    setFrom('');
    setTo('');
    setError('');
    onClear();
  };

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      {label && (
        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
          {label}
        </Typography>
      )}
      <TextField
        size="small"
        type="date"
        label="From Date"
        value={from}
        onChange={(e) => {
          const nextFrom = e.target.value;
          setFrom(nextFrom);
          if (instantApply) validateAndSync(nextFrom, to, true);
        }}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: 145 }}
      />
      <TextField
        size="small"
        type="date"
        label="To Date"
        value={to}
        onChange={(e) => {
          const nextTo = e.target.value;
          setTo(nextTo);
          if (instantApply) validateAndSync(from, nextTo, true);
        }}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: 145 }}
      />
      {!instantApply && (
        <Button size="small" variant="contained" onClick={apply}>
          Apply Filter
        </Button>
      )}
      {!hideActionButtons &&
        (clearIcon ? (
          <Tooltip title={clearTooltip}>
            <IconButton size="small" aria-label={clearTooltip} onClick={clear}>
              {clearIcon}
            </IconButton>
          </Tooltip>
        ) : (
          <Button size="small" variant={instantApply ? 'outlined' : 'text'} onClick={clear} disabled={!from && !to}>
            Clear Filter
          </Button>
        ))}
      {error && (
        <Alert severity="error" sx={{ py: 0, width: '100%' }}>
          {error}
        </Alert>
      )}
    </Box>
  );
};

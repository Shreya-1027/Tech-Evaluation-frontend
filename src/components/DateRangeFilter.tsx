import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material';

interface DateRangeFilterProps {
  appliedFrom?: string;
  appliedTo?: string;
  label?: string;
  autoApply?: boolean;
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
  clearIcon,
  clearTooltip = 'Clear filter',
  onApply,
  onClear,
}) => {
  const [from, setFrom] = useState(appliedFrom);
  const [to, setTo] = useState(appliedTo);
  const [error, setError] = useState('');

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
          if (autoApply) validateAndSync(nextFrom, to, true);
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
          if (autoApply) validateAndSync(from, nextTo, true);
        }}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: 145 }}
      />
      {!autoApply && (
        <Button size="small" variant="contained" onClick={apply}>
          Apply Filter
        </Button>
      )}
      {clearIcon ? (
        <Tooltip title={clearTooltip}>
          <IconButton size="small" aria-label={clearTooltip} onClick={clear}>
            {clearIcon}
          </IconButton>
        </Tooltip>
      ) : (
        <Button size="small" variant={autoApply ? 'outlined' : 'text'} onClick={clear} disabled={!from && !to}>
          Clear Filter
        </Button>
      )}
      {error && (
        <Alert severity="error" sx={{ py: 0, width: '100%' }}>
          {error}
        </Alert>
      )}
    </Box>
  );
};

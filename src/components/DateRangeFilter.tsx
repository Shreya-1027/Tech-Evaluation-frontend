import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';

interface DateRangeFilterProps {
  appliedFrom?: string;
  appliedTo?: string;
  label?: string;
  onApply: (from: string, to: string) => void;
  onClear: () => void;
}

export const DateRangeFilter: React.FC<DateRangeFilterProps> = ({
  appliedFrom = '',
  appliedTo = '',
  label = 'Date Range',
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

  const apply = () => {
    if (from && to && from > to) {
      setError('From Date cannot be later than To Date.');
      return;
    }
    setError('');
    onApply(from, to);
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
        onChange={(e) => setFrom(e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: 145 }}
      />
      <TextField
        size="small"
        type="date"
        label="To Date"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: 145 }}
      />
      <Button size="small" variant="contained" onClick={apply}>Apply Filter</Button>
      <Button size="small" variant="text" onClick={clear} disabled={!from && !to}>Clear Filter</Button>
      {error && (
        <Alert severity="error" sx={{ py: 0, width: '100%' }}>
          {error}
        </Alert>
      )}
    </Box>
  );
};

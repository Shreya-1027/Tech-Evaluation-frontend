import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, IconButton, TextField, Tooltip, Typography } from '@mui/material';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';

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
  appearance?: 'default' | 'soft';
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
  appearance = 'default',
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

  const soft = appearance === 'soft';
  const dateField = (fieldLabel: string, value: string, onChange: (value: string) => void) => (
    <Box key={fieldLabel} sx={{ display: 'flex', flexDirection: 'column', minWidth: soft ? 168 : 145, flex: soft ? '1 1 168px' : undefined }}>
      {soft && (
        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: '#94A3B8', mb: 0.6 }}>
          {fieldLabel}
        </Typography>
      )}
      <TextField
        size="small"
        type="date"
        label={soft ? undefined : fieldLabel}
        hiddenLabel={soft}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={{ minWidth: soft ? 0 : 145, width: soft ? '100%' : undefined }}
      />
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: soft ? 'flex-end' : 'center', gap: soft ? 1.25 : 1, flex: soft ? '1 1 420px' : undefined }}>
      {!soft && label && (
        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)' }}>
          {label}
        </Typography>
      )}
      {dateField('From Date', from, (nextFrom) => {
        setFrom(nextFrom);
        if (instantApply) validateAndSync(nextFrom, to, true);
      })}
      {dateField('To Date', to, (nextTo) => {
        setTo(nextTo);
        if (instantApply) validateAndSync(from, nextTo, true);
      })}
      {!instantApply && (
        <Button size="small" variant="contained" startIcon={soft ? <FilterAltOutlinedIcon sx={{ fontSize: 16 }} /> : undefined} onClick={apply}>
          Apply Filter
        </Button>
      )}
      {!hideActionButtons && (
        clearIcon ? (
          <Tooltip title={clearTooltip}>
            <span>
              <IconButton size="small" aria-label={clearTooltip} onClick={clear} disabled={!from && !to}>
                {clearIcon}
              </IconButton>
            </span>
          </Tooltip>
        ) : (
          <Button size="small" variant={instantApply ? 'outlined' : 'text'} startIcon={soft ? <RestartAltRoundedIcon sx={{ fontSize: 16 }} /> : undefined} onClick={clear} disabled={!from && !to}>
            Clear Filter
          </Button>
        )
      )}
      {error && (
        <Alert severity="error" sx={{ py: 0, width: '100%' }}>
          {error}
        </Alert>
      )}
    </Box>
  );
};

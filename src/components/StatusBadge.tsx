import React from 'react';
import { Box, Typography } from '@mui/material';
import { getStatusVisual } from '../utils/formatters';

interface StatusBadgeProps {
  status: string;
  label?: string;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label = status, size = 'sm' }) => {
  const vis = getStatusVisual(status);
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: size === 'sm' ? 1 : 1.25,
        py: size === 'sm' ? 0.3 : 0.45,
        borderRadius: '6px',
        background: vis.bg,
        border: `1px solid ${vis.border}`,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <Box
        component="span"
        sx={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          backgroundColor: vis.dot,
          flexShrink: 0,
        }}
      />
      <Typography
        component="span"
        sx={{
          fontSize: size === 'sm' ? '0.73rem' : '0.78rem',
          fontWeight: 600,
          color: vis.text,
          lineHeight: 1.2,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
};

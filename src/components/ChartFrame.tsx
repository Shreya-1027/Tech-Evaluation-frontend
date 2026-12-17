import React from 'react';
import { Box, Typography } from '@mui/material';

interface ChartFrameProps {
  count: number;
  fill?: boolean;
  height?: number;
  children: React.ReactElement<{ responsive?: boolean; width?: string; height?: number | string }>;
}

export function ChartFrame({ count, fill, height = 210, children }: ChartFrameProps) {
  if (!count) {
    return (
      <Typography variant="body2" color="text.secondary"
        sx={{ display: 'grid', placeItems: 'center', minHeight: fill ? 0 : 128, flex: fill ? 1 : undefined, bgcolor: 'var(--color-bg-subtle)', borderRadius: '12px' }}>
        No data available
      </Typography>
    );
  }
  const chartHeight = count === 1 ? Math.min(height, 168) : height;
  return (
    <Box sx={{ width: '100%', minWidth: 0, minHeight: 0, flex: fill ? 1 : undefined, height: fill ? '100%' : chartHeight }}>
      {React.cloneElement(children, { responsive: true, width: '100%', height: fill ? '100%' : chartHeight })}
    </Box>
  );
}

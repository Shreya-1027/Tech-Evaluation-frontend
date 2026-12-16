import React from 'react';
import { Box, Typography } from '@mui/material';
import { formatDateTime } from '../utils/formatters';

export interface TimelineItem {
  id: string;
  title: string;
  subtitle?: React.ReactNode;
  actor: string;
  timestamp: string;
  tone?: 'forest' | 'success' | 'pending' | 'error';
}

export const ActivityTimeline: React.FC<{ items: TimelineItem[] }> = ({ items }) => {
  const dotColors: Record<NonNullable<TimelineItem['tone']>, string> = {
    forest: 'var(--color-primary)',
    success: 'var(--color-success)',
    pending: 'var(--color-pending)',
    error: 'var(--color-error)',
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {items.map((item, idx) => (
        <Box key={item.id} sx={{ display: 'flex', gap: 2, position: 'relative', pb: idx < items.length - 1 ? 2.5 : 0 }}>
          {idx < items.length - 1 && (
            <Box
              sx={{
                position: 'absolute',
                left: 6,
                top: 16,
                bottom: 0,
                width: '1.5px',
                backgroundColor: 'var(--color-border)',
              }}
            />
          )}
          <Box
            sx={{
              width: 13,
              height: 13,
              borderRadius: '50%',
              backgroundColor: dotColors[item.tone || 'forest'],
              border: '2px solid var(--color-bg-card)',
              boxShadow: '0 0 0 1px var(--color-border)',
              mt: 0.5,
              flexShrink: 0,
              zIndex: 1,
            }}
          />
          <Box sx={{ flex: 1 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                {item.title}
              </Typography>
              <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                {formatDateTime(item.timestamp)}
              </Typography>
            </Box>
            {item.subtitle && (
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.25 }}>
                {item.subtitle}
              </Typography>
            )}
            <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600, display: 'block', mt: 0.25 }}>
              By {item.actor}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
};

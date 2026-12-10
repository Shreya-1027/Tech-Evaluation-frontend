import React from 'react';
import { Box, Button, Typography } from '@mui/material';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
}) => {
  return (
    <Box
      sx={{
        py: 6,
        px: 3,
        textAlign: 'center',
        border: '1px dashed var(--color-border)',
        borderRadius: '10px',
        backgroundColor: 'var(--color-bg-card)',
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          borderRadius: '12px',
          background: 'var(--color-primary-soft-bg)',
          border: '1px solid var(--color-primary-soft-border)',
          color: 'var(--color-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mx: 'auto',
          mb: 1.75,
        }}
      >
        {icon || <InboxOutlinedIcon />}
      </Box>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 0.5 }}>
        {title}
      </Typography>
      <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', maxWidth: 420, mx: 'auto', mb: actionLabel ? 2.25 : 0 }}>
        {description}
      </Typography>
      {actionLabel && onAction && (
        <Button variant="contained" color="primary" size="small" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </Box>
  );
};

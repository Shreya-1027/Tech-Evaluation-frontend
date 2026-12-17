import React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { motion } from 'motion/react';
import { useCountUp } from '../hooks/useCountUp';

interface StatCardProps {
  label: string;
  value: number | string;
  helper?: string;
  icon?: React.ReactNode;
  accentTone?: 'forest' | 'pink' | 'info' | 'success' | 'pending' | 'error' | 'neutral';
  onClick?: () => void;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  helper,
  icon,
  accentTone = 'forest',
  onClick,
}) => {
  const isNumeric = typeof value === 'number';
  const animatedVal = useCountUp(isNumeric ? value : 0);

  const toneStyles: Record<NonNullable<StatCardProps['accentTone']>, { bg: string; fg: string; border: string }> = {
    forest: { bg: 'var(--color-primary-soft-bg)', fg: 'var(--color-primary)', border: 'var(--color-primary-soft-border)' },
    pink: { bg: 'var(--color-secondary-soft)', fg: 'var(--color-primary)', border: 'var(--color-accent-border)' },
    info: { bg: 'var(--color-information-soft)', fg: 'var(--color-information-text)', border: 'var(--color-information-border)' },
    success: { bg: 'var(--color-success-soft)', fg: 'var(--color-success-text)', border: 'var(--color-success-border)' },
    pending: { bg: 'var(--color-pending-soft)', fg: 'var(--color-pending-text)', border: 'var(--color-pending-border)' },
    error: { bg: 'var(--color-error-soft)', fg: 'var(--color-error-text)', border: 'var(--color-error-border)' },
    neutral: { bg: 'var(--color-neutral-soft)', fg: 'var(--color-text-muted)', border: 'var(--color-neutral-border)' },
  };

  return (
    <motion.div
      whileHover={onClick ? { y: -2 } : undefined}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      style={{ height: '100%', minWidth: 0 }}
    >
      <Paper
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={onClick ? (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        } : undefined}
        sx={{
          p: { xs: 1.5, sm: 2 },
          minWidth: 0,
          overflowWrap: 'anywhere',
          height: '100%',
          border: '1px solid var(--color-glass-border)',
          borderRadius: '16px',
          background: 'var(--color-bg-card-gloss)',
          boxShadow: 'var(--shadow-card)',
          cursor: onClick ? 'pointer' : 'default',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          transition: 'border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
          '&:hover': onClick
            ? {
                borderColor: 'var(--color-secondary)',
                boxShadow: 'var(--shadow-hover)',
              }
            : undefined,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', fontWeight: 600, fontSize: '0.8125rem' }}>
            {label}
          </Typography>
          {icon && (
            <Box
              sx={{
                width: 34,
                height: 34,
                borderRadius: '8px',
                background: toneStyles[accentTone].bg,
                border: `1px solid ${toneStyles[accentTone].border}`,
                boxShadow: 'inset 0 1px 0 var(--color-card-inset)',
                color: toneStyles[accentTone].fg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {icon}
            </Box>
          )}
        </Box>

        <Box>
          <Typography
            variant="h4"
            className="tabular-nums"
            sx={{
              fontWeight: 700,
              color: 'var(--color-text-primary)',
              fontSize: 'clamp(1.55rem, 2vw, 1.85rem)', overflowWrap: 'anywhere',
              lineHeight: 1.2,
            }}
          >
            {isNumeric ? animatedVal.toLocaleString() : value}
          </Typography>
          {helper && (
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', mt: 0.5, display: 'block' }}>
              {helper}
            </Typography>
          )}
        </Box>
      </Paper>
    </motion.div>
  );
};

import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import { motion } from 'motion/react';
import { WORKFLOW_STAGES } from '../types';

interface WorkflowStepperProps {
  currentStepIndex: number;
  cancelled?: boolean;
  compact?: boolean;
}

export const WorkflowStepper: React.FC<WorkflowStepperProps> = ({
  currentStepIndex,
  cancelled = false,
  compact = false,
}) => {
  return (
    <Box sx={{ width: '100%', overflowX: 'auto', py: 1 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          minWidth: compact ? 640 : 940,
          gap: 0.5,
        }}
      >
        {WORKFLOW_STAGES.map((stage, idx) => {
          const isCompleted = !cancelled && idx < currentStepIndex;
          const isCurrent = !cancelled && idx === currentStepIndex;
          const isCancelledStep = cancelled && idx === currentStepIndex;

          return (
            <Box
              key={stage}
              sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                position: 'relative',
                px: 0.25,
              }}
            >
              {/* Connector line */}
              {idx < WORKFLOW_STAGES.length - 1 && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 12,
                    left: '50%',
                    width: '100%',
                    height: 2,
                    backgroundColor: isCompleted ? 'var(--color-success)' : 'var(--color-border)',
                    zIndex: 0,
                  }}
                />
              )}

              <Tooltip title={`${idx + 1}. ${stage}`} arrow>
                <motion.div
                  initial={false}
                  animate={{ scale: isCurrent ? 1.08 : 1 }}
                  transition={{ duration: 0.2 }}
                  style={{ position: 'relative', zIndex: 1 }}
                >
                  <Box
                    sx={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      background: isCancelledStep
                        ? 'var(--color-error)'
                        : isCompleted
                        ? 'var(--color-success)'
                        : isCurrent
                        ? 'var(--color-primary-gloss)'
                        : 'var(--color-bg-card)',
                      boxShadow:
                        isCancelledStep || isCompleted || isCurrent
                          ? 'inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 6px rgba(0, 0, 0, 0.2)'
                          : 'none',
                      color:
                        isCancelledStep || isCompleted || isCurrent ? '#FFFFFF' : 'var(--color-text-secondary)',
                      border: `2px solid ${
                        isCancelledStep
                          ? 'var(--color-error)'
                          : isCompleted
                          ? 'var(--color-success)'
                          : isCurrent
                          ? 'var(--color-primary)'
                          : 'var(--color-border)'
                      }`,
                    }}
                  >
                    {isCompleted ? <CheckIcon sx={{ fontSize: 14 }} /> : idx + 1}
                  </Box>
                </motion.div>
              </Tooltip>

              <Typography
                variant="caption"
                sx={{
                  mt: 0.75,
                  textAlign: 'center',
                  fontSize: '0.66rem',
                  lineHeight: 1.2,
                  fontWeight: isCurrent ? 700 : 500,
                  color: isCancelledStep
                    ? 'var(--color-error)'
                    : isCurrent
                    ? 'var(--color-primary)'
                    : isCompleted
                    ? 'var(--color-text-primary)'
                    : 'var(--color-text-secondary)',
                }}
              >
                {stage}
              </Typography>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
};

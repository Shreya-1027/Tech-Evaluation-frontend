import React from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import LockPersonOutlinedIcon from '@mui/icons-material/LockPersonOutlined';
import TimerOffOutlinedIcon from '@mui/icons-material/TimerOffOutlined';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const SessionExpiredPage: React.FC = () => {
  const { clearSessionExpired } = useAuth();
  const navigate = useNavigate();

  const handleReturnToLogin = () => {
    clearSessionExpired();
    navigate('/login', { replace: true });
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        backgroundColor: 'var(--color-bg-app)',
        backgroundImage: 'var(--color-bg-app-mesh)',
        backgroundAttachment: 'fixed',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 3,
      }}
    >
      <Paper
        sx={{
          maxWidth: 440,
          width: '100%',
          p: 4,
          textAlign: 'center',
          border: '1px solid var(--color-glass-border)',
          borderRadius: '14px',
          background: 'var(--color-bg-card-gloss)',
          backdropFilter: 'blur(20px) saturate(165%)',
          boxShadow: 'var(--color-glass-shadow)',
        }}
      >
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '14px',
            backgroundColor: 'var(--color-pending-soft)',
            border: '1px solid var(--color-pending-border)',
            color: 'var(--color-pending-text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mx: 'auto',
            mb: 2.5,
          }}
        >
          <TimerOffOutlinedIcon fontSize="large" />
        </Box>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
          Session Expired
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3, lineHeight: 1.6 }}>
          Your authenticated session timed out for security. Sign in again to resume managing evaluations and workflow approvals.
        </Typography>
        <Button variant="contained" color="primary" fullWidth onClick={handleReturnToLogin}>
          Return to Sign In
        </Button>
      </Paper>
    </Box>
  );
};

export const UnauthorizedPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: '70vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 3,
      }}
    >
      <Paper
        sx={{
          maxWidth: 460,
          width: '100%',
          p: 4,
          textAlign: 'center',
          border: '1px solid var(--color-border)',
          borderRadius: 2.5,
          background: 'var(--color-bg-card-gloss)',
        }}
      >
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '14px',
            backgroundColor: 'var(--color-error-soft)',
            border: '1px solid var(--color-error-border)',
            color: 'var(--color-error-text)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            mx: 'auto',
            mb: 2.5,
          }}
        >
          <LockPersonOutlinedIcon fontSize="large" />
        </Box>
        <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
          Unauthorized Access
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3, lineHeight: 1.6 }}>
          Your active role does not have permission to view this module. Contact your Main Admin if you require additional scope.
        </Typography>
        <Button variant="contained" color="primary" onClick={() => navigate('/dashboard')}>
          Go to My Dashboard
        </Button>
      </Paper>
    </Box>
  );
};

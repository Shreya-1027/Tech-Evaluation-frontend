import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import { Tooltip } from '@mui/material';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { LoginIllustration } from '../../animations/LoginIllustration';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, UserRole } from '../../types';
import { useToast } from '../../context/ToastContext';
import { useAppTheme } from '../../context/ThemeContext';

type AuthViewMode = 'login' | 'mfa' | 'forgot' | 'reset';

const DEMO_ACCOUNTS: { role: UserRole; username: string; note: string }[] = [
  { role: UserRole.MAIN_ADMIN, username: 'admin', note: 'Full System · MFA' },
  { role: UserRole.RECRUITER, username: 'recruiter', note: 'Candidate & Requests' },
  { role: UserRole.EVALUATOR_ADMIN, username: 'evaladmin', note: 'Matching, Scheduling, Calendars' },
  { role: UserRole.EVALUATOR, username: 'evaluator', note: 'Skillsets, Availability, Interviews' },
  { role: UserRole.FINANCE_AUDITOR, username: 'finance', note: 'Billing & Audit · MFA' },
];

export const LoginPage: React.FC = () => {
  const { login, verifyMfa, cancelMfa, pendingMfaUser, switchRoleDemo } = useAuth();
  const { showToast } = useToast();
  const { mode, toggleMode, tokens } = useAppTheme();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<AuthViewMode>('login');
  const [identifier, setIdentifier] = useState('evaladmin');
  const [password, setPassword] = useState('demo1234');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [mfaCode, setMfaCode] = useState('245810');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await login(identifier, password, keepSignedIn);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
      return;
    }

    if (res.requiresMfa) {
      setViewMode('mfa');
      return;
    }

    showToast('Signed in successfully', 'success');
    navigate('/dashboard', { replace: true });
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const res = await verifyMfa(mfaCode);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Invalid MFA code.');
      return;
    }
    showToast('MFA verified. Welcome back.', 'success');
    navigate('/dashboard', { replace: true });
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      setError('Enter a valid corporate email address.');
      return;
    }
    setInfoMessage(`Password reset token dispatched to ${resetEmail}. Proceed below to set a new password.`);
    setViewMode('reset');
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setInfoMessage('Password updated successfully. You may now sign in.');
    setViewMode('login');
  };

  const handleDemoSwitch = (role: UserRole) => {
    switchRoleDemo(role);
    showToast(`Signed in as ${ROLE_LABELS[role]}`, 'success');
    navigate('/dashboard', { replace: true });
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        backgroundColor: 'var(--color-bg-app)',
        backgroundImage: 'var(--color-bg-app-mesh)',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Left Section — Animated Illustration (50% desktop width, seamless even canvas) */}
      <Box
        sx={{
          width: { xs: '100%', md: '50%' },
          backgroundColor: 'transparent',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: { xs: 3, md: 5 },
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Top-left Application Logo (no background behind logo) */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, position: 'relative', zIndex: 1 }}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '8px',
              backgroundColor: 'transparent',
              border: '1.5px solid var(--color-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary)',
              fontWeight: 800,
              fontSize: '0.9rem',
              letterSpacing: '-0.02em',
            }}
          >
            TE
          </Box>
          <Typography
            variant="subtitle1"
            sx={{ fontWeight: 700, color: 'var(--color-text-primary)', letterSpacing: '-0.01em' }}
          >
            SylvaEval
          </Typography>
        </Box>

        {/* Centered Animated Vector Illustration */}
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            py: { xs: 2, md: 4 },
            position: 'relative',
            zIndex: 1,
          }}
        >
          <Box sx={{ display: { xs: 'none', md: 'flex' }, width: '100%', justifyContent: 'center' }}>
            <LoginIllustration />
          </Box>
          <Box sx={{ display: { xs: 'flex', md: 'none' }, width: '100%', justifyContent: 'center' }}>
            <LoginIllustration compact />
          </Box>
        </Box>

        {/* Minimal footer attribution — clean text, no pill clutter */}
        <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', fontWeight: 500, position: 'relative', zIndex: 1 }}>
          Technical Evaluation Management & Workflow Automation System · Domestic, US & UK Operations
        </Typography>
      </Box>

      {/* Right Section — Frosted Glass Authentication Card (50% desktop width) */}
      <Box
        sx={{
          width: { xs: '100%', md: '50%' },
          backgroundColor: 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: { xs: 2.5, sm: 4, md: 6 },
          position: 'relative',
        }}
      >
        <Tooltip title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}>
          <IconButton
            onClick={toggleMode}
            size="small"
            aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            sx={{
              position: 'absolute',
              top: 20,
              right: 20,
              border: '1px solid var(--color-glass-border)',
              borderRadius: '8px',
              p: 0.9,
              color: 'var(--color-primary)',
              backgroundColor: 'var(--color-bg-card)',
              backdropFilter: 'blur(12px)',
              '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
            }}
          >
            {mode === 'light' ? <DarkModeOutlinedIcon fontSize="small" /> : <LightModeOutlinedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          style={{ width: '100%', maxWidth: 460 }}
        >
          <Box
            sx={{
              p: { xs: 3, sm: 4 },
              borderRadius: '16px',
              background: 'var(--color-bg-card-gloss)',
              backdropFilter: 'blur(22px) saturate(165%)',
              WebkitBackdropFilter: 'blur(22px) saturate(165%)',
              border: '1px solid var(--color-glass-border)',
              boxShadow: 'var(--color-glass-shadow)',
            }}
          >
          {viewMode === 'login' && (
            <form onSubmit={handleLoginSubmit} noValidate>
              <Typography
                variant="h4"
                sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 1, fontSize: { xs: '1.75rem', md: '2rem' } }}
              >
                Welcome Back!
              </Typography>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3.5, lineHeight: 1.6 }}>
                Manage technical evaluations, streamline workflows and simplify collaboration.
              </Typography>

              {infoMessage && (
                <Alert
                  severity="success"
                  icon={<CheckCircleOutlineIcon fontSize="small" />}
                  sx={{ mb: 2.5, borderRadius: 2 }}
                  onClose={() => setInfoMessage('')}
                >
                  {infoMessage}
                </Alert>
              )}

              {error && (
                <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
                  {error}
                </Alert>
              )}

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
                <TextField
                  label="Email or Username"
                  placeholder="e.g. admin, recruiter, evaladmin"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  fullWidth
                  required
                  autoComplete="username"
                />

                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  fullWidth
                  required
                  autoComplete="current-password"
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            onClick={() => setShowPassword((prev) => !prev)}
                            edge="end"
                            size="small"
                          >
                            {showPassword ? (
                              <VisibilityOffOutlinedIcon fontSize="small" />
                            ) : (
                              <VisibilityOutlinedIcon fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />

                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={keepSignedIn}
                        onChange={(e) => setKeepSignedIn(e.target.checked)}
                        size="small"
                      />
                    }
                    label={
                      <Typography variant="body2" sx={{ color: 'var(--color-text-primary)', fontWeight: 500 }}>
                        Keep me signed in
                      </Typography>
                    }
                  />
                  <Link
                    component="button"
                    type="button"
                    variant="body2"
                    onClick={() => {
                      setError('');
                      setViewMode('forgot');
                    }}
                    sx={{
                      color: 'var(--color-primary)',
                      fontWeight: 600,
                      textDecoration: 'none',
                      '&:hover': { textDecoration: 'underline' },
                    }}
                  >
                    Forgot password?
                  </Link>
                </Box>

                <Button
                  type="submit"
                  variant="contained"
                  color="primary"
                  size="large"
                  fullWidth
                  disabled={submitting}
                  sx={{ py: 1.4, fontSize: '0.95rem', mt: 0.5 }}
                >
                  {submitting ? 'Signing In...' : 'Sign In'}
                </Button>
              </Box>

              {/* Demo Role Switcher for rapid inspection of all 5 portals */}
              <Divider sx={{ my: 3.5, borderColor: 'var(--color-border)' }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>
                  Quick Portal Preview (5 Roles)
                </Typography>
              </Divider>

              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
                {DEMO_ACCOUNTS.map((acc) => (
                  <Button
                    key={acc.role}
                    variant="outlined"
                    size="small"
                    onClick={() => handleDemoSwitch(acc.role)}
                    sx={{
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      py: 0.9,
                      px: 1.25,
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-text-primary)',
                      background: 'var(--color-bg-subtle)',
                      '&:hover': {
                        borderColor: 'var(--color-primary)',
                        background: 'var(--color-bg-hover)',
                      },
                    }}
                  >
                    <Box sx={{ overflow: 'hidden' }}>
                      <Typography
                        variant="caption"
                        sx={{ display: 'block', fontWeight: 700, color: 'var(--color-primary)', lineHeight: 1.25 }}
                        noWrap
                      >
                        {ROLE_LABELS[acc.role]}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ display: 'block', color: 'var(--color-text-secondary)', fontSize: '0.68rem' }}
                        noWrap
                      >
                        {acc.username} · {acc.note}
                      </Typography>
                    </Box>
                  </Button>
                ))}
              </Box>
            </form>
          )}

          {viewMode === 'mfa' && (
            <form onSubmit={handleMfaSubmit} noValidate>
              <Button
                startIcon={<ArrowBackIcon />}
                size="small"
                onClick={() => {
                  cancelMfa();
                  setViewMode('login');
                  setError('');
                }}
                sx={{ mb: 2, pl: 0, color: 'var(--color-primary)' }}
              >
                Back to Sign In
              </Button>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
                <LockOutlinedIcon sx={{ color: 'var(--color-primary)' }} />
                <Typography variant="h5" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  Two-Factor Verification
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3 }}>
                Enter the 6-digit authenticator code for <strong>{pendingMfaUser?.email}</strong>. (Demo code: 245810)
              </Typography>

              {error && (
                <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
                  {error}
                </Alert>
              )}

              <TextField
                label="6-Digit Verification Code"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                fullWidth
                slotProps={{ htmlInput: { maxLength: 6, className: 'font-mono-tabular' } }}
                sx={{ mb: 2.5 }}
              />
              <Button
                type="submit"
                variant="contained"
                color="primary"
                size="large"
                fullWidth
                disabled={submitting}
                sx={{ py: 1.35 }}
              >
                {submitting ? 'Verifying...' : 'Verify & Continue'}
              </Button>
            </form>
          )}

          {viewMode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} noValidate>
              <Button
                startIcon={<ArrowBackIcon />}
                size="small"
                onClick={() => {
                  setViewMode('login');
                  setError('');
                }}
                sx={{ mb: 2, pl: 0, color: 'var(--color-primary)' }}
              >
                Back to Sign In
              </Button>
              <Typography variant="h5" sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 1 }}>
                Forgot Password
              </Typography>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3 }}>
                Enter your registered work email to receive password reset instructions.
              </Typography>
              {error && (
                <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
                  {error}
                </Alert>
              )}
              <TextField
                label="Corporate Email"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                fullWidth
                required
                sx={{ mb: 2.5 }}
              />
              <Button type="submit" variant="contained" color="primary" size="large" fullWidth sx={{ py: 1.35 }}>
                Send Reset Instructions
              </Button>
            </form>
          )}

          {viewMode === 'reset' && (
            <form onSubmit={handleResetSubmit} noValidate>
              <Button
                startIcon={<ArrowBackIcon />}
                size="small"
                onClick={() => {
                  setViewMode('login');
                  setError('');
                }}
                sx={{ mb: 2, pl: 0, color: 'var(--color-primary)' }}
              >
                Back to Sign In
              </Button>
              <Typography variant="h5" sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 1 }}>
                Reset Password
              </Typography>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 3 }}>
                Choose a strong password for your SylvaEval account.
              </Typography>
              {error && (
                <Alert severity="error" sx={{ mb: 2.5, borderRadius: 2 }}>
                  {error}
                </Alert>
              )}
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField
                  label="New Password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  fullWidth
                  required
                />
                <TextField
                  label="Confirm Password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  fullWidth
                  required
                />
                <Button type="submit" variant="contained" color="primary" size="large" fullWidth sx={{ py: 1.35 }}>
                  Update Password
                </Button>
              </Box>
            </form>
          )}
          </Box>
        </motion.div>
      </Box>
    </Box>
  );
};

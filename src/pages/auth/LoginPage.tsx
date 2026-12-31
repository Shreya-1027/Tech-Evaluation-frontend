import { API_CONFIG } from '../../services/apiClient';
import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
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
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { Tooltip } from '@mui/material';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAppTheme } from '../../context/ThemeContext';
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from '../../utils/passwordPolicy';

type AuthViewMode = 'login' | 'mfa' | 'forgot' | 'reset';

export const LoginPage: React.FC = () => {
  const { login, verifyMfa, cancelMfa, pendingMfaUser } = useAuth();
  const { showToast } = useToast();
  const { mode, toggleMode, tokens } = useAppTheme();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<AuthViewMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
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
    if (!isValidPassword(newPassword)) {
      setError(PASSWORD_POLICY_MESSAGE);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setInfoMessage('Password updated successfully. You may now sign in.');
    setViewMode('login');
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        overflowX: 'hidden',
        background: 'var(--color-bg-app-mesh)',
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 1200,
          mx: 'auto',
          px: { xs: 2.5, sm: 4, md: 5 },
          py: { xs: 2.5, md: 3.5 },
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: { xs: 3, md: 4 },
        }}
      >
        {/* Top bar: Logo (left) & Theme toggle (right) */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '11px',
                background: 'var(--dk-solid, var(--color-primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '1.15rem',
                letterSpacing: '-0.04em',
                boxShadow: '0 6px 16px rgba(15, 23, 42, 0.14)',
              }}
            >
              S
            </Box>
            <Box>
              <Typography
                variant="subtitle1"
                sx={{ fontWeight: 750, color: 'var(--color-text-primary)', letterSpacing: '-0.01em', fontSize: '1.1rem', lineHeight: 1.2 }}
              >
                SylvaEval
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 500, display: 'block', lineHeight: 1.2 }}>
                Evaluation Portal
              </Typography>
            </Box>
          </Box>

          <Tooltip title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}>
            <IconButton
              onClick={toggleMode}
              size="small"
              aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              sx={{
                border: '1px solid var(--color-glass-border)',
                borderRadius: '10px',
                p: 1,
                color: 'var(--color-primary)',
                backgroundColor: 'var(--color-bg-card)',
                backdropFilter: 'blur(12px)',
                '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
              }}
            >
              {mode === 'light' ? <DarkModeOutlinedIcon fontSize="small" /> : <LightModeOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Box>

        {/* Main 2-column content */}
        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center' }}>
          <Box
            sx={{
              width: '100%',
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1.1fr 0.9fr' },
              alignItems: 'stretch',
              gap: { xs: 4, md: 6 },
            }}
          >
            {/* Brand column */}
            <Box sx={{ maxWidth: 540, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <Typography
              component="h1"
              sx={{
                color: 'var(--color-text-primary)',
                fontWeight: 800,
                letterSpacing: '-0.04em',
                lineHeight: 1.1,
                fontSize: { xs: 'clamp(1.6rem, 7vw, 2.2rem)', md: 'clamp(2.1rem, 3vw, 2.85rem)' },
              }}
            >
              Smarter Evaluations.
              <br />
              Better Decisions.
            </Typography>
            <Typography
              sx={{
                color: 'var(--color-text-secondary)',
                mt: 1.5,
                lineHeight: 1.65,
                fontSize: { xs: '0.9rem', md: '0.98rem' },
              }}
            >
              Manage technical evaluations, streamline recruitment workflows, and make better decisions through intelligent assessment management.
            </Typography>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2.5 }}>
              {['Structured Rubrics', 'Live Scheduling', 'Audit-Ready Reports'].map((label) => (
                <Box
                  key={label}
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.65,
                    px: 1.25,
                    py: 0.6,
                    borderRadius: '999px',
                    color: 'var(--color-text-primary)',
                    border: '1px solid var(--color-primary-soft-border)',
                    backgroundColor: 'var(--color-primary-soft-bg)',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                  }}
                >
                  <CheckCircleOutlineIcon sx={{ fontSize: 15, color: 'var(--color-primary)' }} />
                  {label}
                </Box>
              ))}
            </Box>

            <Box
              sx={{
                display: { xs: 'none', md: 'grid' },
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 1.5,
                mt: 3.5,
              }}
            >
              {[
                {
                  icon: <AssignmentTurnedInOutlinedIcon fontSize="small" />,
                  title: 'Rubric Scoring',
                  desc: 'Consistent, structured candidate evaluations.',
                },
                {
                  icon: <EventAvailableOutlinedIcon fontSize="small" />,
                  title: 'Smart Scheduling',
                  desc: 'Conflict-free panel & slot coordination.',
                },
                {
                  icon: <AssessmentOutlinedIcon fontSize="small" />,
                  title: 'Actionable Reports',
                  desc: 'Real-time analytics and exportable summaries.',
                },
                {
                  icon: <VerifiedUserOutlinedIcon fontSize="small" />,
                  title: 'Role-Based Access',
                  desc: 'Granular permissions across every team.',
                },
              ].map((item) => (
                <Box
                  key={item.title}
                  sx={{
                    p: 2,
                    borderRadius: '14px',
                    background: 'var(--color-bg-card-gloss)',
                    backdropFilter: 'blur(12px)',
                    border: '1px solid var(--color-glass-border)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.75,
                  }}
                >
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-primary)',
                      backgroundColor: 'var(--color-primary-soft-bg)',
                      border: '1px solid var(--color-primary-soft-border)',
                    }}
                  >
                    {item.icon}
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                    {item.title}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', lineHeight: 1.45 }}>
                    {item.desc}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>

          {/* Authentication card column */}
          <Box sx={{ display: 'flex', justifyContent: { xs: 'center', md: 'flex-end' }, alignItems: 'stretch' }}>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          style={{ width: '100%', maxWidth: 440, display: 'flex' }}
        >
          <Box
            sx={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              p: { xs: 3, sm: 4.5 },
              borderRadius: '20px',
              background: 'var(--color-bg-card-gloss)',
              backdropFilter: 'blur(18px)',
              border: '1px solid var(--color-glass-border)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
                {viewMode === 'login' && (
                  <form onSubmit={handleLoginSubmit} noValidate>
                    <Typography
                      variant="h4"
                      sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 0.75, fontSize: { xs: '1.5rem', md: '1.85rem' }, pr: { xs: 4, md: 0 } }}
                    >
                      Welcome Back
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: 'var(--color-text-secondary)', mb: 3 }}
                    >
                      Sign in with your credentials to access your workspace.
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
                        placeholder="name@company.com"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        fullWidth
                        required
                        autoComplete="username"
                      />

                      <TextField
                        label="Password"
                        placeholder="Enter your password"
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
                        sx={{ py: 1.4, fontSize: '0.95rem', fontWeight: 600, borderRadius: '10px', mt: 0.5 }}
                      >
                        {submitting ? 'Signing In...' : 'Sign In'}
                      </Button>

                      <Box
                        sx={{
                          mt: 1,
                          pt: 2,
                          borderTop: '1px solid var(--color-border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 0.75,
                          color: 'var(--color-text-secondary)',
                        }}
                      >
                        <LockOutlinedIcon sx={{ fontSize: 15 }} />
                        <Typography variant="caption" sx={{ fontWeight: 500 }}>
                          Protected by role-based access control
                        </Typography>
                      </Box>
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
        </Box>

        {/* Bottom footer */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            Technical Evaluation Management & Workflow Automation
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            SylvaEval
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};

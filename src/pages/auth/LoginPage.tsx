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
import { Tooltip } from '@mui/material';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { LoginIllustration } from '../../animations/LoginIllustration';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAppTheme } from '../../context/ThemeContext';
import { ROLE_LABELS, UserRole } from '../../types';
import { isValidPassword, PASSWORD_POLICY_MESSAGE } from '../../utils/passwordPolicy';

type AuthViewMode = 'login' | 'mfa' | 'forgot' | 'reset';

const ROLE_LOGIN_ACCOUNTS: { role: UserRole; username: string }[] = [
  { role: UserRole.MAIN_ADMIN, username: 'admin' },
  { role: UserRole.RECRUITER, username: 'recruiter' },
  { role: UserRole.EVALUATOR_ADMIN, username: 'evaladmin' },
  { role: UserRole.EVALUATOR, username: 'evaluator' },
  { role: UserRole.FINANCE_AUDITOR, username: 'finance' },
];

export const LoginPage: React.FC = () => {
  const { login, verifyMfa, cancelMfa, pendingMfaUser } = useAuth();
  const { showToast } = useToast();
  const { mode, toggleMode, tokens } = useAppTheme();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<AuthViewMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [mfaCode, setMfaCode] = useState('245810');
  const [resetEmail, setResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectRoleAccount = (role: UserRole, username: string) => {
    setSelectedRole(role);
    setIdentifier(username);
    setPassword('');
    setError('');
  };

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
        flexDirection: { xs: 'column', md: 'row' },
        overflowX: 'hidden',
        background: 'var(--color-bg-app-mesh)',
      }}
    >
      {/* Brand panel */}
      <Box
        sx={{
          width: { xs: '100%', md: '48%', lg: '54%' },
          minHeight: { md: '100vh' },
          background: 'transparent',
          color: 'var(--color-text-primary)',
          borderRadius: { xs: '0 0 20px 20px', md: '0 20px 20px 0' },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: { xs: 2, md: 3 },
          p: { xs: 2.5, sm: 3.5, md: 5, lg: 6 },
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, position: 'relative', zIndex: 1 }}>
          <Box
            sx={{
              width: 42,
              height: 42,
              borderRadius: '12px',
              background: 'transparent',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--color-primary)',
              fontWeight: 800,
              fontSize: '1.2rem',
              letterSpacing: '-0.04em',
              position: 'relative',
              boxShadow: 'none',
            }}
          >
            S
            <CheckCircleOutlineIcon
              sx={{
                position: 'absolute',
                right: -5,
                bottom: -4,
                fontSize: 17,
                color: 'var(--color-primary)',
                backgroundColor: 'transparent',
                borderRadius: '50%',
              }}
            />
          </Box>
          <Typography
            variant="subtitle1"
            sx={{ fontWeight: 750, color: 'var(--color-text-primary)', letterSpacing: '-0.01em', fontSize: '1.12rem' }}
          >
            SylvaEval
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 590, mt: { xs: 1, md: 'auto' }, mb: { xs: 0, md: 1 } }}>
          <Typography
            component="h1"
            sx={{
              color: 'var(--color-text-primary)',
              fontWeight: 800,
              letterSpacing: '-0.045em',
              lineHeight: 1.08,
              fontSize: { xs: 'clamp(1.5rem, 7vw, 2.3rem)', md: 'clamp(2rem, 3.45vw, 3.25rem)' },
              maxWidth: 560,
            }}
          >
            Smarter Evaluations.
            <br />
            Better Decisions.
          </Typography>
          <Typography
            sx={{
              color: 'var(--color-text-primary)',
              mt: 1.5,
              maxWidth: 510,
              lineHeight: 1.7,
              fontSize: { xs: '0.88rem', md: '0.98rem' },
            }}
          >
            Manage technical evaluations, streamline recruitment workflows, and make better decisions through intelligent assessment management.
          </Typography>
        </Box>

        <Box
          sx={{
            flex: '1 1 auto',
            display: { xs: 'none', md: 'flex' },
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: { xs: 0, md: 260 },
            py: { xs: 0, md: 1 },
            position: 'relative',
            zIndex: 1,
          }}
        >
          <Box sx={{ display: { xs: 'none', md: 'flex' }, width: '100%', justifyContent: 'center' }}>
            <LoginIllustration />
          </Box>
        </Box>

        <Box
          sx={{
            display: { xs: 'flex', md: 'none' },
            flexWrap: 'wrap',
            gap: 1,
            position: 'relative',
            zIndex: 1,
          }}
        >
          {['Candidate verified', 'Assessment complete'].map((label) => (
            <Box
              key={label}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 0.6,
                px: 1,
                py: 0.65,
                borderRadius: '999px',
                color: 'var(--color-text-primary)',
                border: '1px solid var(--color-primary-soft-border)',
                backgroundColor: 'var(--color-primary-soft-bg)',
                fontSize: '0.7rem',
                fontWeight: 600,
              }}
            >
              <CheckCircleOutlineIcon sx={{ fontSize: 15 }} />
              {label}
            </Box>
          ))}
        </Box>

        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 500, position: 'relative', zIndex: 1 }}>
          Technical Evaluation Management & Workflow Automation
        </Typography>
      </Box>

      {/* Authentication panel */}
      <Box
        sx={{
          width: { xs: '100%', md: '52%', lg: '46%' },
          minHeight: { xs: 'auto', md: '100vh' },
          backgroundColor: 'transparent',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 1.5, sm: 3, lg: 5 }, py: { xs: 2, md: 6 },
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
              top: { xs: 24, md: 8 }, zIndex: 1,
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
          style={{ width: '100%', maxWidth: 500 }}
        >
          <Box
            sx={{
              p: { xs: 3, sm: 4 },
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
                sx={{ fontWeight: 700, color: 'var(--color-text-primary)', mb: 1, fontSize: { xs: '1.5rem', md: '2rem' }, pr: { xs: 4, md: 0 } }}
              >
                Welcome Back!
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
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    setSelectedRole(null);
                  }}
                  fullWidth
                  required
                  autoComplete="username"
                />

                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setSelectedRole(null);
                  }}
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

              <Box sx={{ mt: 3, pt: 2.5, borderTop: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="subtitle2" sx={{ color: 'var(--color-text-primary)', fontWeight: 700, mb: 1 }}>
                  Choose an account
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1, mb: 1.25 }}>
                  {ROLE_LOGIN_ACCOUNTS.map(({ role, username }) => (
                    <Button
                      key={role}
                      type="button"
                      variant={selectedRole === role ? 'contained' : 'outlined'}
                      onClick={() => selectRoleAccount(role, username)}
                      sx={{
                        justifyContent: 'flex-start',
                        textAlign: 'left',
                        px: 1.5,
                        py: 1,
                        minHeight: 46,
                        borderColor: selectedRole === role ? 'var(--color-primary)' : 'var(--color-border)',
                      }}
                    >
                      <Box>
                        <Typography
                          variant="caption"
                          className={selectedRole === role ? undefined : 'account-role-name'}
                          sx={{ display: 'block', fontWeight: 700, lineHeight: 1.3, color: selectedRole === role ? '#FFFFFF' : '#000000' }}
                        >
                          {ROLE_LABELS[role]}
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block', opacity: 0.8, lineHeight: 1.3 }}>
                          {username}
                        </Typography>
                      </Box>
                    </Button>
                  ))}
                </Box>
                <Typography variant="caption" sx={{ display: 'block', color: 'var(--color-text-secondary)' }}>
                  Select an account to fill the username. Enter the password to sign in.
                </Typography>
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

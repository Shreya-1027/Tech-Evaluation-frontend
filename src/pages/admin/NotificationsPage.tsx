import React, { useCallback, useEffect, useState } from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { AppNotification, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import { adminApi } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';

const ADMIN_ALLOWED_PATHS = ['/dashboard', '/users', '/candidates', '/evaluators', '/audit-logs', '/settings', '/profile', '/notifications'];

export const NotificationsPage: React.FC = () => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await adminApi.getNotifications();
      setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
      setError('');
    } catch (err) {
      setNotifications([]);
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markNotificationRead = async (id: string) => {
    await adminApi.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    try {
      await adminApi.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark notifications read.', 'error');
    }
  };

  const items = notifications.filter(
    (n) => !currentUser || n.targetRoles.includes(currentUser.role)
  );

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Notifications Center
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Evaluation requests, schedule reminders, feedback approvals, and billing updates
          </Typography>
        </Box>
        <Button startIcon={<DoneAllIcon />} variant="outlined" onClick={() => void markAllNotificationsRead()}>
          Mark All Read
        </Button>
      </Box>

      {error && (
        <Typography variant="body2" sx={{ color: 'var(--color-danger)', mb: 2 }}>{error}</Typography>
      )}

      <Paper sx={{ p: 2, border: '1px solid var(--color-border)', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        {items.length === 0 && !error && (
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>No notifications yet.</Typography>
        )}
        {items.map((n) => (
          <Box
            key={n.id}
            onClick={() => {
              void markNotificationRead(n.id).catch((err: unknown) => {
                showToast(err instanceof Error ? err.message : 'Unable to mark notification read.', 'error');
              });
              if (
                currentUser?.role === UserRole.MAIN_ADMIN &&
                !ADMIN_ALLOWED_PATHS.some((p) => n.relatedPath === p || n.relatedPath.startsWith(`${p}/`))
              ) {
                navigate('/audit-logs');
              } else {
                navigate(n.relatedPath);
              }
            }}
            sx={{
              p: 2,
              borderRadius: '8px',
              border: '1px solid var(--color-border-subtle)',
              backgroundColor: n.read ? 'var(--color-bg-card)' : 'var(--color-bg-subtle)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.5,
              cursor: 'pointer',
              '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.3 }}>
                <Typography variant="body2" sx={{ fontWeight: n.read ? 600 : 700 }}>{n.title}</Typography>
                {!n.read && <Box sx={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: 'var(--color-primary)' }} />}
              </Box>
              <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block' }}>{n.message}</Typography>
            </Box>
            <Box sx={{ textAlign: 'right' }}>
              <StatusBadge status={n.emailSimulatedStatus} />
              <Typography variant="caption" className="font-mono-tabular" sx={{ display: 'block', color: 'var(--color-text-secondary)', mt: 0.4 }}>
                {formatDateTime(n.createdAt)}
              </Typography>
            </Box>
          </Box>
        ))}
      </Paper>
    </PageTransition>
  );
};

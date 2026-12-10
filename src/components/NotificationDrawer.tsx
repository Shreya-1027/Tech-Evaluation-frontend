import React from 'react';
import {
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { useAuth } from '../context/AuthContext';
import { formatDateTime } from '../utils/formatters';
import { UserRole } from '../types';
import { StatusBadge } from './StatusBadge';

const ADMIN_ALLOWED_PATHS = ['/dashboard', '/users', '/candidates', '/evaluators', '/audit-logs', '/settings', '/profile', '/notifications'];

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ open, onClose }) => {
  const { notifications, markNotificationRead, markAllNotificationsRead } = useAppState();
  const { currentUser } = useAuth();
  const navigate = useNavigate();

  const roleNotifications = notifications.filter(
    (n) => !currentUser || n.targetRoles.includes(currentUser.role)
  );
  const unreadCount = roleNotifications.filter((n) => !n.read).length;

  return (
    <Drawer anchor="right" open={open} onClose={onClose}>
      <Box sx={{ width: { xs: 320, sm: 410 }, display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Box
          sx={{
            px: 2.5,
            py: 2,
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Notifications
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
              {unreadCount} unread · Simulated SMTP dispatch active
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {unreadCount > 0 && (
              <Button
                size="small"
                startIcon={<DoneAllIcon fontSize="small" />}
                onClick={markAllNotificationsRead}
              >
                Mark all read
              </Button>
            )}
            <IconButton onClick={onClose} size="small" aria-label="Close notifications">
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>

        <Box sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {roleNotifications.map((n) => (
            <Box
              key={n.id}
              onClick={() => {
                markNotificationRead(n.id);
                onClose();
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
                p: 1.75,
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                backgroundColor: n.read ? 'var(--color-bg-card)' : 'var(--color-bg-subtle)',
                cursor: 'pointer',
                transition: 'border-color 150ms ease, background-color 150ms ease',
                '&:hover': {
                  borderColor: 'var(--color-secondary)',
                  backgroundColor: 'var(--color-bg-hover)',
                },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: n.read ? 600 : 700, color: 'var(--color-text-primary)' }}>
                  {n.title}
                </Typography>
                {!n.read && (
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      backgroundColor: 'var(--color-primary)',
                      flexShrink: 0,
                    }}
                  />
                )}
              </Box>
              <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block', mb: 1, lineHeight: 1.5 }}>
                {n.message}
              </Typography>
              <Divider sx={{ my: 0.75, borderColor: 'var(--color-border-subtle)' }} />
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)', fontSize: '0.68rem' }}>
                  {formatDateTime(n.createdAt)}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <MarkEmailReadOutlinedIcon sx={{ fontSize: 13, color: 'var(--color-success)' }} />
                  <StatusBadge status={n.emailSimulatedStatus} />
                </Box>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Drawer>
  );
};

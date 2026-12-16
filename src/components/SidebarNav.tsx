import React from 'react';
import {
  Avatar,
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  Typography,
} from '@mui/material';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';

export interface SidebarNavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

interface SidebarNavProps {
  items: SidebarNavItem[];
  pathname: string;
  mobile?: boolean;
  user: {
    avatarInitials: string;
    roleLabel: string;
    assignedMarkets: string[];
    timezone: string;
  } | null;
  onNavigate: (path: string) => void;
  onProfile: () => void;
  onHelp: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  items,
  pathname,
  mobile = false,
  user,
  onNavigate,
  onProfile,
  onHelp,
}) => (
  <Box
    className={`app-sidebar${mobile ? ' app-sidebar-mobile' : ''}`}
    sx={{
      width: mobile ? 248 : 260,
      height: '100%',
      minHeight: '100vh',
      background: mobile ? 'var(--color-bg-app-mesh)' : 'var(--color-sidebar-gloss)',
      color: 'var(--color-sidebar-text)',
      borderRight: mobile ? 'none' : '1px solid var(--color-border)',
      boxShadow: '0 12px 32px rgba(48, 28, 32, 0.08)',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
    }}
  >
    <Box
      className="app-sidebar-brand"
      onClick={() => onNavigate('/dashboard')}
      role="button"
      aria-label="Go to dashboard"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onNavigate('/dashboard');
        }
      }}
      sx={{
        minHeight: 80,
        px: 2,
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: 1.5,
        borderBottom: '1px solid var(--color-border-subtle)',
        cursor: 'pointer',
      }}
    >
      <Box
        sx={{
          width: 42,
          height: 42,
          borderRadius: '13px',
          background: 'var(--color-primary-gloss)',
          color: '#FFFFFF',
          display: 'grid',
          placeItems: 'center',
          fontWeight: 800,
          fontSize: '0.82rem',
          boxShadow: '0 5px 12px rgba(86, 19, 36, 0.2)',
          flexShrink: 0,
        }}
      >
        SE
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: '0.95rem', fontWeight: 800, lineHeight: 1.15 }}>
          SylvaEval
        </Typography>
        {mobile && user && (
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.25 }}>
            {user.roleLabel}
          </Typography>
        )}
      </Box>
    </Box>

    <List
      component="nav"
      aria-label="Main navigation"
      className="app-sidebar-nav"
      sx={{
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        px: 1.5,
        py: 1.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
      }}
    >
      {items.map((item) => {
        const isActive =
          pathname === item.path ||
          (item.path !== '/dashboard' && item.path !== '/billing' && pathname.startsWith(`${item.path}/`));

        return (
          <ListItemButton
            key={item.path}
            aria-label={item.label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onNavigate(item.path)}
            sx={{
              flex: '0 0 auto',
              minHeight: 48,
              px: 1.5,
              py: 0.75,
              borderRadius: '10px',
              border: isActive ? '1px solid var(--color-primary-soft-border)' : '1px solid transparent',
              background: isActive ? 'var(--color-primary-soft-bg)' : 'transparent',
              color: isActive ? 'var(--color-primary)' : 'var(--color-sidebar-text)',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-start',
              gap: 1,
              transition: 'background-color 160ms ease, border-color 160ms ease',
              '&:hover': {
                background: isActive ? 'var(--color-primary-soft-bg)' : 'var(--color-sidebar-hover)',
                borderColor: 'var(--color-primary-soft-border)',
              },
            }}
          >
            <ListItemIcon
              sx={{
                minWidth: 36,
                width: 36,
                color: isActive ? 'var(--color-primary)' : 'var(--color-sidebar-muted)',
                '& svg': { fontSize: '20px' },
              }}
            >
              {item.icon}
            </ListItemIcon>
            <Typography
              component="span"
              sx={{
                minWidth: 0,
                fontSize: '0.86rem',
                lineHeight: 1.25,
                fontWeight: isActive ? 700 : 550,
                overflowWrap: 'anywhere',
              }}
            >
              {item.label}
            </Typography>
          </ListItemButton>
        );
      })}
    </List>

    <Box className="app-sidebar-footer" sx={{ px: 1.5, pt: 0.75, pb: 1.5 }}>
      <ListItemButton
        onClick={onProfile}
        aria-label="Open profile"
        sx={{
          minHeight: 48,
          px: 1.5,
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          '&:hover': { backgroundColor: 'var(--color-sidebar-hover)' },
        }}
      >
        <Avatar
          sx={{
            width: 30,
            height: 30,
            bgcolor: 'var(--color-primary-solid)',
            color: '#FFFFFF',
            fontSize: '0.68rem',
            fontWeight: 700,
          }}
        >
          {user?.avatarInitials || 'U'}
        </Avatar>
        <Typography component="span" sx={{ fontSize: '0.86rem', fontWeight: 600 }}>
          Profile
        </Typography>
      </ListItemButton>
      <ListItemButton
        onClick={onHelp}
        aria-label="Help"
        sx={{
          minHeight: 48,
          px: 1.5,
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          '&:hover': { backgroundColor: 'var(--color-sidebar-hover)' },
        }}
      >
        <ListItemIcon sx={{ minWidth: 36, color: 'var(--color-primary)' }}>
          <HelpOutlineOutlinedIcon sx={{ fontSize: '20px' }} />
        </ListItemIcon>
        <Typography component="span" sx={{ fontSize: '0.86rem', fontWeight: 600 }}>
          Help
        </Typography>
      </ListItemButton>
      {user && (
        <Typography
          variant="caption"
          sx={{
            color: 'var(--color-sidebar-muted)',
            display: 'block',
            fontSize: '0.65rem',
            lineHeight: 1.35,
            mt: 0.75,
            px: 1.5,
            overflowWrap: 'anywhere',
          }}
        >
          {user.assignedMarkets.join(', ')} · {user.timezone}
        </Typography>
      )}
    </Box>
  </Box>
);

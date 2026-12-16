import React from 'react';
import {
  Avatar,
  Box,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  Tooltip,
  Typography,
} from '@mui/material';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import MenuIcon from '@mui/icons-material/Menu';

export interface SidebarNavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

interface SidebarNavProps {
  items: SidebarNavItem[];
  pathname: string;
  mobile?: boolean;
  collapsed?: boolean;
  user: {
    name: string;
    avatarInitials: string;
    roleLabel: string;
  } | null;
  onNavigate: (path: string) => void;
  onToggleCollapse: () => void;
  onLogout: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  items,
  pathname,
  mobile = false,
  collapsed = false,
  user,
  onNavigate,
  onToggleCollapse,
  onLogout,
}) => (
  <Box
    className={`app-sidebar${mobile ? ' app-sidebar-mobile' : ''}`}
    sx={{
      width: collapsed ? 80 : mobile ? 248 : 260,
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
        px: collapsed ? 1 : 2,
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'flex-start',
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
      {!collapsed && (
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
      )}
    </Box>

    <List
      component="nav"
      aria-label="Main navigation"
      className="app-sidebar-nav"
      sx={{
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        px: collapsed ? 1 : 1.5,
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
              px: collapsed ? 1 : 1.5,
              py: 0.75,
              borderRadius: '10px',
              border: isActive ? '1px solid var(--color-primary-soft-border)' : '1px solid transparent',
              background: isActive ? 'var(--color-primary-soft-bg)' : 'transparent',
              color: isActive ? 'var(--color-primary)' : 'var(--color-sidebar-text)',
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'flex-start',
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
                justifyContent: 'center',
                '& svg': { fontSize: '20px' },
              }}
            >
              {item.icon}
            </ListItemIcon>
            {!collapsed && (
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
            )}
          </ListItemButton>
        );
      })}
    </List>

    <Box className="app-sidebar-footer" sx={{ borderTop: '1px solid var(--color-border)', flexShrink: 0 }}>
      <Tooltip title={collapsed ? 'Expand sidebar' : ''} placement="right">
        <ListItemButton
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          sx={{
            minHeight: 52,
            px: collapsed ? 1 : 2,
            borderRadius: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            gap: 1.5,
            borderBottom: '1px solid var(--color-border-subtle)',
            '&:hover': { backgroundColor: 'var(--color-sidebar-hover)' },
          }}
        >
          <ListItemIcon sx={{ minWidth: collapsed ? 36 : 20, color: 'var(--color-sidebar-muted)', justifyContent: 'center' }}>
            <MenuIcon sx={{ fontSize: 19 }} />
          </ListItemIcon>
          {!collapsed && (
            <Typography component="span" sx={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Collapse
            </Typography>
          )}
        </ListItemButton>
      </Tooltip>
      <Box
        sx={{
          minHeight: 68,
          px: collapsed ? 1 : 2,
          py: 1.25,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: 1,
        }}
      >
        {user && (
          <Box sx={{ minWidth: 0, flex: collapsed ? '0 0 auto' : 1 }}>
            {collapsed ? (
              <Tooltip title={`${user.name} · ${user.roleLabel}`} placement="right">
                <Avatar
                  sx={{
                    width: 32,
                    height: 32,
                    bgcolor: 'var(--color-primary-solid)',
                    color: '#FFFFFF',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                  }}
                >
                  {user.avatarInitials || 'U'}
                </Avatar>
              </Tooltip>
            ) : (
              <>
                <Typography
                  component="div"
                  title={user.name}
                  sx={{
                    fontSize: '0.8rem',
                    lineHeight: 1.25,
                    fontWeight: 700,
                    color: 'var(--color-text-primary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {user.name}
                </Typography>
                <Typography
                  component="div"
                  title={user.roleLabel}
                  sx={{
                    mt: 0.25,
                    fontSize: '0.72rem',
                    lineHeight: 1.25,
                    color: 'var(--color-text-secondary)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {user.roleLabel}
                </Typography>
              </>
            )}
          </Box>
        )}
        <IconButton
          onClick={onLogout}
          aria-label="Sign out"
          size="small"
          sx={{
            width: 38,
            height: 38,
            flexShrink: 0,
            borderRadius: '50%',
            color: 'var(--color-primary)',
            border: '1px solid var(--color-primary-soft-border)',
            backgroundColor: 'var(--color-primary-soft-bg)',
            '&:hover': { backgroundColor: 'var(--color-sidebar-hover)' },
          }}
        >
          <LogoutOutlinedIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Box>
    </Box>
  </Box>
);

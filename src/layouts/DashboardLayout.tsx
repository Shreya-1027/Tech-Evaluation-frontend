import { routePermissions, canAccessRoute } from '../routes/routePermissions';
import React, { useMemo, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Breadcrumbs,
  Divider,
  Drawer,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutlineOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import PlaylistAddCheckOutlinedIcon from '@mui/icons-material/PlaylistAddCheckOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import SearchIcon from '@mui/icons-material/Search';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlineOutlined';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VideoCameraFrontOutlinedIcon from '@mui/icons-material/VideoCameraFrontOutlined';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import { SidebarNav, SidebarNavItem } from '../components/SidebarNav';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppState } from '../context/AppStateContext';
import { useAppTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { ROLE_LABELS, UserRole } from '../types';
import { resetAccountDemoData } from '../services/apiClient';
import { NotificationDrawer } from '../components/NotificationDrawer';
import { GlobalSearchModal } from '../components/GlobalSearchModal';

function getNavItemsForRole(role: UserRole): SidebarNavItem[] {
  switch (role) {
    case UserRole.MAIN_ADMIN:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'User Management', path: '/users', icon: <PeopleOutlineIcon fontSize="small" /> },
        { label: 'Candidate Management', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Evaluator Management', path: '/evaluators', icon: <SupervisorAccountOutlinedIcon fontSize="small" /> },
        { label: 'Settings', path: '/settings', icon: <SettingsOutlinedIcon fontSize="small" /> },
        { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.RECRUITER:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Candidates', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Evaluator Availability', path: '/availability', icon: <EventAvailableOutlinedIcon fontSize="small" /> },
        { label: 'Evaluation Requests', path: '/evaluation-requests', icon: <PlaylistAddCheckOutlinedIcon fontSize="small" /> },
        { label: 'Feedback & Evaluation Sheets', path: '/tech-evaluation-sheet', icon: <RateReviewOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.EVALUATOR_ADMIN:
      // Preserve Technical Evaluation Admin navigation (do not merge other portals).
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Evaluators', path: '/evaluators', icon: <SupervisorAccountOutlinedIcon fontSize="small" /> },
        { label: 'Candidate Evaluations', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Workload & Switching', path: '/matching', icon: <AutoAwesomeOutlinedIcon fontSize="small" /> },
        { label: 'Availability Management', path: '/availability', icon: <EventAvailableOutlinedIcon fontSize="small" /> },
        { label: 'Calendar Management', path: '/calendar', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        { label: 'My Evaluations', path: '/interviews', icon: <VideoCameraFrontOutlinedIcon fontSize="small" /> },
        { label: 'Evaluation Review & Approval', path: '/feedback-review', icon: <RateReviewOutlinedIcon fontSize="small" /> },
        { label: 'Reports & Analytics', path: '/reports', icon: <AssessmentOutlinedIcon fontSize="small" /> },
        { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.EVALUATOR:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Evaluation', path: '/my-evaluations', icon: <VideoCameraFrontOutlinedIcon fontSize="small" /> },
        { label: 'Calendar', path: '/calendar', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        {
          label: 'Evaluation History',
          path: '/evaluation-history',
          icon: <HistoryOutlinedIcon fontSize="small" />,
          children: [
            { label: 'Feedback', path: '/submit-feedback', icon: <RateReviewOutlinedIcon fontSize="small" /> },
            { label: 'Evaluation Sheet', path: '/tech-evaluation-sheet', icon: <TableChartOutlinedIcon fontSize="small" /> },
            { label: 'Transcript', path: '/transcripts', icon: <DescriptionOutlinedIcon fontSize="small" /> },
          ],
        },
      ];
    case UserRole.FINANCE_AUDITOR:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Billing & Audit', path: '/billing', icon: <ReceiptLongOutlinedIcon fontSize="small" /> },
        { label: 'Reports', path: '/reports', icon: <AssessmentOutlinedIcon fontSize="small" /> },
        { label: 'Billing Audit History', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
      ];
  }
}

const ROLE_HIDDEN_NAV_PATHS: Partial<Record<UserRole, readonly string[]>> = {
  [UserRole.RECRUITER]: ['/audit-logs', '/calendar', '/reports'],
};

const BREADCRUMB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  users: 'User Management',
  candidates: 'Candidates',
  evaluators: 'Evaluators',
  departments: 'Departments & Teams',
  clients: 'Client Management',
  matching: 'Intelligent Evaluator Matching',
  interviews: 'Interview Management',
  transcripts: 'Question-Based Transcripts',
  calendar: 'Calendar Management',
  assignments: 'Interview Assignments',
  'evaluation-requests': 'Evaluation Requests',
  availability: 'Evaluator Availability',
  'feedback-review': 'Feedback Review',
  'tech-evaluation-sheet': 'Tech Evaluation Sheet',
  approvals: 'Approvals',
  'my-evaluations': 'Evaluation',
  'submit-feedback': 'Submit Feedback',
  'evaluation-history': 'Evaluation History',
  profile: 'My Profile & Preferences',
  appearance: 'Preferences',
  'help-support': 'Help & Support',
  reports: 'Reports & Analytics',
  billing: 'Finance & Billing',
  monthly: 'Monthly Billing',
  verification: 'Billing Verification',
  payments: 'Payment Tracking',
  'audit-logs': 'Audit Logs',
  settings: 'Settings',
  notifications: 'Notifications',
};

export const DashboardLayout: React.FC = () => {
  const { currentUser, logout, hasPermission } = useAuth();
  const { notifications } = useAppState();
  const { mode, toggleMode, tokens, showNotificationBadge } = useAppTheme();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;

  const handleResetDemoData = () => {
    setProfileAnchor(null);
    const confirmed = window.confirm(
      'Reset Technical Evaluator Admin demo data to the original seed?\n\nThis clears assignments, availability edits, interview outcomes, and submission changes for this demo account.'
    );
    if (!confirmed) return;
    try {
      resetAccountDemoData();
      showToast('Demo data restored. Reloading…', 'success');
      window.setTimeout(() => window.location.reload(), 400);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset demo data.', 'error');
    }
  };
  const isTeAdminRefinedShell =
    location.pathname.startsWith('/dashboard')
    || location.pathname.startsWith('/evaluators')
    || location.pathname.startsWith('/candidates')
    || location.pathname.startsWith('/matching')
    || location.pathname.startsWith('/availability')
    || location.pathname.startsWith('/calendar')
    || location.pathname.startsWith('/interviews')
    || location.pathname.startsWith('/feedback-review')
    || location.pathname.startsWith('/reports')
    || location.pathname.startsWith('/audit-logs');

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<null | HTMLElement>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const sidebarWidth = sidebarCollapsed ? 80 : 260;

  const navItems = useMemo(() => {
    if (!currentUser) return [];
    const visible = ({ path }: SidebarNavItem) =>
      path === '/dashboard' || canAccessRoute(routePermissions[path] ?? [], hasPermission);

    // Technical Evaluation Admin: keep dedicated Admin menu only (no portal merge).
    if (currentUser.role === UserRole.EVALUATOR_ADMIN) {
      return getNavItemsForRole(currentUser.role).filter(visible);
    }

    // Technical Evaluator: keep dedicated Evaluator menu only (no portal merge).
    if (currentUser.role === UserRole.EVALUATOR) {
      return getNavItemsForRole(currentUser.role).flatMap((item) => {
        if (item.children && item.children.length > 0) {
          const visibleChildren = item.children.filter(visible);
          return visibleChildren.length > 0 ? [{ ...item, children: visibleChildren }] : [];
        }
        return visible(item) ? [item] : [];
      });
    }

    // Superadmin + other roles: restore baseline permission-aware navigation.
    if (currentUser.role === UserRole.MAIN_ADMIN) {
      return getNavItemsForRole(currentUser.role).filter(visible);
    }

    const items = new Map(getNavItemsForRole(currentUser.role).map((item) => [item.path, item]));
    for (const portal of Object.values(UserRole)) {
      if (portal === UserRole.EVALUATOR) continue;
      // Do not inject Technical Evaluation Admin-only items into other portals.
      if (portal === UserRole.EVALUATOR_ADMIN) continue;
      for (const item of getNavItemsForRole(portal)) {
        if (!items.has(item.path)) items.set(item.path, item);
      }
    }
    const hiddenPaths = new Set(ROLE_HIDDEN_NAV_PATHS[currentUser.role] || []);
    return [...items.values()].filter(item => !hiddenPaths.has(item.path) && visible(item));
  }, [currentUser, hasPermission]);

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter((n) => !n.read && n.targetRoles.includes(currentUser.role)).length;
  }, [notifications, currentUser]);

  const pathSegments = location.pathname.split('/').filter(Boolean);

  const sidebarContent = (
    <SidebarNav
      items={navItems}
      pathname={location.pathname}
      mobile={isMobile}
      collapsed={sidebarCollapsed}
      user={currentUser ? {
        name: currentUser.name,
        avatarInitials: currentUser.avatarInitials,
        roleLabel: ROLE_LABELS[currentUser.role],
      } : null}
      onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
      onLogout={() => {
        logout();
        navigate('/login');
        if (isMobile) setMobileOpen(false);
      }}
      onNavigate={(path) => {
        navigate(path);
        if (isMobile) setMobileOpen(false);
      }}
    />
  );

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100vh',
        backgroundColor: 'var(--color-bg-app)',
        backgroundImage: 'var(--color-bg-app-mesh)',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* Compact Desktop Sidebar */}
      {!isMobile && (
        <Box
          component="aside"
          sx={{
            width: sidebarWidth,
            flexShrink: 0,
            position: 'fixed',
            top: 0,
            left: 0,
            bottom: 0,
            zIndex: 1100,
            height: '100vh',
          }}
        >
          {sidebarContent}
        </Box>
      )}

      {/* Mobile Drawer Sidebar */}
      {isMobile && (
        <Drawer
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          slotProps={{
            paper: {
              sx: {
                width: sidebarCollapsed ? 80 : 248,
                border: 'none',
                background: 'transparent',
                backdropFilter: 'none',
                boxShadow: 'none',
              },
            },
          }}
        >
          {sidebarContent}
        </Drawer>
      )}

      {/* Main Content Area */}
      <Box
        sx={{
          flex: 1,
          ml: isMobile ? 0 : `${sidebarWidth}px`,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          p: { xs: 0, sm: 1.25, lg: 1.75 },
        }}
      >
        <Box
          className="app-main-shell"
          sx={{
            flex: 1,
            minHeight: { xs: '100vh', sm: 'calc(100vh - 24px)' },
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'var(--color-bg-card)',
            backdropFilter: 'blur(18px) saturate(145%)',
            WebkitBackdropFilter: 'blur(18px) saturate(145%)',
            border: { xs: 'none', sm: '1px solid var(--color-glass-border)' },
            borderRadius: { xs: 0, sm: '22px' },
            overflow: 'hidden',
            boxShadow: 'var(--color-glass-shadow)',
          }}
        >
        {/* Fixed Frosted Glass Top Navigation Bar */}
        <Box
          component="header"
          sx={{
            height: 60,
            position: 'sticky',
            top: 0,
            zIndex: 1000,
            backgroundColor: 'var(--color-glass-header)',
            backdropFilter: 'blur(18px) saturate(170%)',
            WebkitBackdropFilter: 'blur(18px) saturate(170%)',
            borderBottom: '1px solid var(--color-glass-border)',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
            px: { xs: 2, md: 3 },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          {/* Left: Mobile menu + Breadcrumbs */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            {isMobile && (
              <IconButton onClick={() => setMobileOpen(true)} size="small" aria-label="Open menu">
                <MenuIcon />
              </IconButton>
            )}
            <Breadcrumbs
              separator={<NavigateNextIcon fontSize="small" sx={{ color: 'var(--color-secondary)' }} />}
              aria-label="breadcrumb"
              sx={{ '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' } }}
            >
              <Typography
                variant="body2"
                onClick={() => navigate('/dashboard')}
                sx={{
                  color: 'var(--color-text-secondary)',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  '&:hover': { color: 'var(--color-primary)' },
                }}
              >
                Portal
              </Typography>
              {pathSegments.map((seg, idx) => {
                const label = seg === 'profile' && pathSegments[0] === 'candidates'
                  ? 'Candidate Profile'
                  : currentUser?.role === UserRole.EVALUATOR_ADMIN && seg === 'candidates'
                    ? 'Candidate Evaluations'
                    : currentUser?.role === UserRole.EVALUATOR_ADMIN && seg === 'matching'
                      ? 'Workload & Switching'
                      : currentUser?.role === UserRole.EVALUATOR_ADMIN && seg === 'interviews'
                        ? 'My Evaluations'
                        : currentUser?.role === UserRole.EVALUATOR && seg === 'transcripts'
                          ? 'Transcript'
                          : BREADCRUMB_TITLES[seg] || seg;
                const isLast = idx === pathSegments.length - 1;
                return (
                  <Typography
                    key={seg + idx}
                    variant="body2"
                    sx={{
                      color: isLast ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                      fontWeight: isLast ? 700 : 500,
                      whiteSpace: 'nowrap',
                    }}
                    noWrap
                  >
                    {label}
                  </Typography>
                );
              })}
            </Breadcrumbs>
          </Box>

          {/* Right: Global Search, Mode Toggle, Demo Role Switcher, role-specific Notifications, Profile */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.75, sm: 1.1 }, flexShrink: 0 }}>
            {/* Search trigger */}
            <Tooltip title="Global Search">
              <IconButton
                onClick={() => setSearchOpen(true)}
                size="small"
                aria-label="Global search"
                sx={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  px: { xs: 1, sm: 1.5 },
                  py: 0.7,
                  gap: 1,
                  color: 'var(--color-text-secondary)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  backdropFilter: 'blur(10px)',
                  '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
                }}
              >
                <SearchIcon fontSize="small" sx={{ color: 'var(--color-primary)' }} />
                <Typography variant="caption" sx={{ display: { xs: 'none', lg: 'inline' }, fontWeight: 600 }}>
                  Search records...
                </Typography>
              </IconButton>
            </Tooltip>

            {/* Light / Dark Mode Switch */}
            <Tooltip title={mode === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}>
              <IconButton
                onClick={toggleMode}
                size="small"
                aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                sx={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  p: 0.85,
                  color: 'var(--color-primary)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  backdropFilter: 'blur(10px)',
                  '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
                }}
              >
                {mode === 'light' ? <DarkModeOutlinedIcon fontSize="small" /> : <LightModeOutlinedIcon fontSize="small" />}
              </IconButton>
            </Tooltip>

            {/* Notification Bell */}
            {currentUser?.role !== UserRole.RECRUITER && (
              <Tooltip title="Notifications">
                <IconButton
                  onClick={() => setNotifOpen(true)}
                  size="small"
                  aria-label="Open notifications"
                  sx={{
                    border: '1px solid var(--color-border)',
                    borderRadius: '8px',
                    p: 0.85,
                    color: 'var(--color-text-primary)',
                    backgroundColor: 'var(--color-bg-subtle)',
                    backdropFilter: 'blur(10px)',
                    '&:hover': { borderColor: 'var(--color-secondary)', backgroundColor: 'var(--color-bg-hover)' },
                  }}
                >
                  <Badge
                    badgeContent={unreadCount}
                    invisible={!showNotificationBadge}
                    sx={{
                      '& .MuiBadge-badge': {
                        backgroundColor: 'var(--color-error)',
                        color: '#FFFFFF',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        minWidth: 16,
                        height: 16,
                      },
                    }}
                  >
                    <NotificationsNoneOutlinedIcon fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>
            )}

            {/* Profile Dropdown */}
            <IconButton
              onClick={(e) => setProfileAnchor(e.currentTarget)}
              size="small"
              aria-label="Account menu"
              sx={{ p: 0.25, borderRadius: '8px' }}
            >
              <Avatar
                sx={{
                  width: 34,
                  height: 34,
                  background: tokens.primaryGloss,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.28)',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                {currentUser?.avatarInitials || 'U'}
              </Avatar>
            </IconButton>

            <Menu
              anchorEl={profileAnchor}
              open={Boolean(profileAnchor)}
              onClose={() => setProfileAnchor(null)}
              slotProps={{ paper: { sx: { width: 250, mt: 1, border: '1px solid var(--color-border)' } } }}
            >
              <Box sx={{ px: 2, py: 1.25 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  {currentUser?.name}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                  {currentUser?.email}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                  {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                </Typography>
              </Box>
              <Divider />
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  navigate('/profile');
                }}
              >
                <ListItemIcon>
                  <PersonOutlineIcon fontSize="small" />
                </ListItemIcon>
                <Typography variant="body2">My Profile</Typography>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  navigate('/appearance');
                }}
              >
                <ListItemIcon>
                  <PaletteOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <Typography variant="body2">Preferences</Typography>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  navigate('/help-support');
                }}
              >
                <ListItemIcon>
                  <HelpOutlineOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <Typography variant="body2">Help and Support</Typography>
              </MenuItem>
              {isEvaluatorAdmin && (
                <MenuItem onClick={handleResetDemoData}>
                  <ListItemIcon>
                    <RestartAltOutlinedIcon fontSize="small" />
                  </ListItemIcon>
                  <Typography variant="body2">Reset Demo Data</Typography>
                </MenuItem>
              )}
              <Divider />
              <MenuItem
                onClick={() => {
                  setProfileAnchor(null);
                  logout();
                  navigate('/login');
                }}
                sx={{ color: 'var(--color-error)' }}
              >
                <ListItemIcon sx={{ color: 'var(--color-error)' }}>
                  <LogoutOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Sign Out
                </Typography>
              </MenuItem>
            </Menu>
          </Box>
        </Box>

        {/* Page Main Content */}
        <Box
          component="main"
          sx={{
            flex: 1,
            // TE Admin refined pages: same balanced gutters as Candidate Management.
            ...(currentUser?.role === UserRole.EVALUATOR_ADMIN && isTeAdminRefinedShell
              ? {
                  pt: { xs: 2, sm: 2.5 },
                  pb: { xs: 2.5, sm: 3 },
                  pl: { xs: 2, sm: 2.25 },
                  pr: { xs: 2, sm: 2.75 },
                  maxWidth: 1680,
                  mx: 0,
                }
              : {
                  p: { xs: 2, sm: 3 },
                  maxWidth: 1520,
                  mx: 'auto',
                }),
            width: '100%',
          }}
        >
          <Outlet />
        </Box>
        </Box>
      </Box>

      {currentUser?.role !== UserRole.RECRUITER && (
        <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      )}
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </Box>
  );
};

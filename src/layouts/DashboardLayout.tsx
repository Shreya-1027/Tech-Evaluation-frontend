import React, { useMemo, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Breadcrumbs,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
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
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SwapHorizOutlinedIcon from '@mui/icons-material/SwapHorizOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlineOutlined';
import TimerOffOutlinedIcon from '@mui/icons-material/TimerOffOutlined';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import CodeOutlinedIcon from '@mui/icons-material/CodeOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import VideoCameraFrontOutlinedIcon from '@mui/icons-material/VideoCameraFrontOutlined';
import RecordVoiceOverOutlinedIcon from '@mui/icons-material/RecordVoiceOverOutlined';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { useAppTheme } from '../context/ThemeContext';
import { ROLE_LABELS, UserRole } from '../types';
import { NotificationDrawer } from '../components/NotificationDrawer';
import { GlobalSearchModal } from '../components/GlobalSearchModal';

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

function getNavItemsForRole(role: UserRole): NavItem[] {
  switch (role) {
    case UserRole.MAIN_ADMIN:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'User Management', path: '/users', icon: <PeopleOutlineIcon fontSize="small" /> },
        { label: 'Candidate Management', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Evaluator Management', path: '/evaluators', icon: <SupervisorAccountOutlinedIcon fontSize="small" /> },
        { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
        { label: 'Settings', path: '/settings', icon: <SettingsOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.RECRUITER:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Candidates', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Evaluation Requests', path: '/evaluation-requests', icon: <PlaylistAddCheckOutlinedIcon fontSize="small" /> },
        { label: 'Evaluator Availability', path: '/availability', icon: <EventAvailableOutlinedIcon fontSize="small" /> },
        { label: 'Evaluation Schedule', path: '/calendar', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        { label: 'Reports', path: '/reports', icon: <AssessmentOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.EVALUATOR_ADMIN:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Evaluators', path: '/evaluators', icon: <SupervisorAccountOutlinedIcon fontSize="small" /> },
        { label: 'Candidates', path: '/candidates', icon: <BadgeOutlinedIcon fontSize="small" /> },
        { label: 'Skillset Management', path: '/skillsets', icon: <CodeOutlinedIcon fontSize="small" /> },
        { label: 'Evaluator Matching', path: '/matching', icon: <AutoAwesomeOutlinedIcon fontSize="small" /> },
        { label: 'Interview Assignments', path: '/assignments', icon: <AssignmentTurnedInOutlinedIcon fontSize="small" /> },
        { label: 'Availability Management', path: '/availability', icon: <EventAvailableOutlinedIcon fontSize="small" /> },
        { label: 'All Evaluator Calendars', path: '/calendar', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        { label: 'Interview Management', path: '/interviews', icon: <VideoCameraFrontOutlinedIcon fontSize="small" /> },
        { label: 'Transcripts', path: '/transcripts', icon: <RecordVoiceOverOutlinedIcon fontSize="small" /> },
        { label: 'Client Management', path: '/clients', icon: <BusinessOutlinedIcon fontSize="small" /> },
        { label: 'Settings', path: '/settings', icon: <SettingsOutlinedIcon fontSize="small" /> },
        { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.EVALUATOR:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Profile', path: '/profile', icon: <PersonOutlineIcon fontSize="small" /> },
        { label: 'Interviews', path: '/my-evaluations', icon: <VideoCameraFrontOutlinedIcon fontSize="small" /> },
        { label: 'Calendar', path: '/calendar', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        { label: 'Submit Feedback', path: '/submit-feedback', icon: <RateReviewOutlinedIcon fontSize="small" /> },
        { label: 'Tech Evaluation Sheet', path: '/tech-evaluation-sheet', icon: <TableChartOutlinedIcon fontSize="small" /> },
        { label: 'Transcripts', path: '/transcripts', icon: <RecordVoiceOverOutlinedIcon fontSize="small" /> },
      ];
    case UserRole.FINANCE_AUDITOR:
      return [
        { label: 'Dashboard', path: '/dashboard', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: 'Freelancer Billing', path: '/billing', icon: <ReceiptLongOutlinedIcon fontSize="small" /> },
        { label: 'Monthly Billing', path: '/billing/monthly', icon: <CalendarMonthOutlinedIcon fontSize="small" /> },
        { label: 'Billing Verification', path: '/billing/verification', icon: <VerifiedOutlinedIcon fontSize="small" /> },
        { label: 'Payment Tracking', path: '/billing/payments', icon: <PaymentsOutlinedIcon fontSize="small" /> },
        { label: 'Reports', path: '/reports', icon: <AssessmentOutlinedIcon fontSize="small" /> },
        { label: 'Billing Audit History', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" /> },
      ];
  }
}

const BREADCRUMB_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  users: 'User Management',
  candidates: 'Candidates',
  evaluators: 'Evaluators',
  departments: 'Departments & Teams',
  clients: 'Client Management',
  skillsets: 'Skillset Management',
  'my-skillsets': 'My Skillsets & Preferences',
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
  'my-evaluations': 'Interviews',
  'submit-feedback': 'Submit Feedback',
  'evaluation-history': 'Evaluation History',
  profile: 'My Profile & Preferences',
  appearance: 'Preferences',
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
  const { currentUser, switchRoleDemo, logout, triggerSessionExpired } = useAuth();
  const { notifications } = useAppState();
  const { showToast } = useToast();
  const { mode, toggleMode, tokens, showNotificationBadge } = useAppTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<null | HTMLElement>(null);
  const [roleAnchor, setRoleAnchor] = useState<null | HTMLElement>(null);

  const sidebarWidth = collapsed && !isMobile ? 72 : 248;

  const navItems = useMemo(
    () => (currentUser ? getNavItemsForRole(currentUser.role) : []),
    [currentUser]
  );

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter((n) => !n.read && n.targetRoles.includes(currentUser.role)).length;
  }, [notifications, currentUser]);

  const pathSegments = location.pathname.split('/').filter(Boolean);

  const sidebarContent = (
    <Box
      sx={{
        height: '100%',
        background: tokens.sidebarGloss,
        backdropFilter: 'blur(24px) saturate(175%)',
        WebkitBackdropFilter: 'blur(24px) saturate(175%)',
        color: tokens.sidebarText,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderRight: `1px solid ${tokens.sidebarBorder}`,
        boxShadow:
          mode === 'dark'
            ? '4px 0 24px rgba(0, 0, 0, 0.28)'
            : 'inset -1px 0 0 rgba(255,255,255,0.6), 4px 0 24px rgba(21, 56, 72, 0.06)',
      }}
    >
      {/* Brand header */}
      <Box
        sx={{
          height: 60,
          px: collapsed && !isMobile ? 1.5 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
          borderBottom: `1px solid ${tokens.sidebarBorder}`,
          flexShrink: 0,
        }}
      >
        <Box
          onClick={() => navigate('/dashboard')}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.25, cursor: 'pointer', overflow: 'hidden' }}
        >
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '8px',
              background: tokens.primaryGloss,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3), 0 3px 8px rgba(0,0,0,0.14)',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.85rem',
              color: '#FFFFFF',
              flexShrink: 0,
            }}
          >
            TE
          </Box>
          {(!collapsed || isMobile) && (
            <Box sx={{ overflow: 'hidden' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: tokens.sidebarText, lineHeight: 1.2 }} noWrap>
                SylvaEval
              </Typography>
              <Typography variant="caption" sx={{ color: tokens.sidebarMuted, fontSize: '0.68rem', display: 'block' }} noWrap>
                {currentUser ? ROLE_LABELS[currentUser.role] : ''}
              </Typography>
            </Box>
          )}
        </Box>

        {!isMobile && !collapsed && (
          <IconButton
            size="small"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            sx={{
              color: tokens.sidebarMuted,
              '&:hover': { color: tokens.sidebarText, backgroundColor: tokens.sidebarHover },
            }}
          >
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
        )}
      </Box>

      {/* Expand button when collapsed */}
      {!isMobile && collapsed && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}>
          <IconButton
            size="small"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            sx={{
              color: tokens.sidebarMuted,
              '&:hover': { color: tokens.sidebarText, backgroundColor: tokens.sidebarHover },
            }}
          >
            <ChevronRightIcon fontSize="small" />
          </IconButton>
        </Box>
      )}

      {/* Navigation items — compact, fixed-height tabs */}
      <List
        sx={{
          flex: '1 1 auto',
          overflowY: 'auto',
          px: 1.1,
          py: 1.15,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
          alignItems: 'stretch',
          gap: 0.4,
        }}
      >
        {navItems.map((item) => {
          const isActive =
            location.pathname === item.path ||
            (item.path !== '/dashboard' && item.path !== '/billing' && location.pathname.startsWith(`${item.path}/`));

          const btn = (
            <ListItemButton
              key={item.path}
              onClick={() => {
                navigate(item.path);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                flex: '0 0 auto',
                flexGrow: 0,
                borderRadius: '8px',
                minHeight: 34,
                py: 0.55,
                px: collapsed && !isMobile ? 1 : 1.25,
                justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                background: isActive ? tokens.sidebarActive : 'transparent',
                backdropFilter: isActive ? 'blur(10px)' : 'none',
                boxShadow: isActive ? 'inset 0 1px 0 rgba(255,255,255,0.26), 0 4px 12px rgba(21, 56, 72, 0.18)' : 'none',
                border: isActive ? '1px solid rgba(255, 255, 255, 0.24)' : '1px solid transparent',
                color: isActive ? tokens.sidebarActiveText : tokens.sidebarText,
                '&:hover': {
                  background: isActive ? tokens.sidebarActive : tokens.sidebarHover,
                  color: isActive ? tokens.sidebarActiveText : tokens.primary,
                },
                transition: 'all 140ms ease',
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: collapsed && !isMobile ? 0 : 28,
                  color: isActive ? tokens.sidebarActiveText : tokens.sidebarMuted,
                  justifyContent: 'center',
                  '& svg': { fontSize: '1.05rem' },
                }}
              >
                {item.icon}
              </ListItemIcon>
              {(!collapsed || isMobile) && (
                <ListItemText
                  primary={item.label}
                  slotProps={{
                    primary: {
                      noWrap: true,
                      sx: {
                        fontSize: '0.8125rem',
                        lineHeight: 1.3,
                        fontWeight: isActive ? 700 : 500,
                      },
                    },
                  }}
                />
              )}
            </ListItemButton>
          );

          return collapsed && !isMobile ? (
            <Tooltip key={item.path} title={item.label} placement="right" arrow>
              {btn}
            </Tooltip>
          ) : (
            btn
          );
        })}
      </List>

      {/* Sidebar Bottom User Scope Indicator */}
      {(!collapsed || isMobile) && currentUser && (
        <Box
          sx={{
            px: 1.5,
            py: 1.15,
            borderTop: `1px solid ${tokens.sidebarBorder}`,
            backgroundColor: tokens.sidebarFooterBg,
            flexShrink: 0,
          }}
        >
          <Typography variant="caption" sx={{ color: tokens.sidebarMuted, display: 'block', fontWeight: 600, fontSize: '0.7rem' }}>
            Markets: {currentUser.assignedMarkets.join(', ')}
          </Typography>
          <Typography variant="caption" sx={{ color: tokens.sidebarText, fontSize: '0.68rem', display: 'block' }} noWrap>
            Timezone: {currentUser.timezone}
          </Typography>
        </Box>
      )}
    </Box>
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
      {/* Desktop Collapsible Sidebar */}
      {!isMobile && (
        <Box
          component="aside"
          sx={{
            width: sidebarWidth,
            flexShrink: 0,
            transition: 'width 200ms cubic-bezier(0.16, 1, 0.3, 1)',
            position: 'fixed',
            top: 0,
            left: 0,
            bottom: 0,
            zIndex: 1100,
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
                width: 248,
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
          transition: 'margin-left 200ms cubic-bezier(0.16, 1, 0.3, 1)',
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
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

            {/* Demo Role Switcher */}
            <Tooltip title="Switch Portal Role (Demo)">
              <IconButton
                onClick={(e) => setRoleAnchor(e.currentTarget)}
                size="small"
                aria-label="Switch portal role"
                sx={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '8px',
                  px: 1.25,
                  py: 0.7,
                  gap: 0.75,
                  color: 'var(--color-primary)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  backdropFilter: 'blur(10px)',
                  '&:hover': { borderColor: 'var(--color-primary)', backgroundColor: 'var(--color-bg-hover)' },
                }}
              >
                <SwapHorizOutlinedIcon fontSize="small" />
                <Typography variant="caption" sx={{ display: { xs: 'none', sm: 'inline' }, fontWeight: 700 }}>
                  {currentUser ? ROLE_LABELS[currentUser.role] : 'Switch Role'}
                </Typography>
              </IconButton>
            </Tooltip>

            <Menu
              anchorEl={roleAnchor}
              open={Boolean(roleAnchor)}
              onClose={() => setRoleAnchor(null)}
            >
              <Box sx={{ px: 2, py: 1 }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700 }}>
                  Demo Portal Switcher
                </Typography>
              </Box>
              <Divider />
              {Object.values(UserRole).map((role) => (
                <MenuItem
                  key={role}
                  selected={currentUser?.role === role}
                  onClick={() => {
                    switchRoleDemo(role);
                    setRoleAnchor(null);
                    showToast(`Switched to ${ROLE_LABELS[role]} portal`, 'info');
                    navigate('/dashboard');
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: currentUser?.role === role ? 700 : 500 }}>
                    {ROLE_LABELS[role]}
                  </Typography>
                </MenuItem>
              ))}
            </Menu>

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
                <Typography variant="body2">
                  {currentUser?.role === UserRole.EVALUATOR ? 'Profile' : 'My Profile & Preferences'}
                </Typography>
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
                  triggerSessionExpired();
                  navigate('/session-expired');
                }}
              >
                <ListItemIcon>
                  <TimerOffOutlinedIcon fontSize="small" />
                </ListItemIcon>
                <Typography variant="body2">Simulate Session Timeout</Typography>
              </MenuItem>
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
        <Box component="main" sx={{ flex: 1, p: { xs: 2, sm: 3 }, maxWidth: 1520, width: '100%', mx: 'auto' }}>
          <Outlet />
        </Box>
      </Box>

      {currentUser?.role !== UserRole.RECRUITER && (
        <NotificationDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
      )}
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </Box>
  );
};

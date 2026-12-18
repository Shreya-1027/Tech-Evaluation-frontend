import { motion, useReducedMotion } from 'motion/react';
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
import type { SidebarNavItem } from '../components/SidebarNav';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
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
        { label: 'Jobs', path: '/jobs', icon: <AssignmentTurnedInOutlinedIcon fontSize="small" /> },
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
  jobs: 'Jobs',
  evaluators: 'Evaluators',
  teams: 'Teams',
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
  const reduceMotion = useReducedMotion();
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
  const hoverNavigation = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [sidebarCollapsed, setCollapsed] = useState<boolean | null>(null);
  const [hiddenGroup, setHiddenGroup] = useState<string | null>(null);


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

  const activeGroup = currentUser?.role === UserRole.EVALUATOR
    ? navItems.find(item => item.children?.length &&
      (item.path === location.pathname || item.children.some(child => child.path === location.pathname)))
    : undefined;
  const collapsed = !isMobile && (sidebarCollapsed ?? (hoverNavigation && !activeGroup));
  const sidebarWidth = collapsed ? 94 : 260;
  const sidebarRows = navItems.flatMap(item => {
    const expanded = item === activeGroup && hiddenGroup !== location.key;
    return [
      { item, nested: false, expanded },
      ...(expanded ? item.children ?? [] : []).map(child => ({ item: child, nested: true, expanded: false })),
    ];
  });

  const unreadCount = useMemo(() => {
    if (!currentUser) return 0;
    return notifications.filter((n) => !n.read && n.targetRoles.includes(currentUser.role)).length;
  }, [notifications, currentUser]);

  const pathSegments = location.pathname.split('/').filter(Boolean);

  const sidebarContent = (
    <Box
      sx={{
        height: '100%',
        backgroundColor: tokens.sidebarBg,
        backgroundImage: tokens.sidebarGloss,
        backgroundRepeat: 'no-repeat',
        backgroundSize: '100% 100%',
        backgroundPosition: 'center bottom',
        color: tokens.sidebarText,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: `1px solid ${tokens.sidebarBorder}`,
        borderRadius: isMobile ? '0 20px 20px 0' : '20px',
        boxShadow: `0 10px 26px rgba(12, 22, 58, 0.28), inset 0 1px 0 ${tokens.sidebarBorder}`,
        backdropFilter: 'blur(20px) saturate(140%)',
        WebkitBackdropFilter: 'blur(20px) saturate(140%)',
      }}
    >
      {/* Brand header */}
      <Box
        sx={{
          height: 60,
          px: collapsed && !isMobile ? 1 : 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
          borderBottom: `1px solid ${tokens.sidebarBorder}`,
          flexShrink: 0,
        }}
      >
        <Box
          onClick={() => {
            if (!isMobile) {
              setCollapsed((current) => !(current ?? hoverNavigation));
            } else {
              navigate('/dashboard');
              setMobileOpen(false);
            }
          }}
          title={isMobile ? 'Go to dashboard' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          sx={{ display: 'flex', alignItems: 'center', gap: 1.25, cursor: 'pointer', minWidth: 0 }}
        >
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: collapsed ? '50%' : '10px',
              background: collapsed ? '#FFFFFF' : tokens.primaryGloss,
              boxShadow: 'var(--shadow-card)',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: '0.95rem',
              color: collapsed ? tokens.primarySolid : '#FFFFFF',
              flexShrink: 0,
              position: 'relative',
            }}
          >
            S
            <VerifiedOutlinedIcon
              sx={{
                position: 'absolute',
                right: -5,
                bottom: -5,
                fontSize: 15,
                color: '#FFFFFF',
                backgroundColor: tokens.secondary,
                borderRadius: '50%',
              }}
            />
          </Box>
          {(!collapsed || isMobile) && (
            <Box sx={{ overflow: 'hidden' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: tokens.sidebarText, lineHeight: 1.2 }} noWrap>
                SylvaEval
              </Typography>
              <Typography variant="caption" sx={{ color: tokens.sidebarMuted, fontSize: '0.68rem', display: 'block', lineHeight: 1.25 }}>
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
              width: 34,
              height: 34,
              color: tokens.sidebarMuted,
              border: `1px solid ${tokens.sidebarBorder}`,
              backgroundColor: tokens.sidebarHover,
              '&:hover': { color: tokens.sidebarActiveText, backgroundColor: tokens.sidebarActive },
            }}
          >
            <ChevronLeftIcon fontSize="small" />
          </IconButton>
        )}
      </Box>

      {/* Navigation items — compact, fixed-height tabs */}
      <List
        sx={{
          flex: '1 1 auto',
          minHeight: 0,
          scrollbarWidth: 'thin',
          overflowY: 'auto',
          px: 1,
          py: 1.25,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
          alignItems: collapsed ? 'center' : 'stretch',
          gap: collapsed ? 'clamp(6px, 1.35dvh, 14px)' : 0.3,
        }}
      >
        {sidebarRows.map(({ item, nested, expanded }) => {
          const hasChildren = currentUser?.role === UserRole.EVALUATOR && Boolean(item.children?.length);
          const isActive =
            location.pathname === item.path ||
            (item.path !== '/dashboard' && item.path !== '/billing' && location.pathname.startsWith(`${item.path}/`));

          const btn = (
            <ListItemButton
              className="sidebar-nav-button"
              aria-label={item.label}
              aria-expanded={hasChildren ? expanded : undefined}
              aria-current={isActive ? 'page' : undefined}
              key={item.path}
              onClick={() => {
                if (hasChildren) {
                  if (collapsed) setCollapsed(false);
                  if (isActive) {
                    setHiddenGroup(expanded && !collapsed ? location.key : null);
                    return;
                  }
                  setHiddenGroup(null);
                  navigate(item.path);
                  return;
                }
                navigate(item.path);
                if (isMobile) setMobileOpen(false);
              }}
              sx={{
                flex: '0 0 auto',
                flexGrow: 0,
                ml: nested && !collapsed ? 2 : 0,
                borderRadius: collapsed ? '14px' : '999px',
                width: collapsed ? 'min(100%, 48px)' : undefined,
                minHeight: collapsed ? 46 : 38,
                backgroundColor: collapsed && !isActive ? 'rgba(255,255,255,0.09)' : 'transparent',
                '&.Mui-focusVisible': { outline: '2px solid white', outlineOffset: -2 },
                py: 0.35,
                px: collapsed && !isMobile ? 1 : 1.25,
                justifyContent: collapsed && !isMobile ? 'center' : 'flex-start',
                isolation: 'isolate',
                color: isActive ? tokens.sidebarActiveText : tokens.sidebarText,
                position: 'relative',
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 'inherit',
                  backgroundColor: 'rgba(150, 186, 255, 0.34)',
                  opacity: 0,
                  zIndex: 0,
                  pointerEvents: 'none',
                  transition: 'opacity 140ms ease',
                },
                '&:hover': {
                  color: '#FFFFFF',
                },
                '&:hover::after': {
                  opacity: 1,
                },
                '&:hover .MuiListItemIcon-root': {
                  color: '#FFFFFF',
                },
                '& .MuiListItemIcon-root, & .MuiListItemText-root, & > .MuiSvgIcon-root': {
                  position: 'relative',
                  zIndex: 1,
                },
                transition: 'color 140ms ease, background-color 140ms ease, border-color 140ms ease',
              }}
            >
              {isActive && (
                <motion.span
                  aria-hidden
                  layoutId={reduceMotion ? undefined : 'current-section'}
                  transition={{ type: 'spring', stiffness: 450, damping: 38 }}
                  style={{ position: 'absolute', inset: 0, zIndex: -1, borderRadius: collapsed ? 14 : 999,
                    background: tokens.sidebarActive, border: '1px solid ' + tokens.sidebarBorder }}
                />
              )}
              <ListItemIcon
                sx={{
                  minWidth: collapsed && !isMobile ? 0 : 28,
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  color: isActive ? tokens.sidebarActiveText : collapsed ? tokens.sidebarText : tokens.sidebarMuted,
                  mr: collapsed && !isMobile ? 0 : .5,
                  alignItems: 'center',
                  justifyContent: 'center',
                  '& svg': { fontSize: collapsed ? '1.25rem' : '1.05rem' },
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
              {hasChildren && !collapsed && (
                <ChevronRightIcon fontSize="small" sx={{ transform: expanded ? 'rotate(90deg)' : 'none' }} />
              )}
            </ListItemButton>
          );

          return collapsed && !isMobile ? (
            <Tooltip
              key={item.path}
              title={item.label}
              placement="right"
              enterDelay={60}
              enterNextDelay={0}
              leaveDelay={0}
              disableInteractive
              slotProps={{
                tooltip: {
                  sx: {
                    bgcolor: '#FFFFFF', color: '#17191E', borderRadius: '999px',
                    px: 1.75, py: 0.85, fontSize: '0.8125rem', fontWeight: 650,
                    boxShadow: '0 4px 18px rgba(0,0,0,0.16)',
                    border: '1px solid rgba(0,0,0,0.08)',
                  },
                },
                transition: { timeout: reduceMotion ? 0 : 130 },
              }}
            >
              {btn}
            </Tooltip>
          ) : (
            btn
          );
        })}
      </List>

      {!isMobile && (
        <Box
          sx={{
            height: 48,
            px: collapsed ? 1 : 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            borderTop: `1px solid ${tokens.sidebarBorder}`,
            flexShrink: 0,
          }}
        >
          <IconButton
            size="small"
            onClick={() => setCollapsed((current) => !(current ?? hoverNavigation))}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            sx={{
              width: collapsed ? 38 : '100%',
              height: 38,
              borderRadius: collapsed ? '50%' : '8px',
              justifyContent: collapsed ? 'center' : 'flex-start',
              gap: 1,
              px: collapsed ? 0 : 1,
              color: tokens.sidebarMuted,
              '&:hover': { color: tokens.sidebarActiveText, backgroundColor: tokens.sidebarActive },
            }}
          >
            {collapsed ? <ChevronRightIcon fontSize="small" /> : <ChevronLeftIcon fontSize="small" />}
            {!collapsed && (
              <Typography component="span" sx={{ fontSize: '0.78rem', fontWeight: 650 }}>
                Collapse
              </Typography>
            )}
          </IconButton>
        </Box>
      )}

      {currentUser && (
        <Box
          sx={{
            minHeight: collapsed && !isMobile ? 72 : 64,
            px: collapsed && !isMobile ? 1 : 1.25,
            py: 1,
            mx: collapsed && !isMobile ? 0 : 0.75,
            mb: 0.75,
            borderRadius: collapsed && !isMobile ? '16px' : '18px',
            border: `1px solid ${tokens.sidebarBorder}`,
            backgroundColor: tokens.sidebarFooterBg,
            display: 'flex',
            alignItems: 'center',
            flexDirection: collapsed && !isMobile ? 'column' : 'row',
            justifyContent: collapsed && !isMobile ? 'center' : 'space-between',
            gap: 1,
            flexShrink: 0,
          }}
        >
          {(!collapsed || isMobile) && (
            <Box sx={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <Typography variant="body2" sx={{ color: tokens.textPrimary, fontWeight: 700, lineHeight: 1.25 }} noWrap>
                {currentUser.name}
              </Typography>
              <Typography variant="caption" sx={{ color: tokens.textSecondary, display: 'block', lineHeight: 1.25 }} noWrap>
                {ROLE_LABELS[currentUser.role]}
              </Typography>
            </Box>
          )}
          <Tooltip title="Sign out" placement="right" disableInteractive>
            <IconButton
              size="small"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              aria-label="Sign out"
              sx={{
                width: 38,
                height: 38,
                flexShrink: 0,
                p: 0,
                borderRadius: '10px',
                color: tokens.textPrimary,
                border: `1px solid ${tokens.border}`,
                backgroundColor: 'rgba(255, 255, 255, 0.55)',
                '&:hover': { color: '#FFFFFF', backgroundColor: 'var(--color-error)' },
              }}
            >
              <LogoutOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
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
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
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
            boxSizing: 'border-box',
            p: '12px',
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
                width: sidebarWidth,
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
            minHeight: { xs: '100dvh', sm: 'calc(100dvh - 20px)', lg: 'calc(100dvh - 28px)' },
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: 'transparent',
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            border: 'none',
            borderRadius: { xs: 0, sm: '22px' },
            overflow: 'hidden',
            boxShadow: 'none',
          }}
        >
        {/* Fixed Frosted Glass Top Navigation Bar */}
        <Box
          component="header"
          sx={{
            height: 60,
            position: 'sticky',
            top: 12,
            mt: '12px',
            mx: { xs: 1.5, md: 2 },
            borderRadius: '20px',
            backdropFilter: 'blur(18px) saturate(130%)',
            WebkitBackdropFilter: 'blur(18px) saturate(130%)',
            zIndex: 1000,
            backgroundColor: 'var(--color-glass-header)',
            border: '1px solid var(--color-glass-border)',
            boxShadow: tokens.glassShadow,
            px: { xs: 1, md: 2 },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: { xs: .5, sm: 2 },
            transition: 'background-color 180ms ease, box-shadow 180ms ease',
            '&:hover': {
              backgroundColor: '#FFFFFF',
              boxShadow: '0 12px 28px rgba(28, 44, 98, 0.08)',
            },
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
              sx={{
                minWidth: 0,
                overflow: 'hidden',
                '& .MuiBreadcrumbs-ol': { flexWrap: 'nowrap' },
                '& .MuiBreadcrumbs-li': { minWidth: 0 },
                '& li:not(:last-child)': { display: { xs: 'none', sm: 'flex' } },
              }}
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
                  transition: 'all 180ms ease',
                  '&:hover': {
                    backgroundColor: 'var(--color-primary-soft-bg)',
                    boxShadow: '0 8px 22px rgba(0, 0, 0, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                  },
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
                  transition: 'all 180ms ease',
                  '&:hover': {
                    backgroundColor: 'var(--color-primary-soft-bg)',
                    boxShadow: '0 8px 22px rgba(0, 0, 0, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                  },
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
                    transition: 'all 180ms ease',
                    '&:hover': {
                      backgroundColor: 'var(--color-primary-soft-bg)',
                      boxShadow: '0 8px 22px rgba(0, 0, 0, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                    },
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
              sx={{
                p: 0.25,
                borderRadius: '10px',
                border: '1px solid transparent',
                backdropFilter: 'blur(10px)',
                transition: 'all 180ms ease',
                '&:hover': {
                  backgroundColor: 'var(--color-primary-soft-bg)',
                  boxShadow: '0 8px 22px rgba(0, 0, 0, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
                },
              }}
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
                  navigate('/help-support', { replace: false });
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
        <Box component="main" sx={{ flex: 1, minWidth: 0, mt: 2.5, mx: { xs: 1.5, md: 2 }, pb: 3, containerType: 'inline-size' }}>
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

import { useAuth } from '../../context/AuthContext';
﻿import React from 'react';
import { Alert, Box, Button, ButtonBase, Paper, Tab, Tabs, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { Link, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { RolesTab } from './settings/RolesTab';
import { RbacPermissionsTab } from './settings/RbacPermissionsTab';
import { MastersTab } from './settings/MastersTab';
import { AppIntegrationsTab } from './settings/AppIntegrationsTab';
import { PermissionReference, RoleAssignments, RolePermissionDetail } from './settings/AccessSettings';
import { useAppState } from '../../context/AppStateContext';

const groups = [
  { title: 'Organization', cards: [
    { id: 'masters', title: 'Master Management', detail: 'Departments, clients, markets, employee types, and shift schedules' },
  ] },
  { title: 'Operations', cards: [
    { id: 'integrations', title: 'App Integrations', detail: 'Connect meeting providers and add room link apps for scheduling' },
  ] },
  { title: 'Access Management', cards: [
    { id: 'access', title: 'Roles & Access', detail: 'Manage roles, assignments, permissions, and individual overrides' },
  ] },
];

const AccessControlFlow: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const { rbacLoadError } = useAppState();
  const view = params.get('view') || 'roles';
  const selectView = (_event: React.SyntheticEvent, nextView: string) => {
    setParams({ tab: 'access', view: nextView });
  };

  return (
    <Box>
      {rbacLoadError && <Alert severity="error" sx={{ mb: 2 }}>{rbacLoadError}</Alert>}
      <Tabs value={view} onChange={selectView} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2 }}>
        <Tab value="roles" label="Roles" />
        <Tab value="assignments" label="Role Assignments" />
        <Tab value="permissions" label="Permission Overrides" />
        <Tab value="reference" label="Permission Reference" />
      </Tabs>
      {view === 'roles' && <RolesTab />}
      {view === 'assignments' && <RoleAssignments />}
      {view === 'permissions' && <RbacPermissionsTab />}
      {view === 'reference' && <PermissionReference />}
    </Box>
  );
};

export const SettingsPage: React.FC = () => {
  const [params] = useSearchParams();
  const { hasPermission } = useAuth();
  const visibleGroups = groups.filter(({ cards }) => cards.some(card => card.id === 'access'
    ? hasPermission('User Management') : hasPermission('Settings & Masters', 'edit')));
  const section = visibleGroups.flatMap(({ cards }) => cards).find(({ id }) => id === params.get('tab'));
  const roleId = section?.id === 'access' ? params.get('role') : null;

  return (
    <PageTransition>
      {section && (
        <Button component={Link} to={roleId ? '/settings?tab=access' : '/settings'} startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
          {roleId ? 'Back to Roles & Access' : 'All Settings'}
        </Button>
      )}
      {!roleId && (
        <Box sx={{ mb: section ? 3 : 2 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 750 }}>{section?.title ?? 'Settings'}</Typography>
          {section && <Typography variant="body2" color="text.secondary">{section.detail}</Typography>}
        </Box>
      )}
      {!section && visibleGroups.map(({ title, cards }) => (
        <Box component="section" key={title} sx={{ mb: 2.5 }}>
          <Typography variant="subtitle1" component="h2" sx={{ mb: 0.75, fontWeight: 700 }}>{title}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', maxWidth: 1040, gap: 1 }}>
            {cards.map((card) => (
              <Paper key={card.id} variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', boxShadow: 'none', bgcolor: 'background.paper' }}>
                <ButtonBase component={Link} to={`/settings?tab=${card.id}`} sx={{
                  width: '100%', height: '100%', minHeight: 48, px: 1.5, py: 1,
                  justifyContent: 'space-between', textAlign: 'left', gap: 1,
                  '&:hover': { bgcolor: 'action.hover' },
                  '&.Mui-focusVisible': { outline: '2px solid var(--color-primary)', outlineOffset: -2 },
                }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{card.title}</Typography>
                  <ChevronRightIcon fontSize="small" color="primary" sx={{ flexShrink: 0 }} />
                </ButtonBase>
              </Paper>
            ))}
          </Box>
        </Box>
      ))}
      {section?.id === 'masters' && <MastersTab />}
      {section?.id === 'integrations' && <AppIntegrationsTab />}
      {section?.id === 'access' && (roleId ? <RolePermissionDetail key={roleId} roleId={roleId} /> : <AccessControlFlow />)}
    </PageTransition>
  );
};

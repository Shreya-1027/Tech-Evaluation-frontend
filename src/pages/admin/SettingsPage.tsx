import React from 'react';
import { Box, Button, ButtonBase, Paper, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { Link, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { AppearanceGeneralTab } from './settings/AppearanceGeneralTab';
import { RolesTab } from './settings/RolesTab';
import { RbacPermissionsTab } from './settings/RbacPermissionsTab';
import { MastersTab } from './settings/MastersTab';
import { WorkflowSecurityTab } from './settings/WorkflowSecurityTab';
import { PermissionReference, RoleAssignments, RolePermissionDetail } from './settings/AccessSettings';

const groups = [
  { title: 'Organization', cards: [
    { id: 'masters', title: 'Master Management', detail: 'Departments, clients, skillsets, and master catalogs' },
    { id: 'general', title: 'General & Localization', detail: 'Organization defaults and regional settings' },
  ] },
  { title: 'Operations', cards: [
    { id: 'workflow', title: 'Workflow & Security', detail: 'Scheduling, integrations, and security policies' },
  ] },
  { title: 'Access Management', cards: [
    { id: 'roles', title: 'Roles', detail: 'Manage role templates and edit their permissions' },
    { id: 'permissions', title: 'Permission Reference', detail: 'Search and browse permissions by module' },
    { id: 'assignments', title: 'Role Assignments', detail: 'Review and change users’ portal roles' },
    { id: 'rbac', title: 'Permission Overrides', detail: 'Manage individual access and scope' },
  ] },
];

export const SettingsPage: React.FC = () => {
  const [params] = useSearchParams();
  const section = groups.flatMap(({ cards }) => cards).find(({ id }) => id === params.get('tab'));
  const roleId = section?.id === 'roles' ? params.get('role') : null;

  return (
    <PageTransition>
      {section && (
        <Button component={Link} to={roleId ? '/settings?tab=roles' : '/settings'} startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
          {roleId ? 'Back to Roles' : 'All Settings'}
        </Button>
      )}
      {!roleId && (
        <Box sx={{ mb: section ? 3 : 2 }}>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 750 }}>{section?.title ?? 'Settings'}</Typography>
          {section && <Typography variant="body2" color="text.secondary">{section.detail}</Typography>}
        </Box>
      )}
      {!section && groups.map(({ title, cards }) => (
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
      {section?.id === 'general' && <AppearanceGeneralTab />}
      {section?.id === 'masters' && <MastersTab />}
      {section?.id === 'workflow' && <WorkflowSecurityTab />}
      {section?.id === 'roles' && (roleId ? <RolePermissionDetail key={roleId} roleId={roleId} /> : <RolesTab />)}
      {section?.id === 'permissions' && <PermissionReference />}
      {section?.id === 'assignments' && <RoleAssignments />}
      {section?.id === 'rbac' && <RbacPermissionsTab initialMode="user-overrides" />}
    </PageTransition>
  );
};

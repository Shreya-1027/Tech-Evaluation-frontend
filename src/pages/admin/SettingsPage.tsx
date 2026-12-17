import { useAuth } from '../../context/AuthContext';
import React from 'react';
import { Alert, Box, Button, ButtonBase, Tab, Tabs, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LayersOutlined from '@mui/icons-material/LayersOutlined';
import ExtensionOutlined from '@mui/icons-material/ExtensionOutlined';
import AdminPanelSettingsOutlined from '@mui/icons-material/AdminPanelSettingsOutlined';
import { Link, useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { RolesTab } from './settings/RolesTab';
import { RbacPermissionsTab } from './settings/RbacPermissionsTab';
import { MastersTab } from './settings/MastersTab';
import { AppIntegrationsTab } from './settings/AppIntegrationsTab';
import { PermissionReference, RoleAssignments, RolePermissionDetail } from './settings/AccessSettings';
import { useAppState } from '../../context/AppStateContext';

const sections = [
  { id: 'masters', title: 'Master Management', icon: LayersOutlined, detail: 'Teams, clients, markets, shifts and time zones' },
  { id: 'integrations', title: 'App Integrations', icon: ExtensionOutlined, detail: 'Meeting providers and scheduling links' },
  { id: 'access', title: 'Roles & Access', icon: AdminPanelSettingsOutlined, detail: 'Roles, assignments and permissions' },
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
  const visible = sections.filter(({ id }) => id === 'access'
    ? hasPermission('User Management') : hasPermission('Settings & Masters', 'edit'));
  const section = visible.find(item => item.id === params.get('tab')) ?? visible[0];
  const roleId = params.get('tab') === 'access' && section?.id === 'access' ? params.get('role') : null;

  return (
    <PageTransition>
      {roleId ? (
        <Button component={Link} to="/settings?tab=access" startIcon={<ArrowBackIcon />} sx={{ mb: 2 }}>
          Back to Roles & Access
        </Button>
      ) : (
        <>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 750, mb: 2 }}>Settings</Typography>
          <Box component="nav" aria-label="Settings sections" sx={{
            display: 'grid', gap: 1.5, mb: 2,
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))',
            '@container (max-width: 905px)': {
              gridTemplateColumns: '1fr', gap: .75,
              '& .section-description': { display: 'none' },
              '& .MuiButtonBase-root': { py: 1 },
            },
          }}>
            {visible.map(({ id, title, detail, icon: Icon }) => {
              const selected = section?.id === id;
              return (
                <ButtonBase key={id} component={Link} to={'/settings?tab=' + id}
                  aria-current={selected ? 'page' : undefined}
                  sx={{
                    justifyContent: 'flex-start', textAlign: 'left', gap: 1.5, p: 2,
                    borderRadius: '14px', border: '1px solid',
                    borderColor: selected ? 'primary.main' : 'divider',
                    background: selected ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-card-gloss)',
                    boxShadow: selected ? 'inset 0 -3px 0 var(--color-primary)' : 'var(--shadow-card)',
                    '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' },
                    '&.Mui-focusVisible': { outline: '2px solid var(--color-primary)', outlineOffset: 2 },
                  }}>
                  <Box component="span" sx={{
                    display: 'grid', placeItems: 'center', flexShrink: 0, width: 38, height: 38,
                    borderRadius: '11px', color: selected ? '#fff' : 'primary.main',
                    background: selected ? 'var(--color-primary-gloss)' : 'var(--color-primary-soft-bg)',
                  }}><Icon fontSize="small" /></Box>
                  <Box component="span">
                    <Typography component="span" variant="subtitle2" sx={{ fontWeight: 700, display: 'block' }}>{title}</Typography>
                    <Typography className="section-description" variant="caption" color="text.secondary">{detail}</Typography>
                  </Box>
                </ButtonBase>
              );
            })}
          </Box>
          {!section && <Alert severity="info">Your role has no available settings.</Alert>}
        </>
      )}
      {section?.id === 'masters' && <MastersTab />}
      {section?.id === 'integrations' && <AppIntegrationsTab />}
      {section?.id === 'access' && (roleId ? <RolePermissionDetail key={roleId} roleId={roleId} /> : <AccessControlFlow />)}
    </PageTransition>
  );
};

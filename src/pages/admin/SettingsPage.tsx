import React, { useEffect, useState } from 'react';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import StorageOutlinedIcon from '@mui/icons-material/StorageOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { useSearchParams } from 'react-router-dom';
import { PageTransition } from '../../components/PageTransition';
import { AppearanceGeneralTab } from './settings/AppearanceGeneralTab';
import { RolesTab } from './settings/RolesTab';
import { RbacPermissionsTab } from './settings/RbacPermissionsTab';
import { MastersTab } from './settings/MastersTab';
import { WorkflowSecurityTab } from './settings/WorkflowSecurityTab';

type SettingsTabId = 'general' | 'roles' | 'rbac' | 'masters' | 'workflow';

const VALID_TABS: SettingsTabId[] = ['general', 'roles', 'rbac', 'masters', 'workflow'];

export const SettingsPage: React.FC<{ profileMode?: boolean }> = ({ profileMode = false }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as SettingsTabId | null;

  const [activeTab, setActiveTab] = useState<SettingsTabId>(
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : 'general'
  );
  const [rbacRoleFocusId, setRbacRoleFocusId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!profileMode && tabParam && VALID_TABS.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [tabParam, profileMode, activeTab]);

  const handleTabChange = (_: React.SyntheticEvent, nextTab: SettingsTabId) => {
    setActiveTab(nextTab);
    setSearchParams({ tab: nextTab }, { replace: true });
  };

  const handleOpenRolePermissions = (roleId: string) => {
    setRbacRoleFocusId(roleId);
    setActiveTab('rbac');
    setSearchParams({ tab: 'rbac' }, { replace: true });
  };

  if (profileMode) {
    return (
      <PageTransition>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            My Profile & Preferences
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Customize your Light/Dark glass mode, frosted theme preset, and regional timezone
          </Typography>
        </Box>
        <Box sx={{ maxWidth: 980 }}>
          <AppearanceGeneralTab profileMode />
        </Box>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          System Settings, RBAC & Masters
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Manage appearance themes, roles, RBAC permission matrices, master catalogs, and workflow security policies
        </Typography>
      </Box>

      {/* Unified Settings Navigation Tabs */}
      <Box
        sx={{
          mb: 2.5,
          px: 1,
          borderRadius: '10px',
          border: '1px solid var(--color-border)',
          background: 'var(--color-bg-card-gloss)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 46,
            '& .MuiTabs-indicator': {
              height: 2.5,
              borderRadius: '2px',
              backgroundColor: 'var(--color-primary)',
            },
            '& .MuiTab-root': {
              minHeight: 46,
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.84rem',
              color: 'var(--color-text-secondary)',
              whiteSpace: 'nowrap',
              '&.Mui-selected': {
                color: 'var(--color-primary)',
                fontWeight: 700,
              },
            },
          }}
        >
          <Tab
            value="general"
            icon={<PaletteOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Appearance & General"
          />
          <Tab
            value="roles"
            icon={<BadgeOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Roles"
          />
          <Tab
            value="rbac"
            icon={<AdminPanelSettingsOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="RBAC & Permissions"
          />
          <Tab
            value="masters"
            icon={<StorageOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Masters"
          />
          <Tab
            value="workflow"
            icon={<TuneOutlinedIcon fontSize="small" />}
            iconPosition="start"
            label="Workflow & Security"
          />
        </Tabs>
      </Box>

      {activeTab === 'general' && <AppearanceGeneralTab />}
      {activeTab === 'roles' && <RolesTab onOpenRolePermissions={handleOpenRolePermissions} />}
      {activeTab === 'rbac' && <RbacPermissionsTab initialRoleId={rbacRoleFocusId} />}
      {activeTab === 'masters' && <MastersTab />}
      {activeTab === 'workflow' && <WorkflowSecurityTab />}
    </PageTransition>
  );
};

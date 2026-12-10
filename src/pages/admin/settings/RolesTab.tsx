import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { SYSTEM_PERMISSION_MODULES } from '../../../mock-data/seedData';
import { MarketType, ROLE_LABELS, RoleDefinition, UserRole } from '../../../types';

interface RolesTabProps {
  onOpenRolePermissions: (roleId: string) => void;
}

export const RolesTab: React.FC<RolesTabProps> = ({ onOpenRolePermissions }) => {
  const { roles, users, addRole, updateRole, deleteRole } = useAppState();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [portalRole, setPortalRole] = useState<UserRole>(UserRole.EVALUATOR_ADMIN);
  const [defaultMarkets, setDefaultMarkets] = useState<MarketType[]>(['Domestic', 'US']);
  const [mfaRequired, setMfaRequired] = useState(true);
  const [active, setActive] = useState(true);

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q)
    );
  }, [roles, search]);

  const userCountByPortalRole = useMemo(() => {
    const counts: Record<string, number> = {};
    users.forEach((u) => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [users]);

  const openCreateModal = () => {
    setEditingRole(null);
    setName('');
    setCode('');
    setDescription('');
    setPortalRole(UserRole.EVALUATOR_ADMIN);
    setDefaultMarkets(['Domestic', 'US']);
    setMfaRequired(true);
    setActive(true);
    setModalOpen(true);
  };

  const openEditModal = (r: RoleDefinition) => {
    setEditingRole(r);
    setName(r.name);
    setCode(r.code);
    setDescription(r.description);
    setPortalRole(r.portalRole);
    setDefaultMarkets(r.defaultMarkets);
    setMfaRequired(r.mfaRequired);
    setActive(r.active);
    setModalOpen(true);
  };

  const handleCloneRole = (r: RoleDefinition) => {
    const cloned = addRole({
      name: `${r.name} (Copy)`,
      code: `${r.code}_COPY`,
      description: r.description,
      isSystem: false,
      portalRole: r.portalRole,
      defaultMarkets: [...r.defaultMarkets],
      mfaRequired: r.mfaRequired,
      active: true,
      permissions: r.permissions.map((p) => ({ ...p })),
    });
    showToast(`Cloned role into "${cloned.name}"`, 'success');
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      showToast('Role name and code are required', 'error');
      return;
    }

    if (editingRole) {
      updateRole(editingRole.id, {
        name: name.trim(),
        code: editingRole.isSystem ? editingRole.code : code.trim().toUpperCase().replace(/\s+/g, '_'),
        description: description.trim(),
        portalRole: editingRole.isSystem ? editingRole.portalRole : portalRole,
        defaultMarkets: defaultMarkets.length ? defaultMarkets : ['Domestic'],
        mfaRequired,
        active: editingRole.portalRole === UserRole.MAIN_ADMIN ? true : active,
      });
      showToast(`Updated role "${name.trim()}"`, 'success');
    } else {
      const baseTemplate = roles.find((r) => r.portalRole === portalRole);
      const permissions = baseTemplate
        ? baseTemplate.permissions.map((p) => ({ ...p }))
        : SYSTEM_PERMISSION_MODULES.map((mod) => ({
            module: mod,
            view: mod !== 'Settings & Masters' && mod !== 'User Management',
            create: false,
            edit: false,
            approve: false,
            exportData: false,
          }));

      addRole({
        name: name.trim(),
        code: code.trim().toUpperCase().replace(/\s+/g, '_'),
        description: description.trim() || 'Custom enterprise access profile.',
        isSystem: false,
        portalRole,
        defaultMarkets: defaultMarkets.length ? defaultMarkets : ['Domestic'],
        mfaRequired,
        active,
        permissions,
      });
      showToast(`Created custom role "${name.trim()}"`, 'success');
    }
    setModalOpen(false);
  };

  const systemCount = roles.filter((r) => r.isSystem).length;
  const customCount = roles.filter((r) => !r.isSystem).length;
  const mfaCount = roles.filter((r) => r.mfaRequired).length;

  return (
    <Paper
      sx={{
        p: { xs: 2.25, sm: 3 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      {/* Header & Summary */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2.5 }}>
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.35 }}>
            Roles Directory & Security Templates
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
            {systemCount} System Roles · {customCount} Custom Roles · {mfaCount} MFA-Enforced Profiles · {users.length} Active Identities
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
          <TextField
            size="small"
            placeholder="Search roles..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 210 }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreateModal}
            sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            Create Role
          </Button>
        </Box>
      </Box>

      {/* Roles Table */}
      <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Role & Code</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Portal Mapping</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Default Markets</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Users</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>MFA Policy</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Active</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredRoles.map((r) => {
              const memberCount = userCountByPortalRole[r.portalRole] || 0;
              const enabledModules = r.permissions.filter((p) => p.view).length;
              return (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ maxWidth: 320 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {r.name}
                      </Typography>
                      <Typography
                        variant="caption"
                        className="font-mono-tabular"
                        sx={{ color: 'var(--color-primary)', fontWeight: 700 }}
                      >
                        {r.code}
                      </Typography>
                    </Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mt: 0.25 }}>
                      {r.isSystem ? 'System Core' : 'Custom'} · {enabledModules}/{r.permissions.length} modules visible · {r.description}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      {ROLE_LABELS[r.portalRole]}
                    </Typography>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                      {r.defaultMarkets.join(' · ')}
                    </Typography>
                  </TableCell>
                  <TableCell align="center" className="tabular-nums" sx={{ fontWeight: 700 }}>
                    {memberCount}
                  </TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={r.mfaRequired}
                      onChange={() => {
                        updateRole(r.id, { mfaRequired: !r.mfaRequired });
                        showToast(`${r.name}: MFA ${!r.mfaRequired ? 'required' : 'optional'}`, 'info');
                      }}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={r.active}
                      disabled={r.portalRole === UserRole.MAIN_ADMIN}
                      onChange={() => {
                        updateRole(r.id, { active: !r.active });
                        showToast(`${r.name} ${!r.active ? 'activated' : 'deactivated'}`, 'info');
                      }}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<SecurityOutlinedIcon fontSize="small" />}
                        onClick={() => onOpenRolePermissions(r.id)}
                        sx={{ whiteSpace: 'nowrap' }}
                      >
                        Permissions
                      </Button>
                      <Tooltip title="Edit Role">
                        <IconButton size="small" onClick={() => openEditModal(r)} aria-label={`Edit ${r.name}`}>
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Clone Role">
                        <IconButton size="small" onClick={() => handleCloneRole(r)} aria-label={`Clone ${r.name}`}>
                          <ContentCopyOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {!r.isSystem && (
                        <Tooltip title="Delete Custom Role">
                          <IconButton
                            size="small"
                            onClick={() => {
                              deleteRole(r.id);
                              showToast(`Removed custom role "${r.name}"`, 'info');
                            }}
                            sx={{ color: 'var(--color-error)' }}
                            aria-label={`Delete ${r.name}`}
                          >
                            <DeleteOutlineOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
            {filteredRoles.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                    No roles match your search query.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create / Edit Role Modal */}
      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveRole}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingRole ? `Edit Role — ${editingRole.name}` : 'Create Custom Role'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField label="Role Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField
                label="Role Code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={Boolean(editingRole?.isSystem)}
                placeholder="e.g. REGIONAL_LEAD"
                required
              />
            </Box>
            <TextField
              label="Role Responsibility Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              minRows={2}
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField
                select
                label="Base Portal Experience"
                value={portalRole}
                onChange={(e) => setPortalRole(e.target.value as UserRole)}
                disabled={Boolean(editingRole?.isSystem)}
              >
                {Object.values(UserRole).map((rv) => (
                  <MenuItem key={rv} value={rv}>
                    {ROLE_LABELS[rv]}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                slotProps={{ select: { multiple: true } }}
                label="Default Market Scopes"
                value={defaultMarkets}
                onChange={(e) => setDefaultMarkets(e.target.value as unknown as MarketType[])}
              >
                {(['Domestic', 'US', 'UK'] as MarketType[]).map((m) => (
                  <MenuItem key={m} value={m}>
                    {m}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pt: 0.5 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                Require Multi-Factor Verification (MFA)
              </Typography>
              <Switch checked={mfaRequired} onChange={(e) => setMfaRequired(e.target.checked)} />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              {editingRole ? 'Save Role' : 'Create Role'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Paper>
  );
};

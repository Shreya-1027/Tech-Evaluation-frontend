import { useAuth } from '../../../context/AuthContext';
import React, { useEffect, useMemo, useState } from 'react';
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
import DeleteOutlineOutlinedIcon from '@mui/icons-material/DeleteOutlineOutlined';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import { Link } from 'react-router-dom';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { MarketType, ROLE_LABELS, RoleDefinition, UserRole } from '../../../types';
import {
  MARKET_SCOPE_OPTIONS,
  marketScopeOptionsToMarkets,
  marketScopesToOptions,
} from '../../../utils/markets';
import { TablePaginationFooter } from '../../../components/TablePaginationFooter';
import { useTablePagination } from '../../../hooks/useTablePagination';

export const RolesTab: React.FC = () => {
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

  const rolesPagination = useTablePagination(filteredRoles);

  useEffect(() => {
    rolesPagination.resetPage();
  }, [search, rolesPagination.resetPage]);

  const { hasPermission } = useAuth();
  const editable = hasPermission('User Management', 'edit');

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

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      showToast('Role name and code are required', 'error');
      return;
    }

    try {
      if (editingRole) {
        await updateRole(editingRole.id, {
          ...(!editingRole.isSystem && { name: name.trim(), portalRole }),
          description: description.trim(),
          defaultMarkets: defaultMarkets.length ? defaultMarkets : ['Domestic'],
          mfaRequired,
          active: editingRole.portalRole === UserRole.MAIN_ADMIN ? true : active,
        });
        showToast(`Updated role "${name.trim()}"`, 'success');
      } else {
        const baseTemplate = roles.find((r) => r.isSystem && r.portalRole === portalRole);
        if (!baseTemplate) throw new Error('Portal role unavailable.');
        const permissions = baseTemplate.permissions;

        await addRole({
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
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save role.', 'error');
    }
  };

  const saveRolePatch = async (roleId: string, patch: Partial<RoleDefinition>, successMessage: string) => {
    try {
      await updateRole(roleId, patch);
      showToast(successMessage, 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to update role.', 'error');
    }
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
            Role Directory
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
            disabled={!hasPermission('User Management', 'create')} onClick={openCreateModal}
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
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Role Name</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Code</TableCell>
              <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Active</TableCell>
              <TableCell align="right" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rolesPagination.pagedRows.map((r) => {
              return (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ minWidth: 170 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{ROLE_LABELS[r.portalRole]}</Typography>
                  </TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{r.code}</TableCell>
                  <TableCell align="center">
                    <Switch
                      size="small"
                      checked={r.active}
                      disabled={!editable || r.isSystem}
                      onChange={() => void saveRolePatch(r.id, { active: !r.active }, `${r.name} ${!r.active ? 'activated' : 'deactivated'}`)}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<SecurityOutlinedIcon fontSize="small" />}
                        component={Link}
                        to={`/settings?tab=access&role=${encodeURIComponent(r.id)}`}
                        sx={{ whiteSpace: 'nowrap' }}
                      >
                        Edit Permissions
                      </Button>
                      <Tooltip title="Edit Role">
                        <IconButton disabled={!editable || r.code === 'MAIN_ADMIN'} size="small" onClick={() => openEditModal(r)} aria-label={`Edit ${r.name}`}>
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {!r.isSystem && (
                        <Tooltip title="Delete Custom Role">
                          <IconButton disabled={!editable}
                            size="small"
                            onClick={() => void deleteRole(r.id).then(() => {
                              showToast(`Removed custom role "${r.name}"`, 'info');
                            }).catch((error: unknown) => {
                              showToast(error instanceof Error ? error.message : 'Unable to delete role.', 'error');
                            })}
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
                <TableCell colSpan={4} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                    No roles match your search query.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={filteredRoles.length}
        page={rolesPagination.page}
        rowsPerPage={rolesPagination.rowsPerPage}
        onPageChange={rolesPagination.setPage}
        onRowsPerPageChange={rolesPagination.handleRowsPerPageChange}
      />

      {/* Create / Edit Role Modal */}
      <Dialog open={modalOpen} onClose={() => setModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveRole}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingRole ? `Edit Role — ${editingRole.name}` : 'Create Custom Role'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              <TextField label="Role Name" value={name} disabled={Boolean(editingRole?.isSystem)} onChange={(e) => setName(e.target.value)} required />
              <TextField
                label="Role Code"
                value={code} disabled={Boolean(editingRole)}
                onChange={(e) => setCode(e.target.value)}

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
                {Object.values(UserRole).filter(rv => rv !== UserRole.MAIN_ADMIN).map((rv) => (
                  <MenuItem key={rv} value={rv}>
                    {ROLE_LABELS[rv]}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                slotProps={{ select: { multiple: true } }}
                label="Default Market Scopes"
                value={marketScopesToOptions(defaultMarkets)}
                onChange={(e) => setDefaultMarkets(marketScopeOptionsToMarkets(e.target.value))}
              >
                {MARKET_SCOPE_OPTIONS.map((m) => (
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

import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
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
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SyncOutlinedIcon from '@mui/icons-material/SyncOutlined';
import SaveOutlinedIcon from '@mui/icons-material/SaveOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { MarketType, PermissionMatrixEntry, ROLE_LABELS, UserRole } from '../../../types';

interface RbacPermissionsTabProps {
  initialRoleId?: string;
  initialMode?: 'role-matrix' | 'user-overrides';
}

type PermKey = keyof Omit<PermissionMatrixEntry, 'module'>;
const PERM_KEYS: { key: PermKey; label: string }[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'approve', label: 'Approve' },
  { key: 'exportData', label: 'Export' },
];

export const RbacPermissionsTab: React.FC<RbacPermissionsTabProps> = ({ initialRoleId, initialMode = 'role-matrix' }) => {
  const {
    roles,
    users,
    departments,
    clients,
    updateRolePermissions,
    applyRolePermissionsToUsers,
    addUser,
    updateUser,
    updateUserPermissions,
  } = useAppState();
  const { showToast } = useToast();

  const [subMode, setSubMode] = useState<'role-matrix' | 'user-overrides'>(initialMode);

  // Role Matrix state
  const [selectedRoleId, setSelectedRoleId] = useState<string>(initialRoleId || roles[0]?.id || 'ROLE-01');
  const [roleMatrixDraft, setRoleMatrixDraft] = useState<PermissionMatrixEntry[]>([]);

  useEffect(() => {
    if (initialRoleId && roles.some((r) => r.id === initialRoleId)) {
      setSelectedRoleId(initialRoleId);
      setSubMode('role-matrix');
    }
  }, [initialRoleId, roles]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || roles[0],
    [roles, selectedRoleId]
  );

  useEffect(() => {
    if (selectedRole) {
      setRoleMatrixDraft(selectedRole.permissions.map((p) => ({ ...p })));
    }
  }, [selectedRole]);

  const isRoleMatrixDirty = useMemo(() => {
    if (!selectedRole) return false;
    return JSON.stringify(roleMatrixDraft) !== JSON.stringify(selectedRole.permissions);
  }, [roleMatrixDraft, selectedRole]);

  // User RBAC Override state
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id || '');
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>(UserRole.RECRUITER);
  const [newMarkets, setNewMarkets] = useState<MarketType[]>(['Domestic']);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || users[0],
    [users, selectedUserId]
  );
  const [userPermDraft, setUserPermDraft] = useState<PermissionMatrixEntry[]>([]);

  useEffect(() => {
    if (selectedUser) {
      setUserPermDraft(selectedUser.permissions.map((p) => ({ ...p })));
    }
  }, [selectedUser]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        ROLE_LABELS[u.role].toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const toggleRoleCell = (moduleName: string, key: PermKey) => {
    setRoleMatrixDraft((prev) =>
      prev.map((row) => (row.module === moduleName ? { ...row, [key]: !row[key] } : row))
    );
  };

  const toggleRoleRowAll = (moduleName: string) => {
    setRoleMatrixDraft((prev) =>
      prev.map((row) => {
        if (row.module !== moduleName) return row;
        const allTrue = PERM_KEYS.every((k) => row[k.key]);
        const nextVal = !allTrue;
        return {
          ...row,
          view: nextVal,
          create: nextVal,
          edit: nextVal,
          approve: nextVal,
          exportData: nextVal,
        };
      })
    );
  };

  const toggleRoleColAll = (key: PermKey) => {
    const allTrue = roleMatrixDraft.every((row) => row[key]);
    const nextVal = !allTrue;
    setRoleMatrixDraft((prev) => prev.map((row) => ({ ...row, [key]: nextVal })));
  };

  const handleSaveRoleMatrix = (syncUsers: boolean) => {
    if (!selectedRole) return;
    updateRolePermissions(selectedRole.id, roleMatrixDraft);
    if (syncUsers) {
      const count = applyRolePermissionsToUsers(selectedRole.id, roleMatrixDraft);
      showToast(`Saved "${selectedRole.name}" matrix and synced ${count} user(s)`, 'success');
    } else {
      showToast(`Saved permission matrix for "${selectedRole.name}"`, 'success');
    }
  };

  const toggleUserCell = (moduleName: string, key: PermKey) => {
    setUserPermDraft((prev) =>
      prev.map((row) => (row.module === moduleName ? { ...row, [key]: !row[key] } : row))
    );
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.includes('@')) {
      showToast('Enter a valid full name and corporate email', 'error');
      return;
    }
    const initials = newName
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const templateRole = roles.find((r) => r.portalRole === newRole);
    addUser({
      name: newName.trim(),
      email: newEmail.trim(),
      username: newEmail.split('@')[0],
      role: newRole,
      active: true,
      avatarInitials: initials || 'SU',
      phone: '+91 98000 10000',
      timezone: newMarkets.includes('US') ? 'America/New_York' : newMarkets.includes('UK') ? 'Europe/London' : 'Asia/Kolkata',
      assignedDepartments: departments.slice(0, 1).map((d) => d.name),
      assignedTeams: ['Core Team'],
      assignedClients: clients.slice(0, 1).map((c) => c.name),
      assignedMarkets: newMarkets.length ? newMarkets : ['Domestic'],
      mfaEnabled: templateRole?.mfaRequired ?? false,
      permissions: (templateRole?.permissions || roles[0]?.permissions || []).map((p) => ({ ...p })),
    });
    showToast(`Added user "${newName.trim()}"`, 'success');
    setCreateUserOpen(false);
    setNewName('');
    setNewEmail('');
  };

  return (
    <Paper
      sx={{
        p: { xs: 2.25, sm: 3 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      {/* Top Switcher */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          mb: 2.5,
        }}
      >
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.35 }}>
            RBAC Policy & Permission Matrix
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
            Control module-level capabilities (View, Create, Edit, Approve, Export) per role template or individual user scope.
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'inline-flex',
            p: 0.4,
            borderRadius: '8px',
            border: '1px solid var(--color-border)',
            backgroundColor: 'var(--color-bg-subtle)',
            gap: 0.5,
          }}
        >
          {[
            { id: 'role-matrix' as const, label: 'Role Permission Matrix' },
            { id: 'user-overrides' as const, label: 'User Access & Overrides' },
          ].map((tab) => {
            const active = subMode === tab.id;
            return (
              <Button
                key={tab.id}
                size="small"
                onClick={() => setSubMode(tab.id)}
                sx={{
                  px: 1.75,
                  py: 0.6,
                  borderRadius: '6px',
                  whiteSpace: 'nowrap',
                  fontWeight: active ? 700 : 500,
                  color: active ? '#FFFFFF' : 'var(--color-text-primary)',
                  background: active ? 'var(--color-primary-gloss)' : 'transparent',
                  '&:hover': {
                    background: active ? 'var(--color-primary-gloss)' : 'var(--color-bg-hover)',
                  },
                }}
              >
                {tab.label}
              </Button>
            );
          })}
        </Box>
      </Box>

      {subMode === 'role-matrix' && selectedRole && (
        <Box>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              mb: 2,
            }}
          >
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
              <TextField
                select
                size="small"
                label="Select Role Template"
                value={selectedRole.id}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                sx={{ minWidth: 260 }}
              >
                {roles.map((r) => (
                  <MenuItem key={r.id} value={r.id}>
                    {r.name} ({r.isSystem ? 'System' : 'Custom'})
                  </MenuItem>
                ))}
              </TextField>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                Code: <strong className="font-mono-tabular">{selectedRole.code}</strong> · Markets:{' '}
                <strong>{selectedRole.defaultMarkets.join(', ')}</strong>
                {isRoleMatrixDirty ? ' · Unsaved edits' : ''}
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {isRoleMatrixDirty && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<RestartAltOutlinedIcon fontSize="small" />}
                  onClick={() => setRoleMatrixDraft(selectedRole.permissions.map((p) => ({ ...p })))}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  Reset
                </Button>
              )}
              <Button
                size="small"
                variant="outlined"
                startIcon={<SaveOutlinedIcon fontSize="small" />}
                onClick={() => handleSaveRoleMatrix(false)}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Save Role Matrix
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<SyncOutlinedIcon fontSize="small" />}
                onClick={() => handleSaveRoleMatrix(true)}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Save & Sync to Users
              </Button>
            </Box>
          </Box>

          <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                  <TableCell sx={{ fontWeight: 700, minWidth: 190 }}>System Module</TableCell>
                  {PERM_KEYS.map((k) => {
                    const colAllChecked = roleMatrixDraft.length > 0 && roleMatrixDraft.every((r) => r[k.key]);
                    return (
                      <TableCell key={k.key} align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                          <span>{k.label}</span>
                          <Checkbox
                            size="small"
                            checked={colAllChecked}
                            onChange={() => toggleRoleColAll(k.key)}
                            aria-label={`Toggle all ${k.label}`}
                          />
                        </Box>
                      </TableCell>
                    );
                  })}
                  <TableCell align="center" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                    Full Access
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {roleMatrixDraft.map((row) => {
                  const rowAll = PERM_KEYS.every((k) => row[k.key]);
                  return (
                    <TableRow key={row.module} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{row.module}</TableCell>
                      {PERM_KEYS.map((k) => (
                        <TableCell key={k.key} align="center">
                          <Switch
                            size="small"
                            checked={row[k.key]}
                            onChange={() => toggleRoleCell(row.module, k.key)}
                          />
                        </TableCell>
                      ))}
                      <TableCell align="center">
                        <Checkbox
                          size="small"
                          checked={rowAll}
                          onChange={() => toggleRoleRowAll(row.module)}
                          aria-label={`Full access for ${row.module}`}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {subMode === 'user-overrides' && selectedUser && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '310px 1fr' }, gap: 2.5 }}>
          {/* User Selector Column */}
          <Box sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', p: 1.5, backgroundColor: 'var(--color-bg-subtle)' }}>
            <Box sx={{ display: 'flex', gap: 1, mb: 1.5 }}>
              <TextField
                size="small"
                fullWidth
                placeholder="Filter users..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <Button
                size="small"
                variant="contained"
                onClick={() => setCreateUserOpen(true)}
                sx={{ minWidth: 38, px: 1.25, flexShrink: 0 }}
                aria-label="Add user"
              >
                <AddIcon fontSize="small" />
              </Button>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, maxHeight: 440, overflowY: 'auto' }}>
              {filteredUsers.map((u) => {
                const isSelected = u.id === selectedUser.id;
                return (
                  <Box
                    key={u.id}
                    component="button"
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    sx={{
                      textAlign: 'left',
                      p: 1.25,
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: isSelected ? '1px solid var(--color-primary)' : '1px solid transparent',
                      backgroundColor: isSelected ? 'var(--color-primary-soft-bg)' : 'transparent',
                      transition: 'all 130ms ease',
                      '&:hover': {
                        backgroundColor: isSelected ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-hover)',
                      },
                    }}
                  >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }} noWrap>
                        {u.name}
                      </Typography>
                      <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-primary)', fontWeight: 700 }}>
                        {u.id}
                      </Typography>
                    </Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }} noWrap>
                      {ROLE_LABELS[u.role]} · {u.assignedMarkets.join('/')}
                    </Typography>
                  </Box>
                );
              })}
            </Box>
          </Box>

          {/* Selected User RBAC & Scopes */}
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {selectedUser.name} · @{selectedUser.username}
                </Typography>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  {selectedUser.email} · MFA {selectedUser.mfaEnabled ? 'Enabled' : 'Disabled'} · Account {selectedUser.active ? 'Active' : 'Suspended'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600 }}>MFA</Typography>
                  <Switch
                    size="small"
                    checked={selectedUser.mfaEnabled}
                    onChange={() => {
                      updateUser(selectedUser.id, { mfaEnabled: !selectedUser.mfaEnabled });
                      showToast(`MFA ${!selectedUser.mfaEnabled ? 'enabled' : 'disabled'} for ${selectedUser.name}`, 'info');
                    }}
                  />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <Typography variant="caption" sx={{ fontWeight: 600 }}>Active</Typography>
                  <Switch
                    size="small"
                    checked={selectedUser.active}
                    onChange={() => {
                      updateUser(selectedUser.id, { active: !selectedUser.active });
                      showToast(`${selectedUser.name} ${!selectedUser.active ? 'activated' : 'deactivated'}`, 'info');
                    }}
                  />
                </Box>
              </Box>
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mb: 2 }}>
              <TextField
                select
                size="small"
                label="Assigned Portal Role"
                value={selectedUser.role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  const matchingTemplate = roles.find((r) => r.portalRole === nextRole);
                  updateUser(selectedUser.id, {
                    role: nextRole,
                    ...(matchingTemplate ? { permissions: matchingTemplate.permissions.map((p) => ({ ...p })) } : {}),
                  });
                  showToast(`Reassigned ${selectedUser.name} to ${ROLE_LABELS[nextRole]}`, 'success');
                }}
              >
                {Object.values(UserRole).map((rv) => (
                  <MenuItem key={rv} value={rv}>
                    {ROLE_LABELS[rv]}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                size="small"
                slotProps={{ select: { multiple: true } }}
                label="Market Scope"
                value={selectedUser.assignedMarkets}
                onChange={(e) => {
                  const vals = e.target.value as unknown as MarketType[];
                  updateUser(selectedUser.id, { assignedMarkets: vals });
                }}
              >
                {(['Domestic', 'US', 'UK'] as MarketType[]).map((m) => (
                  <MenuItem key={m} value={m}>
                    {m}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                size="small"
                slotProps={{ select: { multiple: true } }}
                label="Department Scope"
                value={selectedUser.assignedDepartments}
                onChange={(e) => updateUser(selectedUser.id, { assignedDepartments: e.target.value as unknown as string[] })}
              >
                <MenuItem value="All Departments">All Departments</MenuItem>
                {departments.map((d) => (
                  <MenuItem key={d.id} value={d.name}>
                    {d.name}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                size="small"
                slotProps={{ select: { multiple: true } }}
                label="Client Scope"
                value={selectedUser.assignedClients}
                onChange={(e) => updateUser(selectedUser.id, { assignedClients: e.target.value as unknown as string[] })}
              >
                {clients.map((c) => (
                  <MenuItem key={c.id} value={c.name}>
                    {c.name}
                  </MenuItem>
                ))}
              </TextField>
            </Box>

            <Divider sx={{ my: 2 }} />

            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.25 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-muted)' }}>
                Per-User Module Permission Overrides
              </Typography>
              <Button
                size="small"
                variant="contained"
                startIcon={<SaveOutlinedIcon fontSize="small" />}
                onClick={() => {
                  updateUserPermissions(selectedUser.id, userPermDraft);
                  showToast(`Saved permission overrides for ${selectedUser.name}`, 'success');
                }}
                sx={{ whiteSpace: 'nowrap' }}
              >
                Save User Permissions
              </Button>
            </Box>

            <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                    <TableCell sx={{ fontWeight: 700 }}>Module</TableCell>
                    {PERM_KEYS.map((k) => (
                      <TableCell key={k.key} align="center" sx={{ fontWeight: 700 }}>
                        {k.label}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {userPermDraft.map((row) => (
                    <TableRow key={row.module} hover>
                      <TableCell sx={{ fontWeight: 600 }}>{row.module}</TableCell>
                      {PERM_KEYS.map((k) => (
                        <TableCell key={k.key} align="center">
                          <Checkbox
                            size="small"
                            checked={row[k.key]}
                            onChange={() => toggleUserCell(row.module, k.key)}
                          />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </Box>
      )}
      <Dialog open={createUserOpen} onClose={() => setCreateUserOpen(false)} maxWidth="xs" fullWidth>
        <form onSubmit={handleCreateUser}>
          <DialogTitle sx={{ fontWeight: 700 }}>Provision New User</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField label="Full Name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            <TextField label="Corporate Email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <TextField select label="Assigned Portal Role" value={newRole} onChange={(e) => setNewRole(e.target.value as UserRole)}>
              {Object.values(UserRole).map((rv) => (
                <MenuItem key={rv} value={rv}>{ROLE_LABELS[rv]}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Market Scope"
              value={newMarkets}
              onChange={(e) => setNewMarkets(e.target.value as unknown as MarketType[])}
            >
              {(['Domestic', 'US', 'UK'] as MarketType[]).map((m) => (
                <MenuItem key={m} value={m}>{m}</MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setCreateUserOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Create User</Button>
          </DialogActions>
        </form>
      </Dialog>
    </Paper>
  );
};

import { rbacApi } from '../../../services/apiClient';
import { useAuth } from '../../../context/AuthContext';
﻿import React, { useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Box, Button, Chip,
  Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper,
  Stack, Switch, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { DataTable, ColumnDef } from '../../../components/DataTable';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { SYSTEM_PERMISSION_MODULES } from '../../../types/permissions';
import { PermissionMatrixEntry, ROLE_LABELS, User, UserRole } from '../../../types';
import { formatMarketScopes } from '../../../utils/markets';

export const permissions = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'approve', label: 'Approve' },
  { key: 'exportData', label: 'Export' },
] as const;

export function PermissionReference() {
  const [query, setQuery] = useState('');
  const { showToast } = useToast();
  const filter = query.trim().toLowerCase();
  const matches = SYSTEM_PERMISSION_MODULES.map((module) => {
    const prefix = module.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return { module, actions: permissions.map(({ key, label }) => ({
      label, code: prefix + '.' + key,
    })).filter(({ code, label }) => [module, code, label].some((value) => value.toLowerCase().includes(filter))) };
  }).filter(({ actions }) => actions.length);

  return (
    <Stack spacing={1.5}>
      <TextField label="Filter permissions" size="small" value={query} onChange={(e) => setQuery(e.target.value)} sx={{ maxWidth: 440 }} />
      {matches.map(({ module, actions }) => (
        <Accordion key={module} disableGutters variant="outlined">
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: 700, flex: 1 }}>{module}</Typography>
            <Chip size="small" label={actions.length + ' permissions'} sx={{ mr: 1 }} />
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={0.75}>
              {actions.map(({ label, code }) => (
                <Box key={code} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="body2">{label}</Typography>
                  <Button size="small" sx={{ fontFamily: 'monospace', textTransform: 'none' }} onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(code);
                      showToast('Permission reference copied', 'success');
                    } catch {
                      showToast('Unable to copy permission reference', 'error');
                    }
                  }}>{code}</Button>
                </Box>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      ))}
      {!matches.length && <Typography color="text.secondary">No permissions match your search.</Typography>}
    </Stack>
  );
}

export function RolePermissionDetail({ roleId }: { roleId: string }) {
  const { roles, users, updateRolePermissions } = useAppState();
  const { showToast } = useToast();
  const role = roles.find(({ id }) => id === roleId);
  const [draft, setDraft] = useState<PermissionMatrixEntry[]>(() => role?.permissions ?? []);
  const [tab, setTab] = useState('permissions');
  const [audit, setAudit] = useState<Awaited<ReturnType<typeof rbacApi.roleAudit>>['entries']>([]);
  React.useEffect(() => {
    if (tab !== 'audit') return;
    let active = true;
    rbacApi.roleAudit(roleId).then(({ entries }) => {
      if (active) setAudit(entries);
    }).catch(() => { if (active) showToast('Unable to load audit history.', 'error'); });
    return () => { active = false; };
  }, [roleId, tab, showToast]);
  const { hasPermission } = useAuth();
  React.useEffect(() => setDraft(role?.permissions ?? []), [role]);
  const editable = hasPermission('User Management', 'edit') && role?.code !== 'MAIN_ADMIN';
  if (!role) return <Alert severity="warning">Role unavailable.</Alert>;

  const members = users.filter((user) => user.roleDefinitionId === role.id);
  const dirty = JSON.stringify(draft) !== JSON.stringify(role.permissions);

  async function save() {
    try {
      await updateRolePermissions(roleId, draft);
      showToast('Role permissions saved', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save role permissions.', 'error');
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 750 }}>{role.name}</Typography>
          <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>{role.code}</Typography>
          <Typography variant="body2" color="text.secondary">{role.description}</Typography>
        </Box>
        <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
          <Chip size="small" label={role.isSystem ? 'System role' : 'Custom template'} />
          <Typography variant="body2">Market scope · {formatMarketScopes(role.defaultMarkets)}</Typography>
        </Stack>
      </Box>
      <Tabs value={tab} onChange={(_, value) => setTab(value)} aria-label="Role details" sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tab value="permissions" label="Permissions" />
        <Tab value="members" label="Members" />
        <Tab value="audit" label="Audit" />
      </Tabs>
      {tab === 'permissions' && (
        <Stack spacing={1.25}>
          <Stack direction="row" sx={{ justifyContent: "flex-end", flexWrap: "wrap", gap: 1 }}>
            <Button disabled={!dirty} onClick={() => setDraft(role.permissions)}>Reset</Button>
            <Button variant="contained" disabled={!dirty || !editable} onClick={save}>Save Permissions</Button>
          </Stack>
          {draft.map((row) => (
            <Accordion key={row.module} disableGutters variant="outlined">
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography sx={{ fontWeight: 700, flex: 1 }}>{row.module}</Typography>
                <Chip size="small" sx={{ mr: 1 }} label={permissions.filter(({ key }) => row[key]).length + ' enabled'} />
              </AccordionSummary>
              <AccordionDetails>
                <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                  {permissions.map(({ key, label }) => (
                    <FormControlLabel key={key} label={label} control={<Switch size="small" disabled={!editable} checked={row[key]}
                      onChange={(_, enabled) => setDraft((rows) => rows.map((entry) => entry.module === row.module ? { ...entry, [key]: enabled } : entry))}
                    />} />
                  ))}
                </Stack>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      )}
      {tab === 'members' && (
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">Users mapped to {ROLE_LABELS[role.portalRole]}</Typography>
          {members.map((user) => <Typography key={user.id}>{user.name} · {user.email}</Typography>)}
          {!members.length && <Typography color="text.secondary">No members assigned.</Typography>}
        </Stack>
      )}
      {tab === 'audit' && (
        <Stack spacing={1}>
          {audit.map((entry) => <Box key={entry.id}><Typography>{entry.action}</Typography><Typography variant="body2" color="text.secondary">{entry.userName} · {new Date(entry.timestamp).toLocaleString()}</Typography></Box>)}
          {!audit.length && <Typography color="text.secondary">No audit entries for this role.</Typography>}
        </Stack>
      )}
    </Paper>
  );
}

export function RoleAssignments() {
  const { users, roles, assignUserRole } = useAppState();
  const { showToast } = useToast();
  const [filter, setFilter] = useState<UserRole | ''>('');
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState('');
  const [nextRole, setNextRole] = useState('');
  const selected = users.find(({ id }) => id === userId);
  const { hasPermission } = useAuth();
  const editable = hasPermission('User Management', 'edit');
  const assignable = roles.filter(({ active, code }) => active && code !== 'MAIN_ADMIN');
  const openDialog = (user?: User) => {
    setUserId(user?.id ?? '');
    setNextRole(user?.roleDefinitionId || '');
    setOpen(true);
  };

  const columns: ColumnDef<User>[] = [
    { id: 'name', label: 'User', sortable: true, sortValue: (user) => user.name,
      render: (user) => <Box><Typography sx={{ fontWeight: 650 }}>{user.name}</Typography><Typography variant="caption" color="text.secondary">{user.id} · {user.email}</Typography></Box> },
    { id: 'role', label: 'Current Role', render: (user) => <Chip size="small" label={user.roleName || ROLE_LABELS[user.role]} /> },
    { id: 'actions', label: 'Actions', align: 'right', render: (user) => <Button size="small" disabled={!editable || user.role === UserRole.MAIN_ADMIN} onClick={() => openDialog(user)}>Assign Role</Button> },
  ];

  return (
    <>
      <DataTable rows={users.filter(({ role }) => !filter || role === filter)} columns={columns} getRowId={({ id }) => id}
        searchPlaceholder="Search users by name or ID"
        searchFilter={(user, query) => [user.name, user.id, user.email].some((value) => value.toLowerCase().includes(query))}
        toolbarExtras={<Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
          <TextField select size="small" label="Role" value={filter} onChange={(e) => setFilter(e.target.value as UserRole | '')} sx={{ minWidth: 145 }}>
            <MenuItem value="">All roles</MenuItem>
            {Object.values(UserRole).map((role) => <MenuItem key={role} value={role}>{ROLE_LABELS[role]}</MenuItem>)}
          </TextField>
          <Button variant="contained" disabled={!editable} onClick={() => openDialog()}>Assign Role</Button>
        </Stack>}
      />
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <Box component="form" onSubmit={(e) => {
          e.preventDefault();
          if (!selected || !nextRole || selected.roleDefinitionId === nextRole) return;
          void assignUserRole(selected.id, nextRole).then(() => {
            showToast('Role assigned to ' + selected.name, 'success');
            setOpen(false);
          }).catch((error: unknown) => {
            showToast(error instanceof Error ? error.message : 'Unable to assign role.', 'error');
          });
        }}>
          <DialogTitle>Assign Portal Role</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
            <Typography variant="body2" color="text.secondary">The selected role takes effect immediately in portal settings.</Typography>
            <Autocomplete options={users.filter(user => user.role !== UserRole.MAIN_ADMIN)} value={selected ?? null} getOptionLabel={(user) => user.name + ' · ' + user.id}
              onChange={(_, user) => setUserId(user?.id ?? '')} renderInput={(params) => <TextField {...params} label="User" required />} />
            <TextField select label="Role" value={nextRole} onChange={(e) => setNextRole(e.target.value as UserRole)} required>
              {assignable.map((role) => <MenuItem key={role.id} value={role.id} disabled={role.id === selected?.roleDefinitionId}>{role.name}</MenuItem>)}
            </TextField>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={!selected || !nextRole || selected.roleDefinitionId === nextRole}>Assign Role</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}

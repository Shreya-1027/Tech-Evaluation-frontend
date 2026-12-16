import React, { useEffect, useState } from 'react';
import { Alert, Autocomplete, Button, Checkbox, FormControlLabel, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { rbacApi, type PermissionOverride } from '../../../services/apiClient';
import { permissions } from './AccessSettings';
import { SYSTEM_PERMISSION_MODULES } from '../../../types/permissions';

type Action = typeof permissions[number]['key'];

function inherited(module: string): PermissionOverride {
  return { module, view: null, create: null, edit: null, approve: null, exportData: null };
}

export function RbacPermissionsTab() {
  const { users, roles, updateUserPermissions } = useAppState();
  const { currentUser, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const user = users.find(item => item.id === params.get('user'));
  const role = roles.find(item => item.id === user?.roleDefinitionId);
  const [draft, setDraft] = useState<PermissionOverride[]>([]);
  const [loaded, setLoaded] = useState('');
  const [saving, setSaving] = useState(false);
  const self = currentUser?.id === user?.id;
  const editable = hasPermission('User Management', 'edit') && (role?.code !== 'MAIN_ADMIN' || self);

  useEffect(() => {
    setLoaded('');
    if (!user || !role) return;
    let active = true;
    rbacApi.overrides(user.id).then(({ overrides }) => {
      if (!active) return;
      setDraft(role.permissions.map(({ module }) => overrides.find(row => row.module === module) ??
        inherited(module)));
      setLoaded(user.id);
    }).catch(() => {
      if (active) showToast('Unable to load permission overrides.', 'error');
    });
    return () => { active = false; };
  }, [user, role, showToast]);

  const ready = Boolean(user && role && loaded === user.id);
  const disabled = !ready || !editable || saving;
  const rows = ready ? draft : SYSTEM_PERMISSION_MODULES.map(inherited);
  const defaults = new Map(role?.permissions.map(entry => [entry.module, entry]));
  const allowed = (row: PermissionOverride, key: Action) =>
    row[key] ?? defaults.get(row.module)?.[key] ?? false;

  const evaluationAccess = rows.find(row => row.module === 'Evaluations');
  const missingDirectoryView = ready && evaluationAccess && allowed(evaluationAccess, 'edit') && !allowed(evaluationAccess, 'view');

  function toggle(checked: boolean, module?: string, action?: Action) {
    setDraft(previous => previous.map(row => {
      if (module && module !== row.module) return row;
      const next = { ...row };
      for (const { key } of permissions) {
        if (action && action !== key) continue;
        if (allowed(row, key) !== checked) {
          next[key] = defaults.get(row.module)?.[key] === checked ? null : checked;
        }
      }
      return next;
    }));
  }

  function allCheckbox(label: string, group: PermissionOverride[], module?: string) {
    const values = group.flatMap(row => permissions.map(({ key }) => allowed(row, key)));
    const all = values.length > 0 && values.every(Boolean);
    return <Checkbox size="small" disabled={disabled} checked={all}
      indeterminate={!all && values.some(Boolean)} slotProps={{ input: { 'aria-label': label } }}
      onChange={(_, checked) => toggle(checked, module)} />;
  }

  async function save() {
    if (!user || !editable || loaded !== user.id) return;
    const management = draft.find(row => row.module === 'User Management');
    if (self && management && (!allowed(management, 'view') || !allowed(management, 'edit'))) {
      const warning = role?.code === 'MAIN_ADMIN'
        ? 'You will lose access to edit your own permissions. Restoring Superadmin access will require database recovery. Save anyway?'
        : 'You will lose access to edit your own permissions. Another administrator may need to restore access. Save anyway?';
      if (!window.confirm(warning)) return;
    }
    setSaving(true);
    try {
      await updateUserPermissions(user.id, draft.filter(row => permissions.some(({ key }) => row[key] !== null)));
      showToast('Permission overrides saved', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save overrides.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack spacing={2}>
      <Autocomplete options={users} value={user ?? null} disabled={saving}
        getOptionLabel={item => item.name + ' (' + item.email + ')'}
        onChange={(_, value) => setParams({ tab: 'access', view: 'permissions', user: value?.id ?? '' })}
        renderInput={props => <TextField {...props} label="User" />} />
      {missingDirectoryView && (
        <Alert severity="warning">Evaluator Management requires both View and Edit in the Evaluations row. Check View to enable the directory.</Alert>
      )}
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', px: 2, py: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{ready ? role?.name : 'Permissions'}</Typography>
          <FormControlLabel control={allCheckbox('Select all permissions', rows)} label="Select all" />
        </Stack>
        <TableContainer>
          <Table size="small" aria-label="User permissions">
            <TableHead sx={{ bgcolor: 'action.hover' }}>
              <TableRow>
                <TableCell>Module</TableCell>
                {permissions.map(({ key, label }) => <TableCell key={key} align="center">{label}</TableCell>)}
                <TableCell align="center">All</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.module} hover>
                  <TableCell component="th" scope="row" sx={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{row.module}</TableCell>
                  {permissions.map(({ key, label }) => (
                    <TableCell key={key} align="center" padding="none">
                      <Checkbox size="small" disabled={disabled} checked={allowed(row, key)}
                        slotProps={{ input: { 'aria-label': row.module + ' ' + label } }}
                        onChange={(_, checked) => toggle(checked, row.module, key)} />
                    </TableCell>
                  ))}
                  <TableCell align="center" padding="none">
                    {allCheckbox('All permissions for ' + row.module, [row], row.module)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, p: 2 }}>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 200 }}>
            {!user ? 'Select a user to view their permissions.' : !ready ? 'Permissions unavailable until loaded.'
              : !editable ? 'These permissions are read-only.'
              : 'Checked permissions are allowed. Reset to role clears all individual overrides when saved.'}
          </Typography>
          <Button disabled={disabled} onClick={() => setDraft(rows.map(row => inherited(row.module)))}>Reset to role</Button>
          <Button disabled={disabled} variant="contained" onClick={save}>Save Overrides</Button>
        </Stack>
      </Paper>
    </Stack>
  );
}

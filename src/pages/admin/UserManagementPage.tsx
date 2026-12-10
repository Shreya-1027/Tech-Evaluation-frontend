import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  MenuItem,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { MarketType, PermissionMatrixEntry, ROLE_LABELS, User, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';

export const UserManagementPage: React.FC = () => {
  const { users, departments, clients, auditLogs, addUser, updateUser, updateUserPermissions } = useAppState();
  const { showToast } = useToast();

  const [roleFilter, setRoleFilter] = useState('All');

  // Add / Edit User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.RECRUITER);
  const [phone, setPhone] = useState('');
  const [assignedDepts, setAssignedDepts] = useState<string[]>(['Backend Engineering']);
  const [assignedClients, setAssignedClients] = useState<string[]>(['Veridian Financial']);
  const [assignedMarkets, setAssignedMarkets] = useState<MarketType[]>(['Domestic']);

  // Permission Matrix Modal
  const [permTarget, setPermTarget] = useState<User | null>(null);
  const [permDraft, setPermDraft] = useState<PermissionMatrixEntry[]>([]);

  // User Activity Drawer
  const [activityTarget, setActivityTarget] = useState<User | null>(null);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => (roleFilter === 'All' ? true : u.role === roleFilter));
  }, [users, roleFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setName('');
    setEmail('');
    setUsername('');
    setRole(UserRole.RECRUITER);
    setPhone('+91 98000 12345');
    setAssignedDepts(['Backend Engineering']);
    setAssignedClients(['Veridian Financial']);
    setAssignedMarkets(['Domestic']);
    setUserModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setName(u.name);
    setEmail(u.email);
    setUsername(u.username);
    setRole(u.role);
    setPhone(u.phone);
    setAssignedDepts(u.assignedDepartments);
    setAssignedClients(u.assignedClients);
    setAssignedMarkets(u.assignedMarkets);
    setUserModalOpen(true);
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      showToast('Enter valid name and corporate email', 'error');
      return;
    }
    const initials = name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    if (editingUser) {
      updateUser(editingUser.id, {
        name: name.trim(),
        email: email.trim(),
        role,
        phone,
        assignedDepartments: assignedDepts,
        assignedClients,
        assignedMarkets,
      });
      showToast(`Updated user ${name}`, 'success');
    } else {
      addUser({
        name: name.trim(),
        email: email.trim(),
        username: username.trim() || email.split('@')[0],
        role,
        active: true,
        avatarInitials: initials,
        phone,
        timezone: assignedMarkets.includes('US')
          ? 'America/New_York'
          : assignedMarkets.includes('UK')
          ? 'Europe/London'
          : 'Asia/Kolkata',
        assignedDepartments: assignedDepts,
        assignedTeams: ['Core Team'],
        assignedClients,
        assignedMarkets,
        mfaEnabled: role === UserRole.MAIN_ADMIN || role === UserRole.FINANCE_AUDITOR,
        permissions: users[0].permissions.map((p) => ({ ...p })),
      });
      showToast(`Created user ${name}`, 'success');
    }
    setUserModalOpen(false);
  };

  const openPermMatrix = (u: User) => {
    setPermTarget(u);
    setPermDraft(u.permissions.map((p) => ({ ...p })));
  };

  const togglePermCell = (moduleName: string, key: keyof Omit<PermissionMatrixEntry, 'module'>) => {
    setPermDraft((prev) =>
      prev.map((row) => (row.module === moduleName ? { ...row, [key]: !row[key] } : row))
    );
  };

  const columns: ColumnDef<User>[] = [
    {
      id: 'id',
      label: 'User ID',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'User',
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.email} · @{r.username}</Typography>
        </Box>
      ),
    },
    {
      id: 'role',
      label: 'Role',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{ROLE_LABELS[r.role]}</Typography>,
    },
    {
      id: 'scope',
      label: 'Assigned Scope',
      minWidth: 200,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 600 }}>
            Markets: {r.assignedMarkets.join(', ')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            {r.assignedDepartments.slice(0, 2).join(', ')}
            {r.assignedDepartments.length > 2 ? ` +${r.assignedDepartments.length - 2}` : ''}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Active',
      render: (r) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Switch
            size="small"
            checked={r.active}
            onChange={() => {
              updateUser(r.id, { active: !r.active });
              showToast(`${r.name} ${r.active ? 'deactivated' : 'activated'}`, 'info');
            }}
          />
          <StatusBadge status={r.active ? 'Approved' : 'Cancelled'} />
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: 240,
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }}>
          <Button size="small" variant="outlined" onClick={() => openEditModal(r)}>
            Edit
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<SecurityOutlinedIcon fontSize="small" />}
            onClick={() => openPermMatrix(r)}
          >
            Matrix
          </Button>
          <Button
            size="small"
            variant="text"
            startIcon={<HistoryOutlinedIcon fontSize="small" />}
            onClick={() => setActivityTarget(r)}
          >
            Activity
          </Button>
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            User & Permission Management
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage role assignments, department/client/market scope restrictions, and module permission matrices
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAddModal}>
          Add User
        </Button>
      </Box>

      <DataTable
        rows={filteredUsers}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search users by name, email, or username..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          r.username.toLowerCase().includes(q)
        }
        toolbarExtras={
          <TextField
            select
            size="small"
            label="Filter Role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            sx={{ minWidth: 210 }}
          >
            <MenuItem value="All">All 5 Portal Roles</MenuItem>
            {Object.values(UserRole).map((roleVal) => (
              <MenuItem key={roleVal} value={roleVal}>{ROLE_LABELS[roleVal]}</MenuItem>
            ))}
          </TextField>
        }
      />

      {/* Add / Edit User Dialog */}
      <Dialog open={userModalOpen} onClose={() => setUserModalOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSaveUser}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingUser ? `Edit User — ${editingUser.name}` : 'Create System User'}
          </DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Full Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <TextField label="Username" value={username} onChange={(e) => setUsername(e.target.value)} disabled={Boolean(editingUser)} />
              <TextField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Box>
            <TextField
              select
              label="Assigned Role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              disabled={Boolean(editingUser)}
            >
              {Object.values(UserRole)
                .filter((roleVal) => editingUser || roleVal !== UserRole.EVALUATOR)
                .map((roleVal) => (
                  <MenuItem key={roleVal} value={roleVal}>{ROLE_LABELS[roleVal]}</MenuItem>
                ))}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Assigned Markets"
              value={assignedMarkets}
              onChange={(e) => setAssignedMarkets(e.target.value as unknown as MarketType[])}
            >
              {(['Domestic', 'US', 'UK'] as MarketType[]).map((m) => (
                <MenuItem key={m} value={m}>{m}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Assigned Departments"
              value={assignedDepts}
              onChange={(e) => setAssignedDepts(e.target.value as unknown as string[])}
            >
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Assigned Clients"
              value={assignedClients}
              onChange={(e) => setAssignedClients(e.target.value as unknown as string[])}
            >
              {clients.map((c) => (
                <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setUserModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">{editingUser ? 'Save User' : 'Create User'}</Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Interactive Permission Matrix Dialog */}
      <Dialog open={Boolean(permTarget)} onClose={() => setPermTarget(null)} maxWidth="md" fullWidth>
        {permTarget && (
          <>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Permission Matrix — {permTarget.name} ({ROLE_LABELS[permTarget.role]})
            </DialogTitle>
            <DialogContent>
              <Paper sx={{ border: '1px solid var(--color-border)', overflow: 'hidden' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                      <TableCell sx={{ fontWeight: 700 }}>Module</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>View</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Create</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Edit</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Approve</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>Export</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {permDraft.map((row) => (
                      <TableRow key={row.module}>
                        <TableCell sx={{ fontWeight: 600 }}>{row.module}</TableCell>
                        {(['view', 'create', 'edit', 'approve', 'exportData'] as const).map((k) => (
                          <TableCell key={k} align="center">
                            <Checkbox
                              size="small"
                              checked={row[k]}
                              onChange={() => togglePermCell(row.module, k)}
                            />
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Paper>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setPermTarget(null)}>Cancel</Button>
              <Button
                variant="contained"
                onClick={() => {
                  updateUserPermissions(permTarget.id, permDraft);
                  showToast(`Updated permissions for ${permTarget.name}`, 'success');
                  setPermTarget(null);
                }}
              >
                Save Permissions
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      {/* User Activity Drawer */}
      <Drawer anchor="right" open={Boolean(activityTarget)} onClose={() => setActivityTarget(null)}>
        {activityTarget && (
          <Box sx={{ width: { xs: 320, sm: 400 }, p: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
              {activityTarget.name} — Activity
            </Typography>
            <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
              Last active: {formatDateTime(activityTarget.lastActive)}
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {auditLogs
                .filter((l) => l.userName === activityTarget.name)
                .map((l) => (
                  <Box key={l.id} sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{l.action}</Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-muted)', display: 'block' }}>{l.details}</Typography>
                    <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                      {formatDateTime(l.timestamp)}
                    </Typography>
                  </Box>
                ))}
              {auditLogs.filter((l) => l.userName === activityTarget.name).length === 0 && (
                <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                  No recent audit entries recorded for this user in the current session.
                </Typography>
              )}
            </Box>
          </Box>
        )}
      </Drawer>
    </PageTransition>
  );
};

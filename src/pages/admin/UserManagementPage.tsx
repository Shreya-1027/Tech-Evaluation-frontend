import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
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
import { MarketType, ROLE_LABELS, User, UserRole } from '../../types';
import { formatDateTime } from '../../utils/formatters';
import {
  formatMarketScopes,
  MARKET_SCOPE_OPTIONS,
  marketScopeOptionsToMarkets,
  marketScopesToOptions,
} from '../../utils/markets';

export const UserManagementPage: React.FC = () => {
  const { users, roles, teams, zones, auditLogs, addUser, updateUser } = useAppState();
  const { showToast } = useToast();

  const navigate = useNavigate();
  const { currentUser, hasPermission } = useAuth();
  const isMainAdmin = currentUser?.role === UserRole.MAIN_ADMIN;
  const editable = hasPermission('User Management', 'edit');
  const [roleFilter, setRoleFilter] = useState('All');

  // Add / Edit User Modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.RECRUITER);
  const [phone, setPhone] = useState('');
  const [userZone, setUserZone] = useState('');
  const [assignedTeams, setAssignedTeams] = useState<string[]>([]);
  const [assignedClients, setAssignedClients] = useState<string[]>([]);
  const [assignedMarkets, setAssignedMarkets] = useState<MarketType[]>(['Domestic']);


  // User Activity Drawer
  const [activityTarget, setActivityTarget] = useState<User | null>(null);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => (roleFilter === 'All' ? true : u.role === roleFilter));
  }, [users, roleFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setUserZone('');
    setName('');
    setEmail('');
    setUsername('');
    setPassword('');
    setRole(UserRole.RECRUITER);
    setPhone('+91 98000 12345');
    setAssignedTeams([]);
    setAssignedClients([]);
    setAssignedMarkets(['Domestic']);
    setUserModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setUserZone(u.timezone);
    setName(u.name);
    setEmail(u.email);
    setUsername(u.username);
    setPassword('');
    setRole(u.role);
    setPhone(u.phone);
    setAssignedTeams(u.assignedTeams);
    setAssignedClients(u.assignedClients);
    setAssignedMarkets(u.assignedMarkets);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      showToast('Enter valid name and corporate email', 'error');
      return;
    }
    if (!editingUser && password.length < 14) {
      showToast('Initial password must be at least 14 characters.', 'error');
      return;
    }
    const initials = name
      .trim()
      .split(/\s+/)
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          name: name.trim(),
          email: email.trim(),
          phone,
          timezone: userZone || editingUser.timezone,
          assignedTeams,
          assignedClients,
          assignedMarkets,
        });
        showToast(`Updated user ${name}`, 'success');
      } else {
        await addUser({
          name: name.trim(),
          email: email.trim(),
          username: username.trim() || email.split('@')[0],
          password,
          role,
          active: true,
          avatarInitials: initials,
          phone,
          timezone: userZone || (assignedMarkets.includes('US')
            ? 'America/New_York'
            : assignedMarkets.includes('UK')
            ? 'Europe/London'
            : 'Asia/Kolkata'),
          assignedDepartments: [],
          assignedTeams,
          assignedClients,
          assignedMarkets,
          mfaEnabled: false,
          permissions: [],
        });
        showToast(`Created user ${name}`, 'success');
      }
      setUserModalOpen(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save user.', 'error');
    }
  };


  const saveUserAccess = async (userId: string, patch: Partial<User>, successMessage: string) => {
    try {
      await updateUser(userId, patch);
      showToast(successMessage, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to update user access.', 'error');
    }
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
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{r.roleName || ROLE_LABELS[r.role]}</Typography>,
    },
    {
      id: 'scope',
      label: 'Assigned Scope',
      minWidth: 200,
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 600 }}>
            Markets: {formatMarketScopes(r.assignedMarkets)}
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
            Teams: {r.assignedTeams.slice(0, 2).join(', ')}
            {r.assignedTeams.length > 2 ? ` +${r.assignedTeams.length - 2}` : ''}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: isMainAdmin ? 'Status' : 'Active',
      render: (r) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Switch disabled={!editable || r.role === UserRole.MAIN_ADMIN}
            size="small"
            checked={r.active}
            onChange={() => void saveUserAccess(
              r.id,
              { active: !r.active },
              `${r.name} ${r.active ? 'deactivated' : 'activated'}`
            )}
          />
          <StatusBadge
            status={r.active ? 'Approved' : 'Cancelled'}
            label={isMainAdmin ? (r.active ? 'Active' : 'Inactive') : undefined}
          />
        </Box>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      minWidth: isMainAdmin ? 96 : 240,
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.75 }}>
          <Button size="small" variant="outlined" disabled={!editable} onClick={() => openEditModal(r)}>
            Edit
          </Button>
          {!isMainAdmin && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<SecurityOutlinedIcon fontSize="small" />}
                onClick={() => navigate('/settings?tab=access&view=permissions&user=' + encodeURIComponent(r.id))}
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
            </>
          )}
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
            {isMainAdmin
              ? 'Manage users, roles, and access by team, client, and market.'
              : 'Manage role assignments, team/client/market scope restrictions, and module permission matrices'}
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} disabled={!hasPermission('User Management', 'create')} onClick={openAddModal}>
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
            {[...new Set(roles.filter((item) => item.active).map((item) => item.portalRole))].map((roleVal) => (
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
              {!editingUser && (
                <TextField
                  label="Initial password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  helperText="Use at least 14 characters. The backend stores only the Argon2 hash."
                  inputProps={{ minLength: 14, maxLength: 1024 }}
                  required
                />
              )}
              <TextField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Box>
            <TextField
              select
              label="Portal Role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              disabled={Boolean(editingUser)}
            >
              {Object.values(UserRole).filter(value => editingUser || value !== UserRole.MAIN_ADMIN).map((roleVal) => (
                <MenuItem key={roleVal} value={roleVal}>{ROLE_LABELS[roleVal]}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Assigned Markets"
              value={marketScopesToOptions(assignedMarkets)}
              onChange={(e) => setAssignedMarkets(marketScopeOptionsToMarkets(e.target.value))}
            >
              {MARKET_SCOPE_OPTIONS.map((m) => (
                <MenuItem key={m} value={m}>{m}</MenuItem>
              ))}
            </TextField>
            <TextField select label="Time Zone" value={userZone} onChange={e => setUserZone(e.target.value)}>
              {!editingUser && <MenuItem value="">Use market default</MenuItem>}
              {userZone && !zones.some(z => z.iana === userZone) && <MenuItem value={userZone}>{userZone}</MenuItem>}
              {zones.map(z => <MenuItem key={z.iana} value={z.iana}>{z.label}</MenuItem>)}
            </TextField>
            <TextField
              select
              slotProps={{ select: { multiple: true } }}
              label="Assigned Teams"
              value={assignedTeams}
              onChange={(e) => setAssignedTeams(e.target.value as unknown as string[])}
            >
              {[...new Set([...teams, ...assignedTeams])].map((team) => (
                <MenuItem key={team} value={team}>{team}</MenuItem>
              ))}
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setUserModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">{editingUser ? 'Save User' : 'Create User'}</Button>
          </DialogActions>
        </form>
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

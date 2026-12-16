import initial from '../mock-data/directory.json';
import type { AuditLogEntry, MarketBillingConfig, RoleDefinition, WorkingShiftDto } from '../types';
import type { PermissionOverride, RbacUserDto } from './apiClient';
import { getActiveApiAccountId } from './accountDataStore';

type Member = Omit<RbacUserDto, 'permissions'> & { evaluatorId: string | null };
type App = { platform: string; custom: boolean; configured: boolean; disabled: boolean; template?: string; requiredScopes: string[] };
type Directory = {
  users: Member[];
  roles: RoleDefinition[];
  overrides: Record<string, PermissionOverride[]>;
  configs: MarketBillingConfig[];
  shifts: WorkingShiftDto[];
  auditLogs: AuditLogEntry[];
  meetingPlatforms: App[];
};

const key = 'sylvaeval_demo_directory_v1';
function load(): Directory {
  const saved = localStorage.getItem(key);
  if (saved) {
    const data = JSON.parse(saved) as Directory;
    // Keep TE Admin linked to EV-ADMIN for self-assignment when older local directories lack the link.
    const seedAdmin = (initial as { users?: Array<{ id: string; evaluatorId?: string | null }> }).users?.find((u) => u.id === 'USR-03');
    const localAdmin = data.users?.find((u) => u.id === 'USR-03');
    if (localAdmin && seedAdmin?.evaluatorId && !localAdmin.evaluatorId) {
      localAdmin.evaluatorId = seedAdmin.evaluatorId;
      try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* ignore */ }
    }
    return data;
  }
  return {
    ...structuredClone(initial) as unknown as Pick<Directory, keyof typeof initial>,
    overrides: {},
    meetingPlatforms: ['Zoom', 'Microsoft Teams', 'Google Meet'].map(platform => ({
      platform, custom: false, configured: false, disabled: false, requiredScopes: [],
    })),
  };
}

function member(data: Directory, account: Member) {
  const role = data.roles.find(r => r.id === account.roleDefinitionId);
  if (!role) throw new Error('Select an existing role.');
  const permissions = role.permissions.map(row => {
    const override = data.overrides[account.id]?.find(item => item.module === row.module);
    const result = { ...row };
    for (const action of ['view', 'create', 'edit', 'approve', 'exportData'] as const) {
      result[action] = override?.[action] ?? row[action];
    }
    return result;
  });
  return { ...account, role: role.portalRole, roleName: role.name, roleCode: role.code,
    active: account.active && role.active, permissions };
}

export function demoAccount(identifier: string) {
  const data = load();
  const account = data.users.find(u => [u.id, u.email, u.username].some(value =>
    value.toLowerCase() === identifier.trim().toLowerCase()));
  if (!account) throw new Error('Choose a demo account.');
  const user = member(data, account);
  if (!user.active) throw new Error('This account is inactive.');
  return user;
}

export function demoRoomLink(platform: string) {
  const app = load().meetingPlatforms.find(item => item.platform === platform && item.configured);
  return app?.template?.replace('{room}', crypto.randomUUID());
}

export function directoryAction(path: string, method: string, body: BodyInit | null | undefined) {
  const data = load();
  const [base, query] = path.split('?');
  const [, group, resource, id, action] = base.split('/').map(decodeURIComponent);
  const payload = JSON.parse(String(body || '{}'));
  const actor = data.users.find(u => u.id === getActiveApiAccountId());
  if (!actor) throw new Error('Sign in first.');
  const user = member(data, actor);
  const now = new Date().toISOString();
  function save(label: string, ref: string, before: unknown, after: unknown) {
    data.auditLogs.unshift({ id: crypto.randomUUID(), userName: user.name, userRole: user.role,
      action: label, module: group === 'rbac' ? 'Settings & RBAC' : 'Masters',
      timestamp: now, recordReference: ref, previousValue: JSON.stringify(before ?? null),
      updatedValue: JSON.stringify(after ?? null), details: label, ipAddress: 'Local demo' });
    localStorage.setItem(key, JSON.stringify(data));
  }

  if (resource === 'audit-logs') {
    const filters = new URLSearchParams(query);
    return { auditLogs: data.auditLogs.filter(row => {
      const date = row.timestamp.slice(0, 10);
      return (!filters.has('module') || row.module === filters.get('module'))
        && date >= (filters.get('dateFrom') || '') && date <= (filters.get('dateTo') || '9999')
        && row.userName.toLowerCase().includes((filters.get('user') || '').toLowerCase())
        && row.action.toLowerCase().includes((filters.get('activity') || '').toLowerCase());
    }) };
  }
  if (resource === 'integrations') {
    if (method === 'GET') return { meetingPlatforms: data.meetingPlatforms };
    const platform = action || payload.name;
    const app = data.meetingPlatforms.find(a => a.platform.toLowerCase() === platform.toLowerCase());
    if (method === 'POST') {
      if (!platform || app) throw new Error('Choose a unique app name.');
      const url = new URL(payload.template);
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
          !url.pathname.includes('%7Broom%7D')) throw new Error('Use an HTTPS URL with {room} in its path.');
      data.meetingPlatforms.push({ platform, custom: true, configured: true, disabled: false,
        requiredScopes: [], template: payload.template });
    } else if (app) {
      app.configured = payload.enabled;
      app.disabled = !payload.enabled;
    }
    save('Meeting app updated', platform, null, payload.enabled ?? true);
    return { ok: true };
  }
  if (resource === 'users') {
    if (action === 'overrides') {
      if (method !== 'GET') {
        const previous = data.overrides[id];
        data.overrides[id] = payload.permissions;
        save('Permissions updated', id, previous, payload.permissions);
      }
      return { overrides: data.overrides[id] || [] };
    }
    if (method === 'GET') return { users: data.users.map(item => member(data, item)) };
    const previous = data.users.find(u => u.id === id);
    const next: Member = { id: crypto.randomUUID(), active: true, mfaEnabled: false, phone: '',
      timezone: 'Asia/Kolkata', lastActive: now, assignedMarkets: [], assignedDepartments: [],
      assignedClients: [], assignedTeams: [], evaluatorId: null, ...previous,
      ...(action === 'role' ? { roleDefinitionId: payload.roleId } : payload) };
    if (previous?.roleCode === 'MAIN_ADMIN' && (!next.active || next.roleDefinitionId !== previous.roleDefinitionId))
      throw new Error('Superadmin is protected.');
    if (data.users.some(u => u.id !== next.id && (u.username === next.username || u.email === next.email)))
      throw new Error('Email or username already exists.');
    next.avatarInitials = next.name.split(/ +/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
    const { permissions, ...updated } = member(data, next);
    data.users = [updated, ...data.users.filter(u => u.id !== updated.id)];
    save(previous ? 'User updated' : 'User created', next.id, previous, updated);
    return { user: { ...updated, permissions } };
  }
  if (action === 'audit') return { entries: data.auditLogs.filter(row => row.recordReference === id) };
  const collection = resource === 'roles' ? 'roles' : resource === 'shifts' ? 'shifts' : 'configs';
  const rows = data[collection];
  const name = collection.slice(0, -1);
  if (method === 'GET') {
    if (collection === 'shifts' && !query) return { shifts: data.shifts.filter(s => s.active !== false) };
    return { [collection]: rows };
  }
  const index = rows.findIndex(row => row.id === id);
  const previous = rows[index];
  if (id && !previous) throw new Error('Record unavailable.');
  const next = { active: true, ...previous, ...payload, id: id || crypto.randomUUID() };
  if (collection === 'roles') {
    const role = data.roles[index];
    if (role?.isSystem && (method === 'DELETE' || !next.active || next.code !== role.code))
      throw new Error('System roles are protected.');
    if (method === 'DELETE' && data.users.some(u => u.roleDefinitionId === id))
      throw new Error('Reassign users before deleting this role.');
  }
  if (method === 'DELETE') rows.splice(index, 1);
  else if (previous) rows[index] = next;
  else rows.unshift(next);
  const result = method === 'DELETE' ? null : next;
  save(name + (result ? previous ? ' updated' : ' created' : ' deleted'), next.id, previous, result);
  return { ok: true, [name]: result };
}

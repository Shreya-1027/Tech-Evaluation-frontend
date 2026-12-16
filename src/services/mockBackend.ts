/**
 * Frontend-only mock API layer.
 * No network calls — data comes from src/mock-data/* and localStorage via accountDataStore.
 * This is NOT real server persistence.
 */
import workspace from '../mock-data/workspace.json';
import directory from '../mock-data/directory.json';

export const IS_FRONTEND_MOCK_LAYER = true;
export const MOCK_DEMO_PASSWORD = 'demo1234';

type DirectoryUser = (typeof directory.users)[number];
type DirectoryRole = (typeof directory.roles)[number];

const workspaceSnapshots = workspace as Record<string, unknown>;
const tokenToUserId = new Map<string, string>();

function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function cleanPath(path: string): string {
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  return withSlash.split('?')[0].replace(/\/$/, '') || '/';
}

function findUserByIdentifier(identifier: string): DirectoryUser | undefined {
  const key = identifier.trim().toLowerCase();
  return directory.users.find(
    (user) => user.username.toLowerCase() === key || user.email.toLowerCase() === key
  );
}

function findUserById(userId: string): DirectoryUser | undefined {
  return directory.users.find((user) => user.id === userId);
}

function findUserByToken(token: string | null): DirectoryUser | undefined {
  if (!token) return undefined;
  const userId = tokenToUserId.get(token) || (token.startsWith('mock-token-') ? token.slice('mock-token-'.length) : '');
  return userId ? findUserById(userId) : undefined;
}

function roleForUser(user: DirectoryUser): DirectoryRole | undefined {
  return directory.roles.find(
    (role) => role.id === user.roleDefinitionId || role.code === user.roleCode || role.code === user.role
  );
}

function toSessionUser(user: DirectoryUser) {
  const role = roleForUser(user);
  return {
    ...user,
    permissions: role?.permissions ?? [],
    lastActive: user.lastActive || new Date().toISOString(),
  };
}

function collectionFromWorkspace(family: string): Array<Record<string, unknown>> {
  const snapshot = workspaceSnapshots[`/${family}`] as Record<string, unknown> | undefined;
  const key = family === 'feedback' ? 'feedback' : family;
  const rows = snapshot?.[key];
  return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
}

function findInCollection(family: string, id: string): Record<string, unknown> | undefined {
  const rows = collectionFromWorkspace(family);
  return rows.find(
    (row) =>
      String(row.id || '') === id ||
      String(row.interviewId || row.interview_id || '') === id
  );
}

function buildReportsDashboard() {
  const interviews = collectionFromWorkspace('interviews');
  const candidates = collectionFromWorkspace('candidates');
  const feedback = collectionFromWorkspace('feedback');
  const completed = interviews.filter((item) => String(item.status || '') === 'Completed').length;
  return {
    totals: {
      candidates: candidates.length,
      interviews: interviews.length,
      completed,
      feedback: feedback.length,
    },
    byStatus: interviews.reduce<Record<string, number>>((acc, item) => {
      const status = String(item.status || 'Unknown');
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {}),
    recentInterviews: interviews.slice(0, 12),
    recentFeedback: feedback.slice(0, 12),
    charts: {
      weeklyVolume: [
        { label: 'Mon', value: 4 },
        { label: 'Tue', value: 6 },
        { label: 'Wed', value: 5 },
        { label: 'Thu', value: 7 },
        { label: 'Fri', value: 3 },
      ],
    },
  };
}

function buildDailyWorkload(path: string) {
  const params = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');
  const day = params.get('day') || new Date().toISOString().slice(0, 10);
  const interviews = collectionFromWorkspace('interviews').filter((item) => {
    const start = String(item.scheduledStart || '');
    return start.startsWith(day);
  });
  return {
    day,
    totals: { interviews: interviews.length, evaluators: new Set(interviews.map((i) => i.evaluatorId).filter(Boolean)).size },
    rows: interviews,
  };
}

function buildAssignmentHistory() {
  const interviews = collectionFromWorkspace('interviews')
    .filter((item) => item.evaluatorId && item.scheduledStart)
    .map((item) => ({
      id: `AH-${item.id}`,
      interviewId: item.id,
      candidateName: item.candidateName,
      evaluatorId: item.evaluatorId,
      evaluatorName: item.evaluatorName,
      scheduledStart: item.scheduledStart,
      status: item.status,
      assignedAt: item.requestedAt || item.scheduledStart,
    }));
  return { history: interviews, assignments: interviews };
}

function resolveGet(path: string): unknown {
  const full = path.startsWith('/') ? path : `/${path}`;
  const base = cleanPath(full);
  const segments = base.split('/').filter(Boolean).map(decodeURIComponent);

  if (workspaceSnapshots[base] !== undefined) return clone(workspaceSnapshots[base]);
  if (workspaceSnapshots[full] !== undefined) return clone(workspaceSnapshots[full]);

  if (base === '/rbac/roles') return { roles: clone(directory.roles) };
  if (base === '/rbac/users') return { users: clone(directory.users) };
  if (base.startsWith('/rbac/roles/') && segments[2] === 'audit') {
    return {
      entries: (directory.auditLogs || []).slice(0, 20).map((entry, index) => ({
        id: String((entry as { id?: string }).id || `AUDIT-${index}`),
        userName: String((entry as { userName?: string }).userName || 'System'),
        action: String((entry as { action?: string }).action || 'Updated role'),
        timestamp: String((entry as { timestamp?: string }).timestamp || new Date().toISOString()),
      })),
    };
  }
  if (base.startsWith('/rbac/users/') && segments[3] === 'overrides') {
    return { overrides: [] };
  }

  if (base === '/admin/market-configs') return { configs: clone(directory.configs || []) };
  if (base.startsWith('/admin/audit-logs')) return { auditLogs: clone(directory.auditLogs || []) };
  if (base === '/evaluators/shifts' || base.startsWith('/evaluators/shifts?')) {
    return { shifts: clone(directory.shifts || []) };
  }
  if (base === '/evaluators/switch-history/list') return { history: [] };
  if (base === '/interviews/swap-requests') return { swapRequests: [] };
  if (base === '/interviews/assignment-history') return buildAssignmentHistory();
  if (base.startsWith('/interviews/daily-workload')) return buildDailyWorkload(full);
  if (base.startsWith('/reports/dashboard')) return buildReportsDashboard();
  if (base === '/reports/forwardable') return { reports: [] };
  if (base === '/admin/integrations/status') {
    return {
      zoom: { configured: false, status: 'Mock — not connected' },
      teams: { configured: false, status: 'Mock — not connected' },
      googleMeet: { configured: false, status: 'Mock — not connected' },
      mode: 'frontend-mock',
    };
  }
  if (base.startsWith('/feedback/sheets/') && segments[3] === 'history') {
    return { versions: [], actions: [] };
  }
  if (base.startsWith('/matching/recommendations/')) {
    const candidateId = segments[2];
    const candidate = findInCollection('candidates', candidateId) || { id: candidateId };
    const evaluators = collectionFromWorkspace('evaluators');
    const weights = (workspaceSnapshots['/matching/weights'] || {
      skillWeight: 40,
      experienceWeight: 25,
      preferenceWeight: 20,
      availabilityWeight: 15,
      bufferMinutes: 15,
    }) as Record<string, number>;
    const recommendations = evaluators.slice(0, 8).map((evaluator, index) => ({
      evaluatorId: evaluator.id,
      evaluatorName: evaluator.name,
      score: Math.max(55, 96 - index * 4),
      available: evaluator.availabilityStatus !== 'Unavailable',
      reasons: ['Skill overlap (mock)', 'Availability fit (mock)'],
      skillMatch: Math.max(50, 95 - index * 5),
      experienceMatch: Math.max(50, 90 - index * 3),
      preferenceMatch: Math.max(40, 88 - index * 4),
      availabilityMatch: Math.max(40, 92 - index * 6),
      ...evaluator,
    }));
    return {
      candidate,
      weights: {
        skillWeight: weights.skillWeight,
        experienceWeight: weights.experienceWeight,
        preferenceWeight: weights.preferenceWeight,
        availabilityWeight: weights.availabilityWeight,
      },
      bufferMinutes: weights.bufferMinutes || 15,
      recommendations,
    };
  }

  // Detail resources derived from collections
  if (segments.length === 2) {
    const [family, id] = segments;
    if (['candidates', 'evaluators', 'interviews', 'clients', 'feedback', 'transcripts', 'reports'].includes(family)) {
      const entity = findInCollection(family, id);
      if (entity) {
        const key =
          family === 'candidates'
            ? 'candidate'
            : family === 'evaluators'
              ? 'evaluator'
              : family === 'interviews'
                ? 'interview'
                : family === 'clients'
                  ? 'client'
                  : family === 'transcripts'
                    ? 'transcript'
                    : family === 'reports'
                      ? 'report'
                      : 'feedback';
        return { [key]: clone(entity) };
      }
    }
  }

  if (segments[0] === 'transcripts' && segments[1]) {
    const entity = findInCollection('transcripts', segments[1]);
    if (entity) return { transcript: clone(entity) };
    return {
      transcript: {
        id: segments[1],
        interview_id: segments[1],
        status: 'Not Started',
        questions: [],
        rawUtterances: [],
        summary_notes: '',
      },
    };
  }

  // Safe empty defaults for unseeded GETs so the UI can still render.
  if (base.includes('/history')) return { versions: [], actions: [], history: [], entries: [] };
  if (base.endsWith('/list')) return { items: [], sheets: [], history: [] };
  return {};
}

function mockError(message: string, status = 400): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Mock-Data': 'true' },
  });
}

function mockJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Mock-Data': 'true' },
  });
}

export async function mockHandleRequest(
  path: string,
  init: RequestInit = {},
  token: string | null = null
): Promise<Response> {
  // Tiny delay so spinners still feel natural without a server.
  await new Promise((resolve) => setTimeout(resolve, 35));

  const method = (init.method || 'GET').toUpperCase();
  const base = cleanPath(path);
  const body =
    typeof init.body === 'string'
      ? (() => {
          try {
            return JSON.parse(init.body) as Record<string, unknown>;
          } catch {
            return {} as Record<string, unknown>;
          }
        })()
      : {};

  if (base === '/auth/login' && method === 'POST') {
    const identifier = String(body.identifier || body.email || body.username || '');
    const password = String(body.password || '');
    if (!identifier || !password) return mockError('Please enter both your email/username and password.');
    if (password !== MOCK_DEMO_PASSWORD) return mockError('Invalid email/username or password.');
    const user = findUserByIdentifier(identifier);
    if (!user || user.active === false) return mockError('Invalid email/username or password.');
    const sessionToken = `mock-token-${user.id}`;
    tokenToUserId.set(sessionToken, user.id);
    return mockJson({
      user: toSessionUser(user),
      token: sessionToken,
      requiresMfa: false,
      mode: 'frontend-mock',
    });
  }

  if (base === '/auth/logout' && method === 'POST') {
    if (token) tokenToUserId.delete(token);
    return mockJson({ ok: true, mode: 'frontend-mock' });
  }

  if (base === '/auth/me') {
    const user = findUserByToken(token);
    if (!user) return mockError('Session expired. Please sign in again.', 401);
    return mockJson({ user: toSessionUser(user), mode: 'frontend-mock' });
  }

  if (base.endsWith('/resume') && method === 'GET') {
    const id = decodeURIComponent(base.split('/')[2] || '');
    const candidate = findInCollection('candidates', id);
    const text =
      (candidate && typeof candidate.resumeText === 'string' && candidate.resumeText) ||
      `Mock resume for ${String(candidate?.name || id)}\n\nThis PDF/DOCX is not stored on a server. Frontend-only demo.`;
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="${String(candidate?.resumeName || 'mock-resume.txt')}"`,
        'X-Mock-Data': 'true',
      },
    });
  }

  if (method === 'GET') {
    return mockJson(resolveGet(path));
  }

  // Non-GET without an active accountDataStore session: acknowledge so auth-less calls don't crash.
  return mockJson({ ok: true, mode: 'frontend-mock', mocked: true, path: base, method });
}

import {
  AppNotification,
  AuditLogEntry,
  BillingStatus,
  CalendarEventDto,
  CandidateDto,
  ClientDto,
  EvaluatorAssignmentHistoryDto,
  EvaluatorCurrentAssignmentDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
  JobRecord,
  MarketBillingConfig,
  MeetingPlatformType,
  PaymentStatus,
  PermissionMatrixEntry,
  RoleDefinition,
  ReportRecord,
  RecruiterAvailabilityDto,
  SchedulingConfigDto,
  TranscriptBundleDto,
  User,
  WorkingShiftDto,
} from '../types';
import {
  getRememberedApiAccountId,
  getAccountSnapshot,
  getActiveApiAccountName,
  getLocalMatchingRecommendations,
  getActiveApiAccountId,
  resetAccountDemoData,
  saveAccountSnapshot,
  getPersistedSwapRequests,
  saveLocalApiMutation,
  validateAccountAssignment,
} from './accountDataStore';

export { resetAccountDemoData };
import { IS_FRONTEND_MOCK_LAYER, mockHandleRequest } from './mockBackend';
import { demoAccount, demoRoomLink, directoryAction } from './demoDirectory';
import { getUserWithSavedProfile, saveUserProfile } from './profileStorage';
import * as XLSX from 'xlsx';

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL;
const useFrontendMockLayer = IS_FRONTEND_MOCK_LAYER && !configuredApiBaseUrl;

export const API_CONFIG = {
  baseUrl: configuredApiBaseUrl || '/api/v1',
  timeoutMs: 15000,
  withCredentials: !useFrontendMockLayer,
  mock: useFrontendMockLayer,
};

const TOKEN_STORAGE_KEY = 'sylvaeval_api_token';
const REFRESH_STORAGE_KEY = 'sylvaeval_api_refresh';
const ACCOUNT_TOKEN_PREFIX = 'sylvaeval_api_token_account_';
const ACCOUNT_REFRESH_PREFIX = 'sylvaeval_api_refresh_account_';
const LEGACY_TOKEN_STORAGE_KEY = 'sylvaeval_demo_id';
const LEGACY_ACCOUNT_TOKEN_PREFIX = 'sylvaeval_demo_id_account_';

function accountTokenKey(accountId: string): string {
  return `${ACCOUNT_TOKEN_PREFIX}${encodeURIComponent(accountId)}`;
}

function legacyAccountTokenKey(accountId: string): string {
  return `${LEGACY_ACCOUNT_TOKEN_PREFIX}${encodeURIComponent(accountId)}`;
}

export function getStoredToken(): string | null {
  try {
    const tabToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (tabToken) return tabToken;
    const legacyTabToken = sessionStorage.getItem(LEGACY_TOKEN_STORAGE_KEY);
    if (legacyTabToken) return legacyTabToken;
    const accountId = getRememberedApiAccountId();
    if (accountId) {
      const rememberedToken = localStorage.getItem(accountTokenKey(accountId))
        || localStorage.getItem(legacyAccountTokenKey(accountId));
      if (rememberedToken) return rememberedToken;
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function accountRefreshKey(accountId: string): string {
  return `${ACCOUNT_REFRESH_PREFIX}${encodeURIComponent(accountId)}`;
}

export function getStoredRefreshToken(): string | null {
  try {
    const tabToken = sessionStorage.getItem(REFRESH_STORAGE_KEY);
    if (tabToken) return tabToken;
    const accountId = getRememberedApiAccountId();
    if (accountId) {
      const remembered = localStorage.getItem(accountRefreshKey(accountId));
      if (remembered) return remembered;
    }
    return localStorage.getItem(REFRESH_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, keepSignedIn = true, accountId?: string | null): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      if (accountId && keepSignedIn) localStorage.setItem(accountTokenKey(accountId), token);
      else if (accountId) {
        localStorage.removeItem(accountTokenKey(accountId));
        localStorage.removeItem(legacyAccountTokenKey(accountId));
      }
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(REFRESH_STORAGE_KEY);
      localStorage.removeItem(REFRESH_STORAGE_KEY);
      if (accountId) {
        localStorage.removeItem(accountTokenKey(accountId));
        localStorage.removeItem(legacyAccountTokenKey(accountId));
        localStorage.removeItem(accountRefreshKey(accountId));
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function setStoredRefreshToken(token: string | null, keepSignedIn = true, accountId?: string | null): void {
  try {
    localStorage.removeItem(REFRESH_STORAGE_KEY);
    if (token) {
      sessionStorage.setItem(REFRESH_STORAGE_KEY, token);
      if (accountId && keepSignedIn) localStorage.setItem(accountRefreshKey(accountId), token);
      else if (accountId) localStorage.removeItem(accountRefreshKey(accountId));
    } else {
      sessionStorage.removeItem(REFRESH_STORAGE_KEY);
      if (accountId) localStorage.removeItem(accountRefreshKey(accountId));
    }
  } catch {
    // ignore storage errors
  }
}

function isRememberedSession(accountId: string | null): boolean {
  if (!accountId) return false;
  try {
    return Boolean(localStorage.getItem(accountTokenKey(accountId)));
  } catch {
    return false;
  }
}

type TokenPair = { token: string; refreshToken?: string; user: SessionUserDto };
let refreshInFlight: Promise<TokenPair | null> | null = null;

async function refreshSession(): Promise<TokenPair | null> {
  const refreshToken = getStoredRefreshToken();
  if (!refreshToken || API_CONFIG.mock) return null;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${API_CONFIG.baseUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: API_CONFIG.withCredentials ? 'include' : 'same-origin',
          body: JSON.stringify({ refreshToken }),
        });
        if (!response.ok) return null;
        const pair = await response.json() as TokenPair;
        if (!pair.token) return null;
        const accountId = pair.user?.id || getActiveApiAccountId() || getRememberedApiAccountId();
        const keepSignedIn = isRememberedSession(accountId);
        setStoredToken(pair.token, keepSignedIn, accountId);
        if (pair.refreshToken) setStoredRefreshToken(pair.refreshToken, keepSignedIn, accountId);
        window.dispatchEvent(new CustomEvent('auth-session-refreshed', { detail: pair.user }));
        return pair;
      } catch {
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  if (API_CONFIG.mock) {
    const response = await mockHandleRequest(path, init, getStoredToken());
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const body = await response.json() as { error?: string };
        if (body.error) message = body.error;
      } catch { /* ignore non-JSON errors */ }
      throw new Error(message);
    }
    return response;
  }

  const send = async (overrideToken?: string): Promise<Response> => {
    const token = overrideToken ?? getStoredToken();
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json');
    if (token && (overrideToken || !headers.has('Authorization'))) headers.set('Authorization', `Bearer ${token}`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);
    try {
      return await fetch(`${API_CONFIG.baseUrl}${path}`, {
        ...init,
        headers,
        credentials: API_CONFIG.withCredentials ? 'include' : 'same-origin',
        signal: init.signal || controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };
  let response = await send();
  if (response.status === 401 && !path.startsWith('/auth/')) {
    const pair = await refreshSession();
    if (pair) {
      response = await send(pair.token);
    } else {
      const accountId = getActiveApiAccountId() || getRememberedApiAccountId();
      setStoredToken(null, true, accountId);
      setStoredRefreshToken(null, true, accountId);
      window.dispatchEvent(new Event('auth-session-expired'));
    }
  }
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json() as { error?: string };
      if (body.error) message = body.error;
    } catch { /* ignore non-JSON errors */ }
    throw new Error(message);
  }
  return response;
}

export async function encodeSheetImages(
  images: Array<{ name: string; type: string; file?: File; dataBase64?: string }>
): Promise<Array<{ name: string; type: string; dataBase64?: string }>> {
  return Promise.all(images.map(async (image) => {
    if (image.dataBase64) return { name: image.name, type: image.type || 'image/png', dataBase64: image.dataBase64 };
    if (!image.file) return { name: image.name, type: image.type || 'image/png' };
    const buffer = await image.file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    bytes.forEach((value) => { binary += String.fromCharCode(value); });
    return { name: image.name, type: image.type || image.file.type || 'image/png', dataBase64: btoa(binary) };
  }));
}

export async function downloadAuthorized(path: string): Promise<Blob> {
  const response = await apiRequest(path);
  return response.blob();
}

function isDemoSession(accountId: string | null): boolean {
  if (!API_CONFIG.mock || !accountId) return false;
  const token = getStoredToken();
  if (!token) return false;
  // demo1234 login stores token === user id
  if (token === accountId) return true;
  // mockBackend login stores mock-token-<userId>
  if (token.startsWith('mock-token-') && token.slice('mock-token-'.length) === accountId) return true;
  return false;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const accountId = getActiveApiAccountId();
  const isAuthenticationRequest = path.startsWith('/auth/');
  const isAvailabilityRequest = method === 'GET' && path.split('?')[0] === '/evaluators/availability';

  // Explicitly configured backend sessions use HTTP for every operation. The frontend mock
  // layer remains isolated from account-local demo snapshots and mutations.
  if (!API_CONFIG.mock || isAuthenticationRequest || isAvailabilityRequest || !isDemoSession(accountId)) {
    const response = await apiRequest(path, init);
    let data = await response.json() as T;
    return data;
  }

  if (!accountId) throw new Error('Choose a demo account first.');
  if (/^\/(rbac\/|admin\/(market-configs|audit-logs|integrations)|evaluators\/shifts)/.test(path)) {
    return directoryAction(path, method, init.body) as T;
  }

  if (path.startsWith('/matching/recommendations/')) {
    const localRecommendations = getLocalMatchingRecommendations(path);
    if (localRecommendations !== undefined) return localRecommendations as T;
  }

  // Persisted switching requests (approve/reject must stick across Evaluation Request + Workload).
  if (method === 'GET' && path.split('?')[0] === '/interviews/swap-requests') {
    return getPersistedSwapRequests() as T;
  }

  // Derived views must rebuild from live account collections (never a stale first-load snapshot).
  if (
    method === 'GET' &&
    (path.startsWith('/interviews/daily-workload') ||
      path.split('?')[0] === '/calendar' ||
      path.split('?')[0] === '/interviews/assignment-history')
  ) {
    const response = await apiRequest(path, init);
    return (await response.json()) as T;
  }

  if (method === 'GET') {
    const saved = getAccountSnapshot<T>(path);
    if (saved !== undefined) return saved;
    let initialSnapshot = await (await apiRequest(path, init)).json() as T;
    if (path.startsWith('/admin/audit-logs') && initialSnapshot && typeof initialSnapshot === 'object') {
      const accountName = getActiveApiAccountName();
      const response = initialSnapshot as { auditLogs?: AuditLogEntry[] };
      if (accountName && Array.isArray(response.auditLogs)) {
        initialSnapshot = { ...response, auditLogs: response.auditLogs.filter((entry) => entry.userName === accountName) } as T;
      }
    }
    // Persist under the path without query so filters share one mock snapshot.
    saveAccountSnapshot(path.split('?')[0], initialSnapshot);
    return getAccountSnapshot<T>(path) ?? initialSnapshot;
  }

  // Check conflicts against this account's own copied schedule, not another login's edits.
  if (path.startsWith('/interviews/validate-slot')) {
    const payload = (() => {
      try { return JSON.parse(String(init.body || '{}')) as Record<string, unknown>; } catch { return {}; }
    })();
    const result = validateAccountAssignment(String(payload.ignoreInterviewId || ''), payload);
    return (result.valid ? result : { ...result, conflictType: 'INTERVIEW' }) as T;
  }

  if (path.endsWith('/assign')) {
    const assignment = JSON.parse(String(init.body || '{}')) as Record<string, unknown>;
    assignment.manualMeetingLink ||= demoRoomLink(String(assignment.meetingPlatform || ''));
    return saveLocalApiMutation(path, method, JSON.stringify(assignment)) as T;
  }
  return saveLocalApiMutation(path, method, init.body) as T;
}

async function getOrLoadAccountSnapshot<T>(path: string): Promise<T> {
  if (!API_CONFIG.mock || !isDemoSession(getActiveApiAccountId())) {
    return await (await apiRequest(path)).json() as T;
  }
  const saved = getAccountSnapshot<T>(path);
  if (saved !== undefined) return saved;
  const response = await (await apiRequest(path)).json() as T;
  saveAccountSnapshot(path.split('?')[0], response);
  return getAccountSnapshot<T>(path) ?? response;
}

function transcriptText(transcript: TranscriptBundleDto): string[] {
  const lines = [
    'Technical Evaluation Transcript',
    `Candidate: ${transcript.candidate_name || 'Candidate'}`,
    `Position: ${transcript.applied_position || '—'}`,
    `Evaluator: ${transcript.evaluator_name || '—'}`,
    `Status: ${transcript.status}`,
    '',
    transcript.summary_notes || '',
    '',
  ];
  for (const question of transcript.questions || []) {
    lines.push(`${question.questionNumber || ''}. ${question.questionText || ''}`);
    if (question.answer?.answerText) lines.push(`Answer: ${question.answer.answerText}`);
    lines.push('');
  }
  if (!transcript.questions?.length) {
    for (const utterance of transcript.rawUtterances || []) {
      lines.push(`${utterance.speakerName || utterance.speakerRole}: ${utterance.text}`);
    }
  }
  return lines;
}

function makePdfBlob(lines: string[]): Blob {
  const safeLines = lines.slice(0, 48).map((line) => line.replace(/[^\x20-\x7E]/g, '?').replace(/([\\()])/g, '\\$1'));
  const stream = `BT\n/F1 10 Tf\n50 750 Td\n${safeLines.map((line, index) => `${index ? '0 -14 Td\n' : ''}(${line.slice(0, 110)}) Tj\n`).join('')}ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeDocxBlob(lines: string[]): Blob {
  const encoder = new TextEncoder();
  const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', documentXml],
  ].map(([name, content]) => ({ name: encoder.encode(name), bytes: encoder.encode(content) }));
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  for (const file of files) {
    const crc = crc32(file.bytes);
    const local = new Uint8Array(30 + file.name.length + file.bytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, file.bytes.length, true); lv.setUint32(22, file.bytes.length, true);
    lv.setUint16(26, file.name.length, true); local.set(file.name, 30); local.set(file.bytes, 30 + file.name.length);
    localParts.push(local);
    const central = new Uint8Array(46 + file.name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, file.bytes.length, true); cv.setUint32(24, file.bytes.length, true); cv.setUint16(28, file.name.length, true);
    cv.setUint32(42, localOffset, true); central.set(file.name, 46); centralParts.push(central);
    localOffset += local.length;
  }
  const centralSize = centralParts.reduce((sum, item) => sum + item.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, localOffset, true);
  const blobParts = [...localParts, ...centralParts, end].map((part) => part.buffer as ArrayBuffer);
  return new Blob(blobParts, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  timestamp: string;
}

export interface CandidateFileResponse {
  blob: Blob;
  fileName: string;
  contentType: string;
}

function getContentDispositionFileName(header: string | null): string {
  if (!header) return '';
  const encodedName = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1]?.trim();
  if (encodedName) {
    try {
      return decodeURIComponent(encodedName.replace(/^"|"$/g, ''));
    } catch {
      return encodedName.replace(/^"|"$/g, '');
    }
  }
  return header.match(/filename\s*=\s*"([^"]+)"/i)?.[1]
    || header.match(/filename\s*=\s*([^;]+)/i)?.[1]?.trim() || '';
}

export async function simulateApiCall<T>(payload: T, delayMs = 120): Promise<ApiResponse<T>> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return {
    data: payload,
    status: 200,
    timestamp: new Date().toISOString(),
  };
}

export interface SessionUserDto {
  id: string;
  name: string;
  email: string;
  username: string;
  role: string;
  active: boolean;
  avatarInitials: string;
  phone: string;
  timezone: string;
  mfaEnabled: boolean;
  evaluatorId: string | null;
  lastActive?: string;
  permissions?: PermissionMatrixEntry[];
  assignedMarkets?: string[];
  assignedDepartments?: string[];
  assignedTeams?: string[];
  assignedClients?: string[];
  roleDefinitionId?: string;
  roleCode?: string;
  roleName?: string;
}

function toSessionUserDto(user: User | SessionUserDto): SessionUserDto {
  return { ...user, evaluatorId: user.evaluatorId ?? null };
}

export interface RbacUserDto extends User {
  roleDefinitionId: string;
  roleCode: string;
  roleName: string;
}

export type PermissionOverride = { module: string } & Record<'view' | 'create' | 'edit' | 'approve' | 'exportData', boolean | null>;

export const authApi = {
  login: async (identifier: string, password: string) => {
    if (API_CONFIG.mock && password === 'demo1234') {
      try {
        const user = demoAccount(identifier);
        return { user, token: user.id, refreshToken: '', requiresMfa: false };
      } catch { /* try the configured mock or server authentication */ }
    }
    const result = await apiFetch<{ user: SessionUserDto; token: string; refreshToken?: string; requiresMfa?: boolean }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ identifier, password }),
    });
    if (result.refreshToken) setStoredRefreshToken(result.refreshToken, true, result.user.id);
    return { ...result, requiresMfa: Boolean(result.requiresMfa) };
  },
  logout: async () => {
    if (API_CONFIG.mock && isDemoSession(getActiveApiAccountId())) return { ok: true };
    return apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' });
  },
  me: async (): Promise<{ user: SessionUserDto }> => {
    const token = getStoredToken();
    if (API_CONFIG.mock && isDemoSession(getRememberedApiAccountId())) {
      try { return { user: toSessionUserDto(getUserWithSavedProfile(demoAccount(token || ''))) }; }
      catch { /* use configured mock or server authentication */ }
    }
    return apiFetch<{ user: SessionUserDto }>('/auth/me');
  },
  updateMe: async (payload: { name?: string; phone?: string; timezone?: string }) => {
    if (API_CONFIG.mock && isDemoSession(getActiveApiAccountId())) {
      const { user } = await authApi.me();
      const updated = {
        ...user,
        ...payload,
        avatarInitials: (payload.name || user.name)
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0))
          .join('')
          .toUpperCase(),
      };
      const sessionUser = toSessionUserDto(updated);
      saveUserProfile(sessionUser.id, {
        name: sessionUser.name,
        phone: sessionUser.phone,
        timezone: sessionUser.timezone,
        avatarInitials: sessionUser.avatarInitials,
      });
      return { user: sessionUser };
    }
    return apiFetch<{ user: SessionUserDto }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};

export const rbacApi = {
  roleAudit: (id: string) =>
    apiFetch<{ entries: Array<{ id: string; userName: string; action: string; timestamp: string }> }>(
      `/rbac/roles/${encodeURIComponent(id)}/audit`
    ),
  roles: () => apiFetch<{ roles: RoleDefinition[] }>('/rbac/roles'),
  users: () => apiFetch<{ users: RbacUserDto[] }>('/rbac/users'),
  createUser: (user: {
    name: string;
    email: string;
    username: string;
    password: string;
    roleDefinitionId: string;
    phone?: string;
    timezone?: string;
    assignedDepartments?: string[];
    assignedTeams?: string[];
    assignedClients?: string[];
    assignedMarkets?: string[];
  }) => apiFetch<{ user: RbacUserDto }>('/rbac/users', { method: 'POST', body: JSON.stringify(user) }),
  createRole: (role: Omit<RoleDefinition, 'id'>) =>
    apiFetch<{ role: RoleDefinition }>('/rbac/roles', { method: 'POST', body: JSON.stringify(role) }),
  updateRole: (id: string, patch: Partial<RoleDefinition>) =>
    apiFetch<{ role: RoleDefinition }>(`/rbac/roles/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  setRolePermissions: (id: string, permissions: PermissionMatrixEntry[]) =>
    apiFetch<{ role: RoleDefinition }>(`/rbac/roles/${encodeURIComponent(id)}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    }),
  deleteRole: (id: string) =>
    apiFetch<{ ok: boolean }>(`/rbac/roles/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  assignRole: (userId: string, roleId: string) =>
    apiFetch<{ user: RbacUserDto }>(`/rbac/users/${encodeURIComponent(userId)}/role`, {
      method: 'PUT',
      body: JSON.stringify({ roleId }),
    }),
  overrides: (userId: string) =>
    apiFetch<{ overrides: PermissionOverride[] }>(`/rbac/users/${encodeURIComponent(userId)}/overrides`),
  setOverrides: (userId: string, permissions: PermissionOverride[]) =>
    apiFetch<{ overrides: PermissionOverride[] }>(`/rbac/users/${encodeURIComponent(userId)}/overrides`, {
      method: 'PUT',
      body: JSON.stringify({ permissions }),
    }),
  updateUser: (
    id: string,
    patch: Partial<
      Pick<
        User,
        | 'name'
        | 'email'
        | 'username'
        | 'phone'
        | 'timezone'
        | 'active'
        | 'mfaEnabled'
        | 'assignedDepartments'
        | 'assignedTeams'
        | 'assignedClients'
        | 'assignedMarkets'
      >
    >
  ) =>
    apiFetch<{ user: RbacUserDto }>(`/rbac/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
};

export const evaluatorsApi = {
  list: (filters?: { availability: string; dateFrom: string; dateTo: string }) => {
    const query = new URLSearchParams();
    if (filters) {
      if (filters.availability !== 'All') query.set('availability', filters.availability);
      if (filters.dateFrom) query.set('dateFrom', filters.dateFrom);
      if (filters.dateTo) query.set('dateTo', filters.dateTo);
    }
    const suffix = query.toString();
    return apiFetch<{ evaluators: EvaluatorProfileDto[] }>('/evaluators' + (suffix ? '?' + suffix : ''));
  },
  getMyProfile: async () => {
    if (API_CONFIG.mock && isDemoSession(getActiveApiAccountId())) {
      const { user } = await authApi.me();
      if (!user.evaluatorId) throw new Error('No evaluator profile is linked to this account.');
      return evaluatorsApi.get(user.evaluatorId);
    }
    return apiFetch<{ evaluator: EvaluatorProfileDto }>('/evaluators/me');
  },
  updateMyProfile: async (payload: {
    overallExperienceYears?: number;
    relevantExperienceYears?: number;
    expertiseLevel?: string;
    availabilityStatus?: string;
    bio?: string;
  }) => {
    if (API_CONFIG.mock && isDemoSession(getActiveApiAccountId())) {
      const { user } = await authApi.me();
      if (!user.evaluatorId) throw new Error('No evaluator profile is linked to this account.');
      return evaluatorsApi.updateProfile(user.evaluatorId, payload);
    }
    return apiFetch<{ evaluator: EvaluatorProfileDto }>('/evaluators/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
  availability: (filters?: {
    date?: string;
    fromDate?: string;
    toDate?: string;
    status?: string;
    timezone?: string;
    durationMins?: number;
    interviewId?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.date) qs.set('date', filters.date);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.fromDate) qs.set('fromDate', filters.fromDate);
    if (filters?.toDate) qs.set('toDate', filters.toDate);
    if (filters?.timezone) qs.set('timezone', filters.timezone);
    if (filters?.durationMins) qs.set('durationMins', String(filters.durationMins));
    if (filters?.interviewId) qs.set('interviewId', filters.interviewId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{
      availability: RecruiterAvailabilityDto[];
      timezone: string;
      fromDate: string;
      toDate: string;
    }>(`/evaluators/availability${suffix}`);
  },
  listShifts: (options?: { includeInactive?: boolean }) =>
    apiFetch<{ shifts: WorkingShiftDto[] }>(
      `/evaluators/shifts${options?.includeInactive ? '?includeInactive=true' : ''}`
    ),
  createShift: (payload: {
    code?: string;
    name: string;
    market?: string;
    startTime?: string;
    endTime?: string;
    workingDays?: string[];
    dayTimings?: Record<string, unknown>;
    days?: Record<string, unknown>;
    breakTimes?: Array<Record<string, unknown>>;
    breaks?: Array<Record<string, unknown>>;
    timezone?: string;
    active?: boolean;
  }) => apiFetch<{ shift: WorkingShiftDto }>('/evaluators/shifts', { method: 'POST', body: JSON.stringify(payload) }),
  updateShift: (
    shiftId: string,
    payload: {
      code?: string;
      name: string;
      market?: string;
      startTime?: string;
      endTime?: string;
      workingDays?: string[];
      dayTimings?: Record<string, unknown>;
      days?: Record<string, unknown>;
      breakTimes?: Array<Record<string, unknown>>;
      breaks?: Array<Record<string, unknown>>;
      timezone?: string;
      active?: boolean;
    }
  ) =>
    apiFetch<{ shift: WorkingShiftDto }>(`/evaluators/shifts/${encodeURIComponent(shiftId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteShift: (shiftId: string) =>
    apiFetch<{ ok: boolean }>(`/evaluators/shifts/${encodeURIComponent(shiftId)}`, {
      method: 'DELETE',
    }),
  setActive: (id: string, active: boolean) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
  get: (id: string) => apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}`),
  create: (payload: Record<string, unknown>) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>('/evaluators', { method: 'POST', body: JSON.stringify(payload) }),
  activate: (id: string, password: string) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  updateProfile: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  switchHistory: () =>
    apiFetch<{
      history: Array<{
        id: string;
        candidateId: string;
        candidateName: string;
        interviewId: string;
        appliedPosition: string;
        originalEvaluatorId: string;
        originalEvaluatorName: string;
        replacementEvaluatorId: string;
        replacementEvaluatorName: string;
        reason: string;
        switchedAt: string;
        auditDetails: string;
      }>
    }>('/evaluators/switch-history/list'),
  addSkillset: (
    id: string,
    payload: { skillName: string; category?: string; experienceYears: number; expertiseLevel: string; isPrimary?: boolean; preferenceRank?: number }
  ) =>
    apiFetch<{ evaluator: EvaluatorProfileDto; skillId: string }>(`/evaluators/${encodeURIComponent(id)}/skillsets`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSkillset: (id: string, skillId: string, payload: Record<string, unknown>) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(
      `/evaluators/${encodeURIComponent(id)}/skillsets/${encodeURIComponent(skillId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  deleteSkillset: (id: string, skillId: string) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(
      `/evaluators/${encodeURIComponent(id)}/skillsets/${encodeURIComponent(skillId)}`,
      { method: 'DELETE' }
    ),
  reorderPreferences: (id: string, orderedSkillsetIds: string[]) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}/skillsets/preferences`, {
      method: 'PUT',
      body: JSON.stringify({ orderedSkillsetIds }),
    }),
  updateWeeklyAvailability: (
    id: string,
    payload: {
      availabilityStatus?: string;
      timezone?: string;
      days?: Array<{ dayOfWeek: string; startTime: string; endTime: string; isAvailable: boolean }>;
    }
  ) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}/availability/weekly`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  addSlot: (
    id: string,
    payload: { title?: string; slotType: string; start: string; end: string; recurring?: string; timezone?: string; reason?: string }
  ) =>
    apiFetch<{ evaluator: EvaluatorProfileDto; slotId: string }>(`/evaluators/${encodeURIComponent(id)}/availability/slots`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSlot: (
    id: string,
    slotId: string,
    payload: { title?: string; slotType: string; start: string; end: string; recurring?: string; timezone?: string; reason?: string }
  ) =>
    apiFetch<{ evaluator: EvaluatorProfileDto; slotId: string }>(
      `/evaluators/${encodeURIComponent(id)}/availability/slots/${encodeURIComponent(slotId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  deleteSlot: (id: string, slotId: string) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(
      `/evaluators/${encodeURIComponent(id)}/availability/slots/${encodeURIComponent(slotId)}`,
      { method: 'DELETE' }
    ),
  setCandidateSwitchPermission: (id: string, enabled: boolean) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}/switch-permission`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    }),
  switchCandidate: (payload: {
    interviewId: string;
    replacementEvaluatorId: string;
    reason: string;
    /** When true, TE Admin reassigns immediately (no pending request / approval). */
    adminInitiated?: boolean;
  }) =>
    apiFetch<{
      ok: boolean;
      adminInitiated?: boolean;
      replacementEvaluatorId: string;
      originalEvaluatorId: string;
      interview?: InterviewDto;
    }>('/evaluators/switch-candidate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const jobsApi = {
  list: () => apiFetch<{ jobs: JobRecord[] }>('/jobs'),
  get: (id: string) => apiFetch<{ job: JobRecord }>(`/jobs/${encodeURIComponent(id)}`),
  create: (payload: Record<string, unknown>) =>
    apiFetch<{ job: JobRecord }>('/jobs', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ job: JobRecord }>(`/jobs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const candidatesApi = {
  resumeUrl: (id: string) => {
    if (API_CONFIG.mock) {
      const snapshot = getAccountSnapshot<{ candidates: Array<Record<string, unknown>> }>(`/candidates`);
      const candidate = snapshot?.candidates.find((item) => String(item.id) === id);
      if (candidate && typeof candidate.resumeBase64 === 'string' && candidate.resumeBase64) {
        return `data:application/octet-stream;base64,${candidate.resumeBase64}`;
      }
      if (candidate && typeof candidate.resumeText === 'string' && candidate.resumeText) {
        return `data:text/plain;charset=utf-8,${encodeURIComponent(candidate.resumeText)}`;
      }
    }
    return `${API_CONFIG.baseUrl.replace(/\/+$/, '')}/candidates/${encodeURIComponent(id)}/resume`;
  },
  resume: async (id: string, fallbackFileName = ''): Promise<CandidateFileResponse> => {
    if (API_CONFIG.mock) {
      const snapshot = getAccountSnapshot<{ candidates: Array<Record<string, unknown>> }>(`/candidates`);
      const candidate = snapshot?.candidates.find((item) => String(item.id) === id);
      if (candidate && typeof candidate.resumeBase64 === 'string' && candidate.resumeBase64) {
        const bytes = Uint8Array.from(atob(candidate.resumeBase64), (char) => char.charCodeAt(0));
        const fileName = String(candidate.resumeName || fallbackFileName || 'resume.bin');
        const extension = fileName.toLowerCase().split('.').pop();
        const contentType = extension === 'pdf' ? 'application/pdf'
          : extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : extension === 'doc' ? 'application/msword' : 'application/octet-stream';
        return { blob: new Blob([bytes], { type: contentType }), fileName, contentType };
      }
      if (candidate && typeof candidate.resumeText === 'string' && candidate.resumeText) {
        const fileName = String(candidate.resumeName || fallbackFileName || 'resume.txt');
        return { blob: new Blob([candidate.resumeText], { type: 'text/plain;charset=utf-8' }), fileName, contentType: 'text/plain' };
      }
    }
    const response = await apiRequest(`/candidates/${encodeURIComponent(id)}/resume`);
    const fileName = getContentDispositionFileName(response.headers.get('Content-Disposition')) || fallbackFileName || 'resume.bin';
    const responseType = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() || '';
    const extension = fileName.toLowerCase().split('.').pop();
    const contentType = responseType && responseType !== 'application/octet-stream' ? responseType
      : extension === 'pdf' ? 'application/pdf'
        : extension === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : extension === 'doc' ? 'application/msword' : responseType || 'application/octet-stream';
    const blob = await response.blob();
    return { blob: blob.type === contentType ? blob : new Blob([blob], { type: contentType }), fileName, contentType };
  },
  jdUrl: (id: string) => `${API_CONFIG.baseUrl.replace(/\/+$/, '')}/candidates/${encodeURIComponent(id)}/jd`,
  jd: async (id: string, fallbackFileName = ''): Promise<CandidateFileResponse> => {
    const response = await apiRequest(`/candidates/${encodeURIComponent(id)}/jd`);
    const fileName = getContentDispositionFileName(response.headers.get('Content-Disposition')) || fallbackFileName || 'job-description.pdf';
    const contentType = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() || 'application/pdf';
    const blob = await response.blob();
    return { blob: blob.type === contentType ? blob : new Blob([blob], { type: contentType }), fileName, contentType };
  },
  uploadJd: async (id: string, file: File): Promise<{ ok: boolean; fileName: string; mimeType: string; sizeBytes: number; uploadedAt?: string | null }> => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiRequest(`/candidates/${encodeURIComponent(id)}/jd`, {
      method: 'POST',
      body: formData,
    });
    return response.json();
  },
  list: () => apiFetch<{ candidates: CandidateDto[] }>('/candidates'),
  get: (id: string) => apiFetch<{ candidate: CandidateDto }>(`/candidates/${encodeURIComponent(id)}`),
  create: (payload: Record<string, unknown>) =>
    apiFetch<{ candidate: CandidateDto }>('/candidates', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ candidate: CandidateDto }>(`/candidates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  holdSubmission: (id: string, reason: string) =>
    apiFetch<{ candidate: CandidateDto }>(`/candidates/${encodeURIComponent(id)}/submission-hold`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  releaseSubmission: (id: string, reason?: string) =>
    apiFetch<{ candidate: CandidateDto }>(`/candidates/${encodeURIComponent(id)}/submission-release`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};

export const matchingApi = {
  getRecommendations: (
    candidateId: string,
    opts?: { startIso?: string; endIso?: string; durationMins?: number; includeUnavailable?: boolean; interviewId?: string }
  ) => {
    const qs = new URLSearchParams();
    if (opts?.startIso) qs.set('startIso', opts.startIso);
    if (opts?.endIso) qs.set('endIso', opts.endIso);
    if (opts?.durationMins) qs.set('durationMins', String(opts.durationMins));
    if (opts?.includeUnavailable) qs.set('includeUnavailable', 'true');
    if (opts?.interviewId) qs.set('interviewId', opts.interviewId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{
      candidate: Record<string, unknown>;
      weights: { skillWeight: number; experienceWeight: number; preferenceWeight: number; availabilityWeight: number };
      bufferMinutes: number;
      recommendations: EvaluatorRecommendationDto[];
    }>(`/matching/recommendations/${encodeURIComponent(candidateId)}${suffix}`);
  },
  getWeights: () =>
    apiFetch<{
      skillWeight: number;
      experienceWeight: number;
      preferenceWeight: number;
      availabilityWeight: number;
      bufferMinutes: number;
    }>('/matching/weights'),
  updateWeights: (weights: {
    skillWeight: number;
    experienceWeight: number;
    preferenceWeight: number;
    availabilityWeight: number;
  }) => apiFetch('/matching/weights', { method: 'PUT', body: JSON.stringify(weights) }),
};

export const interviewsApi = {
  create: (payload: { candidateId: string; instructions?: string; priority?: 'Standard' | 'Priority' | 'Urgent'; durationMins?: number; scheduledStart?: string; scheduledEnd?: string; evaluatorId?: string; availabilityReference?: string; timezone?: string; meetingLink?: string }) =>
    apiFetch<{ interview: InterviewDto }>('/interviews', { method: 'POST', body: JSON.stringify(payload) }),
  list: (filters?: { platform?: string; status?: string; clientId?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.platform) qs.set('platform', filters.platform);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.clientId) qs.set('clientId', filters.clientId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ interviews: InterviewDto[] }>(`/interviews${suffix}`);
  },
  assignmentHistory: () =>
    apiFetch<{
      currentAssignments: EvaluatorCurrentAssignmentDto[];
      history: EvaluatorAssignmentHistoryDto[];
    }>('/interviews/assignment-history'),
  dailyWorkload: (filters?: {
    range?: string;
    date?: string;
    dateFrom?: string;
    dateTo?: string;
    timezone?: string;
    evaluatorId?: string;
    status?: string;
    clientId?: string;
    jobId?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.range) qs.set('range', filters.range);
    if (filters?.date) qs.set('date', filters.date);
    if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
    if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
    if (filters?.timezone) qs.set('timezone', filters.timezone);
    if (filters?.evaluatorId) qs.set('evaluatorId', filters.evaluatorId);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.clientId) qs.set('clientId', filters.clientId);
    if (filters?.jobId) qs.set('jobId', filters.jobId);
    if (filters?.search) qs.set('search', filters.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{
      timezone: string;
      rangeLabel: string;
      dateFrom: string;
      dateTo: string;
      dayStartIso: string;
      dayEndIso: string;
      summary: {
        totalActiveEvaluators: number;
        candidatesScheduledToday: number;
        interviewsCompletedToday: number;
        interviewsPendingToday: number;
        unassignedCandidates: number;
        evaluatorsAtCapacity: number;
      };
      evaluators: Array<{
        evaluatorId: string;
        evaluatorName: string;
        employeeId: string;
        timezone: string;
        availabilityStatus: string;
        workloadStatus?: string;
        availableSlots?: number;
        maxInterviewsPerDay: number;
        maxWeeklyLoad: number;
        currentLoad: number;
        primarySkills: string[];
        totalAssignedCandidates: number;
        assignedNotScheduled: number;
        scheduledToday: number;
        completedToday: number;
        pendingToday: number;
        inProgressToday: number;
        upcomingInterviews: number;
        remainingCapacity: number;
        atCapacity: boolean;
        schedule: Array<{
          interviewId: string;
          candidateId: string;
          candidateName: string;
          clientId: string;
          clientName: string;
          appliedPosition: string;
          requiredExperienceYears: number;
          interviewStatus: string;
          scheduledStart: string | null;
          scheduledEnd: string | null;
          durationMins: number;
          timezone: string;
          completionOutcome: string | null;
          candidateDecision: string | null;
          assignmentDate: string | null;
          localDate: string;
        }>;
      }>;
    }>(`/interviews/daily-workload${suffix}`);
  },
  get: (id: string) => apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(id)}`),
  validateSlot: (payload: {
    evaluatorId: string;
    startIso: string;
    endIso: string;
    ignoreInterviewId?: string;
    allowUnavailableOverride?: boolean;
  }) =>
    apiFetch<{ valid: boolean; conflictType?: string; reason?: string }>('/interviews/validate-slot', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  assignAndSchedule: (
    interviewId: string,
    payload: {
      evaluatorId: string;
      startIso: string;
      endIso: string;
      timezone: string;
      meetingPlatform?: MeetingPlatformType;
      manualMeetingLink?: string;
      isManualOverride?: boolean;
      overrideReason?: string;
      recommendationScore?: number;
      allowUnavailableOverride?: boolean;
      skipWorkingHoursCheck?: boolean;
    }
  ) =>
    apiFetch<{ interview: InterviewDto; meetingIntegration?: Record<string, unknown> }>(
      `/interviews/${encodeURIComponent(interviewId)}/assign`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  saveManualMeetingLink: (interviewId: string, meetingLink: string, meetingPlatform: MeetingPlatformType) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/meeting-link`, {
      method: 'PUT',
      body: JSON.stringify({ meetingLink, meetingPlatform }),
    }),
  start: (interviewId: string) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/start`, { method: 'POST' }),
  complete: (
    interviewId: string,
    payload: {
      notes?: string;
      finalizeTranscript?: boolean;
      completionOutcome?: 'Completed Successfully' | 'Incomplete';
      candidateDecision?: 'Selected' | 'Rejected';
      incompleteReason?: string;
      rejectionRemarks?: string;
    }
  ) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  /** TE Admin My Evaluations — submit mandatory rejection remarks (Rejected path). */
  submitRejectionRemarks: (interviewId: string, rejectionRemarks: string) =>
    apiFetch<{ interview: InterviewDto }>(
      `/interviews/${encodeURIComponent(interviewId)}/rejection-remarks`,
      { method: 'POST', body: JSON.stringify({ rejectionRemarks }) }
    ),
  /** TE Admin — push own sheet/feedback into Evaluation Review & Approval. */
  sendAdminToReview: (interviewId: string) =>
    apiFetch<{ interview: InterviewDto; sheetIds: string[]; feedbackIds: string[] }>(
      `/interviews/${encodeURIComponent(interviewId)}/admin-send-review`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  /** TE Admin My Evaluations — forward Selected sheet or Rejected remarks to Recruiter. */
  forwardAdminToRecruiter: (interviewId: string) =>
    apiFetch<{
      interview: InterviewDto;
      sheetIds: string[];
      feedbackIds: string[];
      forwardedBy: string;
      forwardedAt: string;
    }>(`/interviews/${encodeURIComponent(interviewId)}/admin-forward-recruiter`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  markIncomplete: (interviewId: string, payload: { reason: string; remarks?: string }) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/incomplete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateNotes: (interviewId: string, notes: string) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/notes`, {
      method: 'PATCH',
      body: JSON.stringify({ notes }),
    }),
  cancel: (interviewId: string, reason: string) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  requestSwap: (interviewId: string, requestedEvaluatorId: string, reason: string) =>
    apiFetch<{ interview: InterviewDto; swapRequest: { id: string; status: string; reason: string; createdAt: string } }>(
      `/interviews/${encodeURIComponent(interviewId)}/request-swap`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, requestedEvaluatorId }),
      }
    ),
  swapRequests: () => apiFetch<{ swapRequests: Array<Record<string, unknown>> }>('/interviews/swap-requests'),
  resolveSwapRequest: (
    interviewId: string,
    requestId: string,
    status: 'Approved' | 'Declined',
    adminNotes?: string,
    replacementEvaluatorId?: string
  ) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/swap-requests/${encodeURIComponent(requestId)}/resolve`, {
      method: 'POST', body: JSON.stringify({ status, adminNotes, replacementEvaluatorId }),
    }),
  requestReschedule: (
    interviewId: string,
    reason?: string,
    requestedSlot?: {
      requestedStart: string;
      requestedEnd: string;
      availabilityReference: string;
    }
  ) =>
    apiFetch<{ ok: boolean; interview: InterviewDto }>(
      `/interviews/${encodeURIComponent(interviewId)}/request-reschedule`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, ...requestedSlot }),
      }
    ),
};

export const calendarApi = {
  getCalendar: (filters?: {
    evaluatorId?: string;
    clientId?: string;
    status?: string;
    skill?: string;
    availabilityStatus?: string;
    date?: string;
  }) => {
    const qs = new URLSearchParams();
    if (filters?.evaluatorId) qs.set('evaluatorId', filters.evaluatorId);
    if (filters?.clientId) qs.set('clientId', filters.clientId);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.skill) qs.set('skill', filters.skill);
    if (filters?.availabilityStatus) qs.set('availabilityStatus', filters.availabilityStatus);
    if (filters?.date) qs.set('date', filters.date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{
      scope: 'self' | 'admin';
      evaluatorId: string | null;
      events: CalendarEventDto[];
      evaluators: Array<{
        id: string;
        name: string;
        availabilityStatus: string;
        workingDays: string[];
        workingHoursStart: string;
        workingHoursEnd: string;
        shiftId?: string | null;
        shiftName?: string;
        breakTimes?: Array<{ id: string; label: string; startTime: string; endTime: string }>;
        timezone: string;
      }>;
    }>(`/calendar${suffix}`);
  },
};

export const transcriptsApi = {
  list: (q?: string) =>
    apiFetch<{ transcripts: TranscriptBundleDto[] }>(`/transcripts${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  get: (interviewId: string) => apiFetch<{ transcript: TranscriptBundleDto }>(`/transcripts/${encodeURIComponent(interviewId)}`),
  processUtterances: (
    interviewId: string,
    payload: {
      utterances?: Array<{ speakerRole: 'evaluator' | 'candidate'; speakerName: string; text: string; startTime: string; endTime: string; isFollowUp?: boolean }>;
      audioBase64?: string;
      mimeType?: string;
      provider?: string;
      consentObtained: boolean;
      finalize?: boolean;
    }
  ) =>
    apiFetch<{ transcript: TranscriptBundleDto }>(`/transcripts/${encodeURIComponent(interviewId)}/process`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  addQuestion: (
    interviewId: string,
    payload: {
      questionText: string;
      questionTimestamp?: string;
      parentQuestionId?: string | null;
      answerText?: string;
      answerStartTimestamp?: string;
      answerEndTimestamp?: string;
      status?: 'Answered' | 'Unanswered' | 'Partial' | 'Clarification';
    }
  ) =>
    apiFetch<{ transcript: TranscriptBundleDto }>(`/transcripts/${encodeURIComponent(interviewId)}/questions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  editQuestion: (
    interviewId: string,
    questionId: string,
    payload: { questionText?: string; answerText?: string; status?: string }
  ) =>
    apiFetch<{ transcript: TranscriptBundleDto }>(
      `/transcripts/${encodeURIComponent(interviewId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  finalize: (interviewId: string, summaryNotes?: string) =>
    apiFetch<{ transcript: TranscriptBundleDto }>(`/transcripts/${encodeURIComponent(interviewId)}/finalize`, {
      method: 'POST',
      body: JSON.stringify({ summaryNotes }),
    }),
  downloadExport: async (interviewId: string, format: 'pdf' | 'docx') => {
    const { transcript } = await getOrLoadAccountSnapshot<{ transcript: TranscriptBundleDto }>(`/transcripts/${encodeURIComponent(interviewId)}`);
    const lines = transcriptText(transcript);
    return format === 'pdf' ? makePdfBlob(lines) : makeDocxBlob(lines);
  },
  downloadRecording: async (interviewId: string, recordingId: string) =>
    downloadAuthorized(`/transcripts/${encodeURIComponent(interviewId)}/recordings/${encodeURIComponent(recordingId)}`),
};

export const feedbackApi = {
  list: () => apiFetch<{ feedback: Array<Record<string, unknown>> }>('/feedback'),
  saveDraft: (interviewId: string, payload: Record<string, unknown>) =>
    apiFetch<{ feedback: Record<string, unknown> }>(`/feedback/drafts/${encodeURIComponent(interviewId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  tracking: () => apiFetch<{ tracking: Array<Record<string, unknown>> }>('/feedback/tracking'),
  listSheets: () => apiFetch<{ sheets: Array<Record<string, unknown>> }>('/feedback/sheets/list'),
  sheetHistory: (sheetId: string) => apiFetch<{ versions: Array<Record<string, unknown>>; actions: Array<Record<string, unknown>> }>(`/feedback/sheets/${encodeURIComponent(sheetId)}/history`),
  reviewSheet: (sheetId: string, action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested', comments?: string, correctionTarget?: string) =>
    apiFetch<{ ok: boolean }>(`/feedback/sheets/${encodeURIComponent(sheetId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, comments, correctionTarget }),
    }),
  forwardSheet: (sheetId: string) => apiFetch<{ ok: boolean; forwardedBy: string; forwardedAt: string }>(`/feedback/sheets/${encodeURIComponent(sheetId)}/forward`, { method: 'POST' }),
  submitSheet: (evaluationId: string, payload: Record<string, unknown>) =>
    apiFetch<{ sheet: Record<string, unknown> }>(`/feedback/sheets/submit/${encodeURIComponent(evaluationId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  submit: (interviewId: string, payload: Record<string, unknown>) =>
    apiFetch<{ feedback: Record<string, unknown> }>(`/feedback/submit/${encodeURIComponent(interviewId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  review: (feedbackId: string, action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested', comments?: string, correctionTarget?: string) =>
    apiFetch<{ feedback: Record<string, unknown> }>(`/feedback/${encodeURIComponent(feedbackId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, comments, correctionTarget }),
    }),
  forward: (feedbackId: string) => apiFetch<{ ok: boolean; forwardedBy: string; forwardedAt: string }>(`/feedback/${encodeURIComponent(feedbackId)}/forward`, { method: 'POST' }),
  listRechecks: () => apiFetch<{ rechecks: Array<Record<string, unknown>> }>('/feedback/rechecks'),
  requestRecheck: (payload: {
    candidateId: string;
    evaluationId: string;
    reason: string;
    candidateName?: string;
    clientName?: string;
    appliedPosition?: string;
  }) =>
    apiFetch<{ recheck: Record<string, unknown> }>('/feedback/rechecks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  decideRecheck: (
    recheckId: string,
    decision: 'Selected' | 'Rejected',
    comments?: string,
    assignment?: { assigneeEvaluatorId?: string; assigneeEvaluatorName?: string }
  ) =>
    apiFetch<{ recheck: Record<string, unknown> }>(`/feedback/rechecks/${encodeURIComponent(recheckId)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision, comments, ...assignment }),
    }),
  rejectRecheck: (recheckId: string, reason: string) =>
    apiFetch<{ recheck: Record<string, unknown> }>(`/feedback/rechecks/${encodeURIComponent(recheckId)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  startRecheckReview: (recheckId: string) =>
    apiFetch<{ recheck: Record<string, unknown> }>(`/feedback/rechecks/${encodeURIComponent(recheckId)}/start-review`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  saveRecheckSheet: (recheckId: string, payload: Record<string, unknown>) =>
    apiFetch<{ recheck: Record<string, unknown>; sheet: Record<string, unknown> }>(
      `/feedback/rechecks/${encodeURIComponent(recheckId)}/sheet`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  sendRecheckToRecruiter: (recheckId: string) =>
    apiFetch<{ recheck: Record<string, unknown>; sheet: Record<string, unknown> }>(
      `/feedback/rechecks/${encodeURIComponent(recheckId)}/send-to-recruiter`,
      { method: 'POST', body: JSON.stringify({}) }
    ),
  requestReinterview: (recheckId: string, reason?: string) =>
    apiFetch<{ recheck: Record<string, unknown> }>(`/feedback/rechecks/${encodeURIComponent(recheckId)}/reinterview`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  decideReinterview: (recheckId: string, decision: 'Accepted' | 'Rejected', reason?: string) =>
    apiFetch<{ recheck: Record<string, unknown>; interview?: Record<string, unknown> }>(
      `/feedback/rechecks/${encodeURIComponent(recheckId)}/reinterview/decide`,
      { method: 'POST', body: JSON.stringify({ decision, reason }) }
    ),
  scheduleReinterview: (
    recheckId: string,
    payload: { scheduledStart: string; durationMins?: number; timezone?: string; instructions?: string }
  ) =>
    apiFetch<{ recheck: Record<string, unknown>; interview: Record<string, unknown> }>(
      `/feedback/rechecks/${encodeURIComponent(recheckId)}/reinterview/schedule`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};

export const reportApi = {
  dashboard: (filters?: { range?: string; dateFrom?: string; dateTo?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.range) qs.set('range', filters.range);
    if (filters?.dateFrom) qs.set('dateFrom', filters.dateFrom);
    if (filters?.dateTo) qs.set('dateTo', filters.dateTo);
    return apiFetch<{
      period: { range: string; start: string; end: string };
      statistics: {
        totalEvaluators: number;
        totalCandidatesEvaluated: number;
        totalEvaluationsCompleted: number;
        pendingEvaluations: number;
        evaluationsThisMonth: number;
        reportsGenerated: number;
        rejectedCandidates: number;
      };
      evaluatorPerformance: Array<{
        evaluatorId: string;
        evaluatorName: string;
        employeeId: string;
        assignedCandidates: number;
        completedEvaluations: number;
        pendingEvaluations: number;
        rejectedCandidates: number;
        lastEvaluationDate: string;
        summaryByDay: Array<{ period: string; count: number }>;
        summaryByMonth: Array<{ period: string; count: number }>;
        summaryByYear: Array<{ period: string; count: number }>;
      }>;
    }>(`/reports/dashboard${qs.toString() ? `?${qs}` : ''}`);
  },
  generateForwardable: (payload: { type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback'; title: string; filters?: Record<string, unknown> }) =>
    apiFetch<{ report: Record<string, unknown> }>('/reports/generate-forwardable', { method: 'POST', body: JSON.stringify(payload) }),
  forwardable: () => apiFetch<{ reports: Array<Record<string, unknown>> }>('/reports/forwardable'),
  forwardGenerated: (reportId: string) => apiFetch<{ ok: boolean; forwardedBy: string; forwardedAt: string }>(`/reports/forwardable/${encodeURIComponent(reportId)}/forward`, { method: 'POST' }),
  listRecruiterReports: () => apiFetch<{ reports: ReportRecord[] }>('/reports/recruiter'),
  downloadExcel: async (
    type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback',
    filters?: Record<string, string>
  ) => {
    if (!API_CONFIG.mock) {
      const generated = await reportApi.generateForwardable({
        type,
        title: `${type} export`,
        filters: filters || {},
      });
      const reportId = String((generated.report as { id?: string }).id || '');
      return downloadAuthorized(`/reports/${encodeURIComponent(reportId)}/export?format=xlsx`);
    }
    const rows = type === 'evaluator-performance'
      ? (await getOrLoadAccountSnapshot<{ evaluators: EvaluatorProfileDto[] }>('/evaluators')).evaluators
      : type === 'client-wise'
        ? (await getOrLoadAccountSnapshot<{ candidates: CandidateDto[] }>('/candidates')).candidates
        : type === 'feedback'
          ? (await getOrLoadAccountSnapshot<{ feedback: Array<Record<string, unknown>> }>('/feedback')).feedback
          : (await getOrLoadAccountSnapshot<{ interviews: InterviewDto[] }>('/interviews')).interviews;
    const filteredRows = (rows as Array<Record<string, unknown>>).filter((row) => Object.entries(filters || {}).every(([key, value]) => {
      if (!value || value === 'All') return true;
      const dateValue = String(row.requestedAt || row.createdDate || row.submittedAt || '');
      if (key === 'dateFrom') return !dateValue || dateValue.slice(0, 10) >= value;
      if (key === 'dateTo') return !dateValue || dateValue.slice(0, 10) <= value;
      const rowValue = row[key];
      return rowValue === undefined || String(rowValue).toLowerCase().includes(value.toLowerCase());
    }));
    const worksheet = XLSX.utils.json_to_sheet(filteredRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report');
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
};

export const clientsApi = {
  list: () => apiFetch<{ clients: ClientDto[] }>('/clients'),
  create: (payload: Record<string, unknown>) =>
    apiFetch<{ client: ClientDto }>('/clients', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ ok: boolean }>(`/clients/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
};

export interface SuperadminDashboard {
  candidateCount: number;
  activeClients: number;
  recruiterCount: number;
  evaluatorCount: number;
  availableEvaluators: number;
  scheduledEvals: number;
  requestCount: number;
  monthlyTrendData: { month: string; count: number }[];
  statuses: Record<string, number>;
  marketData: { market: string; count: number }[];
  teamData: { team: string; count: number }[];
  evaluatorWorkloadData: { name: string; assigned: number; capacity: number }[];
  billingRecords: { month: string; currency: string; amount: number }[];
}

export const adminApi = {
  superadminDashboard: (dateFrom: string, dateTo: string) => {
    const query = new URLSearchParams();
    if (dateFrom) query.set('dateFrom', dateFrom);
    if (dateTo) query.set('dateTo', dateTo);
    const suffix = query.toString();
    return apiFetch<SuperadminDashboard>('/superadmin/dashboard' + (suffix ? '?' + suffix : ''));
  },
  marketConfigs: () => apiFetch<{ configs: MarketBillingConfig[] }>('/admin/market-configs'),
  updateMarketConfig: (
    id: string,
    config: Pick<MarketBillingConfig, 'standardRate' | 'seniorRate' | 'slaHours' | 'billingCycleDay' | 'defaultTimezone'>
  ) =>
    apiFetch<{ config: MarketBillingConfig }>(`/admin/market-configs/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(config),
    }),
  deleteMarketConfig: (id: string) =>
    apiFetch<{ config: null }>(`/admin/market-configs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getDashboard: () =>
    apiFetch<{
      evaluatorOverview: Record<string, number>;
      interviewOverview: Record<string, number>;
      matchingOverview: Record<string, number>;
      calendarOverview: Record<string, number>;
    }>('/admin/dashboard'),
  getConfig: () => apiFetch<{ config: SchedulingConfigDto }>('/admin/config'),
  updateConfig: (payload: Partial<SchedulingConfigDto>) =>
    apiFetch<{ config: SchedulingConfigDto }>('/admin/config', { method: 'PUT', body: JSON.stringify(payload) }),
  addMeetingApp: (name: string, template: string) =>
    apiFetch<{ ok: boolean }>('/admin/integrations/apps', {
      method: 'POST',
      body: JSON.stringify({ name, template }),
    }),
  connectMeetingApp: (name: string, enabled: boolean) =>
    apiFetch<{ ok: boolean }>(`/admin/integrations/apps/${encodeURIComponent(name)}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    }),
  getIntegrationsStatus: () =>
    apiFetch<{
      meetingPlatforms: Array<{
        platform: MeetingPlatformType;
        custom?: boolean;
        disabled?: boolean;
        configured: boolean;
        requiredEnvVars?: string[];
        missingEnvVars?: string[];
        requiredScopes: string[];
        oauthFlow?: string;
      }>;
      sttProviders?: Array<{
        provider: string;
        label: string;
        configured: boolean;
        requiredEnvVars: string[];
        missingEnvVars: string[];
      }>;
    }>('/admin/integrations/status'),
  getSkillsMaster: () =>
    apiFetch<{ skills: Array<{ id: string; name: string; category: string; proficiencyLevels: string[]; active: boolean }> }>(
      '/admin/skills-master'
    ),
  addSkillMaster: (name: string, category: string) =>
    apiFetch('/admin/skills-master', { method: 'POST', body: JSON.stringify({ name, category }) }),
  getAuditLogs: (filters: { module: string; dateFrom: string; dateTo: string; user: string; activity: string; search: string }, superadmin: boolean) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value && !(key === 'module' && value === 'All')) query.set(key, value);
    }
    const path = superadmin && !API_CONFIG.mock ? '/superadmin/audit-logs' : '/admin/audit-logs';
    return apiFetch<{ auditLogs: AuditLogEntry[] }>(query.size ? path + '?' + query : path);
  },
  getNotifications: () => apiFetch<{ notifications: AppNotification[] }>('/admin/notifications'),
  markNotificationRead: (id: string) => apiFetch(`/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => apiFetch('/admin/notifications/read-all', { method: 'POST' }),
};

export interface EmployeeTypeApiDto {
  id: string;
  name: string;
  payModel: 'Fixed' | 'Per Completed Interview';
  defaultRate: number;
  currency: string;
  active: boolean;
}

export interface BillingStatementApiDto {
  id: string;
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  employmentType: string;
  payModel: 'Fixed' | 'Per Completed Interview';
  payrollType: 'Per Evaluation' | 'Monthly Fixed';
  billingMonth: string;
  currency: string;
  completedEvaluations: number;
  billableEvaluations: number;
  ratePerEvaluation: number;
  totalPayable: number;
  billingStatus: BillingStatus;
  paymentStatus: PaymentStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export const employeeTypeApi = {
  list: (includeInactive = true) =>
    apiFetch<{ employeeTypes: EmployeeTypeApiDto[] }>(
      `/admin/employee-types?includeInactive=${includeInactive}`
    ),
  create: (payload: Omit<EmployeeTypeApiDto, 'id'>) =>
    apiFetch<{ employeeType: EmployeeTypeApiDto }>('/admin/employee-types', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Omit<EmployeeTypeApiDto, 'id'>) =>
    apiFetch<{ employeeType: EmployeeTypeApiDto }>(`/admin/employee-types/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/admin/employee-types/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const billingApi = {
  listStatements: (month?: string) =>
    apiFetch<{ statements: BillingStatementApiDto[] }>(
      month && month !== 'All'
        ? `/billing/statements?month=${encodeURIComponent(month)}`
        : '/billing/statements'
    ),
  generateStatements: (billingMonth: string) =>
    apiFetch<{ createdCount: number; statements: BillingStatementApiDto[] }>('/billing/generate', {
      method: 'POST',
      body: JSON.stringify({ billingMonth }),
    }),
  updateStatement: (
    id: string,
    payload: Partial<Pick<BillingStatementApiDto, 'totalPayable' | 'ratePerEvaluation' | 'billingStatus' | 'paymentStatus' | 'notes'>>
  ) =>
    apiFetch<{ statement: BillingStatementApiDto }>(`/billing/statements/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

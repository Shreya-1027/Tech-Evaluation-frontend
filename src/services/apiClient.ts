import {
  AppNotification,
  AuditLogEntry,
  MarketBillingConfig,
  CalendarEventDto,
  CandidateDto,
  ClientDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
  MeetingPlatformType,
  PermissionMatrixEntry,
  RoleDefinition,
  SchedulingConfigDto,
  TranscriptBundleDto,
  User,
  WorkingShiftDto,
} from '../types';
import {
  getRememberedApiAccountId,
  getAccountSnapshot,
  getLocalMatchingRecommendations,
  getActiveApiAccountId,
  saveLocalApiMutation,
  validateAccountAssignment,
} from './accountDataStore';
import * as XLSX from 'xlsx';

import { demoAccount, demoRoomLink, directoryAction } from './demoDirectory';

const TOKEN_STORAGE_KEY = 'sylvaeval_demo_id';
const ACCOUNT_TOKEN_PREFIX = 'sylvaeval_demo_id_account_';

function accountTokenKey(accountId: string): string {
  return `${ACCOUNT_TOKEN_PREFIX}${encodeURIComponent(accountId)}`;
}

export function getStoredToken(): string | null {
  try {
    const tabToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (tabToken) return tabToken;
    const accountId = getRememberedApiAccountId();
    if (accountId) {
      const rememberedToken = localStorage.getItem(accountTokenKey(accountId));
      if (rememberedToken) return rememberedToken;
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null, keepSignedIn = true, accountId?: string | null): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
      if (accountId && keepSignedIn) localStorage.setItem(accountTokenKey(accountId), token);
      else if (accountId) localStorage.removeItem(accountTokenKey(accountId));
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      if (accountId) localStorage.removeItem(accountTokenKey(accountId));
    }
  } catch {
    // ignore storage errors
  }
}

// Keep the existing component contracts. Paths identify local collections only.
async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method || 'GET';
  if (!getActiveApiAccountId()) throw new Error('Choose a demo account first.');
  if (/^\/(rbac\/|admin\/(market-configs|audit-logs|integrations)|evaluators\/shifts)/.test(path)) {
    return directoryAction(path, method, init.body) as T;
  }
  if (path.startsWith('/matching/recommendations/')) {
    const result = getLocalMatchingRecommendations(path);
    if (!result) throw new Error('Candidate unavailable.');
    return result as T;
  }
  if (method === 'GET') return getOrLoadAccountSnapshot<T>(path);

  // Check conflicts against this account's own copied schedule, not another login's edits.
  if (path.startsWith('/interviews/validate-slot')) {
    const payload = (() => {
      try { return JSON.parse(String(init.body || '{}')) as Record<string, unknown>; } catch { return {}; }
    })();
    const result = validateAccountAssignment(String(payload.ignoreInterviewId || ''), payload);
    return (result.valid ? result : { ...result, conflictType: 'INTERVIEW' }) as T;
  }

  if (path.endsWith('/assign')) {
    const assignment = JSON.parse(String(init.body));
    assignment.manualMeetingLink ||= demoRoomLink(assignment.meetingPlatform);
    return saveLocalApiMutation(path, method, JSON.stringify(assignment)) as T;
  }
  return saveLocalApiMutation(path, method, init.body) as T;
}

async function getOrLoadAccountSnapshot<T>(path: string): Promise<T> {
  const [base, query] = path.split('?');
  const filters = new URLSearchParams(query);
  const [, collection, id] = base.split('/');
  if (base === '/evaluators/switch-history/list') return { history: [] } as T;
  if (base.endsWith('/history')) return { versions: [], actions: [] } as T;
  const snapshot = getAccountSnapshot<Record<string, Record<string, unknown>[]>>(id ? base : '/' + collection);
  if (snapshot) {
    if (collection === 'interviews' || collection === 'transcripts') {
      snapshot[collection] = snapshot[collection].filter(row => {
        const q = filters.get('q')?.toLowerCase();
        return (!q || JSON.stringify(row).toLowerCase().includes(q)) &&
          ['status', 'clientId', 'platform'].every(key => {
            const value = filters.get(key);
            return !value || value === 'All' || row[key === 'platform' ? 'meetingPlatform' : key] === value;
          });
      });
    }
    if (collection === 'calendar') {
      const account = demoAccount(getActiveApiAccountId() || '');
      const evaluatorId = account.evaluatorId || filters.get('evaluatorId');
      snapshot.events = snapshot.events.filter(event =>
        (!evaluatorId || event.evaluatorId === evaluatorId) &&
        ['clientId', 'status', 'availabilityStatus'].every(key => {
          const value = filters.get(key);
          return !value || value === 'All' || event[key === 'availabilityStatus' ? 'evaluatorAvailabilityStatus' : key] === value;
        }) && (!filters.get('date') || String(event.start).startsWith(filters.get('date')!)) &&
        (!filters.get('skill') || String(event.requiredSkills).toLowerCase().includes(filters.get('skill')!.toLowerCase())));
      if (account.evaluatorId) return { ...snapshot, scope: 'self', evaluatorId,
        evaluators: snapshot.evaluators.filter(row => row.id === evaluatorId) } as T;
    }
    return snapshot as T;
  }
  const list = getAccountSnapshot<Record<string, Record<string, unknown>[]>>('/' + collection);
  const row = list?.[collection]?.find(item =>
    (collection === 'transcripts' ? item.interview_id : item.id) === decodeURIComponent(id));
  if (!row) throw new Error('Record unavailable in this demo.');
  return { [collection.slice(0, -1)]: row } as T;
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

export async function simulateApiCall<T>(payload: T, delayMs = 120): Promise<ApiResponse<T>> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return {
    data: payload,
    status: 200,
    timestamp: new Date().toISOString(),
  };
}

export interface SessionUserDto extends Pick<User,
  'assignedDepartments' | 'assignedTeams' | 'assignedClients' | 'assignedMarkets' |
  'lastActive' | 'roleDefinitionId' | 'roleName' | 'roleCode'> {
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
  permissions: PermissionMatrixEntry[];
}

export const authApi = {
  login: async (identifier: string, password: string) => {
    if (password !== 'demo1234') throw new Error('Use the demo password shown below.');
    const user = demoAccount(identifier);
    return { user, token: user.id, requiresMfa: false };
  },
  logout: async () => ({ ok: true }),
  me: async () => ({ user: demoAccount(getStoredToken() || '') }),
};

export interface RbacUserDto extends User {
  roleDefinitionId: string;
  roleCode: string;
  roleName: string;
}

export type PermissionOverride = { module: string } & Record<'view' | 'create' | 'edit' | 'approve' | 'exportData', boolean | null>;

export const rbacApi = {
  roleAudit: (id: string) =>
    apiFetch<{ entries: Array<{ id: string; userName: string; action: string; timestamp: string }> }>(
      `/rbac/roles/${encodeURIComponent(id)}/audit`),
  roles: () => apiFetch<{ roles: RoleDefinition[] }>('/rbac/roles'),
  users: () => apiFetch<{ users: RbacUserDto[] }>('/rbac/users'),
  createUser: (user: {
    name: string;
    email: string;
    username: string;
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
  updateUser: (id: string, patch: Partial<Pick<User,
    'name' | 'email' | 'username' | 'phone' | 'timezone' | 'active' | 'mfaEnabled'
    | 'assignedDepartments' | 'assignedTeams' | 'assignedClients' | 'assignedMarkets'
  >>) =>
    apiFetch<{ user: RbacUserDto }>(`/rbac/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
};

export const evaluatorsApi = {
  list: () => apiFetch<{ evaluators: EvaluatorProfileDto[] }>('/evaluators'),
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
  updateProfile: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ evaluator: EvaluatorProfileDto }>(`/evaluators/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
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
  switchCandidate: (payload: { interviewId: string; replacementEvaluatorId: string; reason: string }) =>
    apiFetch<{ ok: boolean; replacementEvaluatorId: string; originalEvaluatorId: string }>('/evaluators/switch-candidate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSwitchHistory: () =>
    apiFetch<{ history: Array<Record<string, unknown>> }>('/evaluators/switch-history/list'),
};

export const candidatesApi = {
  resumeUrl: (id: string) => {
    const snapshot = getAccountSnapshot<{ candidates: Array<Record<string, unknown>> }>(`/candidates`);
    const candidate = snapshot?.candidates.find((item) => String(item.id) === id);
    if (candidate && typeof candidate.resumeBase64 === 'string' && candidate.resumeBase64) {
      return `data:application/octet-stream;base64,${candidate.resumeBase64}`;
    }
    if (candidate && typeof candidate.resumeText === 'string' && candidate.resumeText) {
      return `data:text/plain;charset=utf-8,${encodeURIComponent(candidate.resumeText)}`;
    }
    return '';
  },
  resume: async (id: string, fallbackFileName = ''): Promise<CandidateFileResponse> => {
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
    throw new Error('No resume is attached to this demo record.');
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
  create: (payload: { candidateId: string; instructions?: string; priority?: 'Standard' | 'Priority' | 'Urgent'; durationMins?: number; scheduledStart?: string; scheduledEnd?: string; evaluatorId?: string; timezone?: string; meetingLink?: string }) =>
    apiFetch<{ interview: InterviewDto }>('/interviews', { method: 'POST', body: JSON.stringify(payload) }),
  list: (filters?: { platform?: string; status?: string; clientId?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.platform) qs.set('platform', filters.platform);
    if (filters?.status) qs.set('status', filters.status);
    if (filters?.clientId) qs.set('clientId', filters.clientId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ interviews: InterviewDto[] }>(`/interviews${suffix}`);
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
      meetingPlatform: MeetingPlatformType;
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
    }
  ) =>
    apiFetch<{ interview: InterviewDto }>(`/interviews/${encodeURIComponent(interviewId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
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
  requestSwap: (interviewId: string, reason: string) =>
    apiFetch<{ interview: InterviewDto; swapRequest: { id: string; status: string; reason: string; createdAt: string } }>(
      `/interviews/${encodeURIComponent(interviewId)}/request-swap`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),
  requestReschedule: (interviewId: string, reason?: string) =>
    apiFetch<{ ok: boolean; interview: InterviewDto }>(
      `/interviews/${encodeURIComponent(interviewId)}/request-reschedule`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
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
};

export const feedbackApi = {
  list: () => apiFetch<{ feedback: Array<Record<string, unknown>> }>('/feedback'),
  tracking: () => apiFetch<{ tracking: Array<Record<string, unknown>> }>('/feedback/tracking'),
  listSheets: () => apiFetch<{ sheets: Array<Record<string, unknown>> }>('/feedback/sheets/list'),
  sheetHistory: (sheetId: string) => apiFetch<{ versions: Array<Record<string, unknown>>; actions: Array<Record<string, unknown>> }>(`/feedback/sheets/${encodeURIComponent(sheetId)}/history`),
  reviewSheet: (sheetId: string, action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested', comments?: string) =>
    apiFetch<{ ok: boolean }>(`/feedback/sheets/${encodeURIComponent(sheetId)}/review`, { method: 'POST', body: JSON.stringify({ action, comments }) }),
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
  review: (feedbackId: string, action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested', comments?: string) =>
    apiFetch<{ feedback: Record<string, unknown> }>(`/feedback/${encodeURIComponent(feedbackId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, comments }),
    }),
};

export const reportApi = {
  downloadExcel: async (
    type: 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback',
    filters?: Record<string, string>
  ) => {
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

export const adminApi = {
  marketConfigs: () => apiFetch<{ configs: MarketBillingConfig[] }>('/admin/market-configs'),
  updateMarketConfig: (id: string, config: Pick<MarketBillingConfig,
    'standardRate' | 'seniorRate' | 'slaHours' | 'billingCycleDay' | 'defaultTimezone'>) =>
    apiFetch<{ config: MarketBillingConfig }>(`/admin/market-configs/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify(config),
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
      method: 'POST', body: JSON.stringify({ name, template }),
    }),
  connectMeetingApp: (name: string, enabled: boolean) =>
    apiFetch<{ ok: boolean }>('/admin/integrations/apps/' + encodeURIComponent(name), {
      method: 'PUT', body: JSON.stringify({ enabled }),
    }),
  getIntegrationsStatus: () =>
    apiFetch<{
      meetingPlatforms: Array<{
        platform: MeetingPlatformType;
        custom: boolean;
        disabled: boolean;
        configured: boolean;
        requiredScopes: string[];
      }>;
    }>('/admin/integrations/status'),
  getSkillsMaster: () =>
    apiFetch<{ skills: Array<{ id: string; name: string; category: string; proficiencyLevels: string[]; active: boolean }> }>(
      '/admin/skills-master'
    ),
  addSkillMaster: (name: string, category: string) =>
    apiFetch('/admin/skills-master', { method: 'POST', body: JSON.stringify({ name, category }) }),
  getAuditLogs: (module?: string, filters?: { dateFrom?: string; dateTo?: string; user?: string; activity?: string }) =>
    apiFetch<{ auditLogs: AuditLogEntry[] }>(
      `/admin/audit-logs?${new URLSearchParams({
        ...(module && module !== 'All' ? { module } : {}),
        ...(filters?.dateFrom ? { dateFrom: filters.dateFrom } : {}),
        ...(filters?.dateTo ? { dateTo: filters.dateTo } : {}),
        ...(filters?.user ? { user: filters.user } : {}),
        ...(filters?.activity ? { activity: filters.activity } : {}),
      }).toString()}`
    ),
  getNotifications: () => apiFetch<{ notifications: AppNotification[] }>('/admin/notifications'),
  markNotificationRead: (id: string) => apiFetch(`/admin/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => apiFetch('/admin/notifications/read-all', { method: 'POST' }),
};

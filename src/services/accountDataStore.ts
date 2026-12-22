import workspace from '../mock-data/workspace.json';
import directory from '../mock-data/directory.json';
import { buildMatchingRecommendationsPayload } from './matchingEngine';
import {
  appendRecheckHistory,
  clearSharedWorkflowStore,
  getSharedRecheck,
  isOpenRecheckStatus,
  listSharedRechecks,
  mergeSharedIntoRows,
  patchSharedCandidate,
  patchSharedInterview,
  pushSharedNotification,
  upsertSharedFeedback,
  upsertSharedRecheck,
  upsertSharedSheet,
  type RecheckRecord,
} from './sharedWorkflowStore';

type StoredMutation = {
  family: string;
  path: string;
  method: string;
  entityId: string;
  entity?: Record<string, unknown>;
  removed?: boolean;
};

type AccountData = {
  snapshots: Record<string, unknown>;
  mutations: StoredMutation[];
};

let activeAccountId: string | null = null;
let activeAccountName: string | null = null;
const memoryStore = new Map<string, AccountData>();
const STORAGE_PREFIX = 'sylvaeval_account_api_v1_';

export function setActiveApiAccount(userId: string | null, userName?: string | null): void {
  activeAccountId = userId;
  activeAccountName = userName || null;
  try {
    if (userId) {
      sessionStorage.setItem('sylvaeval_active_account_id', userId);
      if (userName) sessionStorage.setItem('sylvaeval_active_account_name', userName);
      localStorage.setItem('sylvaeval_last_account_id', userId);
    } else {
      sessionStorage.removeItem('sylvaeval_active_account_id');
      sessionStorage.removeItem('sylvaeval_active_account_name');
    }
  } catch {
    // Account state still remains isolated for the current in-memory session.
  }
}

export function getRememberedApiAccountId(): string | null {
  try {
    return sessionStorage.getItem('sylvaeval_active_account_id') || localStorage.getItem('sylvaeval_last_account_id');
  } catch {
    return null;
  }
}

function getKey(userId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

function ensureAdminEvaluatorInAccount(data: AccountData): void {
  const snapshot = data.snapshots['/evaluators'] as { evaluators?: Array<Record<string, unknown>> } | undefined;
  if (!snapshot?.evaluators) return;
  const next = ensureAdminEvaluatorSeed(snapshot.evaluators);
  if (next === snapshot.evaluators) return;
  snapshot.evaluators = next;
  data.snapshots['/evaluators'] = snapshot;
}

function mergeMissingSeedRows(
  data: AccountData,
  path: string,
  key: string
): boolean {
  const seedSnap = (workspace as Record<string, unknown>)[path];
  const seedRows =
    seedSnap && typeof seedSnap === 'object' && Array.isArray((seedSnap as Record<string, unknown>)[key])
      ? ((seedSnap as Record<string, unknown>)[key] as Array<Record<string, unknown>>)
      : [];
  const currentSnap = (data.snapshots[path] as Record<string, unknown> | undefined) || { [key]: [] };
  const currentRows = Array.isArray(currentSnap[key])
    ? [...(currentSnap[key] as Array<Record<string, unknown>>)]
    : [];
  const ids = new Set(currentRows.map((row) => String(row.id || '')));
  let added = false;
  for (const row of seedRows) {
    const id = String(row.id || '');
    if (!id || ids.has(id)) continue;
    currentRows.push(structuredClone(row));
    ids.add(id);
    added = true;
  }
  if (added) data.snapshots[path] = { ...currentSnap, [key]: currentRows };
  return added;
}

function ensureReviewSeedRows(userId: string, data: AccountData): void {
  const addedSheets = mergeMissingSeedRows(data, '/feedback/sheets/list', 'sheets');
  const addedFeedback = mergeMissingSeedRows(data, '/feedback', 'feedback');
  if (addedSheets || addedFeedback) saveAccountData(userId, data);
}

function getAccountData(userId: string): AccountData {
  const inMemory = memoryStore.get(userId);
  if (inMemory) {
    ensureAdminEvaluatorInAccount(inMemory);
    ensureReviewSeedRows(userId, inMemory);
    return inMemory;
  }

  try {
    const saved = localStorage.getItem(getKey(userId));
    if (saved) {
      const parsed = JSON.parse(saved) as AccountData;
      if (parsed && typeof parsed === 'object' && parsed.snapshots && Array.isArray(parsed.mutations)) {
        parsed.snapshots = { ...structuredClone(workspace), ...parsed.snapshots };
        ensureAdminEvaluatorInAccount(parsed);
        memoryStore.set(userId, parsed);
        ensureReviewSeedRows(userId, parsed);
        return parsed;
      }
    }
  } catch {
    // Fall back to in-memory operation when browser storage is unavailable.
  }

  const fresh: AccountData = { snapshots: structuredClone(workspace), mutations: [] };
  ensureAdminEvaluatorInAccount(fresh);
  memoryStore.set(userId, fresh);
  return fresh;
}

function saveAccountData(userId: string, data: AccountData): void {
  memoryStore.set(userId, data);
  try {
    localStorage.setItem(getKey(userId), JSON.stringify(data));
  } catch {
    // Keep the current session usable if browser storage is unavailable/full.
  }
}

function arrayKeyForFamily(family: string): string | null {
  const keys: Record<string, string> = {
    candidates: 'candidates',
    evaluators: 'evaluators',
    interviews: 'interviews',
    clients: 'clients',
    feedback: 'feedback',
    jobs: 'jobs',
    sheets: 'sheets',
    transcripts: 'transcripts',
    reports: 'reports',
    notifications: 'notifications',
    skills: 'skills',
    history: 'history',
    audit: 'auditLogs',
    rechecks: 'rechecks',
  };
  return keys[family] || null;
}

function appendReviewHistory(
  existing: Record<string, unknown>,
  entry: Record<string, unknown>
): Array<Record<string, unknown>> {
  const prior = Array.isArray(existing.reviewHistory)
    ? (existing.reviewHistory as Array<Record<string, unknown>>)
    : [];
  return [...prior, entry];
}

function appendVersionSnapshot(
  existing: Record<string, unknown>,
  snapshot: Record<string, unknown>
): Array<Record<string, unknown>> {
  const prior = Array.isArray(existing.versions)
    ? (existing.versions as Array<Record<string, unknown>>)
    : [];
  return [...prior, snapshot];
}

function arrayKeyForRequest(family: string, path: string): string | null {
  if (family === 'interviews' && path.split('?')[0].includes('/swap-requests')) return 'swapRequests';
  return arrayKeyForFamily(family);
}

function clone<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;
}

function applyMutation(data: unknown, mutation: StoredMutation, requestPath: string): unknown {
  if (!data || typeof data !== 'object') return data;
  const result = clone(data) as Record<string, unknown>;
  const arrayKey = arrayKeyForRequest(mutation.family, requestPath);
  const nestedEvaluatorMutation = mutation.family === 'evaluators' &&
    (mutation.path.includes('/skillsets') || mutation.path.includes('/availability/'));

  if (arrayKey && Array.isArray(result[arrayKey]) && !nestedEvaluatorMutation) {
    const rows = result[arrayKey] as Array<Record<string, unknown>>;
    // Match by entity id first. For sheets/feedback also accept interviewId, but never
    // evaluationId alone — multiple sheets can share one evaluationId (ADMIN vs EVALUATOR).
    const index = rows.findIndex((row) => {
      const id = String(row.id || '');
      if (id && id === mutation.entityId) return true;
      const interviewKey = String(row.interviewId || row.interview_id || '');
      return Boolean(interviewKey) && interviewKey === mutation.entityId;
    });
    if (mutation.entityId === '__all__' && mutation.entity?.read === true) {
      rows.forEach((row) => { row.read = true; });
    } else if (mutation.removed) {
      if (index >= 0) rows.splice(index, 1);
    } else if (mutation.entity) {
      if (index >= 0) rows[index] = { ...rows[index], ...mutation.entity };
      else if (isCollectionPath(requestPath, mutation.family) && matchesCollectionFilters(requestPath, mutation.entity)) rows.unshift(mutation.entity);
    }
    result[arrayKey] = rows;
  }

  if (mutation.path === requestPath.split('?')[0] && mutation.entity) {
    if (mutation.family === 'matching') Object.assign(result, mutation.entity);
    else if (mutation.family === 'admin' && requestPath.includes('/config')) result.config = { ...(result.config as object || {}), ...mutation.entity };
    else if (mutation.family === 'admin' && requestPath.includes('/skills-master')) {
      const skills = Array.isArray(result.skills) ? result.skills as Array<Record<string, unknown>> : [];
      if (!skills.some((skill) => String(skill.id || '') === mutation.entityId)) skills.unshift(mutation.entity);
      result.skills = skills;
    } else if (mutation.family === 'skills' && requestPath.includes('/skills-master')) {
      const skills = Array.isArray(result.skills) ? result.skills as Array<Record<string, unknown>> : [];
      if (!skills.some((skill) => String(skill.id || '') === mutation.entityId)) skills.unshift(mutation.entity);
      result.skills = skills;
    }
  }

  if (mutation.family === 'evaluators' && mutation.entity) {
    const profileKey = result.evaluator && typeof result.evaluator === 'object' ? 'evaluator' : null;
    const profiles = Array.isArray(result.evaluators) ? result.evaluators as Array<Record<string, unknown>> : [];
    const profileIndex = profiles.findIndex((item) => String(item.id || '') === mutation.entityId);
    const profile = profileKey
      ? result[profileKey] as Record<string, unknown>
      : profileIndex >= 0 ? profiles[profileIndex] : null;
    if (profile) {
      const pathParts = mutation.path.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
      const action = pathParts.slice(2).join('/');
      if (action.includes('skillsets/preferences')) {
        const order = (mutation.entity.orderedSkillsetIds as string[] | undefined) || [];
        const skills = Array.isArray(profile.skillsets) ? profile.skillsets as Array<Record<string, unknown>> : [];
        const rank = new Map(order.map((id, index) => [id, index]));
        profile.skillsets = skills
          .map((skill) => ({ ...skill, preferenceRank: rank.get(String(skill.id)) ?? skill.preferenceRank }))
          .sort((a, b) => Number(a.preferenceRank || 999) - Number(b.preferenceRank || 999));
      } else if (action.includes('skillsets')) {
        const skills = Array.isArray(profile.skillsets) ? [...profile.skillsets as Array<Record<string, unknown>>] : [];
        const skillId = String(mutation.entity.skillId || '');
        const position = skills.findIndex((skill) => String(skill.id || '') === skillId);
        if (mutation.method === 'DELETE') {
          if (position >= 0) skills.splice(position, 1);
        } else if (position >= 0) {
          skills[position] = { ...skills[position], ...(mutation.entity.skill as Record<string, unknown>) };
        } else if (mutation.entity.skill) {
          skills.push(mutation.entity.skill as Record<string, unknown>);
        }
        profile.skillsets = skills;
      } else if (action.includes('availability/weekly')) {
        Object.assign(profile, mutation.entity);
        if (Array.isArray(mutation.entity.days)) profile.weeklyAvailability = mutation.entity.days;
      } else if (action.includes('availability/slots')) {
        const slots = Array.isArray(profile.slots) ? [...profile.slots as Array<Record<string, unknown>>] : [];
        const slotId = String(mutation.entity.slotId || '');
        const position = slots.findIndex((slot) => String(slot.id || '') === slotId);
        if (mutation.method === 'DELETE') {
          if (position >= 0) slots.splice(position, 1);
        } else if (mutation.entity.slot) {
          slots.push(mutation.entity.slot as Record<string, unknown>);
        }
        profile.slots = slots;
      } else {
        Object.assign(profile, mutation.entity);
      }
      if (profileKey) result[profileKey] = profile;
      else if (profileIndex >= 0) profiles[profileIndex] = profile;
    }
  }

  const detailMatch = requestPath.match(new RegExp(`^/${mutation.family}/([^/?]+)`));
  if (detailMatch && decodeURIComponent(detailMatch[1]) === mutation.entityId && mutation.entity) {
    const entityKey = arrayKey ? arrayKey.slice(0, -1) : mutation.family;
    if (result[entityKey] && typeof result[entityKey] === 'object') {
      result[entityKey] = { ...(result[entityKey] as Record<string, unknown>), ...mutation.entity };
    }
  }

  if (mutation.family === 'interviews' && mutation.entity && Array.isArray(result.events)) {
    const events = result.events as Array<Record<string, unknown>>;
    const eventIndex = events.findIndex((event) => String(event.interviewId || event.id || '') === mutation.entityId);
    if (eventIndex >= 0) events[eventIndex] = { ...events[eventIndex], ...mutation.entity };
    else if (mutation.entity.scheduledStart) events.unshift({ ...mutation.entity, interviewId: mutation.entityId });
    result.events = events;
  }

  if (mutation.family === 'transcripts' && mutation.entity) {
    const transcriptKey = result.transcript && typeof result.transcript === 'object' ? 'transcript' : null;
    const transcript = transcriptKey ? result.transcript as Record<string, unknown> : null;
    if (transcript) {
      const questions = Array.isArray(transcript.questions) ? [...transcript.questions as Array<Record<string, unknown>>] : [];
      const pathParts = mutation.path.split('/').filter(Boolean).map(decodeURIComponent);
      if (mutation.path.endsWith('/process')) {
        if (Array.isArray(mutation.entity.rawUtterances)) transcript.rawUtterances = mutation.entity.rawUtterances;
        transcript.status = mutation.entity.status || 'In Progress';
        transcript.consentObtained = mutation.entity.consentObtained ?? true;
      } else if (pathParts.includes('questions')) {
        const questionId = String(mutation.entity.questionId || '');
        const questionIndex = questions.findIndex((question) => String(question.id || '') === questionId);
        if (mutation.method === 'POST') questions.push(mutation.entity.question as Record<string, unknown>);
        else if (questionIndex >= 0) questions[questionIndex] = { ...questions[questionIndex], ...(mutation.entity.question as Record<string, unknown>) };
        transcript.questions = questions;
      } else if (mutation.path.endsWith('/finalize')) {
        transcript.status = 'Finalized';
        transcript.summary_notes = mutation.entity.summaryNotes || transcript.summary_notes;
        transcript.finalized_at = mutation.entity.finalizedAt || new Date().toISOString();
      }
      result.transcript = transcript;
    }
  }

  return result;
}

function isCollectionPath(path: string, family: string): boolean {
  const clean = path.split('?')[0].replace(/\/$/, '');
  return clean === `/${family}` || clean === `/${family}/list` || clean.endsWith('/list') || clean.endsWith('/swap-requests');
}

function matchesCollectionFilters(path: string, entity: Record<string, unknown>): boolean {
  const params = new URLSearchParams(path.split('?')[1] || '');
  const status = params.get('status');
  const clientId = params.get('clientId');
  const platform = params.get('platform');
  if (status && status !== 'All' && String(entity.status || entity.evaluationStatus || '') !== status) return false;
  if (clientId && clientId !== 'All' && String(entity.clientId || '') !== clientId) return false;
  if (platform && platform !== 'All' && String(entity.meetingPlatform || '') !== platform) return false;
  return true;
}

function getSnapshotPath(path: string): string {
  return path.startsWith('/') ? path : `/${path}`;
}

function notifyAccountDataChanged(detail: Record<string, unknown>): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sylvaeval:account-data-changed', { detail }));
  }
}

export function getAccountSnapshot<T>(path: string): T | undefined {
  if (!activeAccountId) return undefined;
  const data = getAccountData(activeAccountId);
  const fullPath = getSnapshotPath(path);
  const basePath = fullPath.split('?')[0];
  if (basePath === '/feedback/rechecks') {
    return { rechecks: listSharedRechecks() } as T;
  }
  const snapshot = data.snapshots[fullPath] ?? data.snapshots[basePath];
  if (snapshot === undefined) return undefined;
  const reduced = data.mutations.reduce<unknown>(
    (value, mutation) => applyMutation(value, mutation, fullPath),
    clone(snapshot)
  );
  if (!reduced || typeof reduced !== 'object') return reduced as T;

  const bag = reduced as Record<string, unknown>;
  if (basePath === '/feedback/sheets/list' && Array.isArray(bag.sheets)) {
    bag.sheets = mergeSharedIntoRows('sheets', bag.sheets as Array<Record<string, unknown>>);
  } else if (basePath === '/feedback' && Array.isArray(bag.feedback)) {
    bag.feedback = mergeSharedIntoRows('feedback', bag.feedback as Array<Record<string, unknown>>);
  } else if (basePath === '/candidates' && Array.isArray(bag.candidates)) {
    bag.candidates = mergeSharedIntoRows('candidates', bag.candidates as Array<Record<string, unknown>>);
  } else if (basePath === '/interviews' && Array.isArray(bag.interviews)) {
    bag.interviews = mergeSharedIntoRows('interviews', bag.interviews as Array<Record<string, unknown>>);
  }
  return bag as T;
}

export function saveAccountSnapshot<T>(path: string, value: T): void {
  if (!activeAccountId) return;
  const data = getAccountData(activeAccountId);
  data.snapshots[getSnapshotPath(path)] = clone(value);
  saveAccountData(activeAccountId, data);
}

function inferFamily(path: string): string {
  const root = path.split('?')[0].split('/').filter(Boolean)[0] || '';
  if (root === 'feedback' && path.includes('/rechecks')) return 'rechecks';
  if (root === 'feedback' && path.includes('/sheets/')) return 'sheets';
  if (root === 'admin' && path.includes('/skills-master')) return 'skills';
  if (root === 'admin' && path.includes('/audit-logs')) return 'audit';
  if (root === 'admin' && path.includes('/notifications')) return 'notifications';
  if (root === 'evaluators' && path.includes('switch-history')) return 'history';
  return root;
}

function makeId(family: string): string {
  return `LOCAL-${family.slice(0, 4).toUpperCase()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function bodyObject(body: BodyInit | null | undefined): Record<string, unknown> {
  if (typeof body !== 'string') return {};
  try {
    const parsed = JSON.parse(body) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function responseEntityKey(family: string, path: string): string {
  if (family === 'sheets') return 'sheet';
  if (family === 'feedback') return 'feedback';
  if (family === 'clients') return 'client';
  if (family === 'candidates') return 'candidate';
  if (family === 'jobs') return 'job';
  if (family === 'evaluators') return 'evaluator';
  if (family === 'interviews') return 'interview';
  if (family === 'transcripts') return 'transcript';
  if (family === 'reports') return 'report';
  if (family === 'admin' && path.includes('/config')) return 'config';
  return family.replace(/s$/, '');
}

function findExistingEntity(family: string, entityId: string): Record<string, unknown> | undefined {
  const key = arrayKeyForFamily(family);
  if (!key) return undefined;
  const path = family === 'sheets' ? '/feedback/sheets/list' : '/' + family;
  const rows = getAccountSnapshot<Record<string, Record<string, unknown>[]>>(path)?.[key];
  return rows?.find(item => item.id === entityId || item.interviewId === entityId || item.interview_id === entityId);
}

function listAccountEntities(data: AccountData, family: string): Array<Record<string, unknown>> {
  const key = arrayKeyForFamily(family);
  if (!key) return [];
  const snapshotPath = family === 'sheets' ? '/feedback/sheets/list' : `/${family}`;
  const base = Object.entries(data.snapshots).find(([path, value]) =>
    path.split('?')[0] === snapshotPath && value && typeof value === 'object' && Array.isArray((value as Record<string, unknown>)[key])
  )?.[1] as Record<string, unknown> | undefined;
  const rows = Array.isArray(base?.[key]) ? clone(base![key] as Array<Record<string, unknown>>) : [];
  for (const mutation of data.mutations.filter((item) => item.family === family)) {
    const index = rows.findIndex((row) => {
      const id = String(row.id || '');
      const interviewKey = String(row.interviewId || row.interview_id || row.evaluationId || '');
      return id === mutation.entityId || interviewKey === mutation.entityId;
    });
    if (mutation.removed) {
      if (index >= 0) rows.splice(index, 1);
    } else if (mutation.entity) {
      if (index >= 0) rows[index] = { ...rows[index], ...mutation.entity };
      else if (mutation.method === 'POST' || mutation.method === 'PUT' || mutation.method === 'PATCH') {
        rows.unshift(mutation.entity);
      }
    }
  }
  if (family === 'sheets' || family === 'feedback' || family === 'candidates' || family === 'interviews') {
    return mergeSharedIntoRows(family, rows);
  }
  if (family === 'rechecks') {
    return listSharedRechecks() as unknown as Array<Record<string, unknown>>;
  }
  return rows;
}

/** Active-account collection with mutations applied — shared source for mock derived endpoints. */
export function getAccountCollection(family: string): Array<Record<string, unknown>> | null {
  if (!activeAccountId) return null;
  return listAccountEntities(getAccountData(activeAccountId), family);
}

/** Upsert an entity into the account snapshot so Review lists see it without relying only on mutations. */
function upsertAccountSnapshotEntity(
  data: AccountData,
  familyName: 'sheets' | 'feedback' | 'interviews' | 'candidates',
  entity: Record<string, unknown>
): void {
  const snapshotPath =
    familyName === 'sheets'
      ? '/feedback/sheets/list'
      : familyName === 'feedback'
        ? '/feedback'
        : `/${familyName}`;
  const key = arrayKeyForFamily(familyName);
  if (!key) return;
  const existingSnap =
    (data.snapshots[snapshotPath] as Record<string, unknown> | undefined) || { [key]: [] };
  const rows = Array.isArray(existingSnap[key])
    ? clone(existingSnap[key] as Array<Record<string, unknown>>)
    : [];
  const entityId = String(entity.id || '');
  const index = rows.findIndex((row) => String(row.id || '') === entityId);
  if (index >= 0) rows[index] = { ...rows[index], ...entity };
  else rows.unshift(entity);
  data.snapshots[snapshotPath] = { ...existingSnap, [key]: rows };
}

/**
 * Restore the active demo account to the original workspace seed.
 * Clears API mutations/snapshots and the parallel AppState localStorage copy.
 */
export function resetAccountDemoData(): void {
  if (!activeAccountId) throw new Error('Sign in before resetting demo data.');
  const fresh: AccountData = { snapshots: structuredClone(workspace), mutations: [] };
  ensureAdminEvaluatorInAccount(fresh);
  memoryStore.set(activeAccountId, fresh);
  saveAccountData(activeAccountId, fresh);
  clearSharedWorkflowStore();
  try {
    localStorage.removeItem(`sylvaeval_account_state_v1_${encodeURIComponent(activeAccountId)}`);
  } catch {
    // Ignore storage failures; API store reset still applies.
  }
  notifyAccountDataChanged({
    family: 'account',
    path: '/reset',
    method: 'RESET',
    entityId: activeAccountId,
    action: 'reset-demo-data',
  });
}

function validateLocalAssignment(data: AccountData, interviewId: string, payload: Record<string, unknown>): void {
  const evaluatorId = String(payload.evaluatorId || '');
  const start = Date.parse(String(payload.startIso || ''));
  const end = Date.parse(String(payload.endIso || ''));
  if (!evaluatorId || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error('Choose an evaluator and a valid interview time.');
  }
  if (start < Date.now()) {
    throw new Error('Past time slots cannot be edited.');
  }
  const interviews = listAccountEntities(data, 'interviews');
  const conflict = interviews.find((item) => {
    if (String(item.id || '') === interviewId || String(item.evaluatorId || '') !== evaluatorId || !item.scheduledStart) return false;
    const existingStart = Date.parse(String(item.scheduledStart));
    const existingEnd = Date.parse(String(item.scheduledEnd || item.scheduledStart));
    const buffer = Number(item.bufferMins || 0) * 60000;
    return start < existingEnd + buffer && end > existingStart - buffer;
  });
  if (conflict) throw new Error(`Time conflict with ${String(conflict.candidateName || 'another interview')}.`);

  if (payload.allowUnavailableOverride || payload.skipWorkingHoursCheck) return;
  const evaluator = findExistingEntity('evaluators', evaluatorId);
  if (!evaluator) return;
  if (evaluator.availabilityStatus && evaluator.availabilityStatus !== 'Available') {
    throw new Error('The evaluator is currently unavailable.');
  }
  const blockedSlots = Array.isArray(evaluator.slots) ? evaluator.slots as Array<Record<string, unknown>> : [];
  const unavailable = blockedSlots.find((slot) => {
    if (slot.slotType === 'available') return false;
    const slotStart = Date.parse(String(slot.start || ''));
    const slotEnd = Date.parse(String(slot.end || ''));
    return Number.isFinite(slotStart) && Number.isFinite(slotEnd) && start < slotEnd && end > slotStart;
  });
  if (unavailable) throw new Error('The evaluator has blocked time in this slot.');
}

export function validateAccountAssignment(interviewId: string, payload: Record<string, unknown>): { valid: boolean; reason?: string } {
  if (!activeAccountId) return { valid: false, reason: 'No signed-in account is active.' };
  try {
    validateLocalAssignment(getAccountData(activeAccountId), interviewId, payload);
    return { valid: true };
  } catch (error) {
    return { valid: false, reason: error instanceof Error ? error.message : 'The selected time is unavailable.' };
  }
}

const SWAP_REQUESTS_PATH = '/interviews/swap-requests';

const DEMO_SWAP_REQUESTS: Array<Record<string, unknown>> = [
  {
    id: 'SWR-2026-001',
    interviewId: 'INT-2026-107',
    candidateId: 'CND-2026-107',
    candidateName: 'Kabir Mehta',
    appliedPosition: 'Senior Cloud & Kubernetes Engineer',
    clientName: 'Morgan Stanley',
    requestedByEvaluatorId: 'EV-01',
    requestedByEvaluatorName: 'Siddharth Verma',
    requestedEvaluatorId: 'EV-03',
    requestedEvaluatorName: 'Marcus Vance',
    reason: 'Schedule conflict with an overlapping panel already confirmed for the same window.',
    createdAt: '2026-12-16T04:20:00.000Z',
    status: 'Pending Admin Review',
  },
  {
    id: 'SWR-2026-002',
    interviewId: 'INT-2026-007',
    candidateId: 'CND-2026-007',
    candidateName: 'Maya Srinivasan',
    appliedPosition: 'Senior React Engineer',
    clientName: 'Solis Energy Grid',
    requestedByEvaluatorId: 'EV-02',
    requestedByEvaluatorName: 'Priya Subramanian',
    requestedEvaluatorId: 'EV-08',
    requestedEvaluatorName: 'Rina Patel',
    reason: 'Candidate stack is frontend-heavy; requesting a React specialist for a better skill fit.',
    createdAt: '2026-12-16T05:05:00.000Z',
    status: 'Pending Admin Review',
  },
  {
    id: 'SWR-2026-003',
    interviewId: 'INT-2026-106',
    candidateId: 'CND-2026-106',
    candidateName: 'Neha Deshmukh',
    appliedPosition: 'Python Backend Engineer',
    clientName: 'JPMorgan Chase (JPMC)',
    requestedByEvaluatorId: 'EV-04',
    requestedByEvaluatorName: 'Elena Rostova',
    requestedEvaluatorId: 'EV-06',
    requestedEvaluatorName: 'Aisha Khan',
    reason: 'Personal emergency during the scheduled slot; please reassign to an available backend evaluator.',
    createdAt: '2026-12-15T11:40:00.000Z',
    status: 'Approved',
    resolvedBy: 'Meera Nair',
    resolvedAt: '2026-12-15T12:10:00.000Z',
    adminNotes: 'Reassigned to Aisha Khan. Candidate notified by recruiter.',
  },
  {
    id: 'SWR-2026-004',
    interviewId: 'INT-2026-002',
    candidateId: 'CND-2026-002',
    candidateName: 'Sophia Alvarez',
    appliedPosition: 'Lead React & Node.js Engineer',
    clientName: 'JPMorgan Chase (JPMC)',
    requestedByEvaluatorId: 'EV-02',
    requestedByEvaluatorName: 'Priya Subramanian',
    requestedEvaluatorId: 'EV-07',
    requestedEvaluatorName: 'Oliver Grant',
    reason: 'Requested switch to a cloud-focused evaluator without matching frontend depth.',
    createdAt: '2026-12-14T09:15:00.000Z',
    status: 'Declined',
    resolvedBy: 'Meera Nair',
    resolvedAt: '2026-12-14T10:00:00.000Z',
    adminNotes: 'Declined — replacement skill fit was insufficient for the React/Node panel.',
  },
  {
    id: 'SWR-2026-005',
    interviewId: 'INT-2026-009',
    candidateId: 'CND-2026-009',
    candidateName: 'Devansh Joshi',
    appliedPosition: 'Backend Microservices Lead',
    clientName: 'Infosys',
    requestedByEvaluatorId: 'EV-01',
    requestedByEvaluatorName: 'Siddharth Verma',
    requestedEvaluatorId: 'EV-10',
    requestedEvaluatorName: 'Gareth Pritchard',
    reason: 'Overlapping client delivery commitment; requesting another Java/microservices evaluator.',
    createdAt: '2026-12-17T08:15:00.000Z',
    status: 'Pending Admin Review',
  },
  {
    id: 'SWR-2026-006',
    interviewId: 'INT-2026-010',
    candidateId: 'CND-2026-010',
    candidateName: 'Ethan Morales',
    appliedPosition: 'Cloud Security Architect',
    clientName: 'Veridian Financial',
    requestedByEvaluatorId: 'EV-05',
    requestedByEvaluatorName: 'Alistair Finch',
    requestedEvaluatorId: 'EV-03',
    requestedEvaluatorName: 'Marcus Vance',
    reason: 'Better cloud security depth available with Marcus for this IAM/OWASP panel.',
    createdAt: '2026-12-17T09:40:00.000Z',
    status: 'Pending Admin Review',
  },
  {
    id: 'SWR-2026-007',
    interviewId: 'INT-2026-105',
    candidateId: 'CND-2026-105',
    candidateName: 'Vikramaditya Rao',
    appliedPosition: 'Senior Django & AWS Platform Engineer',
    clientName: 'Infosys',
    requestedByEvaluatorId: 'EV-01',
    requestedByEvaluatorName: 'Siddharth Verma',
    requestedEvaluatorId: 'EV-04',
    requestedEvaluatorName: 'Elena Rostova',
    reason: 'Django/Python specialty fit is stronger with Elena for this panel.',
    createdAt: '2026-12-16T14:05:00.000Z',
    status: 'Approved',
    resolvedBy: 'Meera Nair',
    resolvedAt: '2026-12-16T15:20:00.000Z',
    adminNotes: 'Approved — reassigned to Elena Rostova.',
  },
  {
    id: 'SWR-2026-008',
    interviewId: 'INT-2026-001',
    candidateId: 'CND-2026-001',
    candidateName: 'Aarav Kulkarni',
    appliedPosition: 'Senior Python & FastAPI Engineer',
    clientName: 'Infosys',
    requestedByEvaluatorId: 'EV-04',
    requestedByEvaluatorName: 'Elena Rostova',
    requestedEvaluatorId: 'EV-06',
    requestedEvaluatorName: 'Aisha Khan',
    reason: 'Requested a different evaluator without a clear skill mismatch.',
    createdAt: '2026-12-13T11:00:00.000Z',
    status: 'Declined',
    resolvedBy: 'Meera Nair',
    resolvedAt: '2026-12-13T12:30:00.000Z',
    adminNotes: 'Rejected — current evaluator remains the best skill match.',
  },
  {
    id: 'SWR-2026-009',
    interviewId: 'INT-2026-004',
    candidateId: 'CND-2026-004',
    candidateName: 'Rohan Malhotra',
    appliedPosition: 'Staff Python Backend Engineer',
    clientName: 'Infosys',
    requestedByEvaluatorId: 'EV-04',
    requestedByEvaluatorName: 'Elena Rostova',
    requestedEvaluatorId: 'EV-01',
    requestedEvaluatorName: 'Siddharth Verma',
    reason: 'Timezone overlap with another panel; requesting IST-based reassignment.',
    createdAt: '2026-12-17T06:50:00.000Z',
    status: 'Pending Admin Review',
  },
];

function readSwapRequestsSnapshot(data: AccountData): Array<Record<string, unknown>> {
  const snap = data.snapshots[SWAP_REQUESTS_PATH] as { swapRequests?: Array<Record<string, unknown>> } | undefined;
  const existing = Array.isArray(snap?.swapRequests) ? snap.swapRequests.map((row) => ({ ...row })) : [];
  const byId = new Map(existing.map((row) => [String(row.id), row]));
  let changed = false;
  DEMO_SWAP_REQUESTS.forEach((demo) => {
    const id = String(demo.id);
    if (!byId.has(id)) {
      byId.set(id, { ...demo });
      changed = true;
    }
  });
  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(String(b.createdAt || 0)).getTime() - new Date(String(a.createdAt || 0)).getTime()
  );
  if (changed || existing.length === 0) {
    data.snapshots[SWAP_REQUESTS_PATH] = { swapRequests: merged };
    if (activeAccountId) saveAccountData(activeAccountId, data);
  }
  return merged.map((row) => ({ ...row }));
}

function writeSwapRequestsSnapshot(data: AccountData, rows: Array<Record<string, unknown>>): void {
  data.snapshots[SWAP_REQUESTS_PATH] = { swapRequests: rows };
}

/** Publish TE Admin rejection/incomplete remarks to Recruiter immediately, using a stable id. */
function publishAdminRemarkDocument(
  data: AccountData,
  interview: Record<string, unknown>,
  kind: 'rejection' | 'incomplete',
  remarks: string,
  now: string
): void {
  const interviewId = String(interview.id || '');
  const cleaned = String(remarks || '').trim();
  if (!interviewId || !cleaned) return;

  const preferredId = kind === 'rejection' ? `FDB-ADMIN-REJECT-${interviewId}` : `FDB-ADMIN-INCOMPLETE-${interviewId}`;
  const remarkKind = kind === 'rejection' ? 'rejection_remarks' : 'incomplete_remarks';
  const rows = listAccountEntities(data, 'feedback');
  const existing =
    rows.find((row) => String(row.id || '') === preferredId) ||
    rows.find(
      (row) =>
        String(row.interviewId || row.evaluationId || '') === interviewId &&
        String(row.submissionSource || '') === 'ADMIN' &&
        (String(row.documentKind || '') === remarkKind ||
          String(row.id || '').includes(kind === 'rejection' ? 'REJECT' : 'INCOMPLETE'))
    ) ||
    {};
  const feedbackId = String(existing.id || preferredId);
  const alreadySubmitted = Boolean(
    existing.id &&
      String(existing.status || '') &&
      String(existing.status || '') !== 'Draft' &&
      String(existing.status || '') !== 'Report Pending'
  );

  const entity: Record<string, unknown> = alreadySubmitted
    ? {
        ...existing,
        id: feedbackId,
        recruiterVisible: true,
        isLocked: true,
        updatedAt: now,
      }
    : {
        ...existing,
        id: feedbackId,
        interviewId,
        evaluationId: interviewId,
        candidateId: String(interview.candidateId || existing.candidateId || ''),
        candidateName: String(interview.candidateName || existing.candidateName || ''),
        clientName: String(interview.clientName || existing.clientName || ''),
        appliedPosition: String(interview.appliedPosition || existing.appliedPosition || ''),
        submissionSource: 'ADMIN',
        documentKind: kind === 'rejection' ? 'rejection_remarks' : 'incomplete_remarks',
        recommendation: kind === 'rejection' ? 'Not Recommended' : 'Incomplete',
        conclusion: kind === 'rejection' ? 'Rejected' : 'Incomplete',
        additionalComments: cleaned,
        remark: cleaned,
        reason: cleaned,
        rejectionRemarks: cleaned,
        incompleteReason: kind === 'incomplete' ? String(interview.incompleteReason || cleaned) : '',
        completionOutcome: kind === 'incomplete' ? 'Incomplete' : 'Completed Successfully',
        candidateDecision: kind === 'rejection' ? 'Rejected' : null,
        status: 'Submitted',
        recruiterVisible: true,
        isLocked: true,
        submittedAt: existing.submittedAt || interview.rejectionRemarksSubmittedAt || now,
        submittedBy:
          existing.submittedBy ||
          interview.rejectionRemarksSubmittedBy ||
          getActiveApiAccountName() ||
          'Technical Evaluator Admin',
        updatedAt: now,
        ...(existing.createdAt ? {} : { createdAt: now }),
      };

  upsertAccountSnapshotEntity(data, 'feedback', entity);
  upsertSharedFeedback(entity);
  data.mutations.push({
    family: 'feedback',
    path: `/feedback/${encodeURIComponent(feedbackId)}`,
    method: existing.id ? 'PATCH' : 'POST',
    entityId: feedbackId,
    entity,
  });
}

/** Persisted TE Admin evaluator switching requests (shared across Workload & Evaluation Request). */
export function getPersistedSwapRequests(): { swapRequests: Array<Record<string, unknown>> } {
  if (!activeAccountId) {
    return { swapRequests: DEMO_SWAP_REQUESTS.map((row) => ({ ...row })) };
  }
  const data = getAccountData(activeAccountId);
  return { swapRequests: readSwapRequestsSnapshot(data) };
}

export function saveLocalApiMutation(path: string, method: string, body: BodyInit | null | undefined): unknown {
  if (!activeAccountId) throw new Error('Sign in before changing account data.');
  const cleanPath = path.split('?')[0];
  const family = inferFamily(cleanPath);
  const segments = cleanPath.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
  const payload = bodyObject(body);
  const data = getAccountData(activeAccountId);

  // Approve / reject evaluator switching request — persist status and reassign on approval.
  if (family === 'interviews' && method === 'POST' && /\/swap-requests\/[^/]+\/resolve$/.test(cleanPath)) {
    const interviewId = String(segments[1] || '');
    const requestId = String(segments[3] || '');
    const status = String(payload.status || '') as 'Approved' | 'Declined';
    if (status !== 'Approved' && status !== 'Declined') {
      throw new Error('Choose Approved or Declined.');
    }
    const now = new Date().toISOString();
    const resolvedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const adminNotes = String(payload.adminNotes || '').trim();
    const rows = readSwapRequestsSnapshot(data);
    const index = rows.findIndex((row) => String(row.id) === requestId);
    const existingRequest = index >= 0 ? rows[index] : null;
    if (!existingRequest) throw new Error('Switching request not found.');
    if (String(existingRequest.status) !== 'Pending Admin Review') {
      throw new Error('This switching request was already resolved.');
    }

    const interview = findExistingEntity('interviews', interviewId) || findExistingEntity('interviews', String(existingRequest.interviewId || '')) || {};
    const resolvedInterviewId = String(interview.id || interviewId || existingRequest.interviewId || '');
    let updatedInterview: Record<string, unknown> = { ...interview, id: resolvedInterviewId };

    if (status === 'Approved') {
      const replacementId = String(
        payload.replacementEvaluatorId || existingRequest.requestedEvaluatorId || ''
      );
      if (!replacementId) throw new Error('Select a replacement evaluator before approving.');
      const replacement = findExistingEntity('evaluators', replacementId) || {};
      const replacementName = String(
        replacement.name || existingRequest.requestedEvaluatorName || payload.replacementEvaluatorName || ''
      );
      updatedInterview = {
        ...updatedInterview,
        evaluatorId: replacementId,
        evaluatorName: replacementName,
        evaluatorEmployeeId: String(replacement.employeeId || ''),
        swapRequest: null,
        status: String(updatedInterview.status || '') === 'Swap Requested' ? 'Scheduled' : (updatedInterview.status || 'Scheduled'),
        adminReassignedAt: now,
        adminReassignReason: adminNotes || String(existingRequest.reason || 'Evaluator switching request approved'),
      };
      data.mutations.push({
        family: 'interviews',
        path: `/interviews/${encodeURIComponent(resolvedInterviewId)}`,
        method: 'PATCH',
        entityId: resolvedInterviewId,
        entity: updatedInterview,
      });

      const candidateId = String(updatedInterview.candidateId || existingRequest.candidateId || '');
      if (candidateId) {
        const candidate = findExistingEntity('candidates', candidateId) || { id: candidateId };
        const linkedCandidate = {
          ...candidate,
          id: candidateId,
          assignedEvaluatorId: replacementId,
          assignedEvaluatorName: replacementName,
        };
        data.mutations.push({
          family: 'candidates',
          path: `/candidates/${encodeURIComponent(candidateId)}`,
          method: 'PATCH',
          entityId: candidateId,
          entity: linkedCandidate,
        });
        patchSharedCandidate(candidateId, {
          assignedEvaluatorId: replacementId,
          assignedEvaluatorName: replacementName,
        });
      }
      patchSharedInterview(resolvedInterviewId, {
        evaluatorId: replacementId,
        evaluatorName: replacementName,
        status: String(updatedInterview.status || 'Scheduled'),
      });

      const historyPath = '/evaluators/switch-history/list';
      const historySnap = (data.snapshots[historyPath] as { history?: Array<Record<string, unknown>> } | undefined) || { history: [] };
      const history = Array.isArray(historySnap.history) ? [...historySnap.history] : [];
      history.unshift({
        id: makeId('swh'),
        interviewId: resolvedInterviewId,
        candidateId: String(updatedInterview.candidateId || existingRequest.candidateId || ''),
        candidateName: String(updatedInterview.candidateName || existingRequest.candidateName || ''),
        appliedPosition: String(updatedInterview.appliedPosition || existingRequest.appliedPosition || ''),
        originalEvaluatorId: String(existingRequest.requestedByEvaluatorId || interview.evaluatorId || ''),
        originalEvaluatorName: String(existingRequest.requestedByEvaluatorName || interview.evaluatorName || ''),
        replacementEvaluatorId: replacementId,
        replacementEvaluatorName: replacementName,
        reason: adminNotes || String(existingRequest.reason || ''),
        switchedAt: now,
        auditDetails: 'Evaluator switching request approved by Technical Evaluator Admin',
        initiatedBy: resolvedBy,
      });
      data.snapshots[historyPath] = { history };
    } else {
      updatedInterview = {
        ...updatedInterview,
        swapRequest: null,
        status: String(updatedInterview.status || '') === 'Swap Requested' ? 'Scheduled' : (updatedInterview.status || 'Scheduled'),
      };
      if (resolvedInterviewId) {
        data.mutations.push({
          family: 'interviews',
          path: `/interviews/${encodeURIComponent(resolvedInterviewId)}`,
          method: 'PATCH',
          entityId: resolvedInterviewId,
          entity: updatedInterview,
        });
      }
    }

    const nextRequest = {
      ...existingRequest,
      status,
      resolvedBy,
      resolvedAt: now,
      adminNotes: adminNotes || existingRequest.adminNotes || '',
      ...(status === 'Approved'
        ? {
            requestedEvaluatorId: String(payload.replacementEvaluatorId || existingRequest.requestedEvaluatorId || ''),
            requestedEvaluatorName: String(
              findExistingEntity('evaluators', String(payload.replacementEvaluatorId || existingRequest.requestedEvaluatorId || ''))?.name
              || existingRequest.requestedEvaluatorName
              || ''
            ),
          }
        : {}),
    };
    if (index >= 0) rows[index] = nextRequest;
    else rows.unshift(nextRequest);
    writeSwapRequestsSnapshot(data, rows);
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'interviews', path: SWAP_REQUESTS_PATH, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entity: updatedInterview, method });
    if (updatedInterview.candidateId) {
      notifyAccountDataChanged({
        family: 'candidates',
        path: `/candidates/${encodeURIComponent(String(updatedInterview.candidateId))}`,
        entityId: String(updatedInterview.candidateId),
        method: 'PATCH',
      });
    }
    return { interview: updatedInterview, swapRequest: nextRequest };
  }

  // Recruiter → TE Admin recheck request
  if (family === 'rechecks' && method === 'POST' && (cleanPath === '/feedback/rechecks' || cleanPath.endsWith('/rechecks'))) {
    const candidateId = String(payload.candidateId || '');
    const evaluationId = String(payload.evaluationId || payload.interviewId || '');
    const reason = String(payload.reason || '').trim();
    if (!candidateId || !evaluationId) throw new Error('Select a candidate evaluation before requesting a recheck.');
    if (!reason) throw new Error('Enter a reason for the recheck request.');

    const existingOpen = listSharedRechecks().find(
      (row) =>
        row.candidateId === candidateId &&
        row.evaluationId === evaluationId &&
        isOpenRecheckStatus(row.status)
    );
    if (existingOpen) {
      throw new Error('A recheck request is already pending for this candidate.');
    }

    const sheets = listAccountEntities(data, 'sheets');
    const feedbackRows = listAccountEntities(data, 'feedback');
    const sheet =
      sheets.find((row) => String(row.evaluationId || '') === evaluationId && String(row.submissionSource || 'EVALUATOR') !== 'ADMIN') ||
      sheets.find((row) => String(row.evaluationId || '') === evaluationId);
    const feedback =
      feedbackRows.find((row) => String(row.interviewId || row.evaluationId || '') === evaluationId && String(row.submissionSource || 'EVALUATOR') !== 'ADMIN') ||
      feedbackRows.find((row) => String(row.interviewId || row.evaluationId || '') === evaluationId);
    const candidate = findExistingEntity('candidates', candidateId) || {};
    const interview = findExistingEntity('interviews', evaluationId) || {};
    const now = new Date().toISOString();
    const record: RecheckRecord = {
      id: makeId('rechecks'),
      candidateId,
      candidateName: String(payload.candidateName || candidate.name || candidate.candidateName || sheet?.candidateName || feedback?.candidateName || ''),
      evaluationId,
      interviewId: evaluationId,
      clientName: String(payload.clientName || candidate.clientName || sheet?.clientName || feedback?.clientName || interview.clientName || ''),
      appliedPosition: String(payload.appliedPosition || candidate.appliedPosition || sheet?.appliedPosition || feedback?.appliedPosition || interview.appliedPosition || ''),
      recruiterId: activeAccountId || undefined,
      recruiterName: getActiveApiAccountName() || String(payload.recruiterName || 'Recruiter'),
      reason,
      requestedAt: now,
      status: 'Recheck Pending',
      sheetId: sheet ? String(sheet.id) : undefined,
      feedbackId: feedback ? String(feedback.id) : undefined,
      history: [{ action: 'Requested', by: getActiveApiAccountName() || 'Recruiter', at: now, reason }],
    };
    upsertSharedRecheck(record);
    patchSharedCandidate(candidateId, {
      evaluationStatus: 'Recheck Pending',
      recheckStatus: 'Recheck Pending',
      recheckReason: reason,
      recheckRequestedAt: now,
      recheckRequestedBy: record.recruiterName,
    });
    patchSharedInterview(evaluationId, {
      recheckStatus: 'Recheck Pending',
      recheckReason: reason,
      recheckRequestedAt: now,
    });
    pushSharedNotification({
      title: 'Recheck requested',
      message: `${record.candidateName}: Recruiter requested a recheck — ${reason}`,
      audience: ['EVALUATOR_ADMIN'],
      candidateId,
      evaluationId,
    });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: record.id, entity: record as unknown as Record<string, unknown>, method });
    return { recheck: record };
  }

  const recheckActionId = (() => {
    if (family !== 'rechecks') return '';
    const recheckIndex = segments.indexOf('rechecks');
    return recheckIndex >= 0 ? String(segments[recheckIndex + 1] || '') : '';
  })();

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/reject')) {
    requireAccountRole(['EVALUATOR_ADMIN'], 'Only Technical Evaluator Admin can reject a re-evaluation request.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'Recheck Pending' && existing.status !== 'In Review') {
      throw new Error('This re-evaluation request can no longer be rejected.');
    }
    const reason = String(payload.reason || payload.comments || '').trim();
    if (!reason) throw new Error('Enter a rejection reason.');
    const now = new Date().toISOString();
    const rejectedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const updated: RecheckRecord = {
      ...existing,
      status: 'Rejected',
      decision: 'Rejected',
      decidedAt: now,
      decidedBy: rejectedBy,
      decisionComments: reason,
      rejectionReason: reason,
      rejectedBy,
      rejectedAt: now,
      history: appendRecheckHistory(existing, { action: 'Rejected', by: rejectedBy, at: now, reason }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, {
      recheckStatus: 'Rejected',
      recheckDecision: 'Rejected',
      recheckDecidedAt: now,
      recheckDecidedBy: rejectedBy,
      recheckRejectionReason: reason,
    });
    patchSharedInterview(existing.evaluationId, {
      recheckStatus: 'Rejected',
      recheckDecidedAt: now,
      recheckDecidedBy: rejectedBy,
      recheckRejectionReason: reason,
    });
    pushSharedNotification({
      title: 'Re-Evaluation rejected',
      message: `${existing.candidateName}: TE Admin rejected the Re-Evaluation — ${reason}`,
      audience: ['RECRUITER'],
      candidateId: existing.candidateId,
      evaluationId: existing.evaluationId,
    });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/start-review')) {
    requireAccountRole(['EVALUATOR_ADMIN'], 'Only Technical Evaluator Admin can review a re-evaluation request.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'Recheck Pending' && existing.status !== 'In Review') {
      throw new Error('This re-evaluation request is not available for review.');
    }
    const now = new Date().toISOString();
    const reviewedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const updated: RecheckRecord = {
      ...existing,
      status: 'In Review',
      reviewStartedAt: existing.reviewStartedAt || now,
      reviewStartedBy: existing.reviewStartedBy || reviewedBy,
      history:
        existing.status === 'In Review'
          ? existing.history
          : appendRecheckHistory(existing, { action: 'Review started', by: reviewedBy, at: now }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, { recheckStatus: 'In Review' });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/sheet')) {
    requireAccountRole(['EVALUATOR_ADMIN'], 'Only Technical Evaluator Admin can edit the re-evaluation sheet.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'In Review' && existing.status !== 'Recheck Pending') {
      throw new Error('The technical evaluation sheet can only be edited during review.');
    }
    const sheet = findSheetForRecheck(data, existing);
    if (!sheet) throw new Error('No technical evaluation sheet found for this interview.');
    const now = new Date().toISOString();
    const editedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const criteria = Array.isArray(payload.criteria) ? (payload.criteria as Array<Record<string, unknown>>) : (Array.isArray(sheet.criteria) ? sheet.criteria as Array<Record<string, unknown>> : []);
    const priorVersions = Array.isArray(sheet.versions) ? [...(sheet.versions as Array<Record<string, unknown>>)] : [];
    const nextVersion = Number(sheet.currentVersion || priorVersions.length || 1) + 1;
    const updatedSheet: Record<string, unknown> = {
      ...sheet,
      criteria,
      overallRating: payload.overallRating !== undefined ? Number(payload.overallRating) : overallFromCriteria(criteria),
      finalRecommendation: payload.finalRecommendation !== undefined ? payload.finalRecommendation : sheet.finalRecommendation,
      strengths: payload.strengths !== undefined ? payload.strengths : sheet.strengths,
      areasOfImprovement: payload.areasOfImprovement !== undefined ? payload.areasOfImprovement : sheet.areasOfImprovement,
      additionalComments: payload.additionalComments !== undefined ? payload.additionalComments : sheet.additionalComments,
      problemStatements: Array.isArray(payload.problemStatements) ? payload.problemStatements : sheet.problemStatements,
      currentVersion: nextVersion,
      versions: [
        ...priorVersions,
        {
          id: `SHV-${String(sheet.id)}-${nextVersion}`,
          version: nextVersion,
          submittedAt: now,
          submittedBy: editedBy,
          reportStatus: sheet.reportStatus || sheet.status || 'Submitted',
          overallRating: payload.overallRating !== undefined ? Number(payload.overallRating) : overallFromCriteria(criteria),
          criteria,
          reviewComments: 'Updated during Re-Evaluation review',
        },
      ],
      reviewHistory: [
        ...(Array.isArray(sheet.reviewHistory) ? sheet.reviewHistory as Array<Record<string, unknown>> : []),
        { action: 'Re-Evaluation edit', by: editedBy, at: now, recheckId: existing.id },
      ],
      updatedAt: now,
      reevaluationEditedAt: now,
      reevaluationEditedBy: editedBy,
      recheckId: existing.id,
    };
    upsertSharedSheet(updatedSheet);
    const updated: RecheckRecord = {
      ...existing,
      status: existing.status === 'Recheck Pending' ? 'In Review' : existing.status,
      sheetId: String(sheet.id),
      history: appendRecheckHistory(existing, { action: 'Sheet updated', by: editedBy, at: now }),
    };
    upsertSharedRecheck(updated);
    notifyAccountDataChanged({ family: 'sheets', path: `/feedback/sheets/${encodeURIComponent(String(sheet.id))}`, entityId: String(sheet.id), entity: updatedSheet, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated, sheet: updatedSheet };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/send-to-recruiter')) {
    requireAccountRole(['EVALUATOR_ADMIN'], 'Only Technical Evaluator Admin can send a reviewed re-evaluation to the recruiter.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'In Review') throw new Error('Review the recording and technical sheet before sending to the recruiter.');
    const sheet = findSheetForRecheck(data, existing);
    if (!sheet) throw new Error('No technical evaluation sheet found for this interview.');
    const now = new Date().toISOString();
    const sentBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const updatedSheet = {
      ...sheet,
      recruiterVisible: true,
      reportStatus: 'Forwarded to Recruiter',
      forwardedAt: now,
      forwardedBy: sentBy,
      reevaluationReviewed: true,
      recheckId: existing.id,
      updatedAt: now,
    };
    upsertSharedSheet(updatedSheet);
    const updated: RecheckRecord = {
      ...existing,
      status: 'Reviewed',
      reviewedBy: sentBy,
      reviewedAt: now,
      sentToRecruiterAt: now,
      sentToRecruiterBy: sentBy,
      sheetId: String(sheet.id),
      history: appendRecheckHistory(existing, { action: 'Sent to Recruiter', by: sentBy, at: now }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, {
      recheckStatus: 'Reviewed',
      reevaluationReviewed: true,
      reevaluationReviewedAt: now,
    });
    patchSharedInterview(existing.evaluationId, {
      recheckStatus: 'Reviewed',
      reevaluationReviewed: true,
    });
    pushSharedNotification({
      title: 'Re-Evaluation review completed',
      message: `${existing.candidateName}: TE Admin completed the Re-Evaluation review and sent the updated technical sheet.`,
      audience: ['RECRUITER'],
      candidateId: existing.candidateId,
      evaluationId: existing.evaluationId,
    });
    notifyAccountDataChanged({ family: 'sheets', path: `/feedback/sheets/${encodeURIComponent(String(sheet.id))}`, entityId: String(sheet.id), entity: updatedSheet, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated, sheet: updatedSheet };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/reinterview') && !cleanPath.includes('/reinterview/')) {
    requireAccountRole(['EVALUATOR_ADMIN'], 'Only Technical Evaluator Admin can request a re-interview.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'In Review') throw new Error('Review the recording and technical sheet before requesting a re-interview.');
    const reason = String(payload.reason || payload.comments || '').trim();
    const now = new Date().toISOString();
    const requestedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const updated: RecheckRecord = {
      ...existing,
      status: 'Pending Recruiter Approval',
      reinterviewReason: reason,
      reinterviewRequestedAt: now,
      reinterviewRequestedBy: requestedBy,
      history: appendRecheckHistory(existing, { action: 'Re-interview requested', by: requestedBy, at: now, reason: reason || undefined }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, {
      recheckStatus: 'Pending Recruiter Approval',
      reinterviewReason: reason,
    });
    pushSharedNotification({
      title: 'Re-interview requested',
      message: `${existing.candidateName}: TE Admin requested a re-interview${reason ? ` — ${reason}` : ''}`,
      audience: ['RECRUITER'],
      candidateId: existing.candidateId,
      evaluationId: existing.evaluationId,
    });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/reinterview/decide')) {
    requireAccountRole(['RECRUITER'], 'Only the Recruiter can accept or reject a re-interview request.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'Pending Recruiter Approval') throw new Error('This re-interview request is not awaiting recruiter approval.');
    const decision = String(payload.decision || '') as 'Accepted' | 'Rejected';
    if (decision !== 'Accepted' && decision !== 'Rejected') throw new Error('Choose Accept or Reject.');
    const reason = String(payload.reason || payload.comments || '').trim();
    if (decision === 'Rejected' && !reason) throw new Error('Enter a rejection reason.');
    const now = new Date().toISOString();
    const decidedBy = getActiveApiAccountName() || 'Recruiter';

    if (decision === 'Rejected') {
      const updated: RecheckRecord = {
        ...existing,
        status: 'Re-interview Rejected',
        recruiterDecision: 'Rejected',
        recruiterDecisionReason: reason,
        recruiterDecidedAt: now,
        recruiterDecidedBy: decidedBy,
        history: appendRecheckHistory(existing, { action: 'Re-interview rejected', by: decidedBy, at: now, reason }),
      };
      upsertSharedRecheck(updated);
      patchSharedCandidate(existing.candidateId, {
        recheckStatus: 'Re-interview Rejected',
        reinterviewRejectionReason: reason,
      });
      pushSharedNotification({
        title: 'Re-interview rejected',
        message: `${existing.candidateName}: Recruiter rejected the re-interview — ${reason}`,
        audience: ['EVALUATOR_ADMIN'],
        candidateId: existing.candidateId,
        evaluationId: existing.evaluationId,
      });
      notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
      return { recheck: updated };
    }

    const original = findExistingEntity('interviews', existing.evaluationId) || {};
    const reevaluationInterviewId = `INT-REINT-${existing.id}`;
    const alreadyCreated = findExistingEntity('interviews', reevaluationInterviewId);
    const reevaluationInterview: Record<string, unknown> = alreadyCreated || {
      ...original,
      id: reevaluationInterviewId,
      candidateId: existing.candidateId,
      candidateName: existing.candidateName || original.candidateName || '',
      candidateEmail: original.candidateEmail || '',
      candidatePhone: original.candidatePhone || '',
      clientId: original.clientId || '',
      clientName: existing.clientName || original.clientName || '',
      appliedPosition: existing.appliedPosition || original.appliedPosition || '',
      requiredSkills: Array.isArray(original.requiredSkills) ? original.requiredSkills : [],
      evaluatorId: null,
      evaluatorName: null,
      evaluatorEmployeeId: null,
      status: 'Evaluation Requested',
      scheduledStart: null,
      scheduledEnd: null,
      durationMins: Number(original.durationMins || 60),
      timezone: String(original.timezone || 'Asia/Kolkata'),
      meetingPlatform: null,
      meetingLink: null,
      recruiterInviteLink: null,
      startedAt: null,
      completedAt: null,
      completionOutcome: null,
      candidateDecision: null,
      incompleteReason: null,
      rejectionRemarks: null,
      transcriptId: null,
      transcriptStatus: null,
      adminEvaluationStatus: 'Pending',
      adminFeedbackStatus: 'Pending',
      adminSentToReview: false,
      reevaluation: true,
      reinterview: true,
      reevaluationReason: existing.reinterviewReason || existing.reason,
      recheckId: existing.id,
      originalEvaluationId: existing.evaluationId,
      requestedAt: now,
    };
    if (!alreadyCreated) patchSharedInterview(reevaluationInterviewId, reevaluationInterview);
    const updated: RecheckRecord = {
      ...existing,
      status: 'Accepted',
      recruiterDecision: 'Accepted',
      recruiterDecidedAt: now,
      recruiterDecidedBy: decidedBy,
      reevaluationInterviewId,
      history: appendRecheckHistory(existing, { action: 'Re-interview accepted', by: decidedBy, at: now }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, {
      evaluationStatus: 'Evaluation Requested',
      interviewId: reevaluationInterviewId,
      assignedEvaluatorId: null,
      assignedEvaluatorName: null,
      scheduledStart: null,
      recheckStatus: 'Accepted',
      reevaluationInterviewId,
      originalEvaluationId: existing.evaluationId,
    });
    pushSharedNotification({
      title: 'Re-interview accepted',
      message: `${existing.candidateName}: Recruiter accepted the re-interview. Schedule the new interview, then TE Admin can assign it from Evaluation Request.`,
      audience: ['RECRUITER', 'EVALUATOR_ADMIN'],
      candidateId: existing.candidateId,
      evaluationId: reevaluationInterviewId,
    });
    notifyAccountDataChanged({ family: 'interviews', path: `/interviews/${encodeURIComponent(reevaluationInterviewId)}`, entityId: reevaluationInterviewId, entity: reevaluationInterview, method: 'POST' });
    notifyAccountDataChanged({ family: 'candidates', path: `/candidates/${encodeURIComponent(existing.candidateId)}`, entityId: existing.candidateId, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated, interview: reevaluationInterview };
  }

  if (family === 'rechecks' && method === 'POST' && cleanPath.endsWith('/reinterview/schedule')) {
    requireAccountRole(['RECRUITER'], 'Only the Recruiter can schedule a re-interview.');
    const existing = getSharedRecheck(recheckActionId);
    if (!existing) throw new Error('Re-evaluation request not found.');
    if (existing.status !== 'Accepted') throw new Error('Accept the re-interview request before scheduling.');
    const interviewId = String(existing.reevaluationInterviewId || '');
    if (!interviewId) throw new Error('The re-interview request has not been created yet.');
    const scheduledStart = String(payload.scheduledStart || '').trim();
    if (!scheduledStart) throw new Error('Choose a date and time for the re-interview.');
    const interview = findExistingEntity('interviews', interviewId) || {};
    if (String(interview.originalEvaluationId || '') === interviewId) {
      throw new Error('The original interview cannot be overwritten.');
    }
    const durationMins = Number(payload.durationMins || interview.durationMins || 60);
    const start = new Date(scheduledStart);
    if (Number.isNaN(start.getTime())) throw new Error('Choose a valid re-interview date and time.');
    const end = new Date(start.getTime() + durationMins * 60 * 1000);
    const now = new Date().toISOString();
    const scheduledBy = getActiveApiAccountName() || 'Recruiter';
    const updatedInterview = {
      ...interview,
      id: interviewId,
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
      durationMins,
      timezone: String(payload.timezone || interview.timezone || 'Asia/Kolkata'),
      instructions: String(payload.instructions || interview.instructions || existing.reinterviewReason || ''),
      status: interview.evaluatorId ? 'Scheduled' : 'Evaluation Requested',
      reevaluation: true,
      reinterview: true,
      originalEvaluationId: existing.evaluationId,
      recheckId: existing.id,
    };
    patchSharedInterview(interviewId, updatedInterview);
    const updated: RecheckRecord = {
      ...existing,
      scheduledStart: start.toISOString(),
      history: appendRecheckHistory(existing, {
        action: 'Re-interview scheduled',
        by: scheduledBy,
        at: now,
        details: start.toISOString(),
      }),
    };
    upsertSharedRecheck(updated);
    patchSharedCandidate(existing.candidateId, {
      interviewId,
      scheduledStart: start.toISOString(),
      evaluationStatus: interview.evaluatorId ? 'Scheduled' : 'Evaluation Requested',
      originalEvaluationId: existing.evaluationId,
    });
    pushSharedNotification({
      title: 'Re-interview scheduled',
      message: `${existing.candidateName}: Recruiter scheduled the re-interview. The candidate is ready on Evaluation Request.`,
      audience: ['EVALUATOR_ADMIN'],
      candidateId: existing.candidateId,
      evaluationId: interviewId,
    });
    notifyAccountDataChanged({ family: 'interviews', path: `/interviews/${encodeURIComponent(interviewId)}`, entityId: interviewId, entity: updatedInterview, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'candidates', path: `/candidates/${encodeURIComponent(existing.candidateId)}`, entityId: existing.candidateId, method: 'PATCH' });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    return { recheck: updated, interview: updatedInterview };
  }

  // MAIN_ADMIN Selected / Rejected on a recheck
  if (family === 'rechecks' && cleanPath.includes('/decide')) {
    requireAccountRole(['MAIN_ADMIN'], 'Use Review or Reject for Technical Evaluator Admin re-evaluation requests.');
    const recheckId =
      segments[segments.length - 1] === 'decide'
        ? String(segments[segments.length - 2] || '')
        : String(segments[2] || '');
    const decision = String(payload.decision || '') as RecheckRecord['decision'];
    if (decision !== 'Selected' && decision !== 'Rejected') {
      throw new Error('Choose Selected or Rejected.');
    }
    const existing = listSharedRechecks().find((row) => row.id === recheckId);
    if (!existing) throw new Error('Recheck request not found.');
    if (existing.status !== 'Recheck Pending') throw new Error('This recheck was already decided.');
    const comments = String(payload.comments || '').trim();
    if (!comments) throw new Error('Enter a reason before confirming.');
    const now = new Date().toISOString();
    const decidedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';

    if (decision === 'Selected') {
      const assigneeEvaluatorId = String(payload.assigneeEvaluatorId || '').trim();
      if (!assigneeEvaluatorId) throw new Error('Assign this Re-Evaluation to an evaluator.');
      const evaluator = findExistingEntity('evaluators', assigneeEvaluatorId) || {};
      const assigneeEvaluatorName = String(
        payload.assigneeEvaluatorName || evaluator.name || (assigneeEvaluatorId === 'EV-ADMIN' ? 'Meera Nair' : 'Evaluator')
      );
      const original = findExistingEntity('interviews', existing.evaluationId) || {};
      const reevaluationInterviewId = `INT-REEVAL-${existing.id}`;
      const start = new Date(Date.now() + 60 * 60 * 1000);
      const end = new Date(start.getTime() + Number(original.durationMins || 60) * 60 * 1000);
      const meetingLink = String(
        original.meetingLink || original.recruiterInviteLink || 'https://teams.microsoft.com/l/meetup-join/reevaluation'
      );
      const reevaluationInterview: Record<string, unknown> = {
        ...original,
        id: reevaluationInterviewId,
        candidateId: existing.candidateId,
        candidateName: existing.candidateName || original.candidateName || '',
        candidateEmail: original.candidateEmail || '',
        candidatePhone: original.candidatePhone || '',
        clientId: original.clientId || '',
        clientName: existing.clientName || original.clientName || '',
        appliedPosition: existing.appliedPosition || original.appliedPosition || '',
        requiredSkills: Array.isArray(original.requiredSkills) ? original.requiredSkills : [],
        evaluatorId: assigneeEvaluatorId,
        evaluatorName: assigneeEvaluatorName,
        evaluatorEmployeeId: String(evaluator.employeeId || (assigneeEvaluatorId === 'EV-ADMIN' ? 'EMP-TE-ADMIN' : '')),
        status: 'Scheduled',
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        durationMins: Number(original.durationMins || 60),
        timezone: String(original.timezone || 'Asia/Kolkata'),
        meetingPlatform: original.meetingPlatform || 'Microsoft Teams',
        meetingLink,
        recruiterInviteLink: original.recruiterInviteLink || meetingLink,
        startedAt: null,
        completedAt: null,
        completionOutcome: null,
        candidateDecision: null,
        incompleteReason: null,
        rejectionRemarks: null,
        reevaluation: true,
        reevaluationReason: comments,
        recheckId: existing.id,
        originalEvaluationId: existing.evaluationId,
        requestedAt: now,
      };
      patchSharedInterview(reevaluationInterviewId, reevaluationInterview);
      const updated: RecheckRecord = {
        ...existing,
        status: 'Selected',
        decision: 'Selected',
        decidedAt: now,
        decidedBy,
        decisionComments: comments,
        assigneeEvaluatorId,
        assigneeEvaluatorName,
        reevaluationInterviewId,
      };
      upsertSharedRecheck(updated);
      patchSharedCandidate(existing.candidateId, {
        evaluationStatus: 'Re-Evaluation',
        recheckStatus: 'Selected',
        recheckDecision: 'Selected',
        recheckDecidedAt: now,
        recheckDecidedBy: decidedBy,
        recheckAssigneeEvaluatorId: assigneeEvaluatorId,
        recheckAssigneeEvaluatorName: assigneeEvaluatorName,
        reevaluationInterviewId,
        reevaluationReason: comments,
      });
      patchSharedInterview(existing.evaluationId, {
        recheckStatus: 'Selected',
        recheckDecidedAt: now,
        recheckDecidedBy: decidedBy,
        recheckAssigneeEvaluatorId: assigneeEvaluatorId,
        reevaluationInterviewId,
      });
      pushSharedNotification({
        title: 'Re-Evaluation assigned',
        message: `${existing.candidateName}: assigned to ${assigneeEvaluatorName} for Re-Evaluation — ${comments}`,
        audience: assigneeEvaluatorId === 'EV-ADMIN' ? ['EVALUATOR_ADMIN'] : ['EVALUATOR'],
        candidateId: existing.candidateId,
        evaluationId: reevaluationInterviewId,
      });
      notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
      notifyAccountDataChanged({ family: 'interviews', path: `/interviews/${encodeURIComponent(reevaluationInterviewId)}`, entityId: reevaluationInterviewId, entity: reevaluationInterview, method: 'POST' });
      return { recheck: updated, interview: reevaluationInterview };
    }

    const updated: RecheckRecord = {
      ...existing,
      status: 'Rejected',
      decision: 'Rejected',
      decidedAt: now,
      decidedBy,
      decisionComments: comments,
    };
    upsertSharedRecheck(updated);
    const rejectionFeedback = {
      id: `FDB-REEVAL-REJECT-${existing.id}`,
      interviewId: existing.evaluationId,
      evaluationId: existing.evaluationId,
      candidateId: existing.candidateId,
      candidateName: existing.candidateName,
      clientName: existing.clientName || '',
      appliedPosition: existing.appliedPosition || '',
      submissionSource: 'ADMIN',
      documentKind: 'rejection_remarks',
      recommendation: 'Not Recommended',
      conclusion: 'Rejected',
      additionalComments: comments,
      remark: comments,
      reason: comments,
      rejectionRemarks: comments,
      candidateDecision: 'Rejected',
      status: 'Forwarded to Recruiter',
      recruiterVisible: true,
      isLocked: true,
      submittedAt: now,
      submittedBy: decidedBy,
      forwardedAt: now,
      forwardedBy: decidedBy,
      updatedAt: now,
    };
    upsertSharedFeedback(rejectionFeedback);
    patchSharedCandidate(existing.candidateId, {
      evaluationStatus: 'Rejected',
      recheckStatus: 'Rejected',
      recheckDecision: 'Rejected',
      recheckDecidedAt: now,
      recheckDecidedBy: decidedBy,
      candidateDecision: 'Rejected',
      rejectionRemarks: comments,
    });
    patchSharedInterview(existing.evaluationId, {
      candidateDecision: 'Rejected',
      recheckStatus: 'Rejected',
      recheckDecidedAt: now,
      recheckDecidedBy: decidedBy,
      rejectionRemarks: comments,
    });
    pushSharedNotification({
      title: 'Re-Evaluation rejected',
      message: `${existing.candidateName}: TE Admin rejected the Re-Evaluation — ${comments}`,
      audience: ['RECRUITER'],
      candidateId: existing.candidateId,
      evaluationId: existing.evaluationId,
    });
    notifyAccountDataChanged({ family: 'rechecks', path: cleanPath, entityId: updated.id, entity: updated as unknown as Record<string, unknown>, method });
    notifyAccountDataChanged({ family: 'feedback', path: `/feedback/${encodeURIComponent(String(rejectionFeedback.id))}`, entityId: rejectionFeedback.id, entity: rejectionFeedback, method: 'POST' });
    return { recheck: updated };
  }

  if (family === 'interviews' && cleanPath.endsWith('/assign')) {
    const assignmentId = cleanPath.split('/').filter(Boolean)[1] || '';
    validateLocalAssignment(data, assignmentId, payload);
  }

  if (cleanPath === '/evaluators/switch-candidate') {
    const interviewId = String(payload.interviewId || '');
    const interview = findExistingEntity('interviews', interviewId) || {};
    const replacementId = String(payload.replacementEvaluatorId || '');
    const replacement = findExistingEntity('evaluators', replacementId) || {};
    const originalId = String(interview.evaluatorId || '');
    const originalName = String(interview.evaluatorName || '');
    const now = new Date().toISOString();
    const reason = String(payload.reason || 'Admin-initiated reassignment');
    const adminInitiated = Boolean(payload.adminInitiated);

    if (adminInitiated) {
      if (!interviewId || !replacementId) throw new Error('Select a candidate interview and replacement evaluator.');
      if (replacementId === originalId) throw new Error('Choose a different evaluator than the current assignee.');

      const updatedInterview = {
        ...interview,
        id: interviewId,
        evaluatorId: replacementId,
        evaluatorName: String(replacement.name || payload.replacementEvaluatorName || ''),
        evaluatorEmployeeId: String(replacement.employeeId || ''),
        swapRequest: null,
        status: String(interview.status || '') === 'Swap Requested' ? 'Scheduled' : (interview.status || 'Scheduled'),
        adminReassignedAt: now,
        adminReassignReason: reason,
      };
      data.mutations.push({
        family: 'interviews',
        path: `/interviews/${encodeURIComponent(interviewId)}`,
        method: 'PATCH',
        entityId: interviewId,
        entity: updatedInterview,
      });

      const candidateId = String(interview.candidateId || '');
      if (candidateId) {
        const candidate = findExistingEntity('candidates', candidateId) || { id: candidateId };
        const linkedCandidate = {
          ...candidate,
          id: candidateId,
          assignedEvaluatorId: replacementId,
          assignedEvaluatorName: String(replacement.name || ''),
        };
        data.mutations.push({
          family: 'candidates',
          path: `/candidates/${encodeURIComponent(candidateId)}`,
          method: 'PATCH',
          entityId: candidateId,
          entity: linkedCandidate,
        });
      }

      const historyPath = '/evaluators/switch-history/list';
      const historySnap = (data.snapshots[historyPath] as { history?: Array<Record<string, unknown>> } | undefined) || { history: [] };
      const history = Array.isArray(historySnap.history) ? [...historySnap.history] : [];
      history.unshift({
        id: makeId('swh'),
        interviewId,
        candidateId,
        candidateName: String(interview.candidateName || ''),
        appliedPosition: String(interview.appliedPosition || ''),
        originalEvaluatorId: originalId,
        originalEvaluatorName: originalName,
        replacementEvaluatorId: replacementId,
        replacementEvaluatorName: String(replacement.name || ''),
        reason,
        switchedAt: now,
        auditDetails: 'Admin-initiated direct reassignment (no evaluator request required)',
        initiatedBy: 'Technical Evaluator Admin',
      });
      data.snapshots[historyPath] = { history };

      saveAccountData(activeAccountId, data);
      notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entity: updatedInterview, method });
      if (candidateId) {
        notifyAccountDataChanged({
          family: 'candidates',
          path: `/candidates/${encodeURIComponent(candidateId)}`,
          entityId: candidateId,
          method: 'PATCH',
        });
      }
      return {
        ok: true,
        adminInitiated: true,
        replacementEvaluatorId: replacementId,
        originalEvaluatorId: originalId,
        interview: updatedInterview,
      };
    }

    // Evaluator-initiated switch: create a pending request (existing workflow).
    const swapRequest = {
      id: makeId('swap'),
      interviewId,
      candidateId: String(interview.candidateId || ''),
      candidateName: String(interview.candidateName || ''),
      appliedPosition: String(interview.appliedPosition || ''),
      clientName: String(interview.clientName || ''),
      requestedByEvaluatorId: originalId,
      requestedByEvaluatorName: originalName,
      requestedEvaluatorId: replacementId,
      requestedEvaluatorName: String(replacement.name || payload.replacementEvaluatorName || ''),
      reason,
      createdAt: now,
      status: 'Pending Admin Review',
    };
    data.mutations.push({
      family: 'interviews', path: cleanPath, method, entityId: interviewId,
      entity: { ...interview, status: 'Swap Requested', swapRequest },
    });
    const swapRows = readSwapRequestsSnapshot(data);
    swapRows.unshift(swapRequest);
    writeSwapRequestsSnapshot(data, swapRows);
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entity: data.mutations[data.mutations.length - 1].entity, method });
    notifyAccountDataChanged({ family: 'interviews', path: SWAP_REQUESTS_PATH, method: 'POST' });
    return { ok: true, replacementEvaluatorId: replacementId, originalEvaluatorId: originalId, swapRequest };
  }

  // TE Admin My Evaluations — forward Selected sheet or Rejected remarks to Recruiter.
  if (family === 'interviews' && cleanPath.endsWith('/admin-forward-recruiter')) {
    const interviewId = String(segments[1] || '');
    if (!interviewId) throw new Error('Interview id is required.');
    const interview = findExistingEntity('interviews', interviewId) || { id: interviewId };
    if (interview.adminForwardedToRecruiter) {
      throw new Error('This evaluation was already forwarded to the Recruiter.');
    }
    const now = new Date().toISOString();
    const forwardedBy = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const candidateId = String(interview.candidateId || '');
    const candidateName = String(interview.candidateName || '');
    const incomplete = String(interview.completionOutcome || '') === 'Incomplete';
    const decision =
      incomplete
        ? 'Incomplete'
        : String(interview.candidateDecision || '') === 'Rejected'
          ? 'Rejected'
          : String(interview.candidateDecision || '') === 'Selected'
            ? 'Selected'
            : 'Selected';
    const rejectionRemarks = String(
      interview.rejectionRemarks || interview.notes || interview.incompleteReason || ''
    ).trim();
    const sheetRows = listAccountEntities(data, 'sheets');

    const adminSheet = sheetRows.find((sheet) => {
      const matchesInterview =
        String(sheet.evaluationId || sheet.evaluation_id || '') === interviewId ||
        String(sheet.id || '') === `TES-ADMIN-${interviewId}`;
      return (
        matchesInterview &&
        String(sheet.submissionSource || 'EVALUATOR') === 'ADMIN' &&
        String(sheet.status || '') === 'Submitted'
      );
    });

    if (decision === 'Selected' && !adminSheet) {
      throw new Error('Submit the Technical Evaluation Sheet before forwarding to the Recruiter.');
    }
    if (decision === 'Rejected' && !rejectionRemarks) {
      throw new Error('Submit Rejection Remarks before forwarding to the Recruiter.');
    }
    if (decision === 'Incomplete' && !rejectionRemarks) {
      throw new Error('Submit Incomplete Remarks before forwarding to the Recruiter.');
    }
    if (adminSheet?.forwardedAt && decision === 'Selected') {
      throw new Error('This evaluation was already forwarded to the Recruiter.');
    }

    const sheetIds: string[] = [];
    const feedbackIds: string[] = [];

    if (decision === 'Selected' && adminSheet) {
      const sheetId = String(adminSheet.id || `TES-ADMIN-${interviewId}`);
      sheetIds.push(sheetId);
      const priorHistory = Array.isArray(adminSheet.forwardHistory)
        ? (adminSheet.forwardHistory as unknown[])
        : [];
      const stampedSheet = {
        ...adminSheet,
        id: sheetId,
        evaluationId: interviewId,
        candidateId: String(adminSheet.candidateId || candidateId || ''),
        candidateName: String(adminSheet.candidateName || candidateName || ''),
        submissionSource: 'ADMIN',
        status: 'Submitted',
        reportStatus: 'Forwarded to Recruiter',
        candidateDecision: 'Selected',
        recruiterVisible: true,
        forwardedAt: now,
        forwardedBy,
        forwardHistory: [
          ...priorHistory,
          { action: 'Forwarded to Recruiter', forwardedBy, forwardedAt: now },
        ],
        updatedAt: now,
      };
      upsertAccountSnapshotEntity(data, 'sheets', stampedSheet);
      upsertSharedSheet(stampedSheet);
      data.mutations.push({
        family: 'sheets',
        path: `/feedback/sheets/${encodeURIComponent(sheetId)}`,
        method: 'PATCH',
        entityId: sheetId,
        entity: stampedSheet,
      });
    }

    if (decision === 'Rejected') {
      const feedbackId = `FDB-ADMIN-REJECT-${interviewId}`;
      feedbackIds.push(feedbackId);
      const stampedRejection = {
        id: feedbackId,
        interviewId,
        evaluationId: interviewId,
        candidateId,
        candidateName,
        clientName: interview.clientName || '',
        appliedPosition: interview.appliedPosition || '',
        submissionSource: 'ADMIN',
        documentKind: 'rejection_remarks',
        recommendation: 'Not Recommended',
        conclusion: 'Rejected',
        additionalComments: rejectionRemarks,
        rejectionRemarks,
        candidateDecision: 'Rejected',
        status: 'Forwarded to Recruiter',
        recruiterVisible: true,
        isLocked: true,
        submittedAt: interview.rejectionRemarksSubmittedAt || now,
        submittedBy: interview.rejectionRemarksSubmittedBy || forwardedBy,
        forwardedAt: now,
        forwardedBy,
        forwardHistory: [{ action: 'Forwarded to Recruiter', forwardedBy, forwardedAt: now }],
        updatedAt: now,
      };
      upsertAccountSnapshotEntity(data, 'feedback', stampedRejection);
      upsertSharedFeedback(stampedRejection);
      data.mutations.push({
        family: 'feedback',
        path: `/feedback/${encodeURIComponent(feedbackId)}`,
        method: 'PATCH',
        entityId: feedbackId,
        entity: stampedRejection,
      });
    }

    if (decision === 'Incomplete') {
      const feedbackId = `FDB-ADMIN-INCOMPLETE-${interviewId}`;
      feedbackIds.push(feedbackId);
      const stampedIncomplete = {
        id: feedbackId,
        interviewId,
        evaluationId: interviewId,
        candidateId,
        candidateName,
        clientName: interview.clientName || '',
        appliedPosition: interview.appliedPosition || '',
        submissionSource: 'ADMIN',
        documentKind: 'incomplete_remarks',
        recommendation: 'Incomplete',
        conclusion: 'Incomplete',
        additionalComments: rejectionRemarks,
        remark: rejectionRemarks,
        reason: rejectionRemarks,
        rejectionRemarks,
        incompleteReason: interview.incompleteReason || rejectionRemarks,
        completionOutcome: 'Incomplete',
        candidateDecision: null,
        status: 'Forwarded to Recruiter',
        recruiterVisible: true,
        isLocked: true,
        submittedAt: interview.rejectionRemarksSubmittedAt || now,
        submittedBy: interview.rejectionRemarksSubmittedBy || forwardedBy,
        forwardedAt: now,
        forwardedBy,
        forwardHistory: [{ action: 'Forwarded to Recruiter', forwardedBy, forwardedAt: now }],
        updatedAt: now,
      };
      upsertAccountSnapshotEntity(data, 'feedback', stampedIncomplete);
      upsertSharedFeedback(stampedIncomplete);
      data.mutations.push({
        family: 'feedback',
        path: `/feedback/${encodeURIComponent(feedbackId)}`,
        method: 'PATCH',
        entityId: feedbackId,
        entity: stampedIncomplete,
      });
    }

    const decisionStatus = decision === 'Incomplete' ? 'Incomplete' : decision === 'Rejected' ? 'Rejected' : 'Selected';
    if (candidateId) {
      patchSharedCandidate(candidateId, {
        evaluationStatus: decisionStatus,
        candidateDecision: decision === 'Incomplete' ? null : decision,
        rejectionRemarks: decision === 'Rejected' || decision === 'Incomplete' ? rejectionRemarks : null,
        updatedAt: now,
      });
    }
    patchSharedInterview(interviewId, {
      adminForwardedToRecruiter: true,
      adminForwardedToRecruiterAt: now,
      adminForwardedToRecruiterBy: forwardedBy,
      candidateDecision: decision === 'Incomplete' ? null : decision,
      completionOutcome: incomplete ? 'Incomplete' : interview.completionOutcome || 'Completed Successfully',
      incompleteReason: incomplete ? interview.incompleteReason || null : null,
      rejectionRemarks: decision === 'Rejected' || decision === 'Incomplete' ? rejectionRemarks : interview.rejectionRemarks || null,
    });

    const updatedInterview = {
      ...interview,
      id: interviewId,
      candidateId: candidateId || interview.candidateId,
      candidateName: candidateName || interview.candidateName,
      candidateDecision: decision === 'Incomplete' ? null : decision,
      completionOutcome: incomplete ? 'Incomplete' : interview.completionOutcome || 'Completed Successfully',
      incompleteReason: incomplete ? interview.incompleteReason || null : interview.incompleteReason || null,
      rejectionRemarks: decision === 'Rejected' || decision === 'Incomplete' ? rejectionRemarks : interview.rejectionRemarks || null,
      adminForwardedToRecruiter: true,
      adminForwardedToRecruiterAt: now,
      adminForwardedToRecruiterBy: forwardedBy,
      updatedAt: now,
    };
    data.mutations.push({
      family: 'interviews',
      path: cleanPath,
      method: 'POST',
      entityId: interviewId,
      entity: updatedInterview,
    });
    upsertAccountSnapshotEntity(data, 'interviews', updatedInterview);

    let linkedCandidate: Record<string, unknown> | undefined;
    if (candidateId) {
      const candidate = findExistingEntity('candidates', candidateId) || { id: candidateId };
      linkedCandidate = {
        ...candidate,
        id: candidateId,
        evaluationStatus: decisionStatus,
        candidateDecision: decision,
        rejectionRemarks: decision === 'Rejected' ? rejectionRemarks : null,
        updatedAt: now,
      };
      data.mutations.push({
        family: 'candidates',
        path: `/candidates/${encodeURIComponent(candidateId)}`,
        method: 'PATCH',
        entityId: candidateId,
        entity: linkedCandidate,
      });
      upsertAccountSnapshotEntity(data, 'candidates', linkedCandidate);
    }

    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entityId: interviewId, entity: updatedInterview, method });
    if (sheetIds.length) {
      notifyAccountDataChanged({ family: 'sheets', path: '/feedback/sheets/list', method: 'PATCH' });
    }
    if (feedbackIds.length) {
      notifyAccountDataChanged({ family: 'feedback', path: '/feedback', method: 'PATCH' });
    }
    if (linkedCandidate) {
      notifyAccountDataChanged({
        family: 'candidates',
        path: `/candidates/${encodeURIComponent(String(linkedCandidate.id))}`,
        entityId: linkedCandidate.id,
        entity: linkedCandidate,
        method: 'PATCH',
      });
    }
    pushSharedNotification({
      title: `Candidate ${decision}`,
      message:
        decision === 'Rejected'
          ? `${candidateName || 'Candidate'}: Rejected — ${rejectionRemarks}`
          : `${candidateName || 'Candidate'}: Selected — Technical Evaluation Sheet forwarded`,
      audience: ['RECRUITER'],
      candidateId,
      evaluationId: interviewId,
    });
    return {
      interview: updatedInterview,
      sheetIds,
      feedbackIds,
      forwardedBy,
      forwardedAt: now,
    };
  }

  // TE Admin — send own submitted sheet/feedback into Evaluation Review & Approval.
  if (family === 'interviews' && cleanPath.endsWith('/admin-send-review')) {
    const interviewId = String(segments[1] || '');
    if (!interviewId) throw new Error('Interview id is required.');
    const interview = findExistingEntity('interviews', interviewId) || { id: interviewId };
    const now = new Date().toISOString();
    const candidateId = String(interview.candidateId || '');
    const candidateName = String(interview.candidateName || '');
    const sheetRows = listAccountEntities(data, 'sheets');
    const feedbackRows = listAccountEntities(data, 'feedback');
    const sheetIds: string[] = [];
    const feedbackIds: string[] = [];

    for (const sheet of sheetRows) {
      const matchesInterview =
        String(sheet.evaluationId || sheet.evaluation_id || '') === interviewId ||
        String(sheet.id || '') === `TES-ADMIN-${interviewId}`;
      if (
        matchesInterview &&
        String(sheet.submissionSource || 'EVALUATOR') === 'ADMIN' &&
        String(sheet.status || '') === 'Submitted'
      ) {
        const sheetId = String(sheet.id || `TES-ADMIN-${interviewId}`);
        // Idempotent — avoid duplicate PATCH rows when Send is clicked again.
        if (sheetIds.includes(sheetId)) continue;
        sheetIds.push(sheetId);
        const stamped = {
          ...sheet,
          id: sheetId,
          evaluationId: interviewId,
          candidateId: String(sheet.candidateId || candidateId || ''),
          candidateName: String(sheet.candidateName || candidateName || ''),
          submissionSource: 'ADMIN',
          status: 'Submitted',
          reportStatus: String(sheet.reportStatus || 'Submitted'),
          sentForReview: true,
          sentForReviewAt: sheet.sentForReviewAt || now,
          updatedAt: now,
        };
        upsertAccountSnapshotEntity(data, 'sheets', stamped);
        upsertSharedSheet(stamped);
        data.mutations.push({
          family: 'sheets',
          path: `/feedback/sheets/${encodeURIComponent(sheetId)}`,
          method: 'PATCH',
          entityId: sheetId,
          entity: stamped,
        });
      }
    }

    for (const feedback of feedbackRows) {
      const matchesInterview =
        String(feedback.interviewId || feedback.evaluationId || '') === interviewId ||
        String(feedback.id || '') === `FDB-ADMIN-${interviewId}`;
      if (
        matchesInterview &&
        String(feedback.submissionSource || 'EVALUATOR') === 'ADMIN' &&
        String(feedback.status || '') !== 'Draft' &&
        String(feedback.status || '') !== 'Report Pending'
      ) {
        const feedbackId = String(feedback.id || `FDB-ADMIN-${interviewId}`);
        if (feedbackIds.includes(feedbackId)) continue;
        feedbackIds.push(feedbackId);
        const stamped = {
          ...feedback,
          id: feedbackId,
          interviewId,
          evaluationId: interviewId,
          candidateId: String(feedback.candidateId || candidateId || ''),
          candidateName: String(feedback.candidateName || candidateName || ''),
          submissionSource: 'ADMIN',
          sentForReview: true,
          sentForReviewAt: feedback.sentForReviewAt || now,
          updatedAt: now,
        };
        upsertAccountSnapshotEntity(data, 'feedback', stamped);
        upsertSharedFeedback(stamped);
        data.mutations.push({
          family: 'feedback',
          path: `/feedback/${encodeURIComponent(feedbackId)}`,
          method: 'PATCH',
          entityId: feedbackId,
          entity: stamped,
        });
      }
    }

    if (sheetIds.length === 0 && feedbackIds.length === 0) {
      throw new Error('Submit Evaluation Sheet and/or Feedback before sending to review.');
    }

    const updatedInterview = {
      ...interview,
      id: interviewId,
      candidateId: candidateId || interview.candidateId,
      candidateName: candidateName || interview.candidateName,
      adminSentToReview: true,
      adminSentToReviewAt: interview.adminSentToReviewAt || now,
      updatedAt: now,
    };
    data.mutations.push({
      family: 'interviews',
      path: cleanPath,
      method: 'POST',
      entityId: interviewId,
      entity: updatedInterview,
    });
    upsertAccountSnapshotEntity(data, 'interviews', updatedInterview);
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entityId: interviewId, entity: updatedInterview, method });
    if (sheetIds.length) {
      notifyAccountDataChanged({ family: 'sheets', path: '/feedback/sheets/list', method: 'PATCH' });
    }
    if (feedbackIds.length) {
      notifyAccountDataChanged({ family: 'feedback', path: '/feedback', method: 'PATCH' });
    }
    return { interview: updatedInterview, sheetIds, feedbackIds };
  }

  // Evaluation sheet submit — upsert by evaluationId + submissionSource (ADMIN vs EVALUATOR stay independent).
  if (family === 'sheets' && cleanPath.includes('/sheets/submit/')) {
    const evaluationId = String(segments[segments.length - 1] || '');
    const source = String(payload.submissionSource || 'EVALUATOR');
    const sheetsSnap = getAccountSnapshot<{ sheets?: Array<Record<string, unknown>> }>('/feedback/sheets/list');
    const sheetRows = Array.isArray(sheetsSnap?.sheets) ? sheetsSnap!.sheets! : [];
    const existingSheet =
      sheetRows.find(
        (row) =>
          String(row.evaluationId || row.evaluation_id || '') === evaluationId &&
          String(row.submissionSource || 'EVALUATOR') === source
      ) || {};
    const priorReportStatus = String(existingSheet.reportStatus || existingSheet.status || '');
    const isCorrectionResubmit =
      priorReportStatus === 'Correction Required' || priorReportStatus === 'Returned for Correction';
    // TE Admin submitted sheets are immutable — except evaluator correction resubmits stay on EVALUATOR source.
    if (
      source === 'ADMIN' &&
      existingSheet.id &&
      String(existingSheet.status || '') === 'Submitted' &&
      !isCorrectionResubmit
    ) {
      throw new Error('This evaluation sheet is already submitted and is read-only.');
    }
    if (
      source === 'ADMIN' &&
      existingSheet.id &&
      String(existingSheet.status || '') === 'Submitted' &&
      priorReportStatus === 'Approved'
    ) {
      throw new Error('This evaluation sheet is already submitted and is read-only.');
    }
    const interview = findExistingEntity('interviews', evaluationId) || {};
    const now = new Date().toISOString();
    const status = String(payload.status || existingSheet.status || 'Submitted');
    const submittedAt =
      status === 'Submitted'
        ? String(payload.submittedAt || now)
        : existingSheet.submittedAt || null;
    // Stable IDs keep the same sheet visible across Evaluator / TE Admin / Recruiter logins.
    const entityId = String(
      existingSheet.id || (source === 'ADMIN' ? `TES-ADMIN-${evaluationId}` : `TES-EVAL-${evaluationId}`)
    );
    const currentVersion = Number(existingSheet.currentVersion || (existingSheet.submittedAt ? 1 : 0));
    const nextVersion =
      status === 'Submitted' && (isCorrectionResubmit || !existingSheet.submittedAt)
        ? (isCorrectionResubmit ? currentVersion + 1 : Math.max(currentVersion, 1))
        : currentVersion || (status === 'Submitted' ? 1 : 0);
    const wasApproved = priorReportStatus === 'Approved' || priorReportStatus === 'Forwarded to Recruiter';
    const nextReportStatus =
      status === 'Submitted'
        ? wasApproved && !isCorrectionResubmit
          ? priorReportStatus === 'Forwarded to Recruiter'
            ? 'Forwarded to Recruiter'
            : 'Approved'
          : 'Submitted'
        : existingSheet.reportStatus || undefined;
    // Evaluator and TE Admin submits are Recruiter-eligible immediately.
    // Correction resubmit stays hidden until TE Admin Approve.
    const recruiterVisible =
      status === 'Submitted'
        ? isCorrectionResubmit
          ? false
          : true
        : existingSheet.recruiterVisible !== false;
    const versionSnapshot =
      status === 'Submitted'
        ? appendVersionSnapshot(existingSheet, {
            id: `SHV-${entityId}-${nextVersion}`,
            version: nextVersion,
            submittedAt,
            submittedBy:
              payload.submittedBy ||
              existingSheet.submittedBy ||
              getActiveApiAccountName() ||
              (source === 'ADMIN' ? 'Technical Evaluator Admin' : 'Evaluator'),
            reportStatus: nextReportStatus,
            overallRating: payload.overallRating ?? existingSheet.overallRating,
            criteria: Array.isArray(payload.criteria) ? payload.criteria : existingSheet.criteria || [],
            reviewComments: existingSheet.reviewComments || '',
          })
        : Array.isArray(existingSheet.versions)
          ? existingSheet.versions
          : [];
    const entity: Record<string, unknown> = {
      ...existingSheet,
      ...payload,
      id: entityId,
      evaluationId,
      candidateId: payload.candidateId || existingSheet.candidateId || interview.candidateId || '',
      candidateName: payload.candidateName || existingSheet.candidateName || interview.candidateName || '',
      evaluatorId: payload.evaluatorId || existingSheet.evaluatorId || interview.evaluatorId || (source === 'ADMIN' ? 'EV-ADMIN' : ''),
      evaluatorName:
        payload.evaluatorName ||
        existingSheet.evaluatorName ||
        interview.evaluatorName ||
        (source === 'ADMIN' ? getActiveApiAccountName() || 'Technical Evaluator Admin' : ''),
      department: payload.department || existingSheet.department || interview.department || '',
      market: payload.market || existingSheet.market || interview.market || 'Domestic',
      clientName: payload.clientName || existingSheet.clientName || interview.clientName || '',
      skills: Array.isArray(payload.skills)
        ? payload.skills
        : Array.isArray(existingSheet.skills)
          ? existingSheet.skills
          : Array.isArray(interview.requiredSkills)
            ? interview.requiredSkills
            : [],
      evaluationDate:
        payload.evaluationDate ||
        existingSheet.evaluationDate ||
        interview.scheduledStart ||
        interview.completedAt ||
        now,
      criteria: Array.isArray(payload.criteria) ? payload.criteria : existingSheet.criteria || [],
      images: Array.isArray(payload.images) ? payload.images : existingSheet.images || [],
      overallRating:
        payload.overallRating !== undefined
          ? payload.overallRating
          : existingSheet.overallRating !== undefined
            ? existingSheet.overallRating
            : 0,
      status,
      reportStatus: nextReportStatus,
      currentVersion: nextVersion || existingSheet.currentVersion || (status === 'Submitted' ? 1 : 0),
      versions: versionSnapshot,
      recruiterVisible,
      correctionTarget: isCorrectionResubmit ? null : existingSheet.correctionTarget || null,
      reviewAction: isCorrectionResubmit ? null : existingSheet.reviewAction || null,
      submissionSource: source,
      // ADMIN submissions stay out of Review until Send to Evaluation Review & Approval.
      sentForReview:
        source === 'ADMIN'
          ? Boolean(existingSheet.sentForReview)
          : existingSheet.sentForReview !== false,
      sentForReviewAt: source === 'ADMIN' ? existingSheet.sentForReviewAt || null : existingSheet.sentForReviewAt || now,
      submittedBy:
        payload.submittedBy ||
        existingSheet.submittedBy ||
        getActiveApiAccountName() ||
        (source === 'ADMIN' ? 'Technical Evaluator Admin' : 'Evaluator'),
      submittedAt,
      isLocked: source === 'ADMIN' && status === 'Submitted' ? true : existingSheet.isLocked || false,
      updatedAt: now,
      ...(existingSheet.createdAt ? {} : { createdAt: now }),
    };
    data.mutations.push({
      family: 'sheets',
      path: cleanPath,
      method: existingSheet.id ? 'PUT' : 'POST',
      entityId,
      entity,
    });
    // Materialize into snapshot so Evaluation Review & My Evaluations share one source of truth.
    upsertAccountSnapshotEntity(data, 'sheets', entity);
    upsertSharedSheet(entity);
    if (String(entity.candidateId || '')) {
      patchSharedCandidate(String(entity.candidateId), {
        evaluationStatus: isCorrectionResubmit ? 'Under Review' : 'Feedback Submitted',
        latestSheetId: entityId,
      });
    }
    pushSharedNotification({
      title: isCorrectionResubmit ? 'Corrected evaluation sheet resubmitted' : 'Evaluation sheet submitted',
      message: `${entity.candidateName}: Technical Evaluation Sheet sent to TE Admin and Recruiter.`,
      audience: ['EVALUATOR_ADMIN', 'RECRUITER'],
      candidateId: entity.candidateId,
      evaluationId,
    });
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'sheets', path: cleanPath, entityId, entity, method });
    return { sheet: entity };
  }

  // Feedback submit / draft — upsert by interviewId + submissionSource.
  if (
    family === 'feedback' &&
    (cleanPath.includes('/feedback/submit/') || cleanPath.includes('/feedback/drafts/'))
  ) {
    const interviewId = String(segments[segments.length - 1] || '');
    const source = String(payload.submissionSource || 'EVALUATOR');
    const feedbackSnap = getAccountSnapshot<{ feedback?: Array<Record<string, unknown>> }>('/feedback');
    const feedbackRows = Array.isArray(feedbackSnap?.feedback) ? feedbackSnap!.feedback! : [];
    const existingFeedback =
      feedbackRows.find(
        (row) =>
          String(row.interviewId || row.evaluationId || '') === interviewId &&
          String(row.submissionSource || 'EVALUATOR') === source
      ) || {};
    const existingFeedbackStatus = String(existingFeedback.status || '');
    const isCorrectionResubmit =
      existingFeedbackStatus === 'Correction Required' ||
      existingFeedbackStatus === 'Returned for Correction';
    // TE Admin submitted feedback is immutable — evaluator may resubmit after correction.
    if (
      source === 'ADMIN' &&
      existingFeedback.id &&
      existingFeedbackStatus &&
      existingFeedbackStatus !== 'Draft' &&
      existingFeedbackStatus !== 'Report Pending' &&
      existingFeedbackStatus !== 'Correction Required'
    ) {
      throw new Error('This feedback is already submitted and is read-only.');
    }
    const interview = findExistingEntity('interviews', interviewId) || {};
    const now = new Date().toISOString();
    const isDraft = cleanPath.includes('/feedback/drafts/');
    const status = isDraft
      ? 'Draft'
      : isCorrectionResubmit
        ? 'Submitted'
        : String(payload.status || existingFeedback.status || 'Submitted');
    const submittedAt =
      !isDraft && status !== 'Draft' && status !== 'Report Pending'
        ? String(payload.submittedAt || now)
        : existingFeedback.submittedAt || null;
    const entityId = String(
      existingFeedback.id || (source === 'ADMIN' ? `FDB-ADMIN-${interviewId}` : `FDB-EVAL-${interviewId}`)
    );
    const currentVersion = Number(existingFeedback.currentVersion || 0);
    const nextVersion = !isDraft && status !== 'Draft'
      ? (isCorrectionResubmit || !existingFeedback.submittedAt
          ? (currentVersion || 0) + 1 || 1
          : currentVersion || 1)
      : currentVersion;
    const recruiterVisible =
      !isDraft && status !== 'Draft'
        ? isCorrectionResubmit
          ? false
          : true
        : existingFeedback.recruiterVisible !== false;
    const versions =
      !isDraft && status !== 'Draft'
        ? appendVersionSnapshot(existingFeedback, {
            id: `FBV-${entityId}-${nextVersion}`,
            version: nextVersion,
            submittedAt,
            submittedBy:
              payload.submittedBy ||
              existingFeedback.submittedBy ||
              getActiveApiAccountName() ||
              (source === 'ADMIN' ? 'Technical Evaluator Admin' : 'Evaluator'),
            status,
            reviewComments: existingFeedback.reviewComments || '',
            overallRating: payload.overallRating ?? existingFeedback.overallRating,
          })
        : Array.isArray(existingFeedback.versions)
          ? existingFeedback.versions
          : [];
    const entity: Record<string, unknown> = {
      ...existingFeedback,
      ...payload,
      id: entityId,
      interviewId,
      evaluationId: interviewId,
      candidateId: payload.candidateId || existingFeedback.candidateId || interview.candidateId || '',
      candidateName: payload.candidateName || existingFeedback.candidateName || interview.candidateName || '',
      clientName: payload.clientName || existingFeedback.clientName || interview.clientName || '',
      appliedPosition:
        payload.appliedPosition || existingFeedback.appliedPosition || interview.appliedPosition || '',
      evaluatorId:
        payload.evaluatorId ||
        existingFeedback.evaluatorId ||
        interview.evaluatorId ||
        (source === 'ADMIN' ? 'EV-ADMIN' : ''),
      evaluatorName:
        payload.evaluatorName ||
        existingFeedback.evaluatorName ||
        interview.evaluatorName ||
        (source === 'ADMIN' ? getActiveApiAccountName() || 'Technical Evaluator Admin' : ''),
      interviewDate:
        payload.interviewDate ||
        existingFeedback.interviewDate ||
        interview.scheduledStart ||
        interview.completedAt ||
        null,
      durationMins: payload.durationMins || existingFeedback.durationMins || interview.durationMins || 60,
      interviewStatus: payload.interviewStatus || existingFeedback.interviewStatus || interview.status || '',
      status,
      recruiterVisible,
      correctionTarget: isCorrectionResubmit ? null : existingFeedback.correctionTarget || null,
      reviewAction: isCorrectionResubmit ? null : existingFeedback.reviewAction || null,
      submissionSource: source,
      sentForReview:
        source === 'ADMIN'
          ? Boolean(existingFeedback.sentForReview)
          : existingFeedback.sentForReview !== false,
      sentForReviewAt:
        source === 'ADMIN' ? existingFeedback.sentForReviewAt || null : existingFeedback.sentForReviewAt || now,
      submittedBy:
        payload.submittedBy ||
        existingFeedback.submittedBy ||
        getActiveApiAccountName() ||
        (source === 'ADMIN' ? 'Technical Evaluator Admin' : 'Evaluator'),
      submittedAt,
      currentVersion: nextVersion || existingFeedback.currentVersion || (status === 'Draft' ? 0 : 1),
      isLocked: status === 'Approved' || (source === 'ADMIN' && !isDraft && status !== 'Draft'),
      versions,
      updatedAt: now,
      ...(existingFeedback.createdAt ? {} : { createdAt: now }),
    };
    data.mutations.push({
      family: 'feedback',
      path: cleanPath,
      method: existingFeedback.id ? 'PUT' : 'POST',
      entityId,
      entity,
    });
    upsertAccountSnapshotEntity(data, 'feedback', entity);
    upsertSharedFeedback(entity);
    if (String(entity.candidateId || '') && !isDraft) {
      patchSharedCandidate(String(entity.candidateId), {
        evaluationStatus: isCorrectionResubmit ? 'Under Review' : 'Feedback Submitted',
        latestFeedbackId: entityId,
      });
    }
    if (!isDraft) {
      pushSharedNotification({
        title: isCorrectionResubmit ? 'Corrected feedback resubmitted' : 'Feedback submitted',
        message: `${entity.candidateName}: Feedback Form sent to TE Admin and Recruiter.`,
        audience: ['EVALUATOR_ADMIN', 'RECRUITER'],
        candidateId: entity.candidateId,
        evaluationId: interviewId,
      });
    }
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'feedback', path: cleanPath, entityId, entity, method });
    return { feedback: entity };
  }

  const singularKey = responseEntityKey(family, cleanPath);
  const rootIndex = segments.indexOf(family);
  const resourceSegments = rootIndex >= 0 ? segments.slice(rootIndex + 1) : segments.slice(1);
  const isCreate = method === 'POST' && (segments.length === 1 || cleanPath === '/admin/skills-master' || (family === 'feedback' && segments.length >= 3 && segments[1] === 'submit') || (family === 'sheets' && cleanPath.includes('/submit/')) || (family === 'transcripts' && cleanPath.endsWith('/process')));
  const entityId = cleanPath === '/admin/config' || cleanPath === '/matching/weights'
    ? 'singleton'
    : cleanPath.endsWith('/read-all')
      ? '__all__'
      : family === 'transcripts' && cleanPath.endsWith('/process')
        ? resourceSegments[0] || makeId(family)
      : isCreate
        ? String(payload.id || makeId(family))
        : cleanPath === '/admin/skills-master'
          ? String(payload.id || makeId(family))
          : resourceSegments.find((part) => !['sheets', 'submit', 'list', 'review', 'read', 'read-all', 'active', 'assign', 'start', 'complete', 'incomplete', 'rejection-remarks', 'cancel', 'process', 'finalize', 'questions', 'skillsets', 'availability', 'weekly', 'slots', 'preferences', 'switch-permission', 'validate-slot', 'weights', 'config'].includes(part)) || makeId(family);
  const existing = findExistingEntity(family, entityId) || {};
  const now = new Date().toISOString();
  // Action endpoints (complete/start/...) send control fields only — do not spread them over the entity
  // or they wipe interview/candidate fields and can blank the UI after Save Outcome.
  const actionOnlyPath = /\/(assign|start|complete|incomplete|rejection-remarks|cancel|request-reschedule|request-swap|read|read-all|active)$/.test(cleanPath);
  const entity: Record<string, unknown> = {
    ...existing,
    ...(isCreate || !actionOnlyPath ? payload : {}),
    id: entityId,
    updatedAt: now,
    ...(isCreate ? { createdAt: now } : {}),
  };

  if (family === 'evaluators' && isCreate) {
    Object.assign(entity, {
      active: true, profileStatus: 'Active', skillsets: [], weeklyAvailability: [], slots: [],
      workingDays: [], breakTimes: [], certifications: [], currentLoad: 0, completedCount: 0,
      rating: 0, availabilityStatus: 'Available', ...payload,
    });
  }

  if (family === 'jobs' && isCreate) {
    const existingJobs = listAccountEntities(data, 'jobs');
    const usedNumbers = existingJobs
      .map((job) => /^JOB-(\d{4})-(\d{4})$/.exec(String(job.jobId || '')))
      .filter((match): match is RegExpExecArray => Boolean(match))
      .map((match) => Number(match[2]));
    const nextNumber = usedNumbers.length ? Math.max(...usedNumbers) + 1 : 1;
    const requestedJobId = String(payload.jobId || '').trim();
    const requestedIsUnique = !existingJobs.some((job) => String(job.jobId || '') === requestedJobId);
    const generatedJobId = `JOB-${now.slice(0, 4)}-${String(nextNumber).padStart(4, '0')}`;
    Object.assign(entity, {
      jobId: /^JOB-\d{4}-\d{4}$/.test(requestedJobId) && requestedIsUnique ? requestedJobId : generatedJobId,
      status: payload.status || 'Active',
      disclosed: payload.disclosed ?? false,
      recruiterId: activeAccountId,
      recruiterName: activeAccountName || 'Recruiter',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (family === 'candidates' && isCreate) {
    Object.assign(entity, {
      createdDate: now,
      candidateStatus: payload.candidateStatus || 'Active',
      lastActivityDate: now,
      evaluationStatus: 'Draft',
      interviewId: null,
      assignedEvaluatorId: null,
      assignedEvaluatorName: null,
      scheduledStart: null,
      primarySkills: payload.primarySkills || [],
      secondarySkills: payload.secondarySkills || [],
      requiredSkillsets: payload.requiredSkillsets || [],
      submissionHeld: false,
      holdHistory: [],
    });
  }

  if (family === 'interviews' && isCreate) {
    const candidate = findExistingEntity('candidates', String(payload.candidateId || '')) || {};
    Object.assign(entity, {
      candidateId: payload.candidateId,
      candidateName: candidate.name || '',
      candidateEmail: candidate.email || '',
      candidatePhone: candidate.phone || '',
      jobId: candidate.jobId || '',
      jobDatabaseId: candidate.jobDatabaseId || '',
      jobTitle: candidate.jobTitle || candidate.appliedPosition || '',
      jobLocation: candidate.jobLocation || '',
      workingLocationType: candidate.workingLocationType || '',
      candidateTimezone: candidate.candidateTimezone || '',
      jobShift: candidate.jobShift || '',
      shiftStartTime: candidate.shiftStartTime || '',
      shiftEndTime: candidate.shiftEndTime || '',
      timeZone: candidate.timeZone || '',
      workingDays: candidate.workingDays || '',
      weeklyOff: candidate.weeklyOff || '',
      resumeName: candidate.resumeName || '',
      resumeText: candidate.resumeText || '',
      jobDescription: candidate.jobDescription || '',
      department: candidate.department || '',
      market: candidate.market || 'Domestic',
      evaluatorId: null,
      evaluatorName: null,
      clientId: candidate.clientId || '',
      clientName: candidate.clientName || '',
      appliedPosition: candidate.appliedPosition || '',
      requiredSkills: candidate.primarySkills || [],
      requiredExperienceYears: candidate.requiredExperienceYears || 0,
      durationMins: payload.durationMins || candidate.interviewDurationMins || 60,
      scheduledStart: payload.scheduledStart || null,
      scheduledEnd: null,
      timezone: payload.timezone || 'Asia/Kolkata',
      meetingPlatform: null,
      meetingLink: payload.meetingLink || null,
      status: 'Evaluation Requested',
      instructions: payload.instructions || '',
      notes: '',
      priority: payload.priority || 'Standard',
      requestedAt: now,
      startedAt: null,
      completedAt: null,
      transcriptId: null,
      transcriptStatus: null,
    });
  }

  if (family === 'interviews') {
    if (cleanPath.endsWith('/assign')) {
      const evaluator = findExistingEntity('evaluators', String(payload.evaluatorId || '')) || {};
      Object.assign(entity, {
        evaluatorId: payload.evaluatorId,
        evaluatorName: evaluator.name || '',
        evaluatorEmployeeId: evaluator.employeeId || '',
        scheduledStart: payload.startIso,
        scheduledEnd: payload.endIso,
        status: 'Scheduled',
        timezone: payload.timezone,
        meetingPlatform: payload.meetingPlatform,
        meetingLink: payload.manualMeetingLink || payload.meetingLink || entity.meetingLink || null,
        meetingManualFallback: Boolean(payload.manualMeetingLink || payload.isManualOverride),
      });
    }
    if (cleanPath.endsWith('/start')) Object.assign(entity, { status: 'In Progress', startedAt: now });
    if (cleanPath.endsWith('/complete')) {
      const outcome = String(payload.completionOutcome || entity.completionOutcome || 'Completed Successfully');
      const decision =
        payload.candidateDecision !== undefined
          ? payload.candidateDecision
          : entity.candidateDecision ?? null;
      const incompleteRemark = String(
        payload.rejectionRemarks ?? payload.notes ?? entity.rejectionRemarks ?? ''
      ).trim();
      const rejectionRemarks =
        decision === 'Rejected'
          ? String(payload.rejectionRemarks ?? payload.incompleteReason ?? entity.rejectionRemarks ?? '').trim() || null
          : outcome === 'Incomplete'
            ? incompleteRemark || null
            : null;
      Object.assign(entity, {
        id: entityId,
        status: 'Completed',
        completedAt: now,
        completionOutcome: outcome,
        candidateDecision: outcome === 'Incomplete' ? null : decision,
        incompleteReason:
          outcome === 'Incomplete'
            ? payload.incompleteReason ?? entity.incompleteReason ?? null
            : null,
        rejectionRemarks,
        rejectionRemarksSubmittedAt: rejectionRemarks ? now : entity.rejectionRemarksSubmittedAt ?? null,
        rejectionRemarksSubmittedBy: rejectionRemarks
          ? getActiveApiAccountName() || 'Technical Evaluator Admin'
          : entity.rejectionRemarksSubmittedBy ?? null,
        notes: payload.notes !== undefined ? payload.notes : entity.notes,
      });
      if (activeAccountId === 'USR-03') {
        if (outcome === 'Incomplete' && rejectionRemarks) {
          publishAdminRemarkDocument(data, entity, 'incomplete', String(rejectionRemarks), now);
        } else if (decision === 'Rejected' && rejectionRemarks) {
          publishAdminRemarkDocument(data, entity, 'rejection', String(rejectionRemarks), now);
        }
      }
    }
    if (cleanPath.endsWith('/rejection-remarks')) {
      const remarks = String(payload.rejectionRemarks || '').trim();
      if (!remarks) throw new Error('Rejection remarks are required.');
      if (
        String(entity.rejectionRemarks || '').trim() &&
        entity.rejectionRemarksSubmittedAt &&
        String(entity.rejectionRemarks || '').trim() !== remarks
      ) {
        throw new Error('This remark is already submitted and is read-only.');
      }
      Object.assign(entity, {
        id: entityId,
        candidateDecision: 'Rejected',
        rejectionRemarks: String(entity.rejectionRemarks || '').trim() || remarks,
        rejectionRemarksSubmittedAt: entity.rejectionRemarksSubmittedAt || now,
        rejectionRemarksSubmittedBy:
          entity.rejectionRemarksSubmittedBy || getActiveApiAccountName() || 'Technical Evaluator Admin',
        status: entity.status || 'Completed',
        completedAt: entity.completedAt || now,
        completionOutcome: entity.completionOutcome || 'Completed Successfully',
      });
      if (activeAccountId === 'USR-03') {
        publishAdminRemarkDocument(data, entity, 'rejection', String(entity.rejectionRemarks || remarks), now);
      }
    }
    if (cleanPath.endsWith('/incomplete')) Object.assign(entity, { status: 'Incomplete', incompleteReason: payload.reason });
    if (cleanPath.endsWith('/cancel')) Object.assign(entity, { status: 'Cancelled', cancellationReason: payload.reason });
    if (cleanPath.endsWith('/request-reschedule')) Object.assign(entity, { status: 'Reschedule Requested', rescheduleReason: payload.reason });
    if (cleanPath.endsWith('/request-swap')) Object.assign(entity, { status: 'Swap Requested', swapReason: payload.reason });
  }
  if (family === 'transcripts') {
    if (cleanPath.endsWith('/process')) Object.assign(entity, { interview_id: entityId, rawUtterances: payload.utterances || [], status: payload.finalize ? 'Finalized' : 'In Progress', consentObtained: payload.consentObtained });
    if (cleanPath.includes('/questions')) {
      const questionId = cleanPath.endsWith('/questions') ? makeId('question') : resourceSegments[2];
      entity.questionId = questionId;
      entity.question = { ...payload, id: questionId, transcriptId: entityId, questionNumber: String((existing.questions as unknown[] | undefined)?.length || 1), displayOrder: (existing.questions as unknown[] | undefined)?.length || 1, status: payload.status || 'Unanswered' };
    }
    if (cleanPath.endsWith('/finalize')) Object.assign(entity, { status: 'Finalized', summaryNotes: payload.summaryNotes, finalizedAt: now });
  }
  if (family === 'candidates' && cleanPath.endsWith('/submission-hold')) Object.assign(entity, { submissionHold: true, submissionHoldReason: payload.reason });
  if (family === 'candidates' && cleanPath.endsWith('/submission-release')) Object.assign(entity, { submissionHold: false, submissionHoldReason: '' });
  if ((family === 'feedback' || family === 'sheets') && cleanPath.includes('/review')) {
    const action = String(payload.action || '');
    const normalizedStatus =
      action === 'Returned for Correction'
        ? 'Correction Required'
        : action === 'Approved'
          ? 'Approved'
          : action === 'Additional Information Requested'
            ? 'Additional Information Requested'
            : action || 'Submitted';
    const reviewerName = getActiveApiAccountName() || 'Technical Evaluator Admin';
    const correctionTarget =
      payload.correctionTarget ||
      (family === 'sheets' ? 'Evaluation Sheet' : 'Feedback Form');
    const recruiterVisible = action === 'Approved';
    const historyEntry = {
      id: `RH-${Date.now().toString(36)}`,
      action: action || normalizedStatus,
      comments: payload.comments || '',
      reviewerName,
      reviewedAt: now,
      correctionTarget,
      previousStatus: family === 'sheets' ? entity.reportStatus || entity.status : entity.status,
    };
    Object.assign(entity, {
      // Feedback uses `status`; sheets use both `status` (lifecycle) and `reportStatus` (review).
      status: family === 'sheets' ? (entity.status || 'Submitted') : normalizedStatus,
      reportStatus: normalizedStatus,
      reviewAction: action || normalizedStatus,
      reviewComments: payload.comments || '',
      comments: payload.comments || '',
      reviewedAt: now,
      reviewedBy: reviewerName,
      correctionTarget: action === 'Returned for Correction' ? correctionTarget : null,
      recruiterVisible,
      // Unlock when returned so the evaluator can edit and resubmit.
      isLocked: action === 'Approved',
      ...(action === 'Returned for Correction'
        ? {
            forwardedAt: null,
            forwardedBy: null,
            recruiterVisible: false,
          }
        : {}),
      reviewHistory: appendReviewHistory(entity, historyEntry),
    });
    if (family === 'sheets') upsertSharedSheet(entity);
    if (family === 'feedback') upsertSharedFeedback(entity);

    // Keep recruiter visibility in sync across the evaluation's sheet + feedback pair.
    const evaluationKey = String(entity.evaluationId || entity.interviewId || '');
    if (evaluationKey && (action === 'Returned for Correction' || action === 'Approved')) {
      const siblingFamily = family === 'sheets' ? 'feedback' : 'sheets';
      const siblings = listAccountEntities(data, siblingFamily).filter(
        (row) => String(row.evaluationId || row.interviewId || '') === evaluationKey
      );
      for (const sibling of siblings) {
        const nextSibling = {
          ...sibling,
          recruiterVisible: action === 'Approved',
          ...(action === 'Returned for Correction'
            ? {
                // Do not overwrite sibling review status; only hide from recruiter.
                recruiterHiddenReason: 'Paired document returned for correction',
              }
            : {}),
        };
        if (siblingFamily === 'sheets') upsertSharedSheet(nextSibling);
        else upsertSharedFeedback(nextSibling);
        data.mutations.push({
          family: siblingFamily,
          path: siblingFamily === 'sheets'
            ? `/feedback/sheets/${encodeURIComponent(String(sibling.id))}/visibility`
            : `/feedback/${encodeURIComponent(String(sibling.id))}/visibility`,
          method: 'PATCH',
          entityId: String(sibling.id),
          entity: nextSibling,
        });
      }
    }

    const candidateId = String(entity.candidateId || '');
    if (candidateId) {
      patchSharedCandidate(candidateId, {
        evaluationStatus:
          action === 'Approved'
            ? 'Approved'
            : action === 'Returned for Correction'
              ? 'Correction Required'
              : String(entity.reportStatus || entity.status || 'Under Review'),
      });
    }

    pushSharedNotification({
      title:
        action === 'Approved'
          ? 'Evaluation approved'
          : action === 'Returned for Correction'
            ? 'Returned for correction'
            : 'Evaluation review update',
      message:
        action === 'Returned for Correction'
          ? `${entity.candidateName}: ${correctionTarget} returned — ${payload.comments || 'Correction required'}`
          : `${entity.candidateName}: ${action || normalizedStatus}`,
      audience:
        action === 'Returned for Correction'
          ? ['EVALUATOR']
          : action === 'Approved'
            ? ['RECRUITER', 'EVALUATOR']
            : ['EVALUATOR_ADMIN'],
      candidateId: entity.candidateId,
      evaluationId: entity.evaluationId || entity.interviewId,
    });
  }
  if (family === 'evaluators' && cleanPath.endsWith('/active')) Object.assign(entity, { active: payload.active, profileStatus: payload.active ? 'Active' : 'Inactive' });
  if (family === 'evaluators' && cleanPath.endsWith('/switch-permission')) Object.assign(entity, { candidateSwitchEnabled: payload.enabled });
  if (family === 'notifications' && cleanPath.endsWith('/read')) Object.assign(entity, { read: true });
  if (family === 'notifications' && cleanPath.endsWith('/read-all')) Object.assign(entity, { read: true });
  if (family === 'skills' && isCreate) Object.assign(entity, { active: true });
  if (cleanPath.endsWith('/request-swap')) {
    const swapId = makeId('swap');
    entity.swapRequest = { id: swapId, reason: payload.reason || '', status: 'Pending Admin Review', createdAt: now };
    const swapRows = readSwapRequestsSnapshot(data);
    swapRows.unshift({
      id: swapId,
      interviewId: entityId,
      candidateId: String(entity.candidateId || existing.candidateId || ''),
      candidateName: String(entity.candidateName || existing.candidateName || ''),
      appliedPosition: String(entity.appliedPosition || existing.appliedPosition || ''),
      clientName: String(entity.clientName || existing.clientName || ''),
      requestedByEvaluatorId: String(entity.evaluatorId || existing.evaluatorId || ''),
      requestedByEvaluatorName: String(entity.evaluatorName || existing.evaluatorName || ''),
      requestedEvaluatorId: String(payload.requestedEvaluatorId || ''),
      requestedEvaluatorName: String(payload.requestedEvaluatorName || ''),
      reason: String(payload.reason || ''),
      createdAt: now,
      status: 'Pending Admin Review',
    });
    writeSwapRequestsSnapshot(data, swapRows);
  }

  const removed = method === 'DELETE';
  const mutationEntity = { ...entity };
  if (cleanPath.includes('/skillsets/')) {
    mutationEntity.skillId = segments[3];
    mutationEntity.skill = { ...payload, id: segments[3], ...(!removed ? {} : {}) };
  } else if (cleanPath.endsWith('/skillsets')) {
    mutationEntity.skillId = makeId('skill');
    mutationEntity.skill = { ...payload, id: mutationEntity.skillId, preferenceRank: payload.preferenceRank || 1 };
  } else if (cleanPath.includes('/availability/slots/')) {
    mutationEntity.slotId = segments[4];
  } else if (cleanPath.endsWith('/availability/slots')) {
    mutationEntity.slotId = makeId('slot');
    mutationEntity.slot = { ...payload, id: mutationEntity.slotId, start: payload.start, end: payload.end };
  }
  if (cleanPath.includes('/skillsets')) {
    const skills = Array.isArray(existing.skillsets) ? [...existing.skillsets as Array<Record<string, unknown>>] : [];
    const skillId = String(mutationEntity.skillId || '');
    const skillIndex = skills.findIndex((skill) => String(skill.id || '') === skillId);
    if (method === 'DELETE') {
      if (skillIndex >= 0) skills.splice(skillIndex, 1);
    } else if (mutationEntity.skill) {
      if (skillIndex >= 0) skills[skillIndex] = { ...skills[skillIndex], ...(mutationEntity.skill as Record<string, unknown>) };
      else skills.push(mutationEntity.skill as Record<string, unknown>);
    } else if (Array.isArray(payload.orderedSkillsetIds)) {
      const ranks = new Map((payload.orderedSkillsetIds as string[]).map((id, index) => [id, index + 1]));
      skills.forEach((skill) => { skill.preferenceRank = ranks.get(String(skill.id)) || skill.preferenceRank; });
      skills.sort((a, b) => Number(a.preferenceRank || 999) - Number(b.preferenceRank || 999));
    }
    mutationEntity.skillsets = skills;
  }
  if (cleanPath.includes('/availability/weekly')) {
    mutationEntity.availabilityStatus = payload.availabilityStatus || existing.availabilityStatus;
    mutationEntity.timezone = payload.timezone || existing.timezone;
    mutationEntity.weeklyAvailability = payload.days || existing.weeklyAvailability || [];
  }
  if (cleanPath.includes('/availability/slots')) {
    const slots = Array.isArray(existing.slots) ? [...existing.slots as Array<Record<string, unknown>>] : [];
    const slotId = String(mutationEntity.slotId || '');
    const slotIndex = slots.findIndex((slot) => String(slot.id || '') === slotId);
    if (method === 'DELETE') {
      if (slotIndex >= 0) slots.splice(slotIndex, 1);
    } else if (mutationEntity.slot) slots.push(mutationEntity.slot as Record<string, unknown>);
    mutationEntity.slots = slots;
  }
  data.mutations.push({ family, path: cleanPath, method, entityId, entity: removed ? mutationEntity : mutationEntity, removed: removed && !cleanPath.includes('/skillsets/') && !cleanPath.includes('/availability/slots/') });
  let linkedCandidate: Record<string, unknown> | undefined;
  if (family === 'interviews') {
    const candidateId = String(mutationEntity.candidateId || existing.candidateId || '');
    if (candidateId) {
      const candidate = findExistingEntity('candidates', candidateId) || { id: candidateId };
      linkedCandidate = { ...candidate, id: candidateId };
      if (isCreate) Object.assign(linkedCandidate, { interviewId: entityId, evaluationStatus: 'Evaluation Requested' });
      if (cleanPath.endsWith('/assign')) Object.assign(linkedCandidate, {
        interviewId: entityId, assignedEvaluatorId: mutationEntity.evaluatorId, assignedEvaluatorName: mutationEntity.evaluatorName,
        scheduledStart: mutationEntity.scheduledStart, evaluationStatus: 'Scheduled',
      });
      if (cleanPath.endsWith('/cancel')) Object.assign(linkedCandidate, { evaluationStatus: 'Cancelled' });
      if (cleanPath.endsWith('/complete') || cleanPath.endsWith('/rejection-remarks')) {
        const decision = mutationEntity.candidateDecision || null;
        Object.assign(linkedCandidate, {
          evaluationStatus: 'Completed',
          candidateDecision: decision,
          rejectionRemarks: mutationEntity.rejectionRemarks || null,
        });
        patchSharedCandidate(candidateId, {
          evaluationStatus: 'Completed',
          candidateDecision: decision,
          rejectionRemarks: mutationEntity.rejectionRemarks || null,
          updatedAt: now,
        });
        patchSharedInterview(entityId, {
          candidateDecision: decision,
          rejectionRemarks: mutationEntity.rejectionRemarks || null,
          rejectionRemarksSubmittedAt: mutationEntity.rejectionRemarksSubmittedAt || null,
          rejectionRemarksSubmittedBy: mutationEntity.rejectionRemarksSubmittedBy || null,
          completionOutcome: mutationEntity.completionOutcome || null,
          incompleteReason: mutationEntity.incompleteReason || null,
          notes: mutationEntity.notes || null,
          status: 'Completed',
          completedAt: mutationEntity.completedAt || now,
        });
      }
      data.mutations.push({ family: 'candidates', path: `/candidates/${encodeURIComponent(candidateId)}`, method: 'PATCH', entityId: candidateId, entity: linkedCandidate });
    }
  }
  saveAccountData(activeAccountId, data);
  notifyAccountDataChanged({ family, path: cleanPath, entityId, entity: mutationEntity, method, removed });
  if (linkedCandidate) notifyAccountDataChanged({ family: 'candidates', path: `/candidates/${encodeURIComponent(String(linkedCandidate.id))}`, entityId: linkedCandidate.id, entity: linkedCandidate, method: 'PATCH' });

  // /evaluators/switch-candidate always returns earlier (admin-initiated or pending request).
  if (cleanPath.includes('/review')) return family === 'feedback' ? { feedback: entity } : { ok: true };
  if (cleanPath.endsWith('/read') || cleanPath.endsWith('/read-all')) return { ok: true };
  if (method === 'DELETE') return family === 'evaluators' ? { evaluator: entity } : { ok: true };
  if (family === 'sheets') return { sheet: entity };
  if (family === 'feedback' && cleanPath.includes('/submit/')) return { feedback: entity };
  if (family === 'reports') return { report: entity };
  if (family === 'clients') return { client: entity, ok: true };
  if (family === 'admin' && cleanPath.includes('/config')) return { config: entity };
  if (cleanPath.includes('/skillsets')) {
    const storedMutation = data.mutations[data.mutations.length - 1];
    const skillId = String(storedMutation.entity?.skillId || payload.skillId || makeId('skill'));
    const profile = { ...existing, ...payload };
    if (storedMutation.entity?.skill) profile.skillsets = [...(Array.isArray(existing.skillsets) ? existing.skillsets as unknown[] : []), storedMutation.entity.skill];
    return { evaluator: profile, skillId };
  }
  if (cleanPath.includes('/availability/slots')) {
    const storedMutation = data.mutations[data.mutations.length - 1];
    return { evaluator: entity, slotId: String(storedMutation.entity?.slotId || payload.slotId || '') };
  }
  if (cleanPath.includes('/questions') || cleanPath.endsWith('/finalize') || cleanPath.endsWith('/process')) return { transcript: entity };
  if (family === 'evaluators') return { evaluator: entity };
  if (family === 'candidates') return { candidate: entity };
  if (family === 'interviews') return { interview: entity, ...(cleanPath.endsWith('/request-swap') ? { swapRequest: { id: makeId('swap'), status: 'Pending', reason: payload.reason || '', createdAt: now } } : {}) };
  if (family === 'matching') return { weights: payload };
  if (family === 'skills') return { skill: mutationEntity };
  return { ok: true, [singularKey]: entity };
}

export function getActiveApiAccountId(): string | null {
  if (activeAccountId) return activeAccountId;
  // Recover after HMR / refresh races so mock mutations stay on the signed-in demo account.
  const remembered = getRememberedApiAccountId();
  if (remembered) {
    activeAccountId = remembered;
    try {
      activeAccountName = sessionStorage.getItem('sylvaeval_active_account_name');
    } catch {
      // keep null name; id recovery is enough for store writes
    }
  }
  return activeAccountId;
}

export function getActiveApiAccountName(): string | null {
  if (activeAccountName) return activeAccountName;
  try { return sessionStorage.getItem('sylvaeval_active_account_name'); } catch { return null; }
}

export function getActiveApiAccountRole(): string | null {
  const accountId = getActiveApiAccountId();
  if (!accountId) return null;
  const user = directory.users.find((row) => row.id === accountId);
  return user?.role || null;
}

function requireAccountRole(allowed: string[], message: string): void {
  const role = getActiveApiAccountRole();
  if (!role || !allowed.includes(role)) throw new Error(message);
}

function findSheetForRecheck(data: AccountData, existing: RecheckRecord): Record<string, unknown> | undefined {
  const sheets = listAccountEntities(data, 'sheets');
  if (existing.sheetId) {
    const byId = sheets.find((row) => String(row.id) === existing.sheetId);
    if (byId) return byId;
  }
  return (
    sheets.find((row) => String(row.evaluationId || '') === existing.evaluationId && String(row.submissionSource || 'EVALUATOR') !== 'ADMIN') ||
    sheets.find((row) => String(row.evaluationId || '') === existing.evaluationId)
  );
}

function overallFromCriteria(criteria: Array<Record<string, unknown>>): number {
  const ratings = criteria
    .map((row) => Number(row.rating))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (!ratings.length) return 0;
  return Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10;
}

function ensureAdminEvaluatorSeed(evaluators: Array<Record<string, unknown>>): Array<Record<string, unknown>> {
  const workspaceEvaluators = ((workspace as Record<string, unknown>)['/evaluators'] as { evaluators?: Array<Record<string, unknown>> } | undefined)?.evaluators;
  const admin = workspaceEvaluators?.find((row) => String(row.id) === 'EV-ADMIN');
  if (!admin) return evaluators;
  if (evaluators.some((row) => String(row.id) === 'EV-ADMIN')) return evaluators;
  return [structuredClone(admin), ...evaluators];
}

export function getLocalMatchingRecommendations(path: string): unknown | undefined {
  if (!activeAccountId) return undefined;
  const segments = path.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
  const candidateId = segments[segments.length - 1];
  const data = getAccountData(activeAccountId);
  const candidate = findExistingEntity('candidates', candidateId);
  if (!candidate) return undefined;

  let evaluators = listAccountEntities(data, 'evaluators');
  evaluators = ensureAdminEvaluatorSeed(evaluators);

  const weightsSnapshot = Object.entries(data.snapshots).find(([key]) => key.split('?')[0] === '/matching/weights')?.[1] as Record<string, unknown> | undefined;
  const weights = (weightsSnapshot || {
    skillWeight: 40,
    experienceWeight: 25,
    preferenceWeight: 15,
    availabilityWeight: 20,
    bufferMinutes: 15,
  }) as Record<string, number>;
  const query = new URLSearchParams(path.split('?')[1] || '');

  return buildMatchingRecommendationsPayload({
    candidate,
    evaluators,
    weights,
    includeUnavailable: query.get('includeUnavailable') === 'true',
    bufferMinutes: weights.bufferMinutes || 15,
  });
}

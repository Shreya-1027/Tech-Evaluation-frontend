import workspace from '../mock-data/workspace.json';
import { buildMatchingRecommendationsPayload } from './matchingEngine';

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

function getAccountData(userId: string): AccountData {
  const inMemory = memoryStore.get(userId);
  if (inMemory) {
    ensureAdminEvaluatorInAccount(inMemory);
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
    sheets: 'sheets',
    transcripts: 'transcripts',
    reports: 'reports',
    notifications: 'notifications',
    skills: 'skills',
    history: 'history',
    audit: 'auditLogs',
  };
  return keys[family] || null;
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
    const index = rows.findIndex((row) => String(row.id || '') === mutation.entityId || String(row.interviewId || row.interview_id || '') === mutation.entityId);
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
  const snapshot = data.snapshots[fullPath] ?? data.snapshots[basePath];
  if (snapshot === undefined) return undefined;
  return data.mutations.reduce<unknown>((value, mutation) => applyMutation(value, mutation, fullPath), clone(snapshot)) as T;
}

export function saveAccountSnapshot<T>(path: string, value: T): void {
  if (!activeAccountId) return;
  const data = getAccountData(activeAccountId);
  data.snapshots[getSnapshotPath(path)] = clone(value);
  saveAccountData(activeAccountId, data);
}

function inferFamily(path: string): string {
  const root = path.split('?')[0].split('/').filter(Boolean)[0] || '';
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
  const base = Object.entries(data.snapshots).find(([path, value]) =>
    path.split('?')[0] === `/${family}` && value && typeof value === 'object' && Array.isArray((value as Record<string, unknown>)[key])
  )?.[1] as Record<string, unknown> | undefined;
  const rows = Array.isArray(base?.[key]) ? clone(base![key] as Array<Record<string, unknown>>) : [];
  for (const mutation of data.mutations.filter((item) => item.family === family)) {
    const index = rows.findIndex((row) => String(row.id || row.interviewId || row.interview_id || '') === mutation.entityId);
    if (mutation.removed) {
      if (index >= 0) rows.splice(index, 1);
    } else if (mutation.entity) {
      if (index >= 0) rows[index] = { ...rows[index], ...mutation.entity };
      else if (mutation.method === 'POST') rows.unshift(mutation.entity);
    }
  }
  return rows;
}

function validateLocalAssignment(data: AccountData, interviewId: string, payload: Record<string, unknown>): void {
  const evaluatorId = String(payload.evaluatorId || '');
  const start = Date.parse(String(payload.startIso || ''));
  const end = Date.parse(String(payload.endIso || ''));
  if (!evaluatorId || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error('Choose an evaluator and a valid interview time.');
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

export function saveLocalApiMutation(path: string, method: string, body: BodyInit | null | undefined): unknown {
  if (!activeAccountId) throw new Error('Sign in before changing account data.');
  const cleanPath = path.split('?')[0];
  const family = inferFamily(cleanPath);
  const segments = cleanPath.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
  const payload = bodyObject(body);
  const data = getAccountData(activeAccountId);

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
    const swapRequest = { id: makeId('swap'), reason, status: 'Pending', createdAt: now };
    data.mutations.push({
      family: 'interviews', path: cleanPath, method, entityId: interviewId,
      entity: { ...interview, status: 'Swap Requested', swapRequest },
    });
    saveAccountData(activeAccountId, data);
    notifyAccountDataChanged({ family: 'interviews', path: cleanPath, entity: data.mutations[data.mutations.length - 1].entity, method });
    return { ok: true, replacementEvaluatorId: replacementId, originalEvaluatorId: originalId };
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
          : resourceSegments.find((part) => !['sheets', 'submit', 'list', 'review', 'read', 'read-all', 'active', 'assign', 'start', 'complete', 'incomplete', 'cancel', 'process', 'finalize', 'questions', 'skillsets', 'availability', 'weekly', 'slots', 'preferences', 'switch-permission', 'validate-slot', 'weights', 'config'].includes(part)) || makeId(family);
  const existing = findExistingEntity(family, entityId) || {};
  const now = new Date().toISOString();
  const entity: Record<string, unknown> = {
    ...existing,
    ...payload,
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

  if (family === 'candidates' && isCreate) {
    Object.assign(entity, {
      createdDate: now,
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
    if (cleanPath.endsWith('/complete')) Object.assign(entity, { status: 'Completed', completedAt: now });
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
  if (family === 'feedback' || family === 'sheets') Object.assign(entity, { status: payload.action || 'Submitted', comments: payload.comments || '' });
  if (family === 'evaluators' && cleanPath.endsWith('/active')) Object.assign(entity, { active: payload.active, profileStatus: payload.active ? 'Active' : 'Inactive' });
  if (family === 'evaluators' && cleanPath.endsWith('/switch-permission')) Object.assign(entity, { candidateSwitchEnabled: payload.enabled });
  if (family === 'notifications' && cleanPath.endsWith('/read')) Object.assign(entity, { read: true });
  if (family === 'notifications' && cleanPath.endsWith('/read-all')) Object.assign(entity, { read: true });
  if (family === 'skills' && isCreate) Object.assign(entity, { active: true });
  if (cleanPath.endsWith('/request-swap')) {
    entity.swapRequest = { id: makeId('swap'), reason: payload.reason || '', status: 'Pending', createdAt: now };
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
      if (cleanPath.endsWith('/complete')) Object.assign(linkedCandidate, { evaluationStatus: 'Completed' });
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
  return activeAccountId;
}

export function getActiveApiAccountName(): string | null {
  if (activeAccountName) return activeAccountName;
  try { return sessionStorage.getItem('sylvaeval_active_account_name'); } catch { return null; }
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

  const evaluatorSnapshot = Object.entries(data.snapshots).find(([key]) => key.split('?')[0] === '/evaluators')?.[1] as { evaluators?: Array<Record<string, unknown>> } | undefined;
  if (!evaluatorSnapshot?.evaluators) return undefined;

  // Keep TE Admin self-assignment profile available even when older account snapshots predate EV-ADMIN.
  evaluatorSnapshot.evaluators = ensureAdminEvaluatorSeed(evaluatorSnapshot.evaluators);
  data.snapshots['/evaluators'] = evaluatorSnapshot;
  saveAccountData(activeAccountId, data);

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
    evaluators: evaluatorSnapshot.evaluators,
    weights,
    includeUnavailable: query.get('includeUnavailable') === 'true',
    bufferMinutes: weights.bufferMinutes || 15,
  });
}

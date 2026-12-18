/**
 * Cross-role workflow overlay for Recruiter / Evaluator / TE Admin.
 * Persists sheets, feedback, candidate patches, and recheck requests in one
 * localStorage key so login switches still see the same candidate records.
 */

export type RecheckDecision = 'Selected' | 'Rejected';

export type RecheckRecord = {
  id: string;
  candidateId: string;
  candidateName: string;
  evaluationId: string;
  interviewId: string;
  clientName?: string;
  appliedPosition?: string;
  recruiterId?: string;
  recruiterName: string;
  reason: string;
  requestedAt: string;
  status: 'Recheck Pending' | RecheckDecision;
  decision?: RecheckDecision;
  decidedAt?: string;
  decidedBy?: string;
  decisionComments?: string;
  sheetId?: string;
  feedbackId?: string;
};

type SharedWorkflowState = {
  sheets: Record<string, Record<string, unknown>>;
  feedback: Record<string, Record<string, unknown>>;
  candidates: Record<string, Record<string, unknown>>;
  interviews: Record<string, Record<string, unknown>>;
  rechecks: Record<string, RecheckRecord>;
  notifications: Array<Record<string, unknown>>;
};

const STORAGE_KEY = 'sylvaeval_shared_workflow_v1';

const emptyState = (): SharedWorkflowState => ({
  sheets: {},
  feedback: {},
  candidates: {},
  interviews: {},
  rechecks: {},
  notifications: [],
});

function readState(): SharedWorkflowState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<SharedWorkflowState>;
    return {
      sheets: parsed.sheets && typeof parsed.sheets === 'object' ? parsed.sheets : {},
      feedback: parsed.feedback && typeof parsed.feedback === 'object' ? parsed.feedback : {},
      candidates: parsed.candidates && typeof parsed.candidates === 'object' ? parsed.candidates : {},
      interviews: parsed.interviews && typeof parsed.interviews === 'object' ? parsed.interviews : {},
      rechecks: parsed.rechecks && typeof parsed.rechecks === 'object' ? parsed.rechecks : {},
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch {
    return emptyState();
  }
}

function writeState(state: SharedWorkflowState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep in-session behavior if storage is unavailable.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sylvaeval:shared-workflow-changed', { detail: { at: Date.now() } }));
  }
}

function entityKey(entity: Record<string, unknown>, fallbackId?: string): string {
  return String(entity.id || fallbackId || '');
}

export function upsertSharedSheet(entity: Record<string, unknown>): void {
  const id = entityKey(entity);
  if (!id) return;
  const state = readState();
  state.sheets[id] = { ...(state.sheets[id] || {}), ...entity, id };
  writeState(state);
}

export function upsertSharedFeedback(entity: Record<string, unknown>): void {
  const id = entityKey(entity);
  if (!id) return;
  const state = readState();
  state.feedback[id] = { ...(state.feedback[id] || {}), ...entity, id };
  writeState(state);
}

export function patchSharedCandidate(candidateId: string, patch: Record<string, unknown>): void {
  if (!candidateId) return;
  const state = readState();
  state.candidates[candidateId] = { ...(state.candidates[candidateId] || {}), ...patch, id: candidateId };
  writeState(state);
}

export function patchSharedInterview(interviewId: string, patch: Record<string, unknown>): void {
  if (!interviewId) return;
  const state = readState();
  state.interviews[interviewId] = { ...(state.interviews[interviewId] || {}), ...patch, id: interviewId };
  writeState(state);
}

export function upsertSharedRecheck(record: RecheckRecord): void {
  const state = readState();
  state.rechecks[record.id] = { ...(state.rechecks[record.id] || {}), ...record };
  writeState(state);
}

export function pushSharedNotification(notification: Record<string, unknown>): void {
  const state = readState();
  state.notifications = [
    {
      id: String(notification.id || `NTF-WF-${Date.now().toString(36)}`),
      read: false,
      createdAt: new Date().toISOString(),
      ...notification,
    },
    ...state.notifications,
  ].slice(0, 100);
  writeState(state);
}

export function listSharedSheets(): Array<Record<string, unknown>> {
  return Object.values(readState().sheets);
}

export function listSharedFeedback(): Array<Record<string, unknown>> {
  return Object.values(readState().feedback);
}

export function listSharedRechecks(): RecheckRecord[] {
  return Object.values(readState().rechecks).sort(
    (a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt)
  );
}

export function listSharedCandidates(): Array<Record<string, unknown>> {
  return Object.values(readState().candidates);
}

export function getSharedCandidatePatch(candidateId: string): Record<string, unknown> | undefined {
  return readState().candidates[candidateId];
}

export function getSharedInterviewPatch(interviewId: string): Record<string, unknown> | undefined {
  return readState().interviews[interviewId];
}

export function listSharedNotifications(): Array<Record<string, unknown>> {
  return readState().notifications;
}

/** Merge shared overlays into account-scoped rows (shared wins on same id). */
export function mergeSharedIntoRows(
  family: 'sheets' | 'feedback' | 'candidates' | 'interviews',
  rows: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  const state = readState();
  const overlay =
    family === 'sheets'
      ? state.sheets
      : family === 'feedback'
        ? state.feedback
        : family === 'candidates'
          ? state.candidates
          : state.interviews;

  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const id = String(row.id || '');
    if (id) byId.set(id, { ...row });
  }
  for (const [id, patch] of Object.entries(overlay)) {
    const existing = byId.get(id);
    byId.set(id, existing ? { ...existing, ...patch, id } : { ...patch, id });
  }

  // Prefer the shared stable id (TES-EVAL-*/FDB-EVAL-*) when the same evaluation+source appears twice.
  if (family === 'sheets' || family === 'feedback') {
    const byEvalSource = new Map<string, Record<string, unknown>>();
    for (const row of byId.values()) {
      const evalKey = String(row.evaluationId || row.interviewId || '');
      const source = String(row.submissionSource || 'EVALUATOR');
      if (!evalKey) {
        byEvalSource.set(`id:${String(row.id || Math.random())}`, row);
        continue;
      }
      const key = `${evalKey}::${source}`;
      const prior = byEvalSource.get(key);
      if (!prior) {
        byEvalSource.set(key, row);
        continue;
      }
      const preferSharedId = String(row.id || '').startsWith(family === 'sheets' ? 'TES-' : 'FDB-');
      const priorSharedId = String(prior.id || '').startsWith(family === 'sheets' ? 'TES-' : 'FDB-');
      const winner = preferSharedId || !priorSharedId ? row : prior;
      const loser = winner === row ? prior : row;
      byEvalSource.set(key, {
        ...loser,
        ...winner,
        id: String(winner.id || loser.id),
      });
    }
    return Array.from(byEvalSource.values());
  }

  return Array.from(byId.values());
}

export function clearSharedWorkflowStore(): void {
  writeState(emptyState());
}

export function isRecruiterDocumentVisible(record: Record<string, unknown>): boolean {
  const status = String(record.reportStatus || record.status || '');
  if (
    status === 'Correction Required'
    || status === 'Returned for Correction'
    || status === 'Correction in Progress'
    || status === 'Draft'
    || status === 'Report Pending'
  ) {
    return false;
  }

  const source = String(record.submissionSource || 'EVALUATOR');
  // TE Admin own My Evaluations docs are visible to Recruiter as soon as they are submitted.
  // Older submitted ADMIN records may still have recruiterVisible false from the previous Forward step.
  if (source === 'ADMIN') {
    if (record.recruiterVisible === true) return true;
    return (
      status === 'Submitted'
      || status === 'Approved'
      || status === 'Forwarded to Recruiter'
      || status === 'Feedback Submitted'
      || Boolean(record.submittedAt)
      || Boolean(record.forwardedAt)
    );
  }

  if (record.recruiterVisible === false) return false;
  // Explicit visibility from Evaluator submit, TE Admin Approve, or Forward.
  if (record.recruiterVisible === true) return true;

  // Evaluator submissions are eligible once submitted (and not returned).
  return (
    status === 'Submitted'
    || status === 'Approved'
    || status === 'Forwarded to Recruiter'
    || status === 'Feedback Submitted'
    || Boolean(record.forwardedAt)
  );
}

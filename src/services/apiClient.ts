import {
  AppNotification,
  AuditLogEntry,
  CalendarEventDto,
  CandidateDto,
  ClientDto,
  EvaluatorProfileDto,
  EvaluatorRecommendationDto,
  InterviewDto,
  MeetingPlatformType,
  SchedulingConfigDto,
  TranscriptBundleDto,
  WorkingShiftDto,
} from '../types';

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeoutMs: 15000,
  withCredentials: true,
};

const TOKEN_STORAGE_KEY = 'sylvaeval_api_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) message = errBody.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }

  return res;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return (await apiRequest(path, init)).json() as Promise<T>;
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
  const quotedName = header.match(/filename\s*=\s*"([^"]+)"/i)?.[1];
  if (quotedName) return quotedName;
  return header.match(/filename\s*=\s*([^;]+)/i)?.[1]?.trim() || '';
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
}

export const authApi = {
  login: (identifier: string, password: string) =>
    apiFetch<{ user: SessionUserDto; token: string; requiresMfa: boolean }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  demoSwitch: (payload: { username?: string; role?: string }) =>
    apiFetch<{ user: SessionUserDto; token: string }>('/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  me: () => apiFetch<{ user: SessionUserDto }>('/auth/me'),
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
  resumeUrl: (id: string) =>
    `${API_CONFIG.baseUrl.replace(/\/+$/, '')}/candidates/${encodeURIComponent(id)}/resume`,
  resume: async (id: string, fallbackFileName = ''): Promise<CandidateFileResponse> => {
    const response = await apiRequest(`/candidates/${encodeURIComponent(id)}/resume`);
    const fileName = getContentDispositionFileName(response.headers.get('Content-Disposition')) || fallbackFileName;
    const responseType = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() || '';
    const extension = fileName.toLowerCase().split('.').pop();
    const contentType = responseType && responseType !== 'application/octet-stream'
      ? responseType
      : extension === 'pdf'
        ? 'application/pdf'
        : extension === 'docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : extension === 'doc'
            ? 'application/msword'
            : responseType || 'application/octet-stream';
    const responseBlob = await response.blob();
    const blob = responseBlob.type === contentType
      ? responseBlob
      : new Blob([responseBlob], { type: contentType });
    return { blob, fileName, contentType };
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
    const token = getStoredToken();
    const res = await fetch(`${API_CONFIG.baseUrl}/transcripts/${encodeURIComponent(interviewId)}/export?format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.blob();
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
    const qs = new URLSearchParams(filters || {});
    const token = getStoredToken();
    const res = await fetch(`${API_CONFIG.baseUrl}/reports/export/${type}${qs.toString() ? `?${qs}` : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Excel export failed (${res.status})`);
    return res.blob();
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
  getIntegrationsStatus: () =>
    apiFetch<{
      meetingPlatforms: Array<{
        platform: MeetingPlatformType;
        configured: boolean;
        requiredEnvVars: string[];
        missingEnvVars: string[];
        requiredScopes: string[];
        oauthFlow: string;
      }>;
      sttProviders: Array<{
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

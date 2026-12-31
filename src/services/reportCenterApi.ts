import { apiFetch, downloadAuthorized, reportApi } from './apiClient';

export const REPORT_TIMEZONE = 'Asia/Kolkata';
export const REPORT_PERIODS = ['Today', 'This Week', 'This Month', 'This Year', 'Custom'] as const;
export type ReportPeriodLabel = (typeof REPORT_PERIODS)[number];
export type ReportType = 'operational' | 'evaluator-performance' | 'client-wise' | 'feedback';

export interface PeriodQuery {
  range: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface TableQuery {
  search: string;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface ResolvedPeriod {
  range: string;
  start: string;
  end: string;
  timezone: string;
}

interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface OverviewStatistics {
  totalEvaluators: number;
  totalCandidatesEvaluated: number;
  totalEvaluationsCompleted: number;
  pendingEvaluations: number;
  evaluationsThisMonth: number;
  reportsGenerated: number;
  rejectedCandidates: number;
}

export interface PeriodBucket {
  period: string;
  count: number;
}

export interface EvaluatorPerformance {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  active: boolean;
  skills: string[];
  assignedCandidates: number;
  totalEvaluations: number;
  completedEvaluations: number;
  pendingEvaluations: number;
  incompleteEvaluations: number;
  selectedCandidates: number;
  rejectedCandidates: number;
  completionRate: number;
  averageTurnaroundHours: number | null;
  averageDurationMins: number | null;
  averageRating: number | null;
  corrections: number;
  rechecks: number;
  lastEvaluationDate: string;
  summaryByDay: PeriodBucket[];
  summaryByMonth: PeriodBucket[];
  summaryByYear: PeriodBucket[];
}

export interface WorkloadItem {
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientId: string;
  clientName: string;
  jobId: string;
  appliedPosition: string;
  requiredExperienceYears: number;
  interviewStatus: string;
  rescheduled: boolean;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  durationMins: number;
  timezone: string;
  completionOutcome: string | null;
  candidateDecision: string | null;
  assignmentDate: string | null;
  localDate: string;
}

export interface WorkloadEvaluator {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  timezone: string;
  availabilityStatus: string;
  workloadStatus: string;
  availableSlots: number;
  totalCapacity: number;
  maxInterviewsPerDay: number;
  maxWeeklyLoad: number;
  currentLoad: number;
  bookedInPeriod: number;
  usedCapacity: number;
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
  nextAvailableSlot: string | null;
  unavailableReason: string;
  schedule: WorkloadItem[];
}

export interface WorkloadResponse extends PageMeta {
  period: ResolvedPeriod;
  rangeLabel: string;
  summary: {
    totalActiveEvaluators: number;
    candidatesScheduledToday: number;
    interviewsCompletedToday: number;
    interviewsPendingToday: number;
    upcomingInterviews: number;
    unassignedCandidates: number;
    evaluatorsAtCapacity: number;
    freeEvaluators: number;
  };
  evaluators: WorkloadEvaluator[];
}

export interface WorkloadQuery extends PeriodQuery, TableQuery {
  evaluatorId?: string;
  status?: string;
  clientId?: string;
  jobId?: string;
  tableSearch?: string;
}

export interface ReportFilterOptions {
  evaluators: Array<{ id: string; name: string; employeeId: string; active: boolean }>;
  clients: Array<{ id: string; name: string }>;
  jobs: Array<{
    id: string;
    title: string;
    clientId: string;
    clientName: string;
    department: string;
    experience: string;
    skills: string[];
    active: boolean;
  }>;
}

export interface GeneratedReportSummary {
  id: string;
  title: string;
  reportType: ReportType;
  status: string;
  filters: Record<string, unknown>;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  generatedBy: string;
  forwardedAt: string | null;
  forwardedBy: string | null;
  rowCount: number;
}

export interface GeneratedReport extends GeneratedReportSummary {
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number | null>>;
}

export interface GenerateReportPayload {
  type: ReportType;
  title: string;
  filters: PeriodQuery & { evaluator?: string; evaluatorId?: string; client?: string; clientId?: string };
}

const BASE = '/reports/center';
const inFlight = new Map<string, Promise<unknown>>();

/** GET with query parameters; identical concurrent requests share one network call. */
function get<T>(path: string, params: object = {}): Promise<T> {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value));
  }
  const url = `${BASE}${path}${qs.toString() ? `?${qs}` : ''}`;
  const pending = inFlight.get(url);
  if (pending) return pending as Promise<T>;
  const request = apiFetch<T>(url).finally(() => inFlight.delete(url));
  inFlight.set(url, request);
  return request;
}

export const reportCenterApi = {
  overview: (period: PeriodQuery) =>
    get<{ period: ResolvedPeriod; statistics: OverviewStatistics }>('/overview', period),
  filters: () => get<ReportFilterOptions>('/filters'),
  performance: (query: PeriodQuery & TableQuery) =>
    get<PageMeta & { period: ResolvedPeriod; evaluators: EvaluatorPerformance[] }>('/performance', query),
  performanceDetail: (id: string, period: PeriodQuery) =>
    get<{ period: ResolvedPeriod; evaluator: EvaluatorPerformance }>(`/performance/${encodeURIComponent(id)}`, period),
  workload: (query: WorkloadQuery) => get<WorkloadResponse>('/workload', query),
  reports: (query: PeriodQuery & TableQuery) =>
    get<PageMeta & { period: ResolvedPeriod; reports: GeneratedReportSummary[] }>('/reports', query),
  report: (id: string) => get<{ report: GeneratedReport }>(`/reports/${encodeURIComponent(id)}`),
  generate: async (payload: GenerateReportPayload) => {
    const result = await apiFetch<{ report: GeneratedReport }>(`${BASE}/reports`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    inFlight.clear();
    return result;
  },
  forward: async (id: string) => {
    const result = await reportApi.forwardGenerated(id);
    inFlight.clear();
    return result;
  },
  exportReport: (id: string, format: 'xlsx' | 'pdf' | 'docx') =>
    downloadAuthorized(`${BASE}/reports/${encodeURIComponent(id)}/export?format=${format}`),
  invalidate: () => inFlight.clear(),
};

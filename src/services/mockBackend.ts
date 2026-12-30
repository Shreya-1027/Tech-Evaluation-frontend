/**
 * Frontend-only mock API layer.
 * No network calls — data comes from src/mock-data/* and localStorage via accountDataStore.
 * This is NOT real server persistence.
 */
import workspace from '../mock-data/workspace.json';
import directory from '../mock-data/directory.json';
import { jobMatchesFilter, resolveJobIdForRole } from '../mock-data/jobMaster';
import { getAccountCollection } from './accountDataStore';
import { buildMatchingRecommendationsPayload } from './matchingEngine';

export const IS_FRONTEND_MOCK_LAYER = import.meta.env.VITE_USE_MOCK === 'true';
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
  // Prefer the active account's mutated collections so derived endpoints (workload, reports, etc.)
  // stay connected to assignment / availability / interview actions.
  try {
    const live = getAccountCollection(family);
    if (live) return clone(live);
  } catch {
    // Fall back to static workspace seed when account store is unavailable.
  }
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
  const evaluators = collectionFromWorkspace('evaluators');
  const now = new Date();
  const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  const completedInterviews = interviews.filter((item) => String(item.status || '') === 'Completed');
  const pendingInterviews = interviews.filter((item) =>
    ['Scheduled', 'Upcoming', 'In Progress', 'Assigned', 'Pending Assignment', 'Evaluation Requested'].includes(String(item.status || ''))
  );
  const rejectedCandidates = candidates.filter((item) =>
    /reject/i.test(String(item.evaluationStatus || item.status || ''))
  ).length;
  const evaluationsThisMonth = completedInterviews.filter((item) =>
    String(item.completedAt || item.scheduledStart || '').startsWith(monthPrefix)
  ).length;

  const evaluatorPerformance = evaluators.map((evaluator) => {
    const evaluatorId = String(evaluator.id || '');
    const assigned = interviews.filter((item) => String(item.evaluatorId || '') === evaluatorId);
    const completed = assigned.filter((item) => String(item.status || '') === 'Completed');
    const pending = assigned.filter((item) => String(item.status || '') !== 'Completed' && String(item.status || '') !== 'Cancelled');
    const lastEvaluationDate = completed
      .map((item) => String(item.completedAt || item.scheduledStart || ''))
      .filter(Boolean)
      .sort()
      .at(-1) || '';

    return {
      evaluatorId,
      evaluatorName: String(evaluator.name || 'Evaluator'),
      employeeId: String(evaluator.employeeId || ''),
      assignedCandidates: assigned.length,
      completedEvaluations: completed.length,
      pendingEvaluations: pending.length,
      rejectedCandidates: 0,
      lastEvaluationDate,
      summaryByDay: [],
      summaryByMonth: [],
      summaryByYear: [],
    };
  });

  return {
    period: {
      range: 'This Month',
      start: `${monthPrefix}-01`,
      end: now.toISOString().slice(0, 10),
    },
    statistics: {
      totalEvaluators: evaluators.length,
      totalCandidatesEvaluated: new Set(
        completedInterviews.map((item) => String(item.candidateId || item.candidateName || '')).filter(Boolean)
      ).size || candidates.filter((item) => String(item.evaluationStatus || '').includes('Completed')).length,
      totalEvaluationsCompleted: completedInterviews.length || feedback.length,
      pendingEvaluations: pendingInterviews.length,
      evaluationsThisMonth,
      reportsGenerated: 0,
      rejectedCandidates,
    },
    evaluatorPerformance,
  };
}

/** Compact demo interviews so Daily Workload is not an empty zero grid in the TE Admin demo. */
function buildDemoWorkloadInterviews(dateFrom: string): Array<Record<string, unknown>> {
  const day = dateFrom;
  return [
    { id: 'INT-WL-01', candidateId: 'CND-2026-105', candidateName: 'Vikramaditya Rao', clientId: 'CL-01', clientName: 'Infosys', appliedPosition: 'Senior Django & AWS Platform Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-06', evaluatorName: 'Aisha Khan', employeeId: 'EMP-TE-106', scheduledStart: `${day}T04:00:00.000Z`, scheduledEnd: `${day}T05:00:00.000Z`, status: 'Completed', durationMins: 60, timezone: 'Asia/Kolkata', completionOutcome: 'Recommended' },
    { id: 'INT-WL-02', candidateId: 'CND-2026-106', candidateName: 'Neha Deshmukh', clientId: 'CL-02', clientName: 'JPMorgan Chase (JPMC)', appliedPosition: 'Python Backend Engineer', requiredExperienceYears: 5, evaluatorId: 'EV-06', evaluatorName: 'Aisha Khan', employeeId: 'EMP-TE-106', scheduledStart: `${day}T07:30:00.000Z`, scheduledEnd: `${day}T08:30:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-03', candidateId: 'CND-2026-001', candidateName: 'Aarav Kulkarni', clientId: 'CL-01', clientName: 'Infosys', appliedPosition: 'Java Microservices Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-06', evaluatorName: 'Aisha Khan', employeeId: 'EMP-TE-106', scheduledStart: `${day}T10:00:00.000Z`, scheduledEnd: `${day}T11:00:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-04', candidateId: 'CND-2026-004', candidateName: 'Rohan Malhotra', clientId: 'CL-01', clientName: 'Infosys', appliedPosition: 'Staff Python Backend Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-04', evaluatorName: 'Elena Rostova', employeeId: 'EMP-TE-104', scheduledStart: `${day}T05:00:00.000Z`, scheduledEnd: `${day}T06:00:00.000Z`, status: 'In Progress', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-05', candidateId: 'CND-2026-006', candidateName: 'Ishita Sengupta', clientId: 'CL-02', clientName: 'JPMorgan Chase (JPMC)', appliedPosition: 'FastAPI Engineer', requiredExperienceYears: 7, evaluatorId: 'EV-04', evaluatorName: 'Elena Rostova', employeeId: 'EMP-TE-104', scheduledStart: `${day}T09:00:00.000Z`, scheduledEnd: `${day}T10:00:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-06', candidateId: 'CND-2026-107', candidateName: 'Kabir Mehta', clientId: 'CL-03', clientName: 'Morgan Stanley', appliedPosition: 'Senior Cloud & Kubernetes Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-03', evaluatorName: 'Marcus Vance', employeeId: 'EMP-TE-103', scheduledStart: `${day}T06:30:00.000Z`, scheduledEnd: `${day}T07:30:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-07', candidateId: 'CND-2026-002', candidateName: 'Sophia Alvarez', clientId: 'CL-02', clientName: 'JPMorgan Chase (JPMC)', appliedPosition: 'Lead React & Node.js Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-09', evaluatorName: 'Kavita Iyer', employeeId: 'EMP-TE-109', scheduledStart: `${day}T08:00:00.000Z`, scheduledEnd: `${day}T09:00:00.000Z`, status: 'Completed', durationMins: 60, timezone: 'Asia/Kolkata', completionOutcome: 'Recommended' },
    { id: 'INT-WL-08', candidateId: 'CND-2026-007', candidateName: 'Maya Srinivasan', clientId: 'CL-05', clientName: 'Solis Energy Grid', appliedPosition: 'Senior React Engineer', requiredExperienceYears: 6, evaluatorId: 'EV-02', evaluatorName: 'Priya Subramanian', employeeId: 'EMP-TE-102', scheduledStart: `${day}T11:00:00.000Z`, scheduledEnd: `${day}T11:45:00.000Z`, status: 'Scheduled', durationMins: 45, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-09', candidateId: 'CND-2026-003', candidateName: 'Liam Henderson', clientId: 'CL-04', clientName: 'Veridian Financial', appliedPosition: 'ML Platform Engineer', requiredExperienceYears: 5, evaluatorId: 'EV-05', evaluatorName: 'Nikhil Chatterjee', employeeId: 'EMP-TE-105', scheduledStart: `${day}T12:00:00.000Z`, scheduledEnd: `${day}T13:00:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-10', candidateId: 'CND-2026-005', candidateName: 'Neha Deshpande', clientId: 'CL-01', clientName: 'Infosys', appliedPosition: 'Backend Engineer', requiredExperienceYears: 4, evaluatorId: 'EV-01', evaluatorName: 'Siddharth Verma', employeeId: 'EMP-TE-101', scheduledStart: `${day}T03:30:00.000Z`, scheduledEnd: `${day}T04:30:00.000Z`, status: 'Completed', durationMins: 60, timezone: 'Asia/Kolkata', completionOutcome: 'Hold' },
    { id: 'INT-WL-11', candidateId: 'CND-2026-008', candidateName: 'Anjali Krishnan', clientId: 'CL-03', clientName: 'Morgan Stanley', appliedPosition: 'Cloud Engineer', requiredExperienceYears: 5, evaluatorId: 'EV-07', evaluatorName: 'Oliver Grant', employeeId: 'EMP-TE-107', scheduledStart: `${day}T13:00:00.000Z`, scheduledEnd: `${day}T14:00:00.000Z`, status: 'Scheduled', durationMins: 60, timezone: 'Asia/Kolkata' },
    { id: 'INT-WL-12', candidateId: 'CND-2026-009', candidateName: 'Devansh Joshi', clientId: 'CL-05', clientName: 'Solis Energy Grid', appliedPosition: 'Frontend Engineer', requiredExperienceYears: 4, evaluatorId: 'EV-08', evaluatorName: 'Rina Patel', employeeId: 'EMP-TE-108', scheduledStart: `${day}T14:30:00.000Z`, scheduledEnd: `${day}T15:30:00.000Z`, status: 'Upcoming', durationMins: 60, timezone: 'Asia/Kolkata' },
  ];
}

function buildSwapRequestsDemo(): Array<Record<string, unknown>> {
  return [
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
  ];
}

function buildDailyWorkload(path: string) {
  const params = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');
  const range = params.get('range') || 'today';
  const timezone = params.get('timezone') || 'Asia/Kolkata';
  const evaluatorFilter = params.get('evaluatorId') || '';
  const statusFilter = params.get('status') || '';
  const clientFilter = params.get('clientId') || '';
  const jobIdFilter = (params.get('jobId') || '').toLowerCase();
  const searchFilter = (params.get('search') || '').toLowerCase();

  const today = new Date();
  const toDateKey = (value: Date) => value.toISOString().slice(0, 10);
  const addDays = (value: Date, days: number) => {
    const next = new Date(value);
    next.setUTCDate(next.getUTCDate() + days);
    return next;
  };

  let dateFrom = params.get('dateFrom') || params.get('date') || toDateKey(today);
  let dateTo = params.get('dateTo') || dateFrom;
  let rangeLabel = 'Today';

  if (range === 'tomorrow') {
    dateFrom = toDateKey(addDays(today, 1));
    dateTo = dateFrom;
    rangeLabel = 'Tomorrow';
  } else if (range === 'week') {
    dateFrom = toDateKey(today);
    dateTo = toDateKey(addDays(today, 6));
    rangeLabel = 'Next 7 Days';
  } else if (range === 'custom') {
    dateTo = dateFrom;
    rangeLabel = dateFrom;
  }

  const seeded = collectionFromWorkspace('interviews');
  const demo = buildDemoWorkloadInterviews(dateFrom);
  const interviews = [...seeded.filter((item) => !String(item.id || '').startsWith('INT-WL-')), ...demo];
  const candidates = collectionFromWorkspace('candidates');
  const evaluators = collectionFromWorkspace('evaluators').filter(
    (evaluator) => evaluator.active !== false && String(evaluator.profileStatus || 'Active') === 'Active'
  );

  const inRange = (iso: string | null | undefined) => {
    if (!iso) return false;
    const key = String(iso).slice(0, 10);
    return key >= dateFrom && key <= dateTo;
  };

  const matchesInterviewFilters = (item: Record<string, unknown>) => {
    if (evaluatorFilter && String(item.evaluatorId || '') !== evaluatorFilter) return false;
    if (statusFilter && String(item.status || '') !== statusFilter) return false;
    if (clientFilter && String(item.clientId || '') !== clientFilter) return false;
    if (jobIdFilter) {
      const candidate = candidates.find((row) => String(row.id || '') === String(item.candidateId || ''));
      const appliedPosition = String(item.appliedPosition || candidate?.appliedPosition || '');
      const explicitJobId = String(item.jobId || candidate?.jobId || resolveJobIdForRole(appliedPosition) || '');
      if (!jobMatchesFilter(jobIdFilter, { jobId: explicitJobId, appliedPosition })) return false;
    }
    if (searchFilter) {
      const haystack = `${item.candidateName || ''} ${item.evaluatorName || ''} ${item.employeeId || ''}`.toLowerCase();
      if (!haystack.includes(searchFilter)) return false;
    }
    return true;
  };

  const periodInterviews = interviews.filter((item) => inRange(String(item.scheduledStart || '')) && matchesInterviewFilters(item));

  const evaluatorRows = evaluators
    .filter((evaluator) => !evaluatorFilter || String(evaluator.id) === evaluatorFilter)
    .map((evaluator) => {
      const evaluatorId = String(evaluator.id || '');
      const assigned = interviews.filter((item) => String(item.evaluatorId || '') === evaluatorId);
      const scheduleSource = assigned.filter((item) => {
        const scheduled = Boolean(item.scheduledStart);
        if (scheduled && !inRange(String(item.scheduledStart || ''))) return false;
        if (!scheduled && range !== 'today' && range !== 'custom') return false;
        return matchesInterviewFilters(item);
      });

      const scheduledToday = scheduleSource.filter((item) => item.scheduledStart && String(item.status || '') !== 'Cancelled').length;
      const completedToday = scheduleSource.filter((item) => String(item.status || '') === 'Completed').length;
      const pendingToday = scheduleSource.filter((item) =>
        ['Scheduled', 'Upcoming', 'In Progress', 'Rescheduled'].includes(String(item.status || ''))
      ).length;
      const inProgressToday = scheduleSource.filter((item) => String(item.status || '') === 'In Progress').length;
      const assignedNotScheduled = assigned.filter((item) => !item.scheduledStart && String(item.status || '') !== 'Cancelled').length;
      const upcomingInterviews = scheduleSource.filter((item) =>
        ['Scheduled', 'Upcoming', 'Rescheduled'].includes(String(item.status || ''))
      ).length;
      const maxInterviewsPerDay = Number(evaluator.maxInterviewsPerDay || 4);
      const primarySkills = Array.isArray(evaluator.skillsets)
        ? (evaluator.skillsets as Array<Record<string, unknown>>)
            .filter((skill) => skill.isPrimary || Number(skill.preferenceRank || 99) <= 2)
            .map((skill) => String(skill.skillName || skill.name || ''))
            .filter(Boolean)
            .slice(0, 4)
        : Array.isArray(evaluator.primarySkills)
          ? (evaluator.primarySkills as unknown[]).map(String).slice(0, 4)
          : [];

      if (searchFilter) {
        const haystack = `${evaluator.name || ''} ${evaluator.employeeId || ''}`.toLowerCase();
        const hasCandidateMatch = scheduleSource.some((item) =>
          String(item.candidateName || '').toLowerCase().includes(searchFilter)
        );
        if (!haystack.includes(searchFilter) && !hasCandidateMatch) return null;
      }

      const remainingCapacity = Math.max(0, maxInterviewsPerDay - scheduledToday);
      const availabilityStatus = String(evaluator.availabilityStatus || 'Available');
      const atCapacity = scheduledToday >= maxInterviewsPerDay;
      const workloadStatus =
        atCapacity || availabilityStatus === 'Unavailable'
          ? 'Fully Occupied'
          : scheduledToday > 0 || availabilityStatus === 'Busy'
            ? 'Busy'
            : 'Available';
      return {
        evaluatorId,
        evaluatorName: String(evaluator.name || 'Evaluator'),
        employeeId: String(evaluator.employeeId || ''),
        timezone: String(evaluator.timezone || timezone),
        availabilityStatus,
        workloadStatus,
        availableSlots: remainingCapacity,
        maxInterviewsPerDay,
        maxWeeklyLoad: Number(evaluator.maxWeeklyLoad || maxInterviewsPerDay * 5),
        currentLoad: scheduledToday,
        primarySkills,
        totalAssignedCandidates: assigned.length,
        assignedNotScheduled,
        scheduledToday,
        completedToday,
        pendingToday,
        inProgressToday,
        upcomingInterviews,
        remainingCapacity,
        atCapacity,
        schedule: scheduleSource.map((item) => ({
          interviewId: String(item.id || ''),
          candidateId: String(item.candidateId || ''),
          candidateName: String(item.candidateName || 'Candidate'),
          clientId: String(item.clientId || ''),
          clientName: String(item.clientName || '—'),
          appliedPosition: String(item.appliedPosition || item.jobRole || ''),
          requiredExperienceYears: Number(item.requiredExperienceYears || 0),
          interviewStatus: String(item.status || 'Scheduled'),
          scheduledStart: item.scheduledStart ? String(item.scheduledStart) : null,
          scheduledEnd: item.scheduledEnd ? String(item.scheduledEnd) : null,
          durationMins: Number(item.durationMins || 60),
          timezone: String(item.timezone || evaluator.timezone || timezone),
          completionOutcome: item.completionOutcome ? String(item.completionOutcome) : null,
          candidateDecision: item.candidateDecision ? String(item.candidateDecision) : null,
          assignmentDate: item.requestedAt || item.assignedAt ? String(item.requestedAt || item.assignedAt) : null,
          localDate: String(item.scheduledStart || '').slice(0, 10) || dateFrom,
        })),
      };
    })
    .filter(Boolean);

  const unassignedCandidates = candidates.filter((candidate) => {
    const status = String(candidate.evaluationStatus || '');
    return !candidate.assignedEvaluatorId && ['Evaluation Requested', 'Pending Assignment'].includes(status);
  }).length;

  return {
    timezone,
    rangeLabel,
    dateFrom,
    dateTo,
    dayStartIso: `${dateFrom}T00:00:00.000Z`,
    dayEndIso: `${dateTo}T23:59:59.999Z`,
    summary: {
      totalActiveEvaluators: evaluators.length,
      candidatesScheduledToday: periodInterviews.filter((item) => item.scheduledStart && String(item.status || '') !== 'Cancelled').length,
      interviewsCompletedToday: periodInterviews.filter((item) => String(item.status || '') === 'Completed').length,
      interviewsPendingToday: periodInterviews.filter((item) =>
        ['Scheduled', 'Upcoming', 'In Progress', 'Rescheduled'].includes(String(item.status || ''))
      ).length,
      unassignedCandidates,
      evaluatorsAtCapacity: evaluatorRows.filter((row) => Boolean(row && row.atCapacity)).length,
    },
    evaluators: evaluatorRows,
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

function buildLiveCalendar(path: string) {
  const params = new URLSearchParams(path.includes('?') ? path.split('?')[1] : '');
  const evaluatorFilter = params.get('evaluatorId') || '';
  const clientFilter = params.get('clientId') || '';
  const statusFilter = params.get('status') || '';
  const skillFilter = (params.get('skill') || '').toLowerCase();
  const availabilityFilter = params.get('availabilityStatus') || '';

  const seed = clone(workspaceSnapshots['/calendar'] || { scope: 'admin', evaluatorId: null, events: [], evaluators: [] }) as {
    scope?: string;
    evaluatorId?: string | null;
    events?: Array<Record<string, unknown>>;
    evaluators?: Array<Record<string, unknown>>;
  };

  const interviews = collectionFromWorkspace('interviews');
  const evaluators = collectionFromWorkspace('evaluators');

  const nonInterviewEvents = (seed.events || []).filter((event) => String(event.eventType || '') !== 'interview');

  const interviewEvents = interviews
    .filter((item) => item.scheduledStart && String(item.status || '') !== 'Cancelled')
    .map((item) => {
      const evaluator = evaluators.find((row) => String(row.id || '') === String(item.evaluatorId || ''));
      const start = String(item.scheduledStart);
      const end =
        String(item.scheduledEnd || '') ||
        new Date(Date.parse(start) + Number(item.durationMins || 60) * 60_000).toISOString();
      return {
        id: `CAL-${item.id}-INT`,
        interviewId: item.id,
        evaluatorId: item.evaluatorId || null,
        evaluatorName: item.evaluatorName || evaluator?.name || '',
        evaluatorAvailabilityStatus: evaluator?.availabilityStatus || 'Available',
        evaluatorTimezone: item.timezone || evaluator?.timezone || 'Asia/Kolkata',
        clientId: item.clientId || null,
        clientName: item.clientName || '',
        candidateId: item.candidateId || null,
        candidateName: item.candidateName || null,
        candidateEmail: item.candidateEmail || null,
        candidatePhone: item.candidatePhone || null,
        appliedPosition: item.appliedPosition || null,
        durationMins: item.durationMins || 60,
        requiredSkills: Array.isArray(item.requiredSkills) ? item.requiredSkills : [],
        jobDescription: item.jobDescription || '',
        resumeName: item.resumeName || '',
        resumeText: item.resumeText || '',
        instructions: item.instructions || '',
        title: `${item.candidateName || 'Candidate'} — ${item.clientName || 'Client'}`,
        eventType: 'interview',
        start,
        end,
        status: item.status || 'Scheduled',
        meetingPlatform: item.meetingPlatform || null,
        meetingLink: item.meetingLink || null,
        recruiterInviteLink: item.recruiterInviteLink || item.meetingLink || null,
        inviteSentBy: item.inviteSentBy || null,
        inviteForwardedBy: item.inviteForwardedBy || null,
        completionOutcome: item.completionOutcome || null,
        candidateDecision: item.candidateDecision || null,
        incompleteReason: item.incompleteReason || null,
        swapRequest: item.swapRequest || null,
      };
    });

  let events = [...nonInterviewEvents, ...interviewEvents];
  if (evaluatorFilter) {
    events = events.filter((event) => String(event.evaluatorId || '') === evaluatorFilter);
  }
  if (clientFilter) {
    events = events.filter(
      (event) => String(event.eventType || '') !== 'interview' || String(event.clientId || '') === clientFilter
    );
  }
  if (statusFilter && statusFilter !== 'All') {
    events = events.filter(
      (event) => String(event.eventType || '') !== 'interview' || String(event.status || '') === statusFilter
    );
  }
  if (skillFilter) {
    events = events.filter((event) => {
      if (String(event.eventType || '') !== 'interview') return true;
      const skills = Array.isArray(event.requiredSkills) ? event.requiredSkills.map(String) : [];
      return skills.some((skill) => skill.toLowerCase().includes(skillFilter));
    });
  }
  if (availabilityFilter && availabilityFilter !== 'All') {
    events = events.filter(
      (event) => String(event.evaluatorAvailabilityStatus || '') === availabilityFilter
    );
  }

  const evaluatorSummaries = evaluators
    .filter((evaluator) => evaluator.active !== false)
    .filter((evaluator) => !evaluatorFilter || String(evaluator.id || '') === evaluatorFilter)
    .map((evaluator) => ({
      id: evaluator.id,
      name: evaluator.name,
      availabilityStatus: evaluator.availabilityStatus || 'Available',
      workingDays: Array.isArray(evaluator.workingDays) ? evaluator.workingDays : [],
      workingHoursStart: evaluator.workingHoursStart || '09:30',
      workingHoursEnd: evaluator.workingHoursEnd || '18:30',
      shiftId: evaluator.shiftId || null,
      shiftName: evaluator.shiftName || '',
      breakTimes: Array.isArray(evaluator.breakTimes) ? evaluator.breakTimes : [],
      timezone: evaluator.timezone || 'Asia/Kolkata',
    }));

  return {
    scope: seed.scope || 'admin',
    evaluatorId: evaluatorFilter || seed.evaluatorId || null,
    events,
    evaluators: evaluatorSummaries,
  };
}

function resolveGet(path: string): unknown {
  const full = path.startsWith('/') ? path : `/${path}`;
  const base = cleanPath(full);
  const segments = base.split('/').filter(Boolean).map(decodeURIComponent);

  // Prefer computed daily-workload payload over any stale workspace snapshot with the old shape.
  if (base.startsWith('/interviews/daily-workload')) {
    try {
      return buildDailyWorkload(full);
    } catch (error) {
      console.error('Failed to build daily workload mock payload', error);
      return {
        timezone: 'Asia/Kolkata',
        rangeLabel: 'Today',
        dateFrom: new Date().toISOString().slice(0, 10),
        dateTo: new Date().toISOString().slice(0, 10),
        dayStartIso: new Date().toISOString(),
        dayEndIso: new Date().toISOString(),
        summary: {
          totalActiveEvaluators: 0,
          candidatesScheduledToday: 0,
          interviewsCompletedToday: 0,
          interviewsPendingToday: 0,
          unassignedCandidates: 0,
          evaluatorsAtCapacity: 0,
        },
        evaluators: [],
      };
    }
  }

  // Rebuild calendar from live account interviews + seed availability windows.
  if (base === '/calendar') {
    try {
      return buildLiveCalendar(full);
    } catch (error) {
      console.error('Failed to build live calendar mock payload', error);
    }
  }

  if (workspaceSnapshots[base] !== undefined) return clone(workspaceSnapshots[base]);
  if (workspaceSnapshots[full] !== undefined) return clone(workspaceSnapshots[full]);

  if (base === '/jobs') return { jobs: [] };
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
  if (base === '/evaluators/switch-history/list') {
    return {
      history: [
        {
          id: 'SWH-2026-001',
          interviewId: 'INT-2026-106',
          candidateId: 'CND-2026-106',
          candidateName: 'Neha Deshmukh',
          appliedPosition: 'Python Backend Engineer',
          originalEvaluatorName: 'Elena Rostova',
          replacementEvaluatorName: 'Aisha Khan',
          switchedAt: '2026-12-15T12:10:00.000Z',
          reason: 'Personal emergency during the scheduled slot; please reassign to an available backend evaluator.',
          initiatedBy: 'Technical Evaluator Admin',
        },
      ],
    };
  }
  if (base === '/interviews/swap-requests') return { swapRequests: buildSwapRequestsDemo() };
  if (base === '/interviews/assignment-history') return buildAssignmentHistory();
  if (base.startsWith('/reports/dashboard')) return buildReportsDashboard();
  if (base === '/reports/forwardable') {
    return {
      reports: [
        {
          id: 'DEMO-FWD-001',
          title: 'Operational Report — December 2026',
          reportType: 'operational',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-15T10:30:00+05:30',
          forwardedBy: '',
          forwardedAt: '',
          status: 'Generated',
          filters: { dateFrom: '2026-12-01', dateTo: '2026-12-15', period: 'Monthly' },
          rows: [
            { Metric: 'Interviews Scheduled', Count: 42, Notes: 'Across all clients' },
            { Metric: 'Evaluations Completed', Count: 28, Notes: 'Includes Recommended / Hold' },
            { Metric: 'Pending Evaluations', Count: 9, Notes: 'Awaiting evaluator submission' },
            { Metric: 'Swap Requests', Count: 3, Notes: 'Pending admin review' },
          ],
        },
        {
          id: 'DEMO-FWD-002',
          title: 'Evaluator Performance — Aisha Khan',
          reportType: 'evaluator-performance',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-14T16:05:00+05:30',
          forwardedBy: 'Technical Evaluator Admin',
          forwardedAt: '2026-12-14T17:20:00+05:30',
          status: 'Forwarded to Recruiter',
          filters: { dateFrom: '2026-12-01', dateTo: '2026-12-14', evaluator: 'Aisha Khan', period: 'Monthly' },
          rows: [
            { Evaluator: 'Aisha Khan', 'Employee ID': 'EMP-TE-106', Assigned: 8, Completed: 6, Pending: 2, Rejected: 0, 'Avg Rating': '4.5' },
          ],
        },
        {
          id: 'DEMO-FWD-003',
          title: 'Client Evaluation Report — Infosys',
          reportType: 'client-wise',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-12T11:45:00+05:30',
          forwardedBy: '',
          forwardedAt: '',
          status: 'Generated',
          filters: { dateFrom: '2026-12-01', dateTo: '2026-12-12', client: 'Infosys', period: 'Monthly' },
          rows: [
            { Candidate: 'Vikramaditya Rao', Position: 'Senior Django & AWS Platform Engineer', Evaluator: 'Aisha Khan', Outcome: 'Recommended', Score: '4.6' },
            { Candidate: 'Aarav Kulkarni', Position: 'Java Microservices Engineer', Evaluator: 'Aisha Khan', Outcome: 'Scheduled', Score: '—' },
            { Candidate: 'Rohan Malhotra', Position: 'Staff Python Backend Engineer', Evaluator: 'Elena Rostova', Outcome: 'In Progress', Score: '—' },
            { Candidate: 'Neha Deshpande', Position: 'Backend Engineer', Evaluator: 'Siddharth Verma', Outcome: 'Hold', Score: '3.4' },
          ],
        },
        {
          id: 'DEMO-FWD-004',
          title: 'Feedback Summary — Week of Dec 8',
          reportType: 'feedback',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-10T09:15:00+05:30',
          forwardedBy: 'Technical Evaluator Admin',
          forwardedAt: '2026-12-10T14:00:00+05:30',
          status: 'Forwarded to Recruiter',
          filters: { dateFrom: '2026-12-08', dateTo: '2026-12-10', period: 'Custom' },
          rows: [
            { Candidate: 'Sophia Alvarez', Client: 'JPMorgan Chase (JPMC)', Recommendation: 'Recommended', 'Overall Rating': '4.7', Forwarded: 'Yes' },
            { Candidate: 'Kabir Mehta', Client: 'Morgan Stanley', Recommendation: 'Pending', 'Overall Rating': '—', Forwarded: 'No' },
            { Candidate: 'Maya Srinivasan', Client: 'Solis Energy Grid', Recommendation: 'Recommended with Conditions', 'Overall Rating': '4.1', Forwarded: 'Yes' },
          ],
        },
        {
          id: 'DEMO-FWD-005',
          title: 'Operational Report — This Week',
          reportType: 'operational',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-16T08:00:00+05:30',
          forwardedBy: '',
          forwardedAt: '',
          status: 'Generated',
          filters: { dateFrom: '2026-12-15', dateTo: '2026-12-16', period: 'Custom' },
          rows: [
            { Day: '2026-12-15', Scheduled: 7, Completed: 3, Cancelled: 0, 'No-Show': 0 },
            { Day: '2026-12-16', Scheduled: 5, Completed: 1, Cancelled: 0, 'No-Show': 0 },
          ],
        },
        {
          id: 'DEMO-FWD-006',
          title: 'Evaluator Performance — Elena Rostova',
          reportType: 'evaluator-performance',
          generatedBy: 'Technical Evaluator Admin',
          generatedAt: '2026-12-09T13:40:00+05:30',
          forwardedBy: '',
          forwardedAt: '',
          status: 'Generated',
          filters: { dateFrom: '2026-12-01', dateTo: '2026-12-09', evaluator: 'Elena Rostova', period: 'Monthly' },
          rows: [
            { Evaluator: 'Elena Rostova', 'Employee ID': 'EMP-TE-104', Assigned: 5, Completed: 3, Pending: 2, Rejected: 1, 'Avg Rating': '4.2' },
          ],
        },
      ],
    };
  }
  if (base === '/admin/integrations/status') {
    return {
      meetingPlatforms: ['Zoom', 'Microsoft Teams', 'Google Meet'].map((platform) => ({
        platform,
        custom: false,
        configured: false,
        disabled: false,
        requiredScopes: [],
      })),
      mode: 'frontend-mock',
    };
  }
  if (base.startsWith('/feedback/sheets/') && segments[3] === 'history') {
    const sheetId = decodeURIComponent(segments[2] || '');
    const sheet = (getAccountCollection('sheets') || []).find((row) => String(row.id || '') === sheetId);
    const versions = Array.isArray(sheet?.versions) ? sheet!.versions : [];
    const actions = Array.isArray(sheet?.reviewHistory) ? sheet!.reviewHistory : [];
    return { versions, actions };
  }
  if (base === '/feedback/rechecks') {
    return { rechecks: getAccountCollection('rechecks') || [] };
  }
  if (base.startsWith('/feedback/rechecks/') && segments.length === 3) {
    const recheck = (getAccountCollection('rechecks') || []).find((row) => String(row.id || '') === segments[2]);
    if (!recheck) throw new Error('Re-evaluation request not found.');
    return { recheck };
  }
  if (base.startsWith('/matching/recommendations/')) {
    const candidateId = segments[2];
    const candidate = (findInCollection('candidates', candidateId) || { id: candidateId }) as Record<string, unknown>;
    const evaluators = collectionFromWorkspace('evaluators');
    const weights = (workspaceSnapshots['/matching/weights'] || {
      skillWeight: 40,
      experienceWeight: 25,
      preferenceWeight: 15,
      availabilityWeight: 20,
      bufferMinutes: 15,
    }) as Record<string, number>;
    const query = new URLSearchParams(full.includes('?') ? full.split('?')[1] : '');
    return buildMatchingRecommendationsPayload({
      candidate,
      evaluators,
      weights,
      includeUnavailable: query.get('includeUnavailable') === 'true',
      bufferMinutes: weights.bufferMinutes || 15,
    });
  }

  // Detail resources derived from collections
  if (segments.length === 2) {
    const [family, id] = segments;
    if (['candidates', 'evaluators', 'interviews', 'clients', 'feedback', 'transcripts', 'reports', 'jobs'].includes(family)) {
      const entity = findInCollection(family, id);
      if (entity) {
        const key =
          family === 'jobs'
            ? 'job'
            : family === 'candidates'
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

  // TE Admin send-to-review must never report success without persisting review rows.
  if (base.includes('/admin-send-review') && method === 'POST') {
    return mockError(
      'Demo account session is not active. Sign in again, then use Send to Evaluation Review & Approval.',
      409
    );
  }

  // Non-GET without an active accountDataStore session: acknowledge so auth-less calls don't crash.
  return mockJson({ ok: true, mode: 'frontend-mock', mocked: true, path: base, method });
}

import { ALL_TIMEZONES } from '../utils/formatters';
import type { PermissionOverride } from '../services/apiClient';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppNotification,
  AuditLogEntry,
  BillingRecord,
  BillingStatus,
  Candidate,
  CandidateDto,
  ClientOrg,
  ClientDto,
  Department,
  EvaluationRecord,
  EvaluationRoundMaster,
  EvaluationStatus,
  Evaluator,
  EvaluatorProfileDto,
  EvaluatorAvailabilitySlot,
  FeedbackRecord,
  FeedbackVersion,
  InterviewDto,
  MarketType,
  MarketScopeType,
  PaymentStatus,
  PermissionMatrixEntry,
  ReportRecord,
  RoleDefinition,
  SkillMasterItem,
  SystemWorkflowConfig,
  TechEvaluationProblemStatement,
  TechEvaluationSheetCriterion,
  TechEvaluationSheetImage,
  TechEvaluationSheetRecord,
  TimesheetAccess,
  User,
  UserRole,
} from '../types';
import {
  SEED_AUDIT_LOGS,
  SEED_AVAILABILITY_SLOTS,
  SEED_BILLING,
  SEED_CANDIDATES,
  SEED_CLIENTS,
  SEED_DEPARTMENTS,
  SEED_EVALUATIONS,
  SEED_EVALUATORS,
  SEED_FEEDBACK,
  SEED_NOTIFICATIONS,
  SEED_REPORTS,
  SEED_ROUNDS_MASTER,
  SEED_SKILLS_MASTER,
  SEED_WORKFLOW_CONFIG,
} from '../mock-data/seedData';
import { useAuth } from './AuthContext';
import { adminApi, rbacApi } from '../services/apiClient';
import { isEvaluationSheetComplete } from '../utils/evaluationSheet';

interface AppStateContextValue {
  users: User[];
  roles: RoleDefinition[];
  rbacLoadError: string | null;
  teams: string[];
  setTeams: React.Dispatch<React.SetStateAction<string[]>>;
  zones: typeof ALL_TIMEZONES;
  setZones: React.Dispatch<React.SetStateAction<typeof ALL_TIMEZONES>>;
  departments: Department[];
  clients: ClientOrg[];
  skillsMaster: SkillMasterItem[];
  roundsMaster: EvaluationRoundMaster[];
  workflowConfig: SystemWorkflowConfig;
  candidates: Candidate[];
  evaluators: Evaluator[];
  evaluations: EvaluationRecord[];
  availabilitySlots: EvaluatorAvailabilitySlot[];
  feedbacks: FeedbackRecord[];
  techEvaluationSheets: TechEvaluationSheetRecord[];
  reports: ReportRecord[];
  billingRecords: BillingRecord[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  // Candidate actions
  addCandidate: (candidate: Omit<Candidate, 'id' | 'createdDate' | 'documents'>, resumeName?: string) => Candidate;
  updateCandidate: (id: string, patch: Partial<Candidate>) => void;
  uploadCandidateDocument: (candidateId: string, docName: string, docType: 'Resume' | 'Portfolio' | 'Assessment') => void;
  requestEvaluation: (candidateId: string, instructions: string, priority: 'Standard' | 'Priority' | 'Urgent', schedule?: { start: string; location: string; meetingLink?: string; subjectLine?: string }) => EvaluationRecord | null;
  rescheduleEvaluation: (evaluationId: string, start: string, reason: string) => void;
  // Evaluation assignment & scheduling
  checkConflict: (evaluatorId: string, startIso: string, endIso: string, ignoreEvalId?: string) => { conflict: boolean; reason?: string };
  assignAndScheduleEvaluation: (
    evaluationId: string,
    evaluatorId: string,
    startIso: string,
    endIso: string,
    timezone: string,
    meetingLink?: string
  ) => { ok: boolean; error?: string };
  cancelEvaluation: (evaluationId: string, reason: string) => void;
  markEvaluationConducted: (evaluationId: string) => void;
  syncBackendInterviews: (items: InterviewDto[]) => void;
  // Evaluators, Availability & Timesheet Permissions
  addEvaluator: (
    evaluator: Omit<Evaluator, 'id' | 'userId' | 'completedCount' | 'rating' | 'currentLoad'>
  ) => Evaluator;
  removeEvaluator: (evaluatorId: string) => void;
  addAvailabilitySlot: (slot: Omit<EvaluatorAvailabilitySlot, 'id'>) => void;
  updateAvailabilitySlot: (slotId: string, patch: Partial<EvaluatorAvailabilitySlot>) => void;
  removeAvailabilitySlot: (slotId: string) => void;
  updateEvaluatorTimesheetAccess: (evaluatorId: string, access: TimesheetAccess) => void;
  // Feedback
  saveFeedback: (
    evaluationId: string,
    versionData: Omit<FeedbackVersion, 'version' | 'submittedAt' | 'submittedBy'>,
    asDraft: boolean
  ) => void;
  saveTechEvaluationSheet: (
    evaluationId: string,
    criteria: TechEvaluationSheetCriterion[],
    images: TechEvaluationSheetImage[],
    asDraft: boolean,
    extra?: {
      problemStatements?: TechEvaluationProblemStatement[];
      finalRecommendation?: string;
      strengths?: string;
      areasOfImprovement?: string;
      additionalComments?: string;
    }
  ) => void;
  requestTechSheetCorrection: (
    evaluationId: string,
    reason: string,
    fallbackMeta?: {
      sheetId?: string;
      candidateId?: string;
      candidateName?: string;
      clientName?: string;
      evaluatorId?: string;
      evaluatorName?: string;
      department?: string;
      market?: MarketType;
      skills?: string[];
      evaluationDate?: string;
      criteria?: TechEvaluationSheetCriterion[];
      overallRating?: number;
      submittedAt?: string;
      submittedBy?: string;
      finalRecommendation?: string;
      strengths?: string;
      areasOfImprovement?: string;
      additionalComments?: string;
      problemStatements?: TechEvaluationProblemStatement[];
    }
  ) => void;
  reviewFeedback: (
    feedbackId: string,
    action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested',
    comments: string
  ) => void;
  // Reports
  generateReport: (payload: {
    title: string;
    reportType: ReportRecord['reportType'];
    evaluationId?: string;
    candidateName?: string;
    team?: string;
    department: string;
    market: MarketScopeType | 'All';
    clientName: string;
    evaluatorName?: string;
    simulateFail?: boolean;
  }) => ReportRecord;
  retryReportJob: (reportId: string) => void;
  // Billing
  generateMonthlyBilling: (month: string) => number;
  updateBillingStatus: (billingId: string, status: BillingStatus, note?: string) => void;
  updatePaymentStatus: (billingId: string, paymentStatus: PaymentStatus) => void;
  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  // Admin User/Org/RBAC/Masters management & Audit
  addUser: (user: Omit<User, 'id' | 'lastActive'>, password: string) => Promise<void>;
  updateUser: (id: string, patch: Partial<User>) => Promise<void>;
  assignUserRole: (userId: string, roleId: string) => Promise<void>;
  updateUserPermissions: (userId: string, permissions: PermissionOverride[]) => Promise<void>;
  addRole: (role: Omit<RoleDefinition, 'id'>) => Promise<RoleDefinition>;
  updateRole: (id: string, patch: Partial<RoleDefinition>) => Promise<void>;
  deleteRole: (id: string) => Promise<void>;
  updateRolePermissions: (roleId: string, permissions: PermissionMatrixEntry[]) => Promise<void>;
  addDepartment: (dept: Omit<Department, 'id'>) => void;
  updateDepartment: (id: string, patch: Partial<Department>) => void;
  deleteDepartment: (id: string) => void;
  addClient: (client: Omit<ClientOrg, 'id'>) => void;
  updateClient: (id: string, patch: Partial<ClientOrg>) => void;
  deleteClient: (id: string) => void;
  addSkillMaster: (skill: Omit<SkillMasterItem, 'id'>) => void;
  updateSkillMaster: (id: string, patch: Partial<SkillMasterItem>) => void;
  deleteSkillMaster: (id: string) => void;
  addRoundMaster: (round: Omit<EvaluationRoundMaster, 'id'>) => void;
  updateRoundMaster: (id: string, patch: Partial<EvaluationRoundMaster>) => void;
  deleteRoundMaster: (id: string) => void;
  updateWorkflowConfig: (patch: Partial<SystemWorkflowConfig>) => void;
  addAuditLog: (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'ipAddress' | 'userName' | 'userRole'>) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);
const APP_STATE_STORAGE_PREFIX = 'sylvaeval_account_state_v1_';

type AppStateSnapshot = {
  teams: string[];
  zones: typeof ALL_TIMEZONES;
  departments: Department[];
  clients: ClientOrg[];
  skillsMaster: SkillMasterItem[];
  roundsMaster: EvaluationRoundMaster[];
  workflowConfig: SystemWorkflowConfig;
  candidates: Candidate[];
  evaluators: Evaluator[];
  evaluations: EvaluationRecord[];
  availabilitySlots: EvaluatorAvailabilitySlot[];
  feedbacks: FeedbackRecord[];
  techEvaluationSheets: TechEvaluationSheetRecord[];
  reports: ReportRecord[];
  billingRecords: BillingRecord[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
};

function loadAccountState(userId: string | undefined): Partial<AppStateSnapshot> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(`${APP_STATE_STORAGE_PREFIX}${encodeURIComponent(userId)}`);
    if (!raw) {
      // Preserve existing shared evaluation edits as the starting copy for each account.
      const legacyEvaluations = localStorage.getItem('sylvaeval_shared_evaluations_v1');
      if (legacyEvaluations) {
        const savedEvaluations = JSON.parse(legacyEvaluations) as EvaluationRecord[];
        if (Array.isArray(savedEvaluations)) {
          const savedIds = new Set(savedEvaluations.map((item) => item.id));
          return {
            evaluations: [...savedEvaluations, ...SEED_EVALUATIONS.filter((item) => !savedIds.has(item.id))],
          };
        }
      }
      return {};
    }
    const saved = JSON.parse(raw) as Partial<AppStateSnapshot>;
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

const AccountAppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, hasPermission } = useAuth();
  const [saved] = useState(() => loadAccountState(currentUser?.id));
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [rbacLoadError, setRbacLoadError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<Department[]>(saved.departments ?? SEED_DEPARTMENTS);
  const [teams, setTeams] = useState<string[]>(() => saved.teams ?? [...new Set(departments.flatMap(d => d.teams))]);
  const [zones, setZones] = useState(saved.zones ?? ALL_TIMEZONES);
  const [clients, setClients] = useState<ClientOrg[]>(saved.clients ?? SEED_CLIENTS);
  const [skillsMaster, setSkillsMaster] = useState<SkillMasterItem[]>(saved.skillsMaster ?? SEED_SKILLS_MASTER);
  const [roundsMaster, setRoundsMaster] = useState<EvaluationRoundMaster[]>(saved.roundsMaster ?? SEED_ROUNDS_MASTER);
  const [workflowConfig, setWorkflowConfig] = useState<SystemWorkflowConfig>(saved.workflowConfig ?? SEED_WORKFLOW_CONFIG);
  const [candidates, setCandidates] = useState<Candidate[]>(saved.candidates ?? SEED_CANDIDATES);
  const [evaluators, setEvaluators] = useState<Evaluator[]>(saved.evaluators ?? SEED_EVALUATORS);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>(saved.evaluations ?? SEED_EVALUATIONS);
  const [availabilitySlots, setAvailabilitySlots] = useState<EvaluatorAvailabilitySlot[]>(saved.availabilitySlots ?? SEED_AVAILABILITY_SLOTS);
  const [feedbacks, setFeedbacks] = useState<FeedbackRecord[]>(saved.feedbacks ?? SEED_FEEDBACK);
  const [techEvaluationSheets, setTechEvaluationSheets] = useState<TechEvaluationSheetRecord[]>(saved.techEvaluationSheets ?? []);
  const [reports, setReports] = useState<ReportRecord[]>(saved.reports ?? SEED_REPORTS);
  const [billingRecords, setBillingRecords] = useState<BillingRecord[]>(saved.billingRecords ?? SEED_BILLING);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(saved.auditLogs ?? SEED_AUDIT_LOGS);

  const actorName = currentUser?.name || 'System User';
  const actorRole = currentUser?.role || UserRole.MAIN_ADMIN;

  const rbacRequest = useRef(0);
  const refreshRbacState = useCallback(async (changed = false) => {
    const request = ++rbacRequest.current;
    if (changed) window.dispatchEvent(new Event('rbac-changed'));
    const [roleData, userData] = await Promise.all([rbacApi.roles(), rbacApi.users()]);
    if (request !== rbacRequest.current) return;
    setRoles(roleData.roles);
    setUsers(userData.users);
    setRbacLoadError(null);
  }, []);

  useEffect(() => {
    if (!currentUser || !hasPermission('User Management', 'view')) {
      ++rbacRequest.current;
      setUsers([]);
      setRoles([]);
      return;
    }
    let active = true;
    void refreshRbacState().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unable to load persisted access control data.';
      if (active) setRbacLoadError(message);
      console.error('Failed to load persisted RBAC data:', error);
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, hasPermission, refreshRbacState]);

  useEffect(() => {
    if (!currentUser?.id) {
      setNotifications([]);
      return;
    }
    let active = true;
    void adminApi.getNotifications()
      .then((res) => {
        if (active) setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
      })
      .catch(() => {
        if (active) setNotifications([]);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser?.id) return;
    const snapshot: AppStateSnapshot = {
      teams, zones, departments, clients, skillsMaster, roundsMaster, workflowConfig,
      candidates, evaluators, evaluations, availabilitySlots, feedbacks, techEvaluationSheets,
      reports, billingRecords, notifications, auditLogs,
    };
    try {
      localStorage.setItem(`${APP_STATE_STORAGE_PREFIX}${encodeURIComponent(currentUser.id)}`, JSON.stringify(snapshot));
    } catch {
      // Keep the in-memory flow available if browser storage is unavailable.
    }
  }, [currentUser?.id, teams, zones, departments, clients, skillsMaster, roundsMaster, workflowConfig,
    candidates, evaluators, evaluations, availabilitySlots, feedbacks, techEvaluationSheets, reports, billingRecords, notifications, auditLogs]);

  const pushAudit = useCallback(
    (
      action: string,
      module: AuditLogEntry['module'],
      recordReference: string,
      previousValue: string,
      updatedValue: string,
      details: string
    ) => {
      const entry: AuditLogEntry = {
        id: `AUD-${Math.floor(9000 + Math.random() * 9000)}`,
        userName: actorName,
        userRole: actorRole,
        action,
        module,
        recordReference,
        previousValue,
        updatedValue,
        timestamp: new Date().toISOString(),
        ipAddress: '10.42.18.40',
        details,
      };
      setAuditLogs((prev) => [entry, ...prev]);
    },
    [actorName, actorRole]
  );

  const pushNotification = useCallback(
    (payload: Omit<AppNotification, 'id' | 'createdAt' | 'read' | 'emailSimulatedStatus'>) => {
      const notif: AppNotification = {
        ...payload,
        id: `NOTIF-${Date.now().toString().slice(-5)}`,
        createdAt: new Date().toISOString(),
        read: false,
        emailSimulatedStatus: 'Delivered',
      };
      setNotifications((prev) => [notif, ...prev]);
    },
    []
  );

  const addCandidate = useCallback(
    (payload: Omit<Candidate, 'id' | 'createdDate' | 'documents'>, resumeName?: string) => {
      const newId = `CND-2026-${String(candidates.length + 1).padStart(3, '0')}`;
      const now = new Date().toISOString();
      const created: Candidate = {
        ...payload,
        id: newId,
        createdDate: now,
        documents: resumeName
          ? [
              {
                id: `DOC-${Date.now()}`,
                name: resumeName,
                type: 'Resume',
                size: '395 KB',
                uploadedAt: now,
                uploadedBy: actorName,
              },
            ]
          : [],
      };
      setCandidates((prev) => [created, ...prev]);
      pushAudit('Candidate Created', 'Candidates', newId, '—', payload.name, `Added candidate ${payload.name} for ${payload.clientName}`);
      return created;
    },
    [candidates.length, actorName, pushAudit]
  );

  const updateCandidate = useCallback(
    (id: string, patch: Partial<Candidate>) => {
      setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      pushAudit('Candidate Updated', 'Candidates', id, 'Record Modified', 'Updated Fields', `Updated candidate ${id}`);
    },
    [pushAudit]
  );

  const uploadCandidateDocument = useCallback(
    (candidateId: string, docName: string, docType: 'Resume' | 'Portfolio' | 'Assessment') => {
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidateId
            ? {
                ...c,
                documents: [
                  ...c.documents,
                  {
                    id: `DOC-${Date.now()}`,
                    name: docName,
                    type: docType,
                    size: `${Math.floor(240 + Math.random() * 450)} KB`,
                    uploadedAt: new Date().toISOString(),
                    uploadedBy: actorName,
                  },
                ],
              }
            : c
        )
      );
      pushAudit('Document Uploaded', 'Candidates', candidateId, '—', docName, `Uploaded ${docType}: ${docName}`);
    },
    [actorName, pushAudit]
  );

  const requestEvaluation = useCallback(
    (candidateId: string, instructions: string, priority: 'Standard' | 'Priority' | 'Urgent', schedule?: { start: string; location: string; meetingLink?: string; subjectLine?: string }) => {
      const cand = candidates.find((c) => c.id === candidateId);
      if (!cand) return null;

      const existing = evaluations.find((e) => e.candidateId === candidateId && !['Cancelled', 'Completed', 'Report Generated', 'Approved'].includes(e.status));
      if (existing) return existing;

      const newEval: EvaluationRecord = {
        id: `EVAL-2026-${String(evaluations.length + 1).padStart(3, '0')}`,
        jobId: cand.jobId,
        jobDatabaseId: cand.jobDatabaseId,
        jobTitle: cand.jobTitle,
        jobLocation: cand.jobLocation,
        workingLocationType: cand.workingLocationType,
        candidateTimezone: cand.candidateTimezone,
        jobShift: cand.jobShift,
        shiftStartTime: cand.shiftStartTime,
        shiftEndTime: cand.shiftEndTime,
        timeZone: cand.timeZone,
        workingDays: cand.workingDays,
        weeklyOff: cand.weeklyOff,
        candidateId: cand.id,
        candidateName: cand.name,
        candidateEmail: cand.email,
        subjectLine: schedule?.subjectLine,
        appliedPosition: cand.appliedPosition,
        clientId: cand.clientId,
        clientName: cand.clientName,
        department: cand.department,
        team: cand.team,
        market: cand.market,
        recruiterId: cand.recruiterId,
        recruiterName: cand.recruiterName,
        requiredSkills: cand.skills,
        status: 'Evaluation Requested',
        requestedAt: new Date().toISOString(),
        scheduledStart: schedule?.start,
        workLocation: schedule?.location || cand.location,
        meetingLink: schedule?.meetingLink || undefined,
        invitationStatus: 'Queued',
        timezone:
          cand.market === 'Domestic'
            ? 'Asia/Kolkata'
            : cand.market === 'US'
            ? 'America/New_York'
            : 'Europe/London',
        instructions,
        priority,
        workflowStepIndex: 1,
      };

      const nextEvaluations = [newEval, ...evaluations];
      setEvaluations(nextEvaluations);
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidateId ? { ...c, evaluationStatus: 'Evaluation Requested' } : c))
      );

      pushNotification({
        title: 'New Evaluation Request',
        message: `${cand.name} (${cand.appliedPosition}) evaluation requested for ${cand.clientName}.`,
        category: 'Evaluation Request',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN],
        relatedPath: '/assignments',
        relatedRecordId: newEval.id,
      });

      pushAudit(
        'Evaluation Requested',
        'Evaluations',
        newEval.id,
        cand.evaluationStatus,
        'Evaluation Requested',
        `Requested ${priority} technical evaluation for ${cand.name}`
      );

      return newEval;
    },
    [candidates, evaluations, pushAudit, pushNotification]
  );

  const rescheduleEvaluation = useCallback((evaluationId: string, start: string, reason: string) => {
    const now = new Date().toISOString();
    setEvaluations((prev) => prev.map((ev) => ev.id === evaluationId ? {
      ...ev,
      scheduledStart: start,
      status: 'Scheduled',
      rescheduleHistory: [...(ev.rescheduleHistory || []), { previousStart: ev.scheduledStart, newStart: start, reason, initiatedBy: actorName, initiatedAt: now }],
    } : ev));
    pushNotification({ title: 'Evaluation Rescheduled', message: `Recruiter rescheduled evaluation ${evaluationId}: ${reason}`, category: 'Rescheduled', targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN], relatedPath: '/assignments', relatedRecordId: evaluationId });
    pushAudit('Evaluation Rescheduled', 'Evaluations', evaluationId, 'Previous schedule', start, reason);
  }, [actorName, pushAudit, pushNotification]);

  const checkConflict = useCallback(
    (evaluatorId: string, startIso: string, endIso: string, ignoreEvalId?: string) => {
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      if (isNaN(startMs) || isNaN(endMs) || endMs <= startMs) {
        return { conflict: true, reason: 'End time must be after start time.' };
      }

      const evalOverlap = evaluations.find((ev) => {
        if (ev.id === ignoreEvalId) return false;
        if (ev.evaluatorId !== evaluatorId) return false;
        if (ev.status === 'Cancelled') return false;
        if (!ev.scheduledStart || !ev.scheduledEnd) return false;
        const evStart = new Date(ev.scheduledStart).getTime();
        const evEnd = new Date(ev.scheduledEnd).getTime();
        return startMs < evEnd && endMs > evStart;
      });

      if (evalOverlap) {
        return {
          conflict: true,
          reason: `Overlaps with ${evalOverlap.candidateName} (${evalOverlap.id}) already scheduled in this time window.`,
        };
      }

      const unavailOverlap = availabilitySlots.find((slot) => {
        if (slot.evaluatorId !== evaluatorId || slot.type !== 'unavailable') return false;
        const sStart = new Date(slot.start).getTime();
        const sEnd = new Date(slot.end).getTime();
        return startMs < sEnd && endMs > sStart;
      });

      if (unavailOverlap) {
        return {
          conflict: true,
          reason: `Evaluator marked unavailable during this period (${unavailOverlap.title}).`,
        };
      }

      return { conflict: false };
    },
    [evaluations, availabilitySlots]
  );

  const assignAndScheduleEvaluation = useCallback(
    (
      evaluationId: string,
      evaluatorId: string,
      startIso: string,
      endIso: string,
      timezone: string,
      meetingLink?: string
    ) => {
      const ev = evaluations.find((e) => e.id === evaluationId);
      const evaluator = evaluators.find((e) => e.id === evaluatorId);
      if (!ev || !evaluator) return { ok: false, error: 'Evaluation or evaluator not found.' };

      const conflictCheck = checkConflict(evaluatorId, startIso, endIso, evaluationId);
      if (conflictCheck.conflict) {
        return { ok: false, error: conflictCheck.reason };
      }

      const nextStatus: EvaluationStatus = 'Scheduled';
      const resolvedLink = meetingLink || `https://meet.external-bridge.example/${evaluationId.toLowerCase()}`;

      setEvaluations((prev) =>
        prev.map((item) =>
          item.id === evaluationId
            ? {
                ...item,
                evaluatorId: evaluator.id,
                evaluatorName: evaluator.name,
                scheduledStart: startIso,
                scheduledEnd: endIso,
                timezone,
                meetingPlatform: 'External Video Bridge',
                meetingLink: resolvedLink,
                status: nextStatus,
                workflowStepIndex: 4,
              }
            : item
        )
      );

      setCandidates((prev) =>
        prev.map((c) => (c.id === ev.candidateId ? { ...c, evaluationStatus: nextStatus } : c))
      );

      pushNotification({
        title: ev.evaluatorId ? 'Evaluation Rescheduled' : 'Evaluation Assigned & Scheduled',
        message: `${ev.candidateName} scheduled with ${evaluator.name} (${timezone}).`,
        category: ev.evaluatorId ? 'Rescheduled' : 'Assignment',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN],
        relatedPath: '/calendar',
        relatedRecordId: evaluationId,
      });

      pushAudit(
        ev.evaluatorId ? 'Evaluation Rescheduled' : 'Evaluator Assigned & Scheduled',
        'Scheduling',
        evaluationId,
        ev.status,
        `Scheduled (${evaluator.name})`,
        `Scheduled ${ev.candidateName} with ${evaluator.name} from ${startIso} to ${endIso} (${timezone})`
      );

      return { ok: true };
    },
    [evaluations, evaluators, checkConflict, pushAudit, pushNotification]
  );

  const cancelEvaluation = useCallback(
    (evaluationId: string, reason: string) => {
      const ev = evaluations.find((e) => e.id === evaluationId);
      if (!ev) return;

      setEvaluations((prev) =>
        prev.map((item) =>
          item.id === evaluationId
            ? { ...item, status: 'Cancelled', cancellationReason: reason }
            : item
        )
      );
      setCandidates((prev) =>
        prev.map((c) => (c.id === ev.candidateId ? { ...c, evaluationStatus: 'Cancelled' } : c))
      );
      pushNotification({
        title: 'Evaluation Cancelled',
        message: `${ev.candidateName} (${evaluationId}) cancelled: ${reason}`,
        category: 'Rescheduled',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN],
        relatedPath: '/assignments',
        relatedRecordId: evaluationId,
      });
      pushAudit('Evaluation Cancelled', 'Evaluations', evaluationId, ev.status, 'Cancelled', reason);
    },
    [evaluations, pushAudit, pushNotification]
  );

  const markEvaluationConducted = useCallback(
    (evaluationId: string) => {
      const ev = evaluations.find((e) => e.id === evaluationId);
      if (!ev) return;
      setEvaluations((prev) =>
        prev.map((item) =>
          item.id === evaluationId ? { ...item, status: 'Awaiting Feedback', workflowStepIndex: 5 } : item
        )
      );
      setCandidates((prev) =>
        prev.map((c) => (c.id === ev.candidateId ? { ...c, evaluationStatus: 'Awaiting Feedback' } : c))
      );
      pushAudit(
        'External Evaluation Conducted',
        'Evaluations',
        evaluationId,
        ev.status,
        'Awaiting Feedback',
        `Marked external session completed for ${ev.candidateName}`
      );
    },
    [evaluations, pushAudit]
  );

  const syncBackendInterviews = useCallback((items: InterviewDto[]) => {
    if (items.length === 0) return;
    setEvaluations((prev) => {
      const next = [...prev];
      let changed = false;
      for (const iv of items) {
        const mappedStatus: EvaluationStatus =
          ['Evaluation Requested', 'Pending Assignment'].includes(iv.status)
            ? 'Evaluation Requested'
            : ['Under Review', 'Assigned', 'Scheduled', 'In Progress', 'Reschedule Requested', 'Rescheduled'].includes(iv.status)
            ? iv.status as EvaluationStatus
            : iv.status === 'Completed'
            ? 'Awaiting Feedback'
            : iv.status === 'Cancelled'
            ? 'Cancelled'
            : 'Scheduled';
        const idx = next.findIndex((e) => e.id === iv.id);
        if (idx === -1) {
          changed = true;
          next.unshift({
            id: iv.id,
            candidateId: iv.candidateId,
            candidateName: iv.candidateName || 'Candidate',
            candidateEmail: iv.candidateEmail || '',
            appliedPosition: iv.appliedPosition || '',
            clientId: iv.clientId || '',
            clientName: iv.clientName || '',
            department: iv.department || 'Backend Engineering',
            team: 'Core APIs',
            market: iv.market || 'Domestic',
            recruiterId: 'USR-02',
            recruiterName: iv.inviteSentBy || 'Ananya Sharma',
            evaluatorId: iv.evaluatorId || undefined,
            evaluatorName: iv.evaluatorName || undefined,
            evaluatorAssigned: iv.evaluatorAssigned ?? Boolean(iv.evaluatorId),
            requiredSkills: iv.requiredSkills || [],
            status: mappedStatus,
            requestedAt: iv.requestedAt || new Date().toISOString(),
            scheduledStart: iv.scheduledStart || undefined,
            scheduledEnd: iv.scheduledEnd || undefined,
            timezone: iv.timezone || 'Asia/Kolkata',
            meetingPlatform: iv.meetingPlatform || undefined,
            meetingLink: iv.meetingLink || undefined,
            instructions: iv.instructions || '',
            priority: iv.priority || 'Standard',
            workflowStepIndex: iv.workflowStepIndex,
          });
        } else {
          const cur = next[idx];
          const updated: EvaluationRecord = {
            ...cur,
            candidateId: iv.candidateId || cur.candidateId,
            candidateName: iv.candidateName || cur.candidateName,
            candidateEmail: iv.candidateEmail || cur.candidateEmail,
            appliedPosition: iv.appliedPosition || cur.appliedPosition,
            clientId: iv.clientId || cur.clientId,
            clientName: iv.clientName || cur.clientName,
            department: iv.department || cur.department,
            market: iv.market || cur.market,
            evaluatorId: iv.evaluatorId || cur.evaluatorId || undefined,
            evaluatorName: iv.evaluatorName || cur.evaluatorName || undefined,
            evaluatorAssigned: iv.evaluatorAssigned ?? Boolean(iv.evaluatorId),
            requiredSkills: iv.requiredSkills?.length ? iv.requiredSkills : cur.requiredSkills,
            status: iv.status === 'Completed' && ['Feedback Submitted', 'Under Review', 'Approved', 'Returned for Correction', 'Additional Information Requested', 'Report Generated', 'Completed'].includes(cur.status)
              ? cur.status
              : mappedStatus,
            requestedAt: iv.requestedAt || cur.requestedAt,
            scheduledStart: iv.scheduledStart
              || (['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(iv.status)
                ? iv.preferredStart || undefined
                : cur.scheduledStart || undefined),
            scheduledEnd: iv.scheduledEnd
              || (['Draft', 'Evaluation Requested', 'Pending Assignment'].includes(iv.status)
                ? iv.preferredEnd || undefined
                : cur.scheduledEnd || undefined),
            timezone: iv.timezone || cur.timezone,
            meetingPlatform: iv.meetingPlatform || cur.meetingPlatform || undefined,
            meetingLink: iv.meetingLink || cur.meetingLink || undefined,
            instructions: iv.instructions || cur.instructions,
            cancellationReason: iv.cancellationReason || cur.cancellationReason || undefined,
            priority: iv.priority || cur.priority,
            workflowStepIndex: iv.workflowStepIndex || cur.workflowStepIndex,
          };
          if (JSON.stringify(cur) !== JSON.stringify(updated)) {
            changed = true;
            next[idx] = updated;
          }
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const syncBackendCandidates = useCallback((items: CandidateDto[]) => {
    if (!items.length) return;
    setCandidates((prev) => {
      const next = [...prev];
      for (const dto of items) {
        const index = next.findIndex((candidate) => candidate.id === dto.id);
        const old = index >= 0 ? next[index] : undefined;
        // Mutation payloads can be partial — never wipe existing fields with undefined.
        const mapped: Candidate = {
          id: dto.id,
          candidateTimezone: dto.candidateTimezone ?? old?.candidateTimezone,
          candidateStatus: dto.candidateStatus ?? old?.candidateStatus,
          lastActivityDate: dto.lastActivityDate ?? old?.lastActivityDate,
          inactiveSince: dto.inactiveSince ?? old?.inactiveSince,
          jobId: dto.jobId ?? old?.jobId,
          jobDatabaseId: dto.jobDatabaseId ?? old?.jobDatabaseId,
          jobTitle: dto.jobTitle ?? old?.jobTitle,
          jobLocation: dto.jobLocation ?? old?.jobLocation,
          workingLocationType: dto.workingLocationType ?? old?.workingLocationType,
          jobShift: dto.jobShift ?? old?.jobShift,
          shiftStartTime: dto.shiftStartTime ?? old?.shiftStartTime,
          shiftEndTime: dto.shiftEndTime ?? old?.shiftEndTime,
          timeZone: dto.timeZone ?? old?.timeZone,
          workingDays: dto.workingDays ?? old?.workingDays,
          weeklyOff: dto.weeklyOff ?? old?.weeklyOff,
          name: dto.name || old?.name || '',
          email: dto.email || old?.email || '',
          phone: dto.phone || old?.phone || '',
          skills: dto.primarySkills || dto.secondarySkills
            ? [...(dto.primarySkills || []), ...(dto.secondarySkills || [])].filter(Boolean)
            : old?.skills || [],
          experienceYears: dto.requiredExperienceYears ?? old?.experienceYears ?? 0,
          appliedPosition: dto.appliedPosition || old?.appliedPosition || '',
          clientId: dto.clientId || old?.clientId || '',
          clientName: dto.clientName || old?.clientName || '',
          department: dto.department || old?.department || '',
          team: dto.team || old?.team || '',
          market: dto.market || old?.market || 'Domestic',
          recruiterId: currentUser?.id || old?.recruiterId || '',
          recruiterName: dto.recruiterName || currentUser?.name || old?.recruiterName || '',
          evaluationStatus: (dto.evaluationStatus || old?.evaluationStatus || 'Draft') as Candidate['evaluationStatus'],
          createdDate: dto.createdDate || old?.createdDate || new Date().toISOString(),
          currentCompany: dto.currentCompany || old?.currentCompany || '',
          noticePeriod: dto.noticePeriod || old?.noticePeriod || '',
          location: dto.location || old?.location || '',
          summary: dto.summary || old?.summary || '',
          documents: old?.documents || (dto.resumeName ? [{
            id: `${dto.id}-resume`, name: dto.resumeName, type: 'Resume', size: '—',
            uploadedAt: dto.createdDate || old?.createdDate || new Date().toISOString(), uploadedBy: dto.recruiterName || 'Recruiter',
          }] : []),
        };
        if (index >= 0) next[index] = { ...old, ...mapped };
        else next.unshift(mapped);
      }
      return next;
    });
  }, [currentUser?.id, currentUser?.name]);

  const syncBackendEvaluators = useCallback((items: EvaluatorProfileDto[]) => {
    if (!items.length) return;
    setEvaluators((prev) => {
      const next = [...prev];
      for (const dto of items) {
        const index = next.findIndex((evaluator) => evaluator.id === dto.id);
        const mapped: Evaluator = {
          id: dto.id,
          userId: dto.userId,
          name: dto.name,
          email: dto.email,
          phone: dto.contactNumber,
          department: dto.department,
          team: dto.team,
          market: dto.market,
          timezone: dto.timezone,
          skills: (dto.skillsets || []).map((skill) => skill.skillName),
          experienceYears: dto.overallExperienceYears,
          maxWeeklyLoad: dto.maxWeeklyLoad,
          currentLoad: dto.currentLoad,
          ratePerEvaluation: dto.ratePerEvaluation,
          currency: dto.currency,
          rating: dto.rating,
          completedCount: dto.completedCount,
          availableToday: dto.availabilityStatus === 'Available',
          bio: dto.bio,
          timesheetAccess: dto.timesheetAccess,
          candidateSwitchPermission: dto.candidateSwitchPermission,
        };
        if (index >= 0) next[index] = { ...next[index], ...mapped };
        else next.unshift(mapped);
      }
      return next;
    });

    const slots: EvaluatorAvailabilitySlot[] = items.flatMap((dto) => (dto.slots || []).map((slot) => ({
      id: slot.id,
      evaluatorId: dto.id,
      title: slot.title,
      start: slot.start,
      end: slot.end,
      type: slot.slotType === 'available' ? 'available' : slot.slotType === 'booked' ? 'booked' : 'unavailable',
      recurring: slot.recurring,
      timezone: slot.timezone,
      evaluationId: slot.evaluationId,
    })));
    if (slots.length) {
      setAvailabilitySlots((previous) => {
        const byId = new Map(previous.map((slot) => [slot.id, slot]));
        slots.forEach((slot) => byId.set(slot.id, slot));
        return [...byId.values()];
      });
    }
  }, []);

  useEffect(() => {
    const onAccountDataChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        family?: string;
        snapshot?: Record<string, unknown>;
        entity?: Record<string, unknown>;
        entityId?: string;
        action?: string;
        method?: string;
      }>).detail;
      if (!detail) return;
      // Demo reset clears account localStorage; a full page reload usually follows from the TE Admin menu.
      if (detail.family === 'account' && (detail.action === 'reset-demo-data' || detail.method === 'RESET')) {
        return;
      }
      if (detail.family === 'candidates') {
        if (Array.isArray(detail.snapshot?.candidates)) syncBackendCandidates(detail.snapshot.candidates as CandidateDto[]);
        else if (detail.entity) syncBackendCandidates([detail.entity as unknown as CandidateDto]);
      } else if (detail.family === 'evaluators') {
        if (Array.isArray(detail.snapshot?.evaluators)) syncBackendEvaluators(detail.snapshot.evaluators as EvaluatorProfileDto[]);
        else if (detail.entity) syncBackendEvaluators([detail.entity as unknown as EvaluatorProfileDto]);
      } else if (detail.family === 'interviews') {
        if (Array.isArray(detail.snapshot?.interviews)) syncBackendInterviews(detail.snapshot.interviews as unknown as InterviewDto[]);
        else if (detail.entity) syncBackendInterviews([detail.entity as unknown as InterviewDto]);
      } else if (detail.family === 'clients') {
        const values = Array.isArray(detail.snapshot?.clients)
          ? detail.snapshot.clients as ClientDto[]
          : detail.entity ? [detail.entity as unknown as ClientDto] : [];
        if (values.length) {
          setClients((previous) => {
            const next = [...previous];
            values.forEach((client) => {
              const index = next.findIndex((item) => item.id === client.id);
              const mapped: ClientOrg = {
                id: client.id, name: client.name, market: client.market, industry: client.industry,
                accountManager: client.accountManager, activeRoles: client.activeRoles,
              };
              if (index >= 0) next[index] = { ...next[index], ...mapped };
              else next.unshift(mapped);
            });
            return next;
          });
        }
      } else if (detail.family === 'skills') {
        const values = Array.isArray(detail.snapshot?.skills)
          ? detail.snapshot.skills as SkillMasterItem[]
          : detail.entity ? [detail.entity as unknown as SkillMasterItem] : [];
        if (values.length) {
          setSkillsMaster((previous) => {
            const next = [...previous];
            values.forEach((skill) => {
              const index = next.findIndex((item) => item.id === skill.id);
              if (index >= 0) next[index] = { ...next[index], ...skill };
              else next.unshift(skill);
            });
            return next;
          });
        }
      } else if (detail.family === 'notifications') {
        if (detail.entityId === '__all__') setNotifications((previous) => previous.map((item) => ({ ...item, read: true })));
        else if (detail.entityId && detail.entity?.read) {
          setNotifications((previous) => previous.map((item) => item.id === detail.entityId ? { ...item, read: true } : item));
        } else if (Array.isArray(detail.snapshot?.notifications)) {
          setNotifications(detail.snapshot.notifications as AppNotification[]);
        }
      }
    };
    window.addEventListener('sylvaeval:account-data-changed', onAccountDataChanged);
    return () => window.removeEventListener('sylvaeval:account-data-changed', onAccountDataChanged);
  }, [syncBackendCandidates, syncBackendEvaluators, syncBackendInterviews]);

  const addAvailabilitySlot = useCallback(
    (slot: Omit<EvaluatorAvailabilitySlot, 'id'>) => {
      const newSlot: EvaluatorAvailabilitySlot = {
        ...slot,
        id: `AV-${Date.now().toString().slice(-5)}`,
      };
      setAvailabilitySlots((prev) => [...prev, newSlot]);
      pushAudit(
        'Availability Updated',
        'Scheduling',
        newSlot.id,
        '—',
        `${slot.type} (${slot.start})`,
        `Added ${slot.type} slot for evaluator ${slot.evaluatorId}`
      );
    },
    [pushAudit]
  );

  const updateAvailabilitySlot = useCallback(
    (slotId: string, patch: Partial<EvaluatorAvailabilitySlot>) => {
      setAvailabilitySlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, ...patch } : s)));
      pushAudit(
        'Timesheet Slot Updated',
        'Scheduling',
        slotId,
        'Previous Window',
        patch.start ? `${patch.start} → ${patch.end}` : 'Modified',
        `Updated timesheet slot ${slotId}`
      );
    },
    [pushAudit]
  );

  const removeAvailabilitySlot = useCallback(
    (slotId: string) => {
      setAvailabilitySlots((prev) => prev.filter((s) => s.id !== slotId));
      pushAudit('Availability Removed', 'Scheduling', slotId, 'Active Slot', 'Removed', `Deleted slot ${slotId}`);
    },
    [pushAudit]
  );

  const updateEvaluatorTimesheetAccess = useCallback(
    (evaluatorId: string, access: TimesheetAccess) => {
      const target = evaluators.find((e) => e.id === evaluatorId);
      if (!target) return;
      const prevLabel = target.timesheetAccess === 'write' ? 'Read & Write' : 'Read-Only';
      const nextLabel = access === 'write' ? 'Read & Write' : 'Read-Only';
      const now = new Date().toISOString();

      setEvaluators((prev) =>
        prev.map((ev) =>
          ev.id === evaluatorId
            ? {
                ...ev,
                timesheetAccess: access,
                timesheetAccessUpdatedBy: actorName,
                timesheetAccessUpdatedAt: now,
              }
            : ev
        )
      );

      pushNotification({
        title: `Timesheet Access: ${nextLabel}`,
        message: `${actorName} set ${target.name}'s timesheet permission to ${nextLabel}.`,
        category: 'Assignment',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR],
        relatedPath: '/availability',
        relatedRecordId: evaluatorId,
      });

      pushAudit(
        'Timesheet Permission Updated',
        'Settings & RBAC',
        evaluatorId,
        prevLabel,
        nextLabel,
        `${actorName} updated timesheet permission for ${target.name} to ${nextLabel}`
      );
    },
    [evaluators, actorName, pushAudit, pushNotification]
  );

  const addEvaluator = useCallback(
    (payload: Omit<Evaluator, 'id' | 'userId' | 'completedCount' | 'rating' | 'currentLoad'>) => {
      const nextNum =
        evaluators.reduce((max, ev) => {
          const parsed = Number.parseInt(ev.id.replace(/\D/g, ''), 10);
          return Number.isNaN(parsed) ? max : Math.max(max, parsed);
        }, 0) + 1;
      const newId = `EV-${String(nextNum).padStart(2, '0')}`;
      const created: Evaluator = {
        ...payload,
        id: newId,
        userId: `USR-EV${String(nextNum).padStart(2, '0')}`,
        completedCount: 0,
        rating: 5.0,
        currentLoad: 0,
        timesheetAccessUpdatedBy: actorName,
        timesheetAccessUpdatedAt: new Date().toISOString(),
      };
      setEvaluators((prev) => [created, ...prev]);
      pushNotification({
        title: 'Technical Evaluator Added',
        message: `${actorName} added ${created.name} (${created.department} · ${created.market}) to the evaluator roster.`,
        category: 'Assignment',
        targetRoles: [UserRole.EVALUATOR_ADMIN, UserRole.MAIN_ADMIN],
        relatedPath: '/evaluators',
        relatedRecordId: created.id,
      });
      pushAudit(
        'Evaluator Added',
        'Evaluations',
        created.id,
        '—',
        `${created.name} (${created.department})`,
        `${actorName} onboarded technical evaluator ${created.name} for ${created.market} market`
      );
      return created;
    },
    [evaluators, actorName, pushAudit, pushNotification]
  );

  const removeEvaluator = useCallback(
    (evaluatorId: string) => {
      const target = evaluators.find((e) => e.id === evaluatorId);
      if (!target) return;
      setEvaluators((prev) => prev.filter((e) => e.id !== evaluatorId));
      setAvailabilitySlots((prev) => prev.filter((s) => s.evaluatorId !== evaluatorId));
      pushNotification({
        title: 'Technical Evaluator Removed',
        message: `${actorName} removed ${target.name} (${target.id}) from the active evaluator roster.`,
        category: 'Assignment',
        targetRoles: [UserRole.EVALUATOR_ADMIN, UserRole.MAIN_ADMIN],
        relatedPath: '/evaluators',
        relatedRecordId: evaluatorId,
      });
      pushAudit(
        'Evaluator Removed',
        'Evaluations',
        evaluatorId,
        `${target.name} (${target.department})`,
        'Removed',
        `${actorName} removed technical evaluator ${target.name} (${target.market})`
      );
    },
    [evaluators, actorName, pushAudit, pushNotification]
  );

  const saveTechEvaluationSheet = useCallback(
    (
      evaluationId: string,
      criteria: TechEvaluationSheetCriterion[],
      images: TechEvaluationSheetImage[],
      asDraft: boolean,
      extra?: {
        problemStatements?: TechEvaluationProblemStatement[];
        finalRecommendation?: string;
        strengths?: string;
        areasOfImprovement?: string;
        additionalComments?: string;
      }
    ) => {
      const evaluation = evaluations.find((item) => item.id === evaluationId);
      if (!evaluation?.evaluatorId) return;
      const evaluator = evaluators.find((item) => item.id === evaluation.evaluatorId);
      if (!evaluator) return;

      const completeness = isEvaluationSheetComplete(criteria);
      // Never mark as Submitted or share an incomplete evaluation sheet
      if (!asDraft && !completeness.complete) {
        return;
      }

      const now = new Date().toISOString();
      const storedCriteria = asDraft ? criteria : completeness.filledRows;
      const ratedCriteria = storedCriteria.filter((item) => item.criterion.trim() && item.rating !== null);
      const overallRating = ratedCriteria.length
        ? Number(
            (
              ratedCriteria.reduce((total, item) => total + (item.rating ?? 0), 0) /
              ratedCriteria.length
            ).toFixed(1)
          )
        : 0;
      const status: TechEvaluationSheetRecord['status'] = asDraft ? 'Draft' : 'Submitted';
      const existingSheet = techEvaluationSheets.find((sheet) => sheet.evaluationId === evaluationId);
      const wasResubmission = !asDraft && existingSheet?.status === 'Submitted';
      let resolvedSheetId = existingSheet?.id || `TES-2026-${String(techEvaluationSheets.length + 1).padStart(3, '0')}`;

      setTechEvaluationSheets((prev) => {
        const existing = prev.find((sheet) => sheet.evaluationId === evaluationId);
        resolvedSheetId = existing?.id || `TES-2026-${String(prev.length + 1).padStart(3, '0')}`;
        const record: TechEvaluationSheetRecord = {
          id: resolvedSheetId,
          evaluationId: evaluation.id,
          candidateId: evaluation.candidateId,
          candidateName: evaluation.candidateName,
          evaluatorId: evaluator.id,
          evaluatorName: evaluator.name,
          department: evaluation.department,
          market: evaluation.market,
          clientName: evaluation.clientName,
          skills: evaluation.requiredSkills,
          evaluationDate: evaluation.scheduledStart || evaluation.requestedAt,
          criteria: storedCriteria,
          images,
          overallRating,
          status,
          updatedAt: now,
          submittedAt: asDraft ? existing?.submittedAt : now,
          submittedBy: asDraft ? existing?.submittedBy : actorName,
          reportStatus: asDraft ? existing?.reportStatus : 'Submitted',
          correctionComments: asDraft ? existing?.correctionComments : undefined,
          returnedBy: asDraft ? existing?.returnedBy : undefined,
          returnedAt: asDraft ? existing?.returnedAt : undefined,
          correctionRequest: asDraft
            ? existing?.correctionRequest
            : existing?.correctionRequest?.status === 'Pending'
              ? { ...existing.correctionRequest, status: 'Approved' }
              : existing?.correctionRequest,
          revisionCount: asDraft
            ? existing?.revisionCount
            : (existing?.revisionCount ?? (existing?.submittedAt ? 1 : 0)) + (existing?.submittedAt ? 1 : 0),
          problemStatements: extra?.problemStatements ?? existing?.problemStatements,
          finalRecommendation: extra?.finalRecommendation ?? existing?.finalRecommendation,
          strengths: extra?.strengths ?? existing?.strengths,
          areasOfImprovement: extra?.areasOfImprovement ?? existing?.areasOfImprovement,
          additionalComments: extra?.additionalComments ?? existing?.additionalComments,
        };
        return existing
          ? prev.map((sheet) => (sheet.id === existing.id ? record : sheet))
          : [record, ...prev];
      });

      if (!asDraft) {
        pushNotification({
          title: wasResubmission ? 'Tech Evaluation Sheet Resubmitted' : 'Tech Evaluation Sheet Submitted',
          message: wasResubmission
            ? `${evaluator.name} corrected and resubmitted the technical evaluation sheet for ${evaluation.candidateName} (${evaluation.clientName}).`
            : `${evaluator.name} submitted the completed technical evaluation sheet for ${evaluation.candidateName} (${evaluation.clientName}).`,
          category: wasResubmission ? 'Correction' : 'Feedback',
          targetRoles: [UserRole.EVALUATOR_ADMIN, UserRole.RECRUITER],
          relatedPath: '/tech-evaluation-sheet',
          relatedRecordId: resolvedSheetId,
        });
        pushAudit(
          wasResubmission ? 'Tech Evaluation Sheet Resubmitted' : 'Tech Evaluation Sheet Submitted',
          'Evaluations',
          resolvedSheetId,
          wasResubmission ? 'Correction Required' : 'Draft',
          'Submitted (Evaluator Admin & Recruiter)',
          `${evaluator.name} ${wasResubmission ? 'resubmitted corrected' : 'submitted completed'} Tech Evaluation Sheet for ${evaluation.candidateName}`
        );
      }
    },
    [evaluations, evaluators, techEvaluationSheets, actorName, pushNotification, pushAudit]
  );

  const requestTechSheetCorrection = useCallback(
    (
      evaluationId: string,
      reason: string,
      fallbackMeta?: {
        sheetId?: string;
        candidateId?: string;
        candidateName?: string;
        clientName?: string;
        evaluatorId?: string;
        evaluatorName?: string;
        department?: string;
        market?: MarketType;
        skills?: string[];
        evaluationDate?: string;
        criteria?: TechEvaluationSheetCriterion[];
        overallRating?: number;
        submittedAt?: string;
        submittedBy?: string;
        finalRecommendation?: string;
        strengths?: string;
        areasOfImprovement?: string;
        additionalComments?: string;
        problemStatements?: TechEvaluationProblemStatement[];
      }
    ) => {
      const trimmedReason = reason.trim();
      if (!trimmedReason) return;
      const now = new Date().toISOString();
      const evaluation = evaluations.find((item) => item.id === evaluationId);
      const evaluator = evaluation?.evaluatorId
        ? evaluators.find((item) => item.id === evaluation.evaluatorId)
        : undefined;
      const candidateName = evaluation?.candidateName || fallbackMeta?.candidateName || 'Candidate';
      const clientName = evaluation?.clientName || fallbackMeta?.clientName || '';
      let resolvedSheetId = fallbackMeta?.sheetId || `TES-2026-${String(techEvaluationSheets.length + 1).padStart(3, '0')}`;

      setTechEvaluationSheets((prev) => {
        const existing = prev.find((sheet) => sheet.evaluationId === evaluationId);
        resolvedSheetId = existing?.id || fallbackMeta?.sheetId || `TES-2026-${String(prev.length + 1).padStart(3, '0')}`;
        const nextCorrectionRequest: NonNullable<TechEvaluationSheetRecord['correctionRequest']> = {
          status: 'Pending',
          reason: trimmedReason,
          requestedAt: now,
          requestedBy: actorName,
        };
        if (existing) {
          return prev.map((sheet) =>
            sheet.id === existing.id
              ? { ...sheet, correctionRequest: nextCorrectionRequest, updatedAt: now }
              : sheet
          );
        }
        const createdRecord: TechEvaluationSheetRecord = {
          id: resolvedSheetId,
          evaluationId,
          candidateId: evaluation?.candidateId || fallbackMeta?.candidateId || '',
          candidateName,
          evaluatorId: evaluator?.id || fallbackMeta?.evaluatorId || '',
          evaluatorName: evaluator?.name || fallbackMeta?.evaluatorName || actorName,
          department: evaluation?.department || fallbackMeta?.department || 'Backend Engineering',
          market: evaluation?.market || fallbackMeta?.market || 'Domestic',
          clientName,
          skills: evaluation?.requiredSkills || fallbackMeta?.skills || [],
          evaluationDate: evaluation?.scheduledStart || evaluation?.requestedAt || fallbackMeta?.evaluationDate || now,
          criteria: fallbackMeta?.criteria || [],
          images: [],
          overallRating: fallbackMeta?.overallRating ?? 0,
          status: 'Submitted',
          reportStatus: 'Submitted',
          updatedAt: now,
          submittedAt: fallbackMeta?.submittedAt || now,
          submittedBy: fallbackMeta?.submittedBy || actorName,
          finalRecommendation: fallbackMeta?.finalRecommendation,
          strengths: fallbackMeta?.strengths,
          areasOfImprovement: fallbackMeta?.areasOfImprovement,
          additionalComments: fallbackMeta?.additionalComments,
          problemStatements: fallbackMeta?.problemStatements,
          correctionRequest: nextCorrectionRequest,
        };
        return [createdRecord, ...prev];
      });

      pushNotification({
        title: 'Tech Sheet Correction Requested',
        message: `${actorName} requested correction access for ${candidateName}'s Tech Evaluation Sheet: ${trimmedReason}`,
        category: 'Correction',
        targetRoles: [UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR],
        relatedPath: '/feedback-review',
        relatedRecordId: resolvedSheetId,
      });

      pushAudit(
        'Tech Sheet Correction Requested',
        'Evaluations',
        resolvedSheetId,
        'Submitted',
        'Correction Requested',
        `${actorName} requested correction on Tech Evaluation Sheet for ${candidateName}: ${trimmedReason}`
      );
    },
    [actorName, evaluations, evaluators, pushAudit, pushNotification, techEvaluationSheets.length]
  );

  const saveFeedback = useCallback(
    (
      evaluationId: string,
      versionData: Omit<FeedbackVersion, 'version' | 'submittedAt' | 'submittedBy'>,
      asDraft: boolean
    ) => {
      const ev = evaluations.find((e) => e.id === evaluationId);
      if (!ev) return;
      const nextStatus: FeedbackRecord['status'] = asDraft ? 'Draft' : 'Feedback Submitted';
      const now = new Date().toISOString();

      setFeedbacks((prev) => {
        const existing = prev.find((f) => f.evaluationId === evaluationId);
        if (existing) {
          const nextVerNum = existing.versions.length + 1;
          const newVer: FeedbackVersion = {
            ...versionData,
            version: nextVerNum,
            submittedAt: now,
            submittedBy: actorName,
          };
          return prev.map((f) =>
            f.id === existing.id
              ? {
                  ...f,
                  status: nextStatus,
                  currentVersion: nextVerNum,
                  versions: [...f.versions, newVer],
                  updatedAt: now,
                }
              : f
          );
        }
        const newFb: FeedbackRecord = {
          id: `FB-2026-${String(prev.length + 1).padStart(3, '0')}`,
          evaluationId: ev.id,
          candidateId: ev.candidateId,
          candidateName: ev.candidateName,
          evaluatorId: ev.evaluatorId || 'EV-01',
          evaluatorName: ev.evaluatorName || actorName,
          department: ev.department,
          market: ev.market,
          clientName: ev.clientName,
          status: nextStatus,
          currentVersion: 1,
          isLocked: false,
          updatedAt: now,
          versions: [
            {
              ...versionData,
              version: 1,
              submittedAt: now,
              submittedBy: actorName,
            },
          ],
        };
        return [newFb, ...prev];
      });

      if (!asDraft) {
        setEvaluations((prev) =>
          prev.map((item) =>
            item.id === evaluationId
              ? { ...item, status: 'Feedback Submitted', workflowStepIndex: 6 }
              : item
          )
        );
        setCandidates((prev) =>
          prev.map((c) => (c.id === ev.candidateId ? { ...c, evaluationStatus: 'Feedback Submitted' } : c))
        );
        pushNotification({
          title: 'Feedback Submitted',
          message: `${actorName} submitted structured evaluation feedback for ${ev.candidateName}.`,
          category: 'Feedback',
          targetRoles: [UserRole.EVALUATOR_ADMIN],
          relatedPath: '/feedback-review',
          relatedRecordId: evaluationId,
        });
      }

      pushAudit(
        asDraft ? 'Feedback Saved as Draft' : 'Feedback Submitted',
        'Feedback',
        evaluationId,
        ev.status,
        nextStatus,
        `${asDraft ? 'Draft saved' : 'Submitted feedback'} for ${ev.candidateName}`
      );
    },
    [evaluations, actorName, pushAudit, pushNotification]
  );

  const reviewFeedback = useCallback(
    (feedbackId: string, action: 'Approved' | 'Returned for Correction' | 'Additional Information Requested', comments: string) => {
      const fb = feedbacks.find((f) => f.id === feedbackId);
      if (!fb || fb.isLocked) return;

      const nextStatus: FeedbackRecord['status'] =
        action === 'Approved'
          ? 'Approved'
          : action === 'Returned for Correction'
            ? 'Correction Required'
            : 'Additional Information Requested';
      const now = new Date().toISOString();

      setFeedbacks((prev) =>
        prev.map((item) => {
          if (item.id !== feedbackId) return item;
          const updatedVersions = item.versions.map((v, idx) =>
            idx === item.versions.length - 1
              ? {
                  ...v,
                  reviewAction: action,
                  reviewerName: actorName,
                  reviewComments: comments,
                  reviewedAt: now,
                }
              : v
          );
          return {
            ...item,
            status: nextStatus,
            isLocked: action === 'Approved',
            versions: updatedVersions,
            updatedAt: now,
          };
        })
      );

      setEvaluations((prev) =>
        prev.map((ev) =>
          ev.id === fb.evaluationId
            ? {
                ...ev,
                status: nextStatus,
                workflowStepIndex: action === 'Approved' ? 8 : 7,
              }
            : ev
        )
      );
      setCandidates((prev) =>
        prev.map((c) => (c.id === fb.candidateId ? { ...c, evaluationStatus: nextStatus } : c))
      );

      pushNotification({
        title: action === 'Approved' ? 'Feedback Approved' : 'Feedback Correction Requested',
        message: `${fb.candidateName}: ${comments || action}`,
        category: action === 'Approved' ? 'Approval' : 'Correction',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN],
        relatedPath: '/feedback-review',
        relatedRecordId: fb.id,
      });

      pushAudit(
        `Feedback ${action}`,
        'Feedback',
        fb.id,
        fb.status,
        nextStatus,
        comments || `Feedback ${action} by ${actorName}`
      );
    },
    [feedbacks, actorName, pushAudit, pushNotification]
  );

  const generateReport = useCallback(
    (payload: {
      title: string;
      reportType: ReportRecord['reportType'];
      evaluationId?: string;
      candidateName?: string;
      team?: string;
      department: string;
      market: MarketScopeType | 'All';
      clientName: string;
      evaluatorName?: string;
      simulateFail?: boolean;
    }) => {
      const id = `RPT-2026-${String(reports.length + 1).padStart(3, '0')}`;
      const existingSameTitle = reports.filter((r) => r.title === payload.title).length;
      const newRpt: ReportRecord = {
        id,
        title: payload.title,
        reportType: payload.reportType,
        evaluationId: payload.evaluationId,
        candidateName: payload.candidateName,
        team: payload.team,
        department: payload.department,
        market: payload.market,
        clientName: payload.clientName,
        evaluatorName: payload.evaluatorName,
        generatedBy: actorName,
        generatedAt: new Date().toISOString(),
        status: 'Queued',
        version: existingSameTitle + 1,
        fileSize: '—',
        summaryMetrics: [
          { label: 'Scope', value: `${payload.market} · ${payload.team || payload.department}` },
          { label: 'Worker', value: 'Queue Initialized' },
        ],
        notes: 'Queued for background PDF & Excel compilation.',
      };

      setReports((prev) => [newRpt, ...prev]);
      pushAudit('Report Generation Queued', 'Reports', id, '—', 'Queued', `Initiated ${payload.title}`);

      // Simulate Queued -> Processing -> Completed / Failed lifecycle
      setTimeout(() => {
        setReports((prev) =>
          prev.map((r) =>
            r.id === id ? { ...r, status: 'Processing', notes: 'Rendering PDF layout and metrics...' } : r
          )
        );
      }, 650);

      setTimeout(() => {
        const finalStatus = payload.simulateFail ? 'Failed' : 'Completed';
        setReports((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  status: finalStatus,
                  fileSize: payload.simulateFail ? '—' : '648 KB',
                  summaryMetrics: payload.simulateFail
                    ? [{ label: 'Error', value: 'WORKER_TIMEOUT' }]
                    : [
                        { label: 'Status', value: 'Verified Output' },
                        { label: 'Format', value: 'PDF + Excel' },
                        { label: 'Version', value: `v${existingSameTitle + 1}` },
                      ],
                  notes: payload.simulateFail
                    ? 'Mock worker timeout encountered. Click Retry to regenerate.'
                    : 'Generated successfully and archived.',
                }
              : r
          )
        );

        if (!payload.simulateFail && payload.evaluationId) {
          setEvaluations((prev) =>
            prev.map((ev) =>
              ev.id === payload.evaluationId
                ? { ...ev, status: 'Report Generated', workflowStepIndex: Math.max(ev.workflowStepIndex, 9) }
                : ev
            )
          );
          const linkedEval = evaluations.find((ev) => ev.id === payload.evaluationId);
          if (linkedEval) {
            setCandidates((prev) =>
              prev.map((c) =>
                c.id === linkedEval.candidateId ? { ...c, evaluationStatus: 'Report Generated' } : c
              )
            );
          }
        }

        if (!payload.simulateFail) {
          pushNotification({
            title: 'Report Generation Completed',
            message: `${payload.title} is ready for preview and download.`,
            category: 'Report',
            targetRoles: [UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN, UserRole.FINANCE_AUDITOR],
            relatedPath: '/reports',
            relatedRecordId: id,
          });
        }
      }, 1800);

      return newRpt;
    },
    [reports, evaluations, actorName, pushAudit, pushNotification]
  );

  const retryReportJob = useCallback(
    (reportId: string) => {
      setReports((prev) =>
        prev.map((r) => (r.id === reportId ? { ...r, status: 'Processing', notes: 'Retrying generation...' } : r))
      );
      setTimeout(() => {
        setReports((prev) =>
          prev.map((r) =>
            r.id === reportId
              ? {
                  ...r,
                  status: 'Completed',
                  version: r.version + 1,
                  fileSize: '712 KB',
                  summaryMetrics: [
                    { label: 'Status', value: 'Recovered' },
                    { label: 'Format', value: 'PDF + Excel' },
                  ],
                  notes: 'Successfully regenerated on retry.',
                }
              : r
          )
        );
        pushAudit('Report Retry Succeeded', 'Reports', reportId, 'Failed', 'Completed', `Retried ${reportId}`);
      }, 1100);
    },
    [pushAudit]
  );

  const generateMonthlyBilling = useCallback(
    (month: string) => {
      const existingKeys = new Set(
        billingRecords.filter((b) => b.billingMonth === month).map((b) => `${b.evaluatorId}:${b.clientName || 'all'}`)
      );
      const newRecords: BillingRecord[] = [];
      evaluators.forEach((ev) => {
        const payrollType = ev.payrollType || (ev.employmentType === 'Full-Time' ? 'Monthly Fixed' : 'Per Evaluation');
        const approved = feedbacks.filter((feedback) =>
          feedback.evaluatorId === ev.id && feedback.status === 'Approved' &&
          (evaluations.find((evaluation) => evaluation.id === feedback.evaluationId)?.scheduledStart ||
            evaluations.find((evaluation) => evaluation.id === feedback.evaluationId)?.requestedAt ||
            feedback.updatedAt).slice(0, 7) === month
        );
        const lineItems: BillingRecord['lineItems'] = approved.map((feedback) => ({
          evaluationId: feedback.evaluationId,
          candidateName: feedback.candidateName,
          clientName: feedback.clientName,
          completedDate: (evaluations.find((evaluation) => evaluation.id === feedback.evaluationId)?.scheduledStart ||
            evaluations.find((evaluation) => evaluation.id === feedback.evaluationId)?.requestedAt ||
            feedback.updatedAt).slice(0, 10),
          rate: ev.clientRates?.[feedback.clientName] ?? ev.ratePerEvaluation,
          eligible: true,
          status: 'Approved',
        }));

        if (payrollType === 'Monthly Fixed' || payrollType === 'Hybrid') {
          const clientName = lineItems.length
            ? [...new Set(lineItems.map((item) => item.clientName).filter(Boolean))].join(', ') || 'All Clients'
            : 'All Clients';
          const key = `${ev.id}:${clientName}`;
          if (!existingKeys.has(key) && !billingRecords.some((b) => b.evaluatorId === ev.id && b.billingMonth === month)) {
            const salary = ev.monthlySalary ?? 0;
            const perEvaluationTotal = payrollType === 'Hybrid'
              ? lineItems.reduce((sum, item) => sum + item.rate, 0)
              : 0;
            newRecords.push({
              id: `BIL-${month}-${ev.id}`,
              evaluatorId: ev.id,
              evaluatorName: ev.name,
              clientName,
              employmentType: ev.employmentType || 'Full-Time',
              workMode: ev.workMode || 'Remote',
              payrollType,
              monthlySalary: salary,
              market: ev.market,
              billingMonth: month,
              completedEvaluations: lineItems.length,
              billableEvaluations: lineItems.length,
              ratePerEvaluation: ev.ratePerEvaluation,
              currency: ev.currency,
              totalPayable: salary + perEvaluationTotal,
              billingStatus: 'Pending Verification',
              paymentStatus: 'Pending',
              discrepancyCount: 0,
              lineItems,
              auditNotes: [`Fixed monthly payroll${payrollType === 'Hybrid' ? ' plus approved evaluation fees' : ''} for ${month}.`, 'Approved feedback records are included in the completed evaluation count.'],
            });
          }
          return;
        }

        const grouped = new Map<string, typeof lineItems>();
        lineItems.forEach((item) => {
          const client = item.clientName || 'Unassigned Client';
          grouped.set(client, [...(grouped.get(client) || []), item]);
        });
        grouped.forEach((items, clientName) => {
          const key = `${ev.id}:${clientName}`;
          if (existingKeys.has(key)) return;
          const rate = ev.clientRates?.[clientName] ?? ev.ratePerEvaluation;
          const amount = items.length * rate;
          newRecords.push({
            id: `BIL-${month}-${ev.id}-${clientName.replace(/[^a-z0-9]/gi, '')}`,
            evaluatorId: ev.id,
            evaluatorName: ev.name,
            clientName,
            employmentType: ev.employmentType || 'Freelance',
            workMode: ev.workMode || 'Remote',
            payrollType: 'Per Evaluation',
            market: ev.market,
            billingMonth: month,
            completedEvaluations: items.length,
            billableEvaluations: items.length,
            ratePerEvaluation: rate,
            currency: ev.currency,
            totalPayable: amount,
            billingStatus: 'Pending Verification',
            paymentStatus: 'Pending',
            discrepancyCount: 0,
            lineItems: items,
            auditNotes: [`Client rate applied for ${clientName}.`, 'Only approved feedback records are billable.'],
          });
        });
      });

      if (newRecords.length > 0) {
        setBillingRecords((prev) => [...newRecords, ...prev]);
        pushAudit(
          'Monthly Billing Generated',
          'Billing',
          `BIL-${month}`,
          '—',
          `${newRecords.length} Statements`,
          `Generated ${newRecords.length} evaluator billing statements for ${month}`
        );
      }
      return newRecords.length;
    },
    [billingRecords, evaluators, evaluations, feedbacks, pushAudit]
  );

  const updateBillingStatus = useCallback(
    (billingId: string, status: BillingStatus, note?: string) => {
      const rec = billingRecords.find((b) => b.id === billingId);
      if (!rec) return;
      setBillingRecords((prev) =>
        prev.map((b) =>
          b.id === billingId
            ? {
                ...b,
                billingStatus: status,
                verifiedBy: status === 'Verified' || status === 'Approved' ? actorName : b.verifiedBy,
                approvedBy: status === 'Approved' ? actorName : b.approvedBy,
                auditNotes: note ? [...b.auditNotes, `${actorName}: ${note}`] : b.auditNotes,
              }
            : b
        )
      );
      pushNotification({
        title: `Billing ${status}`,
        message: `${rec.evaluatorName} (${rec.billingMonth}) marked ${status}.`,
        category: 'Billing',
        targetRoles: [UserRole.MAIN_ADMIN, UserRole.FINANCE_AUDITOR],
        relatedPath: '/billing',
        relatedRecordId: billingId,
      });
      pushAudit('Billing Status Updated', 'Billing', billingId, rec.billingStatus, status, note || `Marked ${status}`);
    },
    [billingRecords, actorName, pushAudit, pushNotification]
  );

  const updatePaymentStatus = useCallback(
    (billingId: string, paymentStatus: PaymentStatus) => {
      const rec = billingRecords.find((b) => b.id === billingId);
      if (!rec) return;
      setBillingRecords((prev) =>
        prev.map((b) =>
          b.id === billingId
            ? {
                ...b,
                paymentStatus,
                paidAt: paymentStatus === 'Paid' ? new Date().toISOString() : b.paidAt,
              }
            : b
        )
      );
      pushAudit('Payment Status Updated', 'Billing', billingId, rec.paymentStatus, paymentStatus, `Updated payment status for ${rec.evaluatorName}`);
    },
    [billingRecords, pushAudit]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    void adminApi.markNotificationRead(id).catch(() => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)));
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    void adminApi.markAllNotificationsRead().catch(() => {
      void adminApi.getNotifications().then((res) => {
        setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
      }).catch(() => setNotifications([]));
    });
  }, []);

  const addUser = useCallback(async (payload: Omit<User, 'id' | 'lastActive'>, password: string) => {
    const roleDefinitionId = payload.roleDefinitionId ||
      roles.find((role) => role.isSystem && role.portalRole === payload.role)?.id;
    if (!roleDefinitionId) throw new Error('Choose a persisted role before creating a user.');
    await rbacApi.createUser({
      name: payload.name,
      email: payload.email,
      username: payload.username,
      roleDefinitionId,
      password,
      phone: payload.phone,
      timezone: payload.timezone,
      assignedDepartments: payload.assignedDepartments,
      assignedTeams: payload.assignedTeams,
      assignedClients: payload.assignedClients,
      assignedMarkets: payload.assignedMarkets,
    });
    await refreshRbacState(true);
  }, [refreshRbacState, roles]);

  const updateUser = useCallback(async (id: string, patch: Partial<User>) => {
    const { role, permissions, ...userPatch } = patch;
    const persistedFields = [
      'name', 'email', 'username', 'phone', 'timezone', 'active', 'mfaEnabled',
      'assignedDepartments', 'assignedTeams', 'assignedClients', 'assignedMarkets',
    ] as const;
    const accessPatch = Object.fromEntries(
      persistedFields.filter((field) => userPatch[field] !== undefined).map((field) => [field, userPatch[field]])
    );
    if (role !== undefined || permissions !== undefined || patch.roleDefinitionId !== undefined) throw new Error('Use Roles & Access to change permissions or assignments.');
    if (Object.keys(accessPatch).length) {
      await rbacApi.updateUser(id, accessPatch);
    }
    const localOnlyPatch = Object.fromEntries(
      Object.entries(userPatch).filter(([key]) => !persistedFields.includes(key as typeof persistedFields[number]))
    );
    if (Object.keys(localOnlyPatch).length) {
      setUsers((prev) => prev.map((user) => (user.id === id ? { ...user, ...localOnlyPatch } : user)));
      pushAudit('User Profile Updated', 'User Management', id, 'Modified', JSON.stringify(localOnlyPatch), `Updated user ${id}`);
    }
    if (Object.keys(accessPatch).length) {
      await refreshRbacState(true);
    }
  }, [pushAudit, refreshRbacState]);

  const assignUserRole = useCallback(async (userId: string, roleId: string) => {
    await rbacApi.assignRole(userId, roleId);
    await refreshRbacState(true);
  }, [refreshRbacState]);

  const updateUserPermissions = useCallback(async (userId: string, permissions: PermissionOverride[]) => {
    await rbacApi.setOverrides(userId, permissions);
    if (userId === currentUser?.id) {
      // Refresh the session first. The updated permissions may no longer allow listing users.
      window.dispatchEvent(new Event('rbac-changed'));
      return;
    }
    await refreshRbacState();
  }, [currentUser?.id, refreshRbacState]);

  const addRole = useCallback(async (payload: Omit<RoleDefinition, 'id'>) => {
    const { role } = await rbacApi.createRole(payload);
    await refreshRbacState(true);
    return role;
  }, [refreshRbacState]);

  const updateRole = useCallback(async (id: string, patch: Partial<RoleDefinition>) => {
    await rbacApi.updateRole(id, patch);
    await refreshRbacState(true);
  }, [refreshRbacState]);

  const deleteRole = useCallback(async (id: string) => {
    await rbacApi.deleteRole(id);
    await refreshRbacState(true);
  }, [refreshRbacState]);

  const updateRolePermissions = useCallback(async (roleId: string, permissions: PermissionMatrixEntry[]) => {
    await rbacApi.setRolePermissions(roleId, permissions);
    await refreshRbacState(true);
  }, [refreshRbacState]);

  const addDepartment = useCallback(
    (dept: Omit<Department, 'id'>) => {
      const created: Department = {
        ...dept,
        id: `DEPT-${String(departments.length + 1).padStart(2, '0')}`,
      };
      setDepartments((prev) => [...prev, created]);
      pushAudit('Department Added', 'Masters', created.id, '—', created.name, `Added department ${created.name}`);
    },
    [departments.length, pushAudit]
  );

  const updateDepartment = useCallback(
    (id: string, patch: Partial<Department>) => {
      setDepartments((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
      pushAudit('Department Updated', 'Masters', id, 'Modified', patch.name || 'Updated', `Updated department ${id}`);
    },
    [pushAudit]
  );

  const deleteDepartment = useCallback(
    (id: string) => {
      const target = departments.find((d) => d.id === id);
      setDepartments((prev) => prev.filter((d) => d.id !== id));
      pushAudit('Department Removed', 'Masters', id, target?.name || id, 'Deleted', `Removed department ${target?.name || id}`);
    },
    [departments, pushAudit]
  );

  const addClient = useCallback(
    (client: Omit<ClientOrg, 'id'>) => {
      const created: ClientOrg = {
        ...client,
        id: `CL-${String(clients.length + 1).padStart(2, '0')}`,
      };
      setClients((prev) => [...prev, created]);
      pushAudit('Client Added', 'Masters', created.id, '—', created.name, `Added client ${created.name} (${created.market})`);
    },
    [clients.length, pushAudit]
  );

  const updateClient = useCallback(
    (id: string, patch: Partial<ClientOrg>) => {
      setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
      pushAudit('Client Updated', 'Masters', id, 'Modified', patch.name || 'Updated', `Updated client master ${id}`);
    },
    [pushAudit]
  );

  const deleteClient = useCallback(
    (id: string) => {
      const target = clients.find((c) => c.id === id);
      setClients((prev) => prev.filter((c) => c.id !== id));
      pushAudit('Client Removed', 'Masters', id, target?.name || id, 'Deleted', `Removed client ${target?.name || id}`);
    },
    [clients, pushAudit]
  );

  const addSkillMaster = useCallback(
    (skill: Omit<SkillMasterItem, 'id'>) => {
      const created: SkillMasterItem = {
        ...skill,
        id: `SK-${String(skillsMaster.length + 1).padStart(2, '0')}`,
      };
      setSkillsMaster((prev) => [...prev, created]);
      pushAudit('Skill Master Added', 'Masters', created.id, '—', created.name, `Added skill ${created.name} (${created.category})`);
    },
    [skillsMaster.length, pushAudit]
  );

  const updateSkillMaster = useCallback(
    (id: string, patch: Partial<SkillMasterItem>) => {
      setSkillsMaster((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
      pushAudit('Skill Master Updated', 'Masters', id, 'Modified', patch.name || 'Updated', `Updated skill master ${id}`);
    },
    [pushAudit]
  );

  const deleteSkillMaster = useCallback(
    (id: string) => {
      const target = skillsMaster.find((s) => s.id === id);
      setSkillsMaster((prev) => prev.filter((s) => s.id !== id));
      pushAudit('Skill Master Deleted', 'Masters', id, target?.name || id, 'Deleted', `Removed skill ${target?.name || id}`);
    },
    [skillsMaster, pushAudit]
  );

  const addRoundMaster = useCallback(
    (round: Omit<EvaluationRoundMaster, 'id'>) => {
      const created: EvaluationRoundMaster = {
        ...round,
        id: `RND-${String(roundsMaster.length + 1).padStart(2, '0')}`,
      };
      setRoundsMaster((prev) => [...prev, created]);
      pushAudit('Evaluation Round Added', 'Masters', created.id, '—', created.name, `Added round ${created.name} (${created.code})`);
    },
    [roundsMaster.length, pushAudit]
  );

  const updateRoundMaster = useCallback(
    (id: string, patch: Partial<EvaluationRoundMaster>) => {
      setRoundsMaster((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
      pushAudit('Evaluation Round Updated', 'Masters', id, 'Modified', patch.name || 'Updated', `Updated round master ${id}`);
    },
    [pushAudit]
  );

  const deleteRoundMaster = useCallback(
    (id: string) => {
      const target = roundsMaster.find((r) => r.id === id);
      setRoundsMaster((prev) => prev.filter((r) => r.id !== id));
      pushAudit('Evaluation Round Removed', 'Masters', id, target?.name || id, 'Deleted', `Removed evaluation round ${target?.name || id}`);
    },
    [roundsMaster, pushAudit]
  );

  const updateWorkflowConfig = useCallback(
    (patch: Partial<SystemWorkflowConfig>) => {
      setWorkflowConfig((prev) => ({ ...prev, ...patch }));
      pushAudit('Workflow Config Updated', 'Settings & RBAC', 'SYS-CFG', 'Previous Policy', 'Updated Policy', `Updated system workflow & security configuration`);
    },
    [pushAudit]
  );

  const addAuditLog = useCallback(
    (entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'ipAddress' | 'userName' | 'userRole'>) => {
      pushAudit(entry.action, entry.module, entry.recordReference, entry.previousValue, entry.updatedValue, entry.details);
    },
    [pushAudit]
  );

  return (
    <AppStateContext.Provider
      value={{
        users,
        roles,
        rbacLoadError,
        teams, setTeams, zones, setZones,
        departments,
        clients,
        skillsMaster,
        roundsMaster,
        workflowConfig,
        candidates,
        evaluators,
        evaluations,
        availabilitySlots,
        feedbacks,
        techEvaluationSheets,
        reports,
        billingRecords,
        notifications,
        auditLogs,
        addCandidate,
        updateCandidate,
        uploadCandidateDocument,
        requestEvaluation,
        rescheduleEvaluation,
        checkConflict,
        assignAndScheduleEvaluation,
        cancelEvaluation,
        markEvaluationConducted,
        syncBackendInterviews,
        addEvaluator,
        removeEvaluator,
        addAvailabilitySlot,
        updateAvailabilitySlot,
        removeAvailabilitySlot,
        updateEvaluatorTimesheetAccess,
        saveFeedback,
        saveTechEvaluationSheet,
        requestTechSheetCorrection,
        reviewFeedback,
        generateReport,
        retryReportJob,
        generateMonthlyBilling,
        updateBillingStatus,
        updatePaymentStatus,
        markNotificationRead,
        markAllNotificationsRead,
        addUser,
        updateUser,
        assignUserRole,
        updateUserPermissions,
        addRole,
        updateRole,
        deleteRole,
        updateRolePermissions,
        addDepartment,
        updateDepartment,
        deleteDepartment,
        addClient,
        updateClient,
        deleteClient,
        addSkillMaster,
        updateSkillMaster,
        deleteSkillMaster,
        addRoundMaster,
        updateRoundMaster,
        deleteRoundMaster,
        updateWorkflowConfig,
        addAuditLog,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  return (
    <AccountAppStateProvider key={currentUser?.id || 'signed-out'}>
      {children}
    </AccountAppStateProvider>
  );
};

export const useAppState = () => {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
};

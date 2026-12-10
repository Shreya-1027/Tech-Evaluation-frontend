export enum UserRole {
  MAIN_ADMIN = 'MAIN_ADMIN',
  RECRUITER = 'RECRUITER',
  EVALUATOR_ADMIN = 'EVALUATOR_ADMIN',
  EVALUATOR = 'EVALUATOR',
  FINANCE_AUDITOR = 'FINANCE_AUDITOR',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.MAIN_ADMIN]: 'Main Admin',
  [UserRole.RECRUITER]: 'Recruiter',
  [UserRole.EVALUATOR_ADMIN]: 'Technical Evaluator Admin',
  [UserRole.EVALUATOR]: 'Technical Evaluator',
  [UserRole.FINANCE_AUDITOR]: 'Finance & Billing Auditor',
};

export type MarketType = 'Domestic' | 'US' | 'UK';
export type CurrencyType = 'INR' | 'USD' | 'GBP';

export type EvaluationStatus =
  | 'Draft'
  | 'Evaluation Requested'
  | 'Pending Assignment'
  | 'Assigned'
  | 'Scheduled'
  | 'Awaiting Feedback'
  | 'Feedback Submitted'
  | 'Under Review'
  | 'Correction Required'
  | 'Approved'
  | 'Report Generated'
  | 'Completed'
  | 'Cancelled';

export type RecommendationOption =
  | 'Recommended'
  | 'Recommended with Conditions'
  | 'Not Recommended';

export type ReportJobStatus = 'Queued' | 'Processing' | 'Completed' | 'Failed';

export type BillingStatus = 'Draft' | 'Pending Verification' | 'Verified' | 'Returned' | 'Approved';
export type PaymentStatus = 'Pending' | 'Processing' | 'Paid';

export interface PermissionMatrixEntry {
  module: string;
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  exportData: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  active: boolean;
  avatarInitials: string;
  phone: string;
  timezone: string;
  assignedDepartments: string[];
  assignedTeams: string[];
  assignedClients: string[];
  assignedMarkets: MarketType[];
  lastActive: string;
  mfaEnabled: boolean;
  permissions: PermissionMatrixEntry[];
}

export interface Department {
  id: string;
  name: string;
  code: string;
  headName: string;
  teams: string[];
  activeEvaluations: number;
}

export interface ClientOrg {
  id: string;
  name: string;
  market: MarketType;
  industry: string;
  accountManager: string;
  activeRoles: number;
}

export interface EvaluatorAvailabilitySlot {
  id: string;
  evaluatorId: string;
  title: string;
  start: string; // ISO UTC string
  end: string;   // ISO UTC string
  type: 'available' | 'unavailable' | 'booked';
  recurring?: 'none' | 'weekly';
  timezone: string;
  evaluationId?: string;
}

export type TimesheetAccess = 'read' | 'write';

export interface Evaluator {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  team: string;
  market: MarketType;
  timezone: string;
  skills: string[];
  experienceYears: number;
  maxWeeklyLoad: number;
  currentLoad: number;
  ratePerEvaluation: number;
  currency: CurrencyType;
  rating: number;
  completedCount: number;
  availableToday: boolean;
  bio: string;
  timesheetAccess: TimesheetAccess;
  timesheetAccessUpdatedBy?: string;
  timesheetAccessUpdatedAt?: string;
}

export interface CandidateDocument {
  id: string;
  name: string;
  type: 'Resume' | 'Portfolio' | 'Assessment' | 'Report';
  size: string;
  uploadedAt: string;
  uploadedBy: string;
}

export interface Candidate {
  id: string;
  name: string;
  email: string;
  phone: string;
  skills: string[];
  experienceYears: number;
  appliedPosition: string;
  clientId: string;
  clientName: string;
  department: string;
  team: string;
  market: MarketType;
  recruiterId: string;
  recruiterName: string;
  evaluationStatus: EvaluationStatus;
  createdDate: string;
  currentCompany: string;
  noticePeriod: string;
  location: string;
  summary: string;
  documents: CandidateDocument[];
}

export interface EvaluationRecord {
  id: string;
  candidateId: string;
  candidateName: string;
  appliedPosition: string;
  clientId: string;
  clientName: string;
  department: string;
  team: string;
  market: MarketType;
  recruiterId: string;
  recruiterName: string;
  evaluatorId?: string;
  evaluatorName?: string;
  requiredSkills: string[];
  status: EvaluationStatus;
  requestedAt: string;
  scheduledStart?: string; // ISO UTC
  scheduledEnd?: string;   // ISO UTC
  timezone: string;
  meetingPlatform?: string;
  meetingLink?: string;
  instructions: string;
  cancellationReason?: string;
  priority: 'Standard' | 'Priority' | 'Urgent';
  workflowStepIndex: number; // 0..12 matching 13 workflow steps
}

export interface TechEvaluationSheetCriterion {
  id: string;
  criterion: string;
  rating: number | null;
  remarks: string;
}

export interface TechEvaluationSheetImage {
  id: string;
  name: string;
  type: string;
  size: number;
  file: File;
}

export type TechEvaluationSheetStatus = 'Draft' | 'Submitted';

export interface TechEvaluationSheetRecord {
  id: string;
  evaluationId: string;
  candidateId: string;
  candidateName: string;
  evaluatorId: string;
  evaluatorName: string;
  department: string;
  market: MarketType;
  clientName: string;
  skills: string[];
  evaluationDate: string;
  criteria: TechEvaluationSheetCriterion[];
  images: TechEvaluationSheetImage[];
  overallRating: number;
  status: TechEvaluationSheetStatus;
  updatedAt: string;
  submittedAt?: string;
}

export interface FeedbackVersion {
  version: number;
  submittedAt: string;
  submittedBy: string;
  ratings: {
    technicalSkills: number;
    problemSolving: number;
    communication: number;
    relevantExperience: number;
    technicalKnowledge: number;
  };
  overallRating: number;
  recommendation: RecommendationOption;
  strengths: string;
  areasOfImprovement: string;
  additionalComments: string;
  reviewAction?: 'Approved' | 'Returned for Correction';
  reviewerName?: string;
  reviewComments?: string;
  reviewedAt?: string;
}

export interface FeedbackRecord {
  id: string;
  evaluationId: string;
  candidateId: string;
  candidateName: string;
  evaluatorId: string;
  evaluatorName: string;
  department: string;
  market: MarketType;
  clientName: string;
  status: 'Draft' | 'Feedback Submitted' | 'Under Review' | 'Correction Required' | 'Approved';
  currentVersion: number;
  versions: FeedbackVersion[];
  isLocked: boolean;
  updatedAt: string;
}

export interface ReportRecord {
  id: string;
  title: string;
  reportType:
    | 'Candidate Evaluation Report'
    | 'Technical Feedback Report'
    | 'Evaluator Performance Report'
    | 'Evaluation Status Report'
    | 'Department-wise Report'
    | 'Market-wise Report'
    | 'Monthly Evaluation Report'
    | 'Freelancer Billing Report'
    | 'Audit Report';
  evaluationId?: string;
  candidateName?: string;
  department: string;
  market: MarketType | 'All';
  clientName: string;
  evaluatorName?: string;
  generatedBy: string;
  generatedAt: string;
  status: ReportJobStatus;
  version: number;
  fileSize: string;
  summaryMetrics: { label: string; value: string }[];
  notes: string;
}

export interface BillingLineItem {
  evaluationId: string;
  candidateName: string;
  completedDate: string;
  rate: number;
  eligible: boolean;
  discrepancyNote?: string;
}

export interface BillingRecord {
  id: string;
  evaluatorId: string;
  evaluatorName: string;
  market: MarketType;
  billingMonth: string; // e.g. '2026-11' or '2026-12'
  completedEvaluations: number;
  billableEvaluations: number;
  ratePerEvaluation: number;
  currency: CurrencyType;
  totalPayable: number;
  billingStatus: BillingStatus;
  paymentStatus: PaymentStatus;
  verifiedBy?: string;
  approvedBy?: string;
  paidAt?: string;
  discrepancyCount: number;
  lineItems: BillingLineItem[];
  auditNotes: string[];
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category:
    | 'Evaluation Request'
    | 'Assignment'
    | 'Reminder'
    | 'Rescheduled'
    | 'Feedback'
    | 'Approval'
    | 'Correction'
    | 'Report'
    | 'Billing';
  targetRoles: UserRole[];
  targetUserId?: string;
  relatedPath: string;
  relatedRecordId: string;
  createdAt: string;
  read: boolean;
  emailSimulatedStatus: 'Delivered' | 'Queued' | 'Skipped';
}

export interface AuditLogEntry {
  id: string;
  userName: string;
  userRole: UserRole;
  action: string;
  module:
    | 'Authentication'
    | 'Candidates'
    | 'Evaluations'
    | 'Scheduling'
    | 'Feedback'
    | 'Reports'
    | 'Billing'
    | 'User Management'
    | 'Settings & RBAC'
    | 'Masters';
  recordReference: string;
  previousValue: string;
  updatedValue: string;
  timestamp: string;
  ipAddress: string;
  details: string;
}

export interface RoleDefinition {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  portalRole: UserRole;
  defaultMarkets: MarketType[];
  mfaRequired: boolean;
  active: boolean;
  permissions: PermissionMatrixEntry[];
}

export type SkillCategory =
  | 'Backend'
  | 'Frontend'
  | 'Cloud & DevOps'
  | 'Data & AI'
  | 'Security & QA'
  | 'Architecture';

export interface SkillMasterItem {
  id: string;
  name: string;
  category: SkillCategory;
  proficiencyLevels: string[];
  active: boolean;
}

export interface RubricWeights {
  technicalSkills: number;
  problemSolving: number;
  communication: number;
  relevantExperience: number;
  technicalKnowledge: number;
}

export interface EvaluationRoundMaster {
  id: string;
  name: string;
  code: string;
  defaultDurationMins: number;
  passingScore: number;
  rubricWeights: RubricWeights;
  active: boolean;
}

export interface MarketBillingConfig {
  id: string;
  market: MarketType;
  currency: CurrencyType;
  defaultTimezone: string;
  standardRate: number;
  seniorRate: number;
  slaHours: number;
  billingCycleDay: number;
  active: boolean;
}

export interface SystemWorkflowConfig {
  organizationName: string;
  defaultTimezone: string;
  sessionTimeoutMins: number;
  emailNotifications: boolean;
  conflictLock: boolean;
  mfaEnforced: boolean;
  lockFeedbackOnApproval: boolean;
  autoReminderHours: number;
  reportRetryLimit: number;
  externalBridgePlatform: string;
}

export const WORKFLOW_STAGES = [
  'Candidate Created',
  'Evaluation Requested',
  'Request Reviewed',
  'Evaluator Assigned',
  'Evaluation Scheduled',
  'External Evaluation Conducted',
  'Feedback Submitted',
  'Feedback Reviewed',
  'Feedback Approved',
  'Report Generated',
  'Monthly Billing Generated',
  'Billing Verified',
  'Billing Approved',
] as const;

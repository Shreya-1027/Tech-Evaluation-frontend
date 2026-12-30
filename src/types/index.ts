export enum UserRole {
  MAIN_ADMIN = 'MAIN_ADMIN',
  RECRUITER = 'RECRUITER',
  EVALUATOR_ADMIN = 'EVALUATOR_ADMIN',
  EVALUATOR = 'EVALUATOR',
  FINANCE_AUDITOR = 'FINANCE_AUDITOR',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.MAIN_ADMIN]: 'Superadmin',
  [UserRole.RECRUITER]: 'Recruiter',
  [UserRole.EVALUATOR_ADMIN]: 'Technical Evaluator Admin',
  [UserRole.EVALUATOR]: 'Technical Evaluator',
  [UserRole.FINANCE_AUDITOR]: 'Finance & Billing Auditor',
};

export type MarketType = 'Domestic' | 'US' | 'UK';
export type MarketScopeType = MarketType | 'US/UK';
export type CurrencyType = 'INR' | 'USD' | 'GBP';
export type ShiftDayName = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
export interface ShiftDayTiming { enabled: boolean; start: string; end: string; type: 'Full Day' | 'Half Day' }
export interface ShiftBreakRecord { id: string; name: string; start: string; end: string; type: 'Lunch' | 'Tea' | 'Other'; days: ShiftDayName[] }
export interface ShiftMasterRecord {
  id: string;
  code: string;
  name: string;
  market: MarketType;
  timezone: string;
  active: boolean;
  days: Record<ShiftDayName, ShiftDayTiming>;
  breaks: ShiftBreakRecord[];
}

export type EvaluationStatus =
  | 'Draft'
  | 'Evaluation Requested'
  | 'Pending Assignment'
  | 'Assigned'
  | 'Scheduled'
  | 'Reschedule Requested'
  | 'Rescheduled'
  | 'Awaiting Feedback'
  | 'Feedback Submitted'
  | 'Under Review'
  | 'Correction Required'
  | 'Additional Information Requested'
  | 'Approved'
  | 'Report Generated'
  | 'Completed'
  | 'Forwarded to Recruiter'
  | 'Selected'
  | 'Rejected'
  | 'Cancelled';

export type RecommendationOption =
  | 'Recommended'
  | 'Recommended with Conditions'
  | 'Not Recommended';

export type ReportJobStatus = 'Queued' | 'Processing' | 'Completed' | 'Failed' | 'Draft' | 'Report Pending' | 'Feedback Submitted' | 'Under Review' | 'Correction Required' | 'Additional Information Requested' | 'Approved';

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
  roleDefinitionId?: string;
  roleCode?: string;
  roleName?: string;
  assignedDepartments: string[];
  assignedTeams: string[];
  assignedClients: string[];
  assignedMarkets: MarketType[];
  lastActive: string;
  mfaEnabled: boolean;
  permissions: PermissionMatrixEntry[];
  evaluatorId?: string | null;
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
  employmentType?: 'Full-Time' | 'Freelance' | string;
  workMode?: 'In-office' | 'Remote' | 'Hybrid' | string;
  payrollType?: EvaluatorPayrollType;
  monthlySalary?: number;
  clientRates?: Record<string, number>;
  rating: number;
  completedCount: number;
  availableToday: boolean;
  bio: string;
  timesheetAccess: TimesheetAccess;
  candidateSwitchPermission?: boolean;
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
  candidateTimezone?: string;
  candidateStatus?: 'Active' | 'Inactive';
  lastActivityDate?: string;
  inactiveSince?: string;
  jobId?: string;
  jobDatabaseId?: string;
  jobTitle?: string;
  jobLocation?: string;
  workingLocationType?: '' | 'On-site' | 'Remote' | 'Hybrid' | 'Work from Office' | 'Work from Home';
  jobShift?: '' | 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
  shiftStartTime?: string;
  shiftEndTime?: string;
  timeZone?: string;
  workingDays?: string;
  weeklyOff?: string;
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
  candidateDecision?: 'Selected' | 'Rejected' | string | null;
  rejectionRemarks?: string | null;
  createdDate: string;
  currentCompany: string;
  noticePeriod: string;
  location: string;
  summary: string;
  documents: CandidateDocument[];
}

export interface EvaluationRecord {
  id: string;
  candidateTimezone?: string;
  jobId?: string;
  jobDatabaseId?: string;
  jobTitle?: string;
  jobLocation?: string;
  workingLocationType?: '' | 'On-site' | 'Remote' | 'Hybrid' | 'Work from Office' | 'Work from Home';
  jobShift?: '' | 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
  shiftStartTime?: string;
  shiftEndTime?: string;
  timeZone?: string;
  workingDays?: string;
  weeklyOff?: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  subjectLine?: string;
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
  evaluatorAssigned?: boolean;
  requiredSkills: string[];
  status: EvaluationStatus;
  requestedAt: string;
  scheduledStart?: string; // ISO UTC
  scheduledEnd?: string;   // ISO UTC
  workLocation?: string;
  rescheduleHistory?: Array<{ previousStart?: string; newStart: string; reason: string; initiatedBy: string; initiatedAt: string }>;
  invitationStatus?: 'Queued' | 'Sent' | 'Failed';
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

export interface TechEvaluationProblemStatement {
  id: string;
  topic: string;
  question: string;
}

export interface TechEvaluationSheetImage {
  id: string;
  name: string;
  type: string;
  size: number;
  file: File;
}

export type TechEvaluationSheetStatus = 'Draft' | 'Submitted';

export interface SheetCorrectionRequest {
  status: 'Pending' | 'Approved' | 'Rejected';
  reason: string;
  requestedAt: string;
  requestedBy: string;
}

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
  submittedBy?: string;
  /** EVALUATOR = peer evaluator; ADMIN = Technical Evaluator Admin own My Evaluations submission */
  submissionSource?: 'EVALUATOR' | 'ADMIN' | string;
  finalRecommendation?: string;
  strengths?: string;
  areasOfImprovement?: string;
  additionalComments?: string;
  problemStatements?: TechEvaluationProblemStatement[];
  reportStatus?: string;
  reviewComments?: string;
  reviewedAt?: string;
  recruiterVisible?: boolean;
  correctionComments?: string;
  returnedBy?: string;
  returnedAt?: string;
  correctionRequest?: SheetCorrectionRequest;
  revisionCount?: number;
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
  reviewAction?: 'Approved' | 'Returned for Correction' | 'Additional Information Requested';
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
  status: 'Draft' | 'Feedback Submitted' | 'Under Review' | 'Correction Required' | 'Additional Information Requested' | 'Approved';
  currentVersion: number;
  versions: FeedbackVersion[];
  isLocked: boolean;
  updatedAt: string;
}

export interface ReportRecord {
  team?: string;
  id: string;
  title: string;
  reportType:
    | 'Candidate Evaluation Report'
    | 'Technical Feedback Report'
    | 'Evaluator Performance Report'
    | 'Evaluation Status Report'
    | 'Department-wise Report'
    | 'Team-wise Report'
    | 'Market-wise Report'
    | 'Monthly Evaluation Report'
    | 'Freelancer Billing Report'
    | 'Audit Report'
    | 'Client-wise Evaluation Report'
    | 'Slot-wise Interview Report'
    | 'Interview Completion Report'
    | 'Evaluator Allocation and Utilization Report'
    | 'Team-wise Evaluation Report'
    | 'Approved Evaluation Report'
    | 'Pending Approval Report';
  evaluationId?: string;
  candidateName?: string;
  candidateId?: string;
  submittedBy?: string;
  employeeId?: string;
  employmentType?: 'Full-Time' | 'Freelance' | string;
  department: string;
  market: MarketScopeType | 'All';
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
  clientName?: string;
  completedDate: string;
  rate: number;
  eligible: boolean;
  status?: 'Submitted' | 'Approved' | 'Excluded';
  discrepancyNote?: string;
}

export interface BillingRecord {
  id: string;
  evaluatorId: string;
  evaluatorName: string;
  clientName?: string;
  employmentType?: 'Full-Time' | 'Freelance' | string;
  workMode?: 'In-office' | 'Remote' | 'Hybrid' | string;
  payrollType?: 'Per Evaluation' | 'Monthly Fixed' | 'Hybrid';
  monthlySalary?: number;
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

export type ExpertiseLevel = 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert';
export type EvaluatorAvailabilityStatus = 'Available' | 'Unavailable' | 'Busy';
export type MeetingPlatformType = string;

export interface EvaluatorSkillsetDto {
  id: string;
  evaluatorId: string;
  skillName: string;
  category: string;
  experienceYears: number;
  expertiseLevel: ExpertiseLevel;
  isPrimary: boolean;
  preferenceRank: number;
}

export interface WeeklyAvailabilityDto {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  timezone: string;
}

export interface AvailabilitySlotDto {
  id: string;
  evaluatorId: string;
  title: string;
  slotType: 'available' | 'unavailable' | 'leave' | 'holiday' | 'booked';
  start: string;
  end: string;
  recurring: 'none' | 'weekly';
  timezone: string;
  evaluationId?: string;
  reason?: string;
}

export interface RecruiterAvailabilityDto {
  label: string;
  selectionRef: string | null;
  date: string;
  startTime: string;
  endTime: string;
  start: string;
  end: string;
  status: 'Available' | 'Busy' | 'Break' | 'Leave';
  timezone: string;
  displayTimezone: string;
}

export interface ShiftBreakTimeDto {
  id: string;
  label: string;
  name?: string;
  startTime: string;
  endTime: string;
  type?: 'Lunch' | 'Tea' | 'Other';
  days?: string[];
}

export interface WorkingShiftDto {
  id: string;
  code?: string;
  name: string;
  market?: MarketType;
  startTime: string;
  endTime: string;
  workingDays: string[];
  dayTimings?: Record<ShiftDayName, ShiftDayTiming>;
  breakTimes: ShiftBreakTimeDto[];
  timezone: string;
  active?: boolean;
}

export type EvaluatorPayrollType = 'Per Evaluation' | 'Monthly Fixed' | 'Hybrid';

export interface EvaluatorProfileDto {
  id: string;
  createdAt?: string;
  userId: string;
  active: boolean;
  accountPending?: boolean;
  employeeId: string;
  name: string;
  email: string;
  contactNumber: string;
  department: string;
  team: string;
  market: MarketType;
  employmentType: string;
  workingShift: string;
  candidateSwitchPermission?: boolean;
  highestQualification: string;
  specialization: string;
  certifications: string[];
  maxInterviewsPerDay: number;
  profileStatus: 'Active' | 'Inactive';
  timezone: string;
  overallExperienceYears: number;
  relevantExperienceYears: number;
  expertiseLevel: ExpertiseLevel;
  workingDays: string[];
  workingHoursStart: string;
  workingHoursEnd: string;
  shiftId?: string | null;
  shiftCode?: string;
  shiftName: string;
  dayTimings?: Record<ShiftDayName, ShiftDayTiming>;
  breakTimes: ShiftBreakTimeDto[];
  availabilityStatus: EvaluatorAvailabilityStatus;
  maxWeeklyLoad: number;
  currentLoad: number;
  payrollType: EvaluatorPayrollType;
  monthlySalary: number;
  ratePerEvaluation: number;
  currency: CurrencyType;
  rating: number;
  completedCount: number;
  bio: string;
  timesheetAccess: TimesheetAccess;
  skillsets: EvaluatorSkillsetDto[];
  weeklyAvailability: WeeklyAvailabilityDto[];
  slots: AvailabilitySlotDto[];
}

export interface JobRecord {
  id: string;
  jobId: string;
  jobTitle: string;
  clientId: string;
  clientName: string;
  jobDescriptionFileName: string;
  jobDescriptionBase64?: string;
  jobDescriptionText?: string;
  jobLocation: string;
  workingLocationType: '' | 'On-site' | 'Remote' | 'Hybrid' | 'Work from Office' | 'Work from Home';
  officeLocationName: string;
  jobShift: '' | 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
  shiftStartTime: string;
  shiftEndTime: string;
  timeZone: string;
  workingDays: string;
  weeklyOff: string;
  extractedFields?: Record<string, 'extracted' | 'manual'>;
  experience?: string;
  employmentType?: string;
  requiredSkills?: string;
  vacancies?: number;
  jobNotes?: string;
  status: 'Active' | 'Inactive';
  disclosed: boolean;
  recruiterId: string;
  recruiterName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateJobSubmission {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  clientName: string;
  recruiterName: string;
  submittedAt: string;
  status: string;
}

export interface CandidateReactivationRequest {
  id: string;
  candidateId: string;
  jobId: string;
  jobTitle: string;
  clientName: string;
  requestingRecruiter: string;
  reason: string;
  status: 'Pending Approval' | 'Approved' | 'Rejected';
  requestedAt: string;
  decisionAt?: string;
  decisionBy?: string;
  rejectionReason?: string;
}

export interface CandidateDto {
  id: string;
  candidateTimezone?: string;
  candidateStatus?: 'Active' | 'Inactive';
  lastActivityDate?: string;
  inactiveSince?: string;
  jobId?: string;
  jobDatabaseId?: string;
  jobTitle?: string;
  jobLocation?: string;
  workingLocationType?: '' | 'On-site' | 'Remote' | 'Hybrid' | 'Work from Office' | 'Work from Home';
  jobDescriptionFileName?: string;
  jobShift?: '' | 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
  shiftStartTime?: string;
  shiftEndTime?: string;
  timeZone?: string;
  workingDays?: string;
  weeklyOff?: string;
  name: string;
  email: string;
  phone: string;
  appliedPosition: string;
  clientId: string;
  clientName: string;
  department: string;
  team: string;
  market: MarketType;
  requiredExperienceYears: number;
  interviewDurationMins: number;
  preferredDate: string;
  preferredTime: string;
  jobDescription: string;
  resumeName: string;
  resumeUrl?: string;
  resumeText: string;
  hasResumeFile: boolean;
  recruiterName: string;
  evaluationStatus: string;
  currentCompany: string;
  noticePeriod: string;
  location: string;
  summary: string;
  createdDate: string;
  interviewId: string | null;
  assignedEvaluatorId: string | null;
  assignedEvaluatorName: string | null;
  scheduledStart: string | null;
  meetingPlatform: MeetingPlatformType | null;
  primarySkills: string[];
  secondarySkills: string[];
  requiredSkillsets: Array<{ skillName: string; isPrimary: boolean; minExperienceYears: number }>;
  submissionHeld?: boolean;
  holdReason?: string;
  heldByName?: string;
  heldAt?: string;
  holdHistory?: Array<{ id: string; action: 'Held' | 'Released'; reason: string; performedByName: string; performedAt: string }>;
}

export interface EvaluatorRecommendationDto {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  department: string;
  timezone: string;
  availabilityStatus: EvaluatorAvailabilityStatus;
  /** Present when matching engine returns profile-level experience. */
  overallExperienceYears?: number;
  /** Present when matching engine returns profile-level expertise. */
  expertiseLevel?: string;
  totalScore: number;
  skillMatchScore: number;
  experienceScore: number;
  preferenceScore: number;
  availabilityScore: number;
  matchedSkills: Array<{
    skillName: string;
    isPrimary: boolean;
    evaluatorExperienceYears: number;
    expertiseLevel: string;
    preferenceRank: number;
  }>;
  missingSkills: string[];
  nextAvailableSlot: string | null;
  reason: string;
  isEligible: boolean;
  disqualifierReason: string | null;
}

export interface InterviewDto {
  id: string;
  candidateTimezone?: string;
  jobId?: string;
  jobDatabaseId?: string;
  jobTitle?: string;
  jobLocation?: string;
  workingLocationType?: '' | 'On-site' | 'Remote' | 'Hybrid' | 'Work from Office' | 'Work from Home';
  jobShift?: '' | 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
  shiftStartTime?: string;
  shiftEndTime?: string;
  timeZone?: string;
  workingDays?: string;
  weeklyOff?: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  resumeName: string;
  resumeUrl: string | null;
  resumeText: string;
  jobDescription: string;
  department: string;
  market: MarketType;
  evaluatorId: string | null;
  evaluatorAssigned?: boolean;
  preferredEvaluatorId?: string | null;
  preferredStart?: string | null;
  preferredEnd?: string | null;
  rescheduleRequestedStart?: string | null;
  rescheduleRequestedEnd?: string | null;
  rescheduleRequestedTimezone?: string | null;
  evaluatorName: string | null;
  evaluatorEmployeeId: string | null;
  clientId: string;
  clientName: string;
  clientIndustry: string;
  appliedPosition: string;
  requiredSkills: string[];
  requiredExperienceYears: number;
  durationMins: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  bufferMins: number;
  bufferEnd: string | null;
  timezone: string;
  meetingPlatform: MeetingPlatformType | null;
  meetingLink: string | null;
  recruiterInviteLink?: string | null;
  inviteSentBy?: string | null;
  inviteForwardedBy?: string | null;
  inviteForwardedAt?: string | null;
  swapRequest?: {
    id: string;
    reason: string;
    status: string;
    adminNotes?: string | null;
    resolvedBy?: string | null;
    resolvedAt?: string | null;
    createdAt: string;
  } | null;
  meetingProviderStatus: string | null;
  meetingErrorMessage: string | null;
  meetingManualFallback: boolean;
  status: string;
  instructions: string;
  notes: string;
  cancellationReason: string | null;
  priority: 'Standard' | 'Priority' | 'Urgent';
  workflowStepIndex: number;
  requestedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  completionOutcome?: 'Completed Successfully' | 'Incomplete' | string | null;
  candidateDecision?: 'Selected' | 'Rejected' | string | null;
  incompleteReason?: string | null;
  /** TE Admin My Evaluations — mandatory remarks when candidate is Rejected. */
  rejectionRemarks?: string | null;
  rejectionRemarksSubmittedAt?: string | null;
  rejectionRemarksSubmittedBy?: string | null;
  transcriptId: string | null;
  transcriptStatus: string | null;
  /** Admin Technical Evaluation Sheet status (independent of interview completion). */
  adminEvaluationStatus?: 'Pending' | 'Draft' | 'Submitted' | string;
  /** Admin Evaluator Feedback Form status (independent of interview completion). */
  adminFeedbackStatus?: 'Pending' | 'Draft' | 'Submitted' | string;
  /** TE Admin submitted Review Sheet (legacy feedback form that is not a remark). */
  adminReviewSheetSubmitted?: boolean;
  adminReviewSheetSubmittedAt?: string | null;
  /** TE Admin only — true after Send to Evaluation Review & Approval. */
  adminSentToReview?: boolean;
  adminSentToReviewAt?: string | null;
  /** TE Admin My Evaluations — Selected sheet or Rejected remarks forwarded to Recruiter. */
  adminForwardedToRecruiter?: boolean;
  adminForwardedToRecruiterAt?: string | null;
  adminForwardedToRecruiterBy?: string | null;
  adminEvaluationSheetId?: string | null;
  adminEvaluationSubmittedAt?: string | null;
  adminEvaluationSubmittedBy?: string | null;
  adminFeedbackId?: string | null;
  adminFeedbackSubmittedAt?: string | null;
  adminFeedbackSubmittedBy?: string | null;
  adminFeedbackVersion?: number | null;
  /** True when TE Admin assigned this interview as a Re-Evaluation. */
  reevaluation?: boolean;
  reevaluationReason?: string | null;
  recheckId?: string | null;
  originalEvaluationId?: string | null;
}

export interface EvaluatorCurrentAssignmentDto {
  interviewId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail: string;
  clientId: string;
  clientName: string;
  appliedPosition: string;
  evaluatorId: string;
  evaluatorName: string;
  evaluatorEmployeeId: string;
  interviewStatus: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  requestedAt: string;
  assignedAt: string;
  assignedByUserId: string | null;
  assignedByName: string;
}

export interface EvaluatorAssignmentHistoryDto {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientId: string;
  clientName: string;
  appliedPosition: string;
  evaluatorId: string | null;
  evaluatorName: string | null;
  previousEvaluatorId: string | null;
  previousEvaluatorName: string | null;
  newEvaluatorId: string | null;
  newEvaluatorName: string | null;
  action: 'Assigned' | 'Reassigned' | 'Updated' | 'Cancelled';
  previousStatus: string;
  updatedStatus: string;
  assignedAt: string;
  changedByUserId: string | null;
  changedByName: string;
  reason: string;
  isCurrent: boolean;
}

export interface TranscriptQuestionDto {
  id: string;
  transcriptId: string;
  parentQuestionId: string | null;
  questionNumber: string;
  displayOrder: number;
  questionText: string;
  questionTimestamp: string;
  speakerName: string;
  status: 'Answered' | 'Unanswered' | 'Partial' | 'Clarification';
  originalText: string;
  isEdited: boolean;
  answer: {
    id: string;
    answerText: string;
    answerStartTimestamp: string;
    answerEndTimestamp: string;
    answerDurationSecs: number;
    speakerName: string;
    originalText: string;
    isEdited: boolean;
  } | null;
}

export interface TranscriptBundleDto {
  id: string;
  interview_id: string;
  candidate_id: string;
  evaluator_id: string | null;
  provider: string;
  status: 'Pending' | 'In Progress' | 'Draft Review' | 'Finalized' | 'Failed';
  consentObtained: boolean;
  consent_timestamp: string | null;
  summary_notes: string;
  created_at: string;
  updated_at: string;
  finalized_at: string | null;
  applied_position: string;
  scheduled_start: string | null;
  duration_mins: number;
  interview_status: string;
  meeting_platform: MeetingPlatformType | null;
  candidate_name: string;
  client_name: string;
  evaluator_name: string | null;
  evaluator_employee_id: string | null;
  rawUtterances: Array<{
    speakerRole: 'evaluator' | 'candidate';
    speakerName: string;
    text: string;
    startTime: string;
    endTime: string;
  }>;
  editHistory: Array<{
    target: string;
    questionId: string;
    questionNumber: string;
    previousText: string;
    newText: string;
    editedBy: string;
    editedAt: string;
  }>;
  questions: TranscriptQuestionDto[];
  recordings?: Array<{ id: string; durationSeconds?: number; type?: string; mimeType?: string; url?: string }>;
}

export interface CalendarEventDto {
  id: string;
  interviewId: string | null;
  evaluatorId: string;
  evaluatorName: string;
  evaluatorAvailabilityStatus: string;
  evaluatorTimezone: string;
  clientId: string | null;
  clientName: string;
  candidateId?: string | null;
  candidateName: string | null;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  appliedPosition: string | null;
  durationMins: number | null;
  requiredSkills: string[];
  jobDescription?: string;
  resumeName?: string;
  resumeText?: string;
  instructions?: string;
  title: string;
  eventType: 'interview' | 'buffer' | 'break' | 'available' | 'unavailable' | 'leave' | 'holiday';
  start: string;
  end: string;
  status: string;
  meetingPlatform: MeetingPlatformType | null;
  meetingLink: string | null;
  recruiterInviteLink?: string | null;
  inviteSentBy?: string | null;
  inviteForwardedBy?: string | null;
  completionOutcome?: string | null;
  candidateDecision?: string | null;
  incompleteReason?: string | null;
  swapRequest?: {
    id: string;
    reason: string;
    status: string;
    createdAt: string;
  } | null;
}

export interface SchedulingConfigDto {
  bufferMinutes: number;
  defaultInterviewDurationMins: number;
  skillWeight: number;
  experienceWeight: number;
  preferenceWeight: number;
  availabilityWeight: number;
  defaultMeetingPlatform: MeetingPlatformType;
  sttProvider: string;
  requireRecordingConsent: boolean;
  conflictLock: boolean;
  autoReminderHours: number;
}

export interface ClientDto {
  id: string;
  name: string;
  market: MarketType;
  industry: string;
  accountManager: string;
  contactEmail: string;
  active: boolean;
  activeRoles: number;
  candidateCount?: number;
  interviewCount?: number;
  displayColor?: string;
}

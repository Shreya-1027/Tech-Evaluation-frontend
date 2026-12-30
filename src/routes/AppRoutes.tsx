import { routePermissions, canAccessRoute, type Requirement } from './routePermissions';
import React from 'react';
import { Box, CircularProgress } from '@mui/material';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { SessionExpiredPage, UnauthorizedPage } from '../pages/auth/AuthUtilityPages';
import { RoleDashboardRouter } from '../pages/dashboards/RoleDashboardRouter';
import { CandidatesPage } from '../pages/candidates/CandidatesPage';
import { JobsPage } from '../pages/JobsPage';
import { CandidateProfilePage } from '../pages/candidates/CandidateProfilePage';
import { RecruiterCandidateProfilePage } from '../pages/candidates/RecruiterCandidateProfilePage';
import { EvaluatorsPage } from '../pages/evaluators/EvaluatorsPage';
import { EvaluatorAvailabilityPage } from '../pages/evaluators/EvaluatorAvailabilityPage';
import { EvaluationRequestsPage } from '../pages/evaluations/EvaluationRequestsPage';
import { AssignmentManagementPage } from '../pages/evaluations/AssignmentManagementPage';
import { EvaluatorMatchingPage } from '../pages/evaluations/EvaluatorMatchingPage';
import { SchedulingCalendarPage } from '../pages/evaluations/SchedulingCalendarPage';
import { InterviewWorkspacePage } from '../pages/evaluations/InterviewWorkspacePage';
import { TranscriptsPage } from '../pages/evaluations/TranscriptsPage';
import { FeedbackSubmitPage } from '../pages/feedback/FeedbackSubmitPage';
import { FeedbackReviewPage } from '../pages/feedback/FeedbackReviewPage';
import { ReevaluationDetailsPage } from '../pages/feedback/ReevaluationDetailsPage';
import { ReevaluationReviewPage } from '../pages/feedback/ReevaluationReviewPage';
import { TechEvaluationSheetPage } from '../pages/evaluations/TechEvaluationSheetPage';
import { EvaluatorHistoryPage } from '../pages/evaluations/EvaluatorHistoryPage';
import { BillingManagementPage } from '../pages/billing/BillingManagementPage';
import { ReportsPage } from '../pages/reports/ReportsPage';
import { UserManagementPage } from '../pages/admin/UserManagementPage';
import { AuditLogsPage } from '../pages/admin/AuditLogsPage';
import { SettingsPage } from '../pages/admin/SettingsPage';
import { NotificationsPage } from '../pages/admin/NotificationsPage';
import { ClientsManagementPage } from '../pages/admin/ClientsManagementPage';
import { ProfilePage } from '../pages/ProfilePage';
import { AppearancePage } from '../pages/AppearancePage';
import { HelpSupportPage } from '../pages/HelpSupportPage';

const AvailabilityOrCalendarRedirect: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR) {
    return <Navigate to="/calendar" replace />;
  }
  return <EvaluatorAvailabilityPage />;
};

const AdminWorkflowRedirect: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR_ADMIN) {
    return <Navigate to="/candidates" replace />;
  }
  return <AssignmentManagementPage />;
};

const MatchingOrEvaluationRequestRedirect: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR_ADMIN) {
    return <Navigate to="/candidates" replace />;
  }
  return <EvaluatorMatchingPage />;
};

const TechEvaluationSheetRoute: React.FC = () => {
  // Technical Evaluation Admin keeps sheet access (admin blank / shared review flows).
  // Other roles unchanged vs baseline.
  return <TechEvaluationSheetPage />;
};

const InterviewWorkspaceRoute: React.FC = () => {
  // Technical Evaluation Admin keeps /interviews (EvaluatorInterviewsView).
  // Baseline redirected Admin to /matching — that would sacrifice Admin interview UX.
  return <InterviewWorkspacePage />;
};

const CandidateProfileViewRoute: React.FC = () => {
  const { isAuthenticated, currentUser, sessionExpired, isInitializing, hasPermission } = useAuth();

  if (isInitializing) {
    return (
      <Box sx={{ minHeight: '40vh', display: 'grid', placeItems: 'center' }} role="status" aria-label="Restoring session">
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (sessionExpired) {
    return <Navigate to="/session-expired" replace />;
  }
  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  // TE Admin opens this from Candidates "View" — view-only; Edit stays gated in-page.
  if (currentUser.role === UserRole.EVALUATOR_ADMIN) {
    return <RecruiterCandidateProfilePage />;
  }

  if (!canAccessRoute(routePermissions['/candidates/:id/profile'] ?? [], hasPermission)) {
    return <UnauthorizedPage />;
  }

  return <RecruiterCandidateProfilePage />;
};

const ProtectedRoute: React.FC<{
  allowedRoles?: UserRole[];
  requiredPermissions?: Requirement[];
  children: React.ReactNode;
}> = ({ allowedRoles, requiredPermissions, children }) => {
  const { isAuthenticated, currentUser, sessionExpired, isInitializing, hasPermission } = useAuth();

  if (isInitializing) {
    return (
      <Box sx={{ minHeight: '40vh', display: 'grid', placeItems: 'center' }} role="status" aria-label="Restoring session">
        <CircularProgress size={28} />
      </Box>
    );
  }
  if (sessionExpired) {
    return <Navigate to="/session-expired" replace />;
  }
  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <UnauthorizedPage />;
  }
  if (requiredPermissions && !canAccessRoute(requiredPermissions, hasPermission)) {
    return <UnauthorizedPage />;
  }
  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  const { isAuthenticated, currentUser } = useAuth();
  const homeRoute = currentUser?.role === UserRole.FINANCE_AUDITOR ? '/billing' : '/dashboard';

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to={homeRoute} replace /> : <LoginPage />}
      />
      <Route path="/session-expired" element={<SessionExpiredPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to={homeRoute} replace />} />
        <Route path="dashboard" element={<RoleDashboardRouter />} />

        {/* Candidates */}
        <Route
          path="candidates"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/candidates']}>
              <CandidatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="jobs"
          element={
            <ProtectedRoute allowedRoles={[UserRole.RECRUITER]}>
              <JobsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="candidates/:id"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/candidates/:id']}>
              <CandidateProfilePage />
            </ProtectedRoute>
          }
        />
        <Route path="candidates/:id/profile" element={<CandidateProfileViewRoute />} />

        {/* Evaluators, Skillsets & Availability */}
        <Route
          path="evaluators"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/evaluators']}>
              <EvaluatorsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="skillsets"
          element={<Navigate to="/evaluators" replace />}
        />
        <Route
          path="my-skillsets"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]} requiredPermissions={routePermissions['/my-skillsets']}>
              <Navigate to="/profile" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="availability"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/availability']}>
              <AvailabilityOrCalendarRedirect />
            </ProtectedRoute>
          }
        />

        {/* Matching, Assignments, Interviews, Transcripts & Calendar */}
        <Route
          path="matching"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/matching']}>
              <MatchingOrEvaluationRequestRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="evaluation-requests"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/evaluation-requests']}>
              <EvaluationRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="assignments"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/assignments']}>
              <AdminWorkflowRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="interviews"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/interviews']}>
              <InterviewWorkspaceRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="my-evaluations"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]} requiredPermissions={routePermissions['/my-evaluations']}>
              <InterviewWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="transcripts"
          element={
            <ProtectedRoute
              allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.RECRUITER]}
              requiredPermissions={routePermissions['/transcripts']}
            >
              <TranscriptsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="calendar"
          element={
            <ProtectedRoute
              allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR]}
              requiredPermissions={routePermissions['/calendar']}
            >
              <SchedulingCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Clients */}
        <Route
          path="clients"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/clients']}>
              <ClientsManagementPage />
            </ProtectedRoute>
          }
        />

        {/* Existing Evaluation Sheet / Feedback routes preserved */}
        <Route
          path="submit-feedback"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR_ADMIN]} requiredPermissions={routePermissions['/submit-feedback']}>
              <FeedbackSubmitPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="feedback-review"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/feedback-review']}>
              <FeedbackReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="feedback-review/re-evaluation/:recheckId"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR_ADMIN]} requiredPermissions={routePermissions['/feedback-review']}>
              <ReevaluationDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="feedback-review/re-evaluation/:recheckId/review"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR_ADMIN]} requiredPermissions={routePermissions['/feedback-review']}>
              <ReevaluationReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="approvals"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/approvals']}>
              <FeedbackReviewPage approvalsOnly />
            </ProtectedRoute>
          }
        />
        <Route
          path="tech-evaluation-sheet"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/tech-evaluation-sheet']}>
              <TechEvaluationSheetRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="evaluation-history"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]} requiredPermissions={routePermissions['/evaluation-history']}>
              <EvaluatorHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/reports']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />

        {/* Billing (existing) */}
        <Route
          path="billing"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/billing']}>
              <BillingManagementPage initialTab="all" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/monthly"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/billing/monthly']}>
              <BillingManagementPage initialTab="monthly" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/verification"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/billing/verification']}>
              <BillingManagementPage initialTab="verification" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/payments"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/billing/payments']}>
              <BillingManagementPage initialTab="payments" />
            </ProtectedRoute>
          }
        />

        {/* Admin & System */}
        <Route
          path="users"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/users']}>
              <UserManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/audit-logs']}>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute requiredPermissions={routePermissions['/settings']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="appearance" element={<AppearancePage />} />
        <Route
          path="help-support"
          element={
            <ProtectedRoute allowedRoles={[
              UserRole.MAIN_ADMIN,
              UserRole.RECRUITER,
              UserRole.EVALUATOR_ADMIN,
              UserRole.EVALUATOR,
              UserRole.FINANCE_AUDITOR,
            ]}>
              <HelpSupportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="notifications"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR, UserRole.FINANCE_AUDITOR]}>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route path="unauthorized" element={<UnauthorizedPage />} />
      </Route>

      <Route path="*" element={<Navigate to={homeRoute} replace />} />
    </Routes>
  );
};

import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { SessionExpiredPage, UnauthorizedPage } from '../pages/auth/AuthUtilityPages';
import { RoleDashboardRouter } from '../pages/dashboards/RoleDashboardRouter';
import { CandidatesPage } from '../pages/candidates/CandidatesPage';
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
    return <Navigate to="/matching" replace />;
  }
  return <AssignmentManagementPage />;
};

const TechEvaluationSheetRoute: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR_ADMIN) {
    return <Navigate to="/feedback-review" replace />;
  }
  return <TechEvaluationSheetPage />;
};

const InterviewWorkspaceRoute: React.FC = () => {
  const { currentUser } = useAuth();
  if (currentUser?.role === UserRole.EVALUATOR_ADMIN) {
    return <Navigate to="/matching" replace />;
  }
  return <InterviewWorkspacePage />;
};

const ProtectedRoute: React.FC<{
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { isAuthenticated, currentUser, sessionExpired } = useAuth();

  if (sessionExpired) {
    return <Navigate to="/session-expired" replace />;
  }
  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <UnauthorizedPage />;
  }
  return <>{children}</>;
};

export const AppRoutes: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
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
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<RoleDashboardRouter />} />

        {/* Candidates */}
        <Route
          path="candidates"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN]}>
              <CandidatesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="candidates/:id"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR]}>
              <CandidateProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="candidates/:id/profile"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN]}>
              <RecruiterCandidateProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Evaluators, Skillsets & Availability */}
        <Route
          path="evaluators"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN]}>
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
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]}>
              <Navigate to="/profile" replace />
            </ProtectedRoute>
          }
        />
        <Route
          path="availability"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR]}>
              <AvailabilityOrCalendarRedirect />
            </ProtectedRoute>
          }
        />

        {/* Matching, Assignments, Interviews, Transcripts & Calendar */}
        <Route
          path="matching"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN]}>
              <EvaluatorMatchingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="evaluation-requests"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN]}>
              <EvaluationRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="assignments"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN]}>
              <AdminWorkflowRedirect />
            </ProtectedRoute>
          }
        />
        <Route
          path="interviews"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN]}>
              <InterviewWorkspaceRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="my-evaluations"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]}>
              <InterviewWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="transcripts"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR]}>
              <TranscriptsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="calendar"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN, UserRole.EVALUATOR]}>
              <SchedulingCalendarPage />
            </ProtectedRoute>
          }
        />

        {/* Clients */}
        <Route
          path="clients"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN]}>
              <ClientsManagementPage />
            </ProtectedRoute>
          }
        />

        {/* Existing Evaluation Sheet / Feedback / Reports routes preserved */}
        <Route
          path="submit-feedback"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]}>
              <FeedbackSubmitPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="feedback-review"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR_ADMIN]}>
              <FeedbackReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="approvals"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR_ADMIN]}>
              <FeedbackReviewPage approvalsOnly />
            </ProtectedRoute>
          }
        />
        <Route
          path="tech-evaluation-sheet"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN, UserRole.RECRUITER]}>
              <TechEvaluationSheetRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="evaluation-history"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]}>
              <EvaluatorHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="evaluation-history"
          element={
            <ProtectedRoute allowedRoles={[UserRole.EVALUATOR]}>
              <EvaluatorHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute allowedRoles={[UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN, UserRole.FINANCE_AUDITOR]}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />

        {/* Billing (existing) */}
        <Route
          path="billing"
          element={
            <ProtectedRoute allowedRoles={[UserRole.FINANCE_AUDITOR]}>
              <BillingManagementPage initialTab="all" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/monthly"
          element={
            <ProtectedRoute allowedRoles={[UserRole.FINANCE_AUDITOR]}>
              <BillingManagementPage initialTab="monthly" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/verification"
          element={
            <ProtectedRoute allowedRoles={[UserRole.FINANCE_AUDITOR]}>
              <BillingManagementPage initialTab="verification" />
            </ProtectedRoute>
          }
        />
        <Route
          path="billing/payments"
          element={
            <ProtectedRoute allowedRoles={[UserRole.FINANCE_AUDITOR]}>
              <BillingManagementPage initialTab="payments" />
            </ProtectedRoute>
          }
        />

        {/* Admin & System */}
        <Route
          path="users"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN]}>
              <UserManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN, UserRole.FINANCE_AUDITOR]}>
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="settings"
          element={
            <ProtectedRoute allowedRoles={[UserRole.MAIN_ADMIN]}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="appearance" element={<AppearancePage />} />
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

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
};

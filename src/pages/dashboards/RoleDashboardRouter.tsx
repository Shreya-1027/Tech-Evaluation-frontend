import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { MainAdminDashboard } from './MainAdminDashboard';
import { RecruiterDashboard } from './RecruiterDashboard';
import { EvaluatorAdminDashboard } from './EvaluatorAdminDashboard';
import { EvaluatorDashboard } from './EvaluatorDashboard';
import { FinanceDashboard } from './FinanceDashboard';

export const RoleDashboardRouter: React.FC = () => {
  const { currentUser } = useAuth();
  if (!currentUser) return null;

  switch (currentUser.role) {
    case UserRole.MAIN_ADMIN:
      return <MainAdminDashboard />;
    case UserRole.RECRUITER:
      return <RecruiterDashboard />;
    case UserRole.EVALUATOR_ADMIN:
      return <EvaluatorAdminDashboard />;
    case UserRole.EVALUATOR:
      return <EvaluatorDashboard />;
    case UserRole.FINANCE_AUDITOR:
      return <FinanceDashboard />;
  }
};

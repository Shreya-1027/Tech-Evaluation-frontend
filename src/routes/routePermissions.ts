export type Requirement = { module: string; requiresView?: boolean; action?: 'view' | 'create' | 'edit' | 'approve' | 'exportData' };

export const routePermissions: Record<string, Requirement[]> = {
  '/candidates': [{ module: 'Candidates' }],
  '/jobs': [{ module: 'Candidates', action: 'create' }],
  '/candidates/:id': [{ module: 'Candidates' }],
  // View access is enough: RecruiterCandidateProfilePage already gates Edit for EVALUATOR_ADMIN.
  '/candidates/:id/profile': [{ module: 'Candidates' }],
  '/evaluators': [{ module: 'Evaluations', action: 'edit', requiresView: true }],
  '/my-skillsets': [{ module: 'Evaluations' }],
  '/availability': [{ module: 'Scheduling' }],
  '/matching': [{ module: 'Scheduling', action: 'approve' }],
  '/evaluation-requests': [{ module: 'Evaluations', action: 'create' }],
  '/assignments': [{ module: 'Scheduling', action: 'approve' }],
  '/interviews': [{ module: 'Scheduling', action: 'approve' }],
  '/my-evaluations': [{ module: 'Feedback', action: 'create' }],
  '/transcripts': [ { module: 'Feedback', action: 'create' }, { module: 'Scheduling', action: 'approve' }],
  '/calendar': [{ module: 'Scheduling' }],
  '/clients': [{ module: 'Settings & Masters', action: 'create' }],
  '/submit-feedback': [{ module: 'Feedback', action: 'create' }],
  '/feedback-review': [{ module: 'Feedback', action: 'approve' }],
  '/approvals': [{ module: 'Feedback', action: 'approve' }],
  '/tech-evaluation-sheet': [ { module: 'Feedback', action: 'view' }, { module: 'Feedback', action: 'approve' }],
  '/evaluation-history': [{ module: 'Feedback' }],
  '/reports': [{ module: 'Reports' }],
  '/billing': [{ module: 'Billing' }],
  '/billing/monthly': [{ module: 'Billing' }],
  '/billing/verification': [{ module: 'Billing' }],
  '/billing/payments': [{ module: 'Billing' }],
  '/users': [{ module: 'User Management' }],
  '/audit-logs': [ { module: 'Settings & Masters' }, { module: 'Evaluations' }, { module: 'Billing' }],
  '/settings': [{ module: 'Settings & Masters', action: 'edit' }, { module: 'User Management' }],
};

export function canAccessRoute(
  requirements: Requirement[],
  hasPermission: (module: string, action?: Requirement['action']) => boolean,
) {
  return requirements.some(({ module, action, requiresView }) =>
    hasPermission(module, action) && (!requiresView || hasPermission(module, 'view')));
}

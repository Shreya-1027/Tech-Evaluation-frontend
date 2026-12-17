import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

/**
 * Reloads Technical Evaluator Admin page data whenever the shared account mock store changes.
 * Other roles are unaffected — the listener only runs for EVALUATOR_ADMIN.
 * Also refreshes when another browser tab updates the same account's localStorage.
 */
export function useTeAdminAccountSync(reload: () => void, enabled = true): void {
  const { currentUser } = useAuth();
  const isTeAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!isTeAdmin || !enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      // Debounce burst mutations (assign updates interview + candidate together).
      timer = setTimeout(() => {
        reloadRef.current();
      }, 80);
    };

    const onAccountDataChanged = () => scheduleReload();
    const onSharedWorkflow = () => scheduleReload();
    const onStorage = (event: StorageEvent) => {
      if (!event.key) return;
      if (
        event.key.startsWith('sylvaeval_account_api_v1_')
        || event.key === 'sylvaeval_shared_workflow_v1'
      ) {
        scheduleReload();
      }
    };

    window.addEventListener('sylvaeval:account-data-changed', onAccountDataChanged);
    window.addEventListener('sylvaeval:shared-workflow-changed', onSharedWorkflow);
    window.addEventListener('storage', onStorage);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('sylvaeval:account-data-changed', onAccountDataChanged);
      window.removeEventListener('sylvaeval:shared-workflow-changed', onSharedWorkflow);
      window.removeEventListener('storage', onStorage);
    };
  }, [enabled, isTeAdmin]);
}

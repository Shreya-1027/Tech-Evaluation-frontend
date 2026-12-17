import { useEffect, useRef } from 'react';

/**
 * Reloads page data whenever the cross-role shared workflow store changes
 * (Evaluator / TE Admin / Recruiter submissions, returns, forwards, rechecks).
 */
export function useSharedWorkflowSync(reload: () => void, enabled = true): void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleReload = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        reloadRef.current();
      }, 80);
    };

    const onShared = () => scheduleReload();
    const onAccount = () => scheduleReload();
    const onStorage = (event: StorageEvent) => {
      if (!event.key) return;
      if (
        event.key === 'sylvaeval_shared_workflow_v1'
        || event.key.startsWith('sylvaeval_account_api_v1_')
      ) {
        scheduleReload();
      }
    };

    window.addEventListener('sylvaeval:shared-workflow-changed', onShared);
    window.addEventListener('sylvaeval:account-data-changed', onAccount);
    window.addEventListener('storage', onStorage);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('sylvaeval:shared-workflow-changed', onShared);
      window.removeEventListener('sylvaeval:account-data-changed', onAccount);
      window.removeEventListener('storage', onStorage);
    };
  }, [enabled]);
}

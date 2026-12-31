import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServerTableState } from '../components/DataTable';
import type { TableQuery } from '../services/reportCenterApi';

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError) return 'Unable to reach the server. Check your connection and try again.';
  if (error instanceof Error && error.name === 'AbortError') return 'The request timed out. Please try again.';
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Loads data whenever `key` or `version` changes. Responses for superseded keys are dropped.
 * Data loaded for a different `scope` is hidden so one period never shows another period's numbers.
 * A null key disables loading.
 */
export function useReportQuery<T>(
  key: string | null,
  load: () => Promise<T>,
  { version = 0, scope = '', fallback = 'Unable to load data.' }: { version?: number; scope?: string; fallback?: string } = {}
) {
  const [state, setState] = useState<{ data: T | null; scope: string; error: string; settled: string }>({
    data: null,
    scope: '',
    error: '',
    settled: '',
  });
  const [attempt, setAttempt] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const token = key === null ? '' : JSON.stringify([key, version, attempt]);

  useEffect(() => {
    if (key === null) return;
    let active = true;
    loadRef.current().then(
      (data) => {
        if (active) setState({ data, scope, error: '', settled: token });
      },
      (error: unknown) => {
        if (active) setState({ data: null, scope, error: errorMessage(error, fallback), settled: token });
      }
    );
    return () => {
      active = false;
    };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const current = key !== null && state.scope === scope;
  const loading = key !== null && state.settled !== token;
  return {
    data: current ? state.data : null,
    error: current && !loading ? state.error : '',
    loading,
    retry,
  };
}

/** Server-side search, sort and pagination state for DataTable. */
export function useServerTable(defaultPageSize: number, resetKey: string) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ sortBy: string; sortDir: 'asc' | 'desc' }>({ sortBy: '', sortDir: 'asc' });
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [paging, setPaging] = useState({ page: 1, resetKey });
  const debounced = useDebounced(search.trim());
  if (paging.resetKey !== resetKey) setPaging({ page: 1, resetKey });
  const page = paging.resetKey === resetKey ? paging.page : 1;
  const setPage = (next: number) => setPaging({ page: next, resetKey });

  const query: TableQuery = { search: debounced, ...sort, page, pageSize };
  const bind = (meta?: { page: number; total: number } | null, busy = false): ServerTableState => ({
    search,
    onSearchChange: (value) => {
      setSearch(value);
      setPage(1);
    },
    sortBy: sort.sortBy,
    sortDir: sort.sortDir,
    onSortChange: (sortBy, sortDir) => {
      setSort({ sortBy, sortDir });
      setPage(1);
    },
    page: (meta?.page ?? page) - 1,
    pageSize,
    total: meta?.total ?? 0,
    busy,
    onPageChange: (next) => setPage(next + 1),
    onPageSizeChange: (size) => {
      setPageSize(size);
      setPage(1);
    },
  });
  const reset = () => {
    setSearch('');
    setSort({ sortBy: '', sortDir: 'asc' });
    setPage(1);
  };
  return { query, bind, reset, setPage };
}

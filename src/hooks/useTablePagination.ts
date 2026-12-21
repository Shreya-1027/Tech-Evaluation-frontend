import { useCallback, useEffect, useMemo, useState } from 'react';

export const TABLE_ROWS_PER_PAGE_OPTIONS = [5, 8, 12, 25];

export function useTablePagination<T>(rows: T[], defaultRowsPerPage = 8) {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  const lastPage = Math.max(0, Math.ceil(rows.length / rowsPerPage) - 1);
  const safePage = Math.min(page, lastPage);

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [lastPage, page]);

  const pagedRows = useMemo(() => {
    const start = safePage * rowsPerPage;
    return rows.slice(start, start + rowsPerPage);
  }, [rows, rowsPerPage, safePage]);

  const handleRowsPerPageChange = (value: number) => {
    setRowsPerPage(value);
    setPage(0);
  };

  const resetPage = useCallback(() => setPage(0), []);

  return {
    page: safePage,
    rowsPerPage,
    pagedRows,
    setPage,
    resetPage,
    handleRowsPerPageChange,
  };
}

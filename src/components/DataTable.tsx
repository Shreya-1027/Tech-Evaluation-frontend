import React, { useMemo, useState } from 'react';
import {
  Box,
  Collapse,
  IconButton,
  LinearProgress,
  InputAdornment,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import { EmptyState } from './EmptyState';
import { TableSkeleton } from './TableSkeleton';
import { useAppTheme } from '../context/ThemeContext';
import { TablePaginationFooter } from './TablePaginationFooter';
import { useTablePagination } from '../hooks/useTablePagination';

export interface ColumnDef<T> {
  id: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  minWidth?: number;
}

/** Opt-in server-driven mode: rows arrive already searched, sorted and paged. */
export interface ServerTableState {
  search: string;
  onSearchChange: (query: string) => void;
  sortBy: string;
  sortDir: 'asc' | 'desc';
  onSortChange: (sortBy: string, sortDir: 'asc' | 'desc') => void;
  page: number;
  pageSize: number;
  total: number;
  busy?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

interface DataTableProps<T> {
  server?: ServerTableState;
  rows: T[];
  columns: ColumnDef<T>[];
  getRowId: (row: T) => string;
  searchPlaceholder?: string;
  searchFilter?: (row: T, query: string) => boolean;
  toolbarExtras?: React.ReactNode;
  renderExpandedRow?: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  defaultRowsPerPage?: number;
  onFilteredRowsChange?: (rows: T[]) => void;
  searchResetKey?: number;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
}

export function DataTable<T>({
  server,
  rows,
  columns,
  getRowId,
  searchPlaceholder = 'Search records...',
  searchFilter,
  toolbarExtras,
  renderExpandedRow,
  onRowClick,
  loading = false,
  emptyTitle = 'No matching records',
  emptyDescription = 'Adjust your active filters or add a new entry to populate this view.',
  emptyActionLabel,
  onEmptyAction,
  defaultRowsPerPage = 8,
  onFilteredRowsChange,
  searchResetKey,
  searchQuery,
  onSearchQueryChange,
}: DataTableProps<T>) {
  const { density } = useAppTheme();
  const [internalQuery, setInternalQuery] = useState('');
  const query = server ? server.search : searchQuery ?? internalQuery;
  const [localSortCol, setSortCol] = useState<string | null>(null);
  const [localSortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const sortCol = server ? server.sortBy || null : localSortCol;
  const sortDir = server ? server.sortDir : localSortDir;
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const previousSearchResetKey = React.useRef(searchResetKey);

  React.useEffect(() => {
    if (searchResetKey === undefined || previousSearchResetKey.current === searchResetKey) return;
    previousSearchResetKey.current = searchResetKey;
    if (onSearchQueryChange) onSearchQueryChange('');
    else setInternalQuery('');
    setPage(0);
  }, [searchResetKey, onSearchQueryChange]);

  const filteredRows = useMemo(() => {
    const safeRows = Array.isArray(rows) ? rows : [];
    if (server) return safeRows;
    const q = query.trim().toLowerCase();
    let list = safeRows;
    if (q && searchFilter) {
      list = safeRows.filter((r) => searchFilter(r, q));
    }
    if (sortCol) {
      const colDef = columns.find((c) => c.id === sortCol);
      if (colDef?.sortValue) {
        const getter = colDef.sortValue;
        list = [...list].sort((a, b) => {
          const va = getter(a);
          const vb = getter(b);
          if (va < vb) return sortDir === 'asc' ? -1 : 1;
          if (va > vb) return sortDir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }
    return list;
  }, [rows, query, searchFilter, sortCol, sortDir, columns, server]);

  // Avoid infinite re-render loops when parents pass unstable columns/searchFilter/rows
  // (new array refs each render) and sync filtered rows via setState.
  const onFilteredRowsChangeRef = React.useRef(onFilteredRowsChange);
  onFilteredRowsChangeRef.current = onFilteredRowsChange;
  const lastFilteredSignatureRef = React.useRef<string>('');

  React.useEffect(() => {
    const notify = onFilteredRowsChangeRef.current;
    if (!notify) return;
    const signature = filteredRows.map((row) => getRowId(row)).join('\0');
    if (signature === lastFilteredSignatureRef.current) return;
    lastFilteredSignatureRef.current = signature;
    notify(filteredRows);
  }, [filteredRows, getRowId]);

  const {
    page,
    rowsPerPage,
    pagedRows,
    setPage,
    handleRowsPerPageChange,
  } = useTablePagination(filteredRows, defaultRowsPerPage);

  const handleSort = (colId: string) => {
    if (server) {
      server.onSortChange(colId, server.sortBy === colId && server.sortDir === 'asc' ? 'desc' : 'asc');
      return;
    }
    if (sortCol === colId) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(colId);
      setSortDir('asc');
    }
  };

  const toggleExpand = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return <TableSkeleton columns={columns.length} />;
  }

  return (
    <Paper
      sx={{
        border: '1px solid var(--color-border)',
        borderRadius: '16px',
        backgroundColor: 'var(--color-glass-overlay)',
        boxShadow: 'var(--shadow-card)',
        overflow: 'hidden',
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      {(searchFilter || server || toolbarExtras) && (
        <Box
          sx={{
            p: 2,
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            backgroundColor: 'var(--color-bg-subtle)',
          }}
        >
          {searchFilter || server ? (
            <TextField
              size="small"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                if (server) {
                  server.onSearchChange(e.target.value);
                  return;
                }
                if (onSearchQueryChange) onSearchQueryChange(e.target.value);
                else setInternalQuery(e.target.value);
                setPage(0);
              }}
              sx={{ flex: '1 1 260px', minWidth: 0, maxWidth: { sm: 420 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" sx={{ color: 'var(--color-text-secondary)' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />
          ) : (
            <Box />
          )}

          {toolbarExtras && (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, minWidth: 0, maxWidth: '100%', '& > *': { maxWidth: '100%' } }}>
              {toolbarExtras}
            </Box>
          )}
        </Box>
      )}

      {server && (
        <Box sx={{ height: 3 }}>{server.busy && <LinearProgress aria-label="Loading records" sx={{ height: 3 }} />}</Box>
      )}

      {filteredRows.length === 0 ? (
        <Box sx={{ p: 3 }}>
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        </Box>
      ) : (
        <>
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table size="medium">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                  {renderExpandedRow && <TableCell sx={{ width: 42, borderBottom: '1px solid var(--color-border)' }} />}
                  {columns.map((col) => (
                    <TableCell
                      key={col.id}
                      align={col.align || 'left'}
                      sx={{
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        color: 'var(--color-text-primary)',
                        borderBottom: '1px solid var(--color-border)',
                        py: density === 'compact' ? 0.75 : 1.4,
                        whiteSpace: 'nowrap',
                        minWidth: col.minWidth,
                      }}
                    >
                      {col.sortable && col.sortValue ? (
                        <TableSortLabel
                          active={sortCol === col.id}
                          direction={sortCol === col.id ? sortDir : 'asc'}
                          onClick={() => handleSort(col.id)}
                          sx={{
                            '&.Mui-active': { color: 'var(--color-primary)' },
                            '& .MuiTableSortLabel-icon': { color: 'var(--color-primary) !important' },
                          }}
                        >
                          {col.label}
                        </TableSortLabel>
                      ) : (
                        col.label
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {(server ? filteredRows : pagedRows).map((row) => {
                  const rowId = getRowId(row);
                  const isExpanded = Boolean(expandedIds[rowId]);
                  return (
                    <React.Fragment key={rowId}>
                      <TableRow
                        hover={Boolean(onRowClick || renderExpandedRow)}
                        onClick={onRowClick ? () => onRowClick(row) : undefined}
                        sx={{
                          cursor: onRowClick ? 'pointer' : 'default',
                          '&:hover': { backgroundColor: 'var(--color-bg-hover)' },
                          '& td': { borderBottom: isExpanded ? 'none' : '1px solid var(--color-border-subtle)', py: density === 'compact' ? 0.75 : 1.55 },
                        }}
                      >
                        {renderExpandedRow && (
                          <TableCell sx={{ width: 42 }}>
                            <IconButton
                              size="small"
                              aria-label="Expand row"
                              onClick={(e) => toggleExpand(rowId, e)}
                            >
                              {isExpanded ? <KeyboardArrowUpIcon fontSize="small" /> : <KeyboardArrowDownIcon fontSize="small" />}
                            </IconButton>
                          </TableCell>
                        )}
                        {columns.map((col) => (
                          <TableCell
                            key={col.id}
                            align={col.align || 'left'}
                            sx={{ fontSize: '0.85rem', color: 'var(--color-text-primary)' }}
                          >
                            {col.render(row)}
                          </TableCell>
                        ))}
                      </TableRow>
                      {renderExpandedRow && (
                        <TableRow>
                          <TableCell
                            colSpan={columns.length + 1}
                            sx={{ py: 0, px: 0, borderBottom: isExpanded ? '1px solid var(--color-border)' : 'none', backgroundColor: 'var(--color-bg-subtle)' }}
                          >
                            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                              <Box sx={{ p: 2.25 }}>{renderExpandedRow(row)}</Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePaginationFooter
            count={server ? server.total : filteredRows.length}
            page={server ? Math.min(server.page, Math.max(0, Math.ceil(server.total / server.pageSize) - 1)) : page}
            rowsPerPage={server ? server.pageSize : rowsPerPage}
            onPageChange={server ? server.onPageChange : setPage}
            onRowsPerPageChange={server ? server.onPageSizeChange : handleRowsPerPageChange}
          />
        </>
      )}
    </Paper>
  );
}

import React from 'react';
import { Box, TablePagination, Typography } from '@mui/material';
import { TABLE_ROWS_PER_PAGE_OPTIONS } from '../hooks/useTablePagination';

interface TablePaginationFooterProps {
  count: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (page: number) => void;
  onRowsPerPageChange: (rowsPerPage: number) => void;
  rowsPerPageOptions?: number[];
}

export const TablePaginationFooter: React.FC<TablePaginationFooterProps> = ({
  count,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  rowsPerPageOptions = TABLE_ROWS_PER_PAGE_OPTIONS,
}) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      px: 2,
      borderTop: '1px solid var(--color-border-subtle)',
      backgroundColor: 'color-mix(in srgb, var(--color-bg-subtle) 65%, transparent)',
    }}
  >
    <Typography variant="caption" className="tabular-nums" sx={{ color: 'var(--color-text-secondary)', fontWeight: 600 }}>
      Showing {count} record{count === 1 ? '' : 's'}
    </Typography>
    <TablePagination
      component="div"
      count={count}
      page={page}
      onPageChange={(_, nextPage) => onPageChange(nextPage)}
      rowsPerPage={rowsPerPage}
      onRowsPerPageChange={(event) => onRowsPerPageChange(parseInt(event.target.value, 10))}
      rowsPerPageOptions={rowsPerPageOptions}
    />
  </Box>
);

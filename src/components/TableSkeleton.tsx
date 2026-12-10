import React from 'react';
import { Box, Skeleton } from '@mui/material';

interface TableSkeletonProps {
  rows?: number;
  columns?: number;
}

export const TableSkeleton: React.FC<TableSkeletonProps> = ({ rows = 6, columns = 5 }) => {
  return (
    <Box
      sx={{
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        backgroundColor: 'var(--color-bg-card)',
        overflow: 'hidden',
      }}
    >
      <Box sx={{ display: 'flex', gap: 2, p: 2, borderBottom: '1px solid var(--color-border)', backgroundColor: 'var(--color-bg-subtle)' }}>
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} variant="text" width={`${100 / columns}%`} height={20} />
        ))}
      </Box>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <Box
          key={rIdx}
          sx={{
            display: 'flex',
            gap: 2,
            px: 2,
            py: 1.5,
            borderBottom: rIdx < rows - 1 ? '1px solid var(--color-border-subtle)' : 'none',
          }}
        >
          {Array.from({ length: columns }).map((_, cIdx) => (
            <Skeleton key={cIdx} variant="text" width={`${100 / columns}%`} height={22} />
          ))}
        </Box>
      ))}
    </Box>
  );
};

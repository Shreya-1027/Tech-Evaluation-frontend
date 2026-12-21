import React from 'react';
import {
  Box,
  Button,
  IconButton,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import { TechEvaluationProblemStatement } from '../../types';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { useTablePagination } from '../../hooks/useTablePagination';

export function createDefaultProblemStatements(): TechEvaluationProblemStatement[] {
  return [{ id: `ps-${Date.now()}-0`, topic: '', question: '' }];
}

interface ProblemStatementsTableProps {
  statements: TechEvaluationProblemStatement[];
  readOnly?: boolean;
  onChange?: (statements: TechEvaluationProblemStatement[]) => void;
}

/**
 * Editable or read-only Problem Statements table for recording coding questions asked in an evaluation.
 */
export const ProblemStatementsTable: React.FC<ProblemStatementsTableProps> = ({
  statements,
  readOnly = false,
  onChange,
}) => {
  const pagination = useTablePagination(statements);

  const handleUpdate = (id: string, patch: Partial<TechEvaluationProblemStatement>) => {
    onChange?.(statements.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleAddRow = () => {
    onChange?.([
      ...statements,
      { id: `ps-${Date.now()}-${statements.length}`, topic: '', question: '' },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    onChange?.(statements.filter((row) => row.id !== id));
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Problem Statements
        </Typography>
        {!readOnly && (
          <Button size="small" variant="outlined" startIcon={<AddIcon fontSize="small" />} onClick={handleAddRow}>
            Add Row
          </Button>
        )}
      </Box>

      <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: readOnly ? 600 : 700 }}>
          <TableHead>
            <TableRow sx={{ background: 'var(--color-bg-subtle)' }}>
              <TableCell sx={{ fontWeight: 700, width: 65 }}>Sr. No.</TableCell>
              <TableCell sx={{ fontWeight: 700, minWidth: 180, width: '28%' }}>Topic</TableCell>
              <TableCell sx={{ fontWeight: 700, minWidth: 320 }}>Question</TableCell>
              {!readOnly && <TableCell sx={{ width: 48 }} />}
            </TableRow>
          </TableHead>
          <TableBody>
            {statements.length === 0 ? (
              <TableRow>
                <TableCell colSpan={readOnly ? 3 : 4} align="center" sx={{ py: 2.5, color: 'var(--color-text-secondary)' }}>
                  No problem statements added.
                </TableCell>
              </TableRow>
            ) : (
              pagination.pagedRows.map((row, index) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono-tabular">
                    {pagination.page * pagination.rowsPerPage + index + 1}
                  </TableCell>
                  <TableCell>
                    {readOnly ? (
                      <Typography variant="body2" sx={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                        {row.topic || '—'}
                      </Typography>
                    ) : (
                      <TextField
                        size="small"
                        fullWidth
                        placeholder="e.g., Arrays, Dynamic Programming, SQL"
                        value={row.topic}
                        onChange={(e) => handleUpdate(row.id, { topic: e.target.value })}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    {readOnly ? (
                      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', color: 'var(--color-text-primary)' }}>
                        {row.question || '—'}
                      </Typography>
                    ) : (
                      <TextField
                        size="small"
                        fullWidth
                        multiline
                        minRows={2}
                        placeholder="Paste or type the coding question asked during the interview..."
                        value={row.question}
                        onChange={(e) => handleUpdate(row.id, { question: e.target.value })}
                      />
                    )}
                  </TableCell>
                  {!readOnly && (
                    <TableCell>
                      <Tooltip title="Remove row">
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`Remove problem statement ${pagination.page * pagination.rowsPerPage + index + 1}`}
                            onClick={() => handleRemoveRow(row.id)}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePaginationFooter
        count={statements.length}
        page={pagination.page}
        rowsPerPage={pagination.rowsPerPage}
        onPageChange={pagination.setPage}
        onRowsPerPageChange={pagination.handleRowsPerPageChange}
      />
    </Box>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { PageTransition } from '../../components/PageTransition';
import { TablePaginationFooter } from '../../components/TablePaginationFooter';
import { ClientName } from '../../components/ClientName';
import { StatusBadge } from '../../components/StatusBadge';
import { useSharedWorkflowSync } from '../../hooks/useSharedWorkflowSync';
import { feedbackApi, reportApi } from '../../services/apiClient';
import { isRecruiterDocumentVisible, listSharedCandidates } from '../../services/sharedWorkflowStore';
import { formatDateTime } from '../../utils/formatters';
import * as XLSX from 'xlsx';
import { buildSimplePdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { buildWordDocxBytes, downloadWordDocx } from '../../utils/evaluationSheet';
import { useTablePagination } from '../../hooks/useTablePagination';

type RecruiterFeedback = Record<string, unknown>;
type RecruiterSheet = Record<string, unknown>;

export const RecruiterFeedbackPage: React.FC = () => {
  const [feedback, setFeedback] = useState<RecruiterFeedback[]>([]);
  const [sheets, setSheets] = useState<RecruiterSheet[]>([]);
  const [reports, setReports] = useState<Array<Record<string, unknown>>>([]);
  const [candidateDecisions, setCandidateDecisions] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    void Promise.all([feedbackApi.list(), feedbackApi.listSheets(), reportApi.forwardable()])
      .then(([feedbackResult, sheetResult, reportResult]) => {
        const visibleFeedback = (Array.isArray(feedbackResult.feedback) ? feedbackResult.feedback : []).filter(
          (row) => isRecruiterDocumentVisible(row as Record<string, unknown>)
        );
        const visibleSheets = (Array.isArray(sheetResult.sheets) ? sheetResult.sheets : []).filter((row) =>
          isRecruiterDocumentVisible(row as Record<string, unknown>)
        );
        setFeedback(visibleFeedback);
        setSheets(visibleSheets);
        setReports(Array.isArray(reportResult.reports) ? reportResult.reports : []);

        const decisions: Record<string, string> = {};
        listSharedCandidates().forEach((candidate) => {
          const id = String(candidate.id || '');
          const decision = String(candidate.candidateDecision || candidate.evaluationStatus || '');
          if (id && (decision === 'Selected' || decision === 'Rejected')) {
            decisions[id] = decision;
          }
        });
        visibleFeedback.forEach((row) => {
          const id = String(row.candidateId || '');
          const decision = String(row.candidateDecision || '');
          if (id && (decision === 'Selected' || decision === 'Rejected')) decisions[id] = decision;
        });
        visibleSheets.forEach((row) => {
          const id = String(row.candidateId || row.candidate_id || '');
          const decision = String(row.candidateDecision || '');
          if (id && (decision === 'Selected' || decision === 'Rejected')) decisions[id] = decision;
        });
        setCandidateDecisions(decisions);
        setError('');
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Unable to load forwarded evaluation documents.')
      );
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);
  useSharedWorkflowSync(reload);

  const incompleteRemarks = useMemo(
    () =>
      feedback.filter(
        (row) =>
          String(row.documentKind || '') === 'incomplete_remarks' ||
          String(row.completionOutcome || '') === 'Incomplete' ||
          String(row.interviewStatus || '') === 'Incomplete'
      ),
    [feedback]
  );

  const rejectionRemarks = useMemo(
    () =>
      feedback.filter((row) => {
        const isIncomplete =
          String(row.documentKind || '') === 'incomplete_remarks' ||
          String(row.completionOutcome || '') === 'Incomplete' ||
          String(row.interviewStatus || '') === 'Incomplete';
        if (isIncomplete) return false;
        return (
          String(row.documentKind || '') === 'rejection_remarks' ||
          String(row.id || '').includes('REJECT') ||
          String(row.candidateDecision || '') === 'Rejected'
        );

      }),
    [feedback]
  );

  const sheetsPagination = useTablePagination(sheets);
  const rejectionPagination = useTablePagination(rejectionRemarks);
  const incompletePagination = useTablePagination(incompleteRemarks);
  const reportsPagination = useTablePagination(reports);

  const remarkText = (row: RecruiterFeedback) =>
    String(
      row.rejectionRemarks ||
        row.incompleteReason ||
        row.remark ||
        row.reason ||
        row.additionalComments ||
        row.areasOfImprovement ||
        row.conclusion ||
        '—'
    );

  const downloadReport = (report: Record<string, unknown>, format: 'xlsx' | 'pdf' | 'docx') => {
    const rows = Array.isArray(report.rows) ? (report.rows as Array<Record<string, unknown>>) : [];
    if (!rows.length) return;
    const filename = String(report.title || 'forwarded-report')
      .replace(/[^a-z0-9]+/gi, '-')
      .toLowerCase();
    if (format === 'xlsx') {
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Report');
      XLSX.writeFile(workbook, `${filename}.xlsx`);
    } else {
      const lines = rows.map((row) =>
        Object.entries(row)
          .map(([key, value]) => `${key}: ${String(value ?? '')}`)
          .join(' | ')
      );
      if (format === 'pdf') {
        triggerPdfDownload(
          buildSimplePdfBytes([{ text: String(report.title), bold: true, size: 14 }, ...lines.map((text) => ({ text, size: 8 }))]),
          `${filename}.pdf`
        );
      } else {
        downloadWordDocx(buildWordDocxBytes(String(report.title), lines), `${filename}.docx`);
      }
    }
  };

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          Evaluator Feedback
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Selected candidates show the Evaluation Sheet. Rejected and Incomplete candidates show a single Remark / Reason.
        </Typography>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Box sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Selected — Technical Evaluation Sheets
          </Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {['Candidate / Position', 'Decision', 'Evaluator / Submitted by', 'Criteria', 'Overall', 'Evaluation date'].map(
                  (h) => (
                    <TableCell key={h} sx={{ fontWeight: 700 }}>
                      {h}
                    </TableCell>
                  )
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {sheetsPagination.pagedRows.map((row) => {
                const candidateId = String(row.candidateId || row.candidate_id || '');
                const decision =
                  String(row.candidateDecision || candidateDecisions[candidateId] || 'Selected');
                return (
                  <TableRow key={String(row.id)} hover>
                    <TableCell>
                      {String(row.candidateName || '—')}
                      <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">
                        <ClientName name={String(row.clientName || '')} />
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={decision} />
                    </TableCell>
                    <TableCell>
                      {String(row.evaluatorName || '—')}
                      <Typography variant="caption" sx={{ display: 'block' }}>
                        Submitted by {String(row.submittedBy || row.evaluatorName || '—')}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {Array.isArray(row.criteria)
                        ? (row.criteria as Array<Record<string, unknown>>)
                            .map(
                              (criterion) =>
                                `${String(criterion.criterion)} (${String(criterion.rating)}/5): ${String(criterion.remarks || '—')}`
                            )
                            .join(' · ')
                        : '—'}
                    </TableCell>
                    <TableCell>{String(row.overallRating ?? '—')} / 5</TableCell>
                    <TableCell>
                      {String(row.evaluationDate ? formatDateTime(String(row.evaluationDate)) : '—')}
                    </TableCell>
                  </TableRow>
                );
              })}
              {sheets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    No forwarded evaluation sheets yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={sheets.length}
          page={sheetsPagination.page}
          rowsPerPage={sheetsPagination.rowsPerPage}
          onPageChange={sheetsPagination.setPage}
          onRowsPerPageChange={sheetsPagination.handleRowsPerPageChange}
        />
      </Paper>

      <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Box sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Rejected — Remark / Reason
          </Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {['Candidate / Position', 'Decision', 'Remark / Reason', 'Submitted', 'Forwarded'].map((h) => (
                  <TableCell key={h} sx={{ fontWeight: 700 }}>
                    {h}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rejectionPagination.pagedRows.map((row) => (
                <TableRow key={String(row.id)} hover>
                  <TableCell>
                    {String(row.candidateName || '—')}
                    <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">
                      {String(row.appliedPosition || '')} · <ClientName name={String(row.clientName || '')} />
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status="Rejected" />
                  </TableCell>
                  <TableCell>{remarkText(row)}</TableCell>
                  <TableCell>
                    {String(row.submittedAt ? formatDateTime(String(row.submittedAt)) : '—')}
                    <Typography variant="caption" sx={{ display: 'block' }}>
                      {String(row.submittedBy || '—')}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {String(row.forwardedAt ? formatDateTime(String(row.forwardedAt)) : '—')}
                  </TableCell>
                </TableRow>
              ))}
              {rejectionRemarks.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    No rejection remarks forwarded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={rejectionRemarks.length}
          page={rejectionPagination.page}
          rowsPerPage={rejectionPagination.rowsPerPage}
          onPageChange={rejectionPagination.setPage}
          onRowsPerPageChange={rejectionPagination.handleRowsPerPageChange}
        />
      </Paper>

      <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Box sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Incomplete — Remark / Reason
          </Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {['Candidate / Position', 'Decision', 'Remark / Reason', 'Submitted', 'Forwarded'].map((h) => (
                  <TableCell key={h} sx={{ fontWeight: 700 }}>
                    {h}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {incompletePagination.pagedRows.map((row) => (
                <TableRow key={String(row.id)} hover>
                  <TableCell>
                    {String(row.candidateName || '—')}
                    <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">
                      {String(row.appliedPosition || '')} · <ClientName name={String(row.clientName || '')} />
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status="Incomplete" />
                  </TableCell>
                  <TableCell>{remarkText(row)}</TableCell>
                  <TableCell>
                    {String(row.submittedAt ? formatDateTime(String(row.submittedAt)) : '—')}
                    <Typography variant="caption" sx={{ display: 'block' }}>
                      {String(row.submittedBy || '—')}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {String(row.forwardedAt ? formatDateTime(String(row.forwardedAt)) : '—')}
                  </TableCell>
                </TableRow>
              ))}
              {incompleteRemarks.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center">
                    No incomplete remarks forwarded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePaginationFooter
          count={incompleteRemarks.length}
          page={incompletePagination.page}
          rowsPerPage={incompletePagination.rowsPerPage}
          onPageChange={incompletePagination.setPage}
          onRowsPerPageChange={incompletePagination.handleRowsPerPageChange}
        />
      </Paper>

      {reports.length > 0 && (
        <Paper sx={{ border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              Forwardable Reports
            </Typography>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {['Title', 'Actions'].map((h) => (
                    <TableCell key={h} sx={{ fontWeight: 700 }}>
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {reportsPagination.pagedRows.map((report) => (
                  <TableRow key={String(report.id || report.title)} hover>
                    <TableCell>{String(report.title || 'Report')}</TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button size="small" onClick={() => downloadReport(report, 'xlsx')}>
                          XLSX
                        </Button>
                        <Button size="small" onClick={() => downloadReport(report, 'pdf')}>
                          PDF
                        </Button>
                        <Button size="small" onClick={() => downloadReport(report, 'docx')}>
                          DOCX
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePaginationFooter
            count={reports.length}
            page={reportsPagination.page}
            rowsPerPage={reportsPagination.rowsPerPage}
            onPageChange={reportsPagination.setPage}
            onRowsPerPageChange={reportsPagination.handleRowsPerPageChange}
          />
        </Paper>
      )}
    </PageTransition>
  );
};

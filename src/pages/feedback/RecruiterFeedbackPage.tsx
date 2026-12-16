import React, { useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { PageTransition } from '../../components/PageTransition';
import { ClientName } from '../../components/ClientName';
import { StatusBadge } from '../../components/StatusBadge';
import { feedbackApi, reportApi } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatters';
import * as XLSX from 'xlsx';
import { buildSimplePdfBytes, triggerPdfDownload } from '../../utils/pdfExport';
import { buildWordDocxBytes, downloadWordDocx } from '../../utils/evaluationSheet';

type RecruiterFeedback = Record<string, unknown>;
type RecruiterSheet = Record<string, unknown>;

export const RecruiterFeedbackPage: React.FC = () => {
  const [feedback, setFeedback] = useState<RecruiterFeedback[]>([]);
  const [sheets, setSheets] = useState<RecruiterSheet[]>([]);
  const [reports, setReports] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([feedbackApi.list(), feedbackApi.listSheets(), reportApi.forwardable()])
      .then(([feedbackResult, sheetResult, reportResult]) => {
        setFeedback(Array.isArray(feedbackResult.feedback) ? feedbackResult.feedback : []);
        setSheets(Array.isArray(sheetResult.sheets) ? sheetResult.sheets : []);
        setReports(Array.isArray(reportResult.reports) ? reportResult.reports : []);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Unable to load approved evaluator feedback.'));
  }, []);

  const downloadReport = (report: Record<string, unknown>, format: 'xlsx' | 'pdf' | 'docx') => {
    const rows = Array.isArray(report.rows) ? report.rows as Array<Record<string, unknown>> : [];
    if (!rows.length) return;
    const filename = String(report.title || 'forwarded-report').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    if (format === 'xlsx') { const workbook = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Report'); XLSX.writeFile(workbook, `${filename}.xlsx`); }
    else {
      const lines = rows.map((row) => Object.entries(row).map(([key, value]) => `${key}: ${String(value ?? '')}`).join(' | '));
      if (format === 'pdf') triggerPdfDownload(buildSimplePdfBytes([{ text: String(report.title), bold: true, size: 14 }, ...lines.map((text) => ({ text, size: 8 }))]), `${filename}.pdf`);
      else downloadWordDocx(buildWordDocxBytes(String(report.title), lines), `${filename}.docx`);
    }
  };

  return <PageTransition>
    <Box sx={{ mb: 3 }}>
      <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>Evaluator Feedback</Typography>
      <Typography variant="body2" color="text.secondary">Read only feedback and technical evaluation sheets forwarded by Technical Evaluator Admin.</Typography>
    </Box>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    <Paper sx={{ mb: 3, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
      <Box sx={{ p: 2 }}><Typography variant="h6" sx={{ fontWeight: 700 }}>Approved Evaluator Feedback</Typography></Box>
      <TableContainer><Table size="small"><TableHead><TableRow>{['Candidate / Position', 'Evaluator', 'Interview', 'Recommendation', 'Feedback', 'Strengths / Improvement', 'Submitted'].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{feedback.map((row) => <TableRow key={String(row.id)} hover>
          <TableCell>{String(row.candidateName || '—')}<Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{String(row.appliedPosition || '')} · <ClientName name={String(row.clientName || '')} /></Typography></TableCell>
          <TableCell>{String(row.evaluatorName || '—')}</TableCell>
          <TableCell>{String(row.interviewDate ? formatDateTime(String(row.interviewDate)) : '—')}<Typography variant="caption" sx={{ display: 'block' }}>{String(row.interviewStatus || '')}{row.candidateDecision ? ` · ${String(row.candidateDecision)}` : ''}</Typography></TableCell>
          <TableCell><StatusBadge status={String(row.recommendation || row.status || 'Approved')} /></TableCell>
          <TableCell>{String(row.conclusion || '—')}<Typography variant="caption" sx={{ display: 'block', mt: 0.5 }}><strong>Comments:</strong> {String(row.additionalComments || '—')}</Typography></TableCell>
          <TableCell><Typography variant="caption" sx={{ display: 'block' }}><strong>Strengths:</strong> {String(row.strengths || '—')}</Typography><Typography variant="caption" sx={{ display: 'block' }}><strong>Improvement:</strong> {String(row.areasOfImprovement || '—')}</Typography></TableCell>
          <TableCell>{String(row.submittedAt ? formatDateTime(String(row.submittedAt)) : '—')}</TableCell>
        </TableRow>)}{feedback.length === 0 && <TableRow><TableCell colSpan={7} align="center">No approved evaluator feedback is available.</TableCell></TableRow>}</TableBody>
      </Table></TableContainer>
    </Paper>
    <Paper sx={{ border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
      <Box sx={{ p: 2 }}><Typography variant="h6" sx={{ fontWeight: 700 }}>Approved Technical Evaluation Sheets</Typography></Box>
      <TableContainer><Table size="small"><TableHead><TableRow>{['Candidate / Position', 'Evaluator / Submitted by', 'Criteria and observations', 'Overall rating', 'Evaluation date', 'Approval'].map((h) => <TableCell key={h} sx={{ fontWeight: 700 }}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{sheets.map((row) => <TableRow key={String(row.id)} hover>
          <TableCell>{String(row.candidateName || '—')}<Typography variant="caption" sx={{ display: 'block' }} color="text.secondary"><ClientName name={String(row.clientName || '')} /></Typography></TableCell>
          <TableCell>{String(row.evaluatorName || '—')}<Typography variant="caption" sx={{ display: 'block' }}>Submitted by {String(row.submittedBy || row.evaluatorName || '—')}</Typography></TableCell>
          <TableCell>{Array.isArray(row.criteria) ? (row.criteria as Array<Record<string, unknown>>).map((criterion) => `${String(criterion.criterion)} (${String(criterion.rating)}/5): ${String(criterion.remarks || '—')}`).join(' · ') : '—'}</TableCell>
          <TableCell>{String(row.overallRating ?? '—')} / 5</TableCell><TableCell>{String(row.evaluationDate ? formatDateTime(String(row.evaluationDate)) : '—')}</TableCell><TableCell><StatusBadge status={String(row.reportStatus || 'Approved')} /></TableCell>
        </TableRow>)}{sheets.length === 0 && <TableRow><TableCell colSpan={6} align="center">No approved evaluation sheets are available.</TableCell></TableRow>}</TableBody>
      </Table></TableContainer>
    </Paper>
  </PageTransition>;
};

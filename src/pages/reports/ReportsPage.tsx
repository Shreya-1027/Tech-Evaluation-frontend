import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { ReportPreviewModal } from '../../components/ReportPreviewModal';
import { PageTransition } from '../../components/PageTransition';
import { MarketType, ReportRecord } from '../../types';
import { formatDateTime } from '../../utils/formatters';

const REPORT_TYPES: ReportRecord['reportType'][] = [
  'Candidate Evaluation Report',
  'Technical Feedback Report',
  'Evaluator Performance Report',
  'Evaluation Status Report',
  'Department-wise Report',
  'Market-wise Report',
  'Monthly Evaluation Report',
  'Freelancer Billing Report',
  'Audit Report',
];

export const ReportsPage: React.FC = () => {
  const { reports, departments, clients, evaluators, generateReport, retryReportJob } = useAppState();
  const { showToast } = useToast();

  const [typeFilter, setTypeFilter] = useState('All');
  const [marketFilter, setMarketFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [previewReport, setPreviewReport] = useState<ReportRecord | null>(null);

  // Generate report modal
  const [genOpen, setGenOpen] = useState(false);
  const [reportType, setReportType] = useState<ReportRecord['reportType']>('Candidate Evaluation Report');
  const [title, setTitle] = useState('');
  const [dept, setDept] = useState('All Departments');
  const [market, setMarket] = useState<MarketType | 'All'>('All');
  const [clientName, setClientName] = useState('All Clients');
  const [evaluatorName, setEvaluatorName] = useState('');
  const [simulateFail, setSimulateFail] = useState(false);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (typeFilter !== 'All' && r.reportType !== typeFilter) return false;
      if (marketFilter !== 'All' && r.market !== marketFilter) return false;
      if (deptFilter !== 'All' && r.department !== deptFilter) return false;
      return true;
    });
  }, [reports, typeFilter, marketFilter, deptFilter]);

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle = title.trim() || `${reportType} — ${new Date().toLocaleDateString('en-GB')}`;
    generateReport({
      title: resolvedTitle,
      reportType,
      department: dept,
      market,
      clientName,
      evaluatorName: evaluatorName || undefined,
      simulateFail,
    });
    showToast(`Queued "${resolvedTitle}"`, 'info');
    setGenOpen(false);
    setTitle('');
    setSimulateFail(false);
  };

  const columns: ColumnDef<ReportRecord>[] = [
    {
      id: 'id',
      label: 'Report ID',
      sortable: true,
      sortValue: (r) => r.id,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.id}
        </Typography>
      ),
    },
    {
      id: 'title',
      label: 'Report Title & Type',
      minWidth: 230,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.title}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.reportType}</Typography>
        </Box>
      ),
    },
    {
      id: 'scope',
      label: 'Scope',
      render: (r) => (
        <Typography variant="caption" sx={{ color: 'var(--color-text-muted)' }}>
          {r.market} · {r.department}
        </Typography>
      ),
    },
    {
      id: 'version',
      label: 'Version',
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 600 }}>v{r.version}</Typography>,
    },
    {
      id: 'status',
      label: 'Job State',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      id: 'generatedAt',
      label: 'Generated At',
      sortable: true,
      sortValue: (r) => r.generatedAt,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
          {formatDateTime(r.generatedAt)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          {r.status === 'Failed' ? (
            <Button
              size="small"
              variant="outlined"
              color="error"
              startIcon={<ReplayIcon fontSize="small" />}
              onClick={() => {
                retryReportJob(r.id);
                showToast(`Retrying ${r.id}...`, 'info');
              }}
            >
              Retry
            </Button>
          ) : (
            <Button
              size="small"
              variant="outlined"
              startIcon={<VisibilityOutlinedIcon fontSize="small" />}
              onClick={() => setPreviewReport(r)}
            >
              Preview
            </Button>
          )}
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Reports & Analytics Center
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Generate, preview, version, and export PDF/Excel operational and candidate reports
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setGenOpen(true)}>
          Generate New Report
        </Button>
      </Box>

      <DataTable
        rows={filteredReports}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search reports by title, ID, or client..."
        searchFilter={(r, q) =>
          r.title.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          r.clientName.toLowerCase().includes(q)
        }
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Report Type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="All">All 9 Report Types</MenuItem>
              {REPORT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size="small"
              label="Market"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              sx={{ minWidth: 120 }}
            >
              <MenuItem value="All">All</MenuItem>
              <MenuItem value="Domestic">Domestic</MenuItem>
              <MenuItem value="US">US</MenuItem>
              <MenuItem value="UK">UK</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              sx={{ minWidth: 165 }}
            >
              <MenuItem value="All">All Departments</MenuItem>
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
              ))}
            </TextField>
          </>
        }
      />

      {/* Generate Report Dialog */}
      <Dialog open={genOpen} onClose={() => setGenOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleGenerate}>
          <DialogTitle sx={{ fontWeight: 700 }}>Generate Report Job</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
            <TextField
              select
              label="Report Type"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportRecord['reportType'])}
            >
              {REPORT_TYPES.map((t) => (
                <MenuItem key={t} value={t}>{t}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Custom Report Title"
              placeholder="Leave blank for automatic naming"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField
                select
                label="Market"
                value={market}
                onChange={(e) => setMarket(e.target.value as MarketType | 'All')}
              >
                <MenuItem value="All">All Markets</MenuItem>
                <MenuItem value="Domestic">Domestic</MenuItem>
                <MenuItem value="US">US</MenuItem>
                <MenuItem value="UK">UK</MenuItem>
              </TextField>
              <TextField
                select
                label="Department"
                value={dept}
                onChange={(e) => setDept(e.target.value)}
              >
                <MenuItem value="All Departments">All Departments</MenuItem>
                {departments.map((d) => (
                  <MenuItem key={d.id} value={d.name}>{d.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Client"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              >
                <MenuItem value="All Clients">All Clients</MenuItem>
                {clients.map((c) => (
                  <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Evaluator (Optional)"
                value={evaluatorName}
                onChange={(e) => setEvaluatorName(e.target.value)}
              >
                <MenuItem value="">All Evaluators</MenuItem>
                {evaluators.map((ev) => (
                  <MenuItem key={ev.id} value={ev.name}>{ev.name}</MenuItem>
                ))}
              </TextField>
            </Box>
            <FormControlLabel
              control={
                <Checkbox
                  checked={simulateFail}
                  onChange={(e) => setSimulateFail(e.target.checked)}
                  size="small"
                />
              }
              label={
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                  Simulate worker timeout failure (to test Retry recovery)
                </Typography>
              }
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Start Generation</Button>
          </DialogActions>
        </form>
      </Dialog>

      <ReportPreviewModal report={previewReport} onClose={() => setPreviewReport(null)} />
    </PageTransition>
  );
};

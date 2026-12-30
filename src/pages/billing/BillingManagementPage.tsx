import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AddTaskOutlinedIcon from '@mui/icons-material/AddTaskOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import * as XLSX from 'xlsx';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { API_CONFIG, billingApi, BillingStatementApiDto } from '../../services/apiClient';
import { BillingRecord, BillingStatus, PaymentStatus } from '../../types';
import { formatCurrency } from '../../utils/formatters';

function dtoToBillingRecord(dto: BillingStatementApiDto): BillingRecord {
  const market = dto.currency === 'USD' ? 'US' : dto.currency === 'GBP' ? 'UK' : 'Domestic';
  return {
    id: dto.id,
    evaluatorId: dto.evaluatorId,
    evaluatorName: dto.evaluatorName,
    market,
    employmentType: dto.employmentType as BillingRecord['employmentType'],
    workMode: 'Remote',
    payrollType: dto.payrollType,
    monthlySalary: dto.payModel === 'Fixed' ? dto.totalPayable : undefined,
    billingMonth: dto.billingMonth,
    currency: dto.currency as BillingRecord['currency'],
    completedEvaluations: dto.completedEvaluations,
    billableEvaluations: dto.billableEvaluations,
    ratePerEvaluation: dto.ratePerEvaluation,
    totalPayable: dto.totalPayable,
    discrepancyCount: 0,
    billingStatus: dto.billingStatus,
    paymentStatus: dto.paymentStatus,
    auditNotes: dto.notes ? dto.notes.split('\n').filter(Boolean) : [],
    lineItems: [],
  };
}

interface BillingManagementPageProps {
  initialTab?: 'all' | 'monthly' | 'verification' | 'payments';
}

export const BillingManagementPage: React.FC<BillingManagementPageProps> = ({
  initialTab = 'all',
}) => {
  const {
    billingRecords: mockBillingRecords,
    generateMonthlyBilling,
    updateBillingStatus,
    updatePaymentStatus,
    addAuditLog,
  } = useAppState();
  const { showToast } = useToast();

  const [apiBillingRecords, setApiBillingRecords] = useState<BillingRecord[]>([]);
  const [generateMonth, setGenerateMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [editAmountValue, setEditAmountValue] = useState('');
  const [editDialogRecord, setEditDialogRecord] = useState<BillingRecord | null>(null);
  const [editDialogRate, setEditDialogRate] = useState('');
  const [editDialogAmount, setEditDialogAmount] = useState('');
  const [editDialogNotes, setEditDialogNotes] = useState('');
  const [savingStatement, setSavingStatement] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const rowUploadTargetRef = useRef<string | null>(null);

  const loadBilling = useCallback(async () => {
    if (API_CONFIG.mock) return;
    try {
      const { statements } = await billingApi.listStatements();
      setApiBillingRecords(statements.map(dtoToBillingRecord));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load billing statements', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const billingRecords = API_CONFIG.mock ? mockBillingRecords : apiBillingRecords;

  const tabMap = { all: 0, monthly: 0, verification: 0, payments: 0 };
  const [tab, setTab] = useState<number>(tabMap[initialTab] ?? 0);
  const [marketFilter, setMarketFilter] = useState('All');
  const [payrollFilter, setPayrollFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedBilling, setSelectedBilling] = useState<BillingRecord | null>(null);
  const [discrepancyNote, setDiscrepancyNote] = useState('');

  useEffect(() => {
    if (selectedBilling) {
      setEditAmountValue(String(selectedBilling.totalPayable));
    }
  }, [selectedBilling]);

  const filteredRecords = useMemo(() => {
    return billingRecords.filter((b) => {
      if (marketFilter === 'US/UK') {
        if (b.market !== 'US' && b.market !== 'UK') return false;
      } else if (marketFilter !== 'All' && b.market !== marketFilter) {
        return false;
      }
      if (fromDate && b.billingMonth < fromDate.slice(0, 7)) return false;
      if (toDate && b.billingMonth > toDate.slice(0, 7)) return false;
      if (payrollFilter !== 'All' && (b.payrollType || 'Per Evaluation') !== payrollFilter) return false;
      const isFullTime = b.employmentType === 'Full-Time' || b.payrollType === 'Monthly Fixed' || b.payrollType === 'Hybrid';
      if (tab === 0 && isFullTime) return false;
      if (tab === 1 && !isFullTime) return false;
      return true;
    });
  }, [billingRecords, fromDate, marketFilter, payrollFilter, tab, toDate]);

  // Separate totals strictly by currency
  const inrTotal = filteredRecords.filter((b) => b.currency === 'INR').reduce((s, b) => s + b.totalPayable, 0);
  const usdTotal = filteredRecords.filter((b) => b.currency === 'USD').reduce((s, b) => s + b.totalPayable, 0);
  const gbpTotal = filteredRecords.filter((b) => b.currency === 'GBP').reduce((s, b) => s + b.totalPayable, 0);

  const handleGenerateBilling = async () => {
    if (API_CONFIG.mock) {
      const created = generateMonthlyBilling(generateMonth);
      if (created === 0) {
        showToast(`${generateMonth} billing statements already generated for all evaluators.`, 'info');
      } else {
        showToast(`Generated ${created} monthly billing statements for ${generateMonth}`, 'success');
      }
      return;
    }
    try {
      const { createdCount } = await billingApi.generateStatements(generateMonth);
      await loadBilling();
      if (createdCount === 0) {
        showToast(`${generateMonth} billing statements already generated for all evaluators.`, 'info');
      } else {
        showToast(`Generated ${createdCount} billing statements for ${generateMonth}`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate billing statements', 'error');
    }
  };

  const handleSaveAmount = async (record: BillingRecord) => {
    const parsed = Number(editAmountValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showToast('Amount must be 0 or greater', 'error');
      return;
    }
    if (API_CONFIG.mock) {
      showToast('Amount editing is persisted when connected to the backend API.', 'info');
      return;
    }
    setSavingStatement(true);
    try {
      const noteText = discrepancyNote.trim()
        ? [...record.auditNotes, discrepancyNote.trim()].join('\n')
        : record.auditNotes.join('\n');
      const { statement } = await billingApi.updateStatement(record.id, {
        totalPayable: parsed,
        notes: noteText || undefined,
      });
      const updated = dtoToBillingRecord(statement);
      setApiBillingRecords((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setSelectedBilling(updated);
      setDiscrepancyNote('');
      showToast('Billing amount updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update amount', 'error');
    } finally {
      setSavingStatement(false);
    }
  };

  const handleStatusChange = async (record: BillingRecord, status: BillingStatus, fallbackNote: string) => {
    if (API_CONFIG.mock) {
      updateBillingStatus(record.id, status, discrepancyNote || fallbackNote);
      setDiscrepancyNote('');
      return;
    }
    const noteLine = (discrepancyNote || fallbackNote).trim();
    const notes = [...record.auditNotes, noteLine].filter(Boolean).join('\n');
    const { statement } = await billingApi.updateStatement(record.id, { billingStatus: status, notes });
    const updated = dtoToBillingRecord(statement);
    setApiBillingRecords((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setSelectedBilling(updated);
    setDiscrepancyNote('');
  };

  const handlePaymentChange = async (record: BillingRecord, paymentStatus: PaymentStatus) => {
    if (API_CONFIG.mock) {
      updatePaymentStatus(record.id, paymentStatus);
      return;
    }
    const { statement } = await billingApi.updateStatement(record.id, { paymentStatus });
    const updated = dtoToBillingRecord(statement);
    setApiBillingRecords((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    setSelectedBilling(updated);
  };

  const toExcelRow = (b: BillingRecord) => ({
    'Billing ID': b.id,
    'Evaluator Name': b.evaluatorName,
    'Market': b.market,
    'Employment Type': b.employmentType || 'Freelance',
    'Pay Model': b.payrollType || 'Per Evaluation',
    'Billing Month': b.billingMonth,
    'Completed': b.completedEvaluations,
    'Billable': b.billableEvaluations,
    'Currency': b.currency,
    'Pay Rate': b.ratePerEvaluation,
    'Total Payable': b.totalPayable,
    'Notes': b.auditNotes.join(' | '),
  });

  const downloadExcelForRecords = (records: BillingRecord[], filename: string, logRef: string) => {
    const sheet = XLSX.utils.json_to_sheet(records.map(toExcelRow));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Billing Statements');
    XLSX.writeFile(wb, filename);
    addAuditLog({
      action: 'Billing Statement Excel Export',
      module: 'Billing',
      recordReference: logRef,
      previousValue: '—',
      updatedValue: `${records.length} Row(s) Exported`,
      details: `Exported evaluator billing statement (${filename})`,
    });
    showToast(`Downloaded ${filename}`, 'success');
  };

  const handleExportExcel = () => {
    const rangeLabel = fromDate || toDate ? `${fromDate || 'start'}_to_${toDate || 'end'}` : 'All_Dates';
    downloadExcelForRecords(
      filteredRecords,
      `Evaluator_Billing_${rangeLabel}.xlsx`,
      rangeLabel
    );
  };

  const handleExportRowExcel = (record: BillingRecord) => {
    const safeName = record.evaluatorName.replace(/[^a-zA-Z0-9_-]+/g, '_');
    downloadExcelForRecords(
      [record],
      `Billing_${safeName}_${record.billingMonth}.xlsx`,
      record.id
    );
  };

  const handleUploadRowExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = rowUploadTargetRef.current;
    rowUploadTargetRef.current = null;
    e.target.value = '';
    if (!file) return;
    if (API_CONFIG.mock) {
      showToast('Excel upload is available when connected to the backend API.', 'info');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) {
        showToast('Uploaded Excel file has no sheets.', 'error');
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
      let updatedCount = 0;
      for (const row of rows) {
        const id = String(row['Billing ID'] ?? targetId ?? '').trim();
        if (!id || (targetId && id !== targetId)) continue;
        const payload: {
          ratePerEvaluation?: number;
          totalPayable?: number;
          notes?: string;
        } = {};
        const rawRate = Number(row['Pay Rate']);
        if (row['Pay Rate'] !== undefined && row['Pay Rate'] !== '' && Number.isFinite(rawRate) && rawRate >= 0) {
          payload.ratePerEvaluation = rawRate;
        }
        const rawTotal = Number(row['Total Payable']);
        if (row['Total Payable'] !== undefined && row['Total Payable'] !== '' && Number.isFinite(rawTotal) && rawTotal >= 0) {
          payload.totalPayable = rawTotal;
        }
        if (typeof row['Notes'] === 'string') {
          payload.notes = row['Notes'];
        }
        if (Object.keys(payload).length === 0) continue;
        await billingApi.updateStatement(id, payload);
        updatedCount += 1;
      }
      await loadBilling();
      showToast(`Updated ${updatedCount} billing statement(s) from Excel`, updatedCount > 0 ? 'success' : 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to process uploaded Excel file', 'error');
    }
  };

  const openEditDialog = (record: BillingRecord) => {
    setEditDialogRecord(record);
    setEditDialogRate(String(record.ratePerEvaluation));
    setEditDialogAmount(String(record.totalPayable));
    setEditDialogNotes(record.auditNotes.join('\n'));
  };

  const handleSaveEditDialog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDialogRecord) return;
    const rateNum = Number(editDialogRate);
    const amountNum = Number(editDialogAmount);
    if (!Number.isFinite(rateNum) || rateNum < 0 || !Number.isFinite(amountNum) || amountNum < 0) {
      showToast('Pay Rate and Total Payable must be 0 or greater', 'error');
      return;
    }
    if (API_CONFIG.mock) {
      showToast('Editing is persisted when connected to the backend API.', 'info');
      setEditDialogRecord(null);
      return;
    }
    setSavingStatement(true);
    try {
      const { statement } = await billingApi.updateStatement(editDialogRecord.id, {
        ratePerEvaluation: rateNum,
        totalPayable: amountNum,
        notes: editDialogNotes,
      });
      const updated = dtoToBillingRecord(statement);
      setApiBillingRecords((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      setEditDialogRecord(null);
      showToast('Billing statement updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update billing statement', 'error');
    } finally {
      setSavingStatement(false);
    }
  };

  const columns: ColumnDef<BillingRecord>[] = [
    {
      id: 'name',
      label: 'Evaluator Name',
      sortable: true,
      sortValue: (r) => r.evaluatorName,
      render: (r) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.evaluatorName}</Typography>,
    },
    {
      id: 'client',
      label: 'Client',
      sortable: true,
      sortValue: (r) => r.clientName || r.lineItems.find((item) => item.clientName)?.clientName || '',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.clientName || r.lineItems.find((item) => item.clientName)?.clientName || 'All Clients'}</Typography>,
    },
    {
      id: 'market',
      label: 'Market',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.market}</Typography>,
    },
    {
      id: 'engagement',
      label: 'Evaluator Type / Mode',
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ display: 'block', fontWeight: 700 }}>{r.employmentType || 'Freelance'}</Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>{r.workMode || 'Remote'}</Typography>
        </Box>
      ),
    },
    {
      id: 'month',
      label: 'Billing Month',
      sortable: true,
      sortValue: (r) => r.billingMonth,
      render: (r) => <Typography variant="caption" className="font-mono-tabular">{r.billingMonth}</Typography>,
    },
    {
      id: 'completed',
      label: 'Submitted',
      align: 'right',
      render: (r) => <Typography variant="caption" className="tabular-nums">{r.completedEvaluations}</Typography>,
    },
    {
      id: 'billable',
      label: 'Payable Evals',
      align: 'right',
      render: (r) => (
        <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 700 }}>
          {r.billableEvaluations}
        </Typography>
      ),
    },
    {
      id: 'currency',
      label: 'Currency',
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>{r.currency}</Typography>,
    },
    {
      id: 'rate',
      label: 'Pay Rate',
      align: 'right',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular">
          {r.payrollType === 'Monthly Fixed'
            ? `${formatCurrency(r.monthlySalary || r.totalPayable, r.currency)} / month`
            : r.payrollType === 'Hybrid'
              ? `${formatCurrency(r.monthlySalary || 0, r.currency)} + ${formatCurrency(r.ratePerEvaluation, r.currency)} / eval`
              : formatCurrency(r.ratePerEvaluation, r.currency)}
        </Typography>
      ),
    },
    {
      id: 'total',
      label: 'Total Payable',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.totalPayable,
      render: (r) => (
        <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {formatCurrency(r.totalPayable, r.currency)}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit Pay Rate & Amount">
            <IconButton size="small" onClick={() => openEditDialog(r)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Download Evaluator Monthly Excel">
            <IconButton size="small" onClick={() => handleExportRowExcel(r)}>
              <DownloadOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Upload Edited Excel">
            <IconButton
              size="small"
              onClick={() => {
                rowUploadTargetRef.current = r.id;
                uploadInputRef.current?.click();
              }}
            >
              <UploadFileOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Evaluator Billing & Audit Ledger
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Client and market based payouts for freelance and full-time evaluators, with evaluation verification and payment tracking
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField
            type="month"
            size="small"
            label="Month"
            value={generateMonth}
            onChange={(e) => setGenerateMonth(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ minWidth: 155 }}
          />
          <Button variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={handleExportExcel}>
            Download Final Report
          </Button>
          <input
            ref={uploadInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            hidden
            onChange={(e) => void handleUploadRowExcel(e)}
          />
          <Button variant="contained" startIcon={<AddTaskOutlinedIcon />} onClick={() => void handleGenerateBilling()}>
            Generate Billing
          </Button>
        </Box>
      </Box>

      {/* Currency-Separated KPI Cards */}
      <Box className="metric-grid metrics-3">
        <StatCard
          label="Filtered Domestic Total (INR)"
          value={formatCurrency(inrTotal, 'INR')}
          helper="Not combined with USD or GBP"
        />
        <StatCard
          label="Filtered US Total (USD)"
          value={formatCurrency(usdTotal, 'USD')}
          helper="Not combined with INR or GBP"
        />
        <StatCard
          label="Filtered UK Total (GBP)"
          value={formatCurrency(gbpTotal, 'GBP')}
          helper="Not combined with INR or USD"
        />
      </Box>

      <Paper sx={{ mb: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px', overflow: 'hidden' }}>
        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          sx={{ px: 2, backgroundColor: 'var(--color-bg-subtle)', borderBottom: '1px solid var(--color-border)' }}
        >
          <Tab label="Freelancer Billing" />
          <Tab label="Full-Time Billing" />
        </Tabs>
      </Paper>

      <DataTable
        rows={filteredRecords}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name or billing ID..."
        searchFilter={(r, q) =>
          r.evaluatorName.toLowerCase().includes(q) ||
          r.evaluatorId.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q)
        }
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Pay Model"
              value={payrollFilter}
              onChange={(e) => setPayrollFilter(e.target.value)}
              sx={{ minWidth: 145 }}
            >
              <MenuItem value="All">All Pay Models</MenuItem>
              <MenuItem value="Per Evaluation">Per Evaluation</MenuItem>
              <MenuItem value="Monthly Fixed">Monthly Fixed</MenuItem>
              <MenuItem value="Hybrid">Hybrid</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              label="Market"
              value={marketFilter}
              onChange={(e) => setMarketFilter(e.target.value)}
              sx={{ minWidth: 130 }}
            >
              <MenuItem value="All">All Markets</MenuItem>
              <MenuItem value="Domestic">Domestic (INR)</MenuItem>
              <MenuItem value="US/UK">US/UK (USD / GBP)</MenuItem>
            </TextField>
            <TextField
              type="date"
              size="small"
              label="From Date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 145 }}
            />
            <TextField
              type="date"
              size="small"
              label="To Date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ minWidth: 145 }}
            />
            <Tooltip title="Clear Filters">
              <IconButton
                size="small"
                aria-label="Clear Filters"
                onClick={() => {
                  setPayrollFilter('All');
                  setMarketFilter('All');
                  setFromDate('');
                  setToDate('');
                }}
                sx={{
                  border: '1px solid var(--color-border)',
                  borderRadius: '50%',
                  width: 36,
                  height: 36,
                }}
              >
                <RestartAltOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </>
        }
      />

      {/* Quick Edit Pay Rate & Total Payable Dialog */}
      <Dialog open={Boolean(editDialogRecord)} onClose={() => setEditDialogRecord(null)} maxWidth="xs" fullWidth>
        {editDialogRecord && (
          <form onSubmit={(e) => void handleSaveEditDialog(e)}>
            <DialogTitle sx={{ fontWeight: 700 }}>
              Edit Billing — {editDialogRecord.evaluatorName}
            </DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
              <Typography variant="caption" color="text.secondary">
                {editDialogRecord.billingMonth} · {editDialogRecord.employmentType} ({editDialogRecord.currency})
              </Typography>
              <TextField
                label={`Pay Rate (${editDialogRecord.currency})`}
                type="number"
                value={editDialogRate}
                onChange={(e) => setEditDialogRate(e.target.value)}
                slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
                required
              />
              <TextField
                label={`Total Payable (${editDialogRecord.currency})`}
                type="number"
                value={editDialogAmount}
                onChange={(e) => setEditDialogAmount(e.target.value)}
                slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
                required
              />
              <TextField
                label="Notes"
                multiline
                minRows={2}
                value={editDialogNotes}
                onChange={(e) => setEditDialogNotes(e.target.value)}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button disabled={savingStatement} onClick={() => setEditDialogRecord(null)}>Cancel</Button>
              <Button disabled={savingStatement} type="submit" variant="contained">Save Changes</Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
    </PageTransition>
  );
};

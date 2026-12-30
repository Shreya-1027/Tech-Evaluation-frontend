import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import RestartAltOutlinedIcon from '@mui/icons-material/RestartAltOutlined';
import * as XLSX from 'xlsx';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { StatCard } from '../../components/StatCard';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { API_CONFIG, billingApi, BillingStatementApiDto } from '../../services/apiClient';
import { useEmployeeTypeStore } from '../../services/employeeTypeStorage';
import { CurrencyType } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { buildSimplePdfBytes, triggerPdfDownload } from '../../utils/pdfExport';

interface FinanceReportRow {
  id: string;
  evaluatorName: string;
  employmentType: string;
  payModel: string;
  market: string;
  billingMonth: string;
  completedEvaluations: number;
  currency: CurrencyType;
  ratePerEvaluation: number;
  totalPayable: number;
}

function dtoToRow(dto: BillingStatementApiDto): FinanceReportRow {
  const market = dto.currency === 'USD' ? 'US' : dto.currency === 'GBP' ? 'UK' : 'Domestic';
  return {
    id: dto.id,
    evaluatorName: dto.evaluatorName,
    employmentType: dto.employmentType,
    payModel: dto.payModel,
    market,
    billingMonth: dto.billingMonth,
    completedEvaluations: dto.completedEvaluations,
    currency: dto.currency as CurrencyType,
    ratePerEvaluation: dto.ratePerEvaluation,
    totalPayable: dto.totalPayable,
  };
}

export const FinanceReportsView: React.FC = () => {
  const { billingRecords } = useAppState();
  const { showToast } = useToast();
  const [employeeTypes] = useEmployeeTypeStore();

  const [apiRows, setApiRows] = useState<FinanceReportRow[]>([]);
  const [employmentFilter, setEmploymentFilter] = useState('All');
  const [marketFilter, setMarketFilter] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const loadRows = useCallback(async () => {
    if (API_CONFIG.mock) return;
    try {
      const { statements } = await billingApi.listStatements();
      setApiRows(statements.map(dtoToRow));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load billing reports', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const rows: FinanceReportRow[] = useMemo(() => {
    if (!API_CONFIG.mock) return apiRows;
    return billingRecords.map((b) => ({
      id: b.id,
      evaluatorName: b.evaluatorName,
      employmentType: b.employmentType || 'Freelance',
      payModel: b.payrollType === 'Monthly Fixed' ? 'Fixed' : 'Per Completed Interview',
      market: b.market,
      billingMonth: b.billingMonth,
      completedEvaluations: b.completedEvaluations,
      currency: b.currency,
      ratePerEvaluation: b.ratePerEvaluation,
      totalPayable: b.totalPayable,
    }));
  }, [apiRows, billingRecords]);

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (employmentFilter !== 'All' && r.employmentType.toLowerCase() !== employmentFilter.toLowerCase()) {
        return false;
      }
      if (marketFilter === 'US/UK') {
        if (r.market !== 'US' && r.market !== 'UK') return false;
      } else if (marketFilter !== 'All' && r.market !== marketFilter) {
        return false;
      }
      if (fromDate && r.billingMonth < fromDate.slice(0, 7)) return false;
      if (toDate && r.billingMonth > toDate.slice(0, 7)) return false;
      return true;
    });
  }, [employmentFilter, fromDate, marketFilter, rows, toDate]);

  const inrTotal = filteredRows.filter((r) => r.currency === 'INR').reduce((s, r) => s + r.totalPayable, 0);
  const usdTotal = filteredRows.filter((r) => r.currency === 'USD').reduce((s, r) => s + r.totalPayable, 0);
  const gbpTotal = filteredRows.filter((r) => r.currency === 'GBP').reduce((s, r) => s + r.totalPayable, 0);

  const rangeLabel = fromDate || toDate ? `${fromDate || 'start'}_to_${toDate || 'end'}` : 'All_Dates';

  const handleDownloadExcel = () => {
    const data = filteredRows.map((r) => ({
      'Evaluator Name': r.evaluatorName,
      'Employee Type': r.employmentType,
      'Pay Model': r.payModel,
      'Market': r.market,
      'Billing Month': r.billingMonth,
      'Completed Interviews': r.completedEvaluations,
      'Currency': r.currency,
      'Pay Rate': r.ratePerEvaluation,
      'Total Payable': r.totalPayable,
    }));
    const sheet = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Billing Report');
    XLSX.writeFile(wb, `Billing_Finance_Report_${rangeLabel}.xlsx`);
    showToast('Downloaded Excel report', 'success');
  };

  const handleDownloadPdf = () => {
    const lines = [
      { text: 'Billing & Finance Report', bold: true, size: 14 },
      { text: `Range: ${rangeLabel} | Total Records: ${filteredRows.length}`, size: 10 },
      { text: '' },
      ...(filteredRows.length > 0
        ? filteredRows.map((r) => ({
            text: `${r.evaluatorName} | ${r.employmentType} | ${r.billingMonth} | ${r.completedEvaluations} evals | Rate: ${r.currency} ${r.ratePerEvaluation} | Payable: ${r.currency} ${r.totalPayable}`,
          }))
        : [{ text: 'No billing records match the selected filters.' }]),
    ];
    const bytes = buildSimplePdfBytes(lines);
    triggerPdfDownload(bytes, `Billing_Finance_Report_${rangeLabel}.pdf`);
    showToast('Downloaded PDF report', 'success');
  };

  const columns: ColumnDef<FinanceReportRow>[] = [
    {
      id: 'evaluatorName',
      label: 'Evaluator Name',
      sortable: true,
      sortValue: (r) => r.evaluatorName,
      render: (r) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.evaluatorName}</Typography>,
    },
    {
      id: 'employmentType',
      label: 'Employee Type',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 700 }}>{r.employmentType}</Typography>,
    },
    {
      id: 'payModel',
      label: 'Pay Model',
      render: (r) => <Typography variant="caption">{r.payModel}</Typography>,
    },
    {
      id: 'market',
      label: 'Market',
      render: (r) => <Typography variant="caption" sx={{ fontWeight: 600 }}>{r.market}</Typography>,
    },
    {
      id: 'billingMonth',
      label: 'Billing Month',
      sortable: true,
      sortValue: (r) => r.billingMonth,
      render: (r) => <Typography variant="caption" className="font-mono-tabular">{r.billingMonth}</Typography>,
    },
    {
      id: 'completedEvaluations',
      label: 'Completed',
      align: 'right',
      render: (r) => <Typography variant="caption" className="tabular-nums">{r.completedEvaluations}</Typography>,
    },
    {
      id: 'currency',
      label: 'Currency',
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>{r.currency}</Typography>,
    },
    {
      id: 'ratePerEvaluation',
      label: 'Pay Rate',
      align: 'right',
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular">
          {formatCurrency(r.ratePerEvaluation, r.currency)}
        </Typography>
      ),
    },
    {
      id: 'totalPayable',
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
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Billing & Finance Reports
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Export evaluator payable statements in Excel or PDF
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={handleDownloadExcel}>
            Download Excel
          </Button>
          <Button variant="contained" startIcon={<PictureAsPdfOutlinedIcon />} onClick={handleDownloadPdf}>
            Download PDF
          </Button>
        </Box>
      </Box>

      <Box className="metric-grid metrics-3">
        <StatCard label="Domestic Total (INR)" value={formatCurrency(inrTotal, 'INR')} helper="INR payable statements" />
        <StatCard label="US Total (USD)" value={formatCurrency(usdTotal, 'USD')} helper="USD payable statements" />
        <StatCard label="UK Total (GBP)" value={formatCurrency(gbpTotal, 'GBP')} helper="GBP payable statements" />
      </Box>

      <DataTable
        rows={filteredRows}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name..."
        searchFilter={(r, q) => r.evaluatorName.toLowerCase().includes(q) || r.employmentType.toLowerCase().includes(q)}
        toolbarExtras={
          <>
            <TextField
              select
              size="small"
              label="Employee Type"
              value={employmentFilter}
              onChange={(e) => setEmploymentFilter(e.target.value)}
              sx={{ minWidth: 150 }}
            >
              <MenuItem value="All">All Types</MenuItem>
              {employeeTypes.map((t) => (
                <MenuItem key={t.id} value={t.name}>{t.name}</MenuItem>
              ))}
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
                  setEmploymentFilter('All');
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
    </PageTransition>
  );
};

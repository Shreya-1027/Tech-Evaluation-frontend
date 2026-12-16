import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import AddTaskOutlinedIcon from '@mui/icons-material/AddTaskOutlined';
import { useAppState } from '../../context/AppStateContext';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { BillingRecord } from '../../types';
import { exportToExcelXML, formatCurrency } from '../../utils/formatters';

interface BillingManagementPageProps {
  initialTab?: 'all' | 'monthly' | 'verification' | 'payments';
}

export const BillingManagementPage: React.FC<BillingManagementPageProps> = ({
  initialTab = 'all',
}) => {
  const {
    billingRecords,
    generateMonthlyBilling,
    updateBillingStatus,
    updatePaymentStatus,
    addAuditLog,
  } = useAppState();
  const { showToast } = useToast();

  const tabMap = { all: 0, monthly: 2, verification: 3, payments: 4 };
  const [tab, setTab] = useState<number>(tabMap[initialTab]);
  const [marketFilter, setMarketFilter] = useState('All');
  const [payrollFilter, setPayrollFilter] = useState('All');
  const [monthFilter, setMonthFilter] = useState('All');
  const [selectedBilling, setSelectedBilling] = useState<BillingRecord | null>(null);
  const [discrepancyNote, setDiscrepancyNote] = useState('');

  const filteredRecords = useMemo(() => {
    return billingRecords.filter((b) => {
      if (marketFilter === 'US/UK') {
        if (b.market !== 'US' && b.market !== 'UK') return false;
      } else if (marketFilter !== 'All' && b.market !== marketFilter) {
        return false;
      }
      if (monthFilter !== 'All' && b.billingMonth !== monthFilter) return false;
      if (payrollFilter !== 'All' && (b.payrollType || 'Per Evaluation') !== payrollFilter) return false;
      const isFullTime = b.employmentType === 'Full-Time' || b.payrollType === 'Monthly Fixed' || b.payrollType === 'Hybrid';
      if (tab === 0 && isFullTime) return false;
      if (tab === 1 && !isFullTime) return false;
      if (tab === 3 && !['Pending Verification', 'Returned', 'Verified'].includes(b.billingStatus)) {
        return false;
      }
      if (tab === 4 && b.billingStatus !== 'Approved') {
        return false;
      }
      return true;
    });
  }, [billingRecords, marketFilter, monthFilter, payrollFilter, tab]);

  // Separate totals strictly by currency
  const inrTotal = filteredRecords.filter((b) => b.currency === 'INR').reduce((s, b) => s + b.totalPayable, 0);
  const usdTotal = filteredRecords.filter((b) => b.currency === 'USD').reduce((s, b) => s + b.totalPayable, 0);
  const gbpTotal = filteredRecords.filter((b) => b.currency === 'GBP').reduce((s, b) => s + b.totalPayable, 0);

  const handleGenerateDecBilling = () => {
    const created = generateMonthlyBilling('2026-12');
    if (created === 0) {
      showToast('December 2026 billing statements already generated for all evaluators.', 'info');
    } else {
      showToast(`Generated ${created} monthly billing statements for 2026-12`, 'success');
    }
  };

  const handleExportExcel = () => {
    exportToExcelXML(
      `Evaluator_Billing_${monthFilter === 'All' ? 'All_Months' : monthFilter}.xls`,
      'Billing Statements',
      [
        'Billing ID',
        'Evaluator ID',
        'Evaluator Name',
        'Client',
        'Market',
        'Employment Type',
        'Work Mode',
        'Pay Model',
        'Month',
        'Completed',
        'Billable',
        'Rate',
        'Currency',
        'Total Payable',
        'Billing Status',
        'Payment Status',
      ],
      filteredRecords.map((b) => [
        b.id,
        b.evaluatorId,
        b.evaluatorName,
        b.clientName || [...new Set(b.lineItems.map((item) => item.clientName).filter(Boolean))].join(', ') || 'All Clients',
        b.market,
        b.employmentType || 'Freelance',
        b.workMode || 'Remote',
        b.payrollType || 'Per Evaluation',
        b.billingMonth,
        b.completedEvaluations,
        b.billableEvaluations,
        b.ratePerEvaluation,
        b.currency,
        b.totalPayable,
        b.billingStatus,
        b.paymentStatus,
      ])
    );
    addAuditLog({
      action: 'Billing Statement Excel Export',
      module: 'Billing',
      recordReference: monthFilter,
      previousValue: '—',
      updatedValue: `${filteredRecords.length} Rows Exported`,
      details: 'Exported evaluator billing ledger to Excel (.xls)',
    });
    showToast('Exported billing statement to Excel (.xls)', 'success');
  };

  const columns: ColumnDef<BillingRecord>[] = [
    {
      id: 'evaluatorId',
      label: 'Evaluator ID',
      sortable: true,
      sortValue: (r) => r.evaluatorId,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.evaluatorId}
        </Typography>
      ),
    },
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
      id: 'currency',
      label: 'Currency',
      render: (r) => <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700 }}>{r.currency}</Typography>,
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
      id: 'billingStatus',
      label: 'Billing Status',
      render: (r) => <StatusBadge status={r.billingStatus} />,
    },
    {
      id: 'paymentStatus',
      label: 'Payment Status',
      render: (r) => <StatusBadge status={r.paymentStatus} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Button size="small" variant="outlined" onClick={() => setSelectedBilling(r)}>
          Breakdown
        </Button>
      ),
    },
  ];

  const activeBilling = selectedBilling
    ? billingRecords.find((b) => b.id === selectedBilling.id) || selectedBilling
    : null;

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
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" startIcon={<DownloadOutlinedIcon />} onClick={handleExportExcel}>
            Export Excel
          </Button>
          <Button variant="contained" startIcon={<AddTaskOutlinedIcon />} onClick={handleGenerateDecBilling}>
            Generate Dec 2026 Billing
          </Button>
        </Box>
      </Box>

      {/* Currency-Separated KPI Cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 3 }}>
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
          <Tab label="Monthly Ledger" />
          <Tab label="Verification" />
          <Tab label="Payments" />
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
              select
              size="small"
              label="Billing Month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              sx={{ minWidth: 140 }}
            >
              <MenuItem value="All">All Months</MenuItem>
              <MenuItem value="2026-11">2026-11</MenuItem>
              <MenuItem value="2026-12">2026-12</MenuItem>
            </TextField>
          </>
        }
      />

      {/* Evaluator-wise Billing Breakdown & Audit Dialog */}
      <Dialog open={Boolean(activeBilling)} onClose={() => setSelectedBilling(null)} maxWidth="md" fullWidth>
        {activeBilling && (
          <>
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {activeBilling.evaluatorName} — {activeBilling.billingMonth}
                </Typography>
                <Typography variant="caption" className="font-mono-tabular" sx={{ color: 'var(--color-text-secondary)' }}>
                  {activeBilling.id} · {activeBilling.market} · Rate: {formatCurrency(activeBilling.ratePerEvaluation, activeBilling.currency)}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <StatusBadge status={activeBilling.billingStatus} />
                <StatusBadge status={activeBilling.paymentStatus} />
              </Box>
            </DialogTitle>
            <Divider />
            <DialogContent sx={{ py: 2.5 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 1.25, mb: 2.5 }}>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary">Pay model</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{activeBilling.payrollType || 'Per Evaluation'}</Typography>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary">Approved evaluations</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{activeBilling.billableEvaluations}</Typography>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary">Rate</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {activeBilling.payrollType === 'Monthly Fixed'
                      ? `${formatCurrency(activeBilling.monthlySalary || activeBilling.totalPayable, activeBilling.currency)} / month`
                      : `${formatCurrency(activeBilling.ratePerEvaluation, activeBilling.currency)} / evaluation`}
                  </Typography>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1.25 }}>
                  <Typography variant="caption" color="text.secondary">Total payable</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>{formatCurrency(activeBilling.totalPayable, activeBilling.currency)}</Typography>
                </Paper>
              </Box>
              {activeBilling.discrepancyCount > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  {activeBilling.discrepancyCount} billing discrepancy flagged. Ineligible or unapproved evaluations are excluded from Total Payable.
                </Alert>
              )}

              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>
                Evaluation Line Items
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2.5 }}>
                {activeBilling.lineItems.map((item) => (
                  <Box
                    key={item.evaluationId}
                    sx={{
                      p: 1.5,
                      borderRadius: '8px',
                      border: `1px solid ${item.eligible ? 'var(--color-border)' : 'var(--color-error-border)'}`,
                      backgroundColor: item.eligible ? 'var(--color-bg-subtle)' : 'var(--color-error-soft)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 1.5,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {item.evaluationId} — {item.candidateName}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                        Completed: {item.completedDate} {item.discrepancyNote ? `· ${item.discrepancyNote}` : ''}
                      </Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                        {item.eligible ? formatCurrency(item.rate, activeBilling.currency) : 'Excluded'}
                      </Typography>
                    </Box>
                  </Box>
                ))}
              </Box>

              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                Auditor Notes
              </Typography>
              <Box sx={{ mb: 2 }}>
                {activeBilling.auditNotes.map((n, i) => (
                  <Typography key={i} variant="caption" sx={{ display: 'block', color: 'var(--color-text-muted)', mb: 0.4 }}>
                    • {n}
                  </Typography>
                ))}
              </Box>

              <TextField
                label="Add Verification / Discrepancy Note"
                size="small"
                fullWidth
                value={discrepancyNote}
                onChange={(e) => setDiscrepancyNote(e.target.value)}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5, flexWrap: 'wrap', gap: 1 }}>
              <Button onClick={() => setSelectedBilling(null)}>Close</Button>
              {activeBilling.billingStatus === 'Pending Verification' && (
                <>
                  <Button
                    variant="outlined"
                    color="error"
                    onClick={() => {
                      updateBillingStatus(activeBilling.id, 'Returned', discrepancyNote || 'Returned for discrepancy check.');
                      setDiscrepancyNote('');
                      showToast('Billing statement returned for review', 'info');
                    }}
                  >
                    Return
                  </Button>
                  <Button
                    variant="contained"
                    onClick={() => {
                      updateBillingStatus(activeBilling.id, 'Verified', discrepancyNote || 'Verified eligible counts.');
                      setDiscrepancyNote('');
                      showToast('Billing statement verified', 'success');
                    }}
                  >
                    Verify Billing
                  </Button>
                </>
              )}
              {activeBilling.billingStatus === 'Verified' && (
                <Button
                  variant="contained"
                  onClick={() => {
                    updateBillingStatus(activeBilling.id, 'Approved', discrepancyNote || 'Approved for disbursement.');
                    setDiscrepancyNote('');
                    showToast('Billing approved for payout', 'success');
                  }}
                >
                  Approve Billing
                </Button>
              )}
              {activeBilling.billingStatus === 'Approved' && activeBilling.paymentStatus !== 'Paid' && (
                <Button
                  variant="contained"
                  color="success"
                  onClick={() => {
                    updatePaymentStatus(activeBilling.id, 'Paid');
                    showToast('Marked payment as Paid', 'success');
                  }}
                >
                  Mark Payment Paid
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </PageTransition>
  );
};

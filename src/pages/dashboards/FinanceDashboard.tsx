import React from 'react';
import { Box, Button, Paper, Typography } from '@mui/material';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import PendingActionsOutlinedIcon from '@mui/icons-material/PendingActionsOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAppTheme } from '../../context/ThemeContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { formatCurrency } from '../../utils/formatters';

export const FinanceDashboard: React.FC = () => {
  const { billingRecords } = useAppState();
  const { tokens } = useAppTheme();
  const navigate = useNavigate();

  const totalBillable = billingRecords.reduce((acc, b) => acc + b.billableEvaluations, 0);
  const pendingVerification = billingRecords.filter((b) => b.billingStatus === 'Pending Verification').length;
  const approvedBilling = billingRecords.filter((b) => b.billingStatus === 'Approved').length;
  const pendingPayments = billingRecords.filter((b) => b.paymentStatus !== 'Paid').length;
  const completedPayments = billingRecords.filter((b) => b.paymentStatus === 'Paid').length;

  // Strictly separate totals by INR, USD, GBP — never combine without conversion rules
  const inrTotal = billingRecords.filter((b) => b.currency === 'INR').reduce((s, b) => s + b.totalPayable, 0);
  const usdTotal = billingRecords.filter((b) => b.currency === 'USD').reduce((s, b) => s + b.totalPayable, 0);
  const gbpTotal = billingRecords.filter((b) => b.currency === 'GBP').reduce((s, b) => s + b.totalPayable, 0);

  const freelancerCounts = billingRecords.map((b) => ({
    name: b.evaluatorName.split(' ')[0],
    billable: b.billableEvaluations,
  }));

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Finance & Billing Auditor Portal
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Verify billable evaluations, review discrepancies, and settle freelancer invoices across INR, USD, and GBP
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.25 }}>
          <Button variant="outlined" onClick={() => navigate('/audit-logs')}>
            Billing Audit History
          </Button>
          <Button variant="contained" onClick={() => navigate('/billing')}>
            Manage Billing Ledger
          </Button>
        </Box>
      </Box>

      {/* Currency-Separated Billing Summary Row */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
          gap: 2,
          mb: 2.5,
        }}
      >
        <StatCard
          label="Monthly Billing — Domestic (INR)"
          value={formatCurrency(inrTotal, 'INR')}
          helper="Indian freelance evaluators · Separate ledger"
          icon={<ReceiptLongOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/billing')}
        />
        <StatCard
          label="Monthly Billing — US (USD)"
          value={formatCurrency(usdTotal, 'USD')}
          helper="US freelance evaluators · Separate ledger"
          icon={<ReceiptLongOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/billing')}
        />
        <StatCard
          label="Monthly Billing — UK (GBP)"
          value={formatCurrency(gbpTotal, 'GBP')}
          helper="UK freelance evaluators · Separate ledger"
          icon={<ReceiptLongOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/billing')}
        />
      </Box>

      {/* Operational Billing Counters */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard label="Total Billable Evals" value={totalBillable} icon={<CheckCircleOutlineIcon fontSize="small" />} />
        <StatCard label="Pending Verification" value={pendingVerification} icon={<PendingActionsOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/billing/verification')} />
        <StatCard label="Approved Billing" value={approvedBilling} icon={<VerifiedOutlinedIcon fontSize="small" />} accentTone="success" />
        <StatCard label="Pending Payments" value={pendingPayments} icon={<PaymentsOutlinedIcon fontSize="small" />} accentTone="pending" onClick={() => navigate('/billing/payments')} />
        <StatCard label="Completed Payments" value={completedPayments} icon={<PaymentsOutlinedIcon fontSize="small" />} accentTone="success" />
      </Box>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1.3fr' }, gap: 2.5 }}>
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Billable Evaluations by Freelancer
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Verified eligible evaluation volume
          </Typography>
          <Box sx={{ height: 250 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={freelancerCounts}>
                <CartesianGrid strokeDasharray="3 3" stroke={tokens.border} />
                <XAxis dataKey="name" stroke={tokens.textSecondary} fontSize={12} />
                <YAxis stroke={tokens.textSecondary} fontSize={12} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: tokens.glassOverlayBg,
                    backdropFilter: 'blur(14px) saturate(160%)',
                    border: `1px solid ${tokens.glassBorder}`,
                    borderRadius: '10px',
                    color: tokens.textPrimary,
                    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.2)',
                  }}
                />
                <Bar dataKey="billable" name="Billable Evaluations" fill={tokens.primary} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
            Freelancer-wise Billing Summary
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {billingRecords.slice(0, 6).map((rec) => (
              <Box
                key={rec.id}
                onClick={() => navigate('/billing')}
                sx={{
                  p: 1.5,
                  borderRadius: '8px',
                  border: '1px solid var(--color-border-subtle)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  '&:hover': { borderColor: 'var(--color-secondary)' },
                }}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{rec.evaluatorName}</Typography>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                    {rec.market} · {rec.billableEvaluations} billable · {rec.billingMonth}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                    {formatCurrency(rec.totalPayable, rec.currency)}
                  </Typography>
                  <Box sx={{ mt: 0.4 }}>
                    <StatusBadge status={rec.billingStatus} />
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      </Box>
    </PageTransition>
  );
};

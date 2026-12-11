import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutlineOutlined';
import SupervisorAccountOutlinedIcon from '@mui/icons-material/SupervisorAccountOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import { useAppState } from '../../context/AppStateContext';
import { useAppTheme } from '../../context/ThemeContext';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { CurrencyType, UserRole } from '../../types';

export const MainAdminDashboard: React.FC = () => {
  const {
    users,
    candidates,
    evaluators,
    evaluations,
    billingRecords,
  } = useAppState();
  const { tokens } = useAppTheme();
  const navigate = useNavigate();
  const [billingCurrencyView, setBillingCurrencyView] = useState<CurrencyType>('INR');

  const tooltipStyle = {
    backgroundColor: tokens.glassOverlayBg,
    backdropFilter: 'blur(14px) saturate(160%)',
    border: `1px solid ${tokens.glassBorder}`,
    borderRadius: '10px',
    color: tokens.textPrimary,
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.2)',
  };

  const recruiterCount = users.filter((u) => u.role === UserRole.RECRUITER).length;
  const availableEvaluators = evaluators.filter((e) => e.availableToday).length;
  const scheduledEvals = evaluations.filter((e) => e.status === 'Scheduled').length;
  const monthlyTrendData = useMemo(() => {
    const counts = new Map<string, number>();
    evaluations.forEach(({ requestedAt }) => {
      const month = requestedAt.slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
    });
    return [...counts.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .slice(-6)
      .map(([month, count]) => ({ month, count }));
  }, [evaluations]);

  const statusDistData = useMemo(() => {
    const groups: Record<string, number> = {
      'Requested / Pending': 0,
      Scheduled: 0,
      'Feedback & Review': 0,
      'Approved / Done': 0,
      'Cancelled / Correction': 0,
    };
    evaluations.forEach((ev) => {
      if (['Evaluation Requested', 'Pending Assignment', 'Assigned'].includes(ev.status)) {
        groups['Requested / Pending'] += 1;
      } else if (ev.status === 'Scheduled' || ev.status === 'Awaiting Feedback') {
        groups['Scheduled'] += 1;
      } else if (['Feedback Submitted', 'Under Review'].includes(ev.status)) {
        groups['Feedback & Review'] += 1;
      } else if (['Approved', 'Report Generated', 'Completed'].includes(ev.status)) {
        groups['Approved / Done'] += 1;
      } else {
        groups['Cancelled / Correction'] += 1;
      }
    });
    return Object.entries(groups).map(([name, value]) => ({ name, value }));
  }, [evaluations]);

  const marketData = useMemo(() => {
    const map: Record<string, number> = { Domestic: 0, US: 0, UK: 0 };
    evaluations.forEach((ev) => {
      map[ev.market] = (map[ev.market] || 0) + 1;
    });
    return Object.entries(map).map(([market, count]) => ({ market, count }));
  }, [evaluations]);

  const departmentData = useMemo(() => {
    const map: Record<string, number> = {};
    evaluations.forEach((ev) => {
      map[ev.department] = (map[ev.department] || 0) + 1;
    });
    return Object.entries(map).map(([department, count]) => ({
      department: department.replace(' & ', '/').replace(' Engineering', ''),
      count,
    }));
  }, [evaluations]);

  const evaluatorWorkloadData = evaluators.slice(0, 6).map((e) => ({
    name: e.name.split(' ')[0],
    assigned: e.currentLoad,
    capacity: e.maxWeeklyLoad,
  }));

  const billingTrend = useMemo(() => {
    const totals = new Map<string, number>();
    billingRecords.forEach(({ billingMonth, currency, totalPayable }) => {
      if (currency !== billingCurrencyView) return;
      totals.set(billingMonth, (totals.get(billingMonth) ?? 0) + totalPayable);
    });
    return [...totals.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([month, amount]) => ({ month, amount }));
  }, [billingCurrencyView, billingRecords]);

  const requests = evaluations.filter(
    ({ status }) => status === 'Evaluation Requested' || status === 'Pending Assignment',
  );

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Executive Operations Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Evaluation activity, evaluator capacity, and billing across Domestic, US, and UK markets
          </Typography>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            lg: 'repeat(5, 1fr)',
          },
          gap: 2,
          mb: 3,
        }}
      >
        <StatCard
          label="Total Candidates"
          value={candidates.length}
          helper="Across 6 active clients"
          icon={<BadgeOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/candidates')}
        />
        <StatCard
          label="Total Recruiters"
          value={recruiterCount}
          helper="Domestic, US & UK"
          icon={<PeopleOutlineIcon fontSize="small" />}
          onClick={() => navigate('/users')}
        />
        <StatCard
          label="Technical Evaluators"
          value={evaluators.length}
          helper={`${availableEvaluators} available today`}
          icon={<SupervisorAccountOutlinedIcon fontSize="small" />}
          onClick={() => navigate('/evaluators')}
        />
        <StatCard
          label="Available Evaluators"
          value={availableEvaluators}
          helper="Ready for scheduling"
          icon={<EventAvailableOutlinedIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Scheduled Evaluations"
          value={scheduledEvals}
          helper="Confirmed slots"
          icon={<CalendarMonthOutlinedIcon fontSize="small" />}
        />
      </Box>

      {/* Interactive Charts Row 1 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' },
          gap: 2.5,
          mb: 2.5,
        }}
      >
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Monthly Evaluation Requests
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Request volume by month
          </Typography>
          <Box sx={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke={tokens.border} />
                <XAxis dataKey="month" stroke={tokens.textSecondary} fontSize={12} />
                <YAxis stroke={tokens.textSecondary} fontSize={12} />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Requests"
                  stroke={tokens.primary}
                  fill={tokens.secondary}
                  fillOpacity={0.38}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Evaluation Status Distribution
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Active lifecycle stage breakdown
          </Typography>
          <Box sx={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusDistData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {statusDistData.map((_, idx) => (
                    <Cell key={idx} fill={tokens.chartPalette[idx % tokens.chartPalette.length]} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </Box>
        </Paper>
      </Box>

      {/* Interactive Charts Row 2 */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', xl: 'repeat(3, 1fr)' },
          gap: 2.5,
          mb: 3,
        }}
      >
        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Market-wise & Department Evaluations
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Volume by region and engineering practice
          </Typography>
          <Box sx={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentData}>
                <CartesianGrid strokeDasharray="3 3" stroke={tokens.border} />
                <XAxis dataKey="department" stroke={tokens.textSecondary} fontSize={11} />
                <YAxis stroke={tokens.textSecondary} fontSize={11} />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Evaluations" fill={tokens.primary} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
          <Divider sx={{ my: 1.5 }} />
          <Box sx={{ display: 'flex', justifyContent: 'space-around' }}>
            {marketData.map((m) => (
              <Box key={m.market} sx={{ textAlign: 'center' }}>
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>{m.market}</Typography>
                <Typography variant="subtitle2" className="tabular-nums" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                  {m.count}
                </Typography>
              </Box>
            ))}
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Evaluator Workload vs. Capacity
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Weekly assigned slots compared to max cap
          </Typography>
          <Box sx={{ height: 245 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={evaluatorWorkloadData}>
                <CartesianGrid strokeDasharray="3 3" stroke={tokens.border} />
                <XAxis dataKey="name" stroke={tokens.textSecondary} fontSize={11} />
                <YAxis stroke={tokens.textSecondary} fontSize={11} />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Legend />
                <Bar dataKey="assigned" name="Assigned" fill={tokens.primary} radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" name="Weekly Cap" fill={tokens.secondary} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Paper>

        <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Monthly Billing Trends
              </Typography>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)' }}>
                Separated strictly by currency
              </Typography>
            </Box>
            <TextField
              select
              size="small"
              value={billingCurrencyView}
              onChange={(e) => setBillingCurrencyView(e.target.value as CurrencyType)}
              sx={{ minWidth: 92 }}
            >
              <MenuItem value="INR">INR</MenuItem>
              <MenuItem value="USD">USD ($)</MenuItem>
              <MenuItem value="GBP">GBP</MenuItem>
            </TextField>
          </Box>
          <Box sx={{ height: 235 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={billingTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke={tokens.border} />
                <XAxis dataKey="month" stroke={tokens.textSecondary} fontSize={11} />
                <YAxis stroke={tokens.textSecondary} fontSize={11} />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Bar dataKey="amount" name={`Payable (${billingCurrencyView})`} fill={tokens.success} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </Paper>
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1.5 }}>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
          Evaluation Requests
        </Typography>
        <Button component={Link} to="/assignments" variant="outlined">
          Manage Assignments
        </Button>
      </Box>
      <Paper sx={{ p: 2.5, border: '1px solid var(--color-border)', borderRadius: '10px' }}>
        {requests.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            No evaluation requests are awaiting assignment.
          </Typography>
        ) : (
          <Box component="ul" sx={{ display: 'grid', gap: 1.5, listStyle: 'none', m: 0, p: 0 }}>
            {requests.map((request) => (
              <Box
                component="li"
                key={request.id}
                sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border-subtle)' }}
              >
                <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{request.candidateName}</Typography>
                  <StatusBadge status={request.status} />
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {request.department} &middot; {request.market} &middot; {request.clientName}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </Paper>
    </PageTransition>
  );
};

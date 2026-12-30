import { ChartFrame } from '../../components/ChartFrame';
import { useAuth } from '../../context/AuthContext';
import { canAccessRoute, routePermissions } from '../../routes/routePermissions';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  LinearProgress,
  Box,
  Button,
  Divider,
  MenuItem,
  Paper,
  TextField,
  Typography,
  useMediaQuery,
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
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import { adminApi, type SuperadminDashboard } from '../../services/apiClient';
import { useAppTheme } from '../../context/ThemeContext';
import { StatCard } from '../../components/StatCard';
import { PageTransition } from '../../components/PageTransition';
import { CurrencyType } from '../../types';

export const MainAdminDashboard: React.FC = () => {
  const [data, setData] = useState<SuperadminDashboard | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const { tokens } = useAppTheme();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [billingCurrencyView, setBillingCurrencyView] = useState<CurrencyType>('INR');
  const shortScreen = useMediaQuery('(max-height: 570px), (max-width: 599px) and (max-height: 700px)');
  const [selection, setSelection] = useState('summary');
  const panel = !shortScreen && selection === 'summary' ? 'requests' : selection;
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const invalidRange = Boolean(from && to && from > to);
  const filtered = Boolean(from || to) && !invalidRange;
  const dateFrom = invalidRange ? '' : from;
  const dateTo = invalidRange ? '' : to;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    adminApi.superadminDashboard(dateFrom, dateTo)
      .then(result => { if (active) setData(result); })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [dateFrom, dateTo]);

  const tooltipStyle = {
    backgroundColor: tokens.glassOverlayBg,
    backdropFilter: 'blur(14px) saturate(160%)',
    border: `1px solid ${tokens.glassBorder}`,
    borderRadius: '10px',
    color: tokens.textPrimary,
    boxShadow: tokens.glassShadow,
  };

  const { monthlyTrendData = [], teamData = [], marketData = [],
    evaluatorWorkloadData = [], billingRecords = [], statuses = {} } = data ?? {};
  const billingTrend = billingRecords.filter(row => row.currency === billingCurrencyView);
  const groups: Record<string, number> = {
    'Requested / Pending': 0,
    Scheduled: 0,
    'Feedback & Review': 0,
    'Approved / Done': 0,
    'Cancelled / Correction': 0,
  };
  for (const [status, count] of Object.entries(statuses)) {
    if (['Evaluation Requested', 'Pending Assignment', 'Assigned', 'Draft'].includes(status)) {
      groups['Requested / Pending'] += count;
    } else if (['Scheduled', 'In Progress', 'Swap Requested', 'Reschedule Requested'].includes(status)) {
      groups.Scheduled += count;
    } else if (['Feedback Submitted', 'Under Review', 'Awaiting Feedback', 'Report Pending'].includes(status)) {
      groups['Feedback & Review'] += count;
    } else if (['Approved', 'Report Generated', 'Completed', 'Forwarded to Recruiter'].includes(status)) {
      groups['Approved / Done'] += count;
    } else {
      groups['Cancelled / Correction'] += count;
    }
  }
  const statusDistData = Object.entries(groups).map(([name, value]) => ({ name, value }));

  return (
    <PageTransition>
      <Box className="admin-overview" data-panel={panel}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}>
        <Box>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Executive Operations Dashboard
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Evaluation activity, evaluator capacity, and billing across Domestic and US/UK markets
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, alignItems: 'center', maxWidth: '100%' }}>
          <TextField type="date" size="small" label="From" value={from}
            onChange={event => setFrom(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: to || undefined } }}
            sx={{ flex: '1 1 160px' }} />
          <TextField type="date" size="small" label="To" value={to} error={invalidRange}
            onChange={event => setTo(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: from || undefined } }}
            sx={{ flex: '1 1 160px' }} />
          <Button disabled={!from && !to} onClick={() => { setFrom(''); setTo(''); }}>Reset</Button>
        </Box>
        {(invalidRange || (filtered && data && !loading && !error)) && (
          <Typography role="status" variant="body2" color={invalidRange ? 'error' : 'text.secondary'} sx={{ width: '100%' }}>
            {invalidRange || !data
              ? 'End date must be on or after the start date. Showing all dates.'
              : `${data.requestCount} evaluation requests by request date (IST). Staffing and workload show current figures. Billing includes full months.`}
          </Typography>
        )}
      </Box>

      {loading ? <LinearProgress aria-label="Loading dashboard" /> : error ? (
        <Alert severity="error">{error}</Alert>
      ) : data && <>
      <Box className="metric-grid metrics-5">
        <StatCard
          label={filtered ? 'Candidates with Requests' : 'Total Candidates'}
          value={data.candidateCount}
          helper={filtered ? 'Unique candidates in range' : `Across ${data.activeClients} active client${data.activeClients === 1 ? '' : 's'}`}
          icon={<BadgeOutlinedIcon fontSize="small" />}
          accentTone="pink"
          onClick={() => navigate('/candidates')}
        />
        <StatCard
          label="Total Recruiters"
          value={data.recruiterCount}
          helper="Domestic & US/UK"
          icon={<PeopleOutlineIcon fontSize="small" />}
          onClick={() => navigate('/users')}
        />
        <StatCard
          label="Technical Evaluators"
          value={data.evaluatorCount}
          helper={`${data.availableEvaluators} marked available`}
          icon={<SupervisorAccountOutlinedIcon fontSize="small" />}
          onClick={canAccessRoute(routePermissions['/evaluators'], hasPermission) ? () => navigate('/evaluators') : undefined}
        />
        <StatCard
          label="Available Evaluators"
          value={data.availableEvaluators}
          helper="Active and marked available"
          icon={<EventAvailableOutlinedIcon fontSize="small" />}
          accentTone="success"
        />
        <StatCard
          label="Scheduled Evaluations"
          value={data.scheduledEvals}
          helper="Confirmed slots"
          icon={<CalendarMonthOutlinedIcon fontSize="small" />}
          accentTone="info"
        />
      </Box>

      <TextField className="panel-picker" select size="small" label="Dashboard view" value={panel}
        onChange={event => setSelection(event.target.value)}>
        {shortScreen && <MenuItem value="summary">Key metrics</MenuItem>}
        <MenuItem value="requests">Monthly Evaluation Requests</MenuItem>
        <MenuItem value="status">Evaluation Status Distribution</MenuItem>
        <MenuItem value="teams">Evaluations by Team and Market</MenuItem>
        <MenuItem value="workload">Evaluator Workload vs. Capacity</MenuItem>
        <MenuItem value="billing">Monthly Billing Trends</MenuItem>
      </TextField>

      {/* Interactive Charts Row 1 */}
      <Box className="chart-row"
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: monthlyTrendData.length === 1 ? '1fr 1.5fr' : '1.4fr 1fr' },
          gap: 2,
          mb: 2,
        }}
      >
        <Paper className="panel-requests" sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Monthly Evaluation Requests
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Request volume by month
          </Typography>
          {monthlyTrendData.length === 1 ? (
            <Box className="month-summary" sx={{ p: 2.5, borderRadius: '14px', background: tokens.primarySoftBg }}>
              <Typography variant="subtitle2" color="text.secondary">
                {new Date(monthlyTrendData[0].month + '-01T00:00:00').toLocaleDateString('en', { month: 'long', year: 'numeric' })}
              </Typography>
              <Typography sx={{ fontSize: '2.5rem', fontWeight: 750, color: tokens.primary }}>
                {monthlyTrendData[0].count.toLocaleString()}
              </Typography>
              <Typography variant="body2">Evaluation requests</Typography>
            </Box>
          ) : (
            <ChartFrame fill count={monthlyTrendData.length}>
              <AreaChart data={monthlyTrendData}>
                <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={tokens.border} />
                <XAxis tickLine={false} minTickGap={12} dataKey="month" stroke={tokens.textSecondary} fontSize={12} />
                <YAxis width="auto" tickLine={false} axisLine={false} stroke={tokens.textSecondary} fontSize={12} />
                <RechartsTooltip contentStyle={tooltipStyle} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="count"
                  name="Requests"
                  stroke={tokens.primary}
                  fill={tokens.secondary}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              </AreaChart>
            </ChartFrame>
          )}
        </Paper>

        <Paper className="panel-status" sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Evaluation Status Distribution
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Active lifecycle stage breakdown
          </Typography>
          <Box className="status-breakdown" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(125px, 1fr) 1.3fr' }, alignItems: 'center', gap: 1 }}>
            <ChartFrame fill count={data.requestCount} height={160}>
              <PieChart>
                <Pie data={statusDistData} dataKey="value" nameKey="name" isAnimationActive={false}
                  innerRadius="64%" outerRadius="94%" cornerRadius={4} stroke="none" paddingAngle={2}>
                  {statusDistData.map(({ name }, index) => (
                    <Cell key={name} fill={tokens.chartPalette[index]} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ChartFrame>
            <Box>
              {statusDistData.map(({ name, value }, index) => (
                <Box key={name} sx={{ display: 'flex', gap: 1, alignItems: 'center', py: 0.5 }}>
                  <Box sx={{ width: 9, height: 9, borderRadius: '50%', flexShrink: 0, bgcolor: tokens.chartPalette[index] }} />
                  <Typography variant="caption" sx={{ flex: 1 }}>{name}</Typography>
                  <Typography variant="subtitle2" className="tabular-nums">{value}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        </Paper>
      </Box>

      {/* Interactive Charts Row 2 */}
      <Box className="chart-row"
        sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          '@container (min-width: 680px)': {
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            '& > :last-child': { gridColumn: '1 / -1' },
          },
          '@container (min-width: 1080px)': {
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            '& > :last-child': { gridColumn: 'auto' },
          },
          gap: 2,
          mb: 2,
        }}
      >
        <Paper className="panel-teams" sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Evaluations by Team and Market
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Volume by team and region
          </Typography>
          <ChartFrame fill count={teamData.length} height={164}>
            <BarChart data={teamData}>
              <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={tokens.border} />
              <XAxis tickLine={false} minTickGap={12} dataKey="team" stroke={tokens.textSecondary} fontSize={11} />
              <YAxis width="auto" tickLine={false} axisLine={false} stroke={tokens.textSecondary} fontSize={11} />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar isAnimationActive={false} dataKey="count" name="Evaluations" fill={tokens.primary} maxBarSize={42} radius={[7, 7, 0, 0]} />
            </BarChart>
          </ChartFrame>
          <Divider sx={{ my: 1.5 }} />
          <Box className="market-summary" sx={{ display: 'flex', justifyContent: 'space-around' }}>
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

        <Paper className="panel-workload" sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            Evaluator Workload vs. Capacity
          </Typography>
          <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
            Weekly assigned slots compared to max cap
          </Typography>
          <ChartFrame fill count={evaluatorWorkloadData.length} height={210}>
            <BarChart data={evaluatorWorkloadData}>
              <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={tokens.border} />
              <XAxis tickLine={false} minTickGap={12} dataKey="name" stroke={tokens.textSecondary} fontSize={11} />
              <YAxis width="auto" tickLine={false} axisLine={false} stroke={tokens.textSecondary} fontSize={11} />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
              <Bar isAnimationActive={false} dataKey="assigned" name="Assigned" fill={tokens.primary} maxBarSize={42} radius={[7, 7, 0, 0]} />
              <Bar isAnimationActive={false} dataKey="capacity" name="Weekly Cap" fill={tokens.secondary} maxBarSize={42} radius={[7, 7, 0, 0]} />
            </BarChart>
          </ChartFrame>
        </Paper>

        <Paper className="panel-billing" sx={{ p: 2, minWidth: 0, border: '1px solid var(--color-glass-border)', borderRadius: '18px' }}>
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
          <ChartFrame fill count={billingTrend.length} height={210}>
            <BarChart data={billingTrend}>
              <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={tokens.border} />
              <XAxis tickLine={false} minTickGap={12} dataKey="month" stroke={tokens.textSecondary} fontSize={11} />
              <YAxis width="auto" tickLine={false} axisLine={false} stroke={tokens.textSecondary} fontSize={11} />
              <RechartsTooltip contentStyle={tooltipStyle} />
              <Bar isAnimationActive={false} dataKey="amount" name={`Payable (${billingCurrencyView})`} fill={tokens.success} maxBarSize={42} radius={[7, 7, 0, 0]} />
            </BarChart>
          </ChartFrame>
        </Paper>
      </Box>

      </>}
      </Box>
    </PageTransition>
  );
};

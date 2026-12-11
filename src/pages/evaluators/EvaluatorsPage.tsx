import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { StatusBadge } from '../../components/StatusBadge';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, ExpertiseLevel, MarketType } from '../../types';
import { ALL_TIMEZONES } from '../../utils/formatters';

export const EvaluatorsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedEvaluator, setSelectedEvaluator] = useState<EvaluatorProfileDto | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('+91 98100 00000');
  const [department, setDepartment] = useState('Backend Engineering');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [overallExp, setOverallExp] = useState(6);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [primarySkillName, setPrimarySkillName] = useState('Python');
  const [primarySkillExp, setPrimarySkillExp] = useState(5);

  const loadEvaluators = useCallback(async () => {
    try {
      const res = await evaluatorsApi.list();
      setEvaluators(res.evaluators);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load evaluators', 'error');
    }
  }, [showToast]);

  useEffect(() => {
    void loadEvaluators();
  }, [loadEvaluators]);

  const filtered = useMemo(
    () => evaluators.filter((ev) => statusFilter === 'All' || ev.availabilityStatus === statusFilter),
    [evaluators, statusFilter]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      showToast('Valid name and email are required', 'error');
      return;
    }
    try {
      await evaluatorsApi.create({
        name: name.trim(),
        email: email.trim(),
        employeeId: employeeId.trim() || undefined,
        contactNumber: contactNumber.trim(),
        department,
        market,
        timezone,
        overallExperienceYears: Number(overallExp),
        expertiseLevel,
        skillsets: primarySkillName.trim()
          ? [
              {
                skillName: primarySkillName.trim(),
                experienceYears: Number(primarySkillExp),
                expertiseLevel,
                isPrimary: true,
                preferenceRank: 1,
              },
            ]
          : [],
      });
      showToast(`Added evaluator ${name.trim()}`, 'success');
      setAddOpen(false);
      setName('');
      setEmail('');
      setEmployeeId('');
      await loadEvaluators();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create evaluator', 'error');
    }
  };

  const columns: ColumnDef<EvaluatorProfileDto>[] = [
    {
      id: 'empId',
      label: 'Employee ID',
      sortable: true,
      sortValue: (r) => r.employeeId,
      render: (r) => (
        <Typography variant="caption" className="font-mono-tabular" sx={{ fontWeight: 700, color: 'var(--color-primary)' }}>
          {r.employeeId}
        </Typography>
      ),
    },
    {
      id: 'name',
      label: 'Evaluator',
      sortable: true,
      sortValue: (r) => r.name,
      minWidth: 185,
      render: (r) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.name}</Typography>
          <Typography variant="caption" color="text.secondary">{r.email} · {r.contactNumber}</Typography>
        </Box>
      ),
    },
    {
      id: 'skills',
      label: 'Ranked Skillsets & Per-Skill Exp',
      minWidth: 260,
      render: (r) => (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {r.skillsets.slice(0, 4).map((s) => (
            <Chip
              key={s.id}
              size="small"
              variant={s.preferenceRank === 1 ? 'filled' : 'outlined'}
              color={s.preferenceRank === 1 ? 'primary' : 'default'}
              label={`#${s.preferenceRank} ${s.skillName} (${s.experienceYears}y)`}
            />
          ))}
        </Box>
      ),
    },
    {
      id: 'schedule',
      label: 'Working Hours & TZ',
      render: (r) => (
        <Box>
          <Typography variant="caption" sx={{ fontWeight: 600, display: 'block' }}>
            {r.workingHoursStart}–{r.workingHoursEnd} ({r.workingDays.length}d/wk)
          </Typography>
          <Typography variant="caption" color="text.secondary">{r.timezone}</Typography>
        </Box>
      ),
    },
    {
      id: 'status',
      label: 'Availability',
      render: (r) => <StatusBadge status={r.availabilityStatus} />,
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Inspect profile & skillsets">
            <IconButton size="small" onClick={() => setSelectedEvaluator(r)}>
              <VisibilityOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button size="small" variant="outlined" onClick={() => navigate(`/availability?evaluatorId=${r.id}`)}>
            Availability
          </Button>
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            Technical Evaluators Directory
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage evaluator profiles, individual skillset experience durations, preference rankings, working hours, and availability
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setAddOpen(true)}>
          Add Evaluator
        </Button>
      </Box>

      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name, employee ID, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.employeeId.toLowerCase().includes(q) ||
          r.skillsets.some((s) => s.skillName.toLowerCase().includes(q))
        }
        toolbarExtras={
          <TextField select size="small" label="Availability" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ minWidth: 165 }}>
            {['All', 'Available', 'Unavailable', 'Busy'].map((s) => (
              <MenuItem key={s} value={s}>{s}</MenuItem>
            ))}
          </TextField>
        }
      />

      <Drawer anchor="right" open={Boolean(selectedEvaluator)} onClose={() => setSelectedEvaluator(null)}>
        {selectedEvaluator && (
          <Box sx={{ width: { xs: 330, sm: 440 }, p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{selectedEvaluator.name}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedEvaluator.employeeId} · {selectedEvaluator.department} · {selectedEvaluator.timezone}
                </Typography>
              </Box>
              <StatusBadge status={selectedEvaluator.availabilityStatus} />
            </Box>
            <Typography variant="body2" color="text.secondary">{selectedEvaluator.bio}</Typography>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Skillsets, Individual Experience & Preference Rankings
            </Typography>
            {selectedEvaluator.skillsets.map((s) => (
              <Box key={s.id} sx={{ p: 1.25, borderRadius: '8px', border: '1px solid var(--color-border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>#{s.preferenceRank} {s.skillName}</Typography>
                  <Typography variant="caption" color="text.secondary">{s.isPrimary ? 'Primary' : 'Secondary'} · {s.expertiseLevel}</Typography>
                </Box>
                <Chip size="small" label={`${s.experienceYears} yrs`} />
              </Box>
            ))}
            <Box sx={{ display: 'flex', gap: 1.25, mt: 1 }}>
              <Button variant="outlined" fullWidth onClick={() => navigate('/skillsets')}>
                Manage Skillsets
              </Button>
              <Button variant="contained" fullWidth onClick={() => navigate(`/availability?evaluatorId=${selectedEvaluator.id}`)}>
                Manage Availability
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleCreate}>
          <DialogTitle sx={{ fontWeight: 700 }}>Add Technical Evaluator</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Evaluator Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              <TextField label="Employee ID (Optional)" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} />
              <TextField label="Contact Number" value={contactNumber} onChange={(e) => setContactNumber(e.target.value)} />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} />
              <TextField select label="Time Zone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>{tz.label}</MenuItem>
                ))}
              </TextField>
              <TextField label="Overall Experience (Yrs)" type="number" value={overallExp} onChange={(e) => setOverallExp(Number(e.target.value))} />
              <TextField select label="Expertise Level" value={expertiseLevel} onChange={(e) => setExpertiseLevel(e.target.value as ExpertiseLevel)}>
                {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map((lvl) => (
                  <MenuItem key={lvl} value={lvl}>{lvl}</MenuItem>
                ))}
              </TextField>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Initial #1 Skillset" value={primarySkillName} onChange={(e) => setPrimarySkillName(e.target.value)} />
              <TextField label="Skill Experience (Yrs)" type="number" value={primarySkillExp} onChange={(e) => setPrimarySkillExp(Number(e.target.value))} />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">Create Evaluator</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

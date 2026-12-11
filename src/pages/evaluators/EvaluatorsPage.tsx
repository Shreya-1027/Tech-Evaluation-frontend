import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi } from '../../services/apiClient';
import { EvaluatorProfileDto, ExpertiseLevel } from '../../types';
import { ALL_TIMEZONES } from '../../utils/formatters';

export const EvaluatorsPage: React.FC = () => {
  const { showToast } = useToast();

  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [editing, setEditing] = useState<EvaluatorProfileDto | null>(null);
  const [updatingIds, setUpdatingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('+91 98100 00000');
  const [department, setDepartment] = useState('Backend Engineering');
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

  const openForm = (evaluator: EvaluatorProfileDto | null) => {
    setEditing(evaluator);
    setName(evaluator?.name ?? '');
    setEmail(evaluator?.email ?? '');
    setEmployeeId(evaluator?.employeeId ?? '');
    setContactNumber(evaluator?.contactNumber ?? '+91 98100 00000');
    setDepartment(evaluator?.department ?? 'Backend Engineering');
    setTimezone(evaluator?.timezone ?? 'Asia/Kolkata');
    setOverallExp(evaluator?.overallExperienceYears ?? 6);
    setExpertiseLevel(evaluator?.expertiseLevel ?? 'Advanced');
    setPrimarySkillName('Python');
    setPrimarySkillExp(5);
    setFormOpen(true);
  };

  const toggleActive = async (id: string, active: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);
    try {
      await evaluatorsApi.setActive(id, active);
      setEvaluators((rows) => rows.map((row) => row.id === id ? { ...row, active } : row));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update evaluator status', 'error');
    } finally {
      setUpdatingIds((ids) => ids.filter((pendingId) => pendingId !== id));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.includes('@')) {
      showToast('Valid name and email are required', 'error');
      return;
    }
    const profile = {
      name: name.trim(),
      contactNumber: contactNumber.trim(),
      department,
      timezone,
      overallExperienceYears: Number(overallExp),
      expertiseLevel,
    };
    setSaving(true);
    try {
      if (editing) {
        const { evaluator } = await evaluatorsApi.updateProfile(editing.id, profile);
        setEvaluators((rows) => rows.map((row) => row.id === evaluator.id ? { ...evaluator, active: row.active } : row));
        showToast(`Updated evaluator ${profile.name}`, 'success');
        setFormOpen(false);
        return;
      }

      await evaluatorsApi.create({
        ...profile,
        email: email.trim(),
        employeeId: employeeId.trim() || undefined,
        market: 'Domestic',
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
      setFormOpen(false);
      await loadEvaluators();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save evaluator', 'error');
    } finally {
      setSaving(false);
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
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 0.5 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit evaluator">
            <IconButton size="small" aria-label={`Edit ${r.name}`} onClick={() => openForm(r)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <FormControlLabel
            sx={{ m: 0, minWidth: 100 }}
            label={r.active ? 'Active' : 'Inactive'}
            control={
              <Switch
                size="small"
                checked={r.active}
                disabled={updatingIds.includes(r.id)}
                onChange={(_, active) => void toggleActive(r.id, active)}
                slotProps={{ input: { 'aria-label': `Active status for ${r.name}` } }}
              />
            }
          />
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
            Manage evaluator profiles, ranked skills, and account status
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => openForm(null)}>
          Add Evaluator
        </Button>
      </Box>

      <DataTable
        rows={evaluators}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name, employee ID, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          r.employeeId.toLowerCase().includes(q) ||
          r.skillsets.some((s) => s.skillName.toLowerCase().includes(q))
        }
      />

      <Dialog open={formOpen} onClose={() => !saving && setFormOpen(false)} maxWidth="sm" fullWidth>
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>{editing ? 'Edit Evaluator' : 'Add Technical Evaluator'}</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.75, pt: '12px !important' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Evaluator Name" value={name} onChange={(e) => setName(e.target.value)} required />
              <TextField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} slotProps={{ input: { readOnly: Boolean(editing) } }} required />
              <TextField label="Employee ID (Optional)" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} slotProps={{ input: { readOnly: Boolean(editing) } }} />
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
            {!editing && (
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <TextField label="Initial #1 Skillset" value={primarySkillName} onChange={(e) => setPrimarySkillName(e.target.value)} />
              <TextField label="Skill Experience (Yrs)" type="number" value={primarySkillExp} onChange={(e) => setPrimarySkillExp(Number(e.target.value))} />
            </Box>
            )}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button disabled={saving} onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained" disabled={saving}>{editing ? 'Save Changes' : 'Create Evaluator'}</Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

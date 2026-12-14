
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Drawer,
  Divider,
  IconButton,
  MenuItem,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';

import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';

import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { ColumnDef, DataTable } from '../../components/DataTable';
import { PageTransition } from '../../components/PageTransition';
import { evaluatorsApi } from '../../services/apiClient';

import {
  EvaluatorProfileDto,
  EvaluatorSkillsetDto,
  ExpertiseLevel,
  MarketType,
} from '../../types';

import { ALL_TIMEZONES } from '../../utils/formatters';
import { DateRangeFilter } from '../../components/DateRangeFilter';

export const EvaluatorsPage: React.FC = () => {
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Evaluator states
  const [evaluators, setEvaluators] = useState<EvaluatorProfileDto[]>([]);
  const [editing, setEditing] = useState<EvaluatorProfileDto | null>(null);
  const [selectedEvaluator, setSelectedEvaluator] =
    useState<EvaluatorProfileDto | null>(null);

  const [updatingIds, setUpdatingIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');

  // Profile dialog states
  const [formOpen, setFormOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [department, setDepartment] = useState('Backend Engineering');
  const [market, setMarket] = useState<MarketType>('Domestic');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  const [overallExp, setOverallExp] = useState(6);
  const [expertiseLevel, setExpertiseLevel] =
    useState<ExpertiseLevel>('Advanced');

  const [primarySkillName, setPrimarySkillName] = useState('Python');
  const [primarySkillExp, setPrimarySkillExp] = useState(5);

  const [employmentType, setEmploymentType] =
    useState<'Full-Time' | 'Freelance'>('Full-Time');

  const [workingShift, setWorkingShift] = useState<
    'Domestic Day Shift' | 'US/UK Night Shift' | 'Custom Shift'
  >('Domestic Day Shift');

  const [highestQualification, setHighestQualification] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [certifications, setCertifications] = useState('');

  const [maxInterviewsPerDay, setMaxInterviewsPerDay] = useState(4);
  const [profileStatus, setProfileStatus] =
    useState<'Active' | 'Inactive'>('Active');

  // Skillset states
  const [skillDialogOpen, setSkillDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] =
    useState<EvaluatorSkillsetDto | null>(null);

  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState('Backend');
  const [skillExperience, setSkillExperience] = useState(3);

  const [skillExpertise, setSkillExpertise] =
    useState<ExpertiseLevel>('Advanced');

  const [skillPrimary, setSkillPrimary] = useState(true);

  // Load evaluators
  const loadEvaluators = useCallback(async () => {
    try {
      const res = await evaluatorsApi.list();
      setEvaluators(res.evaluators);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to load evaluators',
        'error'
      );
    }
  }, [showToast]);

  useEffect(() => {
    void loadEvaluators();
  }, [loadEvaluators]);

  // Filter evaluators
  const filtered = useMemo(
    () =>
      evaluators.filter(
        (ev) =>
          (statusFilter === 'All' || ev.availabilityStatus === statusFilter) &&
          (!appliedFromDate || !ev.createdAt || ev.createdAt.slice(0, 10) >= appliedFromDate) &&
          (!appliedToDate || !ev.createdAt || ev.createdAt.slice(0, 10) <= appliedToDate)
      ),
    [evaluators, statusFilter, appliedFromDate, appliedToDate]
  );

  // Open Add/Edit form
  const openForm = (evaluator: EvaluatorProfileDto | null) => {
    setEditing(evaluator);

    setName(evaluator?.name ?? '');
    setEmail(evaluator?.email ?? '');
    setEmployeeId(evaluator?.employeeId ?? '');
    setContactNumber(evaluator?.contactNumber ?? '');

    setDepartment(evaluator?.department ?? 'Backend Engineering');
    setMarket(evaluator?.market ?? 'Domestic');
    setTimezone(evaluator?.timezone ?? 'Asia/Kolkata');

    setOverallExp(evaluator?.overallExperienceYears ?? 6);
    setExpertiseLevel(evaluator?.expertiseLevel ?? 'Advanced');

    setPrimarySkillName('Python');
    setPrimarySkillExp(5);

    setEmploymentType(evaluator?.employmentType ?? 'Full-Time');
    setWorkingShift(evaluator?.workingShift ?? 'Domestic Day Shift');

    setHighestQualification(evaluator?.highestQualification ?? '');
    setSpecialization(evaluator?.specialization ?? '');
    setCertifications(evaluator?.certifications?.join(', ') ?? '');

    setMaxInterviewsPerDay(evaluator?.maxInterviewsPerDay ?? 4);
    setProfileStatus(evaluator?.profileStatus ?? 'Active');

    setFormOpen(true);
  };

  // Update selected evaluator
  const replaceSelectedEvaluator = (updated: EvaluatorProfileDto) => {
    setEvaluators((prev) =>
      prev.map((e) => (e.id === updated.id ? updated : e))
    );

    setSelectedEvaluator(updated);
  };

  // Save evaluator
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
        const { evaluator } = await evaluatorsApi.updateProfile(
          editing.id,
          profile
        );

        const updated = {
          ...evaluator,
          active: editing.active,
        };

        setEvaluators((rows) =>
          rows.map((row) =>
            row.id === evaluator.id ? updated : row
          )
        );

        if (selectedEvaluator?.id === evaluator.id) {
          setSelectedEvaluator(updated);
        }

        showToast(`Updated evaluator ${profile.name}`, 'success');
        setFormOpen(false);
        return;
      }

      await evaluatorsApi.create({
        ...profile,
        email: email.trim(),
        employeeId: employeeId.trim() || undefined,
        market,
        employmentType,
        workingShift,
        highestQualification: highestQualification.trim(),
        specialization: specialization.trim(),
        certifications: certifications
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        maxInterviewsPerDay: Number(maxInterviewsPerDay),
        profileStatus,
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
      showToast(
        err instanceof Error ? err.message : 'Failed to save evaluator',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  // Toggle active status
  const toggleActive = async (id: string, active: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);

    try {
      await evaluatorsApi.setActive(id, active);

      setEvaluators((rows) =>
        rows.map((row) =>
          row.id === id ? { ...row, active } : row
        )
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update evaluator status',
        'error'
      );
    } finally {
      setUpdatingIds((ids) =>
        ids.filter((pendingId) => pendingId !== id)
      );
    }
  };

  const toggleCandidateSwitch = async (id: string, enabled: boolean) => {
    setUpdatingIds((ids) => [...ids, id]);
    try {
      const res = await evaluatorsApi.setCandidateSwitchPermission(id, enabled);
      setEvaluators((rows) => rows.map((row) => (row.id === id ? res.evaluator : row)));
      showToast(`Candidate switching ${enabled ? 'enabled' : 'disabled'} for ${res.evaluator.name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update candidate switching permission', 'error');
    } finally {
      setUpdatingIds((ids) => ids.filter((pendingId) => pendingId !== id));
    }
  };

  // Open Add Skill dialog
  const openAddSkill = () => {
    setEditingSkill(null);
    setSkillName('');
    setSkillCategory('Backend');
    setSkillExperience(3);
    setSkillExpertise('Advanced');
    setSkillPrimary(true);
    setSkillDialogOpen(true);
  };

  // Open Edit Skill dialog
  const openEditSkill = (skill: EvaluatorSkillsetDto) => {
    setEditingSkill(skill);
    setSkillName(skill.skillName);
    setSkillCategory(skill.category);
    setSkillExperience(skill.experienceYears);
    setSkillExpertise(skill.expertiseLevel);
    setSkillPrimary(skill.isPrimary);
    setSkillDialogOpen(true);
  };

  // Save Skill
  const handleSaveSkill = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedEvaluator || !skillName.trim()) return;

    try {
      const payload = {
        skillName: skillName.trim(),
        category: skillCategory,
        experienceYears: Number(skillExperience),
        expertiseLevel: skillExpertise,
        isPrimary: skillPrimary,
      };

      const result = editingSkill
        ? await evaluatorsApi.updateSkillset(
            selectedEvaluator.id,
            editingSkill.id,
            payload
          )
        : await evaluatorsApi.addSkillset(
            selectedEvaluator.id,
            payload
          );

      replaceSelectedEvaluator(result.evaluator);

      showToast(
        editingSkill
          ? `Updated ${skillName.trim()}`
          : `Added ${skillName.trim()}`,
        'success'
      );

      setSkillDialogOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to save skill',
        'error'
      );
    }
  };

  // Delete Skill
  const handleDeleteSkill = async (skill: EvaluatorSkillsetDto) => {
    if (!selectedEvaluator) return;

    try {
      const result = await evaluatorsApi.deleteSkillset(
        selectedEvaluator.id,
        skill.id
      );

      replaceSelectedEvaluator(result.evaluator);
      showToast(`Removed ${skill.skillName}`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove skill',
        'error'
      );
    }
  };

  // Reorder Skills
  const handleMoveSkill = async (
    skill: EvaluatorSkillsetDto,
    direction: -1 | 1
  ) => {
    if (!selectedEvaluator) return;

    const ordered = [...selectedEvaluator.skillsets].sort(
      (a, b) => a.preferenceRank - b.preferenceRank
    );

    const index = ordered.findIndex((item) => item.id === skill.id);
    const targetIndex = index + direction;

    if (
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= ordered.length
    ) {
      return;
    }

    [ordered[index], ordered[targetIndex]] = [
      ordered[targetIndex],
      ordered[index],
    ];

    try {
      const result = await evaluatorsApi.reorderPreferences(
        selectedEvaluator.id,
        ordered.map((item) => item.id)
      );

      replaceSelectedEvaluator(result.evaluator);
      showToast('Skill preference ranking updated', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to reorder skills',
        'error'
      );
    }
  };

  // Table columns
  const columns: ColumnDef<EvaluatorProfileDto>[] = [
    {
      id: 'empId',
      label: 'Employee ID',
      sortable: true,
      sortValue: (r) => r.employeeId,
      render: (r) => (
        <Typography
          variant="caption"
          className="font-mono-tabular"
          sx={{ fontWeight: 700, color: 'var(--color-primary)' }}
        >
          {r.employeeId || '—'}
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
          <Button
            variant="text"
            onClick={() => setSelectedEvaluator(r)}
            sx={{
              p: 0,
              minWidth: 0,
              textTransform: 'none',
              fontWeight: 700,
              justifyContent: 'flex-start',
            }}
          >
            {r.name}
          </Button>

          <Typography variant="caption" color="text.secondary" display="block">
            {r.email} · {r.contactNumber}
          </Typography>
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

          {r.skillsets.length > 4 && (
            <Chip
              size="small"
              variant="outlined"
              label={`+${r.skillsets.length - 4}`}
            />
          )}
        </Box>
      ),
    },
    {
      id: 'schedule',
      label: 'Working Hours & TZ',
      render: (r) => (
        <Box>
          <Typography
            variant="caption"
            sx={{ fontWeight: 600, display: 'block' }}
          >
            {r.workingHoursStart}–{r.workingHoursEnd} (
            {r.workingDays.length}d/wk)
          </Typography>

          <Typography variant="caption" color="text.secondary">
            {r.timezone}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'candidateSwitch',
      label: 'Candidate Switching',
      render: (r) => (
        <Tooltip title={r.candidateSwitchPermission ? 'Switching Permission Enabled' : 'Switching Permission Disabled'}>
          <Switch
            size="small"
            color={r.candidateSwitchPermission ? 'secondary' : 'default'}
            checked={Boolean(r.candidateSwitchPermission)}
            disabled={updatingIds.includes(r.id)}
            onChange={(_, enabled) => void toggleCandidateSwitch(r.id, enabled)}
            sx={{
              '& .MuiSwitch-switchBase.Mui-checked': {
                color: 'var(--color-primary)',
              },
              '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                backgroundColor: 'var(--color-primary)',
              },
            }}
            slotProps={{ input: { 'aria-label': `Candidate switching permission for ${r.name}` } }}
          />
        </Tooltip>
      ),
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 0.5,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip title="Edit evaluator">
            <IconButton
              size="small"
              aria-label={`Edit ${r.name}`}
              onClick={() => openForm(r)}
            >
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          <Tooltip title={r.active ? 'Active' : 'Inactive'}>
            <Switch
              size="small"
              checked={r.active}
              disabled={updatingIds.includes(r.id)}
              onChange={(_, active) =>
                void toggleActive(r.id, active)
              }
              slotProps={{
                input: {
                  'aria-label': `${r.active ? 'Active' : 'Inactive'} status for ${r.name}`,
                },
              }}
            />
          </Tooltip>
        </Box>
      ),
    },
  ];

  return (
    <PageTransition>
      {/* Page Header */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              fontSize: { xs: '1.4rem', md: '1.7rem' },
            }}
          >
            Technical Evaluators Directory
          </Typography>

          <Typography
            variant="body2"
            sx={{ color: 'var(--color-text-secondary)' }}
          >
            Manage evaluator profiles, ranked skills, and account status
          </Typography>
        </Box>

        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => openForm(null)}
        >
          Add Evaluator
        </Button>
      </Box>

      {/* Status Filter */}
      <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
        {['All', 'Available', 'Busy', 'Unavailable'].map((status) => (
          <Chip
            key={status}
            label={status}
            clickable
            color={statusFilter === status ? 'primary' : 'default'}
            variant={statusFilter === status ? 'filled' : 'outlined'}
            onClick={() => setStatusFilter(status)}
          />
        ))}
      </Box>

      <Box sx={{ mb: 2 }}>
        <DateRangeFilter
          label="Joining / Creation Date"
          appliedFrom={appliedFromDate}
          appliedTo={appliedToDate}
          onApply={(from, to) => {
            setAppliedFromDate(from);
            setAppliedToDate(to);
          }}
          onClear={() => {
            setAppliedFromDate('');
            setAppliedToDate('');
          }}
        />
      </Box>

      {/* Evaluator Table */}
      <DataTable
        rows={filtered}
        columns={columns}
        getRowId={(r) => r.id}
        searchPlaceholder="Search evaluator name, employee ID, or skillset..."
        searchFilter={(r, q) =>
          r.name.toLowerCase().includes(q) ||
          (r.employeeId || '').toLowerCase().includes(q) ||
          r.skillsets.some((s) =>
            s.skillName.toLowerCase().includes(q)
          )
        }
      />

      {/* Add / Edit Evaluator Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <form onSubmit={handleSave}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editing ? 'Edit Evaluator' : 'Add Technical Evaluator'}
          </DialogTitle>

          <DialogContent
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1.75,
              pt: '12px !important',
            }}
          >
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                label="Evaluator Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />

              <TextField
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                slotProps={{
                  input: { readOnly: Boolean(editing) },
                }}
                required
              />

              <TextField
                label="Employee ID (Optional)"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                slotProps={{
                  input: { readOnly: Boolean(editing) },
                }}
              />

              <TextField
                label="Contact Number"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
              />
            </Box>

            <Divider />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />

              <TextField
                select
                label="Market"
                value={market}
                onChange={(e) => {
                  const next = e.target.value as MarketType;
                  setMarket(next);

                  setWorkingShift(
                    next === 'Domestic'
                      ? 'Domestic Day Shift'
                      : 'US/UK Night Shift'
                  );
                }}
              >
                <MenuItem value="Domestic">Domestic</MenuItem>
                <MenuItem value="US">US</MenuItem>
                <MenuItem value="UK">UK</MenuItem>
              </TextField>

              <TextField
                select
                label="Time Zone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {ALL_TIMEZONES.map((tz) => (
                  <MenuItem key={tz.iana} value={tz.iana}>
                    {tz.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Overall Experience (Yrs)"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 50 } }}
                value={overallExp}
                onChange={(e) => setOverallExp(Number(e.target.value))}
              />

              <TextField
                select
                label="Expertise Level"
                value={expertiseLevel}
                onChange={(e) =>
                  setExpertiseLevel(e.target.value as ExpertiseLevel)
                }
              >
                {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map(
                  (lvl) => (
                    <MenuItem key={lvl} value={lvl}>
                      {lvl}
                    </MenuItem>
                  )
                )}
              </TextField>
            </Box>

            {!editing && (
              <>
                <Divider />

                <Typography variant="subtitle2" fontWeight={700}>
                  Initial Primary Skill
                </Typography>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    gap: 1.5,
                  }}
                >
                  <TextField
                    label="Initial #1 Skillset"
                    value={primarySkillName}
                    onChange={(e) =>
                      setPrimarySkillName(e.target.value)
                    }
                  />

                  <TextField
                    label="Skill Experience (Yrs)"
                    type="number"
                    value={primarySkillExp}
                    onChange={(e) =>
                      setPrimarySkillExp(Number(e.target.value))
                    }
                  />
                </Box>
              </>
            )}

            <Divider />

            <Typography variant="subtitle2" fontWeight={700}>
              Employment & Availability Details
            </Typography>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 1.5,
              }}
            >
              <TextField
                select
                label="Employment Type"
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(
                    e.target.value as 'Full-Time' | 'Freelance'
                  )
                }
              >
                <MenuItem value="Full-Time">Full-Time</MenuItem>
                <MenuItem value="Freelance">Freelance</MenuItem>
              </TextField>

              <TextField
                select
                label="Working Shift"
                value={workingShift}
                onChange={(e) =>
                  setWorkingShift(e.target.value as typeof workingShift)
                }
              >
                <MenuItem value="Domestic Day Shift">
                  Domestic Day Shift (9:30 AM–6:00 PM IST)
                </MenuItem>
                <MenuItem value="US/UK Night Shift">
                  US/UK Night Shift (7:30 PM–1:30 AM IST)
                </MenuItem>
                <MenuItem value="Custom Shift">Custom Shift</MenuItem>
              </TextField>

              <TextField
                label="Highest Qualification"
                value={highestQualification}
                onChange={(e) =>
                  setHighestQualification(e.target.value)
                }
              />

              <TextField
                label="Specialization"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
              />

              <TextField
                label="Certifications (comma-separated)"
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
              />

              <TextField
                label="Maximum Interviews / Day"
                type="number"
                slotProps={{
                  htmlInput: { min: 1, max: 20 },
                }}
                value={maxInterviewsPerDay}
                onChange={(e) =>
                  setMaxInterviewsPerDay(Number(e.target.value))
                }
              />

              <TextField
                select
                label="Profile Status"
                value={profileStatus}
                onChange={(e) =>
                  setProfileStatus(
                    e.target.value as 'Active' | 'Inactive'
                  )
                }
              >
                <MenuItem value="Active">Active</MenuItem>
                <MenuItem value="Inactive">Inactive</MenuItem>
              </TextField>
            </Box>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="contained"
              disabled={saving}
            >
              {saving
                ? 'Saving...'
                : editing
                  ? 'Save Changes'
                  : 'Create Evaluator'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Evaluator Details Drawer */}
      <Drawer
        anchor="right"
        open={Boolean(selectedEvaluator)}
        onClose={() => setSelectedEvaluator(null)}
      >
        {selectedEvaluator && (
          <Box
            sx={{
              width: { xs: 330, sm: 440 },
              p: 3,
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
              overflowY: 'auto',
            }}
          >
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {selectedEvaluator.name}
                </Typography>

                <Typography variant="caption" color="text.secondary">
                  {selectedEvaluator.employeeId} ·{' '}
                  {selectedEvaluator.department} ·{' '}
                  {selectedEvaluator.timezone}
                </Typography>
              </Box>

              <Chip
                size="small"
                label={selectedEvaluator.availabilityStatus}
                color={
                  selectedEvaluator.availabilityStatus === 'Available'
                    ? 'success'
                    : selectedEvaluator.availabilityStatus === 'Busy'
                      ? 'warning'
                      : 'default'
                }
              />
            </Box>

            <Typography variant="body2" color="text.secondary">
              {selectedEvaluator.bio || 'No profile description available.'}
            </Typography>

            <Divider />

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 1.25,
              }}
            >
              {[
                ['Employment', selectedEvaluator.employmentType || 'Full-Time'],
                ['Market', selectedEvaluator.market],
                ['Working Shift', selectedEvaluator.workingShift || 'Domestic Day Shift'],
                ['Profile Status', selectedEvaluator.profileStatus || 'Active'],
                ['Overall Experience', `${selectedEvaluator.overallExperienceYears} years`],
                ['Max Interviews / Day', String(selectedEvaluator.maxInterviewsPerDay || 4)],
                ['Qualification', selectedEvaluator.highestQualification || '—'],
                ['Specialization', selectedEvaluator.specialization || '—'],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">
                    {label}
                  </Typography>

                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {value}
                  </Typography>
                </Box>
              ))}
            </Box>

            {selectedEvaluator.certifications?.length > 0 && (
              <Box>
                <Typography variant="caption" color="text.secondary">
                  Certifications
                </Typography>

                <Typography variant="body2">
                  {selectedEvaluator.certifications.join(', ')}
                </Typography>
              </Box>
            )}

            <Divider />

            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Primary & Secondary Skills
              </Typography>

              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                onClick={openAddSkill}
              >
                Add Skill
              </Button>
            </Box>

            {[...selectedEvaluator.skillsets]
              .sort((a, b) => a.preferenceRank - b.preferenceRank)
              .map((s, index, ordered) => (
                <Box
                  key={s.id}
                  sx={{
                    p: 1.25,
                    borderRadius: '8px',
                    border: '1px solid var(--color-border-subtle)',
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 1,
                    }}
                  >
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        #{s.preferenceRank} {s.skillName}
                      </Typography>

                      <Typography variant="caption" color="text.secondary">
                        {s.isPrimary ? 'Primary' : 'Secondary'} ·{' '}
                        {s.expertiseLevel} · {s.experienceYears} years
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                      <Tooltip title="Move up">
                        <span>
                          <IconButton
                            size="small"
                            disabled={index === 0}
                            onClick={() => void handleMoveSkill(s, -1)}
                          >
                            <ArrowUpwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>

                      <Tooltip title="Move down">
                        <span>
                          <IconButton
                            size="small"
                            disabled={index === ordered.length - 1}
                            onClick={() => void handleMoveSkill(s, 1)}
                          >
                            <ArrowDownwardIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>

                      <Tooltip title="Edit skill">
                        <IconButton
                          size="small"
                          onClick={() => openEditSkill(s)}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>

                      <Tooltip title="Remove skill">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => void handleDeleteSkill(s)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Box>
                </Box>
              ))}

            <Box sx={{ display: 'flex', gap: 1.25, mt: 1 }}>
              <Button
                variant="contained"
                fullWidth
                onClick={() =>
                  navigate(
                    `/availability?evaluatorId=${selectedEvaluator.id}`
                  )
                }
              >
                Manage Availability
              </Button>
            </Box>
          </Box>
        )}
      </Drawer>

      {/* Add / Edit Skill Dialog */}
      <Dialog
        open={skillDialogOpen}
        onClose={() => setSkillDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <form onSubmit={handleSaveSkill}>
          <DialogTitle sx={{ fontWeight: 700 }}>
            {editingSkill ? 'Edit Evaluator Skill' : 'Add Evaluator Skill'}
          </DialogTitle>

          <DialogContent
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: 1.75,
              pt: '12px !important',
            }}
          >
            <TextField
              label="Technical Skill"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              required
            />

            <TextField
              select
              label="Category"
              value={skillCategory}
              onChange={(e) => setSkillCategory(e.target.value)}
            >
              {[
                'Backend',
                'Frontend',
                'Cloud & DevOps',
                'Data & AI',
                'Security & QA',
                'Architecture',
              ].map((category) => (
                <MenuItem key={category} value={category}>
                  {category}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Experience in Skill (Years)"
              type="number"
              slotProps={{
                htmlInput: { min: 0, max: 50 },
              }}
              value={skillExperience}
              onChange={(e) =>
                setSkillExperience(Number(e.target.value))
              }
              required
            />

            <TextField
              select
              label="Expertise Level"
              value={skillExpertise}
              onChange={(e) =>
                setSkillExpertise(e.target.value as ExpertiseLevel)
              }
            >
              {['Beginner', 'Intermediate', 'Advanced', 'Expert'].map(
                (level) => (
                  <MenuItem key={level} value={level}>
                    {level}
                  </MenuItem>
                )
              )}
            </TextField>

            <TextField
              select
              label="Skill Classification"
              value={skillPrimary ? 'Primary' : 'Secondary'}
              onChange={(e) =>
                setSkillPrimary(e.target.value === 'Primary')
              }
            >
              <MenuItem value="Primary">Primary</MenuItem>
              <MenuItem value="Secondary">Secondary</MenuItem>
            </TextField>
          </DialogContent>

          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setSkillDialogOpen(false)}>
              Cancel
            </Button>

            <Button type="submit" variant="contained">
              {editingSkill ? 'Save Changes' : 'Add Skill'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </PageTransition>
  );
};

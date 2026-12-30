import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ALL_TIMEZONES } from '../utils/formatters';
import {
  EvaluatorAvailabilityStatus,
  EvaluatorProfileDto,
  EvaluatorSkillsetDto,
  ExpertiseLevel,
  ROLE_LABELS,
  UserRole,
} from '../types';
import { PageTransition } from '../components/PageTransition';
import { TablePaginationFooter } from '../components/TablePaginationFooter';
import { EditableProfile, saveUserProfile } from '../services/profileStorage';
import { adminApi, authApi, evaluatorsApi } from '../services/apiClient';
import { SkillsetManagementPage } from './evaluators/SkillsetManagementPage';
import { useTablePagination } from '../hooks/useTablePagination';

const EXPERTISE_LEVELS: ExpertiseLevel[] = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
const SKILL_CATEGORIES = ['Backend', 'Frontend', 'Cloud & DevOps', 'Data & AI', 'Security & QA', 'Architecture'];
type SkillPriority = 'Primary' | 'Secondary' | 'Additional';

const format12h = (hhmm: string): string => {
  const [hStr, mStr] = (hhmm || '09:30').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
};

const resolveSkillPriority = (skill: EvaluatorSkillsetDto, index: number): SkillPriority => {
  if (skill.isPrimary || skill.preferenceRank === 1 || index === 0) return 'Primary';
  if (skill.preferenceRank === 2 || index === 1) return 'Secondary';
  return 'Additional';
};

export const ProfilePage: React.FC = () => {
  const { currentUser, evaluatorId, updateCurrentUserProfile } = useAuth();
  const { showToast } = useToast();

  const profileUser = currentUser;
  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;
  const isEvaluatorAdmin = currentUser?.role === UserRole.EVALUATOR_ADMIN;
  const [evalProfile, setEvalProfile] = useState<EvaluatorProfileDto | null>(null);
  const selfEvaluatorId = evaluatorId || currentUser?.evaluatorId || evalProfile?.id || null;
  const usesEvaluatorProfile = Boolean(isEvaluator || isEvaluatorAdmin);
  const [name, setName] = useState(profileUser?.name || '');
  const [phone, setPhone] = useState(profileUser?.phone || '');
  const [timezone, setTimezone] = useState(profileUser?.timezone || 'Asia/Kolkata');
  const [overallExp, setOverallExp] = useState<number>(5);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [availabilityStatus, setAvailabilityStatus] = useState<EvaluatorAvailabilityStatus>('Available');
  const [bio, setBio] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});

  // TE Admin only — own skills management
  const [skillsMaster, setSkillsMaster] = useState<Array<{ id: string; name: string; category: string }>>([]);
  const [skillDialogOpen, setSkillDialogOpen] = useState(false);
  const [editingSkill, setEditingSkill] = useState<EvaluatorSkillsetDto | null>(null);
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState('Backend');
  const [skillExperience, setSkillExperience] = useState(3);
  const [skillExpertise, setSkillExpertise] = useState<ExpertiseLevel>('Advanced');
  const [skillPriority, setSkillPriority] = useState<SkillPriority>('Primary');
  const [skillSaving, setSkillSaving] = useState(false);

  useEffect(() => {
    setName(profileUser?.name || '');
    setPhone(profileUser?.phone || '');
    setTimezone(profileUser?.timezone || 'Asia/Kolkata');
  }, [profileUser?.id, profileUser?.name, profileUser?.phone, profileUser?.timezone]);

  const applyEvaluatorProfile = useCallback((ep: EvaluatorProfileDto) => {
    setEvalProfile(ep);
    setName(ep.name);
    setPhone(ep.contactNumber);
    setTimezone(ep.timezone);
    setOverallExp(ep.overallExperienceYears);
    setExpertiseLevel(ep.expertiseLevel);
    setAvailabilityStatus(ep.availabilityStatus);
    setBio(ep.bio);
  }, []);

  useEffect(() => {
    if (!usesEvaluatorProfile) return;
    let cancelled = false;
    const fetchProfile = () => {
      evaluatorsApi
        .getMyProfile()
        .then((res) => {
          if (cancelled) return;
          applyEvaluatorProfile(res.evaluator);
        })
        .catch((error) => {
          if (!cancelled) {
            showToast(error instanceof Error ? error.message : 'Unable to load evaluator profile.', 'error');
          }
        });
    };
    fetchProfile();
    window.addEventListener('focus', fetchProfile);
    window.addEventListener('sylvaeval-shifts-updated', fetchProfile);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', fetchProfile);
      window.removeEventListener('sylvaeval-shifts-updated', fetchProfile);
    };
  }, [usesEvaluatorProfile, applyEvaluatorProfile, showToast]);

  useEffect(() => {
    if (!isEvaluatorAdmin) return;
    let cancelled = false;
    adminApi
      .getSkillsMaster()
      .then((res) => {
        if (!cancelled) setSkillsMaster(res.skills || []);
      })
      .catch(() => {
        if (!cancelled) setSkillsMaster([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isEvaluatorAdmin]);

  const sortedSkillsets = useMemo(
    () => (evalProfile ? [...evalProfile.skillsets].sort((a, b) => a.preferenceRank - b.preferenceRank) : []),
    [evalProfile]
  );

  const skillsetPagination = useTablePagination(sortedSkillsets);

  if (!profileUser) {
    return null;
  }

  const openAddSkill = () => {
    const nextRank = sortedSkillsets.length + 1;
    setEditingSkill(null);
    setSkillName(skillsMaster[0]?.name || '');
    setSkillCategory(skillsMaster[0]?.category || 'Backend');
    setSkillExperience(3);
    setSkillExpertise('Advanced');
    setSkillPriority(nextRank <= 1 ? 'Primary' : nextRank === 2 ? 'Secondary' : 'Additional');
    setSkillDialogOpen(true);
  };

  const openEditSkill = (skill: EvaluatorSkillsetDto) => {
    const index = sortedSkillsets.findIndex((item) => item.id === skill.id);
    setEditingSkill(skill);
    setSkillName(skill.skillName);
    setSkillCategory(skill.category);
    setSkillExperience(skill.experienceYears);
    setSkillExpertise(skill.expertiseLevel);
    setSkillPriority(resolveSkillPriority(skill, index));
    setSkillDialogOpen(true);
  };

  const handleSaveSkill = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!evalProfile || !selfEvaluatorId || !skillName.trim()) return;

    const duplicate = sortedSkillsets.some(
      (skill) =>
        skill.id !== editingSkill?.id
        && skill.skillName.trim().toLowerCase() === skillName.trim().toLowerCase()
    );
    if (duplicate) {
      showToast('This skill is already on your profile.', 'error');
      return;
    }

    const makePrimary = skillPriority === 'Primary';
    const desiredRank =
      skillPriority === 'Primary'
        ? 1
        : skillPriority === 'Secondary'
          ? 2
          : Math.max(3, sortedSkillsets.length + (editingSkill ? 0 : 1));

    setSkillSaving(true);
    try {
      const payload = {
        skillName: skillName.trim(),
        category: skillCategory,
        experienceYears: Number(skillExperience),
        expertiseLevel: skillExpertise,
        isPrimary: makePrimary,
        preferenceRank: desiredRank,
      };

      let savedEvaluator = evalProfile;
      let targetId = editingSkill?.id || '';

      if (editingSkill) {
        const updated = await evaluatorsApi.updateSkillset(selfEvaluatorId, editingSkill.id, payload);
        savedEvaluator = updated.evaluator;
        targetId = editingSkill.id;
      } else {
        const created = await evaluatorsApi.addSkillset(selfEvaluatorId, payload);
        savedEvaluator = created.evaluator;
        targetId =
          created.skillId
          || created.evaluator.skillsets.find((skill) => skill.skillName === skillName.trim())?.id
          || '';
      }

      const ordered = [...savedEvaluator.skillsets].sort((a, b) => a.preferenceRank - b.preferenceRank);

      let nextOrder = ordered.map((skill) => skill.id);
      if (targetId) {
        nextOrder = nextOrder.filter((id) => id !== targetId);
        const insertAt = Math.min(Math.max(desiredRank - 1, 0), nextOrder.length);
        nextOrder.splice(insertAt, 0, targetId);
      }

      const reordered = await evaluatorsApi.reorderPreferences(selfEvaluatorId, nextOrder);
      let finalProfile = reordered.evaluator;

      if (targetId && makePrimary) {
        for (const skill of reordered.evaluator.skillsets) {
          const shouldBePrimary = skill.id === targetId;
          if (Boolean(skill.isPrimary) !== shouldBePrimary) {
            const patched = await evaluatorsApi.updateSkillset(selfEvaluatorId, skill.id, {
              isPrimary: shouldBePrimary,
            });
            finalProfile = patched.evaluator;
          }
        }
      }

      applyEvaluatorProfile(finalProfile);
      showToast(editingSkill ? `Updated ${skillName.trim()}` : `Added ${skillName.trim()}`, 'success');
      setSkillDialogOpen(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to save skill.', 'error');
    } finally {
      setSkillSaving(false);
    }
  };

  const handleDeleteSkill = async (skill: EvaluatorSkillsetDto) => {
    if (!selfEvaluatorId) return;
    try {
      const res = await evaluatorsApi.deleteSkillset(selfEvaluatorId, skill.id);
      applyEvaluatorProfile(res.evaluator);
      showToast(`Removed ${skill.skillName}`, 'info');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Unable to remove skill.', 'error');
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: { name?: string; phone?: string } = {};
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      nextErrors.name = 'Enter a name between 2 and 100 characters.';
    }
    if (trimmedPhone && !/^\+?[0-9\s().-]{7,20}$/.test(trimmedPhone)) {
      nextErrors.phone = 'Enter a valid phone number, including country code if needed.';
    }
    if (!ALL_TIMEZONES.some((tz) => tz.iana === timezone)) {
      showToast('Select a valid regional timezone.', 'error');
      return;
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      showToast('Please correct the highlighted profile fields.', 'error');
      return;
    }

    const initials = trimmedName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase();
    const profile: EditableProfile = {
      name: trimmedName,
      phone: trimmedPhone,
      timezone,
      avatarInitials: initials,
    };

    try {
      const commonProfile = await authApi.updateMe({
        name: trimmedName,
        phone: trimmedPhone,
        timezone,
      });
      const savedProfile = {
        ...profile,
        name: commonProfile.user.name,
        phone: commonProfile.user.phone,
        timezone: commonProfile.user.timezone,
      };
      saveUserProfile(profileUser.id, savedProfile);
      updateCurrentUserProfile(savedProfile);

      if (usesEvaluatorProfile) {
        const res = await evaluatorsApi.updateMyProfile({
          overallExperienceYears: Number(overallExp),
          expertiseLevel,
          availabilityStatus,
          bio,
        });
        applyEvaluatorProfile(res.evaluator);
      }
      showToast('Profile changes saved', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Unable to save profile changes. Please try again.',
        'error'
      );
    }
  };

  const pageTitle = isEvaluator || isEvaluatorAdmin ? 'Evaluator Profile' : 'My Profile & Preferences';
  const pageSubtitle = isEvaluatorAdmin
    ? 'Manage your evaluator profile, timezone, availability status, technical skillsets, and review your Main Admin-assigned shift.'
    : isEvaluator
      ? 'Manage your evaluator profile, timezone, availability status, technical skillsets, and view your assigned working shift.'
      : 'Manage your profile, timezone, and personal preferences.';

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {pageTitle}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {pageSubtitle}
          </Typography>
        </Box>
      </Box>

      <Paper
        component="form"
        onSubmit={handleSave}
        sx={{
          width: '100%',
          maxWidth: isEvaluator ? 'none' : 1020,
          mx: 'auto',
          p: { xs: 2.25, sm: 3 },
          border: '1px solid var(--color-border)',
          borderRadius: '16px',
          background: 'var(--color-bg-card-gloss)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Avatar
              sx={{
                width: 56,
                height: 56,
                background: 'var(--color-primary-gloss)',
                color: '#FFFFFF',
                fontWeight: 700,
              }}
            >
              {profileUser.avatarInitials}
            </Avatar>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                {name || profileUser.name}
              </Typography>
              <Typography variant="body2" className="account-role-name" sx={{ color: '#000000' }}>
                {ROLE_LABELS[profileUser.role]}
                {evalProfile ? ` · Employee ID: ${evalProfile.employeeId}` : ''}
              </Typography>
            </Box>
          </Box>
          {evalProfile && (
            <Chip
              label={`Status: ${availabilityStatus}`}
              color={availabilityStatus === 'Available' ? 'success' : availabilityStatus === 'Unavailable' ? 'error' : 'warning'}
              sx={{ fontWeight: 700 }}
            />
          )}
        </Box>

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          Personal & Contact Information
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 3 }}>
          <TextField
            label="Full Name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (fieldErrors.name) setFieldErrors((errors) => ({ ...errors, name: undefined }));
            }}
            error={Boolean(fieldErrors.name)}
            helperText={fieldErrors.name}
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
          <TextField label="Email Address" value={profileUser.email} disabled />
          {evalProfile && <TextField label="Employee ID" value={evalProfile.employeeId} disabled />}
          <TextField
            label="Contact Number"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              if (fieldErrors.phone) setFieldErrors((errors) => ({ ...errors, phone: undefined }));
            }}
            error={Boolean(fieldErrors.phone)}
            helperText={fieldErrors.phone || 'Include country code if applicable.'}
            slotProps={{ htmlInput: { maxLength: 20 } }}
          />
          <TextField
            select
            label="Time Zone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>
                {tz.label}
              </MenuItem>
            ))}
          </TextField>
          {evalProfile && (
            <TextField
              select
              label="Availability Status"
              value={availabilityStatus}
              onChange={(e) => setAvailabilityStatus(e.target.value as EvaluatorAvailabilityStatus)}
            >
              <MenuItem value="Available">Available</MenuItem>
              <MenuItem value="Unavailable">Unavailable</MenuItem>
              <MenuItem value="Busy">Busy</MenuItem>
            </TextField>
          )}
        </Box>

        {evalProfile && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
              {isEvaluatorAdmin
                ? 'Technical Experience & Assigned Shift'
                : 'Technical Experience & Assigned Shift / Payroll'}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
              <TextField
                label="Overall Technical Experience (Years)"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 50, step: 0.5 } }}
                value={overallExp}
                onChange={(e) => setOverallExp(Number(e.target.value))}
              />
              <TextField
                select
                label="Overall Expertise Level"
                value={expertiseLevel}
                onChange={(e) => setExpertiseLevel(e.target.value as ExpertiseLevel)}
              >
                <MenuItem value="Beginner">Beginner</MenuItem>
                <MenuItem value="Intermediate">Intermediate</MenuItem>
                <MenuItem value="Advanced">Advanced</MenuItem>
                <MenuItem value="Expert">Expert</MenuItem>
              </TextField>
            </Box>

            {isEvaluator && !isEvaluatorAdmin ? (
              <Box
                sx={{
                  p: 2,
                  mb: 2.5,
                  borderRadius: '8px',
                  border: '1px solid var(--color-border-subtle)',
                  backgroundColor: 'var(--color-bg-subtle)',
                }}
              >
                <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 0.5 }}>
                  Assigned Working Shift
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {evalProfile.shiftName || 'Day Shift (IST Standard)'}
                  {evalProfile.shiftCode ? ` (${evalProfile.shiftCode})` : ''} · {format12h(evalProfile.workingHoursStart)} – {format12h(evalProfile.workingHoursEnd)}
                </Typography>
              </Box>
            ) : (
              <Box
                sx={{
                  p: 2,
                  mb: 2.5,
                  borderRadius: '8px',
                  border: '1px solid var(--color-border-subtle)',
                  backgroundColor: 'var(--color-bg-subtle)',
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    md: isEvaluatorAdmin ? '1fr' : '1fr 1fr',
                  },
                  gap: 2,
                }}
              >
                <Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 0.5 }}>
                    Assigned Working Shift (Set by Main Admin)
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {evalProfile.shiftName || 'Day Shift (IST Standard)'}
                    {evalProfile.shiftCode ? ` (${evalProfile.shiftCode})` : ''} · {format12h(evalProfile.workingHoursStart)} – {format12h(evalProfile.workingHoursEnd)}
                  </Typography>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, mt: 1 }}>
                    {(evalProfile.workingDays || []).map((day) => {
                      const daySlot = evalProfile.dayTimings?.[day as keyof typeof evalProfile.dayTimings];
                      const customHours =
                        daySlot &&
                        (daySlot.start !== evalProfile.workingHoursStart || daySlot.end !== evalProfile.workingHoursEnd);
                      return (
                        <Chip
                          key={day}
                          size="small"
                          label={customHours ? `${day} (${format12h(daySlot.start)}–${format12h(daySlot.end)})` : day}
                          color="primary"
                          variant="outlined"
                        />
                      );
                    })}
                  </Box>
                  <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mt: 1.5, mb: 0.5 }}>
                    Shift Break Times
                  </Typography>
                  {evalProfile.breakTimes?.length ? (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
                      {evalProfile.breakTimes.map((brk) => (
                        <Chip
                          key={brk.id}
                          size="small"
                          variant="outlined"
                          label={`${brk.label}: ${format12h(brk.startTime)} – ${format12h(brk.endTime)}`}
                        />
                      ))}
                    </Box>
                  ) : (
                    <Typography variant="caption" color="text.secondary">No scheduled break windows</Typography>
                  )}
                </Box>

                {!isEvaluatorAdmin && (
                  <Box>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 0.5 }}>
                      Payroll Structure (Set by Main Admin)
                    </Typography>
                    <Chip size="small" label={evalProfile.payrollType || 'Per Evaluation'} color="primary" sx={{ mb: 1, fontWeight: 700 }} />
                    <Typography variant="body2" className="font-mono-tabular" sx={{ fontWeight: 700 }}>
                      {evalProfile.payrollType === 'Monthly Fixed'
                        ? `${evalProfile.currency} ${Number(evalProfile.monthlySalary || 0).toLocaleString()} / month`
                        : evalProfile.payrollType === 'Hybrid'
                        ? `${evalProfile.currency} ${Number(evalProfile.monthlySalary || 0).toLocaleString()} / month + ${evalProfile.currency} ${Number(evalProfile.ratePerEvaluation || 0).toLocaleString()} / evaluation`
                        : `${evalProfile.currency} ${Number(evalProfile.ratePerEvaluation || 0).toLocaleString()} / evaluation`}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                      Working shifts, break windows, and payroll terms are fetched from Main Admin profile settings.
                    </Typography>
                  </Box>
                )}
              </Box>
            )}

            <TextField
              label="Technical Bio"
              multiline
              minRows={2}
              fullWidth
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              sx={{ mb: 1 }}
            />
          </>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
          <Button type="submit" variant="contained">
            Save Profile Preferences
          </Button>
        </Box>
      </Paper>

      {isEvaluatorAdmin && evalProfile && (
        <Paper
          sx={{
            width: '100%',
            maxWidth: 1020,
            mx: 'auto',
            mt: 3,
            p: { xs: 2.25, sm: 3 },
            border: '1px solid var(--color-border)',
            borderRadius: '16px',
            background: 'var(--color-bg-card-gloss)',
          }}
        >
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 2 }}>
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Skills & Technical Expertise
              </Typography>
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
                Add, edit, or remove your skills. Set priority as Primary, Secondary, or Additional.
              </Typography>
            </Box>
            <Button variant="contained" startIcon={<AddIcon />} onClick={openAddSkill}>
              Add Skill
            </Button>
          </Box>

          <TableContainer sx={{ border: '1px solid var(--color-border)', borderRadius: '8px', overflow: 'hidden' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Priority</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Skill</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Experience</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Expertise</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedSkillsets.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'var(--color-text-secondary)' }}>
                      No skills added yet. Click Add Skill to get started.
                    </TableCell>
                  </TableRow>
                ) : (
                  skillsetPagination.pagedRows.map((skill, index) => {
                    const globalIndex = skillsetPagination.page * skillsetPagination.rowsPerPage + index;
                    const priority = resolveSkillPriority(skill, globalIndex);
                    return (
                      <TableRow key={skill.id} hover>
                        <TableCell>
                          <Chip
                            size="small"
                            label={priority}
                            color={priority === 'Primary' ? 'success' : priority === 'Secondary' ? 'primary' : 'default'}
                            variant={priority === 'Additional' ? 'outlined' : 'filled'}
                            sx={{ fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{skill.skillName}</TableCell>
                        <TableCell>{skill.category}</TableCell>
                        <TableCell align="right" className="tabular-nums" sx={{ fontWeight: 600 }}>
                          {skill.experienceYears} {skill.experienceYears === 1 ? 'Year' : 'Years'}
                        </TableCell>
                        <TableCell>
                          <Chip size="small" variant="outlined" label={skill.expertiseLevel} />
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit skill">
                            <IconButton size="small" onClick={() => openEditSkill(skill)}>
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Remove skill">
                            <IconButton size="small" color="error" onClick={() => void handleDeleteSkill(skill)}>
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePaginationFooter
            count={sortedSkillsets.length}
            page={skillsetPagination.page}
            rowsPerPage={skillsetPagination.rowsPerPage}
            onPageChange={skillsetPagination.setPage}
            onRowsPerPageChange={skillsetPagination.handleRowsPerPageChange}
          />
        </Paper>
      )}

      {isEvaluator && (
        <Box sx={{ width: '100%', mt: 3 }}>
          <SkillsetManagementPage embedded />
        </Box>
      )}

      {isEvaluatorAdmin && (
        <Dialog open={skillDialogOpen} onClose={() => !skillSaving && setSkillDialogOpen(false)} maxWidth="xs" fullWidth>
          <form onSubmit={(event) => void handleSaveSkill(event)}>
            <DialogTitle sx={{ fontWeight: 700 }}>
              {editingSkill ? 'Edit Skill' : 'Add Skill'}
            </DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '12px !important' }}>
              <TextField
                select
                label="Technical Skill"
                value={skillsMaster.some((item) => item.name === skillName) ? skillName : '__custom__'}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === '__custom__') {
                    setSkillName('');
                    return;
                  }
                  setSkillName(value);
                  const found = skillsMaster.find((item) => item.name === value);
                  if (found) setSkillCategory(found.category);
                }}
                disabled={Boolean(editingSkill)}
              >
                {skillsMaster.map((item) => (
                  <MenuItem key={item.id} value={item.name}>
                    {item.name} ({item.category})
                  </MenuItem>
                ))}
                <MenuItem value="__custom__">Custom Skill…</MenuItem>
              </TextField>

              {(!skillsMaster.some((item) => item.name === skillName) || editingSkill) && (
                <TextField
                  label="Skill Name"
                  value={skillName}
                  onChange={(event) => setSkillName(event.target.value)}
                  required
                />
              )}

              <TextField
                select
                label="Category"
                value={skillCategory}
                onChange={(event) => setSkillCategory(event.target.value)}
              >
                {SKILL_CATEGORIES.map((category) => (
                  <MenuItem key={category} value={category}>{category}</MenuItem>
                ))}
              </TextField>

              <TextField
                label="Experience (Years)"
                type="number"
                slotProps={{ htmlInput: { min: 0, max: 40, step: 0.5 } }}
                value={skillExperience}
                onChange={(event) => setSkillExperience(Number(event.target.value))}
                required
              />

              <TextField
                select
                label="Expertise Level"
                value={skillExpertise}
                onChange={(event) => setSkillExpertise(event.target.value as ExpertiseLevel)}
              >
                {EXPERTISE_LEVELS.map((level) => (
                  <MenuItem key={level} value={level}>{level}</MenuItem>
                ))}
              </TextField>

              <TextField
                select
                label="Skill Priority"
                value={skillPriority}
                onChange={(event) => setSkillPriority(event.target.value as SkillPriority)}
                helperText="Primary, Secondary, or Additional — same as evaluator skill management."
              >
                <MenuItem value="Primary">Primary</MenuItem>
                <MenuItem value="Secondary">Secondary</MenuItem>
                <MenuItem value="Additional">Additional</MenuItem>
              </TextField>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button onClick={() => setSkillDialogOpen(false)} disabled={skillSaving}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={skillSaving || !skillName.trim()}>
                {skillSaving ? 'Saving…' : editingSkill ? 'Save Changes' : 'Add Skill'}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </PageTransition>
  );
};

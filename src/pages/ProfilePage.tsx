import React, { useEffect, useState } from 'react';
import { Avatar, Box, Button, Chip, Divider, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { ALL_TIMEZONES } from '../utils/formatters';
import { EvaluatorAvailabilityStatus, EvaluatorProfileDto, ExpertiseLevel, ROLE_LABELS, UserRole } from '../types';
import { PageTransition } from '../components/PageTransition';
import { EditableProfile, saveUserProfile } from '../services/profileStorage';
import { evaluatorsApi } from '../services/apiClient';
import { SkillsetManagementPage } from './evaluators/SkillsetManagementPage';

const format12h = (hhmm: string): string => {
  const [hStr, mStr] = (hhmm || '09:30').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const ProfilePage: React.FC = () => {
  const { currentUser, evaluatorId, updateCurrentUserProfile } = useAuth();
  const { users, updateUser } = useAppState();
  const { showToast } = useToast();

  const profileUser = currentUser ? users.find((user) => user.id === currentUser.id) || currentUser : null;
  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;

  const [evalProfile, setEvalProfile] = useState<EvaluatorProfileDto | null>(null);
  const [name, setName] = useState(profileUser?.name || '');
  const [phone, setPhone] = useState(profileUser?.phone || '');
  const [timezone, setTimezone] = useState(profileUser?.timezone || 'Asia/Kolkata');
  const [overallExp, setOverallExp] = useState<number>(5);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [availabilityStatus, setAvailabilityStatus] = useState<EvaluatorAvailabilityStatus>('Available');
  const [bio, setBio] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    setName(profileUser?.name || '');
    setPhone(profileUser?.phone || '');
    setTimezone(profileUser?.timezone || 'Asia/Kolkata');
  }, [profileUser?.id, profileUser?.name, profileUser?.phone, profileUser?.timezone]);

  useEffect(() => {
    if (!isEvaluator || !evaluatorId) return;
    let cancelled = false;
    const fetchProfile = () => {
      evaluatorsApi
        .get(evaluatorId)
        .then((res) => {
          if (cancelled) return;
          const ep = res.evaluator;
          setEvalProfile(ep);
          setName(ep.name);
          setPhone(ep.contactNumber);
          setTimezone(ep.timezone);
          setOverallExp(ep.overallExperienceYears);
          setExpertiseLevel(ep.expertiseLevel);
          setAvailabilityStatus(ep.availabilityStatus);
          setBio(ep.bio);
        })
        .catch(() => {});
    };
    fetchProfile();
    window.addEventListener('focus', fetchProfile);
    window.addEventListener('sylvaeval-shifts-updated', fetchProfile);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', fetchProfile);
      window.removeEventListener('sylvaeval-shifts-updated', fetchProfile);
    };
  }, [isEvaluator, evaluatorId]);

  if (!profileUser) {
    return null;
  }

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
      if (isEvaluator && evaluatorId) {
        const res = await evaluatorsApi.updateProfile(evaluatorId, {
          name: trimmedName,
          contactNumber: trimmedPhone,
          timezone,
          overallExperienceYears: Number(overallExp),
          expertiseLevel,
          availabilityStatus,
          bio,
        });
        setEvalProfile(res.evaluator);
      }
      saveUserProfile(profileUser.id, profile);
      updateUser(profileUser.id, profile);
      updateCurrentUserProfile(profile);
      showToast('Profile changes saved', 'success');
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Unable to save profile changes. Please try again.',
        'error'
      );
    }
  };

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            {isEvaluator ? 'Evaluator Profile' : 'My Profile & Preferences'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            {isEvaluator
              ? 'Manage your evaluator profile, timezone, availability status, technical skillsets, and review your Main Admin-assigned shift and payroll.'
              : 'Manage your profile, timezone, and personal preferences.'}
          </Typography>
        </Box>
      </Box>

      <Paper
        component="form"
        onSubmit={handleSave}
        sx={{
          maxWidth: 1020,
          p: { xs: 2.25, sm: 3 },
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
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
              <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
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
              Technical Experience & Assigned Shift / Payroll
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

            <Box
              sx={{
                p: 2,
                mb: 2.5,
                borderRadius: '8px',
                border: '1px solid var(--color-border-subtle)',
                backgroundColor: 'var(--color-bg-subtle)',
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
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
            </Box>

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

      {isEvaluator && (
        <Box sx={{ maxWidth: 1020, mt: 3 }}>
          <SkillsetManagementPage embedded />
        </Box>
      )}

    </PageTransition>
  );
};

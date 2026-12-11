import React, { useEffect, useState } from 'react';
import { Avatar, Box, Button, Chip, Divider, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { ALL_TIMEZONES } from '../utils/formatters';
import { EvaluatorAvailabilityStatus, EvaluatorProfileDto, ExpertiseLevel, ROLE_LABELS, UserRole } from '../types';
import { PageTransition } from '../components/PageTransition';
import { EditableProfile, saveUserProfile } from '../services/profileStorage';
import { evaluatorsApi } from '../services/apiClient';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const ProfilePage: React.FC = () => {
  const { currentUser, evaluatorId, updateCurrentUserProfile } = useAuth();
  const { users, updateUser } = useAppState();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const profileUser = currentUser ? users.find((user) => user.id === currentUser.id) || currentUser : null;
  const isEvaluator = currentUser?.role === UserRole.EVALUATOR;

  const [evalProfile, setEvalProfile] = useState<EvaluatorProfileDto | null>(null);
  const [name, setName] = useState(profileUser?.name || '');
  const [phone, setPhone] = useState(profileUser?.phone || '');
  const [timezone, setTimezone] = useState(profileUser?.timezone || 'Asia/Kolkata');
  const [overallExp, setOverallExp] = useState<number>(5);
  const [expertiseLevel, setExpertiseLevel] = useState<ExpertiseLevel>('Advanced');
  const [availabilityStatus, setAvailabilityStatus] = useState<EvaluatorAvailabilityStatus>('Available');
  const [workingDays, setWorkingDays] = useState<string[]>(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']);
  const [workingHoursStart, setWorkingHoursStart] = useState('09:30');
  const [workingHoursEnd, setWorkingHoursEnd] = useState('18:30');
  const [bio, setBio] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    setName(profileUser?.name || '');
    setPhone(profileUser?.phone || '');
    setTimezone(profileUser?.timezone || 'Asia/Kolkata');
  }, [profileUser?.id, profileUser?.name, profileUser?.phone, profileUser?.timezone]);

  useEffect(() => {
    if (!isEvaluator || !evaluatorId) return;
    evaluatorsApi
      .get(evaluatorId)
      .then((res) => {
        const ep = res.evaluator;
        setEvalProfile(ep);
        setName(ep.name);
        setPhone(ep.contactNumber);
        setTimezone(ep.timezone);
        setOverallExp(ep.overallExperienceYears);
        setExpertiseLevel(ep.expertiseLevel);
        setAvailabilityStatus(ep.availabilityStatus);
        setWorkingDays(ep.workingDays);
        setWorkingHoursStart(ep.workingHoursStart);
        setWorkingHoursEnd(ep.workingHoursEnd);
        setBio(ep.bio);
      })
      .catch(() => {});
  }, [isEvaluator, evaluatorId]);

  if (!profileUser) {
    return null;
  }

  const toggleWorkingDay = (day: string) => {
    setWorkingDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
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
      if (isEvaluator && evaluatorId) {
        const res = await evaluatorsApi.updateProfile(evaluatorId, {
          name: trimmedName,
          contactNumber: trimmedPhone,
          timezone,
          overallExperienceYears: Number(overallExp),
          expertiseLevel,
          availabilityStatus,
          workingDays,
          workingHoursStart,
          workingHoursEnd,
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

  const primarySkills = evalProfile?.skillsets.filter((s) => s.isPrimary) || [];
  const secondarySkills = evalProfile?.skillsets.filter((s) => !s.isPrimary) || [];

  return (
    <PageTransition>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
            My Profile & Preferences
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
            Manage your evaluator profile, working hours, timezone, availability status, and technical expertise.
          </Typography>
        </Box>
        {isEvaluator && (
          <Button variant="outlined" onClick={() => navigate('/my-skillsets')}>
            Manage My Skillsets & Rankings
          </Button>
        )}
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
              Technical Experience & Working Schedule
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
              <TextField
                label="Working Hours From"
                type="time"
                value={workingHoursStart}
                onChange={(e) => setWorkingHoursStart(e.target.value)}
              />
              <TextField
                label="Working Hours Until"
                type="time"
                value={workingHoursEnd}
                onChange={(e) => setWorkingHoursEnd(e.target.value)}
              />
            </Box>

            <Box sx={{ mb: 2.5 }}>
              <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontWeight: 700, display: 'block', mb: 1 }}>
                Working Days
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {WEEKDAYS.map((day) => {
                  const selected = workingDays.includes(day);
                  return (
                    <Chip
                      key={day}
                      label={day}
                      clickable
                      color={selected ? 'primary' : 'default'}
                      variant={selected ? 'filled' : 'outlined'}
                      onClick={() => toggleWorkingDay(day)}
                    />
                  );
                })}
              </Box>
            </Box>

            <TextField
              label="Technical Bio"
              multiline
              minRows={2}
              fullWidth
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              sx={{ mb: 2.5 }}
            />

            <Divider sx={{ my: 2.5 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                Skillsets & Preference Summary
              </Typography>
              <Button size="small" variant="outlined" onClick={() => navigate('/my-skillsets')}>
                Edit Skillsets & Ranks
              </Button>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              <Box sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-primary)', display: 'block', mb: 1 }}>
                  Primary Skillsets
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {primarySkills.length === 0 ? (
                    <Typography variant="caption" color="text.secondary">None added</Typography>
                  ) : (
                    primarySkills.map((s) => (
                      <Chip key={s.id} size="small" label={`#${s.preferenceRank} ${s.skillName} (${s.experienceYears}y · ${s.expertiseLevel})`} />
                    ))
                  )}
                </Box>
              </Box>
              <Box sx={{ p: 1.5, borderRadius: '8px', border: '1px solid var(--color-border-subtle)' }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-secondary)', display: 'block', mb: 1 }}>
                  Secondary Skillsets
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                  {secondarySkills.length === 0 ? (
                    <Typography variant="caption" color="text.secondary">None added</Typography>
                  ) : (
                    secondarySkills.map((s) => (
                      <Chip key={s.id} size="small" variant="outlined" label={`#${s.preferenceRank} ${s.skillName} (${s.experienceYears}y · ${s.expertiseLevel})`} />
                    ))
                  )}
                </Box>
              </Box>
            </Box>
          </>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
          <Button type="submit" variant="contained">
            Save Profile Preferences
          </Button>
        </Box>
      </Paper>
    </PageTransition>
  );
};

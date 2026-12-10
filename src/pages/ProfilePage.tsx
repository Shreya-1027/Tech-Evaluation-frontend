import React, { useEffect, useState } from 'react';
import { Avatar, Box, Button, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';
import { ALL_TIMEZONES } from '../utils/formatters';
import { ROLE_LABELS } from '../types';
import { PageTransition } from '../components/PageTransition';
import { EditableProfile, saveUserProfile } from '../services/profileStorage';

export const ProfilePage: React.FC = () => {
  const { currentUser, updateCurrentUserProfile } = useAuth();
  const { users, updateUser } = useAppState();
  const { showToast } = useToast();
  const profileUser = currentUser ? users.find((user) => user.id === currentUser.id) || currentUser : null;
  const [name, setName] = useState(profileUser?.name || '');
  const [phone, setPhone] = useState(profileUser?.phone || '');
  const [timezone, setTimezone] = useState(profileUser?.timezone || 'Asia/Kolkata');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; phone?: string }>({});

  useEffect(() => {
    setName(profileUser?.name || '');
    setPhone(profileUser?.phone || '');
    setTimezone(profileUser?.timezone || 'Asia/Kolkata');
  }, [profileUser?.id, profileUser?.name, profileUser?.phone, profileUser?.timezone]);

  if (!profileUser) {
    return null;
  }

  const handleSave = (event: React.FormEvent) => {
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

  const displayList = (values: string[]) => values.length > 0 ? values.join(', ') : 'None assigned';

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700, fontSize: { xs: '1.4rem', md: '1.7rem' } }}>
          My Profile & Preferences
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          View your account details and manage your regional preference.
        </Typography>
      </Box>

      <Paper
        component="form"
        onSubmit={handleSave}
        sx={{
          maxWidth: 980,
          p: { xs: 2.25, sm: 3 },
          border: '1px solid var(--color-border)',
          borderRadius: '10px',
          background: 'var(--color-bg-card-gloss)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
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
              {profileUser.name}
            </Typography>
            <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
              {ROLE_LABELS[profileUser.role]}
            </Typography>
          </Box>
        </Box>

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          Personal Information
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
          <TextField label="User Role / Designation" value={ROLE_LABELS[profileUser.role]} disabled />
          <TextField
            label="Phone Number"
            value={phone}
            onChange={(event) => {
              setPhone(event.target.value);
              if (fieldErrors.phone) setFieldErrors((errors) => ({ ...errors, phone: undefined }));
            }}
            error={Boolean(fieldErrors.phone)}
            helperText={fieldErrors.phone || 'Optional; include country code if applicable.'}
            slotProps={{ htmlInput: { maxLength: 20 } }}
          />
        </Box>

        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
          Account Information
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
          <TextField label="Username" value={profileUser.username} disabled />
          <TextField label="Account Status" value={profileUser.active ? 'Active' : 'Inactive'} disabled />
          <TextField label="Multi-factor Authentication" value={profileUser.mfaEnabled ? 'Enabled' : 'Disabled'} disabled />
          <TextField
            select
            label="Regional Timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
          >
            {ALL_TIMEZONES.map((tz) => (
              <MenuItem key={tz.iana} value={tz.iana}>
                {tz.label}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mb: 1 }}>
          Assigned Markets: <strong>{displayList(profileUser.assignedMarkets)}</strong>
        </Typography>
        <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)' }}>
          Assigned Departments: <strong>{displayList(profileUser.assignedDepartments)}</strong>
        </Typography>
        {(profileUser.assignedTeams.length > 0 || profileUser.assignedClients.length > 0) && (
          <Typography variant="body2" sx={{ color: 'var(--color-text-secondary)', mt: 1 }}>
            Assigned Teams: <strong>{displayList(profileUser.assignedTeams)}</strong>
            {' · '}
            Assigned Clients: <strong>{displayList(profileUser.assignedClients)}</strong>
          </Typography>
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

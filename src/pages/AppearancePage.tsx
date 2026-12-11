import React from 'react';
import {
  Box, ButtonBase, Divider, Paper, Stack, Switch, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import { PageTransition } from '../components/PageTransition';
import { useAppTheme } from '../context/ThemeContext';

export const AppearancePage: React.FC = () => {
  const {
    mode, setMode, presetId, setPresetId, presets,
    showNotificationBadge, setShowNotificationBadge, density, setDensity,
  } = useAppTheme();

  return (
    <PageTransition>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 750 }}>Preferences</Typography>
        <Typography variant="body2" color="text.secondary">Personalize your workspace on this device.</Typography>
      </Box>
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>Theme</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Choose a color palette. Changes apply immediately.</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.25 }}>
            {presets.map((preset) => {
              const selected = preset.id === presetId;
              return (
                <ButtonBase key={preset.id} onClick={() => setPresetId(preset.id)} aria-pressed={selected}
                  sx={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', textAlign: 'left',
                    gap: 1.5, p: 1.5, border: 1, borderColor: selected ? 'primary.main' : 'divider',
                    borderRadius: 2, bgcolor: selected ? 'var(--color-primary-soft-bg)' : 'background.paper',
                    '&:hover, &.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
                  }}>
                  <Stack direction="row" sx={{ gap: 1.5, alignItems: "center" }}>
                    <Stack direction="row" sx={{ gap: 0.5 }} aria-hidden="true">
                      {preset.swatches.map((swatch, index) => <Box key={index} sx={{ width: 12, height: 12, borderRadius: '50%', bgcolor: swatch, border: 1, borderColor: 'divider' }} />)}
                    </Stack>
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{preset.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{preset.subtitle}</Typography>
                    </Box>
                  </Stack>
                  {selected && <CheckCircleOutlineIcon color="primary" fontSize="small" />}
                </ButtonBase>
              );
            })}
          </Box>
        </Box>
        <Divider />
        <PreferenceRow title="Appearance" description="Switch between light and dark mode.">
          <Switch checked={mode === 'dark'} onChange={(_, checked) => setMode(checked ? 'dark' : 'light')} slotProps={{ input: { 'aria-label': 'Dark mode' } }} />
        </PreferenceRow>
        <Divider />
        <PreferenceRow title="Notification badge" description="Show the unread count on the notification bell.">
          <Switch checked={showNotificationBadge} onChange={(_, checked) => setShowNotificationBadge(checked)} slotProps={{ input: { 'aria-label': 'Show notification badge' } }} />
        </PreferenceRow>
        <Divider />
        <PreferenceRow title="Display density" description="Choose how much space appears between table rows.">
          <ToggleButtonGroup size="small" exclusive value={density} onChange={(_, value) => {
            if (value === 'comfortable' || value === 'compact') setDensity(value);
          }} aria-label="Display density">
            <ToggleButton value="comfortable">Comfortable</ToggleButton>
            <ToggleButton value="compact">Compact</ToggleButton>
          </ToggleButtonGroup>
        </PreferenceRow>
      </Paper>
    </PageTransition>
  );
};

function PreferenceRow({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: { xs: 2, sm: 3 }, gap: 2, flexWrap: 'wrap' }}>
      <Box>
        <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700 }}>{title}</Typography>
        <Typography variant="body2" color="text.secondary">{description}</Typography>
      </Box>
      {children}
    </Box>
  );
}

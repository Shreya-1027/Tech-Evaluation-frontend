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
          <Box sx={{
            display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)',
            '@container (min-width: 640px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
            '@container (min-width: 1020px)': { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
          }}>
            {presets.map((preset) => {
              const selected = preset.id === presetId;
              const colors = preset[mode];
              return (
                <ButtonBase key={preset.id} onClick={() => setPresetId(preset.id)} aria-pressed={selected}
                  sx={{
                    flexDirection: 'column', alignItems: 'stretch', textAlign: 'left',
                    overflow: 'hidden', borderRadius: '16px', border: '1px solid',
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: colors.appBg, backgroundImage: colors.appMeshBg,
                    boxShadow: selected ? `0 0 0 1px ${colors.primary}` : colors.glassShadow,
                    transition: 'box-shadow 160ms ease, border-color 160ms ease',
                    '&:hover': { borderColor: colors.primary, boxShadow: colors.shadowHover },
                    '&.Mui-focusVisible': { outline: '3px solid', outlineColor: colors.primary, outlineOffset: 3 },
                  }}>
                  <Box aria-hidden="true" sx={{
                    height: 80, display: 'flex', gap: 1, p: 1.5,
                    background: `linear-gradient(180deg, ${preset.swatches[0]} 0%, ${preset.swatches[1]} 58%, ${preset.swatches[2]} 100%)`,
                  }}>
                    <Stack sx={{ width: '19%', p: 1, gap: .65, borderRadius: '8px', backgroundColor: colors.sidebarBg, backgroundImage: colors.sidebarGloss, backgroundRepeat: 'no-repeat', backgroundSize: '100% 100%', backgroundPosition: 'center bottom' }}>
                      {[1, .45, .45].map((opacity, i) => (
                        <Box key={i} sx={{ bgcolor: 'white', height: 4, borderRadius: 2, opacity }} />
                      ))}
                    </Stack>
                    <Box sx={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gridTemplateRows: '14px 1fr', gap: .75 }}>
                      <Box sx={{ gridColumn: '1 / -1', borderRadius: 1, bgcolor: colors.glassHeaderBg }} />
                      {preset.swatches.map(swatch => (
                        <Box key={swatch} sx={{ borderRadius: '7px', background: colors.cardGloss, backdropFilter: 'blur(12px)', boxShadow: colors.glassShadow, p: .8 }}>
                          <Box sx={{ width: '42%', height: 5, borderRadius: 1, bgcolor: swatch }} />
                          <Box sx={{ width: '76%', height: 3, mt: .75, bgcolor: colors.textSecondary, opacity: .35 }} />
                        </Box>
                      ))}
                    </Box>
                  </Box>
                  <Stack direction="row" sx={{ flex: 1, p: 1.5, alignItems: 'center', gap: 1, bgcolor: colors.cardBg, backdropFilter: 'blur(16px)' }}>
                    <Box sx={{ flex: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: colors.textPrimary }}>{preset.name}</Typography>
                      <Typography variant="caption" sx={{ color: colors.textSecondary }}>{preset.subtitle}</Typography>
                    </Box>
                    {selected && <CheckCircleOutlineIcon sx={{ color: colors.primary }} fontSize="small" />}
                  </Stack>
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

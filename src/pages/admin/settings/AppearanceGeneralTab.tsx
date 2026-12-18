import React, { useState } from 'react';
import {
  Box,
  Button,
  MenuItem,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useAppState } from '../../../context/AppStateContext';
import { useToast } from '../../../context/ToastContext';
import { useAppTheme } from '../../../context/ThemeContext';
import { ThemeMode, ThemePresetId } from '../../../theme/theme';

interface AppearanceGeneralTabProps {
  themeOnly?: boolean;
}

export const AppearanceGeneralTab: React.FC<AppearanceGeneralTabProps> = ({ themeOnly = false }) => {
  const { zones, workflowConfig, updateWorkflowConfig } = useAppState();
  const { showToast } = useToast();
  const { mode, presetId, presets, setMode, setPresetId, tokens } = useAppTheme();

  const [orgName, setOrgName] = useState(workflowConfig.organizationName);
  const [defaultTz, setDefaultTz] = useState(workflowConfig.defaultTimezone);

  const handleModeSelect = (nextMode: ThemeMode) => {
    setMode(nextMode);
    showToast(`Switched to ${nextMode === 'dark' ? 'Dark' : 'Light'} Mode`, 'info');
  };

  const handlePresetSelect = (id: ThemePresetId, name: string) => {
    setPresetId(id);
    showToast(`Applied "${name}" theme`, 'success');
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    if (themeOnly) {
      showToast('Theme settings are saved and applied across the application', 'success');
    } else {
      updateWorkflowConfig({
        organizationName: orgName.trim() || 'SylvaEval Enterprise',
        defaultTimezone: defaultTz,
      });
      showToast('General settings saved', 'success');
    }
  };

  return (
    <Paper
      component="form"
      onSubmit={handleSaveGeneral}
      sx={{
        p: { xs: 2.25, sm: 3 },
        border: '1px solid var(--color-border)',
        borderRadius: '10px',
        background: 'var(--color-bg-card-gloss)',
      }}
    >
      {themeOnly && <Box sx={{ mb: 3 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.4 }}>
          Appearance & Theme
        </Typography>
        <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block', mb: 2 }}>
          Choose a palette for your workspace and switch between light and dark mode.
        </Typography>

        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', mb: 1 }}>
          Display Mode
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mb: 3 }}>
          {[
            {
              id: 'light' as ThemeMode,
              title: 'Light Mode',
              desc: 'Frosted pearl surfaces with dusty rose accents',
              icon: <LightModeOutlinedIcon fontSize="small" />,
              previewBg: 'linear-gradient(135deg, #FFFFFF 0%, #FFEBB8 100%)',
            },
            {
              id: 'dark' as ThemeMode,
              title: 'Dark Mode',
              desc: 'Deep plum surfaces with accessible rose contrast',
              icon: <DarkModeOutlinedIcon fontSize="small" />,
              previewBg: 'linear-gradient(135deg, #46283A 0%, #21141D 100%)',
            },
          ].map((opt) => {
            const selected = mode === opt.id;
            return (
              <Box
                key={opt.id}
                component="button"
                type="button"
                onClick={() => handleModeSelect(opt.id)}
                sx={{
                  textAlign: 'left',
                  p: 1.75,
                  borderRadius: '10px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  background: selected ? 'var(--color-primary-soft-bg)' : 'var(--color-bg-subtle)',
                  backdropFilter: 'blur(12px)',
                  border: selected ? '1.5px solid var(--color-primary)' : '1px solid var(--color-border)',
                  boxShadow: selected
                    ? 'inset 0 1px 0 var(--color-card-inset), 0 6px 18px rgba(0, 0, 0, 0.08)'
                    : 'none',
                  transition: 'all 150ms ease',
                  '&:hover': { borderColor: 'var(--color-primary)' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '8px',
                      background: opt.previewBg,
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: opt.id === 'dark' ? '#FFF4F3' : '#3D2433',
                      flexShrink: 0,
                    }}
                  >
                    {opt.icon}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                      {opt.title}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', display: 'block' }}>
                      {opt.desc}
                    </Typography>
                  </Box>
                </Box>
                {selected && <CheckCircleIcon fontSize="small" sx={{ color: 'var(--color-primary)', flexShrink: 0 }} />}
              </Box>
            );
          })}
        </Box>

        <Typography variant="caption" sx={{ fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', mb: 1 }}>
          SylvaEval Color Palette
        </Typography>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
            gap: 1.5,
          }}
        >
          {presets.map((p) => {
            const active = presetId === p.id;
            const pTokens = mode === 'dark' ? p.dark : p.light;
            return (
              <Box
                key={p.id}
                component="button"
                type="button"
                onClick={() => handlePresetSelect(p.id, p.name)}
                sx={{
                  textAlign: 'left',
                  p: 1.65,
                  borderRadius: '10px',
                  cursor: 'pointer',
                  backgroundColor: active ? 'var(--color-bg-card)' : 'var(--color-bg-subtle)',
                  backdropFilter: 'blur(12px)',
                  border: active ? `1.5px solid ${pTokens.primary}` : '1px solid var(--color-border)',
                  boxShadow: active
                    ? 'inset 0 1px 0 var(--color-card-inset), 0 6px 18px rgba(0,0,0,0.09)'
                    : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.25,
                  transition: 'all 150ms ease',
                  '&:hover': {
                    borderColor: pTokens.primary,
                    backgroundColor: 'var(--color-bg-card)',
                  },
                }}
              >
                <Box
                  sx={{
                    width: '100%',
                    height: 44,
                    borderRadius: '7px',
                    overflow: 'hidden',
                    display: 'flex',
                    border: `1px solid ${pTokens.border}`,
                    background: `linear-gradient(180deg, ${p.swatches[0]} 0%, ${p.swatches[1]} 58%, ${p.swatches[2]} 100%)`,
                  }}
                >
                  <Box
                    sx={{
                      width: 22,
                      height: '100%',
                      backgroundColor: pTokens.sidebarBg,
                      backgroundImage: pTokens.sidebarGloss,
                      backgroundRepeat: 'no-repeat',
                      backgroundSize: '100% 100%',
                      backgroundPosition: 'center bottom',
                      borderRight: `1px solid ${pTokens.sidebarBorder}`,
                      p: 0.5,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 0.4,
                    }}
                  >
                    <Box sx={{ width: 12, height: 5, borderRadius: '2px', background: pTokens.primaryGloss }} />
                    <Box sx={{ width: 10, height: 3, borderRadius: '2px', backgroundColor: pTokens.sidebarMuted, opacity: 0.45 }} />
                    <Box sx={{ width: 12, height: 3, borderRadius: '2px', backgroundColor: pTokens.sidebarMuted, opacity: 0.3 }} />
                  </Box>
                  <Box sx={{ flex: 1, p: 0.75, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Box sx={{ width: '54%', height: 6, borderRadius: '3px', background: pTokens.primaryGloss }} />
                      <Box sx={{ display: 'flex', gap: 0.4 }}>
                        {p.swatches.map((hex) => (
                          <Box
                            key={hex}
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              backgroundColor: hex,
                              border: '1px solid rgba(255,255,255,0.45)',
                            }}
                          />
                        ))}
                      </Box>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <Box sx={{ flex: 1, height: 13, borderRadius: '3px', background: pTokens.cardGloss, border: `1px solid ${pTokens.border}` }} />
                      <Box sx={{ flex: 1, height: 13, borderRadius: '3px', background: pTokens.cardGloss, border: `1px solid ${pTokens.border}` }} />
                    </Box>
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: 'var(--color-text-primary)', lineHeight: 1.25 }}>
                      {p.name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'var(--color-text-secondary)', fontSize: '0.7rem', display: 'block', mt: 0.35, lineHeight: 1.35 }}>
                      {p.subtitle}
                    </Typography>
                  </Box>
                  {active && <CheckCircleIcon fontSize="small" sx={{ color: tokens.primary, flexShrink: 0, mt: 0.1 }} />}
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>}

      {!themeOnly && (
        <>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Workspace Identity & Default Localization
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
            <TextField
              label="Platform Organization Name"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              required
            />
            <TextField
              select
              label="Default System Timezone"
              value={defaultTz}
              onChange={(e) => setDefaultTz(e.target.value)}
            >
              {defaultTz && !zones.some(z => z.iana === defaultTz) && <MenuItem value={defaultTz}>{defaultTz}</MenuItem>}
              {zones.map((tz) => (
                <MenuItem key={tz.iana} value={tz.iana}>
                  {tz.label}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        </>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 3 }}>
        <Button type="submit" variant="contained" sx={{ whiteSpace: 'nowrap' }}>
          {themeOnly ? 'Save Theme Settings' : 'Save General Settings'}
        </Button>
      </Box>
    </Paper>
  );
};

import React, { createContext, useLayoutEffect, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Theme } from '@mui/material/styles';
import {
  buildAppTheme,
  getPresetById,
  getTokensForTheme,
  THEME_PRESETS,
  ThemeMode,
  ThemePaletteTokens,
  ThemePresetDefinition,
  ThemePresetId,
} from '../theme/theme';

const MODE_STORAGE_KEY = 'sylvaeval_theme_mode';
const PRESET_STORAGE_KEY = 'sylvaeval_theme_preset';
const BERRY_ROSE_THEME_INIT_KEY = 'sylvaeval_berry_rose_v1';

type DisplayDensity = 'comfortable' | 'compact';
const BADGE_STORAGE_KEY = 'sylvaeval_notification_badge';
const DENSITY_STORAGE_KEY = 'sylvaeval_display_density';

interface ThemeContextValue {
  mode: ThemeMode;
  showNotificationBadge: boolean;
  setShowNotificationBadge: (show: boolean) => void;
  density: DisplayDensity;
  setDensity: (density: DisplayDensity) => void;
  presetId: ThemePresetId;
  preset: ThemePresetDefinition;
  tokens: ThemePaletteTokens;
  muiTheme: Theme;
  presets: ThemePresetDefinition[];
  setMode: (mode: ThemeMode) => void;
  toggleMode: () => void;
  setPresetId: (id: ThemePresetId) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function isValidMode(val: string | null): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

function isValidPreset(val: string | null): val is ThemePresetId {
  return THEME_PRESETS.some((p) => p.id === val);
}

function applyCssVariables(tokens: ThemePaletteTokens, mode: ThemeMode, presetId: ThemePresetId) {
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.setAttribute('data-theme-mode', mode);
  root.setAttribute('data-theme-preset', presetId);
  root.style.colorScheme = mode;

  const vars: Record<string, string> = {
    '--color-primary-gradient': tokens.primaryGloss,
    '--color-secondary-gradient': tokens.primaryGlossHover,
    '--color-primary': tokens.primary,
    '--color-primary-solid': tokens.primarySolid,
    '--color-primary-hover': tokens.primaryDark,
    '--color-primary-gloss': tokens.primaryGloss,
    '--color-primary-gloss-hover': tokens.primaryGlossHover,
    '--color-primary-soft-bg': tokens.primarySoftBg,
    '--color-primary-soft-border': tokens.primarySoftBorder,
    '--color-secondary': tokens.secondary,
    '--color-accent': tokens.accent,
    '--color-accent-soft': tokens.accentSoft,
    '--color-accent-border': tokens.accentBorder,
    '--color-information': tokens.information,
    '--color-information-soft': tokens.informationSoft,
    '--color-information-border': tokens.informationBorder,
    '--color-information-text': tokens.informationText,
    '--color-secondary-soft': tokens.secondarySoft,
    '--color-sidebar': tokens.sidebarBg,
    '--color-sidebar-gloss': tokens.sidebarGloss,
    '--color-sidebar-hover': tokens.sidebarHover,
    '--color-sidebar-active': tokens.sidebarActive,
    '--color-sidebar-active-text': tokens.sidebarActiveText,
    '--color-sidebar-text': tokens.sidebarText,
    '--color-sidebar-muted': tokens.sidebarMuted,
    '--color-bg-app': tokens.appBg,
    '--color-bg-app-mesh': tokens.appMeshBg,
    '--color-bg-card': tokens.cardBg,
    '--color-bg-card-gloss': tokens.cardGloss,
    '--color-card-inset': tokens.cardInset,
    '--color-glass-header': tokens.glassHeaderBg,
    '--color-glass-overlay': tokens.glassOverlayBg,
    '--color-glass-border': tokens.glassBorder,
    '--color-glass-shadow': tokens.glassShadow,
    '--color-bg-subtle': tokens.subtleBg,
    '--color-bg-hover': tokens.hoverBg,
    '--color-bg-illustration': tokens.illustrationBg,
    '--color-bg-illustration-grad': tokens.illustrationGrad,
    '--color-text-primary': tokens.textPrimary,
    '--color-text-secondary': tokens.textSecondary,
    '--color-text-muted': tokens.textMuted,
    '--color-border': tokens.border,
    '--color-border-subtle': tokens.borderSubtle,
    '--color-success': tokens.success,
    '--color-success-text': tokens.successText,
    '--color-success-soft': tokens.successSoft,
    '--color-success-border': tokens.successBorder,
    '--color-pending': tokens.pending,
    '--color-pending-text': tokens.pendingText,
    '--color-pending-soft': tokens.pendingSoft,
    '--color-pending-border': tokens.pendingBorder,
    '--color-error': tokens.error,
    '--color-error-text': tokens.errorText,
    '--color-error-soft': tokens.errorSoft,
    '--color-error-border': tokens.errorBorder,
    '--color-neutral-soft': tokens.neutralSoft,
    '--color-neutral-border': tokens.neutralBorder,
    '--color-scrollbar-track': tokens.scrollbarTrack,
    '--color-scrollbar-thumb': tokens.scrollbarThumb,
    '--radius-sm': '8px',
    '--radius-md': '12px',
    '--radius-lg': '18px',
    '--shadow-card': tokens.glassShadow,
    '--shadow-hover': tokens.shadowHover,

    // FullCalendar synced glass tokens
    '--fc-classic-button': tokens.primarySolid,
    '--fc-classic-button-border': tokens.primarySolid,
    '--fc-classic-button-strong': tokens.primaryDark,
    '--fc-classic-button-strong-border': tokens.primaryDark,
    '--fc-classic-primary': tokens.primarySolid,
    '--fc-classic-primary-foreground': '#FFFFFF',
    '--fc-classic-event': tokens.primarySolid,
    '--fc-classic-event-contrast': '#FFFFFF',
    '--fc-classic-background-event': tokens.secondary,
    '--fc-classic-highlight': mode === 'dark' ? 'rgba(120, 192, 224, 0.14)' : 'rgba(120, 192, 224, 0.22)',
    '--fc-classic-today': mode === 'dark' ? 'rgba(120, 192, 224, 0.12)' : 'rgba(120, 192, 224, 0.18)',
    '--fc-classic-now': tokens.error,
    '--fc-classic-background': 'transparent',
    '--fc-classic-faint': mode === 'dark' ? 'rgba(120, 192, 224, 0.04)' : 'rgba(25, 43, 194, 0.03)',
    '--fc-classic-muted': mode === 'dark' ? 'rgba(120, 192, 224, 0.07)' : 'rgba(25, 43, 194, 0.06)',
    '--fc-classic-strong': mode === 'dark' ? 'rgba(120, 192, 224, 0.12)' : 'rgba(25, 43, 194, 0.12)',
    '--fc-classic-foreground': tokens.textPrimary,
    '--fc-classic-faint-foreground': tokens.textSecondary,
    '--fc-classic-muted-foreground': tokens.textMuted,
    '--fc-classic-border': tokens.border,
    '--fc-classic-strong-border': tokens.secondary,
    '--fc-border-color': tokens.border,
    '--fc-button-text-color': tokens.textPrimary,
    '--fc-button-bg-color': tokens.subtleBg,
    '--fc-button-border-color': tokens.border,
    '--fc-button-hover-bg-color': tokens.hoverBg,
    '--fc-button-hover-border-color': tokens.secondary,
    '--fc-button-active-bg-color': tokens.primarySolid,
    '--fc-button-active-border-color': tokens.primarySolid,
    '--fc-event-bg-color': tokens.primarySolid,
    '--fc-event-border-color': tokens.primaryDark,
    '--fc-event-text-color': '#FFFFFF',
    '--fc-today-bg-color': tokens.primarySoftBg,
    '--fc-highlight-color': tokens.primarySoftBorder,
    '--fc-now-indicator-color': tokens.primary,
    '--fc-page-bg-color': 'transparent',
    '--fc-neutral-bg-color': tokens.subtleBg,
    '--fc-neutral-text-color': tokens.textSecondary,
    '--fc-list-event-hover-bg-color': tokens.hoverBg,
  };

  Object.entries(vars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

export const AppThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [showNotificationBadge, setShowNotificationBadge] = useState(() => localStorage.getItem(BADGE_STORAGE_KEY) !== 'false');
  const [density, setDensity] = useState<DisplayDensity>(() => localStorage.getItem(DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'comfortable');

  useEffect(() => {
    localStorage.setItem(BADGE_STORAGE_KEY, String(showNotificationBadge));
    localStorage.setItem(DENSITY_STORAGE_KEY, density);
  }, [showNotificationBadge, density]);

  const [mode, setModeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(MODE_STORAGE_KEY);
    return isValidMode(saved) ? saved : 'light';
  });

  const [presetId, setPresetIdState] = useState<ThemePresetId>(() => {
    if (!localStorage.getItem(BERRY_ROSE_THEME_INIT_KEY)) {
      localStorage.setItem(BERRY_ROSE_THEME_INIT_KEY, '1');
      localStorage.setItem(PRESET_STORAGE_KEY, 'sylva-berry-rose');
      return 'sylva-berry-rose';
    }
    const saved = localStorage.getItem(PRESET_STORAGE_KEY);
    if (isValidPreset(saved)) return saved;
    localStorage.setItem(PRESET_STORAGE_KEY, 'sylva-berry-rose');
    return 'sylva-berry-rose';
  });

  const preset = useMemo(() => getPresetById(presetId), [presetId]);
  const tokens = useMemo(() => getTokensForTheme(presetId, mode), [presetId, mode]);
  const muiTheme = useMemo(() => buildAppTheme(presetId, mode), [presetId, mode]);

  useLayoutEffect(() => {
    applyCssVariables(tokens, mode, presetId);
  }, [tokens, mode, presetId]);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    localStorage.setItem(MODE_STORAGE_KEY, nextMode);
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem(MODE_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setPresetId = useCallback((nextPreset: ThemePresetId) => {
    setPresetIdState(nextPreset);
    localStorage.setItem(PRESET_STORAGE_KEY, nextPreset);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      showNotificationBadge,
      setShowNotificationBadge,
      density,
      setDensity,
      presetId,
      preset,
      tokens,
      muiTheme,
      presets: THEME_PRESETS,
      setMode,
      toggleMode,
      setPresetId,
    }),
    [mode, showNotificationBadge, density, presetId, preset, tokens, muiTheme, setMode, toggleMode, setPresetId]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used within AppThemeProvider');
  }
  return ctx;
}

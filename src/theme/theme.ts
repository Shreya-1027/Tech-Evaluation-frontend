import { createTheme, alpha, Theme } from '@mui/material/styles';

export type ThemeMode = 'light' | 'dark';

export type ThemePresetId = 'sylva-berry-rose' | 'crimson-noir' | 'arctic-teal' | 'iris' | 'cobalt' | 'ember' | 'evergreen';

export interface ThemePaletteTokens {
  primary: string;
  primarySolid: string;
  primaryDark: string;
  primaryGloss: string;
  primaryGlossHover: string;
  primarySoftBg: string;
  primarySoftBorder: string;
  secondary: string;
  secondaryDark: string;
  secondarySoft: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  information: string;
  informationSoft: string;
  informationBorder: string;
  informationText: string;
  sidebarBg: string;
  sidebarGloss: string;
  sidebarHover: string;
  sidebarActive: string;
  sidebarActiveText: string;
  sidebarBorder: string;
  sidebarText: string;
  sidebarMuted: string;
  sidebarFooterBg: string;
  appBg: string;
  appMeshBg: string;
  cardBg: string;
  cardGloss: string;
  cardInset: string;
  glassHeaderBg: string;
  glassOverlayBg: string;
  glassBorder: string;
  glassShadow: string;
  shadowHover: string;
  subtleBg: string;
  hoverBg: string;
  illustrationBg: string;
  illustrationGrad: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderSubtle: string;
  success: string;
  successText: string;
  successSoft: string;
  successBorder: string;
  pending: string;
  pendingText: string;
  pendingSoft: string;
  pendingBorder: string;
  error: string;
  errorText: string;
  errorSoft: string;
  errorBorder: string;
  neutralSoft: string;
  neutralBorder: string;
  scrollbarTrack: string;
  scrollbarThumb: string;
  chartPalette: [string, string, string, string, string, string, string, string];
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
}

const brandGradient = 'linear-gradient(180deg, #5C82FF 0%, #4068F0 100%)';
const secondaryGradient = 'linear-gradient(180deg, #4068F0 0%, #2E4FD6 100%)';

function svgBackground(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const pageWave = svgBackground(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 900" preserveAspectRatio="none"><rect width="1440" height="900" fill="#E7EEFE"/><path fill="#F7F9FF" d="M0 0h1440v210C1100 280 760 70 420 150 180 200 40 70 0 130Z"/><path fill="#D4E1FC" d="M0 80c280-70 540 130 840 10 280-90 460 90 600-10v280c-360 90-700-160-1040 0C160 430 20 250 0 340Z"/><path fill="#C5D6FC" d="M0 270c320-100 680 180 1040 0 200-100 340 80 400 0v340c-380 120-800-200-1140 20C120 730 10 510 0 590Z"/><path fill="#DEE7FD" d="M0 560c300-90 700 160 1080-20 200-110 340 100 360 20V900H0Z"/><path fill="#F4F7FF" fill-opacity=".7" d="M980-20c180 80 340 220 540 100v220c-260 80-460-160-620-70Z"/></svg>`);

function sidebarWaveFor(dark: string, mid: string, faint: string): string {
  return svgBackground(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 1000" preserveAspectRatio="none"><defs><linearGradient id="wave" gradientUnits="userSpaceOnUse" x1="100" y1="680" x2="100" y2="1000"><stop offset="0" stop-color="${mid}" stop-opacity="0"/><stop offset="0.3" stop-color="${mid}" stop-opacity="0.5"/><stop offset="0.68" stop-color="${faint}"/><stop offset="1" stop-color="${faint}"/></linearGradient><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8"/></filter></defs><rect width="200" height="1000" fill="${dark}"/><path filter="url(#soft)" fill="url(#wave)" d="M-50 760C20 690 90 860 160 740C200 680 240 800 270 730V1100H-50Z"/></svg>`);
}

const sidebarWave = svgBackground(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 1000" preserveAspectRatio="none"><defs><linearGradient id="wave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16306F" stop-opacity="0"/><stop offset="0.34" stop-color="#2A4CB8" stop-opacity="0.4"/><stop offset="0.68" stop-color="#3A64E2"/><stop offset="1" stop-color="#4C78F6"/></linearGradient><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10"/></filter></defs><rect width="200" height="1000" fill="#101A3C"/><path filter="url(#soft)" fill="url(#wave)" d="M-50 760C20 690 90 860 160 740C200 680 240 800 270 730V1100H-50Z"/></svg>`);

const lightTokens: ThemePaletteTokens = {
  primary: '#4068F0',
  primarySolid: '#4068F0',
  primaryDark: '#2E4FD6',
  primaryGloss: brandGradient,
  primaryGlossHover: secondaryGradient,
  primarySoftBg: '#E8EEFF',
  primarySoftBorder: 'rgba(64, 104, 240, 0.22)',
  secondary: '#7B96F8',
  secondaryDark: '#4068F0',
  secondarySoft: '#EEF2FF',
  accent: '#D6E2FF',
  accentSoft: '#F4F7FF',
  accentBorder: 'rgba(64, 104, 240, 0.2)',
  information: '#3E6FD8',
  informationSoft: '#E8EEFF',
  informationBorder: 'rgba(64, 104, 240, 0.22)',
  informationText: '#2E4FD6',
  sidebarBg: '#132049',
  sidebarGloss: sidebarWave,
  sidebarHover: 'rgba(255, 255, 255, 0.08)',
  sidebarActive: '#4068F0',
  sidebarActiveText: '#FFFFFF',
  sidebarBorder: 'rgba(255, 255, 255, 0.1)',
  sidebarText: '#F4F7FF',
  sidebarMuted: 'rgba(228, 234, 255, 0.72)',
  sidebarFooterBg: 'rgba(255, 255, 255, 0.06)',
  appBg: '#E7EEFE',
  appMeshBg: pageWave,
  cardBg: '#FFFFFF',
  cardGloss: '#FFFFFF',
  cardInset: '#FFFFFF',
  glassHeaderBg: 'rgba(255, 255, 255, 0.9)',
  glassOverlayBg: '#FFFFFF',
  glassBorder: 'rgba(226, 233, 252, 0.95)',
  glassShadow: '0 10px 28px rgba(28, 44, 98, 0.07)',
  shadowHover: '0 14px 32px rgba(64, 104, 240, 0.16)',
  subtleBg: '#F5F8FE',
  hoverBg: '#EEF3FF',
  illustrationBg: '#EEF3FF',
  illustrationGrad: pageWave,
  textPrimary: '#1A2340',
  textSecondary: '#5B6B8C',
  textMuted: '#8B97B0',
  border: '#E1E8F5',
  borderSubtle: '#E8EEF6',
  success: '#1F9D62',
  successText: '#128A42',
  successSoft: '#E7F8EE',
  successBorder: 'rgba(31, 157, 98, 0.22)',
  pending: '#D99A36',
  pendingText: '#8A611F',
  pendingSoft: '#FFF3DF',
  pendingBorder: 'rgba(217, 154, 54, 0.26)',
  error: '#E11D48',
  errorText: '#BE123C',
  errorSoft: '#FDECEC',
  errorBorder: 'rgba(225, 29, 72, 0.2)',
  neutralSoft: '#F5F8FE',
  neutralBorder: '#E1E8F5',
  scrollbarTrack: '#F4F7FF',
  scrollbarThumb: '#C9D4EE',
  chartPalette: ['#4068F0', '#7B96F8', '#1F9D62', '#E11D48', '#8B5CF6', '#D99A36', '#3E6FD8', '#5B6B8C'],
};

const darkTokens: ThemePaletteTokens = {
  ...lightTokens,
  primary: '#8EABFF',
  primarySolid: '#4068F0',
  primaryDark: '#2E4FD6',
  primaryGloss: brandGradient,
  primaryGlossHover: secondaryGradient,
  primarySoftBg: 'rgba(64, 104, 240, 0.18)',
  primarySoftBorder: 'rgba(142, 171, 255, 0.28)',
  secondary: '#A9BEFF',
  secondaryDark: '#7B96F8',
  secondarySoft: 'rgba(64, 104, 240, 0.2)',
  accentSoft: 'rgba(214, 226, 255, 0.12)',
  accentBorder: 'rgba(142, 171, 255, 0.24)',
  informationSoft: 'rgba(64, 104, 240, 0.18)',
  informationBorder: 'rgba(142, 171, 255, 0.24)',
  informationText: '#C9D8FF',
  sidebarBg: '#0C1430',
  sidebarGloss: sidebarWave,
  sidebarHover: 'rgba(255, 255, 255, 0.08)',
  sidebarActive: '#4068F0',
  sidebarActiveText: '#FFFFFF',
  sidebarBorder: 'rgba(214, 226, 255, 0.12)',
  sidebarText: '#F4F7FF',
  sidebarMuted: 'rgba(214, 226, 255, 0.7)',
  sidebarFooterBg: 'rgba(255, 255, 255, 0.05)',
  appBg: '#0C1430',
  appMeshBg: 'radial-gradient(720px 320px at 80% -10%, rgba(64, 104, 240, 0.28), transparent 60%), linear-gradient(180deg, #121C46 0%, #0C1430 100%)',
  cardBg: 'rgba(21, 34, 76, 0.92)',
  cardGloss: 'rgba(21, 34, 76, 0.92)',
  cardInset: 'rgba(255, 255, 255, 0.06)',
  glassHeaderBg: 'rgba(18, 28, 70, 0.9)',
  glassOverlayBg: '#15224C',
  glassBorder: 'rgba(214, 226, 255, 0.12)',
  glassShadow: '0 10px 28px rgba(0, 0, 0, 0.28)',
  shadowHover: '0 14px 32px rgba(0, 0, 0, 0.36)',
  subtleBg: '#1A274F',
  hoverBg: 'rgba(255, 255, 255, 0.06)',
  illustrationBg: '#1A274F',
  illustrationGrad: 'linear-gradient(135deg, rgba(64, 104, 240, 0.24), rgba(64, 104, 240, 0.08))',
  textPrimary: '#F4F7FF',
  textSecondary: '#C5D0E8',
  textMuted: '#9AABC8',
  border: 'rgba(214, 226, 255, 0.14)',
  borderSubtle: 'rgba(214, 226, 255, 0.08)',
  success: '#43B982',
  successText: '#8BE0B4',
  successSoft: 'rgba(31, 157, 98, 0.2)',
  successBorder: 'rgba(67, 185, 130, 0.26)',
  pending: '#E8AD55',
  pendingText: '#F4D099',
  pendingSoft: 'rgba(217, 145, 43, 0.18)',
  pendingBorder: 'rgba(232, 173, 85, 0.28)',
  error: '#FB7185',
  errorText: '#FECDD3',
  errorSoft: 'rgba(225, 29, 72, 0.18)',
  errorBorder: 'rgba(251, 113, 133, 0.28)',
  neutralSoft: 'rgba(255, 255, 255, 0.05)',
  neutralBorder: 'rgba(214, 226, 255, 0.14)',
  scrollbarTrack: '#0C1430',
  scrollbarThumb: '#3A4E86',
  chartPalette: ['#8EABFF', '#4068F0', '#43B982', '#FB7185', '#C4B5FD', '#E8AD55', '#7B96F8', '#C5D0E8'],
};

function glassPreset(
  id: ThemePresetId, name: string, subtitle: string,
  swatches: ThemePresetDefinition['swatches'], frost: string, ink: string, night: string,
): ThemePresetDefinition {
  const [base, mid, ice] = swatches;
  function palette(dark: boolean): ThemePaletteTokens {
    const primary = dark ? ice : base;
    const pane = dark ? ink : '#FFFFFF';
    const edge = alpha(primary, dark ? .24 : .19);
    const soft = alpha(primary, dark ? .11 : .075);
    const shadow = dark ? '#000000' : ink;
    const inset = alpha('#FFFFFF', dark ? .13 : .9);
    const bg = dark ? night : frost;
    const secondary = dark ? ice : mid;
    return {
      ...(dark ? darkTokens : lightTokens),
      primary, primarySolid: base, primaryDark: ink,
      primaryGloss: `linear-gradient(125deg, ${base}, ${ink})`,
      primaryGlossHover: `linear-gradient(125deg, ${ink}, ${base})`,
      primarySoftBg: soft, primarySoftBorder: edge,
      secondary, secondaryDark: base, secondarySoft: alpha(mid, .16),
      accent: ice, accentSoft: alpha(ice, .2), accentBorder: alpha(mid, .4),
      information: dark ? '#91C7FF' : '#386696',
      informationSoft: alpha('#589CE4', .13), informationBorder: alpha('#589CE4', .29),
      informationText: dark ? '#B3D8FF' : '#285179',
      sidebarBg: dark ? night : ink,
      sidebarGloss: sidebarWaveFor(dark ? night : ink, dark ? base : mid, dark ? mid : ice),
      sidebarHover: alpha(ice, .12), sidebarActive: alpha(ice, .2),
      sidebarActiveText: '#FFFFFF', sidebarBorder: alpha(ice, .24),
      sidebarText: '#FFFFFF', sidebarMuted: alpha('#FFFFFF', .8), sidebarFooterBg: alpha(ice, .08),
      appBg: bg,
      appMeshBg: 'none',
      cardBg: alpha(pane, dark ? .68 : .59),
      cardGloss: `linear-gradient(135deg, ${alpha(pane, .86)}, ${alpha(pane, .49)})`,
      cardInset: inset, glassHeaderBg: alpha(pane, .76), glassOverlayBg: pane,
      glassBorder: dark ? alpha(ice, .22) : alpha(pane, .86),
      glassShadow: `inset 0 1px 0 ${inset}, 0 8px 26px ${alpha(shadow, dark ? .22 : .09)}`,
      shadowHover: `0 12px 32px ${alpha(shadow, dark ? .35 : .16)}`,
      subtleBg: dark ? night : frost, hoverBg: alpha(primary, .1),
      illustrationBg: bg, illustrationGrad: `linear-gradient(140deg, ${bg}, ${dark ? ink : ice})`,
      textPrimary: dark ? '#F8FAFF' : ink, textSecondary: dark ? '#D6E1EC' : '#425166',
      textMuted: dark ? '#BDCCDA' : '#536277', border: edge, borderSubtle: alpha(primary, .12),
      neutralSoft: soft, neutralBorder: edge, scrollbarTrack: bg, scrollbarThumb: alpha(primary, .43),
      chartPalette: dark
        ? [ice, '#FFBB83', '#95BFFF', '#ECA3CB', '#71DBB0', '#D4B3FF', '#FFDA79', '#CFDFEB']
        : [base, mid, '#5162AB', '#AF4772', '#AF681C', '#13836A', '#8646A0', '#546577'],
    };
  }
  return { id, name, subtitle, swatches, light: palette(false), dark: palette(true) };
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'sylva-berry-rose',
    name: 'Sapphire Cloud',
    subtitle: 'Navy, cornflower and ice blue',
    swatches: ['#15224C', '#4068F0', '#E6EDFC'],
    light: lightTokens,
    dark: darkTokens,
  },
  glassPreset('crimson-noir', 'Crimson Noir', 'Deep crimson, burgundy and warm rose',
    ['#7A1625', '#B52D3F', '#E69AA6'], '#F8F2F3', '#321019', '#15090D'),
  glassPreset('arctic-teal', 'Arctic Teal', 'Deep teal, glacier blue and mint',
    ['#006267', '#119A9F', '#90F1E5'], '#E3F7F8', '#0A343E', '#041C25'),
  glassPreset('iris', 'Iris Mist', 'Violet, lavender and pale orchid',
    ['#58349D', '#9263DB', '#EDBCFF'], '#F2EDFF', '#2D1E50', '#171029'),
  glassPreset('cobalt', 'Cobalt Sky', 'Sapphire, cornflower and ice blue',
    ['#214FAD', '#497EE5', '#9ADFFF'], '#EBF3FF', '#112E56', '#09182F'),
  glassPreset('ember', 'Amber Sunset', 'Burnt sienna, coral and apricot',
    ['#963D22', '#DC6951', '#FFD18C'], '#FFF2E7', '#47232A', '#271419'),
  glassPreset('evergreen', 'Evergreen', 'Forest green, sage and lime',
    ['#225B39', '#63964B', '#D4EF97'], '#EFF7E8', '#16372B', '#0C201A'),
];

export function getPresetById(id: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((p) => p.id === id) || THEME_PRESETS[0];
}

export function getTokensForTheme(presetId: ThemePresetId, mode: ThemeMode): ThemePaletteTokens {
  const preset = getPresetById(presetId);
  return mode === 'dark' ? preset.dark : preset.light;
}

export const APP_COLORS = THEME_PRESETS[0].light;
export const CHART_PALETTE = THEME_PRESETS[0].light.chartPalette;

export function buildAppTheme(presetId: ThemePresetId, mode: ThemeMode): Theme {
  const c = getTokensForTheme(presetId, mode);
  const isDark = mode === 'dark';

  const theme = createTheme({
    palette: {
      mode,
      primary: {
        main: c.primary,
        dark: c.primaryDark,
        light: c.secondary,
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: c.secondary,
        dark: c.secondaryDark,
        light: c.illustrationBg,
        contrastText: isDark ? c.appBg : '#FFFFFF',
      },
      success: {
        main: c.success,
        light: c.successSoft,
        dark: c.successText,
        contrastText: '#FFFFFF',
      },
      warning: {
        main: c.pending,
        light: c.pendingSoft,
        dark: c.pendingText,
        contrastText: c.textPrimary,
      },
      error: {
        main: c.error,
        light: c.errorSoft,
        dark: c.errorText,
        contrastText: '#FFFFFF',
      },
      info: {
        main: c.information,
        light: c.illustrationBg,
        dark: c.primaryDark,
        contrastText: '#FFFFFF',
      },
      text: {
        primary: c.textPrimary,
        secondary: c.textSecondary,
      },
      background: {
        default: c.appBg,
        paper: c.cardBg,
      },
      divider: c.border,
      action: {
        hover: alpha(c.primary, isDark ? 0.12 : 0.06),
        selected: alpha(c.primary, isDark ? 0.2 : 0.11),
        focus: alpha(c.primary, isDark ? 0.24 : 0.15),
      },
    },
    typography: {
      fontFamily: '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      h1: { fontWeight: 700, letterSpacing: '-0.02em', color: c.textPrimary },
      h2: { fontWeight: 700, letterSpacing: '-0.015em', color: c.textPrimary },
      h3: { fontWeight: 700, letterSpacing: '-0.01em', color: c.textPrimary },
      h4: { fontWeight: 700, color: c.textPrimary },
      h5: { fontWeight: 600, color: c.textPrimary },
      h6: { fontWeight: 600, color: c.textPrimary },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    shape: {
      borderRadius: 12,
    },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 10,
            fontWeight: 600,
            paddingLeft: 16,
            paddingRight: 16,
            whiteSpace: 'nowrap',
            '@media (max-width: 599px)': { whiteSpace: 'normal', maxWidth: '100%' },
            transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
            '&:focus-visible': {
              outline: `2px solid ${c.secondary}`,
              outlineOffset: 2,
            },
            '&.MuiButton-containedPrimary': {
              background: c.primaryGloss,
              color: '#FFFFFF',
              boxShadow: `0 4px 12px ${alpha(isDark ? '#000000' : c.primarySolid, .2)}`,
              '&:hover': {
                background: c.primaryGlossHover,
                boxShadow: c.shadowHover,
                transform: 'translateY(-1px)',
              },
              '&.Mui-disabled': { color: 'rgba(255,255,255,0.72)', opacity: 0.68 },
            },
            '&.MuiButton-containedSecondary': {
              backgroundColor: c.accent,
              color: c.primaryDark,
              '&:hover': {
                backgroundColor: alpha(c.accent, .85),
                transform: 'translateY(-1px)',
              },
            },
            '&.MuiButton-outlinedPrimary': {
              borderColor: c.primarySoftBorder,
              color: c.primary,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.72)',
              '&:hover': {
                borderColor: c.secondary,
                backgroundColor: c.primarySoftBg,
              },
            },
            '&.MuiButton-outlinedSecondary': {
              borderColor: c.primarySoftBorder,
              color: c.primary,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.72)',
              '&:hover': {
                borderColor: c.secondary,
                backgroundColor: c.primarySoftBg,
              },
            },
            '&.MuiButton-textPrimary': {
              color: c.primary,
              '&:hover': { backgroundColor: c.primarySoftBg },
            },
            '&.MuiButton-textSecondary': {
              color: c.primary,
              '&:hover': { backgroundColor: c.primarySoftBg },
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            transition: 'background-color 160ms ease, color 160ms ease, transform 160ms ease',
            '&:hover': { backgroundColor: c.primarySoftBg, color: c.primary },
            '&:focus-visible': { outline: `2px solid ${c.secondary}`, outlineOffset: 2 },
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundColor: c.cardBg,
            backgroundImage: 'none',
            color: c.textPrimary,
            borderColor: c.border,
            borderRadius: 18,
            backdropFilter: 'blur(18px) saturate(125%)',
            WebkitBackdropFilter: 'blur(18px) saturate(125%)',
            boxShadow: c.glassShadow,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            border: `1px solid ${c.border}`,
            borderRadius: 18,
            backgroundColor: c.cardBg,
            backgroundImage: 'none',
            boxShadow: c.glassShadow,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: 'none',
            border: `1px solid ${c.border}`,
            borderRadius: 18,
            boxShadow: c.glassShadow,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: 'none',
            color: c.textPrimary,
            borderColor: c.border,
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: 'none',
            border: `1px solid ${c.border}`,
            borderRadius: 10,
            boxShadow: c.glassShadow,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#FFFFFF',
            color: c.textPrimary,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: c.border,
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: c.secondary,
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: c.primary,
              borderWidth: 1.5,
            },
            '&.Mui-focused': {
              boxShadow: `0 0 0 3px ${alpha(c.primary, isDark ? 0.18 : 0.1)}`,
            },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: c.textSecondary,
            '&.Mui-focused': {
              color: c.primary,
            },
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            color: c.secondary,
            '&.Mui-checked': {
              color: c.primary,
            },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          switchBase: {
            '&.Mui-checked': {
              color: c.primary,
              '& + .MuiSwitch-track': {
                backgroundColor: c.secondary,
              },
            },
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            minHeight: 40,
            color: c.textSecondary,
            '&.Mui-selected': {
              color: c.primary,
            },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          root: {
            minHeight: 40,
          },
          indicator: {
            background: `linear-gradient(90deg, ${c.primary} 0%, ${c.secondary} 100%)`,
            height: 2.5,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            fontWeight: 600,
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            backgroundColor: c.subtleBg,
            borderRadius: 4,
          },
          bar: {
            background: `linear-gradient(90deg, ${c.primarySolid} 0%, ${c.secondary} 100%)`,
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            marginLeft: 4,
            marginRight: 4,
            '&.Mui-selected': {
              backgroundColor: alpha(c.primary, isDark ? 0.18 : 0.1),
              '&:hover': {
                backgroundColor: alpha(c.primary, isDark ? 0.24 : 0.14),
              },
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderColor: c.borderSubtle,
            color: c.textPrimary,
          },
          head: {
            backgroundColor: c.subtleBg,
            color: c.textSecondary,
            fontWeight: 700,
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            borderColor: c.border,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(12px)',
          },
          standard: {
            '&.MuiAlert-standardInfo': {
              backgroundColor: c.subtleBg,
              color: c.textPrimary,
              border: `1px solid ${c.border}`,
              '& .MuiAlert-icon': { color: c.primary },
            },
            '&.MuiAlert-standardWarning': {
              backgroundColor: c.pendingSoft,
              color: c.pendingText,
              border: `1px solid ${c.pendingBorder}`,
              '& .MuiAlert-icon': { color: c.pending },
            },
            '&.MuiAlert-standardSuccess': {
              backgroundColor: c.successSoft,
              color: c.successText,
              border: `1px solid ${c.successBorder}`,
              '& .MuiAlert-icon': { color: c.success },
            },
            '&.MuiAlert-standardError': {
              backgroundColor: c.errorSoft,
              color: c.errorText,
              border: `1px solid ${c.errorBorder}`,
              '& .MuiAlert-icon': { color: c.error },
            },
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: c.primaryDark,
            color: '#FFFFFF',
            fontSize: '0.75rem',
            borderRadius: 8,
          },
        },
      },
      MuiAccordion: {
        styleOverrides: {
          root: {
            backgroundColor: c.cardBg,
            color: c.textPrimary,
            border: `1px solid ${c.borderSubtle}`,
            boxShadow: 'none',
            '&:before': { display: 'none' },
            '&.Mui-expanded': { margin: 0 },
          },
        },
      },
      MuiPaginationItem: {
        styleOverrides: {
          root: {
            '&.Mui-selected': {
              backgroundColor: c.primarySoftBg,
              color: c.primary,
              '&:hover': { backgroundColor: c.primarySoftBg },
            },
          },
        },
      },
    },
  });
  return isDark ? withDarkContrast(theme, c) : theme;
}

/** Dark palettes use pale accents, so filled controls need deeper backgrounds behind white text. */
function withDarkContrast(theme: Theme, c: ThemePaletteTokens): Theme {
  const fills = {
    primary: [c.primarySolid, c.primaryDark],
    secondary: [c.primarySolid, c.primaryDark],
    success: ['#15803D', '#166534'],
    error: ['#D61F45', '#BE123C'],
    info: ['#2F5FC4', '#274FA6'],
    warning: ['#B45309', '#92400E'],
  } as const;
  const colors = Object.keys(fills) as (keyof typeof fills)[];
  const alerts = [
    ['info', c.informationSoft, c.informationText, c.informationBorder, c.primary],
    ['warning', c.pendingSoft, c.pendingText, c.pendingBorder, c.pending],
    ['success', c.successSoft, c.successText, c.successBorder, c.success],
    ['error', c.errorSoft, c.errorText, c.errorBorder, c.error],
  ] as const;

  return createTheme(theme, {
    components: {
      MuiButton: {
        variants: colors.map((color) => ({
          props: { variant: 'contained', color },
          style: {
            '--variant-containedBg': fills[color][0],
            '--variant-containedColor': '#FFFFFF',
            '@media (hover: hover)': { '&:hover': { '--variant-containedBg': fills[color][1] } },
          },
        })),
      },
      MuiChip: {
        variants: colors.map((color) => ({
          props: { variant: 'filled', color },
          style: {
            backgroundColor: fills[color][0],
            color: '#FFFFFF',
            '& .MuiChip-icon': { color: '#FFFFFF' },
            '&.MuiChip-clickable:hover': { backgroundColor: fills[color][1] },
          },
        })),
      },
      MuiBadge: {
        variants: colors.map((color) => ({
          props: { color },
          style: { '& .MuiBadge-badge': { backgroundColor: fills[color][0], color: '#FFFFFF' } },
        })),
      },
      MuiAlert: {
        variants: alerts.map(([color, bg, text, border, icon]) => ({
          props: (props: { variant?: string; colorSeverity?: string }) =>
            props.variant === 'standard' && props.colorSeverity === color,
          style: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: `linear-gradient(${bg}, ${bg})`,
            color: text,
            border: `1px solid ${border}`,
            '& .MuiAlert-icon': { color: icon },
          },
        })),
      },
      MuiPopover: {
        styleOverrides: { paper: { backgroundColor: c.glassOverlayBg } },
      },
      MuiAutocomplete: {
        styleOverrides: { paper: { backgroundColor: c.glassOverlayBg, border: `1px solid ${c.border}` } },
      },
    },
  });
}

export const appTheme = buildAppTheme('sylva-berry-rose', 'light');

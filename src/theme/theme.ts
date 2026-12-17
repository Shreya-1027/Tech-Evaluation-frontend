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

const brandGradient = 'linear-gradient(135deg, #652747 0%, #873F61 100%)';
const secondaryGradient = 'linear-gradient(135deg, #773453 0%, #974667 100%)';
const roseGradient = 'linear-gradient(135deg, #F5E8D3 0%, #E8D5B5 100%)';

const lightTokens: ThemePaletteTokens = {
  primary: '#652747',
  primarySolid: '#652747',
  primaryDark: '#431331',
  primaryGloss: brandGradient,
  primaryGlossHover: secondaryGradient,
  primarySoftBg: 'rgba(184, 107, 138, 0.12)',
  primarySoftBorder: 'rgba(184, 107, 138, 0.3)',
  secondary: '#B86B8A',
  secondaryDark: '#8E3B5C',
  secondarySoft: '#F8E2E8',
  accent: '#E8D5B5',
  accentSoft: '#F8F1E7',
  accentBorder: 'rgba(184, 107, 138, 0.38)',
  information: '#52709A',
  informationSoft: '#EAF1FA',
  informationBorder: 'rgba(130, 67, 98, 0.24)',
  informationText: '#39567D',
  sidebarBg: 'rgba(56, 20, 43, 0.78)',
  sidebarGloss: 'linear-gradient(180deg, rgba(101, 39, 71, 0.84), rgba(55, 20, 42, 0.72))',
  sidebarHover: 'rgba(232, 213, 181, 0.12)',
  sidebarActive: 'rgba(184, 107, 138, 0.28)',
  sidebarActiveText: '#F5E8D3',
  sidebarBorder: 'rgba(232, 213, 181, 0.16)',
  sidebarText: '#FFF4F3',
  sidebarMuted: 'rgba(232, 213, 181, 0.76)',
  sidebarFooterBg: 'rgba(232, 213, 181, 0.08)',
  appBg: '#F7F8FA',
  appMeshBg: 'none',
  cardBg: 'rgba(255, 255, 255, 0.82)',
  cardGloss: 'linear-gradient(140deg, rgba(255,255,255,.94), rgba(255,255,255,.68))',
  cardInset: '#FFFFFF',
  glassHeaderBg: 'rgba(255, 255, 255, 0.78)',
  glassOverlayBg: '#FFFFFF',
  glassBorder: 'rgba(255, 255, 255, 0.8)',
  glassShadow: 'inset 0 1px 0 white, 0 2px 5px rgba(101,39,71,.03), 0 9px 26px rgba(101,39,71,.065)',
  shadowHover: '0 14px 38px rgba(101, 39, 71, 0.14)',
  subtleBg: '#F7F1F5',
  hoverBg: '#F5EAF0',
  illustrationBg: '#F8F1E7',
  illustrationGrad: roseGradient,
  textPrimary: '#30242D',
  textSecondary: '#786B75',
  textMuted: '#816F7B',
  border: '#E9DFE5',
  borderSubtle: 'rgba(233, 223, 229, 0.78)',
  success: '#168B68',
  successText: '#116B58',
  successSoft: '#E7F5EF',
  successBorder: 'rgba(22, 139, 104, 0.22)',
  pending: '#D99A36',
  pendingText: '#8A611F',
  pendingSoft: '#FFF3DF',
  pendingBorder: 'rgba(217, 154, 54, 0.26)',
  error: '#D94F58',
  errorText: '#A9363E',
  errorSoft: '#FCEBED',
  errorBorder: 'rgba(217, 79, 88, 0.22)',
  neutralSoft: '#F7F1F5',
  neutralBorder: '#E9DFE5',
  scrollbarTrack: '#F8F5F7',
  scrollbarThumb: '#D8BFC9',
  chartPalette: ['#652747', '#B86B8A', '#52709A', '#308272', '#B67C37', '#C77C9A', '#824362', '#786B75'],
};

const darkTokens: ThemePaletteTokens = {
  ...lightTokens,
  primary: '#F4B8D0',
  primarySolid: '#652747',
  primaryDark: '#431331',
  primaryGloss: brandGradient,
  primaryGlossHover: secondaryGradient,
  primarySoftBg: 'rgba(184, 107, 138, 0.14)',
  primarySoftBorder: 'rgba(184, 107, 138, 0.28)',
  secondary: '#DEA0BC',
  secondaryDark: '#B86B8A',
  secondarySoft: 'rgba(184, 107, 138, 0.18)',
  accentSoft: 'rgba(232, 213, 181, 0.14)',
  accentBorder: 'rgba(232, 213, 181, 0.22)',
  informationSoft: 'rgba(184, 107, 138, 0.18)',
  informationBorder: 'rgba(184, 107, 138, 0.24)',
  informationText: '#F5B6B6',
  sidebarBg: 'rgba(38, 17, 33, 0.82)',
  sidebarGloss: 'linear-gradient(180deg, rgba(101, 39, 71, 0.82), rgba(38, 17, 33, 0.84))',
  sidebarHover: 'rgba(232, 213, 181, 0.1)',
  sidebarActive: 'rgba(184, 107, 138, 0.3)',
  sidebarActiveText: '#F5E8D3',
  sidebarBorder: 'rgba(232, 213, 181, 0.14)',
  sidebarText: '#FFF4F3',
  sidebarMuted: 'rgba(232, 213, 181, 0.72)',
  sidebarFooterBg: 'rgba(232, 213, 181, 0.07)',
  appBg: '#21141D',
  appMeshBg: 'none',
  cardBg: 'rgba(53, 29, 44, 0.82)',
  cardGloss: 'rgba(53, 29, 44, 0.82)',
  cardInset: 'rgba(255, 255, 255, 0.06)',
  glassHeaderBg: 'rgba(53, 29, 44, 0.88)',
  glassOverlayBg: '#351D2C',
  glassBorder: 'rgba(232, 213, 181, 0.14)',
  glassShadow: '0 8px 26px rgba(0, 0, 0, 0.24)',
  shadowHover: '0 12px 30px rgba(0, 0, 0, 0.32)',
  subtleBg: '#46283A',
  hoverBg: 'rgba(255, 255, 255, 0.07)',
  illustrationBg: '#46283A',
  illustrationGrad: 'linear-gradient(135deg, rgba(184, 107, 138, 0.2), rgba(184, 107, 138, 0.16))',
  textPrimary: '#FFF4F3',
  textSecondary: '#E0C9D0',
  textMuted: '#BEA6AF',
  border: 'rgba(232, 213, 181, 0.14)',
  borderSubtle: 'rgba(232, 213, 181, 0.09)',
  success: '#43B982',
  successText: '#8BE0B4',
  successSoft: 'rgba(22, 134, 91, 0.2)',
  successBorder: 'rgba(67, 185, 130, 0.26)',
  pending: '#E8AD55',
  pendingText: '#F4D099',
  pendingSoft: 'rgba(217, 145, 43, 0.18)',
  pendingBorder: 'rgba(232, 173, 85, 0.28)',
  error: '#E6767E',
  errorText: '#F2A5AA',
  errorSoft: 'rgba(214, 69, 80, 0.18)',
  errorBorder: 'rgba(230, 118, 126, 0.28)',
  neutralSoft: 'rgba(255, 255, 255, 0.05)',
  neutralBorder: 'rgba(232, 213, 181, 0.14)',
  scrollbarTrack: '#21141D',
  scrollbarThumb: '#85536E',
  chartPalette: ['#E8D5B5', '#B86B8A', '#F5E8D3', '#E8C7D2', '#E8AD55', '#F5B6B6', '#9A4670', '#E0C9D0'],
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
      sidebarBg: alpha(ink, .85),
      sidebarGloss: `linear-gradient(164deg, ${alpha(base, .95)}, ${alpha(ink, .95)} 55%, ${alpha(night, .93)})`,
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
    name: 'Mulberry & Frosted Pearl',
    subtitle: 'Dusty rose and soft gold',
    swatches: ['#652747', '#B86B8A', '#E8D5B5'],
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

  return createTheme({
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
}

export const appTheme = buildAppTheme('sylva-berry-rose', 'light');

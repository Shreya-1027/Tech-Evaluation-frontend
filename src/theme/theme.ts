import { createTheme, alpha, Theme } from '@mui/material/styles';

export type ThemeMode = 'light' | 'dark';

export type ThemePresetId =
  | 'blue-twilight'
  | 'rosewood-champagne'
  | 'crimson-gold'
  | 'obsidian-pearl'
  | 'ruby-blush'
  | 'jade-gold';

export interface ThemePaletteTokens {
  primary: string; // High-contrast ink/accent on current mode canvas
  primarySolid: string; // Rich base for filled buttons & badges
  primaryDark: string;
  primaryGloss: string;
  primaryGlossHover: string;
  primarySoftBg: string;
  primarySoftBorder: string;
  secondary: string;
  secondaryDark: string;
  secondarySoft: string;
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

const blueTwilightPalette = (mode: ThemeMode): ThemePaletteTokens => {
  const dark = mode === 'dark';
  return {
    primary: dark ? '#78c0e0' : '#192bc2',
    primarySolid: dark ? '#192bc2' : '#150578',
    primaryDark: dark ? '#0e0e52' : '#0e0e52',
    primaryGloss: dark
      ? 'linear-gradient(135deg, rgba(25, 43, 194, 0.96) 0%, rgba(14, 14, 82, 0.98) 100%)'
      : 'linear-gradient(135deg, rgba(25, 43, 194, 0.96) 0%, rgba(21, 5, 120, 0.98) 100%)',
    primaryGlossHover: 'linear-gradient(135deg, rgba(68, 157, 209, 0.98) 0%, rgba(14, 14, 82, 1) 100%)',
    primarySoftBg: dark
      ? 'linear-gradient(135deg, rgba(25, 43, 194, 0.24) 0%, rgba(14, 14, 82, 0.34) 100%)'
      : 'linear-gradient(135deg, rgba(120, 192, 224, 0.22) 0%, rgba(68, 157, 209, 0.14) 100%)',
    primarySoftBorder: dark ? 'rgba(120, 192, 224, 0.28)' : 'rgba(25, 43, 194, 0.22)',
    secondary: dark ? '#78c0e0' : '#449dd1',
    secondaryDark: dark ? '#449dd1' : '#192bc2',
    secondarySoft: dark ? 'rgba(68, 157, 209, 0.16)' : 'rgba(120, 192, 224, 0.2)',
    sidebarBg: dark ? 'rgba(8, 12, 35, 0.82)' : 'rgba(255, 255, 255, 0.62)',
    sidebarGloss: dark
      ? 'linear-gradient(180deg, rgba(18, 25, 62, 0.88) 0%, rgba(8, 12, 35, 0.94) 100%)'
      : 'linear-gradient(180deg, rgba(255, 255, 255, 0.82) 0%, rgba(240, 247, 253, 0.68) 100%)',
    sidebarHover: dark ? 'rgba(120, 192, 224, 0.1)' : 'rgba(25, 43, 194, 0.07)',
    sidebarActive: 'linear-gradient(135deg, rgba(25, 43, 194, 0.96) 0%, rgba(14, 14, 82, 0.98) 100%)',
    sidebarActiveText: '#FFFFFF',
    sidebarBorder: dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(21, 5, 120, 0.12)',
    sidebarText: dark ? '#E8F1FF' : '#15214A',
    sidebarMuted: dark ? '#A9C6E8' : '#506487',
    sidebarFooterBg: dark ? 'rgba(255, 255, 255, 0.035)' : 'rgba(255, 255, 255, 0.42)',
    appBg: dark ? '#080B1D' : '#F1F6FC',
    appMeshBg: dark
      ? 'radial-gradient(at 10% 8%, rgba(25, 43, 194, 0.28) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(68, 157, 209, 0.2) 0px, transparent 48%), radial-gradient(at 80% 85%, rgba(14, 14, 82, 0.28) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(120, 192, 224, 0.12) 0px, transparent 48%), #080B1D'
      : 'radial-gradient(at 10% 8%, rgba(120, 192, 224, 0.24) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(68, 157, 209, 0.16) 0px, transparent 48%), radial-gradient(at 80% 85%, rgba(25, 43, 194, 0.09) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(21, 5, 120, 0.06) 0px, transparent 48%), #F1F6FC',
    cardBg: dark ? 'rgba(17, 24, 57, 0.72)' : 'rgba(255, 255, 255, 0.7)',
    cardGloss: dark
      ? 'linear-gradient(145deg, rgba(27, 39, 82, 0.76) 0%, rgba(13, 18, 46, 0.72) 100%)'
      : 'linear-gradient(145deg, rgba(255, 255, 255, 0.9) 0%, rgba(239, 247, 253, 0.72) 100%)',
    cardInset: dark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.92)',
    glassHeaderBg: dark ? 'rgba(10, 15, 39, 0.74)' : 'rgba(250, 253, 255, 0.78)',
    glassOverlayBg: dark ? 'rgba(12, 18, 45, 0.94)' : 'rgba(250, 253, 255, 0.94)',
    glassBorder: dark ? 'rgba(187, 215, 255, 0.14)' : 'rgba(255, 255, 255, 0.86)',
    glassShadow: dark
      ? 'inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 10px 32px rgba(0, 0, 0, 0.34)'
      : 'inset 0 1px 0 rgba(255, 255, 255, 0.92), 0 8px 28px rgba(21, 45, 100, 0.08)',
    subtleBg: dark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.56)',
    hoverBg: dark ? 'rgba(120, 192, 224, 0.1)' : 'rgba(255, 255, 255, 0.82)',
    illustrationBg: dark ? 'rgba(25, 37, 77, 0.64)' : 'rgba(223, 239, 250, 0.66)',
    illustrationGrad: dark ? 'transparent' : 'linear-gradient(135deg, rgba(120, 192, 224, 0.1), transparent)',
    textPrimary: dark ? '#F2F6FF' : '#111B3A',
    textSecondary: dark ? '#B8C6E2' : '#465878',
    textMuted: dark ? '#D0DCF2' : '#3E506F',
    border: dark ? 'rgba(187, 215, 255, 0.16)' : 'rgba(21, 5, 120, 0.14)',
    borderSubtle: dark ? 'rgba(187, 215, 255, 0.09)' : 'rgba(21, 5, 120, 0.08)',
    success: dark ? '#58C894' : '#16804A',
    successText: dark ? '#8FE0B5' : '#145B37',
    successSoft: dark ? 'rgba(31, 145, 91, 0.22)' : 'rgba(224, 244, 233, 0.84)',
    successBorder: dark ? 'rgba(88, 200, 148, 0.32)' : 'rgba(22, 128, 74, 0.24)',
    pending: dark ? '#E5B94C' : '#A87508',
    pendingText: dark ? '#F2D17B' : '#694A08',
    pendingSoft: dark ? 'rgba(184, 137, 31, 0.22)' : 'rgba(250, 242, 218, 0.86)',
    pendingBorder: dark ? 'rgba(229, 185, 76, 0.32)' : 'rgba(168, 117, 8, 0.26)',
    error: dark ? '#EF7777' : '#B8333B',
    errorText: dark ? '#F4A5A5' : '#85232A',
    errorSoft: dark ? 'rgba(184, 51, 59, 0.24)' : 'rgba(251, 232, 233, 0.86)',
    errorBorder: dark ? 'rgba(239, 119, 119, 0.32)' : 'rgba(184, 51, 59, 0.24)',
    neutralSoft: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(229, 237, 247, 0.78)',
    neutralBorder: dark ? 'rgba(187, 215, 255, 0.16)' : 'rgba(21, 5, 120, 0.14)',
    scrollbarTrack: dark ? 'rgba(8, 11, 29, 0.6)' : 'rgba(225, 236, 248, 0.7)',
    scrollbarThumb: dark ? 'rgba(120, 192, 224, 0.42)' : 'rgba(68, 157, 209, 0.4)',
    chartPalette: ['#78c0e0', '#449dd1', '#192bc2', '#150578', '#0e0e52', '#58C894', '#E5B94C', '#EF7777'],
  };
};

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'blue-twilight',
    name: 'Blue Twilight',
    subtitle: 'Sky blue, bell blue, Persian blue, navy, and deep twilight',
    swatches: ['#78c0e0', '#449dd1', '#192bc2'],
    light: blueTwilightPalette('light'),
    dark: blueTwilightPalette('dark'),
  },
  {
    id: 'rosewood-champagne',
    name: 'Rosewood & Champagne',
    subtitle: 'Frosted rosewood-garnet glass paired with champagne-stone and emerald accents',
    swatches: ['#7A1E34', '#B89F82', '#1D7A4C'],
    light: {
      primary: '#7A1E34',
      primarySolid: '#7A1E34',
      primaryDark: '#561324',
      primaryGloss: 'linear-gradient(135deg, rgba(138, 37, 61, 0.94) 0%, rgba(86, 19, 36, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(154, 44, 70, 0.98) 0%, rgba(70, 14, 28, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(246, 236, 234, 0.8) 0%, rgba(236, 217, 215, 0.68) 100%)',
      primarySoftBorder: 'rgba(184, 159, 130, 0.44)',
      secondary: '#B89F82',
      secondaryDark: '#8F765B',
      secondarySoft: 'rgba(235, 226, 216, 0.68)',
      sidebarBg: 'rgba(255, 255, 255, 0.58)',
      sidebarGloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.76) 0%, rgba(249, 245, 243, 0.58) 100%)',
      sidebarHover: 'rgba(122, 30, 52, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(138, 37, 61, 0.92) 0%, rgba(86, 19, 36, 0.96) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(130, 110, 108, 0.22)',
      sidebarText: '#281F22',
      sidebarMuted: '#6B5D60',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.38)',
      appBg: '#F4EFED',
      appMeshBg:
        'radial-gradient(at 10% 8%, rgba(122, 30, 52, 0.13) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(184, 159, 130, 0.28) 0px, transparent 48%), radial-gradient(at 80% 85%, rgba(29, 122, 76, 0.10) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(214, 194, 178, 0.26) 0px, transparent 48%), #F4EFED',
      cardBg: 'rgba(255, 255, 255, 0.62)',
      cardGloss: 'linear-gradient(145deg, rgba(255, 255, 255, 0.8) 0%, rgba(250, 247, 245, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.88)',
      glassHeaderBg: 'rgba(255, 252, 251, 0.66)',
      glassOverlayBg: 'rgba(255, 253, 252, 0.9)',
      glassBorder: 'rgba(255, 255, 255, 0.8)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.86), 0 8px 28px rgba(36, 26, 28, 0.06)',
      subtleBg: 'rgba(255, 255, 255, 0.46)',
      hoverBg: 'rgba(255, 255, 255, 0.72)',
      illustrationBg: 'rgba(239, 232, 230, 0.5)',
      illustrationGrad: 'transparent',
      textPrimary: '#231C1E',
      textSecondary: '#665C5F',
      textMuted: '#534A4D',
      border: 'rgba(130, 110, 108, 0.22)',
      borderSubtle: 'rgba(130, 110, 108, 0.12)',
      success: '#1D7A4C',
      successText: '#145836',
      successSoft: 'rgba(224, 242, 232, 0.82)',
      successBorder: 'rgba(29, 122, 76, 0.28)',
      pending: '#B89028',
      pendingText: '#664E0F',
      pendingSoft: 'rgba(250, 243, 218, 0.84)',
      pendingBorder: 'rgba(184, 144, 40, 0.34)',
      error: '#B83B3B',
      errorText: '#8C2626',
      errorSoft: 'rgba(251, 233, 233, 0.84)',
      errorBorder: 'rgba(184, 59, 59, 0.28)',
      neutralSoft: 'rgba(240, 234, 232, 0.74)',
      neutralBorder: 'rgba(130, 110, 108, 0.22)',
      scrollbarTrack: 'rgba(244, 239, 237, 0.5)',
      scrollbarThumb: 'rgba(184, 159, 130, 0.45)',
      chartPalette: ['#7A1E34', '#B89F82', '#1D7A4C', '#A64D5E', '#B89028', '#5C5755', '#B83B3B', '#D4C2AD'],
    },
    dark: {
      primary: '#E6859B',
      primarySolid: '#8A253D',
      primaryDark: '#5C1627',
      primaryGloss: 'linear-gradient(135deg, rgba(154, 44, 70, 0.92) 0%, rgba(92, 22, 39, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(173, 52, 81, 0.98) 0%, rgba(112, 28, 49, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(154, 44, 70, 0.28) 0%, rgba(92, 22, 39, 0.36) 100%)',
      primarySoftBorder: 'rgba(230, 133, 155, 0.28)',
      secondary: '#CDB699',
      secondaryDark: '#A18A6E',
      secondarySoft: 'rgba(46, 36, 38, 0.65)',
      sidebarBg: 'rgba(18, 14, 15, 0.8)',
      sidebarGloss: 'linear-gradient(180deg, rgba(26, 20, 22, 0.82) 0%, rgba(13, 10, 11, 0.9) 100%)',
      sidebarHover: 'rgba(255, 255, 255, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(154, 44, 70, 0.86) 0%, rgba(92, 22, 39, 0.92) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarText: '#E5D9DC',
      sidebarMuted: '#CDB699',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.03)',
      appBg: '#110D0E',
      appMeshBg:
        'radial-gradient(at 12% 10%, rgba(154, 44, 70, 0.28) 0px, transparent 50%), radial-gradient(at 88% 14%, rgba(205, 182, 153, 0.16) 0px, transparent 46%), radial-gradient(at 78% 85%, rgba(29, 122, 76, 0.18) 0px, transparent 52%), radial-gradient(at 16% 82%, rgba(92, 22, 39, 0.22) 0px, transparent 48%), #110D0E',
      cardBg: 'rgba(30, 24, 26, 0.58)',
      cardGloss: 'linear-gradient(145deg, rgba(42, 33, 36, 0.68) 0%, rgba(22, 17, 19, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.1)',
      glassHeaderBg: 'rgba(20, 16, 18, 0.66)',
      glassOverlayBg: 'rgba(24, 19, 21, 0.88)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 10px 32px rgba(0, 0, 0, 0.38)',
      subtleBg: 'rgba(255, 255, 255, 0.045)',
      hoverBg: 'rgba(255, 255, 255, 0.085)',
      illustrationBg: 'rgba(31, 25, 27, 0.6)',
      illustrationGrad: 'transparent',
      textPrimary: '#F5EFF1',
      textSecondary: '#BCB0B4',
      textMuted: '#D2C6CA',
      border: 'rgba(255, 255, 255, 0.12)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      success: '#52C48A',
      successText: '#8CE0B4',
      successSoft: 'rgba(29, 122, 76, 0.32)',
      successBorder: 'rgba(82, 196, 138, 0.32)',
      pending: '#DFB64E',
      pendingText: '#F0D07D',
      pendingSoft: 'rgba(184, 144, 40, 0.22)',
      pendingBorder: 'rgba(223, 182, 78, 0.3)',
      error: '#E07272',
      errorText: '#F0A1A1',
      errorSoft: 'rgba(184, 59, 59, 0.26)',
      errorBorder: 'rgba(224, 114, 114, 0.3)',
      neutralSoft: 'rgba(255, 255, 255, 0.06)',
      neutralBorder: 'rgba(255, 255, 255, 0.14)',
      scrollbarTrack: 'rgba(22, 18, 20, 0.5)',
      scrollbarThumb: 'rgba(205, 182, 153, 0.28)',
      chartPalette: ['#E6859B', '#CDB699', '#52C48A', '#BE6C7E', '#DFB64E', '#9E9295', '#E07272', '#8C7A68'],
    },
  },
  {
    id: 'crimson-gold',
    name: 'Crimson Velvet & Gold',
    subtitle: 'Frosted ruby-crimson glass accented with antique gold and neutral graphite',
    swatches: ['#8C1D2D', '#BD9430', '#4A4D4E'],
    light: {
      primary: '#8C1D2D',
      primarySolid: '#8C1D2D',
      primaryDark: '#61121D',
      primaryGloss: 'linear-gradient(135deg, rgba(161, 36, 54, 0.94) 0%, rgba(97, 18, 29, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(179, 43, 62, 0.98) 0%, rgba(79, 13, 22, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(248, 234, 235, 0.78) 0%, rgba(238, 213, 216, 0.66) 100%)',
      primarySoftBorder: 'rgba(189, 148, 48, 0.42)',
      secondary: '#BD9430',
      secondaryDark: '#94711E',
      secondarySoft: 'rgba(243, 234, 212, 0.65)',
      sidebarBg: 'rgba(255, 255, 255, 0.58)',
      sidebarGloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.74) 0%, rgba(250, 246, 242, 0.58) 100%)',
      sidebarHover: 'rgba(140, 29, 45, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(161, 36, 54, 0.92) 0%, rgba(97, 18, 29, 0.96) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(130, 112, 106, 0.22)',
      sidebarText: '#2A1F1E',
      sidebarMuted: '#6D5E5B',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.36)',
      appBg: '#F5F0ED',
      appMeshBg:
        'radial-gradient(at 10% 8%, rgba(140, 29, 45, 0.13) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(189, 148, 48, 0.24) 0px, transparent 46%), radial-gradient(at 80% 85%, rgba(74, 77, 78, 0.12) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(222, 196, 132, 0.22) 0px, transparent 48%), #F5F0ED',
      cardBg: 'rgba(255, 255, 255, 0.62)',
      cardGloss: 'linear-gradient(145deg, rgba(255, 255, 255, 0.8) 0%, rgba(252, 248, 245, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.88)',
      glassHeaderBg: 'rgba(255, 252, 250, 0.66)',
      glassOverlayBg: 'rgba(255, 253, 251, 0.9)',
      glassBorder: 'rgba(255, 255, 255, 0.8)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 8px 28px rgba(38, 26, 26, 0.06)',
      subtleBg: 'rgba(255, 255, 255, 0.46)',
      hoverBg: 'rgba(255, 255, 255, 0.72)',
      illustrationBg: 'rgba(241, 233, 230, 0.5)',
      illustrationGrad: 'transparent',
      textPrimary: '#261D1C',
      textSecondary: '#6B5E5B',
      textMuted: '#564B49',
      border: 'rgba(130, 112, 106, 0.22)',
      borderSubtle: 'rgba(130, 112, 106, 0.12)',
      success: '#1E7848',
      successText: '#145432',
      successSoft: 'rgba(225, 242, 232, 0.82)',
      successBorder: 'rgba(30, 120, 72, 0.26)',
      pending: '#BD9430',
      pendingText: '#664E10',
      pendingSoft: 'rgba(250, 242, 218, 0.84)',
      pendingBorder: 'rgba(189, 148, 48, 0.34)',
      error: '#B53838',
      errorText: '#872424',
      errorSoft: 'rgba(251, 233, 233, 0.84)',
      errorBorder: 'rgba(181, 56, 56, 0.28)',
      neutralSoft: 'rgba(239, 234, 231, 0.74)',
      neutralBorder: 'rgba(130, 112, 106, 0.22)',
      scrollbarTrack: 'rgba(245, 240, 237, 0.5)',
      scrollbarThumb: 'rgba(189, 148, 48, 0.4)',
      chartPalette: ['#8C1D2D', '#BD9430', '#4A4D4E', '#B84A58', '#1E7848', '#756865', '#B53838', '#DEC57C'],
    },
    dark: {
      primary: '#EA7888',
      primarySolid: '#9E2436',
      primaryDark: '#631622',
      primaryGloss: 'linear-gradient(135deg, rgba(176, 42, 62, 0.92) 0%, rgba(99, 22, 34, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(196, 51, 73, 0.98) 0%, rgba(120, 27, 41, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(176, 42, 62, 0.28) 0%, rgba(99, 22, 34, 0.36) 100%)',
      primarySoftBorder: 'rgba(234, 120, 136, 0.28)',
      secondary: '#DCB75D',
      secondaryDark: '#B38D38',
      secondarySoft: 'rgba(49, 40, 27, 0.65)',
      sidebarBg: 'rgba(20, 15, 16, 0.8)',
      sidebarGloss: 'linear-gradient(180deg, rgba(27, 20, 21, 0.82) 0%, rgba(14, 10, 11, 0.9) 100%)',
      sidebarHover: 'rgba(255, 255, 255, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(176, 42, 62, 0.86) 0%, rgba(99, 22, 34, 0.92) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarText: '#E6D9D8',
      sidebarMuted: '#DCB75D',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.03)',
      appBg: '#110D0D',
      appMeshBg:
        'radial-gradient(at 12% 10%, rgba(176, 42, 62, 0.28) 0px, transparent 50%), radial-gradient(at 88% 14%, rgba(220, 183, 93, 0.16) 0px, transparent 46%), radial-gradient(at 78% 85%, rgba(30, 120, 72, 0.18) 0px, transparent 52%), radial-gradient(at 16% 82%, rgba(99, 22, 34, 0.22) 0px, transparent 48%), #110D0D',
      cardBg: 'rgba(29, 23, 23, 0.58)',
      cardGloss: 'linear-gradient(145deg, rgba(40, 31, 31, 0.68) 0%, rgba(22, 17, 17, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.1)',
      glassHeaderBg: 'rgba(20, 15, 16, 0.66)',
      glassOverlayBg: 'rgba(24, 18, 19, 0.88)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 10px 32px rgba(0, 0, 0, 0.38)',
      subtleBg: 'rgba(255, 255, 255, 0.045)',
      hoverBg: 'rgba(255, 255, 255, 0.085)',
      illustrationBg: 'rgba(32, 25, 25, 0.6)',
      illustrationGrad: 'transparent',
      textPrimary: '#F5F0EE',
      textSecondary: '#BCB0AC',
      textMuted: '#D2C6C2',
      border: 'rgba(255, 255, 255, 0.12)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      success: '#52C285',
      successText: '#8BE0B2',
      successSoft: 'rgba(30, 120, 72, 0.32)',
      successBorder: 'rgba(82, 194, 133, 0.32)',
      pending: '#E2BC56',
      pendingText: '#F2D582',
      pendingSoft: 'rgba(189, 148, 48, 0.22)',
      pendingBorder: 'rgba(226, 188, 86, 0.3)',
      error: '#E37171',
      errorText: '#F29F9F',
      errorSoft: 'rgba(181, 56, 56, 0.26)',
      errorBorder: 'rgba(227, 113, 113, 0.3)',
      neutralSoft: 'rgba(255, 255, 255, 0.06)',
      neutralBorder: 'rgba(255, 255, 255, 0.14)',
      scrollbarTrack: 'rgba(22, 17, 17, 0.5)',
      scrollbarThumb: 'rgba(220, 183, 93, 0.28)',
      chartPalette: ['#EA7888', '#DCB75D', '#8C9194', '#C95D6D', '#52C285', '#A39490', '#E37171', '#9E8242'],
    },
  },
  {
    id: 'obsidian-pearl',
    name: 'Obsidian Pearl & Silver',
    subtitle: 'Architectural charcoal-quartz glass with brushed silver and warm champagne',
    swatches: ['#282C2E', '#858A88', '#B89B5E'],
    light: {
      primary: '#282C2E',
      primarySolid: '#2E3336',
      primaryDark: '#1A1D1F',
      primaryGloss: 'linear-gradient(135deg, rgba(56, 61, 64, 0.94) 0%, rgba(26, 29, 31, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(68, 74, 78, 0.98) 0%, rgba(18, 20, 22, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(238, 240, 239, 0.8) 0%, rgba(222, 225, 223, 0.68) 100%)',
      primarySoftBorder: 'rgba(133, 138, 136, 0.42)',
      secondary: '#858A88',
      secondaryDark: '#5F6462',
      secondarySoft: 'rgba(228, 230, 229, 0.68)',
      sidebarBg: 'rgba(255, 255, 255, 0.6)',
      sidebarGloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.78) 0%, rgba(244, 245, 244, 0.6) 100%)',
      sidebarHover: 'rgba(40, 44, 46, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(56, 61, 64, 0.92) 0%, rgba(26, 29, 31, 0.96) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(110, 115, 112, 0.22)',
      sidebarText: '#1D2021',
      sidebarMuted: '#5D6260',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.38)',
      appBg: '#F0F1EF',
      appMeshBg:
        'radial-gradient(at 10% 8%, rgba(46, 51, 54, 0.12) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(184, 155, 94, 0.20) 0px, transparent 48%), radial-gradient(at 80% 85%, rgba(133, 138, 136, 0.20) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(212, 206, 192, 0.26) 0px, transparent 48%), #F0F1EF',
      cardBg: 'rgba(255, 255, 255, 0.64)',
      cardGloss: 'linear-gradient(145deg, rgba(255, 255, 255, 0.82) 0%, rgba(247, 248, 247, 0.58) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.9)',
      glassHeaderBg: 'rgba(252, 252, 251, 0.68)',
      glassOverlayBg: 'rgba(253, 253, 252, 0.9)',
      glassBorder: 'rgba(255, 255, 255, 0.84)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 8px 28px rgba(24, 26, 25, 0.06)',
      subtleBg: 'rgba(255, 255, 255, 0.48)',
      hoverBg: 'rgba(255, 255, 255, 0.74)',
      illustrationBg: 'rgba(235, 237, 235, 0.5)',
      illustrationGrad: 'transparent',
      textPrimary: '#1A1C1D',
      textSecondary: '#5B605E',
      textMuted: '#484D4B',
      border: 'rgba(110, 115, 112, 0.22)',
      borderSubtle: 'rgba(110, 115, 112, 0.12)',
      success: '#1C7A4B',
      successText: '#145836',
      successSoft: 'rgba(224, 242, 232, 0.82)',
      successBorder: 'rgba(28, 122, 75, 0.28)',
      pending: '#B89B5E',
      pendingText: '#66521E',
      pendingSoft: 'rgba(250, 243, 218, 0.84)',
      pendingBorder: 'rgba(184, 155, 94, 0.34)',
      error: '#B84242',
      errorText: '#8C2929',
      errorSoft: 'rgba(251, 233, 233, 0.84)',
      errorBorder: 'rgba(184, 66, 66, 0.28)',
      neutralSoft: 'rgba(234, 236, 235, 0.74)',
      neutralBorder: 'rgba(110, 115, 112, 0.22)',
      scrollbarTrack: 'rgba(240, 241, 239, 0.5)',
      scrollbarThumb: 'rgba(133, 138, 136, 0.45)',
      chartPalette: ['#2E3336', '#858A88', '#B89B5E', '#575D5F', '#1C7A4B', '#9D9890', '#B84242', '#C8CCC9'],
    },
    dark: {
      primary: '#E2E4E3',
      primarySolid: '#4A5054',
      primaryDark: '#2A2E30',
      primaryGloss: 'linear-gradient(135deg, rgba(84, 90, 94, 0.92) 0%, rgba(42, 46, 48, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(99, 106, 110, 0.98) 0%, rgba(52, 57, 60, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(160, 166, 168, 0.22) 0%, rgba(84, 90, 94, 0.28) 100%)',
      primarySoftBorder: 'rgba(226, 228, 227, 0.24)',
      secondary: '#B5B9B7',
      secondaryDark: '#878C8A',
      secondarySoft: 'rgba(38, 41, 40, 0.65)',
      sidebarBg: 'rgba(16, 17, 17, 0.82)',
      sidebarGloss: 'linear-gradient(180deg, rgba(24, 26, 26, 0.84) 0%, rgba(12, 13, 13, 0.9) 100%)',
      sidebarHover: 'rgba(255, 255, 255, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(84, 90, 94, 0.88) 0%, rgba(42, 46, 48, 0.94) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarText: '#E6E8E7',
      sidebarMuted: '#A8ADAB',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.03)',
      appBg: '#0E0F0F',
      appMeshBg:
        'radial-gradient(at 12% 10%, rgba(92, 98, 100, 0.24) 0px, transparent 50%), radial-gradient(at 88% 14%, rgba(184, 155, 94, 0.15) 0px, transparent 46%), radial-gradient(at 78% 85%, rgba(28, 122, 75, 0.16) 0px, transparent 52%), radial-gradient(at 16% 82%, rgba(52, 56, 55, 0.24) 0px, transparent 48%), #0E0F0F',
      cardBg: 'rgba(25, 27, 27, 0.6)',
      cardGloss: 'linear-gradient(145deg, rgba(35, 38, 38, 0.68) 0%, rgba(19, 21, 21, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.1)',
      glassHeaderBg: 'rgba(17, 19, 19, 0.66)',
      glassOverlayBg: 'rgba(21, 23, 23, 0.88)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 10px 32px rgba(0, 0, 0, 0.4)',
      subtleBg: 'rgba(255, 255, 255, 0.045)',
      hoverBg: 'rgba(255, 255, 255, 0.085)',
      illustrationBg: 'rgba(27, 29, 29, 0.6)',
      illustrationGrad: 'transparent',
      textPrimary: '#F3F4F3',
      textSecondary: '#B2B6B4',
      textMuted: '#CACFCA',
      border: 'rgba(255, 255, 255, 0.12)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      success: '#55C48B',
      successText: '#8CE0B4',
      successSoft: 'rgba(28, 122, 75, 0.32)',
      successBorder: 'rgba(85, 196, 139, 0.32)',
      pending: '#D8BA6A',
      pendingText: '#EED693',
      pendingSoft: 'rgba(184, 155, 94, 0.22)',
      pendingBorder: 'rgba(216, 186, 106, 0.3)',
      error: '#E07575',
      errorText: '#F0A4A4',
      errorSoft: 'rgba(184, 66, 66, 0.26)',
      errorBorder: 'rgba(224, 117, 117, 0.3)',
      neutralSoft: 'rgba(255, 255, 255, 0.06)',
      neutralBorder: 'rgba(255, 255, 255, 0.14)',
      scrollbarTrack: 'rgba(19, 21, 21, 0.5)',
      scrollbarThumb: 'rgba(181, 185, 183, 0.28)',
      chartPalette: ['#D4D8D6', '#8E9492', '#D8BA6A', '#6D7375', '#55C48B', '#A6A096', '#E07575', '#585E5C'],
    },
  },
  {
    id: 'ruby-blush',
    name: 'Garnet & Rose Quartz',
    subtitle: 'Velvet garnet glass blended with soft rose-quartz and warm taupe',
    swatches: ['#8A243B', '#C4828E', '#1F7048'],
    light: {
      primary: '#8A243B',
      primarySolid: '#8A243B',
      primaryDark: '#5E1627',
      primaryGloss: 'linear-gradient(135deg, rgba(156, 44, 69, 0.94) 0%, rgba(94, 22, 39, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(173, 52, 79, 0.98) 0%, rgba(74, 16, 30, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(248, 236, 238, 0.8) 0%, rgba(238, 216, 220, 0.68) 100%)',
      primarySoftBorder: 'rgba(196, 130, 142, 0.44)',
      secondary: '#C4828E',
      secondaryDark: '#995D68',
      secondarySoft: 'rgba(240, 224, 227, 0.68)',
      sidebarBg: 'rgba(255, 255, 255, 0.58)',
      sidebarGloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.74) 0%, rgba(250, 244, 245, 0.58) 100%)',
      sidebarHover: 'rgba(138, 36, 59, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(156, 44, 69, 0.92) 0%, rgba(94, 22, 39, 0.96) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(135, 108, 114, 0.22)',
      sidebarText: '#281E21',
      sidebarMuted: '#6E5A60',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.36)',
      appBg: '#F5EFF0',
      appMeshBg:
        'radial-gradient(at 10% 8%, rgba(138, 36, 59, 0.13) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(196, 130, 142, 0.28) 0px, transparent 46%), radial-gradient(at 80% 85%, rgba(31, 112, 72, 0.10) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(224, 186, 192, 0.26) 0px, transparent 48%), #F5EFF0',
      cardBg: 'rgba(255, 255, 255, 0.62)',
      cardGloss: 'linear-gradient(145deg, rgba(255, 255, 255, 0.8) 0%, rgba(251, 246, 247, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.88)',
      glassHeaderBg: 'rgba(255, 251, 252, 0.66)',
      glassOverlayBg: 'rgba(255, 252, 253, 0.9)',
      glassBorder: 'rgba(255, 255, 255, 0.8)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 8px 28px rgba(36, 24, 27, 0.06)',
      subtleBg: 'rgba(255, 255, 255, 0.46)',
      hoverBg: 'rgba(255, 255, 255, 0.72)',
      illustrationBg: 'rgba(241, 232, 234, 0.5)',
      illustrationGrad: 'transparent',
      textPrimary: '#241B1E',
      textSecondary: '#695B5F',
      textMuted: '#55494C',
      border: 'rgba(135, 108, 114, 0.22)',
      borderSubtle: 'rgba(135, 108, 114, 0.12)',
      success: '#1F7048',
      successText: '#144F32',
      successSoft: 'rgba(225, 241, 232, 0.82)',
      successBorder: 'rgba(31, 112, 72, 0.26)',
      pending: '#C0962D',
      pendingText: '#694F10',
      pendingSoft: 'rgba(250, 242, 218, 0.84)',
      pendingBorder: 'rgba(192, 150, 45, 0.34)',
      error: '#B83C3C',
      errorText: '#8A2727',
      errorSoft: 'rgba(251, 233, 233, 0.84)',
      errorBorder: 'rgba(184, 60, 60, 0.28)',
      neutralSoft: 'rgba(240, 233, 235, 0.74)',
      neutralBorder: 'rgba(135, 108, 114, 0.22)',
      scrollbarTrack: 'rgba(245, 239, 240, 0.5)',
      scrollbarThumb: 'rgba(196, 130, 142, 0.45)',
      chartPalette: ['#8A243B', '#C4828E', '#1F7048', '#B25568', '#C0962D', '#75686B', '#B83C3C', '#DEB8BF'],
    },
    dark: {
      primary: '#EB889D',
      primarySolid: '#9C2B44',
      primaryDark: '#631929',
      primaryGloss: 'linear-gradient(135deg, rgba(172, 50, 77, 0.92) 0%, rgba(99, 25, 41, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(190, 60, 89, 0.98) 0%, rgba(118, 30, 50, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(172, 50, 77, 0.28) 0%, rgba(99, 25, 41, 0.36) 100%)',
      primarySoftBorder: 'rgba(235, 136, 157, 0.28)',
      secondary: '#D6A0AA',
      secondaryDark: '#AB747E',
      secondarySoft: 'rgba(48, 35, 38, 0.65)',
      sidebarBg: 'rgba(19, 14, 15, 0.8)',
      sidebarGloss: 'linear-gradient(180deg, rgba(26, 19, 21, 0.82) 0%, rgba(13, 10, 11, 0.9) 100%)',
      sidebarHover: 'rgba(255, 255, 255, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(172, 50, 77, 0.86) 0%, rgba(99, 25, 41, 0.92) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarText: '#E6D8DB',
      sidebarMuted: '#D6A0AA',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.03)',
      appBg: '#110D0E',
      appMeshBg:
        'radial-gradient(at 12% 10%, rgba(172, 50, 77, 0.28) 0px, transparent 50%), radial-gradient(at 88% 14%, rgba(214, 160, 170, 0.16) 0px, transparent 46%), radial-gradient(at 78% 85%, rgba(31, 112, 72, 0.18) 0px, transparent 52%), radial-gradient(at 16% 82%, rgba(99, 25, 41, 0.22) 0px, transparent 48%), #110D0E',
      cardBg: 'rgba(30, 23, 25, 0.58)',
      cardGloss: 'linear-gradient(145deg, rgba(41, 31, 34, 0.68) 0%, rgba(22, 17, 19, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.1)',
      glassHeaderBg: 'rgba(20, 15, 16, 0.66)',
      glassOverlayBg: 'rgba(24, 18, 20, 0.88)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 10px 32px rgba(0, 0, 0, 0.38)',
      subtleBg: 'rgba(255, 255, 255, 0.045)',
      hoverBg: 'rgba(255, 255, 255, 0.085)',
      illustrationBg: 'rgba(32, 24, 26, 0.6)',
      illustrationGrad: 'transparent',
      textPrimary: '#F5EEF0',
      textSecondary: '#BCAEB1',
      textMuted: '#D2C5C8',
      border: 'rgba(255, 255, 255, 0.12)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      success: '#54C48C',
      successText: '#8CE0B6',
      successSoft: 'rgba(31, 112, 72, 0.32)',
      successBorder: 'rgba(84, 196, 140, 0.32)',
      pending: '#E0BA56',
      pendingText: '#F0D382',
      pendingSoft: 'rgba(192, 150, 45, 0.22)',
      pendingBorder: 'rgba(224, 186, 86, 0.3)',
      error: '#E07474',
      errorText: '#F0A2A2',
      errorSoft: 'rgba(184, 60, 60, 0.26)',
      errorBorder: 'rgba(224, 114, 114, 0.3)',
      neutralSoft: 'rgba(255, 255, 255, 0.06)',
      neutralBorder: 'rgba(255, 255, 255, 0.14)',
      scrollbarTrack: 'rgba(22, 17, 19, 0.5)',
      scrollbarThumb: 'rgba(214, 160, 170, 0.28)',
      chartPalette: ['#EB889D', '#D6A0AA', '#54C48C', '#C46C7E', '#E0BA56', '#9E9093', '#E07474', '#946B73'],
    },
  },
  {
    id: 'jade-gold',
    name: 'Emerald Jade & Champagne',
    subtitle: 'Deep emerald-jade frosted glass paired with champagne brass and warm stone',
    swatches: ['#1F593F', '#B89852', '#5E6862'],
    light: {
      primary: '#1F593F',
      primarySolid: '#1F593F',
      primaryDark: '#143D2B',
      primaryGloss: 'linear-gradient(135deg, rgba(38, 107, 76, 0.94) 0%, rgba(20, 61, 43, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(45, 122, 87, 0.98) 0%, rgba(15, 48, 33, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(232, 243, 237, 0.8) 0%, rgba(214, 232, 222, 0.68) 100%)',
      primarySoftBorder: 'rgba(184, 152, 82, 0.42)',
      secondary: '#B89852',
      secondaryDark: '#8E7235',
      secondarySoft: 'rgba(241, 234, 217, 0.68)',
      sidebarBg: 'rgba(255, 255, 255, 0.58)',
      sidebarGloss: 'linear-gradient(180deg, rgba(255, 255, 255, 0.74) 0%, rgba(243, 247, 244, 0.58) 100%)',
      sidebarHover: 'rgba(31, 89, 63, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(38, 107, 76, 0.92) 0%, rgba(20, 61, 43, 0.96) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(110, 124, 116, 0.22)',
      sidebarText: '#1D2621',
      sidebarMuted: '#56645C',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.36)',
      appBg: '#EFF3EF',
      appMeshBg:
        'radial-gradient(at 10% 8%, rgba(31, 89, 63, 0.13) 0px, transparent 48%), radial-gradient(at 88% 12%, rgba(184, 152, 82, 0.24) 0px, transparent 46%), radial-gradient(at 80% 85%, rgba(94, 104, 98, 0.14) 0px, transparent 50%), radial-gradient(at 18% 82%, rgba(214, 226, 218, 0.26) 0px, transparent 48%), #EFF3EF',
      cardBg: 'rgba(255, 255, 255, 0.62)',
      cardGloss: 'linear-gradient(145deg, rgba(255, 255, 255, 0.8) 0%, rgba(246, 249, 247, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.88)',
      glassHeaderBg: 'rgba(250, 252, 250, 0.66)',
      glassOverlayBg: 'rgba(252, 253, 252, 0.9)',
      glassBorder: 'rgba(255, 255, 255, 0.8)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 8px 28px rgba(24, 34, 28, 0.06)',
      subtleBg: 'rgba(255, 255, 255, 0.46)',
      hoverBg: 'rgba(255, 255, 255, 0.72)',
      illustrationBg: 'rgba(232, 239, 235, 0.5)',
      illustrationGrad: 'transparent',
      textPrimary: '#1A231E',
      textSecondary: '#58665E',
      textMuted: '#47544D',
      border: 'rgba(110, 124, 116, 0.22)',
      borderSubtle: 'rgba(110, 124, 116, 0.12)',
      success: '#1D7A4C',
      successText: '#145836',
      successSoft: 'rgba(224, 242, 232, 0.82)',
      successBorder: 'rgba(29, 122, 76, 0.28)',
      pending: '#B89852',
      pendingText: '#66511A',
      pendingSoft: 'rgba(250, 242, 218, 0.84)',
      pendingBorder: 'rgba(184, 152, 82, 0.34)',
      error: '#B84040',
      errorText: '#8C2929',
      errorSoft: 'rgba(251, 233, 233, 0.84)',
      errorBorder: 'rgba(184, 64, 64, 0.28)',
      neutralSoft: 'rgba(234, 239, 236, 0.74)',
      neutralBorder: 'rgba(110, 124, 116, 0.22)',
      scrollbarTrack: 'rgba(239, 243, 239, 0.5)',
      scrollbarThumb: 'rgba(184, 152, 82, 0.42)',
      chartPalette: ['#1F593F', '#B89852', '#5E6862', '#3A8261', '#C49A3A', '#757E79', '#B84040', '#D9C796'],
    },
    dark: {
      primary: '#66C99B',
      primarySolid: '#266B4C',
      primaryDark: '#16422E',
      primaryGloss: 'linear-gradient(135deg, rgba(44, 120, 86, 0.92) 0%, rgba(22, 66, 46, 0.96) 100%)',
      primaryGlossHover: 'linear-gradient(135deg, rgba(53, 138, 100, 0.98) 0%, rgba(28, 82, 57, 1) 100%)',
      primarySoftBg: 'linear-gradient(135deg, rgba(44, 120, 86, 0.28) 0%, rgba(22, 66, 46, 0.36) 100%)',
      primarySoftBorder: 'rgba(102, 201, 155, 0.28)',
      secondary: '#D6B874',
      secondaryDark: '#AD8E4D',
      secondarySoft: 'rgba(42, 40, 29, 0.65)',
      sidebarBg: 'rgba(14, 18, 16, 0.8)',
      sidebarGloss: 'linear-gradient(180deg, rgba(20, 26, 23, 0.82) 0%, rgba(10, 14, 12, 0.9) 100%)',
      sidebarHover: 'rgba(255, 255, 255, 0.08)',
      sidebarActive: 'linear-gradient(135deg, rgba(44, 120, 86, 0.86) 0%, rgba(22, 66, 46, 0.92) 100%)',
      sidebarActiveText: '#FFFFFF',
      sidebarBorder: 'rgba(255, 255, 255, 0.1)',
      sidebarText: '#DBE5DF',
      sidebarMuted: '#D6B874',
      sidebarFooterBg: 'rgba(255, 255, 255, 0.03)',
      appBg: '#0D110F',
      appMeshBg:
        'radial-gradient(at 12% 10%, rgba(44, 120, 86, 0.28) 0px, transparent 50%), radial-gradient(at 88% 14%, rgba(214, 184, 116, 0.16) 0px, transparent 46%), radial-gradient(at 78% 85%, rgba(68, 82, 74, 0.22) 0px, transparent 52%), radial-gradient(at 16% 82%, rgba(22, 66, 46, 0.22) 0px, transparent 48%), #0D110F',
      cardBg: 'rgba(22, 29, 25, 0.58)',
      cardGloss: 'linear-gradient(145deg, rgba(31, 41, 36, 0.68) 0%, rgba(17, 23, 20, 0.56) 100%)',
      cardInset: 'rgba(255, 255, 255, 0.1)',
      glassHeaderBg: 'rgba(15, 20, 17, 0.66)',
      glassOverlayBg: 'rgba(18, 24, 21, 0.88)',
      glassBorder: 'rgba(255, 255, 255, 0.14)',
      glassShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.09), 0 10px 32px rgba(0, 0, 0, 0.38)',
      subtleBg: 'rgba(255, 255, 255, 0.045)',
      hoverBg: 'rgba(255, 255, 255, 0.085)',
      illustrationBg: 'rgba(24, 31, 27, 0.6)',
      illustrationGrad: 'transparent',
      textPrimary: '#EEF4F0',
      textSecondary: '#A8B7AE',
      textMuted: '#C4D0C9',
      border: 'rgba(255, 255, 255, 0.12)',
      borderSubtle: 'rgba(255, 255, 255, 0.07)',
      success: '#54C48C',
      successText: '#8CE0B6',
      successSoft: 'rgba(29, 122, 76, 0.32)',
      successBorder: 'rgba(84, 196, 140, 0.32)',
      pending: '#E0BA56',
      pendingText: '#F0D382',
      pendingSoft: 'rgba(184, 152, 82, 0.22)',
      pendingBorder: 'rgba(224, 186, 86, 0.3)',
      error: '#E07474',
      errorText: '#F0A2A2',
      errorSoft: 'rgba(184, 64, 64, 0.26)',
      errorBorder: 'rgba(224, 114, 114, 0.3)',
      neutralSoft: 'rgba(255, 255, 255, 0.06)',
      neutralBorder: 'rgba(255, 255, 255, 0.14)',
      scrollbarTrack: 'rgba(17, 23, 20, 0.5)',
      scrollbarThumb: 'rgba(214, 184, 116, 0.28)',
      chartPalette: ['#66C99B', '#D6B874', '#94A19A', '#4EA87E', '#E0BA56', '#85918A', '#E07474', '#A68E56'],
    },
  },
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
        contrastText: c.textPrimary,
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
        main: c.secondary,
        light: c.illustrationBg,
        dark: c.primary,
        contrastText: c.textPrimary,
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
      borderRadius: 10,
    },
    components: {
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: 8,
            fontWeight: 600,
            paddingLeft: 16,
            paddingRight: 16,
            whiteSpace: 'nowrap',
            transition: 'all 160ms cubic-bezier(0.16, 1, 0.3, 1)',
            '&.MuiButton-containedPrimary': {
              background: c.primaryGloss,
              color: '#FFFFFF',
              border: '1px solid rgba(255, 255, 255, 0.24)',
              backdropFilter: 'blur(10px)',
              boxShadow: isDark
                ? 'inset 0 1px 0 rgba(255,255,255,0.24), 0 4px 14px rgba(0, 0, 0, 0.42)'
                : 'inset 0 1px 0 rgba(255,255,255,0.32), 0 4px 12px rgba(36, 26, 28, 0.16)',
              '&:hover': {
                background: c.primaryGlossHover,
                boxShadow: isDark
                  ? 'inset 0 1px 0 rgba(255,255,255,0.32), 0 6px 18px rgba(0, 0, 0, 0.5)'
                  : 'inset 0 1px 0 rgba(255,255,255,0.38), 0 6px 16px rgba(36, 26, 28, 0.22)',
              },
            },
            '&.MuiButton-outlinedPrimary': {
              borderColor: c.border,
              color: c.primary,
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.58)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              boxShadow: isDark
                ? 'inset 0 1px 0 rgba(255,255,255,0.08)'
                : 'inset 0 1px 0 rgba(255,255,255,0.88)',
              '&:hover': {
                borderColor: c.secondary,
                backgroundColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.78)',
              },
            },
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
            backgroundImage: c.cardGloss,
            backdropFilter: 'blur(18px) saturate(170%)',
            WebkitBackdropFilter: 'blur(18px) saturate(170%)',
            color: c.textPrimary,
            borderColor: c.border,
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
            border: `1px solid ${c.glassBorder}`,
            borderRadius: 12,
            backgroundColor: c.cardBg,
            backgroundImage: c.cardGloss,
            backdropFilter: 'blur(18px) saturate(170%)',
            WebkitBackdropFilter: 'blur(18px) saturate(170%)',
            boxShadow: c.glassShadow,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: c.cardGloss,
            backdropFilter: 'blur(24px) saturate(175%)',
            WebkitBackdropFilter: 'blur(24px) saturate(175%)',
            border: `1px solid ${c.glassBorder}`,
            borderRadius: 14,
            boxShadow: isDark
              ? 'inset 0 1px 0 rgba(255,255,255,0.12), 0 24px 48px rgba(0, 0, 0, 0.55)'
              : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 20px 44px rgba(36, 26, 28, 0.14)',
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: c.cardGloss,
            backdropFilter: 'blur(24px) saturate(175%)',
            WebkitBackdropFilter: 'blur(24px) saturate(175%)',
            color: c.textPrimary,
            borderColor: c.glassBorder,
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: c.glassOverlayBg,
            backgroundImage: c.cardGloss,
            backdropFilter: 'blur(20px) saturate(175%)',
            WebkitBackdropFilter: 'blur(20px) saturate(175%)',
            border: `1px solid ${c.glassBorder}`,
            borderRadius: 10,
            boxShadow: isDark
              ? 'inset 0 1px 0 rgba(255,255,255,0.1), 0 14px 36px rgba(0,0,0,0.52)'
              : 'inset 0 1px 0 rgba(255,255,255,0.92), 0 12px 30px rgba(36,26,28,0.12)',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.62)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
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
            backdropFilter: 'blur(8px)',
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
            backdropFilter: 'blur(12px)',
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
    },
  });
}

export const appTheme = buildAppTheme('blue-twilight', 'light');

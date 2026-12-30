import type { Theme as ThemePreference } from '@/contracts/settings';
import { createTheme, type PaletteMode } from '@mui/material/styles';

/** Shared colors, control sizes and focus treatment for both native windows. */
export function createUsageTheme(mode: PaletteMode, surface: 'widget' | 'settings' = 'widget') {
  const dark = mode === 'dark';
  const settings = surface === 'settings';
  const primary = dark ? '#6de1ad' : '#07824e';
  const paper = dark ? (settings ? '#232527' : '#1b2120') : '#ffffff';
  const divider = dark ? (settings ? '#3b3e40' : '#35433d') : '#dfe6e3';
  const selected = dark ? '#1e4334' : '#def3e8';
  const secondary = dark ? (settings ? '#bcbfc2' : '#b6c5bf') : '#53625c';

  return createTheme({
    palette: {
      mode,
      primary: { main: primary, contrastText: dark ? '#10261e' : '#ffffff' },
      success: { main: dark ? '#6de1ad' : '#067944' },
      info: { main: dark ? '#8acbfa' : '#28628e' },
      warning: { main: dark ? '#ffbf6b' : '#a95204' },
      error: { main: dark ? '#ff9c9c' : '#bd343c' },
      background: { default: dark ? (settings ? '#151718' : '#151a19') : '#f3f6f5', paper },
      text: { primary: dark ? '#f0f6f2' : '#18231e', secondary },
      divider,
      action: { selected, active: secondary },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'system-ui, "Segoe UI Variable", "Segoe UI", sans-serif',
      h5: { fontSize: 23, lineHeight: 1.3, letterSpacing: '-0.02em' },
      h6: { fontSize: 18, lineHeight: 1.4 },
      subtitle1: { fontWeight: 650, fontSize: 15 },
      subtitle2: { fontWeight: 650, fontSize: 14 },
      body1: { fontSize: 14 },
      body2: { fontSize: 13, lineHeight: 1.55 },
      caption: { fontSize: 12, lineHeight: 1.5 },
      button: { fontSize: 13, fontWeight: 650, textTransform: 'none' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          'html, body, #root': { width: '100%', height: '100%', backgroundColor: 'transparent' },
          body: { margin: 0, colorScheme: mode },
          ':focus-visible': { outline: `2px solid ${primary}`, outlineOffset: 2 },
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::after, *::before': {
              transitionDuration: '0s !important',
              animationDuration: '0.01ms !important',
            },
          },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiButtonBase: {
        styleOverrides: {
          root: { '&.Mui-focusVisible': { outline: `2px solid ${primary}`, outlineOffset: -2 } },
        },
      },
      MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 7 } } },
      MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 7 } } },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            '&.Mui-selected': { color: dark ? primary : '#075834', backgroundColor: selected },
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: {
            '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
              backgroundColor: dark ? (settings ? '#13a961' : '#169764') : '#07894f',
              opacity: 1,
            },
            '& .MuiSwitch-switchBase.Mui-disabled + .MuiSwitch-track': { opacity: 0.38 },
            '&.MuiSwitch-sizeMedium': {
              width: 52,
              height: 34,
              padding: 6,
              flexShrink: 0,
              '& .MuiSwitch-switchBase': {
                padding: 9,
                color: '#fff',
                '&.Mui-checked': { transform: 'translateX(18px)' },
                '&.Mui-disabled': { opacity: 0.75 },
              },
              '& .MuiSwitch-thumb': { width: 16, height: 16, boxShadow: '0 1px 2px #0003' },
              '& .MuiSwitch-track': {
                borderRadius: 12,
                backgroundColor: dark ? (settings ? '#76797c' : '#67756f') : '#7a8781',
                opacity: 1,
              },
            },
          },
        },
      },
      MuiTooltip: { styleOverrides: { tooltip: { fontSize: 12, padding: '6px 10px', lineHeight: 1.5 } } },
      MuiAlert: { styleOverrides: { root: { padding: '4px 12px' }, message: { overflowWrap: 'anywhere' } } },
    },
  });
}

export function resolveTheme(theme: ThemePreference, prefersDark: boolean): 'dark' | 'light' {
  return theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
}

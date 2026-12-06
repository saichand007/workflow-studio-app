import { createTheme } from '@mui/material/styles';
import type { ThemeMode } from '../store/uiStore';

const font = "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

/** MUI theme matching the workflow canvas palette (indigo accent, soft greys). */
export function buildTheme(mode: ThemeMode) {
  const dark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#8b93ff' : '#4f46e5' },
      secondary: { main: dark ? '#2dd4bf' : '#0d9488' },
      background: { default: dark ? '#0b0d12' : '#f2f3f6', paper: dark ? '#151821' : '#ffffff' },
      divider: dark ? '#262b38' : '#e4e7ed',
      text: { primary: dark ? '#e8eaf0' : '#111827', secondary: dark ? '#8e95a7' : '#6b7280' },
    },
    shape: { borderRadius: 8 },
    typography: { fontFamily: font, fontSize: 13, button: { textTransform: 'none', fontWeight: 600 } },
    components: {
      MuiButton: { defaultProps: { disableElevation: true, size: 'small' } },
      MuiIconButton: { defaultProps: { size: 'small' } },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiSelect: { defaultProps: { size: 'small' } },
      MuiToggleButton: { styleOverrides: { root: { textTransform: 'none' } } },
      MuiTooltip: { defaultProps: { arrow: true } },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    },
  });
}

import { CssBaseline, ThemeProvider } from '@mui/material';
import { lazy, useMemo, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './app/AppLayout';
import { buildTheme } from './app/theme';
import { navigation } from './data';
import type { NavItemDto } from './data/schemas/types';
import { useUiStore } from './store/uiStore';

// Each screen is its own chunk, so CodeMirror and React Flow load only where they are used.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SCREENS: Record<NavItemDto['screen'], ComponentType<any>> = {
  example: lazy(() => import('./pages/workflow-example/WorkflowExamplePage')),
  studio: lazy(() => import('./pages/workflow-studio/WorkflowStudioPage')),
  docs: lazy(() => import('./pages/markdown/MarkdownPage')),
};

/** Routes are generated from data/navigation.json: one route per menu item, rendered by its screen with its props. */
export default function App() {
  const mode = useUiStore((s) => s.theme);
  const theme = useMemo(() => buildTheme(mode), [mode]);
  const home = navigation[0].path;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to={home} replace />} />
            {navigation.flatMap((item) => {
              const Screen = SCREENS[item.screen];
              const paths = item.screen === 'docs' ? [item.path, `${item.path}/:docId`] : [item.path];
              return paths.map((path) => <Route key={path} path={path.slice(1)} element={<Screen key={item.path} {...item.props} />} />);
            })}
            <Route path="*" element={<Navigate to={home} replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

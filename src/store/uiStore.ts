import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark';

interface UiState {
  theme: ThemeMode;
  navCollapsed: boolean;
  toggleTheme: () => void;
  toggleNav: () => void;
}

/** App chrome preferences, kept in localStorage. */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: 'light',
      navCollapsed: false,
      toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),
      toggleNav: () => set((s) => ({ navCollapsed: !s.navCollapsed })),
    }),
    { name: 'wfs.ui' },
  ),
);

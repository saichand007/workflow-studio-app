import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // ELK (auto-layout) and the markdown/CodeMirror bundle are large but load lazily, only when used.
    chunkSizeWarningLimit: 1600,
  },
});

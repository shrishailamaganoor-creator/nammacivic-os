import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    target: ['es2020', 'chrome80', 'safari14'],
    cssTarget: ['chrome79', 'safari13.1'],
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: '/alte-dev-tools/',
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: [
      'icodec',
      '@okathira/ghostpdl-wasm',
      'gifsicle-wasm-browser',
      'heic-to',
    ],
  },
  build: {
    target: 'esnext',
  },
});

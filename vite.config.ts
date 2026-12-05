import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // two pages: the map (index.html) and the standalone Christmas Mailbag (christmas.html → /christmas/2026)
  build: { target: 'es2020', rollupOptions: { input: { main: 'index.html', christmas: 'christmas.html' } } },
});

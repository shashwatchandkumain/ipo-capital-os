import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: process.env.GITHUB_PAGES ? '/ipo-capital-os/' : '/',
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          storage: ['dexie', 'zustand', '@supabase/supabase-js'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});

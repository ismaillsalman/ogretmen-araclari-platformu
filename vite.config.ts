import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/tests/**/*.test.ts', 'src/tests/**/*.test.tsx'],
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (id.includes('exceljs')) return 'vendor-excel';
          if (id.includes('jspdf') || id.includes('html2canvas')) return 'vendor-pdf';
          if (id.includes('docx')) return 'vendor-docx';
          if (id.includes('chart.js') || id.includes('chartjs-plugin-datalabels')) {
            return 'vendor-charts';
          }
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
            return 'vendor-react';
          }
        },
      },
    },
  },
});

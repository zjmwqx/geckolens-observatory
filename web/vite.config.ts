import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const webRoot = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root: webRoot,
  plugins: [react()],
  css: {
    postcss: {
      plugins: [
        tailwindcss({
          content: [webRoot.replaceAll('\\', '/') + 'src/**/*.{ts,tsx}'],
          corePlugins: { preflight: false },
        }),
        autoprefixer(),
      ],
    },
  },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:4104', '/embed': 'http://127.0.0.1:4104' } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id) || id.includes('commonjsHelpers'))
            return 'framework';
          if (id.includes('node_modules/recharts/')) return 'charts';
        },
      },
    },
  },
});

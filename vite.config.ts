import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  // A build of the atlas data writes thousands of files. Reload the page by hand after it.
  server: { watch: { ignored: ['**/data/atlas/**'] } },
  build: isSsrBuild
    // The program that writes the pages as plain HTML. `scripts/prerender.mjs` runs it once, after the build.
    ? { target: 'node18', outDir: '.vite/prerender', copyPublicDir: false }
    : {
      target: 'es2022',
      rollupOptions: {
        output: {
          // The map engine changes less often than the app, so it gets a file of its own.
          manualChunks: { maplibre: ['maplibre-gl'] },
        },
      },
    },
}));

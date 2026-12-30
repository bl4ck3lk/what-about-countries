import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // A build of the atlas data writes thousands of files. Reload the page by hand after it.
  server: { watch: { ignored: ['**/data/atlas/**'] } },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        // The map engine changes less often than the app, so it gets a file of its own.
        manualChunks: { maplibre: ['maplibre-gl'] },
      },
    },
  },
});

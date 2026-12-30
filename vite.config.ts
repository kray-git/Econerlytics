import { defineConfig } from 'vite';

export default defineConfig({
  // Vercel serves this directory as the deployed static frontend.
  publicDir: false,
  build: {
    outDir: 'public',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
  },
});

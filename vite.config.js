import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under /<repo-name>/.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
  test: { include: ['tests/**/*.test.js'] },
});

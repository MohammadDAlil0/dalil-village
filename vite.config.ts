import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { village } from './plugins/directory.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

// Served from https://mohammaddalil0.github.io/dalil-village/ (GitHub Pages project site).
export default defineConfig({
  base: '/dalil-village/',
  plugins: [village(root)],
  build: {
    target: 'es2022',
    // Phaser is one big chunk by design (about 410 kB gzipped); the budget is checked by npm run size.
    chunkSizeWarningLimit: 1700,
    rolldownOptions: {
      input: {
        main: `${root}index.html`,
        directory: `${root}directory/index.html`,
        'ar-directory': `${root}ar/directory/index.html`,
      },
      output: {
        // Phaser gets its own long-cached chunk, so content and game changes don't invalidate it.
        codeSplitting: { groups: [{ name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ }] },
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});

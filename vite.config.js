import { defineConfig } from 'vite';
import compact from './scripts/compact.mjs';

export default defineConfig({
  base: './',
  build: { modulePreload: { polyfill: false } },
  plugins: [compact()],
});

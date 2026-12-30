// The company website (deeceeelevators.in) — a small separate build from site/ into dist-site/,
// hosted as the second Firebase Hosting site of the same project (see firebase.json "targets").
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'site',
  base: '/',
  publicDir: 'public',
  build: { outDir: '../dist-site', emptyOutDir: true },
});

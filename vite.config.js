import { defineConfig } from 'vite';
export default defineConfig({ root: 'web', base: './', build: { outDir: '../docs', emptyOutDir: false, assetsDir: 'assets' } });

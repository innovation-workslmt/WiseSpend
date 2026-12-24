import { defineConfig } from 'vite';

/**
 * WiseSpend 3.0 web bundle configuration.
 *
 * Emits a self-contained static bundle into dist-web/ using relative asset
 * paths (`base: './'`) so the same output loads identically under Electron's
 * file:// protocol and Capacitor's local Android WebView origin.
 *
 * During Phase 2, the existing root index.html + calc.js remain the active
 * production entry while src/ modules are introduced and tested incrementally.
 */
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist-web',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      input: 'index.html',
    },
  },
});

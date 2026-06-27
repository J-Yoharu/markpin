import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  root: fileURLToPath(new URL('./apps/web', import.meta.url)),
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: 'auto',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png'],
      manifest: {
        id: base,
        name: 'MarkPin',
        short_name: 'MarkPin',
        description: 'Editor Markdown local-first com modo flutuante e integração opcional com IA.',
        start_url: base,
        scope: base,
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        background_color: '#0b1020',
        theme_color: '#6d5dfc',
        categories: ['productivity', 'utilities'],
        lang: 'pt-BR',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        shortcuts: [
          { name: 'Nova nota', short_name: 'Nova nota', url: `${base}#new`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Caixa da IA', short_name: 'AI Inbox', url: `${base}#ai-inbox`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html'
      }
    })
  ],
  resolve: {
    alias: {
      '@protocol': fileURLToPath(new URL('./packages/protocol/src', import.meta.url)),
      '@web': fileURLToPath(new URL('./apps/web/src', import.meta.url))
    }
  },
  build: {
    outDir: fileURLToPath(new URL('./dist/web', import.meta.url)),
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2022'
  },
  worker: {
    format: 'es'
  }
});

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons.svg', 'icon-black.png', 'icon-white.png', 'push-sw.js'],
      manifest: {
        name: 'Kalender',
        short_name: 'Kalender',
        id: '/',
        description: 'Persönlicher Kalender',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          { src: '/icon-black.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-black.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-black.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icon-black.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ]
      },
      workbox: {
        importScripts: ['/push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\./,
            handler: 'CacheFirst',
          }
        ]
      }
    })
  ],
})

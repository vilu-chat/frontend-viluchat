import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const fromProjectRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const replaceRealAuthWithMockAuth = { find: /^@\/lib\/auth$/, replacement: fromProjectRoot('./src/mocks/auth.mock.ts') }

// Mock mode has its own service worker (MSW) on the same scope.
const progressiveWebApp = (mode: string) =>
  VitePWA({
    disable: mode === 'mock',
    registerType: 'prompt',
    injectRegister: false,
    manifest: false,
    workbox: {
      inlineWorkboxRuntime: true,
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      globIgnores: ['mockServiceWorker.js', 'config.json', 'silent-check-sso.*'],
      navigateFallback: '/index.html',
      // Keycloak loads silent-check-sso.html in an iframe; answering it with index.html would break the login check.
      navigateFallbackDenylist: [/^\/silent-check-sso/, /^\/api\//, /^\/realms\//, /^\/dev\//, /^\/ws/],
      runtimeCaching: [
        {
          urlPattern: ({ url }) => url.pathname === '/config.json',
          handler: 'NetworkFirst',
          options: { cacheName: 'runtime-config', networkTimeoutSeconds: 3 },
        },
      ],
    },
  })

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss(), progressiveWebApp(mode)],
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/keycloak-js')) return 'keycloak'
          if (/node_modules\/(@?vue|pinia|vue-router)/.test(id)) return 'vue-vendor'
        },
      },
    },
  },
  resolve: {
    alias: [
      ...(mode === 'mock' ? [replaceRealAuthWithMockAuth] : []),
      { find: '@', replacement: fromProjectRoot('./src') },
    ],
  },
}))

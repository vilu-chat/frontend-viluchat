import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const fromProjectRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const replaceRealAuthWithMockAuth = { find: /^@\/lib\/auth$/, replacement: fromProjectRoot('./src/mocks/auth.mock.ts') }

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: [
      ...(mode === 'mock' ? [replaceRealAuthWithMockAuth] : []),
      { find: '@', replacement: fromProjectRoot('./src') },
    ],
  },
}))

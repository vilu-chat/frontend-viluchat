import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { loadConfig } from './lib/config'
import { initAuth, setupAuth } from '@/lib/auth'
import './assets/main.css'

const isMockMode = import.meta.env.MODE === 'mock'

if (isMockMode) {
  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledFrame: 'warn' })
}

await loadConfig()
await initAuth()
setupAuth()

createApp(App).use(createPinia()).use(router).mount('#app')

if (isMockMode) {
  const { mountMockPanel } = await import('./mocks/panel')
  mountMockPanel()
}

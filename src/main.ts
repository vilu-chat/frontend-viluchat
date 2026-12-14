import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import StartupFailedView from '@/views/StartupFailedView.vue'
import { router } from './router'
import { loadConfig } from './lib/config'
import { registerServiceWorker } from '@/lib/appUpdate'
import { initAuth, setupAuth } from '@/lib/auth'
import './assets/main.css'

const isMockMode = import.meta.env.MODE === 'mock'

async function start() {
  if (isMockMode) {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledFrame: 'warn' })
  } else {
    registerServiceWorker()
  }

  try {
    await loadConfig()
  } catch (e) {
    console.error(e)
    createApp(StartupFailedView).mount('#app')
    return
  }
  await initAuth()
  setupAuth()

  createApp(App).use(createPinia()).use(router).mount('#app')

  if (isMockMode) {
    const { mountMockPanel } = await import('./mocks/panel')
    mountMockPanel()
  }
}

await start()

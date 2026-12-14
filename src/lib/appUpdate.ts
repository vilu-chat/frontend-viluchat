import { ref } from 'vue'
import { registerSW } from 'virtual:pwa-register'

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

export const updateAvailable = ref(false)

let updateServiceWorker: (reloadPage?: boolean) => Promise<void> = async () => {}

/** Installed apps can stay open for days, so look for a new version regularly. */
export function registerServiceWorker(): void {
  updateServiceWorker = registerSW({
    onNeedRefresh: () => (updateAvailable.value = true),
    onRegisteredSW: (_scriptUrl, registration) => {
      if (registration) setInterval(() => registration.update(), UPDATE_CHECK_INTERVAL_MS)
    },
  })
}

export const applyUpdate = () => updateServiceWorker(true)

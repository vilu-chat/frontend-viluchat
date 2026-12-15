const KEY = 'viluchat.deviceId'
let fallback: string | null = null

/**
 * Identifies this browser or installed app. All its tabs share it, and it survives logout, so the backend can tell
 * devices apart (acks now, push subscriptions later).
 */
export function getDeviceId(): string {
  try {
    const stored = localStorage.getItem(KEY)
    if (stored) return stored
    const created = crypto.randomUUID()
    localStorage.setItem(KEY, created)
    return created
  } catch {
    // Storage blocked: one id per page load is still valid, just less useful.
    fallback ??= crypto.randomUUID()
    return fallback
  }
}

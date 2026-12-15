/** Runtime config served as `/config.json` (mounted from a ConfigMap in the cluster). */
export interface AppConfig {
  keycloak: {
    url: string
    realm: string
    clientId: string
  }
  api: {
    users: string
    messages: string
  }
  /** Full `ws://` or `wss://` URL of the gateway. Empty turns realtime off and the app works without it. */
  wsUrl?: string
  vapidPublicKey?: string
}

let config: AppConfig | null = null

const stripTrailingSlashes = (value: string) => value.replace(/\/+$/, '')

/** Fetches `/config.json` once. Must be awaited before the app mounts. */
export async function loadConfig(): Promise<AppConfig> {
  if (config) return config
  const res = await fetch('/config.json', { cache: 'no-store' })
  if (!res.ok) throw new Error(`Failed to load /config.json (${res.status})`)
  const raw = (await res.json()) as AppConfig

  const required: [string, string | undefined][] = [
    ['keycloak.url', raw.keycloak?.url],
    ['keycloak.realm', raw.keycloak?.realm],
    ['keycloak.clientId', raw.keycloak?.clientId],
    ['api.users', raw.api?.users],
    ['api.messages', raw.api?.messages],
  ]
  const missing = required.filter(([, value]) => !value).map(([key]) => key)
  if (missing.length) throw new Error(`/config.json is missing: ${missing.join(', ')}`)

  config = {
    ...raw,
    keycloak: { ...raw.keycloak, url: stripTrailingSlashes(raw.keycloak.url) },
    api: { users: stripTrailingSlashes(raw.api.users), messages: stripTrailingSlashes(raw.api.messages) },
    wsUrl: raw.wsUrl?.trim() ?? '',
  }
  return config
}

export function getConfig(): AppConfig {
  if (!config) throw new Error('Config not loaded — call loadConfig() before using getConfig()')
  return config
}

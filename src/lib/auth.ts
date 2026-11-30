import Keycloak from 'keycloak-js'
import { readonly, ref } from 'vue'
import { getConfig } from '@/lib/config'
import type { AuthSession, LogoutReason } from '@/types/auth'
import { onApiError, setAuthTokenProvider, setTokenRefresher } from '@/utils/http'

const MIN_VALIDITY_SECONDS = 30

let keycloak: Keycloak | null = null
const session = ref<AuthSession | null>(null)

/** The logged-in user, reactive and read-only. */
export const currentSession = readonly(session)

export function isLoggedIn(): boolean {
  return session.value !== null
}

function requireKeycloak(): Keycloak {
  if (!keycloak) throw new Error('Auth not initialised — call initAuth() before using auth')
  return keycloak
}

function syncSession(): void {
  const claims = keycloak?.tokenParsed
  if (!keycloak?.authenticated || !claims?.sub) {
    session.value = null
    return
  }
  const username = (claims.preferred_username as string | undefined) ?? ''
  session.value = {
    user: { id: claims.sub, name: (claims.name as string | undefined) || username, preferred_username: username },
  }
}

export async function initAuth(): Promise<void> {
  const { url, realm, clientId } = getConfig().keycloak
  keycloak = new Keycloak({ url, realm, clientId })

  keycloak.onAuthSuccess = syncSession
  keycloak.onAuthRefreshSuccess = syncSession
  keycloak.onAuthLogout = syncSession
  keycloak.onTokenExpired = () => {
    void keycloak?.updateToken(MIN_VALIDITY_SECONDS).catch(() => {})
  }

  try {
    await keycloak.init({
      onLoad: 'check-sso',
      pkceMethod: 'S256',
      checkLoginIframe: false,
      silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
    })
  } catch (e) {
    console.error('Keycloak init failed, continuing logged out', e)
  }
  syncSession()
}

export async function login(redirectPath = '/'): Promise<void> {
  await requireKeycloak().login({ redirectUri: `${window.location.origin}${redirectPath}` })
}

export async function register(redirectPath = '/'): Promise<void> {
  await requireKeycloak().register({ redirectUri: `${window.location.origin}${redirectPath}` })
}

export function logout(reason?: LogoutReason): void {
  session.value = null
  const query = reason ? `?reason=${reason}` : ''
  void requireKeycloak().logout({ redirectUri: `${window.location.origin}/login${query}` })
}

async function forceTokenRefresh(): Promise<string | null> {
  if (!keycloak?.authenticated) return null
  try {
    await keycloak.updateToken(-1)
    return keycloak.token ?? null
  } catch {
    return null
  }
}

/** Current access token, renewed first when it is about to expire. `null` when logged out. */
export async function getToken(): Promise<string | null> {
  if (!keycloak?.authenticated) return null
  try {
    await keycloak.updateToken(MIN_VALIDITY_SECONDS)
  } catch {
    const refreshFailedAndTokenExpired = keycloak.isTokenExpired()
    if (refreshFailedAndTokenExpired) return null
  }
  return keycloak.token ?? null
}

// ---------------------------------------------------------------------------
// Wiring into the HTTP layer
// ---------------------------------------------------------------------------

/** Call once at startup (before mounting). */
export function setupAuth(): void {
  setAuthTokenProvider(getToken)
  // On a 401 the HTTP layer asks for a fresh token and retries once.
  setTokenRefresher(forceTokenRefresh)
  onApiError((error) => {
    if (!isLoggedIn()) return
    // Still 401 after the retry: the session is no good anymore.
    if (error.status === 401) logout('expired')
    else if (error.status === 403 && error.errorCode === 'account_deleted') logout('account_deleted')
  })
}

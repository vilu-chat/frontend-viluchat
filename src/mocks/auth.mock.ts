import { readonly, ref } from 'vue'
import { findActiveUser, findActiveUserByUsername } from '@/mocks/db'
import { SEED_USER_IDS, getLoggedInUserId, setLoggedInUserId } from '@/mocks/session'
import { onApiError, setAuthTokenProvider, setTokenRefresher } from '@/utils/http'
import type { AuthSession, LogoutReason } from '@/types/auth'

const DEFAULT_LOGIN_USER_ID = SEED_USER_IDS.anna

const session = ref<AuthSession | null>(null)

export const currentSession = readonly(session)

export function isLoggedIn(): boolean {
  return session.value !== null
}

function loadSessionOfLoggedInUser(): void {
  const userId = getLoggedInUserId()
  const user = userId ? findActiveUser(userId) : undefined
  session.value = user ? { user: { id: user.id, name: user.display_name, preferred_username: user.username } } : null
}

function logInAsUserFromUrl(): void {
  const usernameFromUrl = new URLSearchParams(window.location.search).get('as')
  const user = usernameFromUrl ? findActiveUserByUsername(usernameFromUrl) : undefined
  if (user) setLoggedInUserId(user.id)
}

export async function initAuth(): Promise<void> {
  logInAsUserFromUrl()
  loadSessionOfLoggedInUser()
}

export async function login(redirectPath = '/'): Promise<void> {
  logInAsUserFromUrl()
  if (!getLoggedInUserId()) setLoggedInUserId(DEFAULT_LOGIN_USER_ID)
  window.location.assign(redirectPath)
}

export async function register(redirectPath = '/'): Promise<void> {
  return login(redirectPath)
}

export function logout(reason?: LogoutReason): void {
  session.value = null
  setLoggedInUserId(null)
  window.location.assign(`/login${reason ? `?reason=${reason}` : ''}`)
}

export async function getToken(): Promise<string | null> {
  return isLoggedIn() ? 'mock-token' : null
}

const noTokenRefreshInMockMode = async () => null

export function setupAuth(): void {
  setAuthTokenProvider(getToken)
  setTokenRefresher(noTokenRefreshInMockMode)
  onApiError((error) => {
    if (!isLoggedIn()) return
    if (error.status === 401) logout('expired')
    else if (error.status === 403 && error.errorCode === 'account_deleted') logout('account_deleted')
  })
}

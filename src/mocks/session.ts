const LOGGED_IN_USER_ID_KEY = 'mock.userId'

export const SEED_USER_IDS = {
  anna: '00000000-0000-4000-8000-00000000a001',
  bob: '00000000-0000-4000-8000-00000000b002',
  cecilia: '00000000-0000-4000-8000-00000000c003',
  david: '00000000-0000-4000-8000-00000000d004',
} as const

export function getLoggedInUserId(): string | null {
  return localStorage.getItem(LOGGED_IN_USER_ID_KEY)
}

export function setLoggedInUserId(userId: string | null): void {
  if (userId) localStorage.setItem(LOGGED_IN_USER_ID_KEY, userId)
  else localStorage.removeItem(LOGGED_IN_USER_ID_KEY)
}

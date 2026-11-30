export interface AuthUser {
  id: string
  name: string
  preferred_username: string
}

export interface AuthSession {
  user: AuthUser
}

/** Why the user was sent back to the login screen (`?reason=` on `/login`). */
export type LogoutReason = 'expired' | 'account_deleted'

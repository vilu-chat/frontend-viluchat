export interface AuthUser {
  id: string
  name: string
  preferred_username: string
}

export interface AuthSession {
  user: AuthUser
}

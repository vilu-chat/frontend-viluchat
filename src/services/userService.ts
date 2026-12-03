import { usersApi } from '@/utils/http'
import type { Relation, RelationDirection, RelationKind, RelationPage, User, UserLookup, UserMe, UserUpdate } from '@/types/api'

export const LOOKUP_MAX_IDS = 100

const encodePathSegment = encodeURIComponent

function splitIntoChunks<T>(items: T[], chunkSize: number): T[][] {
  const chunks: T[][] = []
  for (let start = 0; start < items.length; start += chunkSize) chunks.push(items.slice(start, start + chunkSize))
  return chunks
}

export function getCurrentUser(signal?: AbortSignal) {
  return usersApi.get<UserMe>('/v1/users/me', { signal })
}

export function updateCurrentUser(patch: UserUpdate, signal?: AbortSignal) {
  return usersApi.patch<UserMe>('/v1/users/me', patch, { signal })
}

export function deleteCurrentUser(signal?: AbortSignal) {
  return usersApi.delete('/v1/users/me', { signal })
}

export function getUser(id: string, signal?: AbortSignal) {
  return usersApi.get<User>(`/v1/users/${encodePathSegment(id)}`, { signal })
}

export async function lookupUsers(ids: string[], signal?: AbortSignal): Promise<User[]> {
  const chunks = splitIntoChunks([...new Set(ids)], LOOKUP_MAX_IDS)

  const results = await Promise.all(
    chunks.map((chunk) =>
      usersApi.post<User[]>('/v1/users/lookup', { ids: chunk } satisfies UserLookup, { signal }),
    ),
  )
  return results.flat()
}

export function searchUsers(usernamePrefix: string, limit = 20, signal?: AbortSignal) {
  return usersApi.get<User[]>('/v1/users/search', { query: { q: usernamePrefix, limit }, signal })
}

export interface ListRelationsParams {
  kind?: RelationKind
  direction?: RelationDirection
  limit?: number
  cursor?: string
}

export function listRelations(params: ListRelationsParams = {}, signal?: AbortSignal) {
  return usersApi.get<RelationPage>('/v1/users/me/relations', { query: { ...params }, signal })
}

export function sendRelationRequest(otherUserId: string, signal?: AbortSignal) {
  return usersApi.put<Relation>(`/v1/users/me/relations/${encodePathSegment(otherUserId)}`, undefined, { signal })
}

export function acceptRelationRequest(otherUserId: string, signal?: AbortSignal) {
  return usersApi.post<Relation>(`/v1/users/me/relations/${encodePathSegment(otherUserId)}/accept`, undefined, { signal })
}

export function removeRelation(otherUserId: string, signal?: AbortSignal) {
  return usersApi.delete(`/v1/users/me/relations/${encodePathSegment(otherUserId)}`, { signal })
}

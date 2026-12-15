import { HttpResponse, http } from 'msw'
import type { Relation, RelationPage, User, UserLookup, UserMe, UserUpdate } from '@/types/api'
import { db, findActiveUser, saveDb } from '@/mocks/db'
import type { MockRelation, MockUser } from '@/mocks/seed'
import { removeDeletedUserFromGroups } from '@/mocks/handlers/conversations'
import { badRequest, noContent, notFound, paginateByOffset, validationError } from '@/mocks/handlers/responses'
import { withLoggedInCaller } from '@/mocks/handlers/withLoggedInCaller'

const USERS_URL = '*/api/v1/users'
const MAX_LOOKUP_IDS = 100
const DISPLAY_NAME_MAX_LENGTH = 64

type OtherUserParams = { otherUserId: string }

const toPublicUser = ({ id, username, display_name, bio, status_text, avatar_url }: MockUser): User => ({
  id,
  username,
  display_name,
  bio,
  status_text,
  avatar_url,
})

const toOwnProfile = ({ deleted: _deleted, ...ownProfile }: MockUser): UserMe => ownProfile

function findRelationBetween(userId: string, otherUserId: string) {
  return db.relations.find(
    (relation) =>
      (relation.requesterId === userId && relation.addresseeId === otherUserId) ||
      (relation.requesterId === otherUserId && relation.addresseeId === userId),
  )
}

function toRelationSeenBy(viewerId: string, relation: MockRelation): Relation | null {
  const otherUserId = relation.requesterId === viewerId ? relation.addresseeId : relation.requesterId
  const otherUser = findActiveUser(otherUserId)
  if (!otherUser) return null
  const viewerSentRequest = relation.requesterId === viewerId
  return {
    other_user_id: otherUserId,
    kind: relation.kind,
    direction: relation.kind === 'contact' ? null : viewerSentRequest ? 'outgoing' : 'incoming',
    created_at: relation.created_at,
    user: toPublicUser(otherUser),
  }
}

const ownProfileHandlers = [
  http.get(`${USERS_URL}/me`, withLoggedInCaller(({ callerId }) => HttpResponse.json(toOwnProfile(findActiveUser(callerId)!)))),

  http.patch(
    `${USERS_URL}/me`,
    withLoggedInCaller(async ({ request, callerId }) => {
      const changes = (await request.json()) as UserUpdate
      const displayNameLength = changes.display_name?.length
      if (displayNameLength !== undefined && (displayNameLength < 1 || displayNameLength > DISPLAY_NAME_MAX_LENGTH)) {
        return validationError('display_name', `Length must be 1–${DISPLAY_NAME_MAX_LENGTH}.`)
      }
      if (changes.display_name !== undefined && changes.display_name.trim().split(/\s+/).length < 2) {
        return validationError('display_name', 'Enter a first and last name.')
      }
      const caller = findActiveUser(callerId)!
      Object.assign(caller, changes)
      saveDb()
      return HttpResponse.json(toOwnProfile(caller))
    }),
  ),

  http.delete(
    `${USERS_URL}/me`,
    withLoggedInCaller(({ callerId }) => {
      findActiveUser(callerId)!.deleted = true
      removeDeletedUserFromGroups(callerId)
      saveDb()
      return noContent()
    }),
  ),
]

const userSearchHandlers = [
  http.post(
    `${USERS_URL}/lookup`,
    withLoggedInCaller(async ({ request }) => {
      const { ids } = (await request.json()) as UserLookup
      if (!ids?.length || ids.length > MAX_LOOKUP_IDS) return validationError('ids', `Must contain 1–${MAX_LOOKUP_IDS} items.`)
      const foundUsers = ids.map(findActiveUser).filter((user) => user !== undefined)
      return HttpResponse.json(foundUsers.map(toPublicUser))
    }),
  ),

  http.get(
    `${USERS_URL}/search`,
    withLoggedInCaller(({ request, callerId }) => {
      const query = new URL(request.url).searchParams
      const usernamePrefix = (query.get('q') ?? '').toLowerCase()
      const limit = Number(query.get('limit') ?? 20)
      const matchingUsers = db.users.filter(
        (user) => !user.deleted && user.id !== callerId && user.username.toLowerCase().startsWith(usernamePrefix),
      )
      return HttpResponse.json(matchingUsers.slice(0, limit).map(toPublicUser))
    }),
  ),
]

const relationHandlers = [
  http.get(
    `${USERS_URL}/me/relations`,
    withLoggedInCaller(({ request, callerId }) => {
      const query = new URL(request.url).searchParams
      const kindFilter = query.get('kind')
      const directionFilter = query.get('direction')
      const callersRelations = db.relations
        .filter((relation) => relation.requesterId === callerId || relation.addresseeId === callerId)
        .map((relation) => toRelationSeenBy(callerId, relation))
        .filter((relation) => relation !== null)
        .filter((relation) => !kindFilter || relation.kind === kindFilter)
        .filter((relation) => !directionFilter || relation.direction === directionFilter)
        .sort((newer, older) => older.created_at.localeCompare(newer.created_at))
      const { page, nextCursor } = paginateByOffset(callersRelations, query.get('cursor'), Number(query.get('limit') ?? 50))
      return HttpResponse.json<RelationPage>({ items: page, next_cursor: nextCursor })
    }),
  ),

  http.put(
    `${USERS_URL}/me/relations/:otherUserId`,
    withLoggedInCaller<OtherUserParams>(({ params: { otherUserId }, callerId }) => {
      if (otherUserId === callerId) return badRequest('Cannot add yourself')
      if (!findActiveUser(otherUserId)) return notFound('User')

      let relation = findRelationBetween(callerId, otherUserId)
      if (!relation) {
        relation = { requesterId: callerId, addresseeId: otherUserId, kind: 'pending', created_at: new Date().toISOString() }
        db.relations.push(relation)
      } else if (relation.kind === 'pending' && relation.addresseeId === callerId) {
        relation.kind = 'contact'
      }
      saveDb()
      return HttpResponse.json(toRelationSeenBy(callerId, relation))
    }),
  ),

  http.post(
    `${USERS_URL}/me/relations/:otherUserId/accept`,
    withLoggedInCaller<OtherUserParams>(({ params: { otherUserId }, callerId }) => {
      const relation = findRelationBetween(callerId, otherUserId)
      const isIncomingRequest = relation?.kind === 'pending' && relation.addresseeId === callerId
      if (!relation || !isIncomingRequest) return notFound('Pending request')
      relation.kind = 'contact'
      saveDb()
      return HttpResponse.json(toRelationSeenBy(callerId, relation))
    }),
  ),

  http.delete(
    `${USERS_URL}/me/relations/:otherUserId`,
    withLoggedInCaller<OtherUserParams>(({ params: { otherUserId }, callerId }) => {
      const relation = findRelationBetween(callerId, otherUserId)
      if (!relation) return notFound('Relation')
      db.relations.splice(db.relations.indexOf(relation), 1)
      saveDb()
      return noContent()
    }),
  ),
]

const userByIdHandler = http.get(
  `${USERS_URL}/:userId`,
  withLoggedInCaller<{ userId: string }>(({ params: { userId } }) => {
    const user = findActiveUser(userId)
    return user ? HttpResponse.json(toPublicUser(user)) : notFound('User')
  }),
)

export const userHandlers = [...ownProfileHandlers, ...userSearchHandlers, ...relationHandlers, userByIdHandler]

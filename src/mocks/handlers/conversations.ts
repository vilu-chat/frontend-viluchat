import { HttpResponse, http } from 'msw'
import type {
  AttachmentCreate,
  Conversation,
  ConversationPage,
  ConversationSummary,
  DirectCreate,
  GroupCreate,
  Member,
  MemberAdd,
  MemberList,
  MemberRoleUpdate,
  MessageCreate,
  MessagePage,
  ReadPosition,
  ReadUpdate,
} from '@/types/api'
import { db, findActiveUser, isDeletedUser, saveDb } from '@/mocks/db'
import { deriveKind, storedObjects, toMessage, toMessagePreview } from '@/mocks/files'
import type { MockAttachment, MockConversation, MockMember, MockMessage } from '@/mocks/seed'
import { isInlineImage } from '@/utils/attachmentRules'
import { MAX_GROUP_MEMBERS, MAX_INVITED_MEMBERS } from '@/utils/groupRules'
import {
  badRequest,
  conflict,
  forbidden,
  noContent,
  notFound,
  paginateByOffset,
  recipientDeleted,
  userDeleted,
  validationError,
} from '@/mocks/handlers/responses'
import { withLoggedInCaller } from '@/mocks/handlers/withLoggedInCaller'

const CONVERSATIONS_URL = '*/api/v1/conversations'
const GROUP_TITLE_MAX_LENGTH = 100
const MESSAGE_BODY_MAX_LENGTH = 4000
const MAX_ATTACHMENTS_PER_MESSAGE = 10
const MAX_IMAGE_DIMENSION = 20000
const MEMBER_PREVIEW_COUNT = 4
const DEFAULT_PAGE_SIZE = 50

type ConversationParams = { conversationId: string }
type MemberParams = ConversationParams & { userId: string }

const messagesInOrder = (conversationId: string) =>
  db.messages.filter((message) => message.conversation_id === conversationId).sort((a, b) => a.seq - b.seq)

const latestMessage = (conversationId: string) => messagesInOrder(conversationId).at(-1)
const lastSeq = (conversationId: string) => latestMessage(conversationId)?.seq ?? 0
const lastActivityAt = (conversation: MockConversation) => latestMessage(conversation.id)?.created_at ?? conversation.created_at
export const findMember = (conversation: MockConversation, userId: string) =>
  conversation.members.find((member) => member.user_id === userId)

export const findConversationOfMember = (conversationId: string, userId: string) => {
  const conversation = db.conversations.find(({ id, deleted_at }) => id === conversationId && !deleted_at)
  return conversation && findMember(conversation, userId) ? conversation : undefined
}

const areContacts = (userId: string, otherUserId: string) =>
  db.relations.some(
    (relation) =>
      relation.kind === 'contact' &&
      [relation.requesterId, relation.addresseeId].includes(userId) &&
      [relation.requesterId, relation.addresseeId].includes(otherUserId),
  )

const newMember = (user_id: string, role: MockMember['role']): MockMember => ({
  user_id,
  role,
  joined_at: new Date().toISOString(),
  last_read_seq: 0,
})

// A direct chat keeps both member rows here, so the peer is still known after their account is deleted.
const recipientIdSeenBy = (viewerId: string, conversation: MockConversation) =>
  conversation.type === 'direct' ? (conversation.members.find((member) => member.user_id !== viewerId)?.user_id ?? null) : null

export const hasDeletedRecipient = (viewerId: string, conversation: MockConversation) => {
  const recipientId = recipientIdSeenBy(viewerId, conversation)
  return recipientId !== null && isDeletedUser(recipientId)
}

const activeMembers = (conversation: MockConversation) => conversation.members.filter((member) => !isDeletedUser(member.user_id))

/** What the message service does with `user.deleted`: leave every group, replacing a lone admin. */
export function removeDeletedUserFromGroups(userId: string): void {
  for (const conversation of db.conversations) {
    if (conversation.type !== 'group' || !findMember(conversation, userId)) continue
    conversation.members = conversation.members.filter((member) => member.user_id !== userId)
    if (!conversation.members.length) conversation.deleted_at = new Date().toISOString()
    else if (!conversation.members.some((member) => member.role === 'admin')) {
      [...conversation.members].sort((a, b) => a.joined_at.localeCompare(b.joined_at))[0]!.role = 'admin'
    }
  }
}

function toConversationSeenBy(viewerId: string, conversation: MockConversation): Conversation {
  return {
    id: conversation.id,
    type: conversation.type,
    title: conversation.title,
    created_by: conversation.created_by,
    created_at: conversation.created_at,
    last_seq: lastSeq(conversation.id),
    updated_at: lastActivityAt(conversation),
    members: activeMembers(conversation).map(({ user_id, role, joined_at }) => ({ user_id, role, joined_at })),
    recipient_id: recipientIdSeenBy(viewerId, conversation),
    recipient_deleted: hasDeletedRecipient(viewerId, conversation),
  }
}

function toSummarySeenBy(viewerId: string, conversation: MockConversation): ConversationSummary {
  const viewerReadSeq = findMember(conversation, viewerId)!.last_read_seq
  const messages = messagesInOrder(conversation.id)
  const unreadFromOthers = messages.filter((message) => message.seq > viewerReadSeq && message.sender_id !== viewerId)
  return {
    id: conversation.id,
    type: conversation.type,
    title: conversation.title,
    last_seq: lastSeq(conversation.id),
    unread_count: unreadFromOthers.length,
    last_message: messages.length ? toMessagePreview(messages.at(-1)!) : null,
    updated_at: lastActivityAt(conversation),
    last_read_seq: viewerReadSeq,
    member_count: activeMembers(conversation).length,
    member_preview_ids: activeMembers(conversation)
      .map((member) => member.user_id)
      .filter((userId) => userId !== viewerId)
      .slice(0, MEMBER_PREVIEW_COUNT),
    recipient_id: recipientIdSeenBy(viewerId, conversation),
    recipient_deleted: hasDeletedRecipient(viewerId, conversation),
  }
}

/** The same checks the server makes against the stored objects; null when everything is fine. */
function checkUploadedFiles(conversationId: string, callerId: string, files: AttachmentCreate[]) {
  const keyPrefix = `attachments/${conversationId}/${callerId}/`
  const seenKeys = new Set<string>()
  for (const file of files) {
    if (!file.object_key.startsWith(keyPrefix)) return badRequest('Invalid object_key.')
    if (seenKeys.has(file.object_key)) return badRequest('The same object_key was given twice.')
    seenKeys.add(file.object_key)

    const stored = storedObjects.get(file.object_key)
    if (!stored) return badRequest(`${file.file_name} was not uploaded.`)
    if (stored.blob.size !== file.size_bytes || stored.contentType !== file.content_type) {
      return badRequest(`${file.file_name} does not match the uploaded file.`)
    }
    if (db.attachments.some((attachment) => attachment.object_key === file.object_key)) {
      return conflict(`${file.file_name} is already attached to a message.`)
    }
  }
  return null
}

function createConversation(fields: Pick<MockConversation, 'type' | 'title' | 'created_by' | 'members'>) {
  const conversation: MockConversation = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...fields }
  db.conversations.push(conversation)
  saveDb()
  return HttpResponse.json(toConversationSeenBy(conversation.created_by, conversation), { status: 201 })
}

const conversationListHandlers = [
  http.get(
    CONVERSATIONS_URL,
    withLoggedInCaller(({ request, callerId }) => {
      const query = new URL(request.url).searchParams
      const callersConversationsNewestFirst = db.conversations
        .filter((conversation) => !conversation.deleted_at && findMember(conversation, callerId))
        .map((conversation) => toSummarySeenBy(callerId, conversation))
        .sort((newer, older) => older.updated_at.localeCompare(newer.updated_at))
      const pageSize = Number(query.get('limit') ?? DEFAULT_PAGE_SIZE)
      const { page, nextCursor } = paginateByOffset(callersConversationsNewestFirst, query.get('cursor'), pageSize)
      return HttpResponse.json<ConversationPage>({ items: page, next_cursor: nextCursor })
    }),
  ),

  http.post(
    CONVERSATIONS_URL,
    withLoggedInCaller(async ({ request, callerId }) => {
      const { title, member_ids } = (await request.json()) as GroupCreate
      if (!title || title.length > GROUP_TITLE_MAX_LENGTH) return validationError('title', `Length must be 1–${GROUP_TITLE_MAX_LENGTH}.`)
      if (!member_ids?.length || member_ids.length > MAX_INVITED_MEMBERS) {
        return validationError('member_ids', `Must contain 1–${MAX_INVITED_MEMBERS} items.`)
      }
      const invitedUserIds = [...new Set(member_ids)].filter((userId) => userId !== callerId)
      if (invitedUserIds.some(isDeletedUser)) return userDeleted()
      if (!invitedUserIds.every(findActiveUser)) return notFound('Member')
      if (!invitedUserIds.every((userId) => areContacts(callerId, userId))) return forbidden('You can only add your contacts')

      return createConversation({
        type: 'group',
        title,
        created_by: callerId,
        members: [newMember(callerId, 'admin'), ...invitedUserIds.map((userId) => newMember(userId, 'member'))],
      })
    }),
  ),

  http.post(
    `${CONVERSATIONS_URL}/direct`,
    withLoggedInCaller(async ({ request, callerId }) => {
      const { user_id: otherUserId } = (await request.json()) as DirectCreate
      const existingDirect = db.conversations.find(
        (conversation) =>
          conversation.type === 'direct' && findMember(conversation, callerId) && findMember(conversation, otherUserId),
      )
      if (existingDirect) return HttpResponse.json(toConversationSeenBy(callerId, existingDirect))
      if (!findActiveUser(otherUserId)) return notFound('User')

      return createConversation({
        type: 'direct',
        title: null,
        created_by: callerId,
        members: [newMember(callerId, 'member'), newMember(otherUserId, 'member')],
      })
    }),
  ),
]

const singleConversationHandlers = [
  http.get(
    `${CONVERSATIONS_URL}/:conversationId`,
    withLoggedInCaller<ConversationParams>(({ params: { conversationId }, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      return conversation ? HttpResponse.json(toConversationSeenBy(callerId, conversation)) : notFound('Conversation')
    }),
  ),

  http.get(
    `${CONVERSATIONS_URL}/:conversationId/messages`,
    withLoggedInCaller<ConversationParams>(({ params: { conversationId }, request, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const query = new URL(request.url).searchParams
      const pageSize = Number(query.get('limit') ?? DEFAULT_PAGE_SIZE)
      const afterSeq = query.get('after_seq')
      const beforeSeq = query.get('before_seq')
      const messages = messagesInOrder(conversationId)

      if (afterSeq !== null) {
        const newer = messages.filter((message) => message.seq > Number(afterSeq))
        return HttpResponse.json<MessagePage>({ items: newer.slice(0, pageSize).map(toMessage), has_more: newer.length > pageSize })
      }
      const older = beforeSeq === null ? messages : messages.filter((message) => message.seq < Number(beforeSeq))
      return HttpResponse.json<MessagePage>({ items: older.slice(-pageSize).map(toMessage), has_more: older.length > pageSize })
    }),
  ),

  http.post(
    `${CONVERSATIONS_URL}/:conversationId/messages`,
    withLoggedInCaller<ConversationParams>(async ({ params: { conversationId }, request, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      const { client_msg_id, body, attachments = [] } = (await request.json()) as MessageCreate
      if (!client_msg_id) return validationError('client_msg_id', 'Missing data for required field.')
      if (body && body.length > MESSAGE_BODY_MAX_LENGTH) return validationError('body', `Length must be at most ${MESSAGE_BODY_MAX_LENGTH}.`)
      if (!body?.trim() && !attachments.length) return validationError('body', 'A message needs a body or an attachment.')
      if (attachments.length > MAX_ATTACHMENTS_PER_MESSAGE) {
        return validationError('attachments', `Must contain at most ${MAX_ATTACHMENTS_PER_MESSAGE} items.`)
      }
      for (const file of attachments) {
        const hasWidth = file.width != null
        if (hasWidth !== (file.height != null)) return validationError('attachments', 'width and height must be given together.')
        if (hasWidth && !isInlineImage(file.content_type)) return validationError('attachments', 'width and height are only allowed for image files.')
        const dimensions = [file.width, file.height].filter((value): value is number => value != null)
        if (dimensions.some((value) => value < 1 || value > MAX_IMAGE_DIMENSION)) {
          return validationError('attachments', `width and height must be 1–${MAX_IMAGE_DIMENSION}.`)
        }
      }

      const alreadySent = db.messages.find(
        (message) => message.conversation_id === conversationId && message.client_msg_id === client_msg_id,
      )
      if (alreadySent) return HttpResponse.json(toMessage(alreadySent))
      if (hasDeletedRecipient(callerId, conversation)) return recipientDeleted()

      const fileProblem = checkUploadedFiles(conversationId, callerId, attachments)
      if (fileProblem) return fileProblem

      const message: MockMessage = {
        id: crypto.randomUUID(),
        conversation_id: conversationId,
        seq: lastSeq(conversationId) + 1,
        sender_id: callerId,
        client_msg_id,
        kind: deriveKind(attachments),
        body: body?.trim() ? body : null,
        reply_to_id: null,
        created_at: new Date().toISOString(),
        edited_at: null,
        deleted_at: null,
      }
      db.messages.push(message)
      for (const file of attachments) {
        const stored: MockAttachment = {
          id: crypto.randomUUID(),
          message_id: message.id,
          conversation_id: conversationId,
          folder_id: null,
          owner_id: callerId,
          file_name: file.file_name,
          content_type: file.content_type,
          size_bytes: file.size_bytes,
          width: file.width ?? null,
          height: file.height ?? null,
          created_at: message.created_at,
          object_key: file.object_key,
        }
        db.attachments.push(stored)
      }
      findMember(conversation, callerId)!.last_read_seq = message.seq
      saveDb()
      return HttpResponse.json(toMessage(message), { status: 201 })
    }),
  ),

  http.post(
    `${CONVERSATIONS_URL}/:conversationId/members`,
    withLoggedInCaller<ConversationParams>(async ({ params: { conversationId }, request, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      const { user_ids } = (await request.json()) as MemberAdd
      if (!user_ids?.length || user_ids.length > MAX_INVITED_MEMBERS) {
        return validationError('user_ids', `Must contain 1–${MAX_INVITED_MEMBERS} items.`)
      }
      if (user_ids.some(isDeletedUser)) return userDeleted()
      if (conversation.type !== 'group') return badRequest('Only group conversations support this.')

      const newUserIds = [...new Set(user_ids)].filter((userId) => !findMember(conversation, userId))
      if (conversation.members.length + newUserIds.length > MAX_GROUP_MEMBERS) {
        return conflict(`A group can have at most ${MAX_GROUP_MEMBERS} members.`)
      }
      const added = newUserIds.map((userId) => ({ ...newMember(userId, 'member'), last_read_seq: lastSeq(conversationId) }))
      conversation.members.push(...added)
      saveDb()
      return HttpResponse.json<MemberList>({
        items: added.map(({ user_id, role, joined_at }) => ({ user_id, role, joined_at })),
      })
    }),
  ),

  http.patch(
    `${CONVERSATIONS_URL}/:conversationId/members/:userId`,
    withLoggedInCaller<MemberParams>(async ({ params: { conversationId, userId }, request, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      const { role } = (await request.json()) as MemberRoleUpdate
      if (role !== 'admin') return validationError('role', 'Must be one of: admin.')
      if (conversation.type !== 'group') return badRequest('Only group conversations have admins and can be left.')
      if (findMember(conversation, callerId)!.role !== 'admin') return forbidden('Only a group admin can promote members.')

      const promoted = findMember(conversation, userId)
      if (!promoted) return notFound('Member')
      promoted.role = 'admin'
      saveDb()
      const { user_id, role: newRole, joined_at } = promoted
      return HttpResponse.json<Member>({ user_id, role: newRole, joined_at })
    }),
  ),

  http.delete(
    `${CONVERSATIONS_URL}/:conversationId/members/:userId`,
    withLoggedInCaller<MemberParams>(({ params: { conversationId, userId }, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      if (conversation.type !== 'group') return badRequest('Only group conversations have admins and can be left.')

      if (userId !== callerId) {
        if (findMember(conversation, callerId)!.role !== 'admin') return forbidden('Only a group admin can remove members.')
        const kicked = findMember(conversation, userId)
        if (!kicked) return notFound('Member')
        if (kicked.role === 'admin') return forbidden('Admins cannot be removed.')
        conversation.members = conversation.members.filter((member) => member.user_id !== userId)
        saveDb()
        return noContent()
      }

      const others = conversation.members.filter((member) => member.user_id !== callerId)
      const isOnlyAdmin = findMember(conversation, callerId)!.role === 'admin' && !others.some((member) => member.role === 'admin')
      if (isOnlyAdmin && others.length) return conflict('Promote another member to admin before you leave the group.')

      conversation.members = others
      if (!others.length) conversation.deleted_at = new Date().toISOString()
      saveDb()
      return noContent()
    }),
  ),

  http.put(
    `${CONVERSATIONS_URL}/:conversationId/read`,
    withLoggedInCaller<ConversationParams>(async ({ params: { conversationId }, request, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      const { seq: requestedSeq } = (await request.json()) as ReadUpdate
      const caller = findMember(conversation, callerId)!
      const readSeqWithinExistingMessages = Math.min(requestedSeq, lastSeq(conversationId))
      caller.last_read_seq = Math.max(caller.last_read_seq, readSeqWithinExistingMessages)
      saveDb()
      return HttpResponse.json<ReadPosition>({ last_read_seq: caller.last_read_seq })
    }),
  ),
]

export const conversationHandlers = [...conversationListHandlers, ...singleConversationHandlers]

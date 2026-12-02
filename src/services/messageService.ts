import { messagesApi } from '@/utils/http'
import type {
  Conversation,
  ConversationPage,
  DirectCreate,
  GroupCreate,
  Member,
  MemberRoleUpdate,
  Message,
  MessageCreate,
  MessagePage,
  ReadPosition,
  ReadUpdate,
} from '@/types/api'

const encodePathSegment = encodeURIComponent

export interface ListConversationsParams {
  limit?: number
  cursor?: string | null
}

/** Either page forward from `after_seq` or backward from `before_seq` (latest page when neither is set). */
export type ListMessagesParams = { limit?: number } & (
  | { after_seq?: number; before_seq?: never }
  | { before_seq?: number; after_seq?: never }
)

export function listConversations(params: ListConversationsParams = {}, signal?: AbortSignal) {
  return messagesApi.get<ConversationPage>('/v1/conversations', {
    query: { limit: params.limit, cursor: params.cursor ?? undefined },
    signal,
  })
}

export function getConversation(id: string, signal?: AbortSignal) {
  return messagesApi.get<Conversation>(`/v1/conversations/${encodePathSegment(id)}`, { signal })
}

/** The caller becomes the group's admin. */
export function createGroup(body: GroupCreate, signal?: AbortSignal) {
  return messagesApi.post<Conversation>('/v1/conversations', body, { signal })
}

/** Idempotent: returns the existing direct conversation with `userId` if there is one. */
export function getOrCreateDirect(userId: string, signal?: AbortSignal) {
  return messagesApi.post<Conversation>('/v1/conversations/direct', { user_id: userId } satisfies DirectCreate, { signal })
}

export function listMessages(conversationId: string, params: ListMessagesParams = {}, signal?: AbortSignal) {
  return messagesApi.get<MessagePage>(`/v1/conversations/${encodePathSegment(conversationId)}/messages`, {
    query: { limit: params.limit, after_seq: params.after_seq, before_seq: params.before_seq },
    signal,
  })
}

/** Idempotent on `client_msg_id` (201 when created, 200 when it already existed), so retrying is safe. */
export function sendMessage(conversationId: string, body: MessageCreate, signal?: AbortSignal) {
  return messagesApi.post<Message>(`/v1/conversations/${encodePathSegment(conversationId)}/messages`, body, { signal })
}

/** The server only moves the read position forward. */
export function markRead(conversationId: string, seq: number, signal?: AbortSignal) {
  return messagesApi.put<ReadPosition>(
    `/v1/conversations/${encodePathSegment(conversationId)}/read`,
    { seq } satisfies ReadUpdate,
    { signal },
  )
}

/** Only admins may; the caller stays admin. */
export function promoteToAdmin(conversationId: string, userId: string, signal?: AbortSignal) {
  return messagesApi.patch<Member>(
    `/v1/conversations/${encodePathSegment(conversationId)}/members/${encodePathSegment(userId)}`,
    { role: 'admin' } satisfies MemberRoleUpdate,
    { signal },
  )
}

/** Yourself: leave (409 for the last admin while others remain; the last member leaving deletes the group). Someone else: admins only, plain members only. */
export function removeMember(conversationId: string, userId: string, signal?: AbortSignal) {
  return messagesApi.delete(
    `/v1/conversations/${encodePathSegment(conversationId)}/members/${encodePathSegment(userId)}`,
    { signal },
  )
}

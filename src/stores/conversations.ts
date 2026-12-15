import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import * as messageService from '@/services/messageService'
import { useUserStore } from '@/stores/users'
import type {
  Conversation as ApiConversation,
  ConversationSummary,
  MemberRole,
  Message,
  MessagePreviewDto,
} from '@/types/api'
import type { ConversationMember, ConversationListItem, MemberListEntry } from '@/types/chat'
import { ApiError } from '@/utils/http'

const PAGE_SIZE = 30
const MEMBER_PREVIEW_SIZE = 4

function withoutDownloadUrls(message: Message): MessagePreviewDto {
  return {
    ...message,
    attachments: message.attachments.map(({ url: _url, ...attachmentWithoutUrl }) => attachmentWithoutUrl),
  }
}

function attachmentPreviewText(message: MessagePreviewDto): string {
  const { attachments } = message
  if (message.kind === 'image') return attachments.length === 1 ? 'Photo' : `${attachments.length} photos`
  const [first] = attachments
  if (!first) return ''
  return attachments.length === 1 ? first.file_name : `${first.file_name} +${attachments.length - 1}`
}

function previewTextOf(message: MessagePreviewDto): string {
  if (message.deleted_at) return 'Message deleted'
  return message.body || attachmentPreviewText(message)
}

function summaryFromDetails(conversation: ApiConversation, currentUserId: string | undefined): ConversationSummary {
  return {
    id: conversation.id,
    type: conversation.type,
    title: conversation.title,
    last_message: null,
    last_seq: conversation.last_seq,
    unread_count: 0,
    updated_at: conversation.updated_at,
    last_read_seq: conversation.last_seq,
    member_count: conversation.members.length,
    member_preview_ids: conversation.members
      .map((member) => member.user_id)
      .filter((id) => id !== currentUserId)
      .slice(0, MEMBER_PREVIEW_SIZE),
    recipient_id: conversation.recipient_id,
    recipient_deleted: conversation.recipient_deleted,
  }
}

function userIdsIn(conversation: ApiConversation): string[] {
  const memberIds = conversation.members.map((member) => member.user_id)
  return conversation.recipient_id ? [...memberIds, conversation.recipient_id] : memberIds
}

export const useConversationStore = defineStore('conversations', () => {
  const users = useUserStore()

  const summariesById = ref<Record<string, ConversationSummary>>({})
  const detailsById = ref<Record<string, ApiConversation>>({})
  const nextCursor = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const firstPageLoaded = ref(false)
  let latestListFetchId = 0

  function toConversationListItem(summary: ConversationSummary): ConversationListItem {
    const currentUserId = users.currentUser?.id
    const detail = detailsById.value[summary.id]
    // A deleted peer is no longer a member, so a direct chat is named after its recipient.
    const otherMemberIds = summary.recipient_id
      ? [summary.recipient_id]
      : detail
        ? detail.members.map((member) => member.user_id).filter((id) => id !== currentUserId)
        : summary.member_preview_ids
    const members: ConversationMember[] = otherMemberIds.map((id) => ({ id, name: users.displayName(id) }))

    const fallbackName = summary.type === 'direct' ? (members[0]?.name ?? 'Direct message') : 'Group'
    const last = summary.last_message

    return {
      id: summary.id,
      type: summary.type,
      name: summary.title || fallbackName,
      members,
      lastMessage: last
        ? {
            text: previewTextOf(last),
            sentAt: last.created_at,
            senderName: users.shortName(last.sender_id),
            fromMe: last.sender_id === currentUserId,
          }
        : undefined,
      unreadCount: summary.unread_count,
      activeMemberCount: detail ? detail.members.length : summary.member_count,
      // Either may be the newer one, and a deletion is never undone.
      recipientDeleted: summary.recipient_deleted || !!detail?.recipient_deleted,
    }
  }

  const conversationsByRecentActivity = computed(() =>
    Object.values(summariesById.value)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(toConversationListItem),
  )

  function getById(id: string): ConversationListItem | undefined {
    const summary = summariesById.value[id]
    if (summary) return toConversationListItem(summary)
    const detail = detailsById.value[id]
    return detail ? toConversationListItem(summaryFromDetails(detail, users.currentUser?.id)) : undefined
  }

  function dropDetailsWithOutdatedMembers(items: ConversationSummary[]): void {
    for (const summary of items) {
      const detail = detailsById.value[summary.id]
      if (detail && detail.members.length !== summary.member_count) delete detailsById.value[summary.id]
    }
  }

  function noteDeletedRecipient(conversation: ApiConversation | ConversationSummary): void {
    if (conversation.recipient_deleted && conversation.recipient_id) users.markDeleted(conversation.recipient_id)
  }

  function markRecipientDeleted(conversationId: string): void {
    for (const conversation of [summariesById.value[conversationId], detailsById.value[conversationId]]) {
      if (!conversation) continue
      conversation.recipient_deleted = true
      noteDeletedRecipient(conversation)
    }
  }

  // Failures are ignored: the list falls back to placeholder names.
  async function loadUsersShownIn(items: ConversationSummary[]): Promise<void> {
    const userIds = new Set<string>()
    for (const summary of items) {
      noteDeletedRecipient(summary)
      if (summary.recipient_id) userIds.add(summary.recipient_id)
      if (summary.last_message) userIds.add(summary.last_message.sender_id)
      for (const id of summary.member_preview_ids) userIds.add(id)
    }
    await users.ensureUsers(userIds).catch(() => {})
  }

  async function fetchAndStoreDetails(id: string): Promise<ApiConversation> {
    const conversation = await messageService.getConversation(id)
    detailsById.value[id] = conversation
    noteDeletedRecipient(conversation)
    return conversation
  }

  async function fetchFirstPage(): Promise<void> {
    const thisFetchId = ++latestListFetchId
    loading.value = true
    error.value = null
    try {
      const page = await messageService.listConversations({ limit: PAGE_SIZE })
      const items = page.items
      if (thisFetchId !== latestListFetchId) return
      summariesById.value = Object.fromEntries(items.map((summary) => [summary.id, summary]))
      nextCursor.value = page.next_cursor
      firstPageLoaded.value = true
      dropDetailsWithOutdatedMembers(items)
      await loadUsersShownIn(items)
    } catch (e) {
      if (thisFetchId === latestListFetchId) error.value = ApiError.from(e)
    } finally {
      if (thisFetchId === latestListFetchId) loading.value = false
    }
  }

  function loadFirstPageIfNeeded(): Promise<void> {
    if (firstPageLoaded.value || loading.value) return Promise.resolve()
    return fetchFirstPage()
  }

  async function fetchNextPage(): Promise<void> {
    if (!nextCursor.value || loading.value) return
    const thisFetchId = latestListFetchId
    loading.value = true
    error.value = null
    try {
      const page = await messageService.listConversations({ limit: PAGE_SIZE, cursor: nextCursor.value })
      const items = page.items
      if (thisFetchId !== latestListFetchId) return
      for (const summary of items) summariesById.value[summary.id] = summary
      nextCursor.value = page.next_cursor
      dropDetailsWithOutdatedMembers(items)
      await loadUsersShownIn(items)
    } catch (e) {
      if (thisFetchId === latestListFetchId) error.value = ApiError.from(e)
    } finally {
      if (thisFetchId === latestListFetchId) loading.value = false
    }
  }

  async function fetchConversationWithMembers(id: string): Promise<ApiConversation> {
    const conversation = await fetchAndStoreDetails(id)
    await users.ensureUsers(userIdsIn(conversation)).catch(() => {})
    return conversation
  }

  function memberListOf(conversationId: string): MemberListEntry[] | undefined {
    const detail = detailsById.value[conversationId]
    if (!detail) return undefined
    const currentUserId = users.currentUser?.id
    return detail.members
      .map((member) => ({
        id: member.user_id,
        name: users.displayName(member.user_id),
        role: member.role,
        isCurrentUser: member.user_id === currentUserId,
      }))
      .sort(
        (a, b) =>
          Number(b.role === 'admin') - Number(a.role === 'admin') ||
          Number(b.isCurrentUser) - Number(a.isCurrentUser) ||
          a.name.localeCompare(b.name),
      )
  }

  function currentUserRoleIn(conversationId: string): MemberRole | undefined {
    return detailsById.value[conversationId]?.members.find((member) => member.user_id === users.currentUser?.id)?.role
  }

  function whyCurrentUserCannotLeave(conversationId: string): string | null {
    const members = detailsById.value[conversationId]?.members ?? []
    const others = members.filter((member) => member.user_id !== users.currentUser?.id)
    const isOnlyAdmin = currentUserRoleIn(conversationId) === 'admin' && !others.some((member) => member.role === 'admin')
    return isOnlyAdmin && others.length ? 'Make another member admin before you leave.' : null
  }

  async function refreshMembersAfterConflict(conversationId: string, error: unknown): Promise<void> {
    const { status } = ApiError.from(error)
    if (status === 403 || status === 404 || status === 409) {
      await fetchConversationWithMembers(conversationId).catch(() => {})
    }
  }

  async function promoteToAdmin(conversationId: string, userId: string): Promise<void> {
    try {
      const promoted = await messageService.promoteToAdmin(conversationId, userId)
      const stored = detailsById.value[conversationId]?.members.find((member) => member.user_id === userId)
      if (stored) stored.role = promoted.role
    } catch (e) {
      await refreshMembersAfterConflict(conversationId, e)
      throw ApiError.from(e)
    }
  }

  async function kickMember(conversationId: string, userId: string): Promise<void> {
    try {
      await messageService.removeMember(conversationId, userId)
    } catch (e) {
      await refreshMembersAfterConflict(conversationId, e)
      throw ApiError.from(e)
    }
    const detail = detailsById.value[conversationId]
    if (detail) detail.members = detail.members.filter((member) => member.user_id !== userId)
    const summary = summariesById.value[conversationId]
    if (summary) {
      summary.member_count = Math.max(summary.member_count - 1, 1)
      summary.member_preview_ids = summary.member_preview_ids.filter((id) => id !== userId)
    }
  }

  async function addMembers(conversationId: string, userIds: string[]): Promise<void> {
    try {
      await messageService.addMembers(conversationId, userIds)
    } catch (e) {
      await refreshMembersAfterConflict(conversationId, e)
      throw ApiError.from(e)
    }
    const conversation = await fetchConversationWithMembers(conversationId).catch(() => {
      delete detailsById.value[conversationId]
    })
    const summary = summariesById.value[conversationId]
    if (conversation && summary) {
      const { member_count, member_preview_ids } = summaryFromDetails(conversation, users.currentUser?.id)
      Object.assign(summary, { member_count, member_preview_ids })
    }
  }

  async function leaveGroup(conversationId: string): Promise<void> {
    try {
      await messageService.leaveConversation(conversationId, users.currentUser!.id)
    } catch (e) {
      await refreshMembersAfterConflict(conversationId, e)
      throw ApiError.from(e)
    }
    delete summariesById.value[conversationId]
    delete detailsById.value[conversationId]
  }

  function storeCreatedConversation(conversation: ApiConversation) {
    detailsById.value[conversation.id] = conversation
    summariesById.value[conversation.id] ??= summaryFromDetails(conversation, users.currentUser?.id)
    noteDeletedRecipient(conversation)
  }

  async function openDirect(userId: string): Promise<ApiConversation> {
    const conversation = await messageService.getOrCreateDirectConversation(userId)
    storeCreatedConversation(conversation)
    await users.ensureUsers(userIdsIn(conversation)).catch(() => {})
    return conversation
  }

  async function createGroup(title: string, memberIds: string[]): Promise<ApiConversation> {
    const conversation = await messageService.createGroup({ title, member_ids: memberIds })
    storeCreatedConversation(conversation)
    await users.ensureUsers(userIdsIn(conversation)).catch(() => {})
    return conversation
  }

  async function markAsRead(id: string): Promise<void> {
    const summary = summariesById.value[id]
    if (!summary || summary.unread_count === 0 || summary.last_seq <= 0) return

    const previousUnread = summary.unread_count
    const previousReadSeq = summary.last_read_seq
    summary.unread_count = 0
    summary.last_read_seq = summary.last_seq
    try {
      await messageService.markRead(id, summary.last_seq)
    } catch {
      // Restore unless something else (e.g. a newer read) already changed it.
      if (summary.unread_count === 0) {
        summary.unread_count = previousUnread
        summary.last_read_seq = previousReadSeq
      }
    }
  }

  /** The user is no longer in this conversation (removed by an admin, or it was deleted). */
  function drop(id: string): void {
    delete summariesById.value[id]
    delete detailsById.value[id]
  }

  function applyMessage(message: Message): void {
    const summary = summariesById.value[message.conversation_id]
    if (!summary || message.seq < summary.last_seq) return
    summary.last_message = withoutDownloadUrls(message)
    summary.last_seq = message.seq
    // The server marks the sender's own message as read.
    if (message.sender_id === users.currentUser?.id) summary.last_read_seq = Math.max(summary.last_read_seq, message.seq)
    if (message.created_at > summary.updated_at) summary.updated_at = message.created_at
  }

  return {
    summariesById,
    detailsById,
    nextCursor,
    loading,
    firstPageLoaded,
    error,
    conversationsByRecentActivity,
    getById,
    fetchFirstPage,
    loadFirstPageIfNeeded,
    fetchNextPage,
    fetchConversationWithMembers,
    memberListOf,
    currentUserRoleIn,
    whyCurrentUserCannotLeave,
    promoteToAdmin,
    kickMember,
    addMembers,
    leaveGroup,
    openDirect,
    createGroup,
    markAsRead,
    markRecipientDeleted,
    drop,
    applyMessage,
  }
})

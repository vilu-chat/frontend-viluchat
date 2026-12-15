import { ref } from 'vue'
import { defineStore } from 'pinia'
import { uploadFile } from '@/services/fileUpload'
import * as messageService from '@/services/messageService'
import { useConversationStore } from '@/stores/conversations'
import { useUserStore } from '@/stores/users'
import type { Attachment, AttachmentCreate, Message, MessageCreate } from '@/types/api'
import type { ConversationMessages, OutgoingAttachment, OutgoingMessage } from '@/types/chat'
import { isInlineImage, normalizeContentType } from '@/utils/attachmentRules'
import { ApiError } from '@/utils/http'

const PAGE_SIZE = 50
const DOWNLOAD_URL_LIFETIME_MS = 10 * 60_000
const DOWNLOAD_URL_REFRESH_MARGIN_MS = 60_000

function toOutgoingAttachment(file: File): OutgoingAttachment {
  const showsInline = isInlineImage(normalizeContentType(file.type))
  return {
    localId: crypto.randomUUID(),
    file,
    previewObjectUrl: showsInline ? URL.createObjectURL(file) : null,
    uploadedFraction: 0,
    status: 'uploading',
    uploaded: null,
    error: null,
  }
}

function revokePreviewUrls(outgoing: OutgoingMessage): void {
  for (const attachment of outgoing.attachments) {
    if (attachment.previewObjectUrl) URL.revokeObjectURL(attachment.previewObjectUrl)
  }
}

function emptyState(): ConversationMessages {
  return { confirmedMessages: [], outgoingMessages: [], hasMoreOlder: false, loading: false, loaded: false, error: null }
}

export const useMessageStore = defineStore('messages', () => {
  const conversations = useConversationStore()
  const users = useUserStore()
  const stateByConversationId = ref<Record<string, ConversationMessages>>({})
  const drafts = ref<Record<string, string>>({})
  // Deliberately not reactive.
  const urlReceivedAt = new Map<string, number>()

  function rememberUrlsOf(messages: Message[]): void {
    const now = Date.now()
    for (const message of messages) {
      for (const attachment of message.attachments) urlReceivedAt.set(attachment.id, now)
    }
  }

  function isUrlAboutToExpire(attachmentId: string): boolean {
    const receivedAt = urlReceivedAt.get(attachmentId)
    if (receivedAt === undefined) return true
    return Date.now() - receivedAt > DOWNLOAD_URL_LIFETIME_MS - DOWNLOAD_URL_REFRESH_MARGIN_MS
  }

  function setDraft(conversationId: string, text: string): void {
    if (text) drafts.value[conversationId] = text
    else delete drafts.value[conversationId]
  }

  function getOrCreateState(conversationId: string): ConversationMessages {
    if (!stateByConversationId.value[conversationId]) stateByConversationId.value[conversationId] = emptyState()
    return stateByConversationId.value[conversationId]
  }

  function findState(conversationId: string): ConversationMessages | undefined {
    return stateByConversationId.value[conversationId]
  }

  function mergeMessages(conversationId: string, incoming: Message[]): void {
    if (!incoming.length) return
    const state = getOrCreateState(conversationId)
    rememberUrlsOf(incoming)
    const merged = new Map(state.confirmedMessages.map((message) => [message.id, message]))
    for (const message of incoming) merged.set(message.id, message)
    state.confirmedMessages = [...merged.values()].sort((a, b) => a.seq - b.seq)

    const confirmed = new Set(incoming.map((message) => message.client_msg_id))
    for (const outgoing of state.outgoingMessages) {
      if (confirmed.has(outgoing.client_msg_id)) revokePreviewUrls(outgoing)
    }
    state.outgoingMessages = state.outgoingMessages.filter((o) => !confirmed.has(o.client_msg_id))

    conversations.applyMessage(state.confirmedMessages[state.confirmedMessages.length - 1]!)
    users.ensureUsers(incoming.map((message) => message.sender_id)).catch(() => {})
  }

  /** A message pushed by the server. Safe to call twice and for our own messages: merged by `id` and `client_msg_id`. */
  function receive(message: Message): void {
    mergeMessages(message.conversation_id, [message])
  }

  async function runWithLoadingState(conversationId: string, fn: (state: ConversationMessages) => Promise<void>) {
    const state = getOrCreateState(conversationId)
    if (state.loading) return
    state.loading = true
    state.error = null
    try {
      await fn(state)
    } catch (e) {
      state.error = ApiError.from(e)
    } finally {
      state.loading = false
    }
  }

  function loadLatest(conversationId: string): Promise<void> {
    return runWithLoadingState(conversationId, async (state) => {
      const page = await messageService.listMessages(conversationId, { limit: PAGE_SIZE })
      mergeMessages(conversationId, page.items)
      state.hasMoreOlder = page.has_more
      state.loaded = true
    })
  }

  async function loadOlder(conversationId: string): Promise<void> {
    const state = getOrCreateState(conversationId)
    const oldest = state.confirmedMessages[0]
    if (!oldest) return loadLatest(conversationId)
    if (!state.hasMoreOlder) return

    return runWithLoadingState(conversationId, async () => {
      const page = await messageService.listMessages(conversationId, { before_seq: oldest.seq, limit: PAGE_SIZE })
      mergeMessages(conversationId, page.items)
      state.hasMoreOlder = page.has_more
    })
  }

  async function loadMissedMessages(conversationId: string): Promise<void> {
    const state = getOrCreateState(conversationId)
    if (!state.confirmedMessages.length) return loadLatest(conversationId)

    return runWithLoadingState(conversationId, async () => {
      let afterSeq = state.confirmedMessages[state.confirmedMessages.length - 1]!.seq
      for (;;) {
        const page = await messageService.listMessages(conversationId, { after_seq: afterSeq, limit: PAGE_SIZE })
        mergeMessages(conversationId, page.items)
        const newest = page.items.reduce((max, message) => Math.max(max, message.seq), afterSeq)
        if (!page.has_more || newest <= afterSeq) break
        afterSeq = newest
      }
    })
  }

  async function uploadPendingFiles(conversationId: string, attachments: OutgoingAttachment[]): Promise<void> {
    const toUpload = attachments.filter((attachment) => attachment.status !== 'uploaded')
    await Promise.all(
      toUpload.map(async (attachment) => {
        attachment.status = 'uploading'
        attachment.error = null
        attachment.uploadedFraction = 0
        try {
          attachment.uploaded = await uploadFile(conversationId, attachment.file, (fraction) => {
            attachment.uploadedFraction = fraction
          })
          attachment.status = 'uploaded'
        } catch (e) {
          attachment.status = 'failed'
          attachment.error = ApiError.from(e)
        }
      }),
    )
  }

  function buildPayload(outgoing: OutgoingMessage): MessageCreate {
    const uploaded = outgoing.attachments.map((attachment) => attachment.uploaded as AttachmentCreate)
    return {
      client_msg_id: outgoing.client_msg_id,
      body: outgoing.body || undefined,
      attachments: uploaded.length ? uploaded : undefined,
    }
  }

  // The peer can delete their account while the chat is open; a refused request is how we find out.
  function noteIfRecipientDeleted(conversationId: string, error: ApiError | null): void {
    if (error?.errorCode === 'recipient_deleted') conversations.markRecipientDeleted(conversationId)
  }

  async function deliver(conversationId: string, clientMsgId: string): Promise<Message | null> {
    const findOutgoing = () => getOrCreateState(conversationId).outgoingMessages.find((outgoingMessage) => outgoingMessage.client_msg_id === clientMsgId)
    const outgoing = findOutgoing()
    if (!outgoing) return null

    outgoing.error = null
    if (!outgoing.payload) {
      outgoing.status = 'uploading-files'
      await uploadPendingFiles(conversationId, outgoing.attachments)
      const firstFailedFile = outgoing.attachments.find((attachment) => attachment.status === 'failed')
      if (firstFailedFile) {
        outgoing.status = 'failed'
        outgoing.error = firstFailedFile.error
        noteIfRecipientDeleted(conversationId, outgoing.error)
        return null
      }
      outgoing.payload = buildPayload(outgoing)
    }

    outgoing.status = 'sending-message'
    try {
      const message = await messageService.sendMessage(conversationId, outgoing.payload)
      mergeMessages(conversationId, [message])
      return message
    } catch (e) {
      const current = findOutgoing()
      if (current) {
        current.status = 'failed'
        current.error = ApiError.from(e)
      }
      noteIfRecipientDeleted(conversationId, ApiError.from(e))
      return null
    }
  }

  function send(conversationId: string, body: string, files: File[] = []): Promise<Message | null> {
    const state = getOrCreateState(conversationId)
    const clientMsgId = crypto.randomUUID()
    state.outgoingMessages.push({
      client_msg_id: clientMsgId,
      conversation_id: conversationId,
      body,
      created_at: new Date().toISOString(),
      status: files.length ? 'uploading-files' : 'sending-message',
      error: null,
      attachments: files.map(toOutgoingAttachment),
      payload: null,
    })
    return deliver(conversationId, clientMsgId)
  }

  async function retry(conversationId: string, clientMsgId: string): Promise<Message | null> {
    const outgoing = findState(conversationId)?.outgoingMessages.find((outgoingMessage) => outgoingMessage.client_msg_id === clientMsgId)
    if (outgoing?.status !== 'failed') return null
    return deliver(conversationId, clientMsgId)
  }

  function discard(conversationId: string, clientMsgId: string): void {
    const state = getOrCreateState(conversationId)
    for (const outgoing of state.outgoingMessages) {
      if (outgoing.client_msg_id === clientMsgId) revokePreviewUrls(outgoing)
    }
    state.outgoingMessages = state.outgoingMessages.filter((outgoingMessage) => outgoingMessage.client_msg_id !== clientMsgId)
  }

  function forget(conversationId: string): void {
    for (const outgoing of stateByConversationId.value[conversationId]?.outgoingMessages ?? []) revokePreviewUrls(outgoing)
    delete stateByConversationId.value[conversationId]
    delete drafts.value[conversationId]
  }

  function findMessageOfAttachment(conversationId: string, attachmentId: string): Message | undefined {
    return findState(conversationId)?.confirmedMessages.find((message) => message.attachments.some((attachment) => attachment.id === attachmentId))
  }

  function replaceAttachment(conversationId: string, attachment: Attachment): void {
    urlReceivedAt.set(attachment.id, Date.now())
    const message = findMessageOfAttachment(conversationId, attachment.id)
    if (!message) return
    message.attachments = message.attachments.map((existing) => (existing.id === attachment.id ? attachment : existing))
  }

  // Mirrors the server: a message left without text and files is deleted.
  function removeAttachment(conversationId: string, attachmentId: string): void {
    const message = findMessageOfAttachment(conversationId, attachmentId)
    if (!message) return
    message.attachments = message.attachments.filter((attachment) => attachment.id !== attachmentId)
    urlReceivedAt.delete(attachmentId)
    const hasNothingLeft = !message.body?.trim() && message.attachments.length === 0
    if (hasNothingLeft) {
      message.body = null
      message.deleted_at = new Date().toISOString()
    }
  }

  return {
    stateByConversationId,
    drafts,
    setDraft,
    findState,
    getOrCreateState,
    loadLatest,
    loadOlder,
    loadMissedMessages,
    receive,
    send,
    retry,
    discard,
    forget,
    replaceAttachment,
    removeAttachment,
    isUrlAboutToExpire,
  }
})

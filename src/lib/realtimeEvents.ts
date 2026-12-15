import { useConversationStore } from '@/stores/conversations'
import { useMessageStore } from '@/stores/messages'
import { useRelationStore } from '@/stores/relations'
import { useUserStore } from '@/stores/users'
import type { Message } from '@/types/api'

/** What the UI is showing right now. Supplied by the layout, which knows the route. */
export interface UiContext {
  openConversationId: () => string | undefined
  /** Called when the open conversation no longer exists for this user. */
  leftConversation: (conversationId: string) => void
}

// Payloads of the events that matter here. See frontend-realtime-guide.md. Every field is read defensively: a
// malformed event must never break the app, because a REST refetch is always the fallback.
interface MessageCreated { message: Message }
interface ConversationCreated { conversation_id: string }
interface MemberChanged { conversation_id: string; user_id?: string }
interface AttachmentDeleted { attachment_id: string; conversation_id: string; message_deleted?: boolean }

const isVisible = () => document.visibilityState === 'visible'

function ignoreErrors(promise: Promise<unknown> | undefined): void {
  promise?.catch(() => {})
}

async function onMessageCreated(data: MessageCreated, ui: UiContext): Promise<void> {
  const { message } = data
  if (!message?.conversation_id || typeof message.seq !== 'number') return
  const conversations = useConversationStore()
  const messages = useMessageStore()
  const me = useUserStore().currentUser?.id
  const conversationId = message.conversation_id

  const summary = conversations.summariesById[conversationId]
  if (!summary) {
    // A conversation we have not listed yet. The list comes with the right unread count from the server.
    await conversations.fetchFirstPage()
  } else {
    // Counted once: a message the list or a catch-up already contains has seq <= last_seq.
    const isNew = message.seq > summary.last_seq
    const state = messages.findState(conversationId)
    const lastLoadedSeq = state?.confirmedMessages.at(-1)?.seq

    if (!state?.loaded || lastLoadedSeq === undefined) {
      conversations.applyMessage(message) // only the list preview; the messages load when the chat is opened
    } else if (message.attachments?.length || message.seq > lastLoadedSeq + 1) {
      // Events carry no download URLs, and a gap means we missed something: ask the server, which has both.
      await messages.loadMissedMessages(conversationId)
    } else {
      messages.receive(message)
    }
    if (isNew && message.sender_id !== me) {
      const current = conversations.summariesById[conversationId]
      if (current) current.unread_count += 1
    }
  }

  if (ui.openConversationId() === conversationId && isVisible()) await conversations.markAsRead(conversationId)
}

function refreshMembers(conversationId: string): void {
  const conversations = useConversationStore()
  if (conversations.detailsById[conversationId]) ignoreErrors(conversations.fetchConversationWithMembers(conversationId))
}

/** Applies one event to the stores. Unknown types are ignored. Never throws. */
export async function applyEvent(type: string, data: unknown, ui: UiContext): Promise<void> {
  const conversations = useConversationStore()
  const messages = useMessageStore()
  const relations = useRelationStore()
  const me = useUserStore().currentUser?.id
  try {
    switch (type) {
      case 'message.created':
        await onMessageCreated(data as MessageCreated, ui)
        break
      case 'conversation.created': {
        const { conversation_id } = data as ConversationCreated
        if (conversation_id) ignoreErrors(conversations.fetchConversationWithMembers(conversation_id))
        await conversations.fetchFirstPage()
        break
      }
      case 'conversation.member_added': {
        const { conversation_id } = data as MemberChanged
        refreshMembers(conversation_id)
        await conversations.fetchFirstPage() // the member count and preview live in the list
        break
      }
      case 'conversation.member_role_changed':
        refreshMembers((data as MemberChanged).conversation_id)
        break
      case 'conversation.member_removed': {
        const { conversation_id, user_id } = data as MemberChanged
        if (user_id === me) {
          conversations.drop(conversation_id)
          messages.forget(conversation_id)
          if (ui.openConversationId() === conversation_id) ui.leftConversation(conversation_id)
        } else {
          refreshMembers(conversation_id)
          await conversations.fetchFirstPage()
        }
        break
      }
      case 'attachment.deleted': {
        const { attachment_id, conversation_id, message_deleted } = data as AttachmentDeleted
        messages.removeAttachment(conversation_id, attachment_id)
        if (message_deleted) await conversations.fetchFirstPage() // the list preview may show the deleted file
        break
      }
      case 'relation.requested':
      case 'relation.accepted':
        // The Friends tab badge counts incoming requests, so refreshing them is what raises it.
        await relations.fetchAll()
        break
      default:
        break // new event types may appear without a new app version
    }
  } catch (e) {
    console.warn('Could not apply realtime event', type, e)
  }
}

/** Re-reads what the socket may have missed. Run after every connect, because the socket is not durable. */
export async function catchUp(): Promise<void> {
  const conversations = useConversationStore()
  const messages = useMessageStore()
  const relations = useRelationStore()
  await Promise.allSettled([
    conversations.fetchFirstPage(),
    relations.fetchAll(),
    ...Object.entries(messages.stateByConversationId)
      .filter(([, state]) => state.loaded)
      .map(([id]) => messages.loadMissedMessages(id)),
  ])
}

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Folder, Users } from '@lucide/vue'
import { useConversationPanel } from '@/composables/useConversationPanel'
import { useConversationStore } from '@/stores/conversations'
import { useMessageStore } from '@/stores/messages'
import GroupAvatar from '@/components/shared/GroupAvatar.vue'
import UserAvatar from '@/components/shared/UserAvatar.vue'
import MessageComposer from '@/components/chat/MessageComposer.vue'
import MessageList from '@/components/chat/MessageList.vue'
import SidebarOpenButton from '@/components/sidebar/SidebarOpenButton.vue'
import FriendsView from '@/views/FriendsView.vue'

const props = defineProps<{ id?: string }>()

const RECIPIENT_DELETED_NOTICE = 'This user has deleted their account. You can still read messages and download files.'

const conversationStore = useConversationStore()
const messageStore = useMessageStore()
const panel = useConversationPanel()
const conversation = computed(() => (props.id ? conversationStore.getById(props.id) : undefined))
const fetching = ref(false)

// Opened via URL before (or outside) the list's first page: load it directly.
watch(
  () => props.id,
  async (id) => {
    if (!id) return
    const cachedConversation = conversationStore.getById(id)
    if (cachedConversation) {
      // Group members can change and a direct chat's peer can delete their account: refresh in the background.
      conversationStore.fetchConversationWithMembers(id).catch(() => {})
      return
    }
    fetching.value = true
    try {
      await conversationStore.fetchConversationWithMembers(id)
    } catch {
      // Falls through to "Conversation not found".
    } finally {
      if (props.id === id) fetching.value = false
    }
  },
  { immediate: true },
)

watch(
  () => conversation.value?.id,
  (id) => {
    if (id && !messageStore.findState(id)?.loaded) messageStore.loadLatest(id)
  },
  { immediate: true },
)

// Captured once per opening, before marking as read clears the unread count, so the
// "New messages" line stays put while the chat is open.
const firstUnreadSeq = ref<number | null>(null)
let firstUnreadSeqCapturedFor: string | null = null

watch(
  () => props.id,
  () => {
    firstUnreadSeq.value = null
    firstUnreadSeqCapturedFor = null
  },
)

// Must be declared after the reset above, so the reset runs first when the id changes.
watch(
  () => [props.id, conversation.value?.unreadCount] as const,
  ([id, unreadCount]) => {
    if (!id || unreadCount === undefined) return
    if (firstUnreadSeqCapturedFor !== id) {
      firstUnreadSeqCapturedFor = id
      const lastReadSeq = conversationStore.summariesById[id]?.last_read_seq
      firstUnreadSeq.value = unreadCount && lastReadSeq !== undefined ? lastReadSeq + 1 : null
    }
    if (unreadCount) conversationStore.markAsRead(id)
  },
  { immediate: true },
)

const draft = computed({
  get: () => (props.id ? (messageStore.drafts[props.id] ?? '') : ''),
  set: (text: string) => {
    if (props.id) messageStore.setDraft(props.id, text)
  },
})

/** "4 members · Emma, Oskar, Sara and you"; only the count until the full member list is loaded. */
const groupSubtitle = computed(() => {
  const group = conversation.value
  if (group?.type !== 'group') return null
  const memberCountText = `${group.activeMemberCount} ${group.activeMemberCount === 1 ? 'member' : 'members'}`
  if (!conversationStore.detailsById[group.id]) return memberCountText
  const firstNames = group.members.map((member) => member.name.split(' ')[0])
  return `${memberCountText} · ${firstNames.length ? `${firstNames.join(', ')} and you` : 'Just you'}`
})

const headerToggleClass = (active: boolean) =>
  `flex size-9 items-center justify-center rounded-full transition hover:scale-110 ${
    active ? 'bg-base-content/10 text-base-content hover:bg-base-content/20' : 'text-base-content/60 hover:bg-hover hover:text-base-content'
  }`

function sendMessage(body: string, files: File[]) {
  if (props.id) messageStore.send(props.id, body, files)
}
</script>

<template>
  <FriendsView v-if="!id" />

  <div v-else-if="conversation" class="flex min-h-0 flex-1 flex-col bg-chat">
    <header class="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 [--avatar-ring:var(--color-chat)] sm:gap-3 sm:px-4">
      <SidebarOpenButton />
      <GroupAvatar
        v-if="conversation.type === 'group'"
        :other-members="conversation.members"
        :other-member-count="conversation.activeMemberCount - 1"
      />
      <UserAvatar v-else :name="conversation.name" :online="conversation.members[0]?.online" />
      <div class="min-w-0">
        <h1 class="truncate font-semibold leading-tight">{{ conversation.name }}</h1>
        <p v-if="groupSubtitle" class="truncate text-xs text-base-content/50">{{ groupSubtitle }}</p>
      </div>
      <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <button
          v-if="conversation.type === 'group'"
          type="button"
          :class="headerToggleClass(panel.activeTab.value === 'members')"
          :aria-pressed="panel.activeTab.value === 'members'"
          aria-label="Members"
          title="Members"
          @click="panel.toggle('members')"
        >
          <Users class="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="headerToggleClass(panel.activeTab.value === 'files')"
          :aria-pressed="panel.activeTab.value === 'files'"
          aria-label="Files"
          title="Files"
          @click="panel.toggle('files')"
        >
          <Folder class="size-5" aria-hidden="true" />
        </button>
      </div>
    </header>

    <MessageList :key="id" :conversation-id="id" :first-unread-seq="firstUnreadSeq" />
    <MessageComposer
      :key="id"
      v-model="draft"
      :placeholder="`Message ${conversation.name}`"
      :disabled-reason="conversation.recipientDeleted ? RECIPIENT_DELETED_NOTICE : null"
      @send="sendMessage"
    />
  </div>

  <div v-else class="relative flex flex-1 items-center justify-center text-base-content/50">
    <SidebarOpenButton class="!absolute top-2 left-2" />
    <template v-if="fetching || conversationStore.loading">Loading…</template>
    <template v-else>Conversation not found</template>
  </div>
</template>

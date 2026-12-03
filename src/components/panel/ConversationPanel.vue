<script setup lang="ts">
import { computed, watch } from 'vue'
import { X } from '@lucide/vue'
import { useConversationPanel } from '@/composables/useConversationPanel'
import { useConversationStore } from '@/stores/conversations'
import { useMessageStore } from '@/stores/messages'
import FilesTab from '@/components/panel/FilesTab.vue'
import MembersTab from '@/components/panel/MembersTab.vue'

const props = defineProps<{ id?: string }>()

const conversationStore = useConversationStore()
const messageStore = useMessageStore()
const panel = useConversationPanel()

const memberCount = computed(() => (props.id ? conversationStore.getById(props.id)?.activeMemberCount : undefined))

const fileCount = computed(() =>
  props.id
    ? (messageStore.findState(props.id)?.confirmedMessages ?? []).reduce((count, message) => count + message.attachments.length, 0)
    : 0,
)

watch(
  () => props.id,
  (id) => {
    if (id && !conversationStore.detailsById[id]) conversationStore.fetchConversationWithMembers(id).catch(() => {})
  },
  { immediate: true },
)

const tabClass = (active: boolean) =>
  `flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
    active ? 'bg-base-content/20 text-base-content' : 'text-base-content/60 hover:text-base-content'
  }`
</script>

<template>
  <template v-if="id">
    <div class="flex items-center gap-2 p-3">
      <div class="flex flex-1 gap-1 rounded-lg bg-base-content/10 p-1" role="tablist">
        <button type="button" role="tab" :aria-selected="panel.activeTab.value === 'files'" :class="tabClass(panel.activeTab.value === 'files')" @click="panel.show('files')">
          Files
          <span v-if="fileCount" class="text-xs text-base-content/60">{{ fileCount }}</span>
        </button>
        <button type="button" role="tab" :aria-selected="panel.activeTab.value === 'members'" :class="tabClass(panel.activeTab.value === 'members')" @click="panel.show('members')">
          Members
          <span v-if="memberCount !== undefined" class="text-xs text-base-content/60">{{ memberCount }}</span>
        </button>
      </div>
      <button
        type="button"
        class="flex size-8 shrink-0 items-center justify-center rounded-full text-base-content/60 hover:bg-hover"
        aria-label="Close panel"
        @click="panel.close"
      >
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>

    <MembersTab v-if="panel.activeTab.value === 'members'" :conversation-id="id" />
    <FilesTab v-else :conversation-id="id" />
  </template>
</template>

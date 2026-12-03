<script setup lang="ts">
import { computed, watch } from 'vue'
import { X } from '@lucide/vue'
import { useConversationPanel } from '@/composables/useConversationPanel'
import { useConversationStore } from '@/stores/conversations'
import FilesTab from '@/components/panel/FilesTab.vue'
import MembersTab from '@/components/panel/MembersTab.vue'

const props = defineProps<{ id?: string }>()

const conversationStore = useConversationStore()
const panel = useConversationPanel()

const isDirect = computed(() => !!props.id && conversationStore.getById(props.id)?.type === 'direct')

watch(
  () => isDirect.value && panel.activeTab.value === 'members',
  (membersOpenInDirect) => {
    if (membersOpenInDirect) panel.close()
  },
  { immediate: true },
)

watch(
  () => props.id,
  (id) => {
    if (id && !conversationStore.detailsById[id]) conversationStore.fetchConversationWithMembers(id).catch(() => {})
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="id" class="relative flex min-h-0 flex-1 flex-col">
    <button
      type="button"
      class="absolute top-2.5 right-3 flex size-9 items-center justify-center rounded-full text-base-content/60 hover:bg-hover"
      aria-label="Close panel"
      @click="panel.close"
    >
      <X class="size-5" aria-hidden="true" />
    </button>

    <MembersTab v-if="panel.activeTab.value === 'members'" :conversation-id="id" />
    <FilesTab v-else :conversation-id="id" />
  </div>
</template>

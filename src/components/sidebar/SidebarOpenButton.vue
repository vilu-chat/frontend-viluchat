<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Menu } from '@lucide/vue'
import { useSidebar } from '@/composables/useSidebar'
import { useConversationStore } from '@/stores/conversations'
import { useRelationStore } from '@/stores/relations'

const sidebar = useSidebar()
const route = useRoute()
const conversations = useConversationStore()
const relations = useRelationStore()

const hasSomethingNew = computed(
  () =>
    relations.incoming.length > 0 ||
    conversations.conversationsByRecentActivity.some((c) => c.unreadCount > 0 && c.id !== route.params.id),
)
</script>

<template>
  <button
    v-if="!sidebar.isOpen.value"
    type="button"
    class="relative flex size-10 shrink-0 items-center justify-center rounded-lg text-base-content/60 transition-colors hover:bg-hover hover:text-base-content"
    :aria-label="hasSomethingNew ? 'Open sidebar (new activity)' : 'Open sidebar'"
    title="Open sidebar"
    @click="sidebar.open"
  >
    <Menu class="size-5" aria-hidden="true" />
    <span v-if="hasSomethingNew" class="absolute top-1 right-1 size-2.5 rounded-full bg-error" aria-hidden="true" />
  </button>
</template>

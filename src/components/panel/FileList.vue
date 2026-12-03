<script setup lang="ts">
import PanelFileRow from '@/components/panel/PanelFileRow.vue'
import type { Attachment } from '@/types/api'

defineProps<{
  conversationId: string
  attachments: Attachment[]
  loading?: boolean
  error?: string | null
  hasMore?: boolean
  emptyText: string
}>()

const emit = defineEmits<{ loadMore: [] }>()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-4">
    <p v-if="!attachments.length && !loading && !error" class="py-6 text-center text-sm text-base-content/50">{{ emptyText }}</p>

    <PanelFileRow v-for="attachment in attachments" :key="attachment.id" :conversation-id="conversationId" :attachment="attachment" />

    <p v-if="loading" class="py-2 text-center text-sm text-base-content/50">Loading…</p>
    <p v-if="error" class="py-2 text-center text-sm text-error" role="alert">{{ error }}</p>
    <button v-if="hasMore && !loading" type="button" class="ui-btn ui-btn-ghost w-full" @click="emit('loadMore')">Load more</button>
  </div>
</template>

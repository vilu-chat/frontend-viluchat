<script setup lang="ts">
import { computed } from 'vue'
import { Download } from '@lucide/vue'
import AttachmentActionsMenu from '@/components/chat/AttachmentActionsMenu.vue'
import { useAttachmentDownload } from '@/composables/useAttachmentDownload'
import { useUserStore } from '@/stores/users'
import type { Attachment } from '@/types/api'
import { fileTypeBadge } from '@/utils/fileTypeBadge'
import { formatBytes } from '@/utils/formatBytes'

const props = defineProps<{ conversationId: string; attachment: Attachment }>()

const users = useUserStore()
const { downloadFailed, downloadWithFreshUrl } = useAttachmentDownload(() => props.conversationId)

const badge = computed(() => fileTypeBadge(props.attachment.file_name))
const senderName = computed(() =>
  props.attachment.owner_id === users.currentUser?.id ? 'You' : users.displayName(props.attachment.owner_id),
)
const addedOn = computed(() =>
  new Date(props.attachment.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
)
</script>

<template>
  <div class="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-hover">
    <span
      class="flex size-10 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white"
      :class="badge.colorClass"
      aria-hidden="true"
    >
      {{ badge.label }}
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate font-semibold" :title="attachment.file_name">{{ attachment.file_name }}</p>
      <p v-if="downloadFailed" class="text-xs text-error" role="alert">Couldn't download. Try again.</p>
      <p v-else class="truncate text-sm text-base-content/50">
        {{ formatBytes(attachment.size_bytes) }} · {{ senderName }} · {{ addedOn }}
      </p>
    </div>
    <a
      :href="attachment.url"
      :download="attachment.file_name"
      class="flex size-7 shrink-0 items-center justify-center pointer-coarse:size-9 rounded-md text-base-content/60 transition-colors hover:bg-hover-strong hover:text-base-content"
      :aria-label="`Download ${attachment.file_name}`"
      title="Download"
      @click="downloadWithFreshUrl($event, attachment)"
    >
      <Download class="size-4" aria-hidden="true" />
    </a>
    <AttachmentActionsMenu :conversation-id="conversationId" :attachment="attachment" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Download, FileText, TriangleAlert } from '@lucide/vue'
import AttachmentActionsMenu from '@/components/chat/AttachmentActionsMenu.vue'
import { useAttachmentDownload } from '@/composables/useAttachmentDownload'
import type { MessageAttachmentView } from '@/types/chat'
import { formatBytes } from '@/utils/formatBytes'

const props = defineProps<{ conversationId: string; view: MessageAttachmentView; hideMenu?: boolean }>()

const { downloadFailed, downloadWithFreshUrl } = useAttachmentDownload(() => props.conversationId)

const isUploading = computed(() => props.view.uploadedFraction !== undefined && !props.view.confirmedAttachment && !props.view.failed)
</script>

<template>
  <div class="group/file flex w-full max-w-sm items-center gap-3 rounded-lg border border-border bg-base-content/5 px-3 py-2">
    <FileText class="size-8 shrink-0 text-base-content/60" aria-hidden="true" />

    <div class="min-w-0 flex-1">
      <p class="truncate text-sm font-semibold" :title="view.fileName">{{ view.fileName }}</p>
      <p v-if="view.failed" class="flex items-center gap-1 text-xs text-error">
        <TriangleAlert class="size-3" aria-hidden="true" /> Upload failed
      </p>
      <p v-else-if="downloadFailed" class="text-xs text-error" role="alert">Couldn't download. Try again.</p>
      <p v-else class="text-xs text-base-content/50">{{ formatBytes(view.sizeBytes) }}</p>
      <div v-if="isUploading" class="mt-1 h-1 rounded bg-base-content/20">
        <div class="h-full rounded bg-primary transition-[width]" :style="{ width: `${Math.round((view.uploadedFraction ?? 0) * 100)}%` }" />
      </div>
    </div>

    <template v-if="view.confirmedAttachment">
      <a
        :href="view.downloadOrPreviewUrl ?? undefined"
        :download="view.fileName"
        class="flex size-7 items-center justify-center pointer-coarse:size-9 rounded-md text-base-content/60 transition-colors hover:bg-hover hover:text-base-content"
        :aria-label="`Download ${view.fileName}`"
        title="Download"
        @click="downloadWithFreshUrl($event, view.confirmedAttachment)"
      >
        <Download class="size-4" aria-hidden="true" />
      </a>
      <AttachmentActionsMenu v-if="!hideMenu" :conversation-id="conversationId" :attachment="view.confirmedAttachment" />
    </template>
  </div>
</template>

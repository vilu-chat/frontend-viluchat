<script setup lang="ts">
import { computed, ref } from 'vue'
import { TriangleAlert } from '@lucide/vue'
import AttachmentActionsMenu from '@/components/chat/AttachmentActionsMenu.vue'
import { useFileStore } from '@/stores/files'
import type { MessageAttachmentView } from '@/types/chat'

const props = defineProps<{ conversationId: string; view: MessageAttachmentView }>()

const MAX_WIDTH_REM = 24
const MAX_HEIGHT_REM = 20

const fileStore = useFileStore()
const urlRefreshAttempted = ref(false)

const isUploading = computed(() => props.view.uploadedFraction !== undefined && !props.view.confirmedAttachment)

// Reserves the final space before the bytes arrive, so the list doesn't jump.
const frameStyle = computed(() => {
  const { width, height } = props.view
  if (!width || !height) return undefined
  return {
    aspectRatio: `${width} / ${height}`,
    width: `min(100%, ${MAX_WIDTH_REM}rem, ${(MAX_HEIGHT_REM * width) / height}rem)`,
  }
})

async function refreshUrlOnce() {
  const { confirmedAttachment: attachment } = props.view
  if (!attachment || urlRefreshAttempted.value) return
  urlRefreshAttempted.value = true
  try {
    await fileStore.refreshAttachmentUrl(props.conversationId, attachment.id)
  } catch {
    // The image stays broken; the file card path still offers a download.
  }
}
</script>

<template>
  <div class="group/image relative" :class="frameStyle ? '' : 'max-w-sm'" :style="frameStyle">
    <div class="overflow-hidden rounded-lg bg-base-content/10" :class="frameStyle ? 'absolute inset-0' : ''">
      <component
        :is="view.confirmedAttachment ? 'a' : 'div'"
        :href="view.confirmedAttachment ? (view.downloadOrPreviewUrl ?? undefined) : undefined"
        target="_blank"
        rel="noopener noreferrer"
        class="block h-full w-full"
      >
        <img
          v-if="view.downloadOrPreviewUrl"
          :src="view.downloadOrPreviewUrl"
          :alt="view.fileName"
          :width="view.width ?? undefined"
          :height="view.height ?? undefined"
          class="block h-full w-full object-contain"
          :class="frameStyle ? '' : 'max-h-80'"
          @error="refreshUrlOnce"
          @load="urlRefreshAttempted = false"
        />
      </component>

      <div v-if="isUploading && !view.failed" class="absolute inset-x-0 bottom-0 h-1 bg-base-content/20">
        <div class="h-full bg-primary transition-[width]" :style="{ width: `${Math.round((view.uploadedFraction ?? 0) * 100)}%` }" />
      </div>
      <div v-if="view.failed" class="absolute inset-0 flex items-center justify-center gap-1.5 rounded-lg bg-base-100/70 text-sm text-error">
        <TriangleAlert class="size-4" aria-hidden="true" /> Upload failed
      </div>
    </div>

    <div
      v-if="view.confirmedAttachment"
      class="absolute top-1 right-1 rounded-md bg-base-100/80 transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover/image:opacity-100 pointer-fine:focus-within:opacity-100"
    >
      <AttachmentActionsMenu :conversation-id="conversationId" :attachment="view.confirmedAttachment" offers-download />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AttachmentFileCard from '@/components/chat/AttachmentFileCard.vue'
import AttachmentImage from '@/components/chat/AttachmentImage.vue'
import type { MessageAttachmentView } from '@/types/chat'
import { isInlineImage } from '@/utils/attachmentRules'

const props = defineProps<{ conversationId: string; attachments: MessageAttachmentView[] }>()

const isShownInline = (view: MessageAttachmentView) => isInlineImage(view.contentType) && view.downloadOrPreviewUrl !== null

const images = computed(() => props.attachments.filter(isShownInline))
const fileCards = computed(() => props.attachments.filter((view) => !isShownInline(view)))
</script>

<template>
  <div v-if="attachments.length" class="mt-1 flex flex-col gap-2">
    <div v-if="images.length" class="flex flex-wrap items-start gap-2">
      <AttachmentImage v-for="view in images" :key="view.key" :conversation-id="conversationId" :view="view" />
    </div>
    <AttachmentFileCard v-for="view in fileCards" :key="view.key" :conversation-id="conversationId" :view="view" />
  </div>
</template>

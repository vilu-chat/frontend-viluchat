<script setup lang="ts">
import { computed } from 'vue'
import { useUserStore } from '@/stores/users'
import { formatMessageTime, formatTimeOfDay } from '@/utils/formatChatTime'
import type { MessageAttachmentView, OutgoingMessage } from '@/types/chat'
import MessageAttachments from '@/components/chat/MessageAttachments.vue'
import UserAvatar from '@/components/shared/UserAvatar.vue'

const props = defineProps<{
  conversationId: string
  body: string | null
  attachments: MessageAttachmentView[]
  senderId: string
  createdAt: string
  editedAt?: string | null
  deletedAt?: string | null
  showHeader: boolean
  status?: OutgoingMessage['status']
  errorMessage?: string
  hideRetry?: boolean
}>()

const emit = defineEmits<{ retry: []; discard: [] }>()

const users = useUserStore()
const senderName = computed(() => users.displayName(props.senderId))
const isInFlight = computed(() => props.status === 'sending-message' || props.status === 'uploading-files')
const failureText = computed(() => {
  const headline = props.attachments.some((file) => file.failed) ? "Couldn't upload." : "Couldn't send."
  return props.errorMessage ? `${headline} ${props.errorMessage}` : headline
})
</script>

<template>
  <div
    class="group flex gap-3 px-3 py-0.5 hover:bg-hover-subtle sm:gap-4 sm:px-4"
    :class="showHeader ? 'mt-4' : ''"
  >
    <div class="w-10 shrink-0">
      <UserAvatar v-if="showHeader" :name="senderName" />
      <time
        v-else
        :datetime="createdAt"
        :title="formatMessageTime(createdAt)"
        class="invisible block pt-1 text-right text-[10px] leading-5 text-base-content/40 group-hover:visible"
      >
        {{ formatTimeOfDay(createdAt) }}
      </time>
    </div>

    <div class="min-w-0 flex-1">
      <div v-if="showHeader" class="flex flex-wrap items-baseline gap-x-2">
        <span class="font-semibold">{{ senderName }}</span>
        <time :datetime="createdAt" class="text-xs text-base-content/50">{{ formatMessageTime(createdAt) }}</time>
      </div>

      <p v-if="deletedAt" class="italic text-base-content/40">Message deleted</p>
      <template v-else>
        <p
          v-if="body"
          class="leading-relaxed break-words whitespace-pre-wrap"
          :class="{ 'opacity-50': isInFlight, 'text-error': status === 'failed' }"
        >{{ body }}<span v-if="editedAt" class="ml-1 text-[10px] text-base-content/40">(edited)</span></p>
        <div :class="{ 'opacity-60': isInFlight }">
          <MessageAttachments :conversation-id="conversationId" :attachments="attachments" />
        </div>
      </template>

      <div v-if="status === 'failed'" class="mt-1 flex gap-3 text-xs text-error">
        <span>{{ failureText }}</span>
        <button v-if="!hideRetry" type="button" class="link" @click="emit('retry')">Retry</button>
        <button type="button" class="link" @click="emit('discard')">Discard</button>
      </div>
    </div>
  </div>
</template>

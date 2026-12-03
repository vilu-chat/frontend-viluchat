import { ref } from 'vue'
import type { Attachment } from '@/types/api'

interface AttachmentTarget {
  conversationId: string
  attachment: Attachment
}

/** Module-level state, so one dialog host serves every attachment menu in the app. */
const attachmentToMove = ref<AttachmentTarget | null>(null)
const attachmentToDelete = ref<AttachmentTarget | null>(null)

export function useAttachmentActions() {
  return {
    attachmentToMove,
    attachmentToDelete,
    askToMove: (conversationId: string, attachment: Attachment) => {
      attachmentToMove.value = { conversationId, attachment }
    },
    askToDelete: (conversationId: string, attachment: Attachment) => {
      attachmentToDelete.value = { conversationId, attachment }
    },
    dismissMove: () => {
      attachmentToMove.value = null
    },
    dismissDelete: () => {
      attachmentToDelete.value = null
    },
  }
}

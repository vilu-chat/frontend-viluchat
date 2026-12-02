import { ref } from 'vue'
import { useFileStore } from '@/stores/files'
import { useMessageStore } from '@/stores/messages'
import type { Attachment } from '@/types/api'

function startDownload(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener noreferrer'
  link.click()
}

/** Click handler for a download link: swaps in a fresh URL first when the old one is about to expire. */
export function useAttachmentDownload(conversationId: () => string) {
  const fileStore = useFileStore()
  const messageStore = useMessageStore()
  const downloadFailed = ref(false)

  async function downloadWithFreshUrl(event: MouseEvent, attachment: Attachment | undefined) {
    if (!attachment || !messageStore.isUrlAboutToExpire(attachment.id)) return
    event.preventDefault()
    downloadFailed.value = false
    try {
      startDownload(await fileStore.downloadUrlOf(conversationId(), attachment))
    } catch {
      downloadFailed.value = true
    }
  }

  return { downloadFailed, downloadWithFreshUrl }
}

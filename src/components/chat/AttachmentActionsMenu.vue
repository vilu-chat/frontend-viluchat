<script setup lang="ts">
import { computed } from 'vue'
import { Download, EllipsisVertical, FolderInput, Trash2 } from '@lucide/vue'
import { useAttachmentActions } from '@/composables/useAttachmentActions'
import { useAttachmentDownload } from '@/composables/useAttachmentDownload'
import { useConversationStore } from '@/stores/conversations'
import { useUserStore } from '@/stores/users'
import type { Attachment } from '@/types/api'

const props = defineProps<{ conversationId: string; attachment: Attachment; offersDownload?: boolean }>()

const users = useUserStore()
const conversationStore = useConversationStore()
const actions = useAttachmentActions()
const { downloadFailed, downloadImage } = useAttachmentDownload(() => props.conversationId)

const canDelete = computed(
  () =>
    props.attachment.owner_id === users.currentUser?.id ||
    conversationStore.currentUserRoleIn(props.conversationId) === 'admin',
)

function closeMenuThen(action: () => void) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  action()
}

const menuItem =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover'
</script>

<template>
  <div class="dropdown dropdown-end">
    <button
      type="button"
      tabindex="0"
      class="flex size-7 items-center justify-center pointer-coarse:size-9 rounded-md text-base-content/60 transition-colors hover:bg-hover hover:text-base-content"
      :aria-label="`Options for ${attachment.file_name}`"
      title="Options"
    >
      <EllipsisVertical class="size-4" aria-hidden="true" />
    </button>
    <ul tabindex="0" class="dropdown-content z-10 mt-1 w-48 rounded-lg border border-border bg-sidebar p-1 shadow-lg">
      <li v-if="offersDownload">
        <button type="button" :class="menuItem" @click="closeMenuThen(() => downloadImage(attachment))">
          <Download class="size-4" aria-hidden="true" /> Download
        </button>
      </li>
      <li>
        <button type="button" :class="menuItem" @click="closeMenuThen(() => actions.askToMove(conversationId, attachment))">
          <FolderInput class="size-4" aria-hidden="true" /> Move to folder…
        </button>
      </li>
      <li v-if="canDelete">
        <button
          type="button"
          :class="[menuItem, 'text-error']"
          @click="closeMenuThen(() => actions.askToDelete(conversationId, attachment))"
        >
          <Trash2 class="size-4" aria-hidden="true" /> Delete file
        </button>
      </li>
    </ul>
    <p v-if="downloadFailed" class="absolute right-0 whitespace-nowrap rounded-md bg-sidebar px-2 py-1 text-xs text-error" role="alert">
      Couldn't download. Try again.
    </p>
  </div>
</template>

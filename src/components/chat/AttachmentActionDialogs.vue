<script setup lang="ts">
import { ref } from 'vue'
import { useAttachmentActions } from '@/composables/useAttachmentActions'
import { useFileStore } from '@/stores/files'
import { ApiError } from '@/utils/http'
import MoveToFolderDialog from '@/components/panel/MoveToFolderDialog.vue'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'

const actions = useAttachmentActions()
const fileStore = useFileStore()

const deleting = ref(false)
const deleteError = ref<string | null>(null)

function dismissDelete() {
  if (deleting.value) return
  deleteError.value = null
  actions.dismissDelete()
}

async function confirmDelete() {
  const target = actions.attachmentToDelete.value
  if (!target) return
  deleting.value = true
  deleteError.value = null
  try {
    await fileStore.deleteAttachment(target.conversationId, target.attachment)
    actions.dismissDelete()
  } catch (e) {
    deleteError.value = ApiError.from(e).message || "Couldn't delete the file."
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <MoveToFolderDialog :target="actions.attachmentToMove.value" @close="actions.dismissMove" />
  <ConfirmDialog
    :open="!!actions.attachmentToDelete.value"
    title="Delete file?"
    :message="`${actions.attachmentToDelete.value?.attachment.file_name ?? 'This file'} will be removed for everyone in this chat.`"
    confirm-label="Delete"
    danger
    :busy="deleting"
    :error="deleteError"
    @confirm="confirmDelete"
    @cancel="dismissDelete"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Folder, Plus } from '@lucide/vue'
import FolderNameInput from '@/components/panel/FolderNameInput.vue'
import { useFileStore } from '@/stores/files'
import type { Attachment } from '@/types/api'
import { ApiError } from '@/utils/http'

const props = defineProps<{ target: { conversationId: string; attachment: Attachment } | null }>()
const emit = defineEmits<{ close: [] }>()

const CONFLICT = 409

const fileStore = useFileStore()
const dialog = ref<HTMLDialogElement | null>(null)
const busy = ref(false)
const error = ref<string | null>(null)
const newFolderName = ref('')

const folders = computed(() => (props.target ? fileStore.foldersOf(props.target.conversationId) : []))

watch(
  () => props.target,
  async (target) => {
    const el = dialog.value
    if (!el) return
    if (!target) {
      if (el.open) el.close()
      return
    }
    error.value = null
    newFolderName.value = ''
    if (!el.open) el.showModal()
    try {
      await fileStore.loadFolders(target.conversationId)
    } catch (e) {
      error.value = ApiError.from(e).message || "Couldn't load folders."
    }
  },
  { flush: 'post' },
)

async function moveTo(folderId: string | null) {
  const target = props.target
  if (!target || busy.value) return
  busy.value = true
  error.value = null
  try {
    await fileStore.moveAttachment(target.conversationId, target.attachment, folderId)
    emit('close')
  } catch (e) {
    error.value = ApiError.from(e).message || "Couldn't move the file."
  } finally {
    busy.value = false
  }
}

async function createFolderAndMove() {
  const target = props.target
  const name = newFolderName.value.trim()
  if (!target || !name || busy.value) return
  busy.value = true
  error.value = null
  try {
    const folder = await fileStore.createFolder(target.conversationId, name)
    await fileStore.moveAttachment(target.conversationId, target.attachment, folder.id)
    emit('close')
  } catch (e) {
    const apiError = ApiError.from(e)
    error.value = apiError.status === CONFLICT ? 'A folder with that name already exists.' : apiError.message || "Couldn't create the folder."
  } finally {
    busy.value = false
  }
}

const rowClass = (selected: boolean) =>
  `flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-hover ${selected ? 'font-semibold' : ''}`
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="move-to-folder-title" @close="emit('close')">
    <div class="modal-box flex max-h-[80dvh] flex-col gap-3 bg-sidebar p-5">
      <h2 id="move-to-folder-title" class="text-lg font-semibold">Move to folder</h2>
      <p class="truncate text-sm text-base-content/60">{{ target?.attachment.file_name }}</p>

      <ul class="min-h-0 flex-1 overflow-y-auto">
        <li>
          <button type="button" :class="rowClass(!target?.attachment.folder_id)" :disabled="busy" @click="moveTo(null)">
            <span class="size-4 shrink-0"><Check v-if="!target?.attachment.folder_id" class="size-4" aria-hidden="true" /></span>
            No folder
          </button>
        </li>
        <li v-for="folder in folders" :key="folder.id">
          <button
            type="button"
            :class="rowClass(target?.attachment.folder_id === folder.id)"
            :disabled="busy"
            @click="moveTo(folder.id)"
          >
            <span class="size-4 shrink-0">
              <Check v-if="target?.attachment.folder_id === folder.id" class="size-4" aria-hidden="true" />
            </span>
            <Folder class="size-4 shrink-0 text-base-content/60" aria-hidden="true" />
            <span class="min-w-0 flex-1 truncate">{{ folder.name }}</span>
            <span class="text-xs text-base-content/50">{{ folder.attachment_count }}</span>
          </button>
        </li>
      </ul>

      <form class="flex gap-2" @submit.prevent="createFolderAndMove">
        <FolderNameInput v-model="newFolderName" placeholder="New folder" label="New folder name" />
        <button type="submit" class="ui-btn ui-btn-primary" :disabled="busy || !newFolderName.trim()">
          <Plus class="size-4" aria-hidden="true" /> Create
        </button>
      </form>

      <p v-if="error" class="text-sm text-error" role="alert">{{ error }}</p>
      <div class="flex justify-end">
        <button type="button" class="ui-btn ui-btn-ghost" :disabled="busy" @click="emit('close')">Cancel</button>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button type="submit" aria-label="Close" :disabled="busy">close</button>
    </form>
  </dialog>
</template>

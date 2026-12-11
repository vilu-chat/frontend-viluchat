<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowLeft,EllipsisVertical, Folder as FolderIcon, FolderPlus, Pencil, Search, Trash2 } from '@lucide/vue'
import FolderNameInput from '@/components/panel/FolderNameInput.vue'
import FileList from '@/components/panel/FileList.vue'
import PanelFileRow from '@/components/panel/PanelFileRow.vue'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'
import { useFileStore } from '@/stores/files'
import { useMessageStore } from '@/stores/messages'
import type { Folder } from '@/types/api'
import { isInlineImage } from '@/utils/attachmentRules'
import { formatBytes } from '@/utils/formatBytes'
import { ApiError } from '@/utils/http'

type TypeFilter = 'all' | 'images' | 'documents'

const props = defineProps<{ conversationId: string }>()

const TYPE_FILTER_VISIBLE = false
const CONFLICT = 409
const TYPE_FILTERS: { value: TypeFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'images', label: 'Images' },
  { value: 'documents', label: 'Documents' },
]

const fileStore = useFileStore()
const messageStore = useMessageStore()

const openFolderId = ref<string | null>(null)
const searchText = ref('')
const typeFilter = ref<TypeFilter>('all')
const creatingFolder = ref(false)
const newFolderName = ref('')
const newFolderInput = ref<InstanceType<typeof FolderNameInput> | null>(null)
const renamingFolderId = ref<string | null>(null)
const renameText = ref('')
const folderToDelete = ref<Folder | null>(null)
const busy = ref(false)
const problem = ref<string | null>(null)
const dialogProblem = ref<string | null>(null)

const folders = computed(() => fileStore.foldersOf(props.conversationId))
const openFolder = computed(() => folders.value.find((folder) => folder.id === openFolderId.value))
const openFolderFiles = computed(() => (openFolder.value ? fileStore.folderFilesByFolderId[openFolder.value.id] : undefined))

// There is no list endpoint for a whole conversation, so this only covers the messages loaded so far.
const loadedFiles = computed(() =>
  (messageStore.findState(props.conversationId)?.confirmedMessages ?? [])
    .flatMap((message) => message.attachments)
    .reverse(),
)
const totalBytes = computed(() => loadedFiles.value.reduce((sum, file) => sum + file.size_bytes, 0))
const summary = computed(() => {
  const count = loadedFiles.value.length
  return `${count} ${count === 1 ? 'file' : 'files'} · ${formatBytes(totalBytes.value)}`
})

const searching = computed(() => searchText.value.trim().length > 0)
const showsFlatResults = computed(() => searching.value || typeFilter.value !== 'all')

function matchesFilters(fileName: string, contentType: string): boolean {
  const matchesSearch = fileName.toLowerCase().includes(searchText.value.trim().toLowerCase())
  const isImage = isInlineImage(contentType)
  const matchesType = typeFilter.value === 'all' || (typeFilter.value === 'images' ? isImage : !isImage)
  return matchesSearch && matchesType
}

const visibleFiles = computed(() =>
  showsFlatResults.value
    ? loadedFiles.value.filter((file) => matchesFilters(file.file_name, file.content_type))
    : loadedFiles.value.filter((file) => !file.folder_id),
)
const visibleFolders = computed(() =>
  typeFilter.value === 'all'
    ? folders.value.filter((folder) => folder.name.toLowerCase().includes(searchText.value.trim().toLowerCase()))
    : [],
)

function describeError(e: unknown, fallback: string): string {
  return ApiError.from(e).message || fallback
}

const nameProblem = (e: unknown, fallback: string) =>
  ApiError.from(e).status === CONFLICT ? 'A folder with that name already exists.' : describeError(e, fallback)

async function loadFolders() {
  problem.value = null
  try {
    await fileStore.loadFolders(props.conversationId)
  } catch (e) {
    problem.value = describeError(e, "Couldn't load folders.")
  }
}

watch(
  () => props.conversationId,
  () => {
    openFolderId.value = null
    searchText.value = ''
    typeFilter.value = 'all'
    loadFolders()
  },
  { immediate: true },
)

function openFolderView(folderId: string) {
  openFolderId.value = folderId
  fileStore.loadFolderFiles(props.conversationId, folderId)
}

async function startCreatingFolder() {
  creatingFolder.value = true
  problem.value = null
  await nextTick()
  newFolderInput.value?.focus()
}

function stopCreatingFolder() {
  creatingFolder.value = false
  newFolderName.value = ''
}

async function createFolder() {
  const name = newFolderName.value.trim()
  if (!name || busy.value) return
  busy.value = true
  problem.value = null
  try {
    await fileStore.createFolder(props.conversationId, name)
    stopCreatingFolder()
  } catch (e) {
    problem.value = nameProblem(e, "Couldn't create the folder.")
  } finally {
    busy.value = false
  }
}

function startRename(folder: Folder) {
  renamingFolderId.value = folder.id
  renameText.value = folder.name
  problem.value = null
}

async function finishRename(folder: Folder) {
  const name = renameText.value.trim()
  if (!name || name === folder.name) {
    renamingFolderId.value = null
    return
  }
  busy.value = true
  problem.value = null
  try {
    await fileStore.renameFolder(props.conversationId, folder.id, name)
    renamingFolderId.value = null
  } catch (e) {
    problem.value = nameProblem(e, "Couldn't rename the folder.")
  } finally {
    busy.value = false
  }
}

function askToDelete(folder: Folder) {
  dialogProblem.value = null
  folderToDelete.value = folder
}

function dismissDelete() {
  if (!busy.value) folderToDelete.value = null
}

async function confirmDelete() {
  const folder = folderToDelete.value
  if (!folder) return
  busy.value = true
  dialogProblem.value = null
  try {
    await fileStore.deleteFolder(props.conversationId, folder.id)
    if (openFolderId.value === folder.id) openFolderId.value = null
    folderToDelete.value = null
  } catch (e) {
    dialogProblem.value =
      ApiError.from(e).status === CONFLICT ? 'Move or delete the files in this folder first.' : describeError(e, "Couldn't delete the folder.")
  } finally {
    busy.value = false
  }
}

function closeMenuThen(action: () => void) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  action()
}

const menuItem = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover'
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <template v-if="openFolderId === null">
      <div class="flex items-center gap-2 pt-2.5 pr-14 pb-3 pl-4">
        <div class="min-w-0 flex-1">
          <h2 class="text-2xl font-bold">Files</h2>
        </div>
        <button
          type="button"
          class="flex size-9 shrink-0 items-center justify-center rounded-md text-base-content transition-colors hover:bg-hover"
          aria-label="New folder"
          title="New folder"
          @click="startCreatingFolder"
        >
          <FolderPlus class="size-5" aria-hidden="true" />
        </button>
      </div>

      <form v-if="creatingFolder" class="flex gap-2 px-4 pb-3" @submit.prevent="createFolder">
        <FolderNameInput
          ref="newFolderInput"
          v-model="newFolderName"
          placeholder="Folder name"
          label="New folder name"
          @keydown.esc="stopCreatingFolder"
        />
        <button type="submit" class="ui-btn ui-btn-primary" :disabled="busy || !newFolderName.trim()">Create</button>
      </form>
      <p v-if="problem" class="px-4 pb-2 text-sm text-error" role="alert">{{ problem }}</p>

      <label class="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-base-content/10 px-3 py-2.5 text-base-content/50 focus-within:text-base-content">
        <Search class="size-4 shrink-0" aria-hidden="true" />
        <input
          v-model="searchText"
          type="search"
          placeholder="Search all files in this chat"
          aria-label="Search files"
          class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-base-content/50"
        />
      </label>

      <div v-if="TYPE_FILTER_VISIBLE" class="mx-4 mb-3 flex gap-1 rounded-lg bg-base-content/10 p-1" role="group" aria-label="File type">
        <button
          v-for="option in TYPE_FILTERS"
          :key="option.value"
          type="button"
          class="flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors"
          :class="typeFilter === option.value ? 'bg-base-content/20 text-base-content' : 'text-base-content/60 hover:text-base-content'"
          :aria-pressed="typeFilter === option.value"
          @click="typeFilter = option.value"
        >
          {{ option.label }}
        </button>
      </div>

      <ul class="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <li
          v-for="folder in visibleFolders"
          :key="folder.id"
          class="flex items-center gap-1 rounded-lg pr-2 transition-colors hover:bg-hover"
        >
          <form v-if="renamingFolderId === folder.id" class="flex flex-1 gap-2 px-2 py-2" @submit.prevent="finishRename(folder)">
            <FolderNameInput v-model="renameText" label="Folder name" @keydown.esc="renamingFolderId = null" />
            <button type="submit" class="ui-btn ui-btn-primary" :disabled="busy">Save</button>
          </form>
          <template v-else>
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left"
              @click="openFolderView(folder.id)"
            >
              <FolderIcon class="size-10 shrink-0 fill-primary text-primary" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold">{{ folder.name }}</span>
                <span class="block text-sm text-base-content/50">
                  {{ folder.attachment_count }} {{ folder.attachment_count === 1 ? 'item' : 'items' }}
                </span>
              </span>
            </button>
            <div class="dropdown dropdown-end">
              <button
                type="button"
                tabindex="0"
                class="flex size-7 items-center justify-center pointer-coarse:size-9 rounded-md text-base-content/60 transition-colors hover:bg-hover hover:text-base-content"
                :aria-label="`Options for ${folder.name}`"
                title="Options"
              >
                <EllipsisVertical class="size-4" aria-hidden="true" />
              </button>
              <ul tabindex="0" class="dropdown-content z-10 mt-1 w-44 rounded-lg border border-border bg-sidebar p-1 shadow-lg">
                <li>
                  <button type="button" :class="menuItem" @click="closeMenuThen(() => startRename(folder))">
                    <Pencil class="size-4" aria-hidden="true" /> Rename
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    :class="[menuItem, folder.attachment_count > 0 ? 'cursor-not-allowed opacity-40 hover:bg-transparent' : 'text-error']"
                    :disabled="folder.attachment_count > 0"
                    :title="folder.attachment_count > 0 ? 'Folder contains files' : undefined"
                    @click="closeMenuThen(() => askToDelete(folder))"
                  >
                    <Trash2 class="size-4" aria-hidden="true" /> Delete folder
                  </button>
                </li>
              </ul>
            </div>
          </template>
        </li>

        <li v-for="file in visibleFiles" :key="file.id">
          <PanelFileRow :conversation-id="conversationId" :attachment="file" />
        </li>

        <li v-if="!visibleFolders.length && !visibleFiles.length" class="py-6 text-center text-sm text-base-content/50">
          {{ showsFlatResults ? 'No files match.' : 'No files shared yet.' }}
        </li>
      </ul>

      <p class="shrink-0 border-t border-border px-4 py-4 text-sm text-base-content/50">{{ summary }}</p>
    </template>

    <template v-else>
      <div class="flex min-h-9 items-center gap-2 box-content pt-2.5 pr-14 pb-3 pl-3">
        <button
          type="button"
          class="flex size-8 shrink-0 items-center justify-center pointer-coarse:size-9 rounded-full text-base-content/60 hover:bg-hover"
          aria-label="Back to files"
          @click="openFolderId = null"
        >
          <ArrowLeft class="size-5" aria-hidden="true" />
        </button>
        <h2 class="min-w-0 flex-1 truncate text-xl font-bold">{{ openFolder?.name }}</h2>
      </div>

      <FileList
        v-if="openFolder"
        :conversation-id="conversationId"
        :attachments="openFolderFiles?.items ?? []"
        :loading="openFolderFiles?.loading"
        :error="openFolderFiles?.error?.message"
        :has-more="!!openFolderFiles?.nextCursor"
        empty-text="No files in this folder yet. Use “Move to folder” on a file."
        @load-more="fileStore.loadFolderFiles(conversationId, openFolder.id, true)"
      />
    </template>

    <ConfirmDialog
      :open="!!folderToDelete"
      :title="`Delete “${folderToDelete?.name ?? ''}”?`"
      message="The folder is removed. A folder that still holds files can't be deleted."
      confirm-label="Delete"
      danger
      :busy="busy"
      :error="dialogProblem"
      @confirm="confirmDelete"
      @cancel="dismissDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { FileText, Paperclip, SendHorizontal, X } from '@lucide/vue'
import {
  isInlineImage,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_FILE_BYTES,
  normalizeContentType,
} from '@/utils/attachmentRules'
import { formatBytes } from '@/utils/formatBytes'

const props = defineProps<{
  placeholder: string
  /** Set to make the composer read-only; shown above it as the explanation. */
  disabledReason?: string | null
}>()
const emit = defineEmits<{ send: [body: string, files: File[]] }>()

const MAX_MESSAGE_LENGTH = 4000
const MAX_TEXTAREA_HEIGHT_PX = 240

interface SelectedFile {
  id: string
  file: File
  previewUrl: string | null
}

/** Owned by the parent so it survives switching conversations. */
const draft = defineModel<string>({ default: '' })
const textarea = ref<HTMLTextAreaElement | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const selectedFiles = ref<SelectedFile[]>([])
const fileProblem = ref<string | null>(null)
const draggingOver = ref(false)

const canSend = computed(
  () => !props.disabledReason && (draft.value.trim().length > 0 || selectedFiles.value.length > 0),
)

function fitTextareaToContent() {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT_PX)}px`
}

function releasePreview(selected: SelectedFile) {
  if (selected.previewUrl) URL.revokeObjectURL(selected.previewUrl)
}

function addFiles(files: File[]) {
  if (props.disabledReason) return
  const problems: string[] = []
  for (const file of files) {
    if (selectedFiles.value.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
      problems.push(`At most ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`)
      break
    }
    if (file.size > MAX_FILE_BYTES) {
      problems.push(`${file.name} is larger than ${formatBytes(MAX_FILE_BYTES)}.`)
      continue
    }
    if (file.size === 0) {
      problems.push(`${file.name} is empty.`)
      continue
    }
    const showsInline = isInlineImage(normalizeContentType(file.type))
    selectedFiles.value.push({
      id: crypto.randomUUID(),
      file,
      previewUrl: showsInline ? URL.createObjectURL(file) : null,
    })
  }
  fileProblem.value = problems.length ? problems.join(' ') : null
  textarea.value?.focus()
}

function removeFile(id: string) {
  const selected = selectedFiles.value.find((candidate) => candidate.id === id)
  if (selected) releasePreview(selected)
  selectedFiles.value = selectedFiles.value.filter((candidate) => candidate.id !== id)
  fileProblem.value = null
}

function openFilePicker() {
  fileInput.value?.click()
}

function onFilesPicked(event: Event) {
  const input = event.target as HTMLInputElement
  addFiles([...(input.files ?? [])])
  input.value = ''
}

function onDrop(event: DragEvent) {
  draggingOver.value = false
  addFiles([...(event.dataTransfer?.files ?? [])])
}

async function send() {
  if (!canSend.value) return
  const files = selectedFiles.value.map((selected) => selected.file)
  emit('send', draft.value.trim(), files)
  selectedFiles.value.forEach(releasePreview)
  selectedFiles.value = []
  fileProblem.value = null
  draft.value = ''
  await nextTick()
  fitTextareaToContent()
}

// Shift+Enter falls through and inserts a newline.
function sendOnEnter(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    send()
  }
}

// A restored draft may span several lines.
onMounted(fitTextareaToContent)
onBeforeUnmount(() => selectedFiles.value.forEach(releasePreview))
</script>

<template>
  <form
    class="shrink-0 border-t border-border px-2 pt-2 pb-2 sm:px-4 sm:pb-4"
    :class="draggingOver && !disabledReason ? 'bg-primary/10' : ''"
    @submit.prevent="send"
    @dragover.prevent="draggingOver = true"
    @dragleave.prevent="draggingOver = false"
    @drop.prevent="onDrop"
  >
    <div class="mx-auto w-full max-w-5xl">
      <p v-if="disabledReason" id="composer-disabled-reason" class="mb-2 text-center text-sm text-base-content/60" role="status">
        {{ disabledReason }}
      </p>
      <ul v-if="selectedFiles.length" class="mb-2 flex flex-wrap gap-2 pl-14" aria-label="Files to send">
        <li
          v-for="selected in selectedFiles"
          :key="selected.id"
          class="flex max-w-56 items-center gap-2 rounded-lg border border-border bg-base-content/5 py-1 pr-1 pl-1.5"
        >
          <img v-if="selected.previewUrl" :src="selected.previewUrl" alt="" class="size-8 shrink-0 rounded object-cover" />
          <FileText v-else class="size-8 shrink-0 text-base-content/60" aria-hidden="true" />
          <span class="min-w-0">
            <span class="block truncate text-xs font-semibold" :title="selected.file.name">{{ selected.file.name }}</span>
            <span class="block text-[10px] text-base-content/50">{{ formatBytes(selected.file.size) }}</span>
          </span>
          <button
            type="button"
            class="flex size-6 shrink-0 items-center justify-center rounded-md text-base-content/60 hover:bg-hover pointer-coarse:size-9"
            :aria-label="`Remove ${selected.file.name}`"
            @click="removeFile(selected.id)"
          >
            <X class="size-3.5" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <p v-if="fileProblem" class="mb-2 pl-14 text-xs text-error" role="alert">{{ fileProblem }}</p>

      <div class="flex items-end gap-2 sm:gap-3">
        <input ref="fileInput" type="file" multiple class="hidden" @change="onFilesPicked" />
        <button
          type="button"
          class="flex size-10 shrink-0 items-center justify-center rounded-full bg-hover text-base-content/70 transition-colors hover:bg-hover-strong hover:text-base-content disabled:pointer-events-none disabled:opacity-40"
          aria-label="Attach file"
          title="Attach file"
          :disabled="!!disabledReason"
          @click="openFilePicker"
        >
          <Paperclip class="size-4" aria-hidden="true" />
        </button>

        <div
          class="flex min-h-10 min-w-0 flex-1 items-center rounded-[20px] border border-base-content/10 bg-background px-4 py-2 focus-within:border-base-content/20"
        >
          <textarea
            ref="textarea"
            v-model="draft"
            rows="1"
            :maxlength="MAX_MESSAGE_LENGTH"
            :placeholder="disabledReason ? 'Read-only conversation' : placeholder"
            :aria-label="placeholder"
            :aria-describedby="disabledReason ? 'composer-disabled-reason' : undefined"
            :disabled="!!disabledReason"
            class="max-h-60 min-w-0 flex-1 resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-base-content/40 disabled:cursor-not-allowed disabled:opacity-50"
            @input="fitTextareaToContent"
            @keydown="sendOnEnter"
          />
        </div>

        <button
          type="submit"
          class="hidden size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-content disabled:opacity-40 pointer-coarse:flex"
          aria-label="Send message"
          :disabled="!canSend"
          @pointerdown.prevent
        >
          <SendHorizontal class="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  </form>
</template>

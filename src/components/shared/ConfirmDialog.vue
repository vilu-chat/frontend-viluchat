<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  title: string
  message: string
  confirmLabel: string
  busy?: boolean
  error?: string | null
  danger?: boolean
}>()

const emit = defineEmits<{ confirm: []; cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)

watch(
  () => props.open,
  (shouldBeOpen) => {
    const el = dialog.value
    if (!el) return
    if (shouldBeOpen && !el.open) el.showModal()
    else if (!shouldBeOpen && el.open) el.close()
  },
  { flush: 'post' },
)

function preventEscapeWhileBusy(event: Event) {
  if (props.busy) event.preventDefault()
}
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="confirm-dialog-title" @close="emit('cancel')" @cancel="preventEscapeWhileBusy">
    <div class="modal-box flex flex-col gap-4 bg-sidebar p-5">
      <h2 id="confirm-dialog-title" class="text-lg font-semibold">{{ title }}</h2>
      <p class="text-sm text-base-content/70">{{ message }}</p>
      <p v-if="error" class="text-sm text-error" role="alert">{{ error }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="ui-btn ui-btn-ghost" :disabled="busy" @click="emit('cancel')">Cancel</button>
        <button
          type="button"
          class="ui-btn"
          :class="danger ? 'ui-btn-danger' : 'ui-btn-primary'"
          :disabled="busy"
          @click="emit('confirm')"
        >
          {{ confirmLabel }}
        </button>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button type="submit" aria-label="Close" :disabled="busy">close</button>
    </form>
  </dialog>
</template>

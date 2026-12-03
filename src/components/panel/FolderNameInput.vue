<script setup lang="ts">
import { ref } from 'vue'
import { FOLDER_NAME_MAX_LENGTH } from '@/utils/attachmentRules'

defineProps<{ placeholder?: string; label: string }>()

const name = defineModel<string>({ required: true })
const input = ref<HTMLInputElement | null>(null)

defineExpose({ focus: () => input.value?.focus() })
</script>

<template>
  <label class="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-base-content/10 px-3 py-2.5">
    <input
      ref="input"
      v-model="name"
      type="text"
      :maxlength="FOLDER_NAME_MAX_LENGTH"
      :placeholder="placeholder"
      :aria-label="label"
      class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-base-content/50"
    />
    <span class="shrink-0 text-xs text-base-content/50" aria-hidden="true">{{ name.length }}/{{ FOLDER_NAME_MAX_LENGTH }}</span>
  </label>
</template>

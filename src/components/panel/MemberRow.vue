<script setup lang="ts">
import { Crown, MessageCircle, ShieldPlus } from '@lucide/vue'
import UserAvatar from '@/components/shared/UserAvatar.vue'
import type { MemberListEntry } from '@/types/chat'

defineProps<{
  member: MemberListEntry
  canMessage: boolean
  canPromote: boolean
  busy: boolean
}>()

const emit = defineEmits<{ message: []; promote: [] }>()

const iconButton =
  'flex size-8 shrink-0 items-center justify-center rounded-full text-primary hover:bg-hover disabled:opacity-40'
</script>

<template>
  <div class="flex items-center gap-3 px-1 py-2 [--avatar-ring:var(--color-sidebar)]">
    <UserAvatar :name="member.name" />
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-1.5">
        <span class="truncate font-semibold">{{ member.name }}</span>
        <Crown v-if="member.role === 'admin'" class="size-4 shrink-0 text-warning" aria-label="Admin" />
      </span>
      <span class="block truncate text-sm text-base-content/50">{{ member.role === 'admin' ? 'Admin' : 'Member' }}</span>
    </span>
    <button
      v-if="canPromote"
      type="button"
      :class="iconButton"
      :disabled="busy"
      :aria-label="`Make ${member.name} admin`"
      title="Make admin"
      @click="emit('promote')"
    >
      <ShieldPlus class="size-4" aria-hidden="true" />
    </button>
    <button
      v-if="canMessage"
      type="button"
      :class="iconButton"
      :disabled="busy"
      :aria-label="`Message ${member.name}`"
      title="Message"
      @click="emit('message')"
    >
      <MessageCircle class="size-4" aria-hidden="true" />
    </button>
  </div>
</template>

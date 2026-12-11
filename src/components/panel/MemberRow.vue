<script setup lang="ts">
import { BellOff, Crown, EllipsisVertical, MessageCircle, ShieldPlus, UserMinus } from '@lucide/vue'
import UserAvatar from '@/components/shared/UserAvatar.vue'
import type { MemberListEntry } from '@/types/chat'

defineProps<{
  member: MemberListEntry
  hasMenu: boolean
  canPromote: boolean
  canKick: boolean
  busy: boolean
}>()

const emit = defineEmits<{ message: []; promote: []; kick: [] }>()

function closeMenuThen(action: () => void) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  action()
}

const menuItem =
  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'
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

    <div v-if="hasMenu" class="dropdown dropdown-end">
      <button
        type="button"
        tabindex="0"
        class="flex size-8 items-center justify-center pointer-coarse:size-9 rounded-md text-base-content/60 transition-colors hover:bg-hover hover:text-base-content"
        :aria-label="`Options for ${member.name}`"
        title="Options"
      >
        <EllipsisVertical class="size-4" aria-hidden="true" />
      </button>
      <ul tabindex="0" class="dropdown-content z-10 mt-1 w-52 rounded-lg border border-border bg-sidebar p-1 shadow-lg">
        <li>
          <button type="button" :class="menuItem" :disabled="busy" @click="closeMenuThen(() => emit('message'))">
            <MessageCircle class="size-4" aria-hidden="true" /> Message
          </button>
        </li>
        <li v-if="canPromote">
          <button type="button" :class="menuItem" :disabled="busy" @click="closeMenuThen(() => emit('promote'))">
            <ShieldPlus class="size-4" aria-hidden="true" /> Make admin
          </button>
        </li>
        <li>
          <button type="button" :class="menuItem" disabled title="Coming soon">
            <BellOff class="size-4" aria-hidden="true" /> Mute
          </button>
        </li>
        <li v-if="canKick">
          <button type="button" :class="[menuItem, 'text-error']" :disabled="busy" @click="closeMenuThen(() => emit('kick'))">
            <UserMinus class="size-4" aria-hidden="true" /> Remove from group
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

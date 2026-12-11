<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { X } from '@lucide/vue'
import { useConversationStore } from '@/stores/conversations'
import { useRelationStore } from '@/stores/relations'
import { useNewGroupDialog } from '@/composables/useNewGroupDialog'
import { ApiError } from '@/utils/http'
import { MAX_INVITED_MEMBERS } from '@/utils/groupRules'
import FriendPicker from '@/components/shared/FriendPicker.vue'

const MAX_GROUP_NAME_LENGTH = 100

const router = useRouter()
const conversationStore = useConversationStore()
const relationStore = useRelationStore()
const { isOpen, close } = useNewGroupDialog()

const dialog = ref<HTMLDialogElement | null>(null)
const groupName = ref('')
const searchQuery = ref('')
const selectedUserIds = ref<Set<string>>(new Set())

const creating = ref(false)
const createError = ref<string | null>(null)

const selectedCount = computed(() => selectedUserIds.value.size)
const tooManyMembers = computed(() => selectedCount.value > MAX_INVITED_MEMBERS)

const whyCreateIsDisabled = computed(() => {
  if (tooManyMembers.value) {
    return `Too many members: ${selectedCount.value}/${MAX_INVITED_MEMBERS}. Remove ${selectedCount.value - MAX_INVITED_MEMBERS}.`
  }
  if (!groupName.value.trim()) return 'Give the group a name.'
  if (selectedCount.value === 0) return 'Pick at least one member.'
  return null
})

const canCreate = computed(() => !whyCreateIsDisabled.value && !creating.value)

function resetForm() {
  groupName.value = ''
  searchQuery.value = ''
  selectedUserIds.value = new Set()
  createError.value = null
}

function preventEscapeWhileCreating(event: Event) {
  if (creating.value) event.preventDefault()
}

async function createGroup() {
  if (!canCreate.value) return
  creating.value = true
  createError.value = null
  try {
    const group = await conversationStore.createGroup(
      groupName.value.trim(),
      [...selectedUserIds.value].filter((id) => relationStore.friendIds.has(id)),
    )
    // Closed some other way meanwhile (e.g. navigated away): don't yank the user to the chat.
    if (!isOpen.value) return
    close()
    router.push({ name: 'chats', params: { id: group.id } })
  } catch (e) {
    const error = ApiError.from(e)
    if (error.errorCode === 'user_deleted') {
      // The friend list leaves deleted accounts out, so reloading it drops them from the picker.
      await relationStore.fetchAll()
      selectedUserIds.value = new Set([...selectedUserIds.value].filter((id) => relationStore.friendIds.has(id)))
      createError.value = 'Someone you picked has deleted their account and was removed from the list.'
    } else {
      createError.value = error.message || "Couldn't create the group."
    }
  } finally {
    creating.value = false
  }
}

watch(
  isOpen,
  (shouldBeOpen) => {
    const el = dialog.value
    if (!el) return
    if (shouldBeOpen && !el.open) {
      resetForm()
      el.showModal()
      // Refresh in the background so friends added elsewhere show up.
      relationStore.fetchAll()
    } else if (!shouldBeOpen && el.open) {
      el.close()
    }
  },
  { flush: 'post' },
)

// Leaving the page with the dialog open (e.g. Back) must not leave `isOpen` stuck at true.
onBeforeUnmount(close)
</script>

<template>
  <!-- Teleported so it still shows if the sidebar holding it is closed. -->
  <Teleport to="body">
      <!-- `close` also fires on Escape, keeping `isOpen` in sync. -->
    <dialog ref="dialog" class="modal" aria-labelledby="new-group-title" @close="close" @cancel="preventEscapeWhileCreating">
      <form class="modal-box flex h-[36rem] max-h-[85dvh] flex-col gap-4 bg-sidebar p-5" @submit.prevent="createGroup">
        <div class="flex items-center justify-between">
          <h2 id="new-group-title" class="text-lg font-semibold">New group</h2>
          <button
            type="button"
            class="flex size-8 items-center justify-center rounded-full text-base-content/60 hover:bg-hover"
            aria-label="Close"
            :disabled="creating"
            @click="close"
          >
            <X class="size-4" aria-hidden="true" />
          </button>
        </div>

        <label class="flex flex-col gap-1.5">
          <span class="flex justify-between text-xs font-semibold tracking-wide text-base-content/50 uppercase">
            Group name
            <span class="font-normal normal-case">{{ groupName.length }}/{{ MAX_GROUP_NAME_LENGTH }}</span>
          </span>
          <input
            v-model="groupName"
            type="text"
            required
            :maxlength="MAX_GROUP_NAME_LENGTH"
            placeholder="e.g. Project Team"
            class="input w-full rounded-lg border-base-content/10 bg-background shadow-none focus:border-base-content/20 focus:outline-none focus-within:outline-none"
          />
        </label>

        <div class="flex min-h-0 flex-1 flex-col gap-2">
          <div class="flex items-baseline justify-between">
            <span class="text-xs font-semibold tracking-wide text-base-content/50 uppercase">Members</span>
            <span class="text-xs" :class="tooManyMembers ? 'text-error' : 'text-base-content/50'">
              {{ selectedCount }}/{{ MAX_INVITED_MEMBERS }} selected
            </span>
          </div>
          <FriendPicker
            v-model="selectedUserIds"
            v-model:search-query="searchQuery"
            no-friends-message="You can only create a group with your friends. Add friends in the Friends tab first."
          />
        </div>

        <p v-if="createError" class="text-sm text-error">{{ createError }}</p>
        <p
          v-else-if="whyCreateIsDisabled && !creating"
          class="text-sm"
          :class="tooManyMembers ? 'text-error' : 'text-base-content/50'"
        >
          {{ whyCreateIsDisabled }}
        </p>

        <div class="flex justify-end gap-2">
          <button type="button" class="ui-btn ui-btn-ghost" :disabled="creating" @click="close">Cancel</button>
          <button type="submit" class="ui-btn ui-btn-primary" :disabled="!canCreate">
            {{ creating ? 'Creating…' : 'Create group' }}
          </button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop">
        <button type="submit" aria-label="Close" :disabled="creating">close</button>
      </form>
    </dialog>
  </Teleport>
</template>

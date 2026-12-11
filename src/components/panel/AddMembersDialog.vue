<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { X } from '@lucide/vue'
import { useConversationStore } from '@/stores/conversations'
import { useRelationStore } from '@/stores/relations'
import { ApiError } from '@/utils/http'
import { MAX_GROUP_MEMBERS } from '@/utils/groupRules'
import FriendPicker from '@/components/shared/FriendPicker.vue'

const props = defineProps<{ conversationId: string }>()
const emit = defineEmits<{ close: [] }>()

const conversationStore = useConversationStore()
const relationStore = useRelationStore()

const dialog = useTemplateRef('dialog')
const searchQuery = ref('')
const selectedUserIds = ref<Set<string>>(new Set())
const adding = ref(false)
const addError = ref<string | null>(null)

const memberIds = computed(
  () => new Set(conversationStore.memberListOf(props.conversationId)?.map((member) => member.id)),
)
const idsToAdd = computed(() =>
  [...selectedUserIds.value].filter((id) => relationStore.friendIds.has(id) && !memberIds.value.has(id)),
)
const freeSpots = computed(() => Math.max(MAX_GROUP_MEMBERS - memberIds.value.size, 0))
const tooManySelected = computed(() => idsToAdd.value.length > freeSpots.value)
const canAdd = computed(() => idsToAdd.value.length > 0 && !tooManySelected.value && !adding.value)

function preventEscapeWhileAdding(event: Event) {
  if (adding.value) event.preventDefault()
}

async function addSelected() {
  if (!canAdd.value) return
  adding.value = true
  addError.value = null
  try {
    await conversationStore.addMembers(props.conversationId, idsToAdd.value)
    emit('close')
  } catch (e) {
    const error = ApiError.from(e)
    if (error.errorCode === 'user_deleted') {
      // The friend list leaves deleted accounts out, so reloading it drops them from the picker.
      await relationStore.fetchAll()
      addError.value = 'Someone you picked has deleted their account and was removed from the list.'
    } else {
      addError.value = error.message || "Couldn't add to the group."
    }
  } finally {
    adding.value = false
  }
}

onMounted(() => {
  dialog.value?.showModal()
  relationStore.fetchAll()
})
</script>

<template>
  <dialog ref="dialog" class="modal" aria-labelledby="add-members-title" @close="emit('close')" @cancel="preventEscapeWhileAdding">
    <form class="modal-box flex h-[36rem] max-h-[85dvh] flex-col gap-4 bg-sidebar p-5" @submit.prevent="addSelected">
      <div class="flex items-center justify-between">
        <h2 id="add-members-title" class="text-lg font-semibold">Add to group</h2>
        <button
          type="button"
          class="flex size-8 items-center justify-center rounded-full text-base-content/60 hover:bg-hover"
          aria-label="Close"
          :disabled="adding"
          @click="emit('close')"
        >
          <X class="size-4" aria-hidden="true" />
        </button>
      </div>

      <div class="flex min-h-0 flex-1 flex-col gap-2">
        <p class="text-xs" :class="tooManySelected ? 'text-error' : 'text-base-content/50'">
          {{ idsToAdd.length }} selected, {{ freeSpots }} of {{ MAX_GROUP_MEMBERS }} spots left
        </p>
        <FriendPicker
          v-model="selectedUserIds"
          v-model:search-query="searchQuery"
          :excluded-user-ids="memberIds"
          no-friends-message="You have no friends who aren't already in this group."
        />
      </div>

      <p v-if="addError" class="text-sm text-error" role="alert">{{ addError }}</p>

      <div class="flex justify-end gap-2">
        <button type="button" class="ui-btn ui-btn-ghost" :disabled="adding" @click="emit('close')">Cancel</button>
        <button type="submit" class="ui-btn ui-btn-primary" :disabled="!canAdd">
          {{ adding ? 'Adding…' : 'Add' }}
        </button>
      </div>
    </form>
    <form method="dialog" class="modal-backdrop">
      <button type="submit" aria-label="Close" :disabled="adding">close</button>
    </form>
  </dialog>
</template>

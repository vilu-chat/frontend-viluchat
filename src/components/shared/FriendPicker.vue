<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import { useRelationStore } from '@/stores/relations'
import SearchBar from '@/components/shared/SearchBar.vue'
import UserAvatar from '@/components/shared/UserAvatar.vue'

const props = defineProps<{ noFriendsMessage: string; excludedUserIds?: Set<string> }>()
const selectedUserIds = defineModel<Set<string>>({ required: true })
const searchQuery = defineModel<string>('searchQuery', { required: true })

const relationStore = useRelationStore()

const selectableFriends = computed(() =>
  relationStore.friendsByName
    .map((relation) => relation.user)
    .filter((person) => !props.excludedUserIds?.has(person.id)),
)

const matchingPeople = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return selectableFriends.value.filter(
    (person) =>
      !query ||
      person.display_name.toLowerCase().includes(query) ||
      (person.username ?? '').toLowerCase().includes(query),
  )
})

function toggleSelected(userId: string) {
  const next = new Set(selectedUserIds.value)
  if (!next.delete(userId)) next.add(userId)
  selectedUserIds.value = next
}
</script>

<template>
  <SearchBar v-model="searchQuery" placeholder="Search friends" />

  <div class="-mx-2 min-h-32 flex-1 overflow-y-auto">
    <p v-if="!relationStore.loaded && relationStore.loading" class="px-2 py-2 text-sm text-base-content/50">Loading…</p>
    <p v-else-if="relationStore.error && !relationStore.loaded" class="px-2 py-2 text-sm text-error">
      Couldn't load your friends.
      <button type="button" class="link" @click="relationStore.fetchAll">Retry</button>
    </p>
    <p v-else-if="!selectableFriends.length" class="px-2 py-2 text-sm text-base-content/50">{{ noFriendsMessage }}</p>
    <p v-else-if="!matchingPeople.length" class="px-2 py-2 text-sm text-base-content/50">No friends found.</p>
    <ul v-else>
      <li v-for="person in matchingPeople" :key="person.id">
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-hover-subtle"
          :aria-pressed="selectedUserIds.has(person.id)"
          @click="toggleSelected(person.id)"
        >
          <UserAvatar :name="person.display_name" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">{{ person.display_name }}</span>
            <span v-if="person.username" class="block truncate text-sm text-base-content/50">@{{ person.username }}</span>
          </span>
          <span
            class="flex size-5 shrink-0 items-center justify-center rounded-full border"
            :class="selectedUserIds.has(person.id) ? 'border-primary bg-primary text-primary-content' : 'border-base-content/30'"
            aria-hidden="true"
          >
            <Check v-if="selectedUserIds.has(person.id)" class="size-3" :stroke-width="3" />
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

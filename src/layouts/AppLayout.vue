<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AttachmentActionDialogs from '@/components/chat/AttachmentActionDialogs.vue'
import AppSidebar from '@/components/sidebar/AppSidebar.vue'
import { useConversationPanel } from '@/composables/useConversationPanel'
import { isNarrowerThanDesktop, isPhoneWidth } from '@/composables/useScreenSize'
import { useSidebar } from '@/composables/useSidebar'
import { startRealtime, stopRealtime } from '@/lib/realtime'
import { useRelationStore } from '@/stores/relations'
import { useUserStore } from '@/stores/users'

const users = useUserStore()
const relations = useRelationStore()
const route = useRoute()
const router = useRouter()
const { activeTab, close: closePanel } = useConversationPanel()
const panelIsVisible = computed(() => !!activeTab.value && !!route.params.id)
const sidebar = useSidebar()
const sidebarCoversContent = computed(() => isPhoneWidth.value && sidebar.isOpen.value)
const panelCoversContent = computed(() => isPhoneWidth.value && panelIsVisible.value)

watch(
  [() => route.name, () => route.params.id, isPhoneWidth],
  ([routeName, conversationId, onPhone]) => {
    if (!onPhone || routeName !== 'chats') return
    if (conversationId) sidebar.close()
    else sidebar.open()
  },
  { immediate: true },
)

watch(
  () => route.params.id,
  () => {
    if (isNarrowerThanDesktop.value) closePanel()
  },
)

onMounted(async () => {
  const currentUserLoaded = users.fetchCurrentUser()
  relations.loadIfNeeded()
  await currentUserLoaded
  // The layout only exists while logged in. Without a configured gateway this does nothing.
  startRealtime({
    openConversationId: () => (route.name === 'chats' ? (route.params.id as string | undefined) : undefined),
    leftConversation: () => void router.replace({ name: 'chats' }),
  })
})

onUnmounted(stopRealtime)
</script>

<template>
  <div class="h-full overflow-hidden text-base-content" :data-safe-area-bg="sidebarCoversContent ? 'sidebar' : 'chat'">
    <div class="relative flex h-full overflow-hidden bg-background">
      <aside
        v-show="sidebar.isOpen.value"
        class="flex w-70 shrink-0 flex-col border-r border-border bg-sidebar max-md:absolute max-md:inset-0 max-md:z-20 max-md:w-full 2xl:w-80"
      >
        <AppSidebar />
      </aside>

      <main :inert="sidebarCoversContent || panelCoversContent" class="flex min-w-0 flex-1 flex-col">
        <RouterView v-slot="{ Component }">
          <component :is="Component" v-if="Component" />
          <div v-else class="flex flex-1 items-center justify-center text-base-content/50">
            Main content (no view yet)
          </div>
        </RouterView>
      </main>

      <RouterView v-slot="{ Component }" name="panel">
        <template v-if="Component && panelIsVisible">
          <div class="absolute inset-0 z-10 bg-black/50 lg:hidden" aria-hidden="true" @click="closePanel" />
          <aside
            :inert="sidebarCoversContent"
            class="flex w-80 shrink-0 flex-col border-l border-border bg-sidebar max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-10 max-sm:w-full 2xl:w-96"
          >
            <component :is="Component" />
          </aside>
        </template>
      </RouterView>

      <AttachmentActionDialogs />
    </div>
  </div>
</template>

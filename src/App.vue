<script setup lang="ts">
import OfflineNotice from '@/components/shared/OfflineNotice.vue'
import UpdatePrompt from '@/components/shared/UpdatePrompt.vue'
</script>

<template>
  <div class="flex h-dvh flex-col bg-sidebar has-[[data-safe-area-bg=chat]]:bg-chat pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
    <OfflineNotice />
    <UpdatePrompt />
    <div class="min-h-0 flex-1 overflow-y-auto">
      <RouterView />
    </div>
  </div>
</template>

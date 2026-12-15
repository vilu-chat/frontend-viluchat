<script setup lang="ts">
import { useOnlineStatus } from '@/composables/useOnlineStatus'
import { realtimeReconnecting } from '@/lib/realtime'

const isOnline = useOnlineStatus()
</script>

<template>
  <p v-if="!isOnline" role="status" class="shrink-0 bg-warning px-3 py-1 text-center text-xs font-semibold text-warning-content">
    You're offline
  </p>
  <p v-else-if="realtimeReconnecting" role="status" class="shrink-0 bg-base-200 px-3 py-1 text-center text-xs text-base-content/70">
    Reconnecting… new messages may be delayed
  </p>
</template>

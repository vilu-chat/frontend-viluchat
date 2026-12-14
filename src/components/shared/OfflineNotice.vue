<script setup lang="ts">
import { useOnlineStatus } from '@/composables/useOnlineStatus'

const isOnline = useOnlineStatus()
</script>

<template>
  <p v-if="!isOnline" role="status" class="shrink-0 bg-warning px-3 py-1 text-center text-xs font-semibold text-warning-content">
    You're offline
  </p>
</template>

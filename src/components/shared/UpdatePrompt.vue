<script setup lang="ts">
import { applyUpdate, updateAvailable } from '@/lib/appUpdate'
</script>

<template>
  <div v-if="updateAvailable" role="status" class="flex shrink-0 items-center justify-center gap-3 bg-primary px-3 py-1.5 text-sm text-primary-content">
    A new version is available.
    <button type="button" class="rounded-md bg-primary-content/20 px-2.5 py-0.5 font-semibold transition-colors hover:bg-primary-content/30" @click="applyUpdate">
      Reload
    </button>
  </div>
</template>

<script setup lang="ts">
const tryAgain = () => window.location.reload()
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center bg-background p-4 text-base-content">
    <section class="w-full max-w-sm rounded-xl border border-border bg-sidebar p-6 text-center shadow-lg">
      <h1 class="text-lg font-semibold">Can't start ViLuChat</h1>
      <p class="mt-1 text-sm text-base-content/60">Check your connection and try again.</p>
      <button type="button" class="ui-btn ui-btn-primary mt-6 w-full" @click="tryAgain">Try again</button>
    </section>
  </main>
</template>

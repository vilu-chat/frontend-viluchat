<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useOnlineStatus } from '@/composables/useOnlineStatus'
import { login, register } from '@/lib/auth'
import type { LogoutReason } from '@/types/auth'

const route = useRoute()
const isOnline = useOnlineStatus()

const redirecting = ref(false)
const loginError = ref<string | null>(null)

const reasonMessages: Record<LogoutReason, string> = {
  expired: 'Your session ended. Log in again to continue.',
  account_deleted: 'That account has been deleted.',
}
const reason = computed(() => reasonMessages[route.query.reason as LogoutReason] ?? null)

/** Only same-app paths, so `?redirect=` can't send the user to another site. */
const redirectTo = computed(() => {
  const target = route.query.redirect
  return typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : '/'
})

async function go(action: typeof login) {
  if (redirecting.value) return
  redirecting.value = true
  loginError.value = null
  try {
    await action(redirectTo.value)
  } catch (e) {
    loginError.value = e instanceof Error ? e.message : String(e)
    redirecting.value = false
  }
}
</script>

<template>
  <main class="flex min-h-full items-center justify-center bg-background p-4 text-base-content">
    <section
      aria-labelledby="login-heading"
      class="w-full max-w-sm rounded-xl border border-border bg-sidebar p-6 shadow-lg"
    >
      <h1 id="login-heading" class="text-lg font-semibold">Log in to Viluchat</h1>
      <p class="mt-1 text-sm text-base-content/60">You will be sent to the sign-in page.</p>

      <p v-if="reason" role="status" class="mt-4 rounded-lg bg-warning/15 px-3 py-2 text-sm text-warning">
        {{ reason }}
      </p>
      <p v-if="loginError" role="alert" class="mt-4 rounded-lg bg-error/15 px-3 py-2 text-sm text-error">
        {{ loginError }}
      </p>

      <p v-if="!isOnline" class="mt-4 text-sm text-base-content/60">You need to be online to log in.</p>

      <div class="mt-6 flex flex-col gap-2">
        <button
          type="button"
          class="ui-btn ui-btn-primary w-full"
          :disabled="redirecting || !isOnline"
          :aria-busy="redirecting"
          @click="go(login)"
        >
          <span v-if="redirecting" class="loading loading-sm loading-spinner" aria-hidden="true" />
          Log in
        </button>
        <button type="button" class="ui-btn ui-btn-ghost w-full bg-hover" :disabled="redirecting || !isOnline" @click="go(register)">
          Create account
        </button>
      </div>
    </section>
  </main>
</template>

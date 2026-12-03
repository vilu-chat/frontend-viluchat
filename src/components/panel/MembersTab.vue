<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { LogOut, UserPlus } from '@lucide/vue'
import { useConversationPanel } from '@/composables/useConversationPanel'
import { useConversationStore } from '@/stores/conversations'
import { useFileStore } from '@/stores/files'
import { useMessageStore } from '@/stores/messages'
import type { MemberListEntry } from '@/types/chat'
import { ApiError } from '@/utils/http'
import ConfirmDialog from '@/components/shared/ConfirmDialog.vue'
import MemberRow from '@/components/panel/MemberRow.vue'
import AddMembersDialog from '@/components/panel/AddMembersDialog.vue'

const props = defineProps<{ conversationId: string }>()

const router = useRouter()
const conversationStore = useConversationStore()
const messageStore = useMessageStore()
const fileStore = useFileStore()
const panel = useConversationPanel()

const conversation = computed(() => conversationStore.getById(props.conversationId))
const isGroup = computed(() => conversation.value?.type === 'group')
const members = computed(() => conversationStore.memberListOf(props.conversationId) ?? [])
const currentUserIsAdmin = computed(() => conversationStore.currentUserRoleIn(props.conversationId) === 'admin')
const whyCannotLeave = computed(() => conversationStore.whyCurrentUserCannotLeave(props.conversationId))
const currentUserIsLastMember = computed(() => members.value.length === 1)

type PendingAction = { kind: 'leave' } | { kind: 'promote'; member: MemberListEntry } | { kind: 'kick'; member: MemberListEntry }

const pendingAction = ref<PendingAction | null>(null)
const busy = ref(false)
const addingMembers = ref(false)
const actionError = ref<string | null>(null)

const dialogText = computed(() => {
  const action = pendingAction.value
  if (action?.kind === 'promote') {
    return {
      title: `Make ${action.member.name} an admin?`,
      message: 'Admins can promote other members. This cannot be undone yet.',
      confirmLabel: 'Make admin',
      danger: false,
    }
  }
  if (action?.kind === 'kick') {
    return {
      title: `Remove ${action.member.name}?`,
      message: `${action.member.name} will lose access to this group and its messages.`,
      confirmLabel: 'Remove',
      danger: true,
    }
  }
  return {
    title: 'Leave group?',
    message: currentUserIsLastMember.value
      ? "You're the last member. Leaving deletes the group."
      : "You won't see this group or its messages anymore.",
    confirmLabel: 'Leave group',
    danger: true,
  }
})

function askToPromote(member: MemberListEntry) {
  actionError.value = null
  pendingAction.value = { kind: 'promote', member }
}

function askToKick(member: MemberListEntry) {
  actionError.value = null
  pendingAction.value = { kind: 'kick', member }
}

function askToLeave() {
  actionError.value = null
  pendingAction.value = { kind: 'leave' }
}

function dismissDialog() {
  if (!busy.value) pendingAction.value = null
}

async function messageMember(userId: string) {
  busy.value = true
  try {
    const direct = await conversationStore.openDirect(userId)
    router.push({ name: 'chats', params: { id: direct.id } })
  } catch (e) {
    actionError.value = ApiError.from(e).message || "Couldn't open the conversation."
  } finally {
    busy.value = false
  }
}

async function confirmPendingAction() {
  const action = pendingAction.value
  if (!action) return
  busy.value = true
  actionError.value = null
  try {
    if (action.kind === 'promote') {
      await conversationStore.promoteToAdmin(props.conversationId, action.member.id)
      pendingAction.value = null
    } else if (action.kind === 'kick') {
      await conversationStore.kickMember(props.conversationId, action.member.id)
      pendingAction.value = null
    } else {
      await conversationStore.leaveGroup(props.conversationId)
      messageStore.forget(props.conversationId)
      fileStore.forget(props.conversationId)
      pendingAction.value = null
      panel.close()
      router.push({ name: 'chats' })
    }
  } catch (e) {
    actionError.value = ApiError.from(e).message || 'Something went wrong.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="pt-3 pr-14 pb-3 pl-4">
      <h2 class="text-2xl font-bold">Members</h2>
      <p class="text-sm text-base-content/50">{{ members.length }} {{ members.length === 1 ? 'person' : 'people' }}</p>
    </div>

    <p v-if="actionError && !pendingAction" class="px-4 pb-2 text-sm text-error" role="alert">{{ actionError }}</p>

    <div class="min-h-0 flex-1 overflow-y-auto px-3">
      <ul>
        <li v-for="member in members" :key="member.id">
          <MemberRow
            :member="member"
            :has-menu="isGroup && !member.isCurrentUser"
            :can-promote="currentUserIsAdmin && member.role === 'member'"
            :can-kick="currentUserIsAdmin && member.role === 'member'"
            :busy="busy"
            @message="messageMember(member.id)"
            @promote="askToPromote(member)"
            @kick="askToKick(member)"
          />
        </li>
      </ul>

      <button
        v-if="isGroup && members.length"
        type="button"
        class="ui-btn mt-3 mb-2 w-full bg-base-content/5 py-2.5 hover:bg-hover"
        @click="addingMembers = true"
      >
        <UserPlus class="size-4" aria-hidden="true" />
        Add to group
      </button>
    </div>

    <div v-if="isGroup" class="flex flex-col gap-2 p-4">
      <button type="button" class="ui-btn ui-btn-ghost w-full" :disabled="!!whyCannotLeave" @click="askToLeave">
        <LogOut class="size-4" aria-hidden="true" />
        Leave group
      </button>
      <p v-if="whyCannotLeave" class="text-center text-xs text-base-content/50">{{ whyCannotLeave }}</p>
    </div>

    <AddMembersDialog
      v-if="addingMembers"
      :key="conversationId"
      :conversation-id="conversationId"
      @close="addingMembers = false"
    />

    <ConfirmDialog
      :open="!!pendingAction"
      :title="dialogText.title"
      :message="dialogText.message"
      :confirm-label="dialogText.confirmLabel"
      :danger="dialogText.danger"
      :busy="busy"
      :error="actionError"
      @confirm="confirmPendingAction"
      @cancel="dismissDialog"
    />
  </div>
</template>

import { ref } from 'vue'

export type ConversationPanelTab = 'members' | 'files'

const activeTab = ref<ConversationPanelTab | null>(null)

export function useConversationPanel() {
  return {
    activeTab,
    toggle: (tab: ConversationPanelTab) => (activeTab.value = activeTab.value === tab ? null : tab),
    show: (tab: ConversationPanelTab) => (activeTab.value = tab),
    close: () => (activeTab.value = null),
  }
}

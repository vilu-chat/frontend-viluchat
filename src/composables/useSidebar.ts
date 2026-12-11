import { ref } from 'vue'

const isOpen = ref(true)

export function useSidebar() {
  return {
    isOpen,
    open: () => (isOpen.value = true),
    close: () => (isOpen.value = false),
  }
}

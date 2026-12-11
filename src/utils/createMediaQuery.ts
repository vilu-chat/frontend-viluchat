import { readonly, ref } from 'vue'

export function createMediaQuery(query: string) {
  const mediaQueryList = window.matchMedia(query)
  const matches = ref(mediaQueryList.matches)
  mediaQueryList.addEventListener('change', (event) => (matches.value = event.matches))
  return readonly(matches)
}

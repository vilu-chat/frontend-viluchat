import { createMediaQuery } from '@/utils/createMediaQuery'

export const isPhoneWidth = createMediaQuery('(width < 48rem)')
export const isNarrowerThanDesktop = createMediaQuery('(width < 64rem)')

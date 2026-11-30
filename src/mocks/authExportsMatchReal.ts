import type * as RealAuth from '@/lib/auth'
import type * as MockAuth from '@/mocks/auth.mock'

type IsSameSet<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

export const mockAuthHasSameExportsAsRealAuth: IsSameSet<keyof typeof RealAuth, keyof typeof MockAuth> = true

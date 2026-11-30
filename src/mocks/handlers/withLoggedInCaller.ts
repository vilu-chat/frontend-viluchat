import { delay } from 'msw'
import type { HttpResponseResolver, PathParams } from 'msw'
import { db } from '@/mocks/db'
import { getLoggedInUserId } from '@/mocks/session'
import { accountDeleted, errorResponse, unauthorized } from '@/mocks/handlers/responses'

const BASE_LATENCY_MS = 120
const SLOW_LATENCY_MS = 2000

type ResolverInfo<Params extends PathParams> = Parameters<HttpResponseResolver<Params>>[0]
type CallerResolver<Params extends PathParams> = (
  info: ResolverInfo<Params> & { callerId: string },
) => Response | Promise<Response>

async function simulateNetworkFromUrlFlag(): Promise<Response | null> {
  await delay(BASE_LATENCY_MS)
  const networkMode = new URLSearchParams(window.location.search).get('mock')
  if (networkMode === 'slow') await delay(SLOW_LATENCY_MS)
  if (networkMode === '500') return errorResponse(500, 'Internal Server Error', 'Simulated failure')
  return null
}

function authenticateLoggedInUser(): { callerId: string } | { rejection: Response } {
  const callerId = getLoggedInUserId()
  const caller = callerId ? db.users.find((user) => user.id === callerId) : undefined
  if (!caller) return { rejection: unauthorized() }
  if (caller.deleted) return { rejection: accountDeleted() }
  return { callerId: caller.id }
}

export function withLoggedInCaller<Params extends PathParams = PathParams>(
  resolve: CallerResolver<Params>,
): HttpResponseResolver<Params> {
  return async (info) => {
    const simulatedFailure = await simulateNetworkFromUrlFlag()
    if (simulatedFailure) return simulatedFailure

    const auth = authenticateLoggedInUser()
    if ('rejection' in auth) return auth.rejection
    return resolve({ ...info, callerId: auth.callerId })
  }
}

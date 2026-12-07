import { HttpResponse } from 'msw'
import type { ApiErrorBody } from '@/types/api'

export function errorResponse(status: number, statusName: string, message: string, extra: Partial<ApiErrorBody> = {}) {
  return HttpResponse.json<ApiErrorBody>({ code: status, status: statusName, message, ...extra }, { status })
}

export const notFound = (resourceName: string) => errorResponse(404, 'Not Found', `${resourceName} not found`)
export const forbidden = (message: string) => errorResponse(403, 'Forbidden', message)
export const conflict = (message: string) => errorResponse(409, 'Conflict', message)
export const badRequest = (message: string) => errorResponse(400, 'Bad Request', message)
export const unauthorized = () => errorResponse(401, 'Unauthorized', 'Missing or invalid token')
export const accountDeleted = () => errorResponse(403, 'Forbidden', 'Account deleted', { error_code: 'account_deleted' })

export const recipientDeleted = () =>
  errorResponse(409, 'Conflict', 'The other user has deleted their account.', { error_code: 'recipient_deleted' })
export const userDeleted = () =>
  errorResponse(409, 'Conflict', 'A deleted user cannot be added to a conversation.', { error_code: 'user_deleted' })

export const validationError = (field: string, problem: string) =>
  errorResponse(422, 'Unprocessable Entity', 'Validation error', { errors: { json: { [field]: [problem] } } })

export const noContent = () => new HttpResponse(null, { status: 204 })

export function paginateByOffset<T>(items: T[], cursor: string | null, limit: number) {
  const offset = Number(cursor ?? 0)
  const page = items.slice(offset, offset + limit)
  const nextCursor = offset + limit < items.length ? String(offset + limit) : null
  return { page, nextCursor }
}

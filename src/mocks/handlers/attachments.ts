import { HttpResponse, http } from 'msw'
import type { AttachmentFolderUpdate, UploadUrlRequest, UploadUrlResponse } from '@/types/api'
import { db, saveDb } from '@/mocks/db'
import {
  CONVERSATION_STORAGE_QUOTA_BYTES,
  MAX_FILE_BYTES,
  MOCK_FILES_PATH,
  UPLOAD_URL_LIFETIME_SECONDS,
  isExpired,
  signedUploadUrl,
  storageUsedBy,
  storedObjects,
  toAttachment,
} from '@/mocks/files'
import { findConversationOfMember, findMember, hasDeletedRecipient } from '@/mocks/handlers/conversations'
import { errorResponse, forbidden, noContent, notFound, recipientDeleted, validationError } from '@/mocks/handlers/responses'
import { withLoggedInCaller } from '@/mocks/handlers/withLoggedInCaller'
import { isInlineImage } from '@/utils/attachmentRules'

const CONVERSATIONS_URL = '*/api/v1/conversations'
const MOCK_FILES_URL = `*${MOCK_FILES_PATH}*`
const FILE_NAME_MAX_LENGTH = 255
const CONTENT_TYPE_MAX_LENGTH = 100
const PLAIN_CONTENT_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/

type ConversationParams = { conversationId: string }
type AttachmentParams = ConversationParams & { attachmentId: string }

const contentTooLarge = (message: string) => errorResponse(413, 'Content Too Large', message)

const findAttachmentInConversation = (conversationId: string, attachmentId: string) =>
  db.attachments.find((attachment) => attachment.id === attachmentId && attachment.conversation_id === conversationId)

function validateUploadRequest({ file_name, content_type, size_bytes }: UploadUrlRequest) {
  if (!file_name || file_name.length > FILE_NAME_MAX_LENGTH || CONTROL_CHARACTERS.test(file_name)) {
    return validationError('file_name', `Length must be 1–${FILE_NAME_MAX_LENGTH} without control characters.`)
  }
  if (!content_type || content_type.length > CONTENT_TYPE_MAX_LENGTH || !PLAIN_CONTENT_TYPE.test(content_type)) {
    return validationError('content_type', 'Must be a lowercase type/subtype without parameters.')
  }
  if (!Number.isInteger(size_bytes) || size_bytes < 1) return validationError('size_bytes', 'Must be at least 1.')
  return null
}

const uploadUrlHandler = http.post(
  `${CONVERSATIONS_URL}/:conversationId/attachments/upload-url`,
  withLoggedInCaller<ConversationParams>(async ({ params: { conversationId }, request, callerId }) => {
    const conversation = findConversationOfMember(conversationId, callerId)
    if (!conversation) return notFound('Conversation')
    if (hasDeletedRecipient(callerId, conversation)) return recipientDeleted()
    const uploadRequest = (await request.json()) as UploadUrlRequest
    const invalid = validateUploadRequest(uploadRequest)
    if (invalid) return invalid

    if (uploadRequest.size_bytes > MAX_FILE_BYTES) return contentTooLarge('The file is larger than the 25 MiB limit.')
    if (storageUsedBy(conversationId) + uploadRequest.size_bytes > CONVERSATION_STORAGE_QUOTA_BYTES) {
      return contentTooLarge("This conversation's file storage is full.")
    }

    const objectKey = `attachments/${conversationId}/${callerId}/${crypto.randomUUID()}`
    return HttpResponse.json<UploadUrlResponse>({
      upload_url: signedUploadUrl(objectKey, uploadRequest.content_type),
      object_key: objectKey,
      expires_in: UPLOAD_URL_LIFETIME_SECONDS,
      headers: { 'Content-Type': uploadRequest.content_type },
    })
  }),
)

const objectKeyOf = (request: Request) => decodeURIComponent(new URL(request.url).pathname.slice(MOCK_FILES_PATH.length))

/** Stands in for RustFS. Rejects what the real signature check would reject. */
const storageHandlers = [
  http.put(MOCK_FILES_URL, async ({ request }) => {
    const query = new URL(request.url).searchParams
    const signedContentType = query.get('ct')
    if (request.headers.has('Authorization')) return new HttpResponse('Signature mismatch: Authorization sent', { status: 403 })
    if (isExpired(query.get('expires'))) return new HttpResponse('Request has expired', { status: 403 })
    if (request.headers.get('Content-Type') !== signedContentType) {
      return new HttpResponse('Signature mismatch: Content-Type', { status: 403 })
    }
    storedObjects.set(objectKeyOf(request), { blob: await request.blob(), contentType: signedContentType! })
    return new HttpResponse(null, { status: 200 })
  }),

  http.get(MOCK_FILES_URL, ({ request }) => {
    if (isExpired(new URL(request.url).searchParams.get('expires'))) return new HttpResponse('Request has expired', { status: 403 })
    const objectKey = objectKeyOf(request)
    const attachment = db.attachments.find((candidate) => candidate.object_key === objectKey)
    const stored = storedObjects.get(objectKey)
    if (!stored) {
      const placeholder = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="100%" height="100%" fill="#667"/><text x="50%" y="50%" fill="#fff" text-anchor="middle">file gone after reload</text></svg>'
      return new HttpResponse(placeholder, { headers: { 'Content-Type': 'image/svg+xml' } })
    }
    const inline = attachment ? isInlineImage(attachment.content_type) : false
    const disposition = inline ? 'inline' : `attachment; filename="${encodeURIComponent(attachment?.file_name ?? 'file')}"`
    return new HttpResponse(stored.blob, { headers: { 'Content-Type': stored.contentType, 'Content-Disposition': disposition } })
  }),
]

const attachmentHandlers = [
  http.get(
    `${CONVERSATIONS_URL}/:conversationId/attachments/:attachmentId`,
    withLoggedInCaller<AttachmentParams>(({ params: { conversationId, attachmentId }, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const attachment = findAttachmentInConversation(conversationId, attachmentId)
      return attachment ? HttpResponse.json(toAttachment(attachment)) : notFound('Attachment')
    }),
  ),

  http.patch(
    `${CONVERSATIONS_URL}/:conversationId/attachments/:attachmentId`,
    withLoggedInCaller<AttachmentParams>(async ({ params: { conversationId, attachmentId }, request, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const attachment = findAttachmentInConversation(conversationId, attachmentId)
      if (!attachment) return notFound('Attachment')

      const body = (await request.json()) as Partial<AttachmentFolderUpdate>
      if (!('folder_id' in body)) return validationError('folder_id', 'Missing data for required field.')
      const folderId = body.folder_id ?? null
      const folderExists = db.folders.some((folder) => folder.id === folderId && folder.conversation_id === conversationId)
      if (folderId !== null && !folderExists) return notFound('Folder')

      attachment.folder_id = folderId
      saveDb()
      return HttpResponse.json(toAttachment(attachment))
    }),
  ),

  http.delete(
    `${CONVERSATIONS_URL}/:conversationId/attachments/:attachmentId`,
    withLoggedInCaller<AttachmentParams>(({ params: { conversationId, attachmentId }, callerId }) => {
      const conversation = findConversationOfMember(conversationId, callerId)
      if (!conversation) return notFound('Conversation')
      const attachment = findAttachmentInConversation(conversationId, attachmentId)
      if (!attachment) return notFound('Attachment')

      const isOwner = attachment.owner_id === callerId
      const isAdmin = findMember(conversation, callerId)!.role === 'admin'
      if (!isOwner && !isAdmin) return forbidden('Only the sender or a group admin can delete this file.')

      db.attachments = db.attachments.filter((candidate) => candidate.id !== attachmentId)
      storedObjects.delete(attachment.object_key)

      const message = db.messages.find((candidate) => candidate.id === attachment.message_id)
      const hasFilesLeft = db.attachments.some((candidate) => candidate.message_id === attachment.message_id)
      if (message && !message.body?.trim() && !hasFilesLeft) {
        message.body = null
        message.deleted_at = new Date().toISOString()
      }
      saveDb()
      return noContent()
    }),
  ),
]

export const attachmentAndStorageHandlers = [uploadUrlHandler, ...attachmentHandlers, ...storageHandlers]

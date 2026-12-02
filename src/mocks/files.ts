import type { Attachment, AttachmentMeta, Folder, Message, MessageKind, MessagePreviewDto } from '@/types/api'
import { db } from '@/mocks/db'
import type { MockAttachment, MockFolder, MockMessage } from '@/mocks/seed'
import { isInlineImage } from '@/utils/attachmentRules'

export const MOCK_FILES_PATH = '/mock-files/'
export const UPLOAD_URL_LIFETIME_SECONDS = 300
export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const CONVERSATION_STORAGE_QUOTA_BYTES = 500 * 1024 * 1024

const DEFAULT_DOWNLOAD_URL_LIFETIME_SECONDS = 600
const DOWNLOAD_LIFETIME_URL_FLAG = 'mock-download-ttl'

interface StoredObject {
  blob: Blob
  contentType: string
}

/** The bytes of uploaded files. Memory only: localStorage is too small, so files vanish on reload. */
export const storedObjects = new Map<string, StoredObject>()

const nowInSeconds = () => Math.floor(Date.now() / 1000)

/** `?mock-download-ttl=5` makes download links expire after 5 seconds, to exercise the refresh path. */
function downloadUrlLifetimeSeconds(): number {
  const flag = new URLSearchParams(window.location.search).get(DOWNLOAD_LIFETIME_URL_FLAG)
  return flag ? Number(flag) : DEFAULT_DOWNLOAD_URL_LIFETIME_SECONDS
}

function signedUrl(objectKey: string, params: Record<string, string>): string {
  const url = new URL(`${MOCK_FILES_PATH}${objectKey}`, window.location.origin)
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
  return url.toString()
}

export const signedUploadUrl = (objectKey: string, contentType: string) =>
  signedUrl(objectKey, { ct: contentType, expires: String(nowInSeconds() + UPLOAD_URL_LIFETIME_SECONDS) })

const signedDownloadUrl = (objectKey: string) =>
  signedUrl(objectKey, { expires: String(nowInSeconds() + downloadUrlLifetimeSeconds()) })

export const isExpired = (expiresInSeconds: string | null) => nowInSeconds() > Number(expiresInSeconds ?? 0)

function withoutObjectKey({ object_key: _objectKey, ...meta }: MockAttachment): AttachmentMeta {
  return meta
}

export const toAttachment = (attachment: MockAttachment): Attachment => ({
  ...withoutObjectKey(attachment),
  url: signedDownloadUrl(attachment.object_key),
})

export const attachmentsOfMessage = (messageId: string) => db.attachments.filter((attachment) => attachment.message_id === messageId)

export const toMessage = (message: MockMessage): Message => ({
  ...message,
  attachments: attachmentsOfMessage(message.id).map(toAttachment),
})

export const toMessagePreview = (message: MockMessage): MessagePreviewDto => ({
  ...message,
  attachments: attachmentsOfMessage(message.id).map(withoutObjectKey),
})

export function deriveKind(files: { content_type: string }[]): MessageKind {
  if (!files.length) return 'text'
  return files.every((file) => isInlineImage(file.content_type)) ? 'image' : 'file'
}

export const toFolder = (folder: MockFolder): Folder => ({
  ...folder,
  attachment_count: db.attachments.filter((attachment) => attachment.folder_id === folder.id).length,
})

export const storageUsedBy = (conversationId: string) =>
  db.attachments
    .filter((attachment) => attachment.conversation_id === conversationId)
    .reduce((total, attachment) => total + attachment.size_bytes, 0)

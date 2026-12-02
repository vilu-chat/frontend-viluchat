export const MAX_FILE_BYTES = 25 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_MESSAGE = 10
export const FOLDER_NAME_MAX_LENGTH = 25

const UNKNOWN_CONTENT_TYPE = 'application/octet-stream'
const INLINE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp'])

export function isInlineImage(contentType: string): boolean {
  return INLINE_IMAGE_TYPES.has(contentType)
}

/** The server accepts a plain lowercase `type/subtype` only. */
export function normalizeContentType(fileType: string): string {
  const withoutParameters = fileType.split(';')[0]!.trim().toLowerCase()
  return withoutParameters || UNKNOWN_CONTENT_TYPE
}

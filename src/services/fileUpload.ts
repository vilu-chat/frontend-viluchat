import { requestUpload } from '@/services/messageService'
import type { AttachmentCreate, UploadUrlResponse } from '@/types/api'
import { isInlineImage, normalizeContentType } from '@/utils/attachmentRules'
import { ApiError } from '@/utils/http'

const FORBIDDEN = 403
const MAX_IMAGE_DIMENSION = 20000

interface ImageDimensions {
  width: number
  height: number
}

/** Null when the browser can't decode the image or the server would reject its size. */
async function readImageDimensions(file: File): Promise<ImageDimensions | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const { width, height } = bitmap
    bitmap.close()
    const withinServerLimit = Math.max(width, height) <= MAX_IMAGE_DIMENSION && Math.min(width, height) >= 1
    return withinServerLimit ? { width, height } : null
  } catch {
    return null
  }
}

/** Plain XHR without the auth wrapper: the signature is in the query string and an Authorization header would break it. */
function putToStorage(
  upload: UploadUrlResponse,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('PUT', upload.upload_url)
    for (const [name, value] of Object.entries(upload.headers)) request.setRequestHeader(name, value)

    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve()
      else reject(new ApiError(request.status, `Upload failed (${request.status})`))
    }
    request.onerror = () => reject(new ApiError(0, 'Upload failed: network error'))
    request.onabort = () =>
      reject(new ApiError(0, 'Upload aborted', undefined, { cause: new DOMException('Aborted', 'AbortError') }))

    signal?.addEventListener('abort', () => request.abort(), { once: true })
    if (signal?.aborted) return request.abort()
    request.send(file)
  })
}

export async function uploadFile(
  conversationId: string,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<AttachmentCreate> {
  const contentType = normalizeContentType(file.type)
  const dimensions = isInlineImage(contentType) ? await readImageDimensions(file) : null
  const uploadRequest = { file_name: file.name, content_type: contentType, size_bytes: file.size }

  let upload = await requestUpload(conversationId, uploadRequest, signal)
  try {
    await putToStorage(upload, file, onProgress, signal)
  } catch (e) {
    const urlExpired = e instanceof ApiError && e.status === FORBIDDEN
    if (!urlExpired) throw e
    upload = await requestUpload(conversationId, uploadRequest, signal)
    await putToStorage(upload, file, onProgress, signal)
  }

  return { object_key: upload.object_key, ...uploadRequest, ...dimensions }
}

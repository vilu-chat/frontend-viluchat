import { requestUpload } from '@/services/messageService'
import type { AttachmentCreate, UploadUrlRequest, UploadUrlResponse } from '@/types/api'
import { isInlineImage, normalizeContentType } from '@/utils/attachmentRules'
import { ApiError } from '@/utils/http'

const FORBIDDEN = 403
const MAX_IMAGE_DIMENSION = 20000

interface ImageDimensions {
  width: number
  height: number
}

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

const abortedUploadError = () =>
  new ApiError(0, 'Upload aborted', undefined, { cause: new DOMException('Aborted', 'AbortError') })

// No auth wrapper: an Authorization header would break the signed URL.
function putToStorage(
  upload: UploadUrlResponse,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    // XHR fires no abort event before send(), so the promise would never settle.
    if (signal?.aborted) return reject(abortedUploadError())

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
    request.onabort = () => reject(abortedUploadError())

    signal?.addEventListener('abort', () => request.abort(), { once: true })
    request.send(file)
  })
}

async function uploadWithOneRetryOnExpiredUrl(
  conversationId: string,
  uploadRequest: UploadUrlRequest,
  file: File,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<UploadUrlResponse> {
  const attemptUpload = async () => {
    const upload = await requestUpload(conversationId, uploadRequest, signal)
    await putToStorage(upload, file, onProgress, signal)
    return upload
  }

  try {
    return await attemptUpload()
  } catch (e) {
    const urlExpired = e instanceof ApiError && e.status === FORBIDDEN
    if (!urlExpired) throw e
    return attemptUpload()
  }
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

  const upload = await uploadWithOneRetryOnExpiredUrl(conversationId, uploadRequest, file, onProgress, signal)

  return { object_key: upload.object_key, ...uploadRequest, ...dimensions }
}

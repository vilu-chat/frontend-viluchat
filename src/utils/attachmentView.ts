import type { Attachment } from '@/types/api'
import type { MessageAttachmentView, OutgoingAttachment } from '@/types/chat'
import { normalizeContentType } from '@/utils/attachmentRules'

export function viewOfConfirmedFile(attachment: Attachment): MessageAttachmentView {
  return {
    key: attachment.id,
    fileName: attachment.file_name,
    contentType: attachment.content_type,
    sizeBytes: attachment.size_bytes,
    width: attachment.width,
    height: attachment.height,
    downloadOrPreviewUrl: attachment.url,
    confirmedAttachment: attachment,
  }
}

export function viewOfUploadingFile(outgoingFile: OutgoingAttachment): MessageAttachmentView {
  return {
    key: outgoingFile.localId,
    fileName: outgoingFile.file.name,
    contentType: normalizeContentType(outgoingFile.file.type),
    sizeBytes: outgoingFile.file.size,
    width: outgoingFile.uploaded?.width ?? null,
    height: outgoingFile.uploaded?.height ?? null,
    downloadOrPreviewUrl: outgoingFile.previewObjectUrl,
    uploadedFraction: outgoingFile.uploadedFraction,
    failed: outgoingFile.status === 'failed',
  }
}

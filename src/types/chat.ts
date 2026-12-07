import type { Attachment, AttachmentCreate, MemberRole, Message, MessageCreate } from '@/types/api'
import type { ApiError } from '@/utils/http'

export interface ConversationMember {
  id: string
  name: string
  online?: boolean
}

export interface MemberListEntry {
  id: string
  name: string
  role: MemberRole
  isCurrentUser: boolean
}

export interface MessagePreview {
  text: string
  sentAt: string
  senderName: string
  fromMe: boolean
}

export interface ConversationListItem {
  id: string
  type: 'direct' | 'group'
  name: string
  members: ConversationMember[]
  lastMessage?: MessagePreview
  unreadCount: number
  activeMemberCount: number
  recipientDeleted: boolean
}

export interface OutgoingAttachment {
  localId: string
  file: File
  previewObjectUrl: string | null
  uploadedFraction: number
  status: 'uploading' | 'uploaded' | 'failed'
  uploaded: AttachmentCreate | null
  error: ApiError | null
}

export interface OutgoingMessage {
  client_msg_id: string
  conversation_id: string
  body: string
  created_at: string
  status: 'uploading-files' | 'sending-message' | 'failed'
  error: ApiError | null
  attachments: OutgoingAttachment[]
  payload: MessageCreate | null
}

export interface MessageAttachmentView {
  key: string
  fileName: string
  contentType: string
  sizeBytes: number
  width: number | null
  height: number | null
  downloadOrPreviewUrl: string | null
  uploadedFraction?: number
  failed?: boolean
  confirmedAttachment?: Attachment
}

export interface ConversationMessages {
  confirmedMessages: Message[]
  outgoingMessages: OutgoingMessage[]
  hasMoreOlder: boolean
  loading: boolean
  loaded: boolean
  error: ApiError | null
}

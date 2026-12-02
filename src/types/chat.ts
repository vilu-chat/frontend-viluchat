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
  /** Absent for conversations without messages yet. */
  lastMessage?: MessagePreview
  unreadCount: number
  /** Active members, the current user included. */
  memberCount: number
}

export interface OutgoingAttachment {
  localId: string
  file: File
  /** Object URL for inline images; revoked when the message is confirmed or discarded. */
  previewUrl: string | null
  /** 0 to 1. */
  progress: number
  status: 'uploading' | 'uploaded' | 'failed'
  uploaded: AttachmentCreate | null
  error: ApiError | null
}

/** A message we sent that the server hasn't confirmed yet (or that failed). */
export interface OutgoingMessage {
  client_msg_id: string
  conversation_id: string
  /** Empty when the message only carries files. */
  body: string
  created_at: string
  /** `uploading` while files are being stored, `pending` while the message itself is being sent. */
  status: 'uploading' | 'pending' | 'failed'
  error: ApiError | null
  attachments: OutgoingAttachment[]
  /** Built once all files are uploaded, so a retry resends exactly the same payload. */
  payload: MessageCreate | null
}

/** What the message list renders for one file, whether it is confirmed or still uploading. */
export interface MessageAttachmentView {
  key: string
  fileName: string
  contentType: string
  sizeBytes: number
  width: number | null
  height: number | null
  /** Download or preview URL. Null for a file that is still uploading and has no preview. */
  src: string | null
  /** Upload progress from 0 to 1; absent for confirmed files. */
  progress?: number
  failed?: boolean
  /** Present for confirmed files only. */
  attachment?: Attachment
}

/** Per-conversation state in the message store. */
export interface ConversationMessages {
  /** Confirmed messages, ordered by `seq`, unique by `id`. */
  messages: Message[]
  /** Optimistic messages, shown after `messages`. */
  outgoing: OutgoingMessage[]
  hasMoreOlder: boolean
  loading: boolean
  loaded: boolean
  error: ApiError | null
}

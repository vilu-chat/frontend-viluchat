/**
 * Wire-format DTOs for user-service and message-service (OpenAPI v1).
 * Kept in snake_case exactly as sent over the wire; mapping to UI types happens in the stores.
 * Response fields are all `readOnly` in the specs and always present, so they're typed as required here.
 */

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

/** OpenAPI `Error` schema (error response body, both services). */
export interface ApiErrorBody {
  /** Error code (the HTTP status). */
  code?: number
  /** Error name, e.g. `Not Found`. */
  status?: string
  message?: string
  /** Validation details, typically keyed by field/location. */
  errors?: Record<string, unknown>
  /** Machine-readable reason, e.g. `account_deleted` (403 from `GET /users/me`). Not in the spec's schema. */
  error_code?: string
}

// ---------------------------------------------------------------------------
// user-service
// ---------------------------------------------------------------------------

/** Own profile (`GET /api/v1/users/me`; the row is created on the first call). */
export interface UserMe {
  id: string
  username: string | null
  display_name: string
  bio: string | null
  status_text: string | null
  avatar_url: string | null
  locale: string | null
  timezone: string | null
  created_at: string
}

/** Public profile of another user. */
export interface User {
  id: string
  username: string | null
  display_name: string
  bio: string | null
  status_text: string | null
  avatar_url: string | null
}

/** `PATCH /api/v1/users/me`: only the fields sent are changed. */
export interface UserUpdate {
  /** 1–64 chars. */
  display_name?: string
  /** ≤500 chars. */
  bio?: string | null
  /** ≤140 chars. */
  status_text?: string | null
  /** ≤10 chars. */
  locale?: string | null
  /** ≤64 chars. */
  timezone?: string | null
}

/** `POST /api/v1/users/lookup` body (1–100 ids). Responds with `User[]`; unknown/deleted users are omitted. */
export interface UserLookup {
  ids: string[]
}

export type RelationKind = 'contact' | 'pending'
export type RelationDirection = 'incoming' | 'outgoing'

export interface Relation {
  other_user_id: string
  kind: RelationKind
  direction: RelationDirection | null
  created_at: string
  user: User
}

export interface RelationPage {
  items: Relation[]
  next_cursor: string | null
}

// ---------------------------------------------------------------------------
// message-service
// ---------------------------------------------------------------------------

export type ConversationType = 'direct' | 'group'
export type MessageKind = 'text' | 'image' | 'file'

/** A file without a download URL, as carried by conversation previews. */
export interface AttachmentMeta {
  id: string
  message_id: string
  conversation_id: string
  folder_id: string | null
  /** The sender of the message the file belongs to. */
  owner_id: string
  file_name: string
  content_type: string
  size_bytes: number
  width: number | null
  height: number | null
  created_at: string
}

export interface Attachment extends AttachmentMeta {
  /** Presigned GET, valid for 10 minutes. Never persist it. */
  url: string
}

interface MessageFields {
  id: string
  conversation_id: string
  /** Monotonic per-conversation sequence number. */
  seq: number
  sender_id: string
  client_msg_id: string
  kind: MessageKind
  /** `null` once the message is deleted or when it only carries files. */
  body: string | null
  reply_to_id: string | null
  created_at: string
  edited_at: string | null
  deleted_at: string | null
}

export interface Message extends MessageFields {
  attachments: Attachment[]
}

/** The `last_message` of a conversation summary: files have no URLs. */
export interface MessagePreviewDto extends MessageFields {
  attachments: AttachmentMeta[]
}

/** List entry from `GET /api/v1/conversations`. Has no members. */
export interface ConversationSummary {
  id: string
  type: ConversationType
  title: string | null
  last_seq: number
  unread_count: number
  last_message: MessagePreviewDto | null
  updated_at: string
  /** The caller's read position. */
  last_read_seq: number
  /** Active members, the caller included. */
  member_count: number
  /** Up to 4 active members other than the caller, oldest join first (for a direct chat: the peer). */
  member_preview_ids: string[]
  /** Direct chats only (null for groups): the peer, also after they deleted their account. */
  recipient_id: string | null
  /** The peer deleted their account: the chat is read-only. */
  recipient_deleted: boolean
}

export interface ConversationPage {
  items: ConversationSummary[]
  next_cursor: string | null
}

export type MemberRole = 'admin' | 'member'

export interface Member {
  user_id: string
  role: MemberRole
  joined_at: string
}

/** `PATCH /api/v1/conversations/{id}/members/{user_id}`: only promotion exists. */
export interface MemberRoleUpdate {
  role: 'admin'
}

export interface MemberAdd {
  /** 1–99 ids. */
  user_ids: string[]
}

export interface MemberList {
  items: Member[]
}

/** Full conversation from `GET /api/v1/conversations/{id}`. */
export interface Conversation {
  id: string
  type: ConversationType
  title: string | null
  created_by: string
  last_seq: number
  created_at: string
  updated_at: string
  members: Member[]
  /** As in `ConversationSummary`. */
  recipient_id: string | null
  recipient_deleted: boolean
}

/** `POST /api/v1/conversations`: the caller becomes admin. */
export interface GroupCreate {
  /** 1–100 chars. */
  title: string
  /** 1–99 ids (the caller is added on top). */
  member_ids: string[]
}

/** `POST /api/v1/conversations/direct`: get-or-create. */
export interface DirectCreate {
  user_id: string
}

export interface MessagePage {
  items: Message[]
  has_more: boolean
}

export interface UploadUrlRequest {
  /** 1–255 chars. */
  file_name: string
  /** Lowercase `type/subtype` without parameters. */
  content_type: string
  size_bytes: number
}

export interface UploadUrlResponse {
  upload_url: string
  object_key: string
  expires_in: number
  /** Send exactly these on the PUT: the content type is part of the signature. */
  headers: Record<string, string>
}

export interface AttachmentCreate {
  object_key: string
  file_name: string
  content_type: string
  size_bytes: number
  /** Images only; must be sent together with `height`. */
  width?: number
  height?: number
}

export interface MessageCreate {
  client_msg_id: string
  /** ≤4000 chars. Optional when there are attachments. */
  body?: string | null
  /** 0–10 files. */
  attachments?: AttachmentCreate[]
}

export interface Folder {
  id: string
  conversation_id: string
  name: string
  created_by: string
  created_at: string
  attachment_count: number
}

export interface FolderList {
  items: Folder[]
}

/** `POST` and `PATCH` of a folder. 1–100 chars, unique per conversation ignoring case. */
export interface FolderNameBody {
  name: string
}

export interface AttachmentPage {
  items: Attachment[]
  next_cursor: string | null
}

/** `PATCH .../attachments/{id}`: `null` takes the file out of its folder. The field must be present. */
export interface AttachmentFolderUpdate {
  folder_id: string | null
}

/** `PUT /api/v1/conversations/{id}/read`: only moves forward. */
export interface ReadUpdate {
  seq: number
}

export interface ReadPosition {
  last_read_seq: number
}

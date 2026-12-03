import type { AttachmentMeta, Folder, Message, UserMe } from '@/types/api'
import { SEED_USER_IDS as ID } from '@/mocks/session'

/** Stored without files: they live in `db.attachments` and get a URL when served. */
export type MockMessage = Omit<Message, 'attachments'>

export interface MockAttachment extends AttachmentMeta {
  object_key: string
}

export type MockFolder = Omit<Folder, 'attachment_count'>

export interface MockUser extends UserMe {
  username: string
  deleted: boolean
}

export interface MockRelation {
  requesterId: string
  addresseeId: string
  kind: 'contact' | 'pending'
  created_at: string
}

export interface MockMember {
  user_id: string
  role: 'admin' | 'member'
  joined_at: string
  last_read_seq: number
}

export interface MockConversation {
  id: string
  type: 'direct' | 'group'
  title: string | null
  created_by: string
  created_at: string
  deleted_at?: string
  members: MockMember[]
}

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const DAY = 60 * 24

export function createMockUser(id: string, username: string, displayName: string, statusText: string | null = null): MockUser {
  return {
    id,
    username,
    display_name: displayName,
    status_text: statusText,
    bio: null,
    avatar_url: null,
    locale: 'en',
    timezone: 'Europe/Stockholm',
    created_at: new Date().toISOString(),
    deleted: false,
  }
}

export const seedUsers: MockUser[] = [
  createMockUser(ID.anna, 'anna', 'Anna Andersson', 'Working from home'),
  createMockUser(ID.bob, 'bob', 'Bob Berg'),
  createMockUser(ID.cecilia, 'cecilia', 'Cecilia Carlsson', 'Away'),
  createMockUser(ID.david, 'david', 'David Dahl'),
]

export const seedRelations: MockRelation[] = [
  { requesterId: ID.anna, addresseeId: ID.bob, kind: 'contact', created_at: minutesAgo(10 * DAY) },
  { requesterId: ID.cecilia, addresseeId: ID.anna, kind: 'contact', created_at: minutesAgo(9 * DAY) },
  { requesterId: ID.david, addresseeId: ID.anna, kind: 'pending', created_at: minutesAgo(120) },
]

const ANNA_BOB_DIRECT_ID = '10000000-0000-4000-8000-000000000001'
const PROJECT_GROUP_ID = '10000000-0000-4000-8000-000000000002'

const member = (user_id: string, role: MockMember['role'], last_read_seq: number, joinedMinutesAgo: number): MockMember => ({
  user_id,
  role,
  last_read_seq,
  joined_at: minutesAgo(joinedMinutesAgo),
})

export const seedConversations: MockConversation[] = [
  {
    id: ANNA_BOB_DIRECT_ID,
    type: 'direct',
    title: null,
    created_by: ID.anna,
    created_at: minutesAgo(5 * DAY),
    members: [member(ID.anna, 'member', 2, 5 * DAY), member(ID.bob, 'member', 3, 5 * DAY)],
  },
  {
    id: PROJECT_GROUP_ID,
    type: 'group',
    title: 'Project Vilu',
    created_by: ID.anna,
    created_at: minutesAgo(3 * DAY),
    members: [
      member(ID.anna, 'admin', 1, 3 * DAY),
      member(ID.bob, 'member', 1, 3 * DAY),
      member(ID.cecilia, 'member', 0, 3 * DAY),
    ],
  },
]

function seedMessage(conversationId: string, seq: number, senderId: string, body: string, sentMinutesAgo: number): MockMessage {
  return {
    id: crypto.randomUUID(),
    conversation_id: conversationId,
    seq,
    sender_id: senderId,
    client_msg_id: crypto.randomUUID(),
    kind: 'text',
    body,
    reply_to_id: null,
    created_at: minutesAgo(sentMinutesAgo),
    edited_at: null,
    deleted_at: null,
  }
}

export const seedMessages: MockMessage[] = [
  seedMessage(ANNA_BOB_DIRECT_ID, 1, ID.anna, 'Hi Bob!', 300),
  seedMessage(ANNA_BOB_DIRECT_ID, 2, ID.bob, 'Hey Anna, how is the frontend going?', 290),
  seedMessage(ANNA_BOB_DIRECT_ID, 3, ID.bob, 'Did you see the new design?', 20),
  seedMessage(PROJECT_GROUP_ID, 1, ID.anna, 'Welcome to the project group.', 200),
  seedMessage(PROJECT_GROUP_ID, 2, ID.cecilia, 'Thanks for adding me!', 60),
]

// Uploaded bytes only live in memory, so no seeded message carries a file.
export const seedAttachments: MockAttachment[] = []

export const seedFolders: MockFolder[] = [
  {
    id: crypto.randomUUID(),
    conversation_id: PROJECT_GROUP_ID,
    name: 'Design',
    created_by: ID.anna,
    created_at: minutesAgo(2 * DAY),
  },
]

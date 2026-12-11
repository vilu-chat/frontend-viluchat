import { addCrowd } from '@/mocks/crowd'
import { seedAttachments, seedConversations, seedFolders, seedMessages, seedRelations, seedUsers } from '@/mocks/seed'
import type { MockAttachment, MockConversation, MockFolder, MockMessage, MockRelation, MockUser } from '@/mocks/seed'

const STORAGE_KEY = 'mock.db.v3'
const RESET_URL_FLAG = 'mock-reset'
const CROWD_URL_FLAG = 'mock-crowd'

export interface MockDb {
  users: MockUser[]
  relations: MockRelation[]
  conversations: MockConversation[]
  messages: MockMessage[]
  attachments: MockAttachment[]
  folders: MockFolder[]
}

function createSeededDb(): MockDb {
  return structuredClone({
    users: seedUsers,
    relations: seedRelations,
    conversations: seedConversations,
    messages: seedMessages,
    attachments: seedAttachments,
    folders: seedFolders,
  })
}

function persist(data: MockDb): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

function saveNewCrowdedDb(): MockDb {
  const crowded = addCrowd(createSeededDb())
  persist(crowded)
  return crowded
}

function loadSavedDbOrSeed(): MockDb {
  const urlFlags = new URLSearchParams(window.location.search)
  if (urlFlags.has(CROWD_URL_FLAG)) return saveNewCrowdedDb()
  if (urlFlags.has(RESET_URL_FLAG)) localStorage.removeItem(STORAGE_KEY)
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) return createSeededDb()
  try {
    return JSON.parse(saved) as MockDb
  } catch {
    return createSeededDb()
  }
}

export const db: MockDb = loadSavedDbOrSeed()

export function saveDb(): void {
  persist(db)
}

export function resetDbAndReload(): void {
  localStorage.removeItem(STORAGE_KEY)
  window.location.reload()
}

Object.assign(window, { __mockReset: resetDbAndReload })

export const findActiveUser = (userId: string) => db.users.find((user) => user.id === userId && !user.deleted)
export const isDeletedUser = (userId: string) => db.users.some((user) => user.id === userId && user.deleted)
export const findActiveUserByUsername = (username: string) =>
  db.users.find((user) => user.username === username && !user.deleted)

import { HttpResponse, http } from 'msw'
import type { AttachmentPage, FolderList, FolderNameBody } from '@/types/api'
import { db, saveDb } from '@/mocks/db'
import { toAttachment, toFolder } from '@/mocks/files'
import { findConversationOfMember } from '@/mocks/handlers/conversations'
import { badRequest, conflict, noContent, notFound, paginateByOffset, validationError } from '@/mocks/handlers/responses'
import { withLoggedInCaller } from '@/mocks/handlers/withLoggedInCaller'

const CONVERSATIONS_URL = '*/api/v1/conversations'
const FOLDER_NAME_MAX_LENGTH = 100
const MAX_FOLDERS_PER_CONVERSATION = 100
const DEFAULT_PAGE_SIZE = 50
const MAX_PAGE_SIZE = 100

type ConversationParams = { conversationId: string }
type FolderParams = ConversationParams & { folderId: string }

const foldersOfConversation = (conversationId: string) => db.folders.filter((folder) => folder.conversation_id === conversationId)
const findFolder = (conversationId: string, folderId: string) =>
  foldersOfConversation(conversationId).find((folder) => folder.id === folderId)
const sameNameIgnoringCase = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

function validateName(name: unknown) {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (!trimmed || trimmed.length > FOLDER_NAME_MAX_LENGTH) return { problem: validationError('name', `Length must be 1–${FOLDER_NAME_MAX_LENGTH}.`) }
  return { name: trimmed }
}

export const folderHandlers = [
  http.get(
    `${CONVERSATIONS_URL}/:conversationId/folders`,
    withLoggedInCaller<ConversationParams>(({ params: { conversationId }, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const items = foldersOfConversation(conversationId)
        .map(toFolder)
        .sort((a, b) => a.name.localeCompare(b.name))
      return HttpResponse.json<FolderList>({ items })
    }),
  ),

  http.post(
    `${CONVERSATIONS_URL}/:conversationId/folders`,
    withLoggedInCaller<ConversationParams>(async ({ params: { conversationId }, request, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const { name, problem } = validateName(((await request.json()) as FolderNameBody).name)
      if (problem) return problem
      const existing = foldersOfConversation(conversationId)
      if (existing.length >= MAX_FOLDERS_PER_CONVERSATION) return badRequest(`A conversation can have at most ${MAX_FOLDERS_PER_CONVERSATION} folders.`)
      if (existing.some((folder) => sameNameIgnoringCase(folder.name, name))) return conflict('A folder with that name already exists.')

      const folder = {
        id: crypto.randomUUID(),
        conversation_id: conversationId,
        name,
        created_by: callerId,
        created_at: new Date().toISOString(),
      }
      db.folders.push(folder)
      saveDb()
      return HttpResponse.json(toFolder(folder), { status: 201 })
    }),
  ),

  http.patch(
    `${CONVERSATIONS_URL}/:conversationId/folders/:folderId`,
    withLoggedInCaller<FolderParams>(async ({ params: { conversationId, folderId }, request, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      const folder = findFolder(conversationId, folderId)
      if (!folder) return notFound('Folder')
      const { name, problem } = validateName(((await request.json()) as FolderNameBody).name)
      if (problem) return problem
      const takenByAnother = foldersOfConversation(conversationId).some(
        (other) => other.id !== folderId && sameNameIgnoringCase(other.name, name),
      )
      if (takenByAnother) return conflict('A folder with that name already exists.')

      folder.name = name
      saveDb()
      return HttpResponse.json(toFolder(folder))
    }),
  ),

  http.delete(
    `${CONVERSATIONS_URL}/:conversationId/folders/:folderId`,
    withLoggedInCaller<FolderParams>(({ params: { conversationId, folderId }, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      if (!findFolder(conversationId, folderId)) return notFound('Folder')
      if (db.attachments.some((attachment) => attachment.folder_id === folderId)) return conflict('The folder still holds files.')

      db.folders = db.folders.filter((folder) => folder.id !== folderId)
      saveDb()
      return noContent()
    }),
  ),

  http.get(
    `${CONVERSATIONS_URL}/:conversationId/folders/:folderId/attachments`,
    withLoggedInCaller<FolderParams>(({ params: { conversationId, folderId }, request, callerId }) => {
      if (!findConversationOfMember(conversationId, callerId)) return notFound('Conversation')
      if (!findFolder(conversationId, folderId)) return notFound('Folder')
      const query = new URL(request.url).searchParams
      const limit = Number(query.get('limit') ?? DEFAULT_PAGE_SIZE)
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) return validationError('limit', `Must be 1–${MAX_PAGE_SIZE}.`)

      const newestFirst = db.attachments
        .filter((attachment) => attachment.folder_id === folderId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
      const { page, nextCursor } = paginateByOffset(newestFirst, query.get('cursor'), limit)
      return HttpResponse.json<AttachmentPage>({ items: page.map(toAttachment), next_cursor: nextCursor })
    }),
  ),
]

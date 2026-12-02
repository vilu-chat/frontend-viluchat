import { ref } from 'vue'
import { defineStore } from 'pinia'
import * as messageApi from '@/services/messageService'
import { useMessageStore } from '@/stores/messages'
import type { Attachment, Folder } from '@/types/api'
import { ApiError } from '@/utils/http'

const FOLDER_FILES_PAGE_SIZE = 30

interface FolderFilesState {
  items: Attachment[]
  nextCursor: string | null
  loading: boolean
  loaded: boolean
  error: ApiError | null
}

function emptyFolderFiles(): FolderFilesState {
  return { items: [], nextCursor: null, loading: false, loaded: false, error: null }
}

const byNewestFirst = (a: Attachment, b: Attachment) => b.created_at.localeCompare(a.created_at)
const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name)

export const useFileStore = defineStore('files', () => {
  const messageStore = useMessageStore()

  const foldersByConversationId = ref<Record<string, Folder[]>>({})
  const folderFilesByFolderId = ref<Record<string, FolderFilesState>>({})

  function foldersOf(conversationId: string): Folder[] {
    return foldersByConversationId.value[conversationId] ?? []
  }

  function findFolder(conversationId: string, folderId: string): Folder | undefined {
    return foldersOf(conversationId).find((folder) => folder.id === folderId)
  }

  function addToFolderCount(conversationId: string, folderId: string | null, change: number): void {
    if (!folderId) return
    const folder = findFolder(conversationId, folderId)
    if (folder) folder.attachment_count = Math.max(0, folder.attachment_count + change)
  }

  async function loadFolders(conversationId: string): Promise<void> {
    const { items } = await messageApi.listFolders(conversationId)
    foldersByConversationId.value[conversationId] = items
  }

  async function createFolder(conversationId: string, name: string): Promise<Folder> {
    const folder = await messageApi.createFolder(conversationId, name)
    foldersByConversationId.value[conversationId] = [...foldersOf(conversationId), folder].sort(byName)
    return folder
  }

  async function renameFolder(conversationId: string, folderId: string, name: string): Promise<void> {
    const renamed = await messageApi.renameFolder(conversationId, folderId, name)
    foldersByConversationId.value[conversationId] = foldersOf(conversationId)
      .map((folder) => (folder.id === folderId ? renamed : folder))
      .sort(byName)
  }

  async function deleteFolder(conversationId: string, folderId: string): Promise<void> {
    await messageApi.deleteFolder(conversationId, folderId)
    foldersByConversationId.value[conversationId] = foldersOf(conversationId).filter((folder) => folder.id !== folderId)
    delete folderFilesByFolderId.value[folderId]
  }

  /** Loads the first page, or the next one when `more` is set. */
  async function loadFolderFiles(conversationId: string, folderId: string, more = false): Promise<void> {
    folderFilesByFolderId.value[folderId] ??= emptyFolderFiles()
    const state = folderFilesByFolderId.value[folderId]
    if (state.loading || (more && !state.nextCursor)) return
    state.loading = true
    state.error = null
    try {
      const page = await messageApi.listFolderFiles(conversationId, folderId, {
        limit: FOLDER_FILES_PAGE_SIZE,
        cursor: more ? state.nextCursor : null,
      })
      for (const attachment of page.items) messageStore.replaceAttachment(conversationId, attachment)
      const known = new Set(state.items.map((attachment) => attachment.id))
      state.items = more ? [...state.items, ...page.items.filter((attachment) => !known.has(attachment.id))] : page.items
      state.nextCursor = page.next_cursor
      state.loaded = true
    } catch (e) {
      state.error = ApiError.from(e)
    } finally {
      state.loading = false
    }
  }

  function removeFromFolderList(folderId: string | null, attachmentId: string): void {
    const state = folderId ? folderFilesByFolderId.value[folderId] : undefined
    if (state) state.items = state.items.filter((attachment) => attachment.id !== attachmentId)
  }

  function replaceInFolderLists(attachment: Attachment): void {
    const state = attachment.folder_id ? folderFilesByFolderId.value[attachment.folder_id] : undefined
    if (state) state.items = state.items.map((existing) => (existing.id === attachment.id ? attachment : existing))
  }

  async function moveAttachment(conversationId: string, attachment: Attachment, folderId: string | null): Promise<void> {
    const previousFolderId = attachment.folder_id
    if (previousFolderId === folderId) return
    const moved = await messageApi.moveAttachment(conversationId, attachment.id, folderId)
    messageStore.replaceAttachment(conversationId, moved)

    removeFromFolderList(previousFolderId, moved.id)
    addToFolderCount(conversationId, previousFolderId, -1)

    const target = folderId ? folderFilesByFolderId.value[folderId] : undefined
    if (target?.loaded) target.items = [moved, ...target.items.filter((item) => item.id !== moved.id)].sort(byNewestFirst)
    addToFolderCount(conversationId, folderId, 1)
  }

  async function deleteAttachment(conversationId: string, attachment: Attachment): Promise<void> {
    await messageApi.deleteAttachment(conversationId, attachment.id)
    messageStore.removeAttachment(conversationId, attachment.id)
    removeFromFolderList(attachment.folder_id, attachment.id)
    addToFolderCount(conversationId, attachment.folder_id, -1)
  }

  async function refreshAttachmentUrl(conversationId: string, attachmentId: string): Promise<Attachment> {
    const fresh = await messageApi.getAttachment(conversationId, attachmentId)
    messageStore.replaceAttachment(conversationId, fresh)
    replaceInFolderLists(fresh)
    return fresh
  }

  /** The attachment's own URL, or a fresh one when the old one is (nearly) expired. */
  async function downloadUrlOf(conversationId: string, attachment: Attachment): Promise<string> {
    if (!messageStore.isUrlAboutToExpire(attachment.id)) return attachment.url
    return (await refreshAttachmentUrl(conversationId, attachment.id)).url
  }

  function forget(conversationId: string): void {
    for (const folder of foldersOf(conversationId)) delete folderFilesByFolderId.value[folder.id]
    delete foldersByConversationId.value[conversationId]
  }

  return {
    foldersByConversationId,
    folderFilesByFolderId,
    foldersOf,
    loadFolders,
    createFolder,
    renameFolder,
    deleteFolder,
    loadFolderFiles,
    moveAttachment,
    deleteAttachment,
    refreshAttachmentUrl,
    downloadUrlOf,
    forget,
  }
})

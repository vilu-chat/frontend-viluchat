import { HttpResponse, http } from 'msw'
import type { AppConfig } from '@/lib/config'
import { attachmentAndStorageHandlers } from '@/mocks/handlers/attachments'
import { conversationHandlers } from '@/mocks/handlers/conversations'
import { folderHandlers } from '@/mocks/handlers/folders'
import { userHandlers } from '@/mocks/handlers/users'

const mockAppConfig: AppConfig = {
  keycloak: { url: 'http://keycloak.mock.invalid', realm: 'chat', clientId: 'viluchat-frontend' },
  api: { users: `${window.location.origin}/api`, messages: `${window.location.origin}/api` },
  wsUrl: '',
  vapidPublicKey: '',
}

export const handlers = [
  http.get('*/config.json', () => HttpResponse.json(mockAppConfig)),
  ...userHandlers,
  ...conversationHandlers,
  ...folderHandlers,
  ...attachmentAndStorageHandlers,
]

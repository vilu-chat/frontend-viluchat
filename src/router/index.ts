import { createRouter, createWebHistory } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'
import { isLoggedIn, login } from '@/lib/auth'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', redirect: { name: 'chats' } },
        {
          path: 'chats/:id?',
          name: 'chats',
          // `default` fills the middle column, `sidebar` the list under the tabs and `panel` the right column.
          components: {
            default: () => import('@/views/ChatView.vue'),
            sidebar: () => import('@/components/chats/ConversationList.vue'),
            panel: () => import('@/components/panel/ConversationPanel.vue'),
          },
          props: { default: true, panel: true },
        },
        {
          path: 'friends',
          name: 'friends',
          components: {
            default: () => import('@/views/FriendsView.vue'),
            sidebar: () => import('@/components/friends/FriendList.vue'),
          },
        },
        {
          path: 'groups',
          name: 'groups',
          components: {
            default: () => import('@/views/FriendsView.vue'),
            sidebar: () => import('@/components/groups/GroupList.vue'),
          },
        },
        { path: 'alerts', name: 'alerts', component: () => import('@/views/FriendsView.vue') },
      ],
    },
  ],
})

router.beforeEach((to) => {
  if (isLoggedIn()) return
  void login(to.fullPath)
  return false
})

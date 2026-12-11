import type { MockDb } from '@/mocks/db'
import { createMockUser, type MockUser } from '@/mocks/seed'
import { SEED_USER_IDS } from '@/mocks/session'

const FRIEND_COUNT = 20

const PEOPLE: [displayName: string, statusText?: string][] = [
  ['Elin Eriksson', 'In a meeting'],
  ['Filip Forsberg'],
  ['Greta Gustafsson', 'On vacation until Monday'],
  ['Hugo Holm'],
  ['Ida Isaksson', 'Studying for the exam'],
  ['Johan Jonsson'],
  ['Klara Karlsson', 'Coffee first'],
  ['Liam Lindqvist'],
  ['Maja Magnusson'],
  ['Nils Nyström', 'Only urgent messages, please. I am trying to finish the report before Friday.'],
  ['Olivia Olsson'],
  ['Pontus Persson', 'At the gym'],
  ['Rebecka Rosengren-Wallenstierna'],
  ['Simon Sandberg'],
  ['Tove Törnqvist', 'Working from home'],
  ['Ulrik Ulfsson'],
  ['Vera Vikström'],
  ['William Wallin', 'Away'],
  ['Ylva Ydrefors'],
  ['Zacharias Zetterberg'],
  ['Alva Åkesson'],
  ['Benjamin Blom'],
  ['Ebba Ek', 'Gaming'],
  ['Felix Fransson'],
  ['Hanna Hedlund'],
  ['Isak Ivarsson'],
  ['Linnea Lund'],
  ['Melker Moberg'],
  ['Nora Nordin'],
  ['Oscar Öberg'],
]

const GROUPS = [
  { title: 'Weekend plans', friendCount: 3, lastMessage: 'Anyone up for a hike on Saturday?' },
  { title: 'Course M7011E', friendCount: 7, lastMessage: 'The deadline moved to next week.' },
  { title: 'Football', friendCount: 14, lastMessage: 'Training starts at 18:00 tonight.' },
  { title: 'Flat 4B', friendCount: 2, lastMessage: 'Whose turn is it to buy milk?' },
  { title: 'The extremely long group name that never seems to end', friendCount: 5, lastMessage: 'Ha ha, yes.' },
]

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()

const usernameOf = (displayName: string) => displayName.split(' ')[0]!.toLowerCase()

function addFriendsOfAnna(db: MockDb, friends: MockUser[]) {
  db.relations.push(
    ...friends.map((friend, index) => ({
      requesterId: SEED_USER_IDS.anna,
      addresseeId: friend.id,
      kind: 'contact' as const,
      created_at: hoursAgo(index + 1),
    })),
  )
}

function addGroup(db: MockDb, group: (typeof GROUPS)[number], members: MockUser[], ageInHours: number) {
  const conversationId = crypto.randomUUID()
  const joinedAt = hoursAgo(ageInHours + 1)
  db.conversations.push({
    id: conversationId,
    type: 'group',
    title: group.title,
    created_by: SEED_USER_IDS.anna,
    created_at: joinedAt,
    members: [SEED_USER_IDS.anna, ...members.map((member) => member.id)].map((userId) => ({
      user_id: userId,
      role: userId === SEED_USER_IDS.anna ? 'admin' : 'member',
      joined_at: joinedAt,
      last_read_seq: 0,
    })),
  })
  db.messages.push({
    id: crypto.randomUUID(),
    conversation_id: conversationId,
    seq: 1,
    sender_id: members[0]!.id,
    client_msg_id: crypto.randomUUID(),
    kind: 'text',
    body: group.lastMessage,
    reply_to_id: null,
    created_at: hoursAgo(ageInHours),
    edited_at: null,
    deleted_at: null,
  })
}

export function addCrowd(db: MockDb): MockDb {
  const people = PEOPLE.map(([displayName, statusText]) =>
    createMockUser(crypto.randomUUID(), usernameOf(displayName), displayName, statusText),
  )
  const friends = people.slice(0, FRIEND_COUNT)
  db.users.push(...people)
  addFriendsOfAnna(db, friends)
  GROUPS.forEach((group, index) => addGroup(db, group, friends.slice(index, index + group.friendCount), index + 2))
  return db
}

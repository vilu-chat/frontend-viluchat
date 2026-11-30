import { db, findActiveUser, resetDbAndReload, saveDb } from '@/mocks/db'
import { createMockUser } from '@/mocks/seed'
import { getLoggedInUserId, setLoggedInUserId } from '@/mocks/session'

const VALID_USERNAME = /^[a-z0-9_.@-]{2,32}$/
const USERNAME_RULES = '2–32 chars, a-z 0-9 _ . - @ (case is ignored)'

const styles = {
  container: 'position:fixed;right:12px;bottom:12px;z-index:99999;font:13px system-ui,sans-serif;color:#eee',
  toggleButton: 'background:#7c3aed;color:#fff;border:0;border-radius:999px;padding:6px 12px;cursor:pointer;float:right',
  panel: 'background:#222;border:1px solid #555;border-radius:8px;padding:10px;margin-bottom:6px;min-width:230px;max-height:80vh;overflow-y:auto',
  header: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px',
  heading: 'font-weight:600',
  sectionHeading: 'font-weight:600;margin-top:10px',
  closeButton: 'background:none;border:0;color:#eee;font-size:20px;line-height:1;cursor:pointer;padding:0 4px',
  userButton: 'display:block;width:100%;text-align:left;margin:2px 0;padding:4px 8px;border-radius:4px;cursor:pointer;color:#eee;border:1px solid #555',
  input: 'width:100%;margin-top:4px;padding:4px;box-sizing:border-box;background:#111;color:#eee;border:1px solid #666;border-radius:4px',
  primaryButton: 'margin-top:4px;width:100%;padding:4px;cursor:pointer',
  secondaryButton: 'margin:8px 6px 0 0;padding:3px 8px;cursor:pointer',
  error: 'color:#f87171;margin-top:4px',
}

function createElement<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, style: string, properties: Record<string, string> = {}) {
  const element = Object.assign(document.createElement(tag), properties)
  element.style.cssText = style
  return element
}

function createButton(label: string, style: string, onClick: () => void) {
  const button = createElement('button', style, { textContent: label })
  button.onclick = onClick
  return button
}

function switchToUser(userId: string | null): void {
  setLoggedInUserId(userId)
  window.location.assign(userId ? '/' : '/login')
}

function usernameFromInputs(usernameInput: string, displayNameInput: string): string {
  return (usernameInput || displayNameInput).trim().toLowerCase().replace(/\s+/g, '_')
}

function createUserAndLogIn(usernameInput: string, displayNameInput: string): string | null {
  const username = usernameFromInputs(usernameInput, displayNameInput)
  if (!VALID_USERNAME.test(username)) return `Username: ${USERNAME_RULES}`
  if (db.users.some((user) => user.username === username)) return 'Username already taken'

  const displayName = displayNameInput.trim() || usernameInput.trim() || username
  const newUser = createMockUser(crypto.randomUUID(), username, displayName)
  db.users.push(newUser)
  saveDb()
  switchToUser(newUser.id)
  return null
}

function createUserList(loggedInUserId: string | null) {
  return db.users
    .filter((user) => !user.deleted)
    .map((user) => {
      const isLoggedInUser = user.id === loggedInUserId
      const style = `${styles.userButton};background:${isLoggedInUser ? '#4c1d95' : '#333'}`
      return createButton(`${user.username} — ${user.display_name}`, style, () => switchToUser(user.id))
    })
}

function createNewUserForm() {
  const usernameInput = createElement('input', styles.input, { placeholder: 'username (a-z 0-9 _ . - @)' })
  const displayNameInput = createElement('input', styles.input, { placeholder: 'display name (optional)' })
  const errorMessage = createElement('div', styles.error)
  const submitButton = createButton('Create user & log in', styles.primaryButton, () => {
    errorMessage.textContent = createUserAndLogIn(usernameInput.value, displayNameInput.value) ?? ''
  })
  return [createElement('div', styles.sectionHeading, { textContent: 'New user' }), usernameInput, displayNameInput, submitButton, errorMessage]
}

export function mountMockPanel(): void {
  const container = createElement('div', styles.container)
  const toggleButton = createButton('', styles.toggleButton, () => setOpen(!isOpen))
  const panel = createElement('div', styles.panel)
  container.append(panel, toggleButton)
  let isOpen = false

  function setOpen(open: boolean) {
    isOpen = open
    render()
  }

  function render() {
    const loggedInUserId = getLoggedInUserId()
    const loggedInUser = loggedInUserId ? findActiveUser(loggedInUserId) : undefined
    toggleButton.textContent = `mock: ${loggedInUser?.username ?? 'logged out'}`
    panel.style.display = isOpen ? 'block' : 'none'

    const header = createElement('div', styles.header)
    header.append(
      createElement('div', styles.heading, { textContent: 'Switch user' }),
      createButton('×', styles.closeButton, () => setOpen(false)),
    )
    panel.replaceChildren(
      header,
      ...createUserList(loggedInUserId),
      ...createNewUserForm(),
      createButton('Log out', styles.secondaryButton, () => switchToUser(null)),
      createButton('Reset data', styles.secondaryButton, resetDbAndReload),
    )
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) setOpen(false)
  })
  document.addEventListener('mousedown', (event) => {
    const clickedOutsidePanel = !container.contains(event.target as Node)
    if (isOpen && clickedOutsidePanel) setOpen(false)
  })

  render()
  document.body.append(container)
}

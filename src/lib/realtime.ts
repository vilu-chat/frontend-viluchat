import { readonly, ref } from 'vue'
import { getToken, isLoggedIn, onTokenRefreshed } from '@/lib/auth'
import { getConfig } from '@/lib/config'
import { getDeviceId } from '@/lib/deviceId'
import { applyEvent, catchUp, type UiContext } from '@/lib/realtimeEvents'

// Protocol: see frontend-realtime-guide.md. One socket per tab, authenticated by its first frame.

const CLOSE_UNAUTHORIZED = 4401
const CLOSE_TOO_MANY = 4429

const BACKOFF_START_MS = 1_000
const BACKOFF_CAP_MS = 30_000
const STABLE_AFTER_MS = 10_000
const TOO_MANY_DELAY_MS = 60_000
const UNAUTHORIZED_DELAY_MS = 60_000
const SHOW_RECONNECTING_AFTER_MS = 8_000
const REMEMBERED_EVENTS = 300

const connected = ref(false)
const reconnecting = ref(false)
/** True while the socket is open and authenticated. */
export const realtimeConnected = readonly(connected)
/** True when the socket has been down for a while, for a "reconnecting" hint. Never true when realtime is off. */
export const realtimeReconnecting = readonly(reconnecting)

let ui: UiContext | null = null
let socket: WebSocket | null = null
let wanted = false
let attempt = 0
let unauthorizedInARow = 0
let reconnectTimer: ReturnType<typeof setTimeout> | undefined
let stableTimer: ReturnType<typeof setTimeout> | undefined
let reconnectingTimer: ReturnType<typeof setTimeout> | undefined
let unsubscribeTokens: (() => void) | undefined
const seenEvents = new Set<string>()

const isVisible = () => document.visibilityState === 'visible'

function wsUrl(): string {
  return getConfig().wsUrl ?? ''
}

function remember(eventId: string): boolean {
  if (seenEvents.has(eventId)) return false
  seenEvents.add(eventId)
  if (seenEvents.size > REMEMBERED_EVENTS) seenEvents.delete(seenEvents.values().next().value as string)
  return true
}

function sendAuth(ws: WebSocket, token: string): void {
  ws.send(JSON.stringify({ type: 'auth', data: { token, device_id: getDeviceId() } }))
}

function jitteredBackoff(): number {
  const base = Math.min(BACKOFF_START_MS * 2 ** attempt, BACKOFF_CAP_MS)
  attempt += 1
  return base * (0.5 + Math.random())
}

function scheduleReconnect(delayMs: number): void {
  clearTimeout(reconnectTimer)
  reconnectTimer = setTimeout(connect, delayMs)
}

function markDown(): void {
  connected.value = false
  if (wanted && reconnectingTimer === undefined) {
    reconnectingTimer = setTimeout(() => (reconnecting.value = true), SHOW_RECONNECTING_AFTER_MS)
  }
}

function markUp(): void {
  clearTimeout(reconnectingTimer)
  reconnectingTimer = undefined
  reconnecting.value = false
  connected.value = true
}

async function connect(): Promise<void> {
  if (!wanted || socket || !wsUrl() || !isLoggedIn()) return
  // A token is needed before sending anything. Without one the session is gone and the HTTP layer logs out.
  const token = await getToken()
  if (!wanted || socket || !token) {
    if (wanted && !socket) scheduleReconnect(jitteredBackoff())
    return
  }

  const ws = new WebSocket(wsUrl())
  socket = ws

  ws.onopen = () => {
    sendAuth(ws, token)
    // There is no reply to a good auth: a bad one is a close with 4401. Frames sent after it are handled in order.
    markUp()
    stableTimer = setTimeout(() => {
      attempt = 0
      unauthorizedInARow = 0
    }, STABLE_AFTER_MS)
    void catchUp()
  }

  ws.onmessage = (message) => {
    if (typeof message.data !== 'string') return
    let frame: { type?: unknown; event_id?: unknown; data?: unknown }
    try {
      frame = JSON.parse(message.data)
    } catch {
      return
    }
    if (typeof frame.type !== 'string' || typeof frame.event_id !== 'string') return
    // An ack means "a user who can see this has been shown it". A hidden page must not send it, or the push is lost.
    if (isVisible() && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ack', data: { event_id: frame.event_id } }))
    }
    if (!remember(frame.event_id) || !ui) return
    void applyEvent(frame.type, frame.data, ui)
  }

  ws.onclose = (event) => {
    clearTimeout(stableTimer)
    if (socket === ws) socket = null
    markDown()
    if (!wanted) return
    if (event.code === CLOSE_UNAUTHORIZED) {
      // Try once with a fresh token. If that fails too the session is bad: the HTTP layer's 401 handling logs out.
      unauthorizedInARow += 1
      scheduleReconnect(unauthorizedInARow <= 1 ? 0 : UNAUTHORIZED_DELAY_MS)
    } else if (event.code === CLOSE_TOO_MANY) {
      scheduleReconnect(TOO_MANY_DELAY_MS)
    } else {
      // 1001 restart, 1008 slow, 1013 keys unavailable (not our fault) and plain connection loss all back off.
      scheduleReconnect(jitteredBackoff())
    }
  }

  ws.onerror = () => {} // onclose follows and does the work
}

function reconnectNow(): void {
  if (!wanted || socket) return
  attempt = 0
  scheduleReconnect(0)
}

const onVisible = () => {
  if (isVisible()) reconnectNow()
}

/**
 * Opens the socket and keeps it open (reconnecting) until `stopRealtime`. Does nothing when `wsUrl` is not
 * configured, so the app works as before without a gateway. Call once the user is logged in.
 */
export function startRealtime(context: UiContext): void {
  ui = context
  if (wanted || !wsUrl()) return
  wanted = true
  attempt = 0
  unauthorizedInARow = 0
  unsubscribeTokens = onTokenRefreshed(() => {
    // The server closes the socket with 4401 shortly after the old token expires unless it gets a new one.
    const ws = socket
    if (ws?.readyState !== WebSocket.OPEN) return
    void getToken().then((token) => {
      if (token && ws.readyState === WebSocket.OPEN) sendAuth(ws, token)
    })
  })
  window.addEventListener('online', reconnectNow)
  document.addEventListener('visibilitychange', onVisible)
  void connect()
}

/** Closes the socket and stops reconnecting. Call on logout. */
export function stopRealtime(): void {
  if (!wanted) return
  wanted = false
  clearTimeout(reconnectTimer)
  clearTimeout(stableTimer)
  clearTimeout(reconnectingTimer)
  reconnectingTimer = undefined
  unsubscribeTokens?.()
  window.removeEventListener('online', reconnectNow)
  document.removeEventListener('visibilitychange', onVisible)
  const ws = socket
  socket = null
  ws?.close(1000, 'logout')
  connected.value = false
  reconnecting.value = false
  seenEvents.clear()
  ui = null
}

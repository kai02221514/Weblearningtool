import { revokeLocalSession } from '../../supabase/functions/_shared/sessionLogout'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabase'

// The Edge sign-in endpoint returns an access token only. Keep a stable, in-memory
// owner for a single login so that pending saves can survive reauthentication.
export type LearnerAccess = string | LearnerSession

export function endLearnerAccess(access: LearnerAccess): Promise<boolean> {
  // Do not pass logout through learnerFetch: a 401 must not prompt for a new login.
  return typeof access === 'string'
    ? revokeLocalSession(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, access)
    : access.close()
}

// These claims only schedule a prompt and check continuity. The server validates
// the bearer token and authorizes every individual request.
function claims(token: string) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const { exp, sub, session_id } = JSON.parse(atob(payload))
    return Number.isSafeInteger(exp) && typeof sub === 'string'
      ? { expires: exp * 1000, sub, sessionId: typeof session_id === 'string' ? session_id : null }
      : null
  } catch {
    return null
  }
}

export class LearnerSession {
  private timer?: number
  private pending?: { ready: Promise<void>; release: () => void }
  private renewAt = 0
  private closed = false
  private revocations = Promise.resolve(true)

  private constructor(
    private token: string,
    private readonly userId: string,
    private readonly showPrompt: (open: boolean) => void,
  ) {}

  static start(token: string, userId: string, showPrompt: (open: boolean) => void): LearnerAccess {
    const jwt = claims(token)
    if (!jwt) return token // Opaque credentials have no advertised expiry.
    if (jwt.sub !== userId) {
      void endLearnerAccess(token)
      throw new Error('ログインしたアカウントを確認できませんでした。')
    }
    const session = new LearnerSession(token, userId, showPrompt)
    session.schedule(jwt.expires)
    return session
  }

  private schedule(expires: number) {
    window.clearTimeout(this.timer)
    const remaining = expires - Date.now()
    this.renewAt = expires - Math.min(90_000, remaining / 5)
    this.timer = window.setTimeout(() => this.prompt(), Math.max(0, this.renewAt - Date.now()))
  }

  private prompt() {
    if (this.closed) return
    if (!this.pending) {
      let release: () => void
      const ready = new Promise<void>(resolve => { release = resolve })
      this.pending = { ready, release }
      this.showPrompt(true)
    }
    return this.pending.ready
  }

  private retire(token: string) {
    // Start immediately, then include the outcome in the final logout status.
    this.revocations = Promise.all([this.revocations, endLearnerAccess(token)])
      .then(([earlier, current]) => earlier && current)
  }

  resume({ userId, accessToken }: { userId: string; accessToken: string }) {
    const jwt = claims(accessToken)
    const sameSession = accessToken === this.token ||
      (jwt?.sessionId && jwt.sessionId === claims(this.token)?.sessionId)
    if (this.closed || !this.pending || userId !== this.userId || jwt?.sub !== this.userId ||
      jwt.expires <= Date.now() || accessToken === this.token) {
      if (!sameSession && accessToken) this.retire(accessToken)
      return false
    }
    if (!sameSession) this.retire(this.token)
    this.token = accessToken
    this.schedule(jwt.expires)
    this.showPrompt(false)
    this.pending.release()
    this.pending = undefined
    return true
  }

  close() {
    if (this.closed) return this.revocations
    this.closed = true
    this.retire(this.token)
    this.token = ''
    window.clearTimeout(this.timer)
    this.pending?.release()
    this.pending = undefined
    return this.revocations
  }

  async request(send: (token: string) => Promise<Response>): Promise<Response> {
    // Timers can be suspended while the tab is in the background.
    if (this.pending || Date.now() >= this.renewAt) await this.prompt()
    if (this.closed) throw new Error('ログインし直してください。')
    const token = this.token
    let response = await send(token)
    // Concurrent 401s share one prompt. Never retry a 403 or a network failure.
    if (response.status === 401 && !this.closed) {
      if (this.token === token) await this.prompt()
      if (!this.closed) response = await send(this.token)
    }
    if (this.closed) throw new Error('ログインし直してください。')
    return response
  }
}

export function learnerFetch(access: LearnerAccess, url: string, init: RequestInit = {}) {
  const send = (token: string) => fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  })
  return typeof access === 'string' ? send(access) : access.request(send)
}

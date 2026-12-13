import type { LearningMetric } from './experimentSurvey'

const idleLimit = 180_000
const sessionGap = 30 * 60_000
const checkpointPeriod = 30_000

export interface ActivitySession {
  id: string
  lastInteraction: number
}

// D-026: never put an input event, its target, or its contents in the queue.
export function trackLearningActivity(
  session: ActivitySession,
  send: (metric: LearningMetric) => void,
) {
  let since: number | null = null
  const claim = (now: number) => {
    if (!session.id || now - session.lastInteraction >= sessionGap) session.id = crypto.randomUUID()
    send({ type: 'lease', values: { session_id: session.id } })
    since = now
  }
  const checkpoint = () => {
    if (since === null) return
    const now = Date.now()
    const end = Math.min(now, session.lastInteraction + idleLimit)
    const ms = Math.min(idleLimit, end - since)
    if (ms > 0) send({ type: 'active', values: { session_id: session.id, ms } })
    since = now >= session.lastInteraction + idleLimit ? null : now
  }
  const stop = () => {
    checkpoint()
    since = null
  }
  const interact = () => {
    if (document.hidden) return
    const now = Date.now()
    if (now - session.lastInteraction >= idleLimit) checkpoint()
    if (since === null) claim(now)
    session.lastInteraction = now
  }
  const onVisibility = () => document.hidden ? stop() : interact()
  const onBlur = () => {
    // Interacting with the sandboxed preview moves focus into its iframe.
    if (!(document.activeElement instanceof HTMLIFrameElement)) stop()
  }
  const events = ['pointerdown', 'keydown', 'scroll', 'change', 'input']
  for (const event of events) document.addEventListener(event, interact, true)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', stop)
  window.addEventListener('blur', onBlur)
  window.addEventListener('focus', interact)
  const timer = window.setInterval(() => {
    // Reclaim the lease after interaction on this device. Idle tabs never renew it.
    const interacted = since !== null && session.lastInteraction > since
    checkpoint()
    if (interacted && since !== null && !document.hidden) claim(since)
  }, checkpointPeriod)
  interact()
  return () => {
    window.clearInterval(timer)
    for (const event of events) document.removeEventListener(event, interact, true)
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', stop)
    window.removeEventListener('blur', onBlur)
    window.removeEventListener('focus', interact)
    stop()
  }
}

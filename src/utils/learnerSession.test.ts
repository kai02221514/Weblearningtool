// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { LearnerSession } from './learnerSession'
import { SurveyEventQueue } from './experimentSurvey'
import { revokeLocalSession } from '../../supabase/functions/_shared/sessionLogout'

vi.mock('../../supabase/functions/_shared/sessionLogout', () => ({
  revokeLocalSession: vi.fn(async () => true),
}))

vi.mock('../config/supabase', () => ({
  SUPABASE_URL: 'https://synthetic.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'synthetic',
  validateSupabaseConfig: vi.fn(),
}))

afterEach(() => {
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function login(sub: string, expiresInSeconds = 3600, sessionId?: string) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds
  return { userId: sub, accessToken: 'header.' + btoa(JSON.stringify({ sub, exp, session_id: sessionId })).replace(/=+$/, '') + '.signature' }
}

function setup() {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-12T12:00:00Z'))
  const prompt = vi.fn()
  const session = LearnerSession.start(login('a').accessToken, 'a', prompt)
  if (typeof session === 'string') throw new Error('Missing session')
  return { session, prompt }
}

it('prompts before expiry and retains the order and IDs of queued research events until the same user returns', async () => {
  const { session, prompt } = setup()
  const store = vi.spyOn(Storage.prototype, 'setItem')
  const send = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', send)
  const queue = new SurveyEventQueue(session)
  vi.advanceTimersByTime(3510_000)
  expect(prompt).toHaveBeenCalledWith(true)
  const first = queue.enqueue({ kind: 'stage', id: 'visit', data: { stage: 'reflection' } })
  const second = queue.enqueue({ kind: 'complete', id: 'visit', data: {} })
  vi.advanceTimersByTime(120_000)
  expect(session.resume(login('b'))).toBe(false)
  expect(session.resume({ ...login('b'), userId: 'a' })).toBe(false)
  expect(session.resume(login('a', -10))).toBe(false)
  expect(send).not.toHaveBeenCalled()
  const replacement = login('a')
  expect(session.resume(replacement)).toBe(true)
  await Promise.all([first, second])
  expect(send.mock.calls.map(([, request]) => JSON.parse(String(request?.body)))).toEqual([
    { p_id: 'visit', p_kind: 'stage', p_data: { stage: 'reflection' } },
    { p_id: 'visit', p_kind: 'complete', p_data: {} },
  ])
  expect(send.mock.calls[0][1]?.headers).toMatchObject({ Authorization: 'Bearer ' + replacement.accessToken })
  expect(prompt).toHaveBeenLastCalledWith(false)
  expect(store).not.toHaveBeenCalled()
  store.mockRestore()
  session.close()
})

it('coalesces concurrent 401s and retries only once, never retrying a denial or an offline request', async () => {
  const { session, prompt } = setup()
  const unauthorized = vi.fn(async () => new Response(null, { status: 401 }))
  const saves = [session.request(unauthorized), session.request(unauthorized)]
  await vi.advanceTimersByTimeAsync(10_000)
  expect(prompt).toHaveBeenCalledTimes(1)
  expect(session.resume(login('a'))).toBe(true)
  expect((await Promise.all(saves)).map(response => response.status)).toEqual([401, 401])
  expect(unauthorized).toHaveBeenCalledTimes(4)
  const denied = vi.fn(async () => new Response(null, { status: 403 }))
  expect((await session.request(denied)).status).toBe(403)
  expect(denied).toHaveBeenCalledTimes(1)
  const offline = vi.fn().mockRejectedValue(new Error('offline'))
  await expect(session.request(offline)).rejects.toThrow('offline')
  expect(offline).toHaveBeenCalledTimes(1)
  expect(prompt).toHaveBeenCalledTimes(2)
  session.close()
})

it('does not replay a blocked save or accept a late sign-in after an explicit logout', async () => {
  const { session } = setup()
  vi.advanceTimersByTime(3600_000)
  const send = vi.fn()
  const pending = session.request(send)
  session.close()
  expect(session.resume(login('a'))).toBe(false)
  await expect(pending).rejects.toThrow('ログイン')
  expect(send).not.toHaveBeenCalled()
  expect(revokeLocalSession).toHaveBeenCalledTimes(2)
})

it('retires the old login and a rejected replacement, then closes the new login exactly once', async () => {
  const { session } = setup()
  const old = login('a')
  vi.advanceTimersByTime(3510_000)
  const rejected = login('b')
  const replacement = login('a')
  expect(session.resume(rejected)).toBe(false)
  expect(session.resume(replacement)).toBe(true)
  expect(vi.mocked(revokeLocalSession).mock.calls.map(c => c[2])).toEqual([rejected.accessToken, old.accessToken])
  await expect(Promise.all([session.close(), session.close()])).resolves.toEqual([true, true])
  expect(revokeLocalSession).toHaveBeenCalledTimes(3)
  expect(revokeLocalSession).toHaveBeenLastCalledWith('https://synthetic.invalid', 'synthetic', replacement.accessToken)
})

it('keeps a renewed token for the same Supabase session until logout', async () => {
  vi.useFakeTimers()
  const initial = login('a', 3600, 'same')
  const session = LearnerSession.start(initial.accessToken, 'a', vi.fn())
  if (typeof session === 'string') throw new Error('Missing session')
  vi.advanceTimersByTime(3510_000)
  const next = login('a', 3600, 'same')
  expect(session.resume(initial)).toBe(false)
  expect(session.resume(next)).toBe(true)
  expect(revokeLocalSession).not.toHaveBeenCalled()
  await session.close()
  expect(revokeLocalSession).toHaveBeenCalledExactlyOnceWith('https://synthetic.invalid', 'synthetic', next.accessToken)
})

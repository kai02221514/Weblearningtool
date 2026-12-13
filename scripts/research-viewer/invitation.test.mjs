// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { acceptInvitation } from './invitation.mjs'

const config = { origin: 'https://test.invalid', key: 'sb_publishable_fake' }
const get = id => document.getElementById(id)
afterEach(() => { window.dispatchEvent(new Event('pagehide')); vi.unstubAllGlobals() })

it.each([true, false])('checks invite ownership before setting a password (match=%s)', async match => {
  document.body.innerHTML = readFileSync('scripts/research-viewer/index.html', 'utf8')
  get('invitation').showModal = vi.fn()
  get('invitation').close = vi.fn()
  history.replaceState(null, '', '/research/#type=invite&access_token=synthetic&refresh_token=unused')
  const paths = []
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    paths.push([url, init.method])
    return Response.json({ invited_at: 'now', email_confirmed_at: 'now', email: 'sample@example.invalid' })
  }))
  acceptInvitation(config)
  expect(location.hash).toBe('')
  get('invite-email').value = match ? 'sample@example.invalid' : 'other@example.invalid'
  get('new-password').value = get('confirm-password').value = 'synthetic-test'
  await get('activate').onsubmit({ preventDefault() {} })
  expect(paths.map(row => row[1])).toEqual(match ? ['GET', 'PUT', 'POST'] : ['GET'])
  expect(paths.every(([url]) => url.startsWith(config.origin + '/auth/v1/'))).toBe(true)
  if (match) expect(get('new-password').value).toBe('')
})

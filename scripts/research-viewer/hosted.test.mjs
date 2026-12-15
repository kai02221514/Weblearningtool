// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { fetchResearch } = vi.hoisted(() => ({ fetchResearch: vi.fn() }))
vi.mock('./fetch-research.mjs', async original => ({ ...await original(), fetchResearch }))

const origin = 'https://abcdefghijklmnopqrst.supabase.co'
const key = 'sb_publishable_test'
const login = { email: 'sample@example.invalid', password: 'test-only', families: ['analysis'] }
const invite = '/research/#type=invite&access_token=synthetic-invite&refresh_token=synthetic-refresh'
const get = id => document.getElementById(id)

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('MODE', 'ten')
  vi.stubEnv('VITE_SUPABASE_URL', origin)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', key)
  fetchResearch.mockResolvedValue([])
  document.body.innerHTML = readFileSync('scripts/research-viewer/index.html', 'utf8')
  get('invitation').showModal = vi.fn()
  get('invitation').close = vi.fn()
  history.replaceState(null, '', '/research/')
})

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'))
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  history.replaceState(null, '', '/')
})

it('checks the edition at each retrieval before authenticating the researcher', async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json('experiment-ten/v1'))
    .mockResolvedValueOnce(Response.json('experiment-todo/v2'))
  vi.stubGlobal('fetch', request)
  const { snapshot } = await import('./hosted.mjs')
  expect(request).not.toHaveBeenCalled()
  const signal = new AbortController().signal
  expect(await snapshot(login, signal)).toEqual({ bundles: [] })
  expect(fetchResearch).toHaveBeenCalledWith({ origin, key }, login, signal)
  expect((await snapshot(login, signal)).message).toContain('10章版')
  expect(fetchResearch).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledTimes(2)
  for (const [url, init] of request.mock.calls) {
    expect(url).toBe(origin + '/rest/v1/rpc/experiment_catalog_version')
    expect(init.headers).toEqual({ apikey: key, 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body)).toEqual({ p_material_version: 'experiment-lessons/ten-v2' })
    expect(init.credentials).toBe('omit')
  }
})

it.each([true, false])('removes the invite fragment before checking the database (match=%s)', async match => {
  history.replaceState(null, '', invite)
  let readyBeforeRequest = false
  const request = vi.fn(async () => {
    readyBeforeRequest = location.hash === '' && get('invitation').showModal.mock.calls.length === 0
    return Response.json(match ? 'experiment-ten/v1' : 'experiment-todo/v2')
  })
  vi.stubGlobal('fetch', request)
  await import('./hosted.mjs')
  expect(request).toHaveBeenCalledOnce()
  expect(readyBeforeRequest).toBe(true)
  expect(JSON.stringify(request.mock.calls)).not.toMatch(/synthetic-invite|synthetic-refresh|Authorization/)
  expect(location.hash).toBe('')
  expect(get('invitation').showModal).toHaveBeenCalledTimes(match ? 1 : 0)
  if (!match) expect(get('status').textContent).toContain('10章版')
})

it('does not open an invite after leaving while the preflight was pending', async () => {
  history.replaceState(null, '', invite)
  vi.stubGlobal('fetch', vi.fn(async () => {
    window.dispatchEvent(new Event('pagehide'))
    return Response.json('experiment-ten/v1')
  }))
  await import('./hosted.mjs')
  expect(get('invitation').showModal).not.toHaveBeenCalled()
  expect(location.hash).toBe('')
})

it('keeps the eight-unit hosted viewer free of ten-chapter RPCs', async () => {
  vi.stubEnv('MODE', 'experiment')
  history.replaceState(null, '', invite)
  const request = vi.fn(async () => new Response())
  vi.stubGlobal('fetch', request)
  const { snapshot } = await import('./hosted.mjs')
  expect(get('invitation').showModal).toHaveBeenCalledOnce()
  expect(await snapshot(login)).toEqual({ bundles: [] })
  expect(request).not.toHaveBeenCalled()
  expect(fetchResearch).toHaveBeenCalledOnce()
})

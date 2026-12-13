import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connection } from './supabase.mjs'
import { startResearchViewer } from './serve.mjs'

const config = { origin: 'https://example.invalid', key: 'sb_publishable_test' }
const credentials = { email: 'test@example.invalid', password: 'dummy-input' }
const manifest = schema_version => [{ schema_version, exported_at: '2026-12-13T00:00:00Z' }]
const analysis = {
  manifest: manifest('analysis/3'), participants: [{ participant_id: 'p', email: 'private', user_id: 'private' }],
  displays: [], candidates: [], visits: [], visit_stages: [], errors: [], surveys: [], questions: [], answers: [],
}
const metrics = {
  manifest: manifest('metrics/1'), diagnoses: [], activity: [], comments: [],
  events: [{ participant_id: 'p', event_sequence: 1, occurrence: 1, kind: 'timer', action: 'notice' }],
}

describe('connection', () => {
  it('only uses a whole configured pair and refuses secret keys, credentials and remote HTTP', () => {
    const env = { VITE_SUPABASE_URL: config.origin, VITE_SUPABASE_PUBLISHABLE_KEY: config.key }
    expect(connection(env)).toEqual(config)
    expect(connection({ ...env, RESEARCH_SUPABASE_URL: 'https://different.invalid' })).toBeNull()
    expect(connection({ ...env, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_test' })).toBeNull()
    expect(connection({ ...env, VITE_SUPABASE_URL: 'http://remote.invalid' })).toBeNull()
    expect(connection({ ...env, VITE_SUPABASE_URL: 'https://user@remote.invalid' })).toBeNull()
    expect(connection({ ...env, RESEARCH_SUPABASE_URL: 'http://127.0.0.1:1234',
      RESEARCH_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_other' })?.origin).toBe('http://127.0.0.1:1234')
  })
})

describe('research viewer snapshot', () => {
  let viewer
  let headers
  const http = globalThis.fetch
  const rpcPaths = []
  let outputs
  let denied
  beforeEach(async () => {
    viewer = await startResearchViewer(config)
    headers = { origin: new URL(viewer.url).origin, 'x-research-viewer': '1', 'content-type': 'application/json' }
    outputs = { export_experiment_analysis: analysis, export_learning_metrics: metrics }
    denied = false
    rpcPaths.length = 0
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const { origin, pathname, searchParams } = new URL(url)
      expect(origin).toBe(config.origin)
      expect(init.redirect).toBe('error')
      if (pathname === '/auth/v1/token') {
        expect(searchParams.get('grant_type')).toBe('password')
        const { email, password } = JSON.parse(init.body)
        if (email !== credentials.email || password !== credentials.password) {
          return Response.json({ message: 'private' }, { status: 400 })
        }
        return Response.json({ access_token: 'fake-access', refresh_token: 'fake-refresh', expires_in: 3600,
          token_type: 'bearer', user: { id: 'private' } })
      }
      if (pathname === '/auth/v1/logout') {
        rpcPaths.push('logout-' + searchParams.get('scope'))
        return new Response(null, { status: 204 })
      }
      expect(new Headers(init.headers).get('authorization')).toBe('Bearer fake-access')
      const name = pathname.split('/').at(-1)
      rpcPaths.push(name)
      if (denied) return Response.json({ code: '42501', message: 'private' }, { status: 403 })
      return outputs[name] ? Response.json(outputs[name]) : Response.json({ message: 'private' }, { status: 404 })
    }))
  })
  afterEach(async () => {
    vi.unstubAllGlobals()
    await new Promise(resolve => viewer.server.close(resolve))
  })
  function post(families, changes = {}, overrides = {}) {
    return http(viewer.url + 'api/snapshot', { method: 'POST', headers: { ...headers, ...overrides },
      body: JSON.stringify({ ...credentials, families, ...changes }) })
  }
  it('delivers only the configured origin and whitelisted columns after authentication', async () => {
    const settings = await http(viewer.url + 'api/connection')
    expect(await settings.json()).toEqual({ origin: config.origin })
    const result = await post(['analysis', 'metrics'])
    expect(result.status).toBe(200)
    expect(result.headers.get('cache-control')).toBe('no-store')
    const text = await result.text()
    expect(text).not.toMatch(/private|fake-access|fake-refresh|dummy-input|sb_publishable/)
    const { bundles } = JSON.parse(text)
    expect(bundles[0].tables.participants).toEqual([{ participant_id: 'p' }])
    expect(bundles[1].tables.events[0].action).toBe('notice')
    expect(rpcPaths).toEqual(['export_experiment_analysis', 'export_learning_metrics', 'logout-local'])
  })
  it('rejects an untrusted origin, non-JSON, invalid selections and oversized requests before auth', async () => {
    expect((await post(['analysis'], {}, { origin: 'https://other.invalid' })).status).toBe(403)
    expect((await post(['analysis'], {}, { 'content-type': 'text/plain' })).status).toBe(403)
    for (const selection of [[], ['withdraw-confirmed'], ['metrics', 'metrics']]) expect((await post(selection)).status).toBe(400)
    expect((await post(['metrics'], { email: 'a'.repeat(8500) })).status).toBe(413)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
  it('never returns data for an invalid password or participant and ends a denied session', async () => {
    expect((await post(['analysis'], { password: 'wrong' })).status).toBe(401)
    denied = true
    const result = await post(['metrics'])
    expect(result.status).toBe(403)
    expect(await result.text()).not.toMatch(/private|bundles/)
    expect(rpcPaths).toEqual(['export_learning_metrics', 'logout-local'])
  })
  it('refuses partial or inconsistent results and reauthenticates on retry', async () => {
    const missing = await post(['analysis', 'reflections'])
    expect(missing.status).toBe(502)
    expect(await missing.text()).not.toMatch(/private|bundles/)
    outputs.export_learning_metrics = { ...metrics, events: [{ ...metrics.events[0], participant_id: 'another' }] }
    expect((await post(['analysis', 'metrics'])).status).toBe(409)
    expect(rpcPaths.filter(p => p === 'logout-local')).toHaveLength(2)
  })
})

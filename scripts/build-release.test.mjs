import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepareRelease, releaseConfig, signupFlag, routeSurveyFlag } from './build-release.mjs'

const url = 'https://abcdefghijklmnopqrst.supabase.co'
const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }
describe('ten-chapter release preflight', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does not contact a DB for existing releases, missing settings or invalid flags', async () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    expect((await prepareRelease(env, [])).mode).toBe('experiment')
    expect((await prepareRelease(env, ['--open-signup', '--route-survey'])).signup).toBe('1')
    await expect(prepareRelease({}, ['--ten'])).rejects.toThrow('配布用')
    await expect(prepareRelease(env, ['--ten', '--open-signup'])).rejects.toThrow('評価票')
    expect(request).not.toHaveBeenCalled()
  })

  it('checks a ten-chapter release with only the selected public key, whether signup is open or closed', async () => {
    const request = vi.fn(async () => Response.json('experiment-ten/v1'))
    vi.stubGlobal('fetch', request)
    expect(await prepareRelease(env, ['--ten'])).toMatchObject({ mode: 'ten', signup: '0', routeSurvey: '1' })
    expect(await prepareRelease(env, ['--ten', '--open-signup', '--route-survey']))
      .toMatchObject({ mode: 'ten', signup: '1', routeSurvey: '1' })
    expect(request).toHaveBeenCalledTimes(2)
    for (const [endpoint, init] of request.mock.calls) {
      expect(endpoint).toBe(url + '/rest/v1/rpc/experiment_catalog_version')
      expect(init).toMatchObject({ method: 'POST', redirect: 'error', cache: 'no-store', credentials: 'omit' })
      expect(JSON.parse(init.body)).toEqual({ p_material_version: 'experiment-lessons/ten-v2' })
      expect(init.headers).toEqual({ apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' })
    }
  })

  it.each([
    ['wrong edition', () => Response.json('experiment-todo/v2')],
    ['HTTP failure', () => Response.json('experiment-ten/v1', { status: 403 })],
    ['unparseable reply', () => new Response('unexpected response')],
    ['connection error', () => { throw new Error('synthetic confidential detail') }],
  ])('blocks the ten-chapter release on %s', async (_, respond) => {
    vi.stubGlobal('fetch', vi.fn(respond))
    await expect(prepareRelease(env, ['--ten'])).rejects.toThrow(/^10章版の接続先を確認できません。公開設定を担当者に確認してください。$/)
  })
})

describe('participant deployment', () => {
  it('only opens signup for an explicit release flag', () => {
    expect(routeSurveyFlag(['--open-signup'])).toBe('0')
    expect(routeSurveyFlag(['--open-signup', '--route-survey'])).toBe('1')
    expect(signupFlag(['--open-signup', '--route-survey'])).toBe('1')
    expect(() => signupFlag(['--route-survey'])).toThrow()
    expect(signupFlag([])).toBe('0')
    expect(signupFlag(['--open-signup'])).toBe('1')
    expect(() => signupFlag(['--open-signup', 'false'])).toThrow('--open-signup')
    expect(() => signupFlag(['--signup'])).toThrow('--open-signup')
  })
  it('only sends hosted viewer requests to the selected project', () => {
    const config = releaseConfig(env)
    for (const { headers } of config.routes.slice(0, 2)) {
      expect(headers['Cache-Control']).toContain('no-store')
      expect(headers['Content-Security-Policy']).toContain('connect-src ' + url + ';')
      expect(headers['Content-Security-Policy']).not.toContain('unsafe-inline')
      expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    }
  })
  it.each([{ VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_notvalid' },
    { VITE_SUPABASE_PUBLISHABLE_KEY: 'legacy.jwt.token' }, { VITE_SUPABASE_URL: url + '/other' },
    { VITE_SUPABASE_URL: 'http://127.0.0.1:4444' }, { VITE_ENABLE_EXPERIMENT_SIGNUP: '1' },
    { VITE_ENABLE_LOCAL_LEARNING_PROGRESS: '1' }])('rejects unsafe settings %o', override => {
    expect(() => releaseConfig({ ...env, ...override })).toThrow('配布用')
  })
})

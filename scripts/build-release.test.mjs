import { describe, expect, it } from 'vitest'
import { releaseConfig, signupFlag, routeSurveyFlag } from './build-release.mjs'

const url = 'https://abcdefghijklmnopqrst.supabase.co'
const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' }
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

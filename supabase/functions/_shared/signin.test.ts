import { describe, expect, it } from 'vitest'
import { publicSigninFailure } from './signin'

describe('publicSigninFailure', () => {
  it('returns the same 401 message regardless of the contents of the authentication rejection', () => {
    const providerError = { status: 400, code: 'invalid_credentials', message: 'internal provider data' }
    expect(publicSigninFailure(providerError)).toEqual({ status: 401, message: 'メールアドレスまたはパスワードが正しくありません' })
  })

  it('keeps the confirmation and input-error messages actionable', () => {
    expect(publicSigninFailure({ status: 400, code: 'email_not_confirmed' })).toMatchObject({ status: 401 })
    expect(publicSigninFailure({ status: 400, code: 'email_not_confirmed' }).message).toContain('確認メール')
    expect(publicSigninFailure({ status: 422, code: 'validation_failed' })).toMatchObject({ status: 400 })
  })

  it.each([{ status: 429 }, { status: 400, code: 'over_request_rate_limit' }])('maps a throttled response to 429 (%j)', error => {
    expect(publicSigninFailure(error)).toEqual({ status: 429, message: 'ログイン試行が混み合っています。時間をおいてもう一度お試しください' })
  })

  it.each([{ status: 500 }, { status: 504 }, { status: 0 }, undefined])('returns a generic temporary failure (%j)', error => {
    expect(publicSigninFailure(error)).toEqual({ status: 503, message: '現在ログインを完了できません。時間をおいてもう一度お試しください' })
  })
})

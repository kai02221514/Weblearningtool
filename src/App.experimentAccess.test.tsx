// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./config/supabase', async importOriginal => ({
  ...await importOriginal<typeof import('./config/supabase')>(),
  SUPABASE_URL: 'https://supabase.example.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'synthetic-publishable-key',
  validateSupabaseConfig: vi.fn(),
}))

vi.mock('./utils/auth', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/auth')>(),
  signin: vi.fn(async () => ({
    success: true,
    accessToken: 'synthetic-access-token',
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'synthetic@example.invalid',
    displayName: '合成利用者',
  })),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function stubExperimentResponses(...responses: Response[]) {
  const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected experiment request'))
  for (const response of responses) {
    request.mockResolvedValueOnce(response)
  }
  vi.stubGlobal('fetch', request)
  return request
}

function progressResponse() {
  return Response.json({
    diagnosis: {
      programming_experience: 'no',
      rule_confidence: 'none',
      knowledge_concept: 'unknown',
    },
    completed_node_ids: [],
  })
}

async function signIn() {
  const user = userEvent.setup()
  render(<App experimentMode experimentSurveyEnabled />)
  await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))
  return user
}

describe('experiment participant access and logout', () => {
  it('directs a participant denied access towards the researcher and omits retry', async () => {
    const request = stubExperimentResponses(new Response(null, { status: 403 }))

    await signIn()

    expect((await screen.findByRole('alert')).textContent).toContain('研究担当者にお問い合わせください')
    expect(screen.queryByRole('button', { name: 'もう一度確認する' })).toBeNull()
    expect(screen.getByRole('button', { name: 'ログイン画面へ戻る' })).not.toBeNull()
    expect(request).toHaveBeenCalledExactlyOnceWith(
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_survey',
      expect.any(Object),
    )
  })

  it('offers retry and restores the dashboard after a temporary progress failure', async () => {
    const request = stubExperimentResponses(
      Response.json(null),
      new Response(null, { status: 503 }),
      Response.json(null),
      progressResponse(),
      new Response(null, { status: 204 }),
    )

    const user = await signIn()

    expect((await screen.findByRole('alert')).textContent).toContain('保存済みの診断と学習進捗を読み込めませんでした')
    await user.click(screen.getByRole('button', { name: 'もう一度確認する' }))
    expect(await screen.findByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_survey',
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_progress',
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_survey',
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_progress',
      'https://supabase.example.invalid/rest/v1/rpc/log_experiment_survey_event',
    ])
  })

  it('keeps the dashboard when saving prevents logout and resends the same recommendation event', async () => {
    const request = stubExperimentResponses(
      Response.json(null),
      progressResponse(),
      new Response(null, { status: 503 }),
      new Response(null, { status: 503 }),
      new Response(null, { status: 204 }),
    )

    const user = await signIn()

    expect((await screen.findByRole('alert')).textContent).toContain('学習体験を保存できませんでした')
    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    const retry = await screen.findByRole('button', { name: '保存を再試行してログイン画面へ戻る' })
    expect(screen.getByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'ログインする' })).toBeNull()
    expect(screen.getByRole('button', { name: '未送信の記録を保存せずログイン画面へ戻る' })).not.toBeNull()

    await user.click(retry)
    expect(await screen.findByRole('button', { name: 'ログインする' })).not.toBeNull()

    const eventRequests = request.mock.calls.filter(
      ([url]) => url === 'https://supabase.example.invalid/rest/v1/rpc/log_experiment_survey_event',
    )
    expect(eventRequests).toHaveLength(3)
    expect(JSON.parse(String(eventRequests[0][1]?.body))).toMatchObject({
      p_kind: 'display',
      p_id: expect.any(String),
      p_data: { candidates: expect.arrayContaining([expect.objectContaining({ node_id: 'html-000' })]) },
    })
    for (const [, init] of eventRequests.slice(1)) {
      expect(init?.body).toEqual(eventRequests[0][1]?.body)
    }
  })
})

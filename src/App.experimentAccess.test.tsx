// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { resolvePilotQuizByNodeId } from './features/quiz/quizUiModel'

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

function stubExperimentResponses(...responses: (Response | Promise<Response>)[]) {
  const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected experiment request'))
  for (const response of responses) {
    request.mockImplementationOnce(() => Promise.resolve(response))
  }
  vi.stubGlobal('fetch', request)
  return request
}

function progressResponse(completedNodeIds: string[] = []) {
  return Response.json({
    diagnosis: {
      programming_experience: 'no',
      rule_confidence: 'none',
      knowledge_concept: 'unknown',
    },
    completed_node_ids: completedNodeIds,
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

function pendingResponse() {
  let resolve!: (response: Response) => void
  const promise = new Promise<Response>(complete => { resolve = complete })
  return { promise, resolve }
}

it('opens the next recommendation after one click while its display is saving and links each revisit to its own display', async () => {
  const nextDisplay = pendingResponse()
  const nextVisit = pendingResponse()
  const saved = () => new Response(null, { status: 204 })
  const request = stubExperimentResponses(
    Response.json(null), progressResponse(['html-000', 'html-010']),
    saved(), saved(), saved(), nextDisplay.promise, nextVisit.promise, saved(), saved(),
  )
  const events = () => request.mock.calls.slice(2).map(([, init]) => JSON.parse(String(init?.body)))
  const user = await signIn()

  const startingCard = await screen.findByTestId('route-recommendation-html-020')
  await user.click(within(startingCard).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('button', { name: '教材を開始する' }))
  await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

  const quiz = resolvePilotQuizByNodeId('html-020')
  if (!quiz) throw new Error('Missing quiz for html-020')
  for (const [index, question] of quiz.questions.entries()) {
    if (question.type === 'single-choice') {
      const choiceIndex = question.choices.findIndex(choice => choice.id === question.correctChoiceId)
      await user.click(screen.getAllByRole('radio')[choiceIndex])
    } else {
      fireEvent.change(screen.getByPlaceholderText('回答を入力'), { target: { value: question.correctAnswer } })
    }
    await user.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
  }

  await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
  fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
    target: { value: '<!DOCTYPE html><html><head><title>確認</title></head><body><p>お知らせ</p><hr><p>次の話題です。</p></body></html>' },
  })
  await user.click(screen.getByRole('button', { name: '条件を確認' }))
  await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
  await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
  await user.click(screen.getByRole('button', { name: '単元を完了する' }))
  await user.click(await screen.findByRole('button', { name: '学習一覧で次の推薦を見る' }))

  const nextCard = screen.getByTestId('route-recommendation-html-021')
  const nextButton = within(nextCard).getByRole('button', { name: 'この単元を始める' })
  expect((nextButton as HTMLButtonElement).disabled).toBe(false)
  await user.click(nextButton)
  const waitingButton = within(nextCard).getByRole('button', { name: '単元を開いています…' })
  expect((waitingButton as HTMLButtonElement).disabled).toBe(true)
  expect(waitingButton.getAttribute('aria-busy')).toBe('true')
  expect(events().map(event => event.p_kind)).toEqual(['display', 'start', 'complete', 'display'])

  await act(async () => { nextDisplay.resolve(saved()) })
  expect(events()[4]).toMatchObject({
    p_kind: 'start',
    p_data: { node_id: 'html-021', entry: 'recommendation', display_id: events()[3].p_id },
  })
  expect(waitingButton.getAttribute('aria-busy')).toBe('true')
  await act(async () => { nextVisit.resolve(saved()) })
  expect(await screen.findByRole('button', { name: '教材を開始する' })).not.toBeNull()

  await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
  const revisitCard = screen.getByTestId('route-recommendation-html-021')
  await user.click(within(revisitCard).getByRole('button', { name: 'この単元を始める' }))
  expect(await screen.findByRole('button', { name: '教材を開始する' })).not.toBeNull()

  await waitFor(() => expect(events()).toHaveLength(7))
  expect(events()[5]).toMatchObject({ p_kind: 'display', p_id: expect.any(String) })
  expect(events()[5].p_id).not.toBe(events()[3].p_id)
  expect(events()[6]).toMatchObject({
    p_kind: 'start',
    p_data: { node_id: 'html-021', entry: 'recommendation', display_id: events()[5].p_id },
  })
  expect(events()[6].p_id).not.toBe(events()[4].p_id)
})

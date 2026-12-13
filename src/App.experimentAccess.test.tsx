// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { MVP_NODE_IDS } from './domain/mvpScope'
import { EXPERIMENT_CURRICULUM, EXPERIMENT_NODE_IDS } from './domain/experimentCurriculum'
import { getDiagnosis, saveDiagnosis, signin } from './utils/auth'
import { completeUnitWithMetacognition, loadMetacognition } from './utils/metacognition'
import { resolvePilotQuizByNodeId, resolveQuizByNodeId } from './features/quiz/quizUiModel'

vi.mock('./config/supabase', async importOriginal => ({
  ...await importOriginal<typeof import('./config/supabase')>(),
  SUPABASE_URL: 'https://supabase.example.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'synthetic-publishable-key',
  validateSupabaseConfig: vi.fn(),
}))

vi.mock('./utils/auth', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/auth')>(),
  getDiagnosis: vi.fn(async () => ({ status: 'incomplete', reason: 'missing' })),
  saveDiagnosis: vi.fn(),
  signin: vi.fn(async () => ({
    success: true,
    accessToken: 'synthetic-access-token',
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'synthetic@example.invalid',
    displayName: '合成利用者',
  })),
}))

vi.mock('./utils/learningProgress', () => ({
  learningProgressEnabled: false,
  loadCompletedNodes: vi.fn(async () => []),
}))
vi.mock('./utils/metacognition', () => ({
  completeUnitWithMetacognition: vi.fn(async () => null),
  loadMetacognition: vi.fn(async () => []),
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

function progressResponse(completedNodeIds: string[] = [], surveyStageTracking = false, surveyIssued = false, concept = 'unknown') {
  return Response.json({
    diagnosis: {
      programming_experience: 'no',
      rule_confidence: 'none',
      knowledge_concept: concept,
    },
    completed_node_ids: completedNodeIds,
    survey_issued: surveyIssued,
    ...(surveyStageTracking ? { survey_stage_tracking: true } : {}),
  })
}

function changedPersonalDiagnosis() {
  const diagnosis = {
    answers: { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'structure_style' },
    diagnosisVersion: 'diagnosis-k/v1', completedAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
  } as const
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis })
  return diagnosis
}

async function signIn(curriculum?: typeof EXPERIMENT_CURRICULUM, surveyEnabled = true) {
  const user = userEvent.setup()
  render(<App experimentMode experimentSurveyEnabled={surveyEnabled} curriculum={curriculum} />)
  await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))
  return user
}

describe('experiment participant access and logout', () => {
  it.each([true, false])('requires a new diagnosis for an old research copy, survey issued = %s', async issued => {
    const request = stubExperimentResponses(
      Response.json(issued ? { id: 'issued', version: 'follow-up/1', questions: [], scale: [], answers: {} } : null),
      progressResponse(['html-810'], false, issued, 'structure_style'),
    )
    await signIn(EXPERIMENT_CURRICULUM)
    expect(await screen.findByText(/もう一度3問/)).toBeTruthy()
    expect(screen.getAllByRole('combobox')).toHaveLength(3)
    expect(screen.queryByTestId('route-recommendation-html-810')).toBeNull()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('lets an account without research access use learning and the dedicated records page', async () => {
    const request = stubExperimentResponses(new Response(null, { status: 403 }))
    const user = await signIn()

    expect(await screen.findByRole('heading', { name: '初回診断（必須）' })).not.toBeNull()
    expect(screen.queryByText('研究記録へのアクセス権がありません。')).toBeNull()
    expect(request).toHaveBeenCalledExactlyOnceWith(
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_survey',
      expect.any(Object),
    )
    expect(loadMetacognition).toHaveBeenCalledWith('synthetic-access-token')

    request.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    expect(request).toHaveBeenLastCalledWith('https://supabase.example.invalid/auth/v1/logout?scope=local', expect.objectContaining({
      method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store', keepalive: true,
      headers: { apikey: 'synthetic-publishable-key', Authorization: 'Bearer synthetic-access-token' },
    }))
    vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: {
      answers: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'unknown' },
      diagnosisVersion: 'diagnosis-k/v1', completedAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
    } })
    request.mockResolvedValueOnce(new Response(null, { status: 403 }))
    vi.mocked(loadMetacognition).mockResolvedValueOnce([{
      nodeId: 'html-000', version: 'metacognition/1', conceptIds: ['html-structure'],
      note: '見出しの構造を練習した。', updatedAt: '2026-12-12T00:00:00Z',
    }])
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'ログインする' }))

    await user.click(await screen.findByRole('button', { name: '学習記録' }))
    expect(screen.getByRole('heading', { name: '学習記録' })).not.toBeNull()
    expect(screen.getByText('見出しの構造を練習した。')).not.toBeNull()
    expect(screen.getByText('HTMLで見出しや段落などの構造を表す')).not.toBeNull()
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('locks the learner screen immediately and reports an unconfirmed logout without reauthentication', async () => {
    let finish: (response: Response) => void
    const request = stubExperimentResponses(
      new Response(null, { status: 403 }),
      new Promise<Response>(resolve => { finish = resolve }),
    )
    const user = await signIn()
    await user.click(await screen.findByRole('button', { name: 'ログイン画面へ戻る' }))
    expect(screen.getByText('ログアウトしています…')).toBeTruthy()
    expect(screen.queryAllByRole('combobox')).toHaveLength(0)
    expect(screen.queryByLabelText('パスワード')).toBeNull()
    finish(new Response(null, { status: 401 }))
    expect((await screen.findByRole('alert')).textContent).toContain('サーバー側のログアウトを確認できませんでした')
    expect(screen.getByLabelText<HTMLInputElement>('パスワード').value).toBe('')
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('keeps personal learning available when the research service is temporarily unavailable', async () => {
    const request = stubExperimentResponses(Response.json(null), new Response(null, { status: 503 }))
    vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: {
      answers: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'unknown' },
      diagnosisVersion: 'diagnosis-k/v1', completedAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
    } })

    await signIn()

    expect(await screen.findByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    expect((await screen.findByRole('alert')).textContent).toContain('学習は続けられます')
    expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_survey',
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_progress',
    ])
  })

  it.each([true, false])('repairs a stale diagnosis before issuance with survey UI enabled = %s', async surveyEnabled => {
    const request = stubExperimentResponses(
      ...(surveyEnabled ? [Response.json(null)] : []), progressResponse(), Response.json({}),
    )
    const { answers } = changedPersonalDiagnosis()

    await signIn(undefined, surveyEnabled)
    expect(await screen.findByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    const save = request.mock.calls.find(([url]) => String(url).endsWith('/save_experiment_diagnosis'))
    expect(save).toBeDefined()
    expect(JSON.parse(String(save?.[1]?.body))).toEqual({
      p_programming_experience: answers.programming_experience,
      p_rule_confidence: answers.rule_confidence,
      p_knowledge_concept: answers.knowledge_concept,
    })
  })

  it('keeps sign-in and diagnosis edits personal after issuance even with the survey UI disabled', async () => {
    const request = stubExperimentResponses(progressResponse([], false, true))
    const personal = changedPersonalDiagnosis()
    vi.mocked(saveDiagnosis).mockResolvedValueOnce(personal)
    const user = await signIn(undefined, false)
    await user.click(await screen.findByRole('button', { name: '診断に回答・再回答' }))
    await user.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
    expect((await screen.findByTestId('dashboard-notice')).textContent).toContain('診断を保存し')
    expect(saveDiagnosis).toHaveBeenCalledWith(personal.answers, 'synthetic-access-token')
    expect(request.mock.calls.map(([url]) => url)).toEqual([
      'https://supabase.example.invalid/rest/v1/rpc/get_experiment_progress',
    ])
  })

  it('stops syncing if another session issues the survey between reading progress and repairing a diagnosis', async () => {
    const request = stubExperimentResponses(
      Response.json(null), progressResponse(), Response.json({ code: 'PT409' }, { status: 409 }),
    )
    changedPersonalDiagnosis()
    await signIn()
    expect(await screen.findByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    expect(screen.queryByText(/研究用の記録を確認できませんでした/)).toBeNull()
    expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('keeps the home and records page reachable after a saved research survey', async () => {
    changedPersonalDiagnosis()
    const request = stubExperimentResponses(
      Response.json({ id: 'synthetic-survey', version: 'follow-up/1', questions: [], scale: [], answers: {} }),
      progressResponse([...MVP_NODE_IDS]),
    )
    vi.mocked(loadMetacognition).mockResolvedValueOnce([{
      nodeId: 'html-000', version: 'metacognition/1', conceptIds: ['none'],
      note: '今回の学習を見返した。', updatedAt: '2026-12-12T00:00:00Z',
    }])
    const user = await signIn()

    expect(await screen.findByText('回答を保存しました。')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
    expect(screen.getByRole('button', { name: '学習後アンケート' })).not.toBeNull()
    await user.click(screen.getByRole('button', { name: '学習記録' }))

    expect(screen.getByText('今回の学習を見返した。')).not.toBeNull()
    expect(request).toHaveBeenCalledTimes(2)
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
    const locked = within(screen.getByTestId('route-recommendation-html-010'))
    expect(locked.getByTestId('primary-recommendation-reason').textContent).toContain('HTMLとは何か」で学ぶ内容')
    expect(locked.getByText('前提単元の完了待ち')).toBeTruthy()
    expect(locked.queryByRole('button')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    const retry = await screen.findByRole('button', { name: '保存を再試行してログイン画面へ戻る' })
    expect(screen.getByRole('heading', { name: 'おかえりなさい、合成利用者さん！' })).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'ログインする' })).toBeNull()
    expect(screen.getByRole('button', { name: '未送信の記録を保存せずログイン画面へ戻る' })).not.toBeNull()

    const logout = 'https://supabase.example.invalid/auth/v1/logout?scope=local'
    expect(request.mock.calls.some(([url]) => url === logout)).toBe(false)
    request.mockResolvedValueOnce(new Response(null, { status: 503 }))
    request.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await user.click(retry)
    expect(await screen.findByRole('button', { name: 'ログインする' })).not.toBeNull()
    expect(request.mock.calls.slice(-2).map(([url]) => url)).toEqual([logout, logout])
    expect(screen.queryByRole('alert')).toBeNull()

    const eventRequests = request.mock.calls.filter(
      ([url]) => url === 'https://supabase.example.invalid/rest/v1/rpc/log_experiment_survey_event',
    )
    expect(eventRequests).toHaveLength(3)
    expect(JSON.parse(String(eventRequests[0][1]?.body))).toMatchObject({
      p_kind: 'display',
      p_id: expect.any(String),
      p_data: { candidates: expect.arrayContaining([
        expect.objectContaining({ node_id: 'html-000', startable: true, reasons: ['DIAGNOSIS_START'] }),
        expect.objectContaining({ node_id: 'html-010', startable: false, reasons: [] }),
      ]) },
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

async function passHtml020Quiz(user: ReturnType<typeof userEvent.setup>) {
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
}

async function finishHtml020Practice(user: ReturnType<typeof userEvent.setup>) {
  fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
    target: { value: '<!DOCTYPE html><html><head><title>確認</title></head><body><p>お知らせ</p><hr><p>次の話題です。</p></body></html>' },
  })
  await user.click(screen.getByRole('button', { name: '条件を確認' }))
  await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
  await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
}

it('lets the learner retry the same research completion without blocking personal learning', async () => {
  localStorage.clear()
  const retry = pendingResponse()
  const saved = () => new Response(null, { status: 204 })
  const request = stubExperimentResponses(
    Response.json(null), progressResponse(['html-000', 'html-010']),
    saved(), saved(), new Response(null, { status: 503 }), retry.promise,
  )
  const user = await signIn()
  const startingCard = await screen.findByTestId('route-recommendation-html-020')
  await user.click(within(startingCard).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  await passHtml020Quiz(user)
  await finishHtml020Practice(user)
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))

  expect(await screen.findByText('単元の完了を保存しました。')).not.toBeNull()
  expect(screen.getByText(/研究用の学習記録が未送信です/)).not.toBeNull()
  const retryButton = screen.getByRole<HTMLButtonElement>('button', { name: '研究用の記録を再送する' })
  const continueButton = screen.getByRole<HTMLButtonElement>('button', { name: '学習一覧で次の推薦を見る' })
  await user.dblClick(retryButton)

  expect(retryButton.disabled).toBe(true)
  expect(continueButton.disabled).toBe(false)
  expect(screen.getByText(/研究用の学習記録を再送しています/)).not.toBeNull()
  const events = request.mock.calls.filter(([url]) => String(url).endsWith('/log_experiment_survey_event'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  expect(events.map(event => event.p_kind)).toEqual(['display', 'start', 'complete', 'complete'])
  expect(events[2]).toEqual({ p_kind: 'complete', p_id: events[1].p_id, p_data: {} })
  expect(events[3]).toEqual(events[2])

  await act(async () => { retry.resolve(saved()) })
  expect(await screen.findByText('研究用の学習記録も保存しました。')).not.toBeNull()
  expect(screen.queryByRole('button', { name: '研究用の記録を再送する' })).toBeNull()
})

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
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

  await passHtml020Quiz(user)
  await finishHtml020Practice(user)
  await user.click(screen.getByRole('checkbox', { name: '開始タグと終了タグの見分け方' }))
  await user.type(screen.getByLabelText(/学習メモ/), '閉じタグを練習した。')
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  expect(completeUnitWithMetacognition).toHaveBeenCalledWith(
    'synthetic-access-token', 'html-020', 'metacognition/1',
    { conceptIds: ['opening-closing-tags'], note: '閉じタグを練習した。' },
  )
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
    p_data: {
      node_id: 'html-021', entry: 'recommendation', display_id: events()[3].p_id,
      material_version: 'mvp-lessons/v1', question_set_version: 'quiz-html-021/v0.2',
    },
  })
  expect(waitingButton.getAttribute('aria-busy')).toBe('true')
  await act(async () => { nextVisit.resolve(saved()) })
  expect(await screen.findByRole('heading', { name: '4. html-021: 入れ子構造' })).not.toBeNull()

  await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
  const revisitCard = screen.getByTestId('route-recommendation-html-021')
  await user.click(within(revisitCard).getByRole('button', { name: 'この単元を開く' }))
  expect(await screen.findByRole('heading', { name: '4. html-021: 入れ子構造' })).not.toBeNull()

  await waitFor(() => expect(events()).toHaveLength(7))
  expect(events()[5]).toMatchObject({ p_kind: 'display', p_id: expect.any(String) })
  expect(events()[5].p_id).not.toBe(events()[3].p_id)
  expect(events()[6]).toMatchObject({
    p_kind: 'start',
    p_data: {
      node_id: 'html-021', entry: 'recommendation', display_id: events()[5].p_id,
      material_version: 'mvp-lessons/v1', question_set_version: 'quiz-html-021/v0.2',
    },
  })
  expect(events()[6].p_id).not.toBe(events()[4].p_id)
})

async function passIntroQuiz(user: ReturnType<typeof userEvent.setup>) {
  const quiz = resolveQuizByNodeId('html-800')!
  for (const [index, question] of quiz.questions.entries()) {
    if (question.type !== 'single-choice') throw new Error('Expected single choice')
    const correct = question.choices.findIndex(choice => choice.id === question.correctChoiceId)
    await user.click(screen.getAllByRole('radio')[correct])
    await user.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
  }
  await user.click(await screen.findByRole('button', { name: '合格済み：振り返りへ進む' }))
}

it('records the introduction editions and finishes from the quiz without any practice visit', async () => {
  localStorage.clear()
  const saved = () => new Response(null, { status: 204 })
  const request = stubExperimentResponses(Response.json(null), progressResponse([], true, false, 'roles_unknown'))
  request.mockImplementation(async () => saved())
  const user = await signIn(EXPERIMENT_CURRICULUM)

  const card = await screen.findByTestId('route-recommendation-html-800')
  expect(within(card).getByRole('button', { name: 'この単元を始める' }).getAttribute('aria-keyshortcuts')).toBe('1')
  await user.keyboard('1')
  await screen.findByRole('tab', { name: 'テキスト形式' })

  const events = request.mock.calls.filter(([url]) => String(url).endsWith('/log_experiment_survey_event'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  expect(events).toHaveLength(2)
  expect(events[1]).toMatchObject({
    p_kind: 'start',
    p_data: {
      node_id: 'html-800', entry: 'recommendation', display_id: events[0].p_id,
      material_version: 'experiment-lessons/v13', question_set_version: 'quiz-html-800/v1.2',
    },
  })
  const checkIntroSteps = () => {
    const flow = within(screen.getByRole('navigation', { name: '単元の学習段階' }))
    expect(flow.getAllByRole('listitem')).toHaveLength(3)
    expect(flow.queryByText('実践課題')).toBeNull()
  }
  checkIntroSteps()
  await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  checkIntroSteps()
  await user.keyboard('2')
  const answer = screen.getByRole('radio', { checked: true })
  const calls = request.mock.calls.length
  await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
  const review = within(await screen.findByRole('dialog', { name: '教材を見返す' }))
  expect(review.queryByText('教材を完了して確認テストへ')).toBeNull()
  await user.keyboard('1{ArrowRight}')
  expect(review.getByRole('tab', { name: 'スライド形式', selected: true })).toBeTruthy()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(answer))
  expect(screen.getByRole('radio', { checked: true })).toBe(answer)
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  expect(request.mock.calls.length).toBe(calls)
  await passIntroQuiz(user)
  checkIntroSteps()
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  await screen.findByText('単元の完了を保存しました。')
  const logged = () => request.mock.calls.filter(([url]) => String(url).endsWith('/log_experiment_survey_event'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  await waitFor(() => expect(logged().at(-1)?.p_kind).toBe('complete'))
  expect(logged().filter(event => event.p_kind === 'stage').map(event => event.p_data.stage)).toEqual(['quiz', 'reflection'])
  await user.click(screen.getByRole('button', { name: '学習一覧で次の推薦を見る' }))
  const intro = within(await screen.findByTestId('learning-node-html-800'))
  await user.click(intro.getByRole('button', { name: '復習する' }))
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  await user.click(await screen.findByRole('button', { name: '合格済み：振り返りへ進む' }))
  checkIntroSteps()
})

it('sends only reached stages for the active research visit, deduplicates resumption and hides the survey before completion', async () => {
  localStorage.clear()
  const quizResponse = pendingResponse()
  const reflectionResponse = pendingResponse()
  const saved = () => new Response(null, { status: 204 })
  const request = stubExperimentResponses(
    Response.json(null), progressResponse(['html-000', 'html-010'], true),
    saved(), saved(), quizResponse.promise, saved(), saved(), reflectionResponse.promise, saved(),
  )
  const events = () => request.mock.calls
    .filter(([url]) => String(url).endsWith('/log_experiment_survey_event'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  const stages = () => events().filter(event => event.p_kind === 'stage')
  const issued = () => request.mock.calls.some(([url]) => String(url).endsWith('/finish_experiment_learning'))
  const user = await signIn()

  const card = await screen.findByTestId('route-recommendation-html-020')
  await user.click(within(card).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  expect(stages()).toEqual([])
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  await screen.findByRole('heading', { name: '問題 1' })
  expect(stages().map(event => event.p_data)).toEqual([{ stage: 'quiz' }])
  const visitId = events().find(event => event.p_kind === 'start')?.p_id
  expect(visitId).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
  await user.click(screen.getByRole('button', { name: '続きから再開' }))
  expect(screen.getByRole('heading', { name: '問題 1' })).toBeTruthy()
  await act(async () => { quizResponse.resolve(saved()) })
  expect(stages()).toHaveLength(1)

  await passHtml020Quiz(user)
  await finishHtml020Practice(user)
  expect(stages()).toEqual([
    { p_kind: 'stage', p_id: visitId, p_data: { stage: 'quiz' } },
    { p_kind: 'stage', p_id: visitId, p_data: { stage: 'practice' } },
    { p_kind: 'stage', p_id: visitId, p_data: { stage: 'reflection' } },
  ])
  await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
  expect(screen.queryByText(/アンケート/)).toBeNull()
  await act(async () => { reflectionResponse.resolve(saved()) })
  expect(issued()).toBe(false)
  expect(stages()).toHaveLength(3)
  expect(events().some(event => event.p_kind === 'complete')).toBe(false)
})

it('prioritizes the survey over review after the last unit and flushes the display before issuing it', async () => {
  const display = pendingResponse()
  const saved = () => new Response(null, { status: 204 })
  const request = stubExperimentResponses(
    Response.json(null), progressResponse(EXPERIMENT_NODE_IDS.slice(1), true, false, 'roles_unknown'),
    saved(), saved(), saved(), saved(), saved(), display.promise,
    Response.json({
      id: 'synthetic-issued-survey', version: 'follow-up/2',
      questions: [{ id: 'next_clarity', text: '次の学習内容は明確でしたか？', available: true }],
      scale: [{ value: 5, label: 'とてもそう思う' }], answers: null,
    }),
  )
  const issued = () => request.mock.calls.some(([url]) => String(url).endsWith('/finish_experiment_learning'))
  const user = await signIn(EXPERIMENT_CURRICULUM)
  const card = await screen.findByTestId('route-recommendation-html-800')
  expect(screen.queryByText(/アンケート/)).toBeNull()
  await user.click(within(card).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  await passIntroQuiz(user)
  await user.click(screen.getByRole('checkbox', { name: /HTMLで入力欄やボタン/ }))
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  await user.click(await screen.findByRole('button', { name: 'ホームでアンケートの案内を見る' }))
  const banner = await screen.findByRole('region', { name: /8単元をすべて完了/ })
  expect(banner.compareDocumentPosition(screen.getByRole('button', { name: 'この単元を復習する' }))
    & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  const finishTrigger = screen.getByRole('button', { name: '学習を終えてアンケートへ' })
  finishTrigger.focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('alertdialog')).toBeTruthy()
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(finishTrigger))
  expect(issued()).toBe(false)
  await user.keyboard('{Enter}')
  await user.click(screen.getByRole('button', { name: '終了してアンケートへ' }))
  expect(issued()).toBe(false)
  await act(async () => { display.resolve(saved()) })
  expect(await screen.findByRole('heading', { name: '学習後アンケート' })).toBeTruthy()
  expect(issued()).toBe(true)

  await user.click(screen.getByRole('radio', { name: 'とてもそう思う' }))
  await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
  await user.click(screen.getByRole('button', { name: 'アンケートの回答に戻る' }))
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'とてもそう思う' }).checked).toBe(true)
  expect(request.mock.calls.some(([url]) => String(url).endsWith('/submit_experiment_survey'))).toBe(false)
})

it.each([true, false])('hides an issued or new survey when a required unit is missing (issued = %s)', async issued => {
  const request = stubExperimentResponses(
    Response.json(issued ? { id: 'issued', version: 'follow-up/2', questions: [], scale: [], answers: null } : null),
    progressResponse(EXPERIMENT_NODE_IDS.slice(1), true, issued, 'roles_unknown'),
    new Response(null, { status: 204 }),
  )
  await signIn(EXPERIMENT_CURRICULUM)
  await screen.findByTestId('learning-node-html-800')
  expect(screen.queryByText(/アンケート/)).toBeNull()
  expect(request.mock.calls.some(([url]) => String(url).endsWith('/finish_experiment_learning'))).toBe(false)
})

it('accepts a diagnostic skip without marking the skipped unit complete', async () => {
  stubExperimentResponses(Response.json(null), Response.json({
    diagnosis: { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' },
    completed_node_ids: EXPERIMENT_NODE_IDS.slice(1),
  }), new Response(null, { status: 204 }))
  await signIn(EXPERIMENT_CURRICULUM)
  expect(await screen.findByRole('button', { name: '学習を終えてアンケートへ' })).toBeTruthy()
  expect(screen.getByTestId('learning-node-html-800').textContent).toContain('診断でスキップ')
  expect(screen.getByText('100%')).toBeTruthy()
})

it.each(['survey', 'progress'])('retries a temporary %s failure before the first diagnosis', async failed => {
  const request = stubExperimentResponses(
    ...(failed === 'progress' ? [Response.json(null)] : []),
    new Response(null, { status: 503 }),
    Response.json(null), Response.json({
      diagnosis: null, completed_node_ids: [], metrics_scope: 'new-scope', needs_initial_assessment: true,
    }),
  )
  const user = await signIn(EXPERIMENT_CURRICULUM)
  expect(await screen.findByText(/研究への参加状況を確認できませんでした/)).toBeTruthy()
  expect(screen.queryByRole('combobox')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'もう一度確認する' }))
  expect(await screen.findByText(/研究参加後の初回診断/)).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(failed === 'progress' ? 4 : 3)
})

it('preserves the first diagnosis and consent scope for retry when its research save fails', async () => {
  const request = stubExperimentResponses(
    Response.json(null), Response.json({
      diagnosis: null, completed_node_ids: [], metrics_scope: 'new-scope', needs_initial_assessment: true,
    }),
    new Response(null, { status: 503 }), new Response(null, { status: 204 }), new Response(null, { status: 204 }),
  )
  const personal = {
    answers: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'roles_unknown' },
    diagnosisVersion: 'diagnosis-k/v2', completedAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
  } as const
  vi.mocked(saveDiagnosis).mockResolvedValueOnce(personal).mockResolvedValueOnce(personal)
  const user = await signIn(EXPERIMENT_CURRICULUM)
  const fields = await screen.findAllByRole('combobox')
  // Type the first character of each choice using the select's keyboard search.
  for (const [index, key] of ['い', 'ほ', '分'].entries()) fireEvent.keyDown(fields[index], { key })
  const submit = screen.getByRole('button', { name: '診断を保存して推薦を見る' })
  await user.click(submit)
  expect(await screen.findByText(/研究用の初回診断の保存を確認できませんでした/)).toBeTruthy()
  expect(screen.queryByTestId('route-recommendation-html-800')).toBeNull()
  await user.click(submit)
  await screen.findByTestId('route-recommendation-html-800')
  const writes = request.mock.calls.filter(([url]) => String(url).endsWith('/answer_initial_assessment'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  expect(writes).toEqual(Array(2).fill({
    p_scope: 'new-scope', p_programming_experience: 'no', p_rule_confidence: 'none', p_knowledge_concept: 'roles_unknown',
  }))
})

it('does not copy a personal diagnosis into the new consent period', async () => {
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: {
    answers: { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' },
    diagnosisVersion: 'diagnosis-k/v2', completedAt: '2026-12-12T00:00:00Z', updatedAt: '2026-12-12T00:00:00Z',
  } })
  const request = stubExperimentResponses(Response.json(null), Response.json({
    diagnosis: null, completed_node_ids: [], metrics_scope: 'new-scope', needs_initial_assessment: true,
  }))
  await signIn(EXPERIMENT_CURRICULUM)
  await screen.findByRole('heading', { name: '初回診断（必須）' })
  expect(request).toHaveBeenCalledTimes(2)
})

it('sends timer usage and only the graded quiz summary for an opted-in visit', async () => {
  const request = stubExperimentResponses(Response.json(null), Response.json({
    diagnosis: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'roles_unknown' },
    completed_node_ids: [], survey_stage_tracking: true, metrics_scope: 'new-scope',
  }))
  request.mockImplementation(async () => new Response(null, { status: 204 }))
  const user = await signIn(EXPERIMENT_CURRICULUM)
  await user.click(await screen.findByRole('button', { name: 'タイマーを開始' }))
  const card = await screen.findByTestId('route-recommendation-html-800')
  await user.click(within(card).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  await passIntroQuiz(user)
  const metrics = request.mock.calls.filter(([url]) => String(url).endsWith('/record_learning_metric'))
    .map(([, init]) => JSON.parse(String(init?.body)))
  expect(metrics.find(item => item.p_kind === 'timer')).toMatchObject({ p_scope: 'new-scope', p_visit: null, p_data: { action: 'start' } })
  const attempt = metrics.find(item => item.p_kind === 'quiz')
  expect(attempt.p_visit).toBeTruthy()
  expect(attempt.p_data).toEqual({ score: 3, max_score: 3, pass_score: 2, passed: true })
  expect(metrics.some(item => item.p_kind === 'lease' && item.p_visit === attempt.p_visit)).toBe(true)
})

it('retains the optional comment across dashboard navigation and submits it with the ratings', async () => {
  const ticket = {
    id: 'ticket', version: 'follow-up/2', feedback_enabled: true,
    questions: [{ id: 'continue', text: 'また使いますか？', available: true }],
    scale: [{ value: 5, label: 'そう思う' }], answers: null,
  }
  const request = stubExperimentResponses(
    Response.json(ticket), progressResponse([...EXPERIMENT_NODE_IDS], false, true, 'roles_unknown'),
    Response.json({ ...ticket, feedback: '教材が分かりやすい', answers: { continue: 5 } }),
  )
  const user = await signIn(EXPERIMENT_CURRICULUM)
  const comment = await screen.findByRole('textbox', { name: /感想・意見/ })
  fireEvent.change(comment, { target: { value: '教材が分かりやすい' } })
  await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
  await user.click(screen.getByRole('button', { name: 'アンケートの回答に戻る' }))
  expect(screen.getByDisplayValue('教材が分かりやすい')).toBeTruthy()
  await user.click(screen.getByRole('radio', { name: 'そう思う' }))
  await user.click(screen.getByRole('button', { name: '回答を保存する' }))
  await screen.findByText('回答を保存しました。')
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body))).toEqual({
    p_id: 'ticket', p_answers: { continue: 5, _feedback: '教材が分かりやすい' },
  })
  expect(screen.getByText('教材が分かりやすい')).toBeTruthy()
})

it('re-authenticates the same learner after a 401 without dropping the pending survey draft', async () => {
  const ticket = {
    id: 'same-ticket', version: 'follow-up/3', feedback_enabled: true,
    questions: [{ id: 'learning_continuation_intent', text: '続けたいですか？', available: true }],
    scale: [{ value: 5, label: 'そう思う' }], answers: null,
  }
  const login = (userId: string, sequence: number) => ({
    userId, success: true, displayName: '合成利用者',
    accessToken: 'head.' + btoa(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600, sequence })) + '.signature',
  })
  const initial = login('learner', 1)
  const rejected = login('other', 2)
  const renewed = login('learner', 3)
  vi.mocked(signin).mockResolvedValueOnce(initial).mockResolvedValueOnce(rejected).mockResolvedValueOnce(renewed)
  const request = stubExperimentResponses(
    Response.json(ticket), progressResponse([...EXPERIMENT_NODE_IDS], false, true, 'roles_unknown'),
    new Response(null, { status: 401 }),
    new Response(null, { status: 204 }), // Rejected account
    new Response(null, { status: 204 }), // Superseded login
    Response.json({ ...ticket, feedback: '続けたい', answers: { learning_continuation_intent: 5 } }),
    new Response(null, { status: 204 }), // Current login
  )
  const expectLogout = (index: number, token: string) => {
    expect(request.mock.calls[index][0]).toBe('https://supabase.example.invalid/auth/v1/logout?scope=local')
    expect(request.mock.calls[index][1]?.headers).toMatchObject({ Authorization: 'Bearer ' + token })
  }
  const user = await signIn(EXPERIMENT_CURRICULUM)
  const comment = await screen.findByRole('textbox', { name: /感想・意見/ })
  fireEvent.change(comment, { target: { value: '続けたい' } })
  await user.click(screen.getByRole('radio', { name: 'そう思う' }))
  await user.click(screen.getByRole('button', { name: '回答を保存する' }))
  const dialog = within(await screen.findByRole('alertdialog'))
  await user.type(dialog.getByLabelText('パスワード'), 'synthetic')
  await user.click(dialog.getByRole('button', { name: '再ログインして続ける' }))
  expect(await dialog.findByRole('alert')).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(4)
  expectLogout(3, rejected.accessToken)
  expect(comment).toBe(screen.getByDisplayValue('続けたい'))
  await user.type(dialog.getByLabelText('パスワード'), 'synthetic')
  await user.click(dialog.getByRole('button', { name: '再ログインして続ける' }))
  await screen.findByText('回答を保存しました。')
  expect(request).toHaveBeenCalledTimes(6)
  expectLogout(4, initial.accessToken)
  expect(request.mock.calls[5][1]?.body).toBe(request.mock.calls[2][1]?.body)
  expect(request.mock.calls[5][1]?.headers).toMatchObject({ Authorization: 'Bearer ' + renewed.accessToken })
  expect(signin).toHaveBeenLastCalledWith({ email: 'synthetic@example.invalid', password: 'synthetic' })
  expect(screen.getByText('続けたい')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
  await screen.findByRole('button', { name: 'ログインする' })
  expectLogout(6, renewed.accessToken)
  expect(screen.queryByText(/ログアウトを確認できません/)).toBeNull()
})

const returnName = '元の実践課題に戻る'

async function openExperimentPractice(node: 'css-811' | 'js-810') {
  const request = stubExperimentResponses(Response.json(null), Response.json({
    diagnosis: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'roles_unknown' },
    completed_node_ids: ['html-800', 'html-810', 'html-840', 'html-880'],
    survey_stage_tracking: true, metrics_scope: 'scope',
  }))
  const saved = () => new Response(null, { status: 204 })
  request.mockImplementation(async () => saved())
  const events = () => request.mock.calls
    .filter(([url]) => /\/(log_experiment_survey_event|record_learning_metric)$/.test(String(url)))
    .map(([, init]) => JSON.parse(String(init?.body)))
  const user = await signIn(EXPERIMENT_CURRICULUM)
  const card = await screen.findByTestId('route-recommendation-' + node)
  await user.click(within(card).getByRole('button', { name: 'この単元を始める' }))
  await user.click(await screen.findByRole('button', { name: '教材を完了して確認テストへ' }))
  expect(screen.queryByText(returnName)).toBeNull()
  await passPracticeQuiz(node, user)
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: /のコード/ })
  const draft = editor.value.replace('<title>', '<title>合成の下書き')
  fireEvent.change(editor, { target: { value: draft } })
  await user.click(screen.getByRole('button', { name: '条件を確認' }))
  return { request, events, user, draft, saved }
}

async function passPracticeQuiz(node: 'css-811' | 'js-810', user: ReturnType<typeof userEvent.setup>) {
  const quiz = resolveQuizByNodeId(node)!
  for (const [index, question] of quiz.questions.entries()) {
    if (question.type !== 'single-choice') throw new Error('Expected single choice')
    fireEvent.click(screen.getAllByRole('radio')[question.choices.findIndex(c => c.id === question.correctChoiceId)])
    fireEvent.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
  }
  await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
}

it.each(['reload', 'other learner'])('復習中の下書きと直接復帰を次のセッションに持ち越さない %s', async mode => {
  const { user, request } = await openExperimentPractice('css-811')
  await user.click(screen.getByRole('button', { name: 'CSSで一覧の色と余白を変えるを復習' }))
  await screen.findAllByText(returnName)
  if (mode === 'reload') {
    cleanup()
  } else {
    await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
    await user.click(await screen.findByRole('button', { name: 'ログイン画面へ戻る' }))
    await screen.findByLabelText('パスワード')
    vi.mocked(signin).mockResolvedValueOnce({
      success: true, accessToken: 'another-synthetic-token', userId: '22222222-2222-4222-8222-222222222222',
      email: 'second@example.invalid', displayName: '別の合成利用者',
    })
  }
  request.mockResolvedValueOnce(Response.json(null))
    .mockResolvedValueOnce(progressResponse(['html-800', 'html-810', 'html-840', 'html-880'], true, false, 'roles_unknown'))
  if (mode === 'reload') await signIn(EXPERIMENT_CURRICULUM)
  else {
    await user.type(screen.getByLabelText('メールアドレス'), 'second@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'another-password')
    await user.click(screen.getByRole('button', { name: 'ログインする' }))
  }
  const card = await screen.findByTestId('route-recommendation-css-811')
  await user.click(within(card).getByRole('button', { name: 'この単元を始める' }))
  const quiz = await screen.findByRole('button', { name: '教材を完了して確認テストへ' })
  expect(screen.queryByText(returnName)).toBeNull()
  await user.click(quiz)
  await passPracticeQuiz('css-811', user)
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /のコード/ }).value).not.toContain('合成の下書き')
})

it('直接復帰ボタンを連打しても支援先の実践到達を重ねて送らない', async () => {
  const { user, events } = await openExperimentPractice('css-811')
  await user.click(screen.getByRole('button', { name: 'CSSで一覧の色と余白を変えるを復習' }))
  const [button] = await screen.findAllByText(returnName)
  await user.dblClick(button)
  await screen.findByRole('textbox', { name: /のコード/ })
  const starts = events().filter(e => e.p_kind === 'start')
  expect(starts).toHaveLength(2)
  await waitFor(() => expect(events().filter(e => e.p_kind === 'stage' && e.p_id === starts[1].p_id)
    .map(e => e.p_data.stage)).toEqual(['practice']))
})

it('復習の再試行後も下書きを保持し、同じ単元の支援先で1回だけ実践に戻り完了する', async () => {
  const { user, events, draft, request, saved } = await openExperimentPractice('css-811')
  let fail = true
  request.mockImplementation(async (_, init) => {
    const body = JSON.parse(String(init?.body))
    if (fail && body.p_kind === 'start') {
      fail = false
      return new Response(null, { status: 503 })
    }
    return saved()
  })
  const review = () => screen.getByRole('button', { name: 'CSSで一覧の色と余白を変えるを復習' })
  await user.click(review())
  expect(screen.queryByText(returnName)).toBeNull()
  await user.click(review())
  const buttons = await screen.findAllByRole('button', { name: returnName })
  expect(buttons).toHaveLength(2)
  buttons[1].focus()
  await user.keyboard('{Enter}')
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox', { name: /のコード/ })
  expect(editor.value).toBe(draft)
  expect(screen.queryByText('CSS宣言の区切りの欠落')).toBeNull()
  fireEvent.change(editor, { target: { value: draft.replace('color: navy', 'color: navy;') } })
  for (const name of ['条件を確認', 'プレビューを実行']) await user.click(screen.getByRole('button', { name }))
  await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
  await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  const byKind = (kind: string) => events().filter(e => e.p_kind === kind)
  await waitFor(() => expect(byKind('complete')).toHaveLength(1))
  const [first, failed, retry] = byKind('start')
  expect(byKind('start')).toHaveLength(3)
  expect(retry.p_id).toBe(failed.p_id)
  expect(retry.p_id).not.toBe(first.p_id)
  expect(retry.p_data.entry).toBe('support')
  expect(byKind('quiz')).toHaveLength(1)
  expect(byKind('stage').filter(e => e.p_id === retry.p_id).map(e => e.p_data.stage)).toEqual(['practice', 'reflection'])
  expect(byKind('practice').map(e => [e.p_visit, e.p_data.E_EXP_CSS_DECLARATION_SEPARATOR]))
    .toEqual([[first.p_id, 'detected'], [retry.p_id, 'corrected']])
  expect(byKind('complete')[0].p_id).toBe(retry.p_id)
  expect(JSON.stringify(events())).not.toContain('合成の下書き')
})

it('別単元の支援先には直接復帰を表示しない', async () => {
  const { user } = await openExperimentPractice('js-810')
  await user.click(screen.getByRole('button', { name: '入力欄とボタンでフォームを作るを復習' }))
  await screen.findByRole('button', { name: '教材を完了して確認テストへ' })
  expect(screen.queryByText(returnName)).toBeNull()
})

it.each(['dashboard', 'quiz'])('同じ単元の復習から従来の経路を選ぶと復帰操作を解除する %s', async route => {
  const { user, events, draft } = await openExperimentPractice('css-811')
  const review = screen.getByRole('button', { name: 'CSSで一覧の色と余白を変えるを復習' })
  fireEvent.click(review)
  fireEvent.click(review)
  await screen.findAllByText(returnName)
  expect(events().filter(e => e.p_kind === 'start')).toHaveLength(2)
  if (route === 'dashboard') {
    await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
    await user.click(await screen.findByRole('button', { name: '続きから再開' }))
    await screen.findByRole('button', { name: '教材を完了して確認テストへ' })
  } else {
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
    await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /のコード/ }).value).toBe(draft)
  }
  expect(screen.queryByText(returnName)).toBeNull()
  expect(events().filter(e => e.p_kind === 'quiz')).toHaveLength(1)
})

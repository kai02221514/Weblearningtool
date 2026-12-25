// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { readFileSync } from 'node:fs'
import { TEN_CURRICULUM, TEN_NODE_IDS, tenLearningNodes } from './domain/tenCurriculum'
import { chapterQuestions } from './features/expanded/chapterQuestions'
import { completePractice, passQuiz, visitOrder } from './App.ten.steps'
import { chapters } from './features/expanded/model'
import { completeUnitWithMetacognition } from './utils/metacognition'
import { getDiagnosis, saveDiagnosis } from './utils/auth'
import { DiagnosisFixedError } from './utils/diagnosisFixedError'
import { TenEditionGate } from './components/TenEditionGate'
import { PostLearningSurvey } from './components/PostLearningSurvey'

vi.mock('./config/supabase', () => ({
  SUPABASE_URL: 'https://synthetic.invalid', SUPABASE_PUBLISHABLE_KEY: 'synthetic', validateSupabaseConfig: vi.fn(),
}))
vi.mock('./utils/auth', () => ({
  signin: async () => ({
    success: true, accessToken: 'synthetic', userId: 'synthetic-test',
    email: 'example@example.invalid', displayName: '合成データ',
  }),
  getDiagnosis: vi.fn(async () => ({ status: 'incomplete', reason: 'missing' })),
  saveDiagnosis: vi.fn(),
}))
vi.mock('./utils/learningProgress', () => ({
  learningProgressEnabled: false, loadCompletedNodes: async () => [],
}))
vi.mock('./utils/metacognition', () => ({
  completeUnitWithMetacognition: vi.fn(async () => null), loadMetacognition: async () => [],
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  localStorage.clear()
})

it.each(['experiment-todo/v2', 'experiment-ten/v1'])('requires the isolated catalog before login (%s)', async version => {
  const request = vi.fn(async () => Response.json(version))
  vi.stubGlobal('fetch', request)
  render(<TenEditionGate>ログイン可</TenEditionGate>)
  expect(screen.queryByText('ログイン可')).toBeNull()
  if (version === 'experiment-ten/v1') expect(await screen.findByText('ログイン可')).toBeTruthy()
  else expect(await screen.findByRole('alert')).toBeTruthy()
  expect(request).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    body: JSON.stringify({ p_material_version: 'experiment-lessons/ten-v2' }),
  }))
})

it('identifies both formats on the last subject-specific practice without changing the question', () => {
  render(<PostLearningSurvey survey={{
    version: 'follow-up/5', id: 'test', answers: null,
    questions: [
      { id: 'practice_difficulty_js', reference_node_id: 'js-940', text: 'JS', available: true },
      { id: 'practice_difficulty_css', reference_node_id: 'css-912', reference_material_version: 'experiment-lessons/ten-v2', text: 'CSS', available: true },
      { id: 'practice_difficulty_html', reference_node_id: 'html-980', text: 'HTML', available: true },
    ],
    scale: [{ label: 'ちょうどよかった', value: 3 }],
  }} draftAnswers={{}} onDraftChange={vi.fn()} onSubmit={vi.fn()} onLogout={vi.fn()} />)
  expect(screen.getByText(/複数のデータ.*（選択式）/)).toBeTruthy()
  expect(screen.getByText(/レイアウト.*（コード編集）/)).toBeTruthy()
  expect(screen.getByText(/入力フォーム.*（コード編集）/)).toBeTruthy()
})

async function login(skip: boolean, completed: readonly string[], options: {
  ask?: boolean
  failStart?: boolean
  needsInitial?: boolean
  initialSave?: () => Response
  issued?: boolean
} = {}) {
  const events: { p_kind: string; p_id: string; p_data: Record<string, unknown> }[] = []
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (url, init) => {
    const operation = String(url).split('/').at(-1)
    if (operation === 'get_experiment_survey') return Response.json(options.issued ? {
      id: 'issued-ticket', version: 'follow-up/6', answers: null,
      questions: [{ id: 'app_usability', available: true, text: '使いやすかったですか？' }],
      scale: [{ value: 3, label: 'どちらともいえない' }],
    } : null)
    if (operation === 'get_experiment_progress') return Response.json({
      diagnosis: options.needsInitial ? null
        : { programming_experience: skip ? 'yes' : 'no', rule_confidence: 'partial', knowledge_concept: 'roles_correct' },
      completed_node_ids: completed, survey_stage_tracking: true, metrics_scope: 'scope',
      list_recommendation_question: options.ask,
      needs_initial_assessment: options.needsInitial, survey_issued: options.issued,
    })
    if (operation === 'answer_initial_assessment' && options.initialSave) return options.initialSave()
    if (operation === 'logout?scope=local') return new Response(null, { status: 204 })
    if (operation === 'log_experiment_survey_event' || operation === 'record_learning_metric') {
      events.push(JSON.parse(String(init?.body)))
      if (options.failStart && events.at(-1)?.p_kind === 'start' && events.filter(e => e.p_kind === 'start').length === 1) {
        return new Response(null, { status: 503 })
      }
      return new Response(null, { status: 204 })
    }
    throw Error('Unexpected request ' + operation)
  }))
  const user = userEvent.setup()
  render(<App curriculum={TEN_CURRICULUM} experimentMode experimentSurveyEnabled />)
  await user.type(screen.getByLabelText('メールアドレス'), 'example@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))
  return { user, events }
}

const firstDiagnosis = {
  answers: { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'roles_unknown' },
  diagnosisVersion: 'diagnosis-k/v2', completedAt: '2026-12-15T00:00:00Z', updatedAt: '2026-12-15T00:00:00Z',
} as const

function diagnosisWrites() {
  return vi.mocked(fetch).mock.calls
    .filter(([url]) => /\/(answer_initial_assessment|save_experiment_diagnosis)$/.test(String(url)))
    .map(([, init]) => JSON.parse(String(init?.body)))
}

async function answerDiagnosis(user: ReturnType<typeof userEvent.setup>) {
  const fields = await screen.findAllByRole('combobox')
  for (const [index, key] of ['い', 'ほ', '分'].entries()) fireEvent.keyDown(fields[index], { key })
  await user.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
}

it('warns before the first save and retries only the fixed research answers after an interrupted save', async () => {
  vi.mocked(saveDiagnosis).mockResolvedValueOnce(firstDiagnosis)
  const initialSave = vi.fn(() => new Response(null, { status: 204 }))
    .mockReturnValueOnce(new Response(null, { status: 503 }))
  const { user } = await login(false, [], { needsInitial: true, initialSave })
  expect(await screen.findByText(/保存後は回答を変更できません/)).toBeTruthy()
  expect(screen.queryByText(/後から診断に再回答/)).toBeNull()
  await answerDiagnosis(user)
  expect(await screen.findByText(/研究用の初回診断の保存を確認できませんでした/)).toBeTruthy()
  expect(screen.getAllByRole('combobox').every(field => field.hasAttribute('disabled'))).toBe(true)
  await user.click(screen.getByRole('button', { name: '保存済みの回答を再送する' }))
  await screen.findByTestId('route-recommendation-html-900')
  expect(screen.queryByRole('button', { name: /診断に回答/ })).toBeNull()
  expect(saveDiagnosis).toHaveBeenCalledTimes(1)
  expect(diagnosisWrites()).toEqual(Array(2).fill({
    p_scope: 'scope', p_programming_experience: 'no', p_rule_confidence: 'none', p_knowledge_concept: 'roles_unknown',
  }))
})

it('resumes an interrupted initial save after login without accepting different answers', async () => {
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: firstDiagnosis })
  const { user } = await login(false, [], { needsInitial: true, initialSave: () => new Response(null, { status: 204 }) })
  const retry = await screen.findByRole('button', { name: '保存済みの回答を再送する' })
  expect(screen.getAllByRole('combobox').every(field => field.hasAttribute('disabled'))).toBe(true)
  await user.click(retry)
  await screen.findByTestId('route-recommendation-html-900')
  expect(saveDiagnosis).not.toHaveBeenCalled()
  expect(diagnosisWrites()).toEqual([{
    p_scope: 'scope', p_programming_experience: 'no', p_rule_confidence: 'none', p_knowledge_concept: 'roles_unknown',
  }])
})

it('only resends the same answers when the personal save response is lost', async () => {
  vi.mocked(saveDiagnosis).mockRejectedValueOnce(new Error('診断の保存に失敗しました')).mockResolvedValueOnce(firstDiagnosis)
  const { user } = await login(false, [], { needsInitial: true, initialSave: () => new Response(null, { status: 204 }) })
  await answerDiagnosis(user)
  const retry = await screen.findByRole('button', { name: '同じ回答を再送する' })
  expect(screen.getAllByRole('combobox').every(field => field.hasAttribute('disabled'))).toBe(true)
  expect(diagnosisWrites()).toEqual([])
  await user.click(retry)
  await screen.findByTestId('route-recommendation-html-900')
  expect(vi.mocked(saveDiagnosis).mock.calls.map(([answers]) => answers)).toEqual([firstDiagnosis.answers, firstDiagnosis.answers])
  expect(diagnosisWrites()).toHaveLength(1)
})

it('recovers an incompatible personal copy using only the valid research answers', async () => {
  const answers = { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' } as const
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'incomplete', reason: 'incompatible' })
  vi.mocked(saveDiagnosis).mockResolvedValueOnce({ ...firstDiagnosis, answers })
  const { user } = await login(true, [])
  const retry = await screen.findByRole('button', { name: '保存済みの回答を再送する' })
  expect(screen.getAllByRole('combobox').every(field => field.hasAttribute('disabled'))).toBe(true)
  await user.click(retry)
  await screen.findByTestId('route-recommendation-html-910')
  expect(saveDiagnosis).toHaveBeenCalledWith(answers, expect.anything())
  expect(diagnosisWrites()).toEqual([])
})

it.each(['personal', 'research'])('requires a new login after a concurrent %s save', async copy => {
  if (copy === 'personal') vi.mocked(saveDiagnosis).mockRejectedValueOnce(new DiagnosisFixedError())
  else vi.mocked(saveDiagnosis).mockResolvedValueOnce(firstDiagnosis)
  const { user } = await login(false, [], {
    needsInitial: true,
    initialSave: () => Response.json({ code: 'PT409', message: 'Diagnosis is already fixed' }, { status: 409 }),
  })
  await answerDiagnosis(user)
  expect(await screen.findByText(/初回診断はすでに保存されています/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /診断を保存|回答を再送/ })).toBeNull()
  expect(screen.getAllByRole('combobox').every(field => field.hasAttribute('disabled'))).toBe(true)
  await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
  await screen.findByRole('button', { name: 'ログインする' })
})

it('blocks inconsistent current diagnoses without replacing either copy', async () => {
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: firstDiagnosis })
  await login(true, [])
  expect(await screen.findByText(/研究用の記録が一致しません/)).toBeTruthy()
  expect(screen.queryByRole('combobox')).toBeNull()
  expect(saveDiagnosis).not.toHaveBeenCalled()
  expect(diagnosisWrites()).toEqual([])
})

it('reopens an issued survey even if the current diagnosis would require the previously skipped introduction', async () => {
  vi.mocked(getDiagnosis).mockResolvedValueOnce({ status: 'complete', diagnosis: firstDiagnosis })
  const { user } = await login(true, TEN_NODE_IDS.slice(1), { issued: true })
  await screen.findByRole('heading', { name: '学習後アンケート' })
  await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
  expect(screen.queryByRole('button', { name: /診断に回答/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'アンケートの回答に戻る' }))
  expect(await screen.findByText('使いやすかったですか？')).toBeTruthy()
  expect(saveDiagnosis).not.toHaveBeenCalled()
  expect(diagnosisWrites()).toEqual([])
})

it.each([['はい', 'yes'], ['いいえ', 'no']])('records %s against the current recommendation without changing the list entry', async (label, answer) => {
  const { user, events } = await login(false, ['html-900', 'html-910'], { ask: true })
  const row = within(await screen.findByTestId('learning-node-html-980'))
  const display = events.find(e => e.p_kind === 'display')!
  expect(display.p_data.candidates).toContainEqual(expect.objectContaining({
    node_id: 'html-980', startable: true, position: 2,
  }))
  await user.click(row.getByRole('button'))
  const prompt = within(screen.getByRole('alertdialog', { name: /第4章/ }))
  prompt.getByText('この単元を選んだのは、おすすめに表示されていたからですか？')
  expect(prompt.getAllByRole('button').map(button => button.textContent)).toEqual(['', 'はい', 'いいえ'])
  await user.keyboard('1')
  expect(events.some(e => e.p_kind === 'start')).toBe(false)
  await user.click(prompt.getByRole('button', { name: label }))
  await screen.findByRole('navigation', { name: '教材の目次' })
  const starts = events.filter(e => e.p_kind === 'start')
  expect(starts).toHaveLength(1)
  expect(starts[0].p_data).toEqual({
    node_id: 'html-980', entry: 'list', list_display_id: display.p_id, recommendation_influence: answer,
    material_version: 'experiment-lessons/ten-v1', question_set_version: 'quiz-html-980/v1.0',
  })
})

it('cancels without a visit and leaves direct recommendations, resume and non-candidates unchanged', async () => {
  const { user, events } = await login(true, [], { ask: true })
  const start = within(await screen.findByTestId('learning-node-html-910')).getByRole('button')
  await user.click(start)
  await user.keyboard('{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(start))
  await user.click(start)
  await user.click(screen.getByRole('button', { name: '閉じて一覧に戻る' }))
  expect(events.some(e => e.p_kind === 'start')).toBe(false)
  await user.click(within(screen.getByTestId('route-recommendation-html-910')).getByRole('button'))
  const dashboard = async () => user.click(await screen.findByRole('button', { name: 'ダッシュボード' }))
  await dashboard()
  await user.click(screen.getByRole('button', { name: '続きから再開' }))
  await dashboard()
  await user.click(within(screen.getByTestId('learning-node-html-900')).getByRole('button'))
  await screen.findByRole('navigation', { name: '教材の目次' })
  const visits = events.filter(e => e.p_kind === 'start').map(e => e.p_data)
  expect(visits.map(visit => visit.entry)).toEqual(['recommendation', 'list'])
  expect(visits[0].display_id).toBe(events[0].p_id)
  for (const visit of visits) {
    expect(visit).not.toHaveProperty('list_display_id')
    expect(visit).not.toHaveProperty('recommendation_influence')
  }
})

it('keeps the same answer and visit on retry and links a later list choice to the new display', async () => {
  const { user, events } = await login(false, [], { ask: true, failStart: true })
  const open = async (label: string) => {
    await user.click(within(await screen.findByTestId('learning-node-html-900')).getByRole('button'))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: label }))
  }
  await open('いいえ')
  await user.click(await screen.findByRole('button', { name: 'もう一度開く' }))
  await user.click(await screen.findByRole('button', { name: 'ダッシュボード' }))
  await open('はい')
  await screen.findByRole('navigation', { name: '教材の目次' })
  const displays = events.filter(e => e.p_kind === 'display')
  const visits = events.filter(e => e.p_kind === 'start')
  expect(displays).toHaveLength(2)
  expect(displays[1].p_id).not.toBe(displays[0].p_id)
  expect(visits).toHaveLength(3)
  expect(visits[0].p_data).toMatchObject({ list_display_id: displays[0].p_id, recommendation_influence: 'no' })
  expect(visits[1]).toEqual(visits[0])
  expect(visits[2].p_id).not.toBe(visits[0].p_id)
  expect(visits[2].p_data).toMatchObject({ list_display_id: displays[1].p_id, recommendation_influence: 'yes' })
})

it('describes the saved reflections without promising personal practice check results', async () => {
  const { user } = await login(false, ['html-900'])
  expect(await screen.findByText('完了した単元')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '学習記録' }))
  expect(screen.getByText(/振り返りで選んだ概念と学習メモ/)).toBeTruthy()
  expect(screen.getByText(/つまずいた概念を選ぶか学習メモを入力/)).toBeTruthy()
  expect(screen.queryByText(/実践課題/)).toBeNull()
})

it('keeps survey confirmation fixed above the locked dashboard and allows cancellation', async () => {
  const style = document.createElement('style')
  style.textContent = readFileSync('src/components/recommendation-cards.css', 'utf8')
  document.head.append(style)
  try {
    const { user } = await login(false, TEN_NODE_IDS)
    const start = await screen.findByRole('button', { name: '学習を終えてアンケートへ' })
    await user.click(start)
    const dialog = await screen.findByRole('alertdialog')
    expect(getComputedStyle(dialog).position).toBe('fixed')
    expect(getComputedStyle(dialog).overflowY).toBe('auto')
    await user.click(within(dialog).getByRole('button', { name: '学習を続ける' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(start))
  } finally {
    style.remove()
  }
})

it('requires both branches even when the array chapter is finished first', async () => {
  const { user, events } = await login(false, [])
  for (const number of visitOrder) {
    const row = await screen.findByTestId('learning-node-' + TEN_NODE_IDS[number - 1])
    const { goal, title } = chapters[number - 1]
    expect(tenLearningNodes[number - 1]).toMatchObject({ title, summary: goal })
    expect(within(row).getByText(goal)).toBeTruthy()
    const start = within(row).getByRole('button')
    expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
    if (number === 3) expect(within(screen.getByTestId('learning-node-js-930')).queryByRole('button')).toBeNull()
    fireEvent.click(start)
    await passQuiz(number, user)
    completePractice(number)
    expect(screen.getByText(goal)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
    fireEvent.click(await screen.findByRole('button', { name: /ホームでアンケートの案内を見る|学習一覧で次の推薦を見る/ }))
  }
  expect(await screen.findByRole('button', { name: '学習を終えてアンケートへ' })).toBeTruthy()
  expect(events.filter(e => e.p_kind === 'start').map(e => e.p_data.node_id)).toEqual(visitOrder.map(n => TEN_NODE_IDS[n - 1]))
  expect(events.filter(e => e.p_kind === 'complete')).toHaveLength(10)
  expect(events.filter(e => e.p_kind === 'quiz')).toHaveLength(10)
  expect(events.filter(e => e.p_kind === 'practice')).toHaveLength(7)
  expect(JSON.stringify(events)).not.toContain('教室に集まります')
}, 45000)

it.each([1, 6, 10])('keeps chapter %i separate through quiz review and completion', async number => {
  const id = TEN_NODE_IDS[number - 1]
  const skip = number !== 1
  const { user, events } = await login(skip, skip ? TEN_NODE_IDS.slice(1).filter(node => node !== id) : [])
  const row = await screen.findByTestId('learning-node-' + id)
  expect(screen.getAllByTestId(/^learning-node-/)).toHaveLength(10)
  expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
  await user.click(within(row).getByRole('button'))
  await user.click(await screen.findByRole('tab', { name: 'スライド形式' }))
  const select = await screen.findByRole('combobox', { name: /節を選ぶ/ })
  fireEvent.change(select, { target: { value: String(chapters[number - 1].sections.length - 1) } })
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  for (const [index, question] of chapterQuestions[number].entries()) {
    const group = within(await screen.findByRole('radiogroup'))
    await user.click(group.getAllByRole('radio')[index === 0 ? (question.key + 1) % 3 : question.key])
    await user.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
  }
  const links = screen.getAllByRole('button', { name: /^復習する/ })
  expect(links).toHaveLength(3)
  await user.click(links[0])
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByRole('combobox', { name: /節を選ぶ/ })).toBeTruthy()
  await user.keyboard('{Escape}')
  if (number === 1) {
    expect(screen.queryByRole('button', { name: /実践課題へ進む/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /振り返りへ進む/ }))
    expect(screen.queryByRole('button', { name: '実践課題を見返す' })).toBeNull()
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(within(await screen.findByRole('dialog')).getByText(/合格時の回答と解説/)).toBeTruthy()
    await user.keyboard('{Escape}')
  } else {
    await user.click(screen.getByRole('button', { name: /実践課題へ進む/ }))
    expect(screen.queryByRole('radio')).toBeNull()
    await user.click(screen.getByText('ヒントと回答の目安'))
    completePractice(number)
    await user.click(screen.getByRole('button', { name: '実践課題を見返す' }))
    expect(within(await screen.findByRole('dialog')).getByLabelText('完了時のコード').textContent)
      .toContain(number === 6 ? 'gap' : 'draw()')
    await user.keyboard('{Escape}')
  }
  if (number === 1) await user.click(screen.getByRole('checkbox', { name: /CSSでボタンの色や余白/ }))
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  await waitFor(() => expect(completeUnitWithMetacognition).toHaveBeenCalledWith(
    'synthetic', id, 'metacognition/experiment-ten-v1', expect.any(Object)))
  await user.click(await screen.findByRole('button', { name: skip ? 'ホームでアンケートの案内を見る' : '学習一覧で次の推薦を見る' }))
  expect(!!screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBe(skip)
  expect(events.filter(e => e.p_kind === 'start').map(e => e.p_data)).toEqual([
    expect.objectContaining({ node_id: id, material_version: number === 1 ? 'experiment-lessons/ten-v1' : 'experiment-lessons/ten-v2', question_set_version: 'quiz-' + id + '/v1.0' }),
  ])
  expect(events.filter(e => e.p_kind === 'quiz').map(e => e.p_data)).toEqual([{ score: 2, passed: true, max_score: 3, pass_score: 2 }])
  expect(events.filter(e => e.p_kind === 'stage').map(e => e.p_data.stage)).toEqual(number === 1 ? ['quiz', 'reflection'] : ['quiz', 'practice', 'reflection'])
  expect(events.some(e => ['practice', 'hint', 'error'].includes(e.p_kind))).toBe(false)
  expect(events.filter(e => e.p_kind === 'complete')).toHaveLength(1)
  if (number === 1) {
    const card = within(screen.getByTestId('route-recommendation-html-900'))
    await user.click(card.getByRole('button'))
    const picker = await screen.findByRole('combobox', { name: /節を選ぶ/ })
    expect((picker as HTMLSelectElement).selectedOptions[0].textContent).toContain('1.3')
    expect(events.filter(e => e.p_kind === 'start').at(-1)?.p_data.entry).toBe('recommendation')
  }
}, 15000)

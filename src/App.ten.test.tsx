// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { TEN_CURRICULUM, TEN_NODE_IDS } from './domain/tenCurriculum'
import { chapterQuestions } from './features/expanded/chapterQuestions'
import { chapterPractice } from './features/expanded/practice'
import { chapters } from './features/expanded/model'
import { completeUnitWithMetacognition } from './utils/metacognition'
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
  getDiagnosis: async () => ({ status: 'incomplete', reason: 'missing' }),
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
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(version)))
  render(<TenEditionGate>ログイン可</TenEditionGate>)
  expect(screen.queryByText('ログイン可')).toBeNull()
  if (version === 'experiment-ten/v1') expect(await screen.findByText('ログイン可')).toBeTruthy()
  else expect(await screen.findByRole('alert')).toBeTruthy()
})

it('identifies both formats on the last subject-specific practice without changing the question', () => {
  render(<PostLearningSurvey survey={{
    version: 'follow-up/5', id: 'test', answers: null,
    questions: [
      { id: 'practice_difficulty_js', reference_node_id: 'js-940', text: 'JS', available: true },
      { id: 'practice_difficulty_html', reference_node_id: 'html-980', text: 'HTML', available: true },
    ],
    scale: [{ label: 'ちょうどよかった', value: 3 }],
  }} draftAnswers={{}} onDraftChange={vi.fn()} onSubmit={vi.fn()} onLogout={vi.fn()} />)
  expect(screen.getByText(/複数のデータ.*（選択式）/)).toBeTruthy()
  expect(screen.getByText(/入力フォーム.*（コード編集）/)).toBeTruthy()
})

async function login(skip: boolean, completed: readonly string[]) {
  const events: { p_kind: string; p_data: Record<string, unknown> }[] = []
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (url, init) => {
    const operation = String(url).split('/').at(-1)
    if (operation === 'get_experiment_survey') return Response.json(null)
    if (operation === 'get_experiment_progress') return Response.json({
      diagnosis: { programming_experience: skip ? 'yes' : 'no', rule_confidence: 'partial', knowledge_concept: 'roles_correct' },
      completed_node_ids: completed, survey_stage_tracking: true, metrics_scope: 'scope',
    })
    if (operation === 'log_experiment_survey_event' || operation === 'record_learning_metric') {
      events.push(JSON.parse(String(init?.body)))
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

const solution = new Map<number, string>([
  [2, '<p>教室に集まります。</p>'], [3, '<li>本を返す</li>'],
  [4, 'id="task-text" name="task"'], [5, 'color: navy;'], [7, '#task-text'],
  [8, 'event.preventDefault();'], [9, 'get("task")'],
])

it('requires both branches even when the array chapter is finished first', async () => {
  const { user, events } = await login(false, [])
  const visitOrder = [1, 2, 4, 7, 8, 3, 9, 10, 5, 6]
  for (const number of visitOrder) {
    const row = await screen.findByTestId('learning-node-' + TEN_NODE_IDS[number - 1])
    const start = within(row).getByRole('button')
    expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
    if (number === 3) expect(within(screen.getByTestId('learning-node-js-930')).queryByRole('button')).toBeNull()
    fireEvent.click(start)
    const select = await screen.findByRole('combobox', { name: /節を選ぶ/ })
    fireEvent.change(select, { target: { value: String(chapters[number - 1].sections.length - 1) } })
    fireEvent.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
    for (const [index, question] of chapterQuestions[number].entries()) {
      const group = within(screen.getByRole('radiogroup'))
      await user.click(group.getAllByRole('radio')[question.key])
      fireEvent.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
    }
    expect(screen.getAllByRole('button', { name: /^復習する/ })).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /実践課題へ進む/ }))
    const exercise = chapterPractice(number)
    if (exercise) {
      const edited = exercise.initialCode.replace(exercise.editSteps[0].target, solution.get(number)!)
      fireEvent.change(screen.getByRole('textbox'), { target: { value: edited } })
      fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
      fireEvent.click(screen.getByRole('button', { name: 'プレビューを実行' }))
      for (const box of screen.getAllByRole('checkbox', { name: /^プレビューを目視確認/ })) fireEvent.click(box)
      fireEvent.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
    } else {
      fireEvent.click(screen.getAllByRole('radio')[number === 1 ? 1 : number === 6 ? 2 : 0])
      fireEvent.click(screen.getByRole('button', { name: '判定して実行する' }))
      fireEvent.click(screen.getByRole('button', { name: '振り返りへ進む' }))
    }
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

it.each([1, 6, 10])('keeps chapter %i separate through quiz review, guided practice and completion', async number => {
  const id = TEN_NODE_IDS[number - 1]
  const skip = number !== 1
  const { user, events } = await login(skip, skip ? TEN_NODE_IDS.slice(1).filter(node => node !== id) : [])
  const row = await screen.findByTestId('learning-node-' + id)
  expect(screen.getAllByTestId(/^learning-node-/)).toHaveLength(10)
  expect(screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBeNull()
  await user.click(within(row).getByRole('button'))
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
  await user.click(screen.getByRole('button', { name: /実践課題へ進む/ }))
  await user.click(screen.getAllByRole('radio')[number === 1 ? 1 : number === 6 ? 2 : 0])
  await user.click(screen.getByRole('button', { name: '判定して実行する' }))
  await user.click(screen.getByRole('button', { name: '振り返りへ進む' }))
  if (number === 1) await user.click(screen.getByRole('checkbox', { name: /CSSでボタンの色や余白/ }))
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
  await waitFor(() => expect(completeUnitWithMetacognition).toHaveBeenCalledWith(
    'synthetic', id, 'metacognition/experiment-ten-v1', expect.any(Object)))
  await user.click(await screen.findByRole('button', { name: skip ? 'ホームでアンケートの案内を見る' : '学習一覧で次の推薦を見る' }))
  expect(!!screen.queryByRole('button', { name: '学習を終えてアンケートへ' })).toBe(skip)
  expect(events.filter(e => e.p_kind === 'start').map(e => e.p_data)).toEqual([
    expect.objectContaining({ node_id: id, material_version: 'experiment-lessons/ten-v1', question_set_version: 'quiz-' + id + '/v1.0' }),
  ])
  expect(events.filter(e => e.p_kind === 'quiz').map(e => e.p_data)).toEqual([{ score: 2, passed: true, max_score: 3, pass_score: 2 }])
  expect(events.filter(e => e.p_kind === 'stage').map(e => e.p_data.stage)).toEqual(['quiz', 'practice', 'reflection'])
  expect(events.some(e => ['practice', 'error'].includes(e.p_kind))).toBe(false)
  expect(events.filter(e => e.p_kind === 'complete')).toHaveLength(1)
  if (number === 1) {
    const card = within(screen.getByTestId('route-recommendation-html-900'))
    await user.click(card.getByRole('button'))
    const picker = await screen.findByRole('combobox', { name: /節を選ぶ/ })
    expect((picker as HTMLSelectElement).selectedOptions[0].textContent).toContain('1.3')
    expect(events.filter(e => e.p_kind === 'start').at(-1)?.p_data.entry).toBe('recommendation')
  }
}, 15000)

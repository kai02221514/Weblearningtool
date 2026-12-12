// @vitest-environment jsdom

import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { EXPERIMENT_CURRICULUM } from './domain/experimentCurriculum'
import { resolveQuizByNodeId } from './features/quiz/quizUiModel'
import type { RecommendationDisplay } from './utils/experimentSurvey'

const diagnosis = {
  programming_experience: 'yes',
  rule_confidence: 'confident',
  knowledge_concept: 'structure_style',
}

vi.mock('./config/supabase', async importOriginal => ({
  ...await importOriginal<typeof import('./config/supabase')>(),
  SUPABASE_URL: 'https://supabase.example.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'synthetic-publishable-key',
  validateSupabaseConfig: vi.fn(),
}))

vi.mock('./utils/auth', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/auth')>(),
  getDiagnosis: vi.fn(async (_token, experiment) => ({
    status: 'complete',
    diagnosis: {
      answers: experiment ? { ...diagnosis, knowledge_concept: 'roles_correct' } : diagnosis,
      diagnosisVersion: experiment ? 'diagnosis-k/v2' : 'diagnosis-k/v1',
      completedAt: '2026-12-12T00:00:00Z',
      updatedAt: '2026-12-12T00:00:00Z',
    },
  })),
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
  loadMetacognition: vi.fn(async () => []),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const scenarios = [
  { name: 'standard', upstream: 'html-000', downstream: 'html-010', props: {} },
  {
    name: 'experiment', upstream: 'html-800', downstream: 'html-810',
    props: { curriculum: EXPERIMENT_CURRICULUM, experimentMode: true, experimentSurveyEnabled: true },
  },
  { name: 'submission', upstream: 'html-000', downstream: 'html-010', props: { submissionMode: true } },
] as const

it.each(scenarios)('locks and reopens the dependent in the $name flow', async ({ name, upstream, downstream, props }) => {
  const displays: RecommendationDisplay[] = []
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (url, init) => {
    const operation = String(url).split('/').at(-1)
    if (operation === 'get_experiment_survey') return Response.json(null)
    if (operation === 'get_experiment_progress') return Response.json({
      diagnosis: { ...diagnosis, knowledge_concept: 'roles_correct' }, completed_node_ids: [],
    })
    if (operation === 'log_experiment_survey_event') {
      const payload = JSON.parse(String(init?.body)) as { p_kind: string; p_data: RecommendationDisplay }
      if (payload.p_kind === 'display') displays.push(payload.p_data)
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected operation: ${operation}`)
  }))

  const quiz = resolveQuizByNodeId(upstream)
  if (!quiz) throw new Error(`Missing quiz for ${upstream}`)

  const user = userEvent.setup()
  render(<App {...props} />)
  await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))

  const assertAvailability = async (startable: boolean) => {
    const row = within(await screen.findByTestId(`learning-node-${downstream}`))
    const card = within(screen.getByTestId(`route-recommendation-${downstream}`))
    expect(row.queryByRole('button') !== null).toBe(startable)
    expect(card.queryByRole('button') !== null).toBe(startable)
    if (name === 'experiment') {
      await waitFor(() => expect(displays.at(-1)?.candidates.find(candidate => candidate.node_id === downstream))
        .toMatchObject(startable ? { startable } : { startable, reasons: [] }))
    }
  }

  const answerQuiz = async (pass: boolean) => {
    const precedingRow = within(await screen.findByTestId(`learning-node-${upstream}`))
    await user.click(precedingRow.getByRole('button'))
    await user.click(await screen.findByRole('tab', { name: 'テキスト形式' }))
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

    for (const [index, question] of quiz.questions.entries()) {
      if (question.type !== 'single-choice') throw new Error(`Expected a single-choice question: ${question.questionId}`)
      const choiceIndex = question.choices.findIndex(choice => (choice.id === question.correctChoiceId) === pass)
      const group = within(await screen.findByRole('radiogroup'))
      await user.click(group.getAllByRole('radio')[choiceIndex])
      await user.click(screen.getByRole('button', { name: index === quiz.questions.length - 1 ? '結果を見る' : '次の問題' }))
    }
    await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
  }

  await assertAvailability(true)
  if (name === 'experiment') {
    expect(screen.getByTestId('learning-node-html-800').textContent).toContain('診断でスキップ')
    expect(screen.getByTestId('dashboard-session-progress').dataset.completedCount).toBe('0')
  }
  await answerQuiz(false)
  await assertAvailability(false)
  await answerQuiz(true)
  await assertAvailability(true)

  const recommendation = within(screen.getByTestId(`route-recommendation-${downstream}`))
  await user.click(recommendation.getByRole('button'))
  expect(await screen.findByRole('tab', { name: 'テキスト形式' })).not.toBeNull()
})

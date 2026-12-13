// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import App from './App'
import { EXPERIMENT_CATALOG_VERSION, EXPERIMENT_CURRICULUM } from './domain/experimentCurriculum'
import { createInitialRouteRuntimeState } from './features/route/routeRuntime'
import { getDiagnosis, signin } from './utils/auth'
import { loadCompletedNodes } from './utils/learningProgress'
import { readLearningCheckpoint, writeLearningCheckpoint } from './utils/learningResume'

vi.mock('../supabase/functions/_shared/sessionLogout', () => ({ revokeLocalSession: async () => true }))

vi.mock('./utils/auth', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/auth')>(),
  getDiagnosis: vi.fn(),
  signin: vi.fn(),
}))

vi.mock('./utils/experimentProgress', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/experimentProgress')>(),
  loadExperimentProgress: vi.fn(async () => ({ diagnosis: null, completedNodeIds: [] })),
  saveExperimentDiagnosis: vi.fn(async answers => answers),
}))
vi.mock('./utils/learningProgress', () => ({ learningProgressEnabled: false, loadCompletedNodes: vi.fn() }))
vi.mock('./utils/metacognition', () => ({ loadMetacognition: vi.fn(async () => []) }))
vi.mock('./utils/experimentSurvey', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/experimentSurvey')>(),
  loadExperimentSurvey: vi.fn(async () => ({
    id: 'synthetic-survey',
    version: 'follow-up/1',
    questions: [],
    scale: [],
    answers: {},
  })),
}))

const initialCatalog = createInitialRouteRuntimeState().result.catalogVersion
const primaryId = '11111111-1111-4111-8111-111111111111'
const otherId = '22222222-2222-4222-8222-222222222222'
const primaryScope = { userId: primaryId, catalogVersion: initialCatalog, personalContinuation: false }

function mockSignin(userId: string) {
  vi.mocked(signin).mockResolvedValueOnce({
    success: true,
    accessToken: 'synthetic-access-token',
    userId,
    email: 'learner@example.invalid',
    displayName: '合成利用者',
  })
}

async function signIn(user: ReturnType<typeof userEvent.setup>, userId: string) {
  mockSignin(userId)
  await user.type(screen.getByLabelText('メールアドレス'), 'learner@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))
}

async function openApp(user: ReturnType<typeof userEvent.setup>, userId: string, options?: ComponentProps<typeof App>) {
  const app = render(<App {...options} />)
  await signIn(user, userId)
  return app
}

async function openRecommendedHtml010(user: ReturnType<typeof userEvent.setup>) {
  const card = await screen.findByTestId('route-recommendation-html-010')
  await user.click(within(card).getByRole('button', { name: /始める/ }))
  await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  vi.mocked(loadCompletedNodes).mockResolvedValue([])
  vi.mocked(getDiagnosis).mockResolvedValue({
    status: 'complete',
    diagnosis: {
      answers: { programming_experience: 'yes', rule_confidence: 'confident', knowledge_concept: 'structure_style' },
      diagnosisVersion: 'diagnosis-k/v1',
      completedAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    },
  })
})

afterEach(cleanup)

describe('learning resume', () => {
  it('continues an interrupted failed quiz in the same session and restarts from material after reload', async () => {
    const user = userEvent.setup()
    const app = await openApp(user, primaryId)
    await openRecommendedHtml010(user)

    await user.click(screen.getByLabelText(/<head>/))
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.click(screen.getAllByRole('radio')[1])
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.type(screen.getByPlaceholderText('回答を入力'), 'unknown')
    await user.click(screen.getByRole('button', { name: '結果を見る' }))
    expect(await screen.findByText('もう少し復習が必要です')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))

    const resume = await screen.findByRole('region', { name: '学習を再開' })
    expect(within(resume).getByText('前回の中断位置：確認テスト')).not.toBeNull()
    expect(readLearningCheckpoint(primaryScope)).toEqual({ nodeId: 'html-010', stage: 'quiz' })
    expect(localStorage.getItem(localStorage.key(0)!)).toBe('{"nodeId":"html-010","stage":"quiz"}')
    await user.click(within(resume).getByRole('button', { name: '続きから再開' }))
    expect(await screen.findByText('2回目の受験')).not.toBeNull()

    app.unmount()
    await openApp(user, primaryId)
    const restored = await screen.findByRole('region', { name: '学習を再開' })
    expect(within(restored).getByText('前回の中断位置：確認テスト')).not.toBeNull()
    await user.click(within(restored).getByRole('button', { name: '教材から再開' }))
    expect(screen.getByRole('tab', { name: 'スライド形式', selected: true })).not.toBeNull()
    await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
    expect(await screen.findByText('1回目の受験')).not.toBeNull()

    await user.click(screen.getByLabelText(/<body>/))
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.click(screen.getByRole('radio', { name: /^1\. <!DOCTYPE html>/ }))
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.type(screen.getByPlaceholderText('回答を入力'), 'body')
    await user.click(screen.getByRole('button', { name: '結果を見る' }))
    await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
    fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
      target: { value: '<!DOCTYPE html><html><head><title>自己紹介</title></head><body><p>こんにちは</p></body></html>' },
    })
    await user.click(screen.getByRole('button', { name: '条件を確認' }))
    await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
    await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
    await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
    const reflection = await screen.findByRole('region', { name: '学習を再開' })
    expect(within(reflection).getByText('前回の中断位置：振り返り')).not.toBeNull()
    await user.click(within(reflection).getByRole('button', { name: '続きから再開' }))
    await user.click(await screen.findByRole('button', { name: '振り返りを確定して単元を完了する' }))
    await user.click(await screen.findByRole('button', { name: '学習一覧で次の推薦を見る' }))
    await screen.findByTestId('route-recommendation-panel')
    expect(screen.queryByRole('region', { name: '学習を再開' })).toBeNull()
    expect(readLearningCheckpoint(primaryScope)).toBeNull()
  })

  it('isolates the checkpoint by account and curriculum and respects prerequisites', async () => {
    const user = userEvent.setup()
    writeLearningCheckpoint(primaryScope, { nodeId: 'html-040', stage: 'practice' })

    const app = await openApp(user, otherId)
    await screen.findByTestId('route-recommendation-panel')
    expect(screen.queryByRole('region', { name: '学習を再開' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    await signIn(user, primaryId)
    const blocked = await screen.findByRole('region', { name: '学習を再開' })
    expect(blocked.textContent).toContain('前提単元を完了すると再開できます。入れ子構造')
    expect(within(blocked).queryByRole('button')).toBeNull()
    app.unmount()

    writeLearningCheckpoint(
      { ...primaryScope, catalogVersion: EXPERIMENT_CATALOG_VERSION },
      { nodeId: 'html-810', stage: 'learning' },
    )
    vi.mocked(getDiagnosis).mockResolvedValueOnce({
      status: 'complete',
      diagnosis: {
        answers: { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' },
        diagnosisVersion: 'diagnosis-k/v2',
        completedAt: '2026-12-13T00:00:00.000Z',
        updatedAt: '2026-12-13T00:00:00.000Z',
      },
    })
    await openApp(user, primaryId, { curriculum: EXPERIMENT_CURRICULUM })
    const otherCurriculum = await screen.findByRole('region', { name: '学習を再開' })
    expect(within(otherCurriculum).getByText('HTMLで題名・見出し・段落を書く')).not.toBeNull()
    expect(otherCurriculum.textContent).not.toContain('リスト')
  })

  it('clears a completed saved unit and a pre-survey checkpoint while preserving later personal work', async () => {
    const user = userEvent.setup()
    writeLearningCheckpoint(primaryScope, { nodeId: 'html-010', stage: 'reflection' })
    vi.mocked(loadCompletedNodes).mockResolvedValueOnce(['html-010'])
    const app = await openApp(user, primaryId, { experimentMode: true })
    await screen.findByTestId('route-recommendation-panel')
    expect(screen.queryByRole('region', { name: '学習を再開' })).toBeNull()
    expect(readLearningCheckpoint(primaryScope)).toBeNull()
    app.unmount()

    writeLearningCheckpoint(primaryScope, { nodeId: 'html-010', stage: 'reflection' })
    writeLearningCheckpoint(
      { ...primaryScope, personalContinuation: true },
      { nodeId: 'html-040', stage: 'learning' },
    )
    await openApp(user, primaryId, { experimentMode: true, experimentSurveyEnabled: true })
    const restored = await screen.findByRole('region', { name: '学習を再開' })
    expect(screen.queryByText(/アンケート/)).toBeNull()
    expect(readLearningCheckpoint(primaryScope)).toBeNull()
    expect(restored.textContent).toContain('リスト')
  })
})

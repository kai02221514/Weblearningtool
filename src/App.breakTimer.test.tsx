// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { EXPERIMENT_NODE_IDS } from './domain/experimentCurriculum'
import { BreakTimer, BreakTimerProvider } from './components/BreakTimer'
import { loadExperimentSurvey } from './utils/experimentSurvey'

vi.mock('../supabase/functions/_shared/sessionLogout', () => ({ revokeLocalSession: async () => true }))

vi.mock('./utils/auth', () => ({
  signin: vi.fn(async ({ email }) => ({ userId: email, accessToken: 'synthetic', displayName: '合成利用者' })),
  getDiagnosis: vi.fn(async (_token, experiment) => ({
    status: 'complete',
    diagnosis: {
      answers: {
        programming_experience: 'no', rule_confidence: 'none',
        knowledge_concept: experiment ? 'roles_unknown' : 'unknown',
      },
    },
  })),
}))
vi.mock('./utils/learningProgress', () => ({ learningProgressEnabled: false, loadCompletedNodes: async () => [] }))
vi.mock('./utils/metacognition', () => ({ loadMetacognition: async () => [] }))
vi.mock('./utils/experimentProgress', () => ({
  loadExperimentProgress: async () => ({ diagnosis: null, completedNodeIds: [...EXPERIMENT_NODE_IDS], surveyIssued: true }),
}))
vi.mock('./utils/experimentSurvey', () => ({ loadExperimentSurvey: vi.fn() }))

const button = (name: string) => screen.getByRole('button', { name })
const minutes = () => screen.getByRole<HTMLInputElement>('spinbutton', { name: '休憩までの時間（分）' })
const changeMinutes = (value: string) => fireEvent.change(minutes(), { target: { value } })
const start = (value = '1') => {
  changeMinutes(value)
  fireEvent.click(button('タイマーを開始'))
}
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const notification = () => screen.queryByText(/少し休憩しませんか/)

async function login(name: string) {
  fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: name + '@example.invalid' } })
  fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: 'synthetic' } })
  await act(async () => { fireEvent.click(button('ログインする')) })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('starts only on request and accepts whole minutes from 1 to 180', () => {
  render(<BreakTimerProvider><BreakTimer /></BreakTimerProvider>)
  expect(minutes().value).toBe('25')
  advance(25 * 60_000)
  expect(notification()).toBeNull()
  for (const invalid of ['', '0', '-1', '1.5', '181']) {
    start(invalid)
    expect(minutes().getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('timer')).toBeNull()
  }
  start('180')
  expect(screen.getByRole('timer').textContent).toContain('180:00')
})

it('pauses with sub-second precision, resumes, cancels and replaces a timer without stale notices', () => {
  render(<BreakTimerProvider><BreakTimer /></BreakTimerProvider>)
  start()
  advance(10_250)
  fireEvent.click(button('一時停止'))
  advance(60_000)
  expect(screen.getByRole('timer').textContent).toContain('00:50')
  fireEvent.click(button('再開'))
  advance(49_749)
  expect(notification()).toBeNull()
  fireEvent.click(button('取り消す'))
  start('2')
  advance(119_999)
  expect(notification()).toBeNull()
  advance(1)
  expect(notification()).not.toBeNull()
  start()
  advance(60_000)
  expect(notification()).not.toBeNull()
})

it('waits for a hidden tab to become visible and shows the overdue reminder only once', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  render(<BreakTimerProvider><BreakTimer /></BreakTimerProvider>)
  start()
  hidden.mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  advance(80_000)
  expect(notification()).toBeNull()
  hidden.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  expect(notification()).not.toBeNull()
  advance(8000)
  fireEvent(document, new Event('visibilitychange'))
  expect(notification()).toBeNull()
})

it('keeps the deadline through a lesson and clears both running and visible reminders at logout', async () => {
  render(<App />)
  await login('a')
  start()
  expect(localStorage.length).toBe(0)
  fireEvent.click(button('この単元を始める'))
  advance(30_000)
  fireEvent.click(button('ダッシュボード'))
  expect(screen.getByRole('timer').textContent).toContain('00:30')
  fireEvent.click(button('続きから再開'))
  advance(30_000)
  expect(notification()).not.toBeNull()
  fireEvent.click(button('ダッシュボード'))
  await act(async () => { fireEvent.click(button('ログイン画面へ戻る')) })
  expect(notification()).toBeNull()
  await login('a')
  start()
  await act(async () => { fireEvent.click(button('ログイン画面へ戻る')) })
  await login('b')
  expect(minutes().value).toBe('25')
  advance(60_000)
  expect(notification()).toBeNull()
})

it('allows answering the experiment survey without focus loss and hides the notice after eight seconds', async () => {
  vi.mocked(loadExperimentSurvey).mockResolvedValueOnce({
    id: 'test', version: 'follow-up/2', answers: null,
    questions: [{ id: 'q', text: '合成設問', available: true }],
    scale: [{ value: 1, label: '合成選択肢' }],
  })
  render(<App experimentMode experimentSurveyEnabled curriculum="experiment-v1" />)
  await login('c')
  fireEvent.click(button('学習一覧へ戻る'))
  start()
  fireEvent.click(button('アンケートの回答に戻る'))
  const option = screen.getByRole<HTMLInputElement>('radio')
  option.focus()
  advance(60_000)
  expect(notification()?.closest('[role="status"]')).toBeTruthy()
  expect(document.activeElement).toBe(option)
  fireEvent.click(option)
  advance(7999)
  expect(notification()).not.toBeNull()
  advance(1)
  expect(notification()).toBeNull()
  expect(option.checked).toBe(true)
  expect(document.activeElement).toBe(option)
})

it('leaves the submission demo unchanged', async () => {
  render(<App submissionMode />)
  await login('d')
  expect(screen.getByText('次に学ぶ単元')).toBeTruthy()
  expect(screen.queryByText('休憩タイマー')).toBeNull()
})

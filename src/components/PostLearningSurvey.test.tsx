// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { ExperimentSurvey } from '../utils/experimentSurvey'
import { PostLearningSurvey } from './PostLearningSurvey'

afterEach(cleanup)

const recommendation = {
  id: 'next_clarity', text: '次に学ぶ内容は明確でしたか？', available: true,
}

const legacySurvey: ExperimentSurvey = {
  id: 'synthetic-v1',
  version: 'follow-up/1',
  questions: [recommendation],
  scale: [
    { value: 1, label: 'あてはまらない' },
    { value: 2, label: 'あてはまる' },
  ],
  answers: null,
  recommendation_node_id: 'html-000',
}

it('groups available questions in definition order and submits each authored option value', async () => {
  const survey: ExperimentSurvey = {
    ...legacySurvey,
    id: 'synthetic-v2',
    version: 'follow-up/2',
    questions: [
      { ...recommendation, section: '推薦' },
      {
        id: 'html_difficulty', section: '教材の難しさ', text: 'HTMLの教材の難しさはどうでしたか？',
        available: true, reference_node_id: 'html-810',
        scale: [
          { value: 1, label: 'やさしすぎた' },
          { value: 2, label: 'やややさしかった' },
          { value: 3, label: 'ちょうどよかった' },
          { value: 4, label: 'やや難しかった' },
          { value: 5, label: '難しすぎた' },
        ],
      },
      { id: 'js_difficulty', section: '教材の難しさ', text: 'JavaScriptの教材の難しさ', available: false },
      { id: 'follow', section: '利用の継続', text: 'また利用したいですか？', available: true },
    ],
  }
  const onSubmit = vi.fn(async () => undefined)
  const user = userEvent.setup()
  render(<PostLearningSurvey survey={survey} onSubmit={onSubmit} onLogout={() => undefined} />)

  expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent))
    .toEqual(['推薦', '教材の難しさ', '利用の継続'])
  expect(screen.queryByText('JavaScriptの教材の難しさ')).toBeNull()
  const difficulty = within(screen.getByRole('group', { name: 'HTMLの教材の難しさはどうでしたか？' }))
  expect(difficulty.getByText(/HTML文書の基本骨格/)).toBeTruthy()
  expect(difficulty.queryByRole('radio', { name: 'あてはまる' })).toBeNull()
  await user.click(difficulty.getByRole('radio', { name: 'やややさしかった' }))
  await user.click(within(screen.getByRole('group', { name: recommendation.text }))
    .getByRole('radio', { name: '見ていない・体験していない' }))
  await user.click(screen.getByRole('button', { name: '回答を保存する' }))
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ html_difficulty: 2, next_clarity: 'unseen' })
})

it('restores a saved v1 survey with its original scale and read-only answers', () => {
  render(<PostLearningSurvey
    survey={{ ...legacySurvey, answers: { next_clarity: 'unanswered' } }}
    onSubmit={async () => undefined}
    onLogout={() => undefined}
  />)

  expect(screen.getByRole('status').textContent).toBe('回答を保存しました。')
  expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
  expect(screen.getByRole('radio', { name: 'あてはまる' })).toBeTruthy()
  const answer = screen.getByRole<HTMLInputElement>('radio', { name: '回答しない' })
  expect(answer.checked).toBe(true)
  expect(answer.matches(':disabled')).toBe(true)
  expect(screen.queryByRole('button', { name: '回答を保存する' })).toBeNull()
})

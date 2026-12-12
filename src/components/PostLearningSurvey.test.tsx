// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ExperimentSurvey, SurveyAnswers } from '../utils/experimentSurvey'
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

function SurveyWithDraft({ survey, onSubmit }: {
  survey: ExperimentSurvey
  onSubmit: (answers: SurveyAnswers) => Promise<void>
}) {
  const [draftAnswers, setDraftAnswers] = useState<SurveyAnswers>({})
  return <PostLearningSurvey
    survey={survey}
    draftAnswers={draftAnswers}
    onDraftChange={setDraftAnswers}
    onSubmit={onSubmit}
    onLogout={() => undefined}
  />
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
  render(<SurveyWithDraft survey={survey} onSubmit={onSubmit} />)

  expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent))
    .toEqual(['推薦', '教材の難しさ', '利用の継続'])
  expect(screen.queryByText('JavaScriptの教材の難しさ')).toBeNull()
  const difficulty = within(screen.getByRole('group', { name: 'HTMLの教材の難しさはどうでしたか？' }))
  expect(difficulty.getByText(/HTML文書の題名と本文を書き分ける/)).toBeTruthy()
  expect(difficulty.queryByRole('radio', { name: 'あてはまる' })).toBeNull()
  await user.click(difficulty.getByRole('radio', { name: 'やややさしかった' }))
  expect(screen.queryByRole('radio', { name: '見ていない・体験していない' })).toBeNull()
  expect(screen.queryByRole('radio', { name: '回答しない' })).toBeNull()
  const recommendationQuestion = within(screen.getByRole('group', { name: recommendation.text }))
  const selection = recommendationQuestion.getByRole<HTMLInputElement>('radio', { name: 'あてはまる' })
  await user.click(selection)
  expect(selection.checked).toBe(true)
  await user.click(recommendationQuestion.getByRole('button', { name: '選択を取り消す' }))
  expect(selection.checked).toBe(false)
  expect(document.activeElement).toBe(recommendationQuestion.getByRole('radio', { name: 'あてはまらない' }))
  await user.click(screen.getByRole('button', { name: '回答を保存する' }))
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ html_difficulty: 2 })
})

it('restores a saved v1 survey with its original scale and read-only answers', () => {
  render(<SurveyWithDraft
    survey={{
      ...legacySurvey,
      questions: [...legacySurvey.questions, { id: 'error_support', text: '支援を理解できましたか？', available: true }],
      answers: { next_clarity: 'unanswered', error_support: 'unseen' },
    }}
    onSubmit={async () => undefined}
  />)

  expect(screen.getByRole('status').textContent).toBe('回答を保存しました。')
  expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0)
  expect(screen.getByText('未回答')).toBeTruthy()
  expect(screen.getByText('未体験')).toBeTruthy()
  expect(screen.getAllByRole<HTMLInputElement>('radio').every(answer => !answer.checked && answer.matches(':disabled'))).toBe(true)
  expect(screen.queryByRole('button', { name: '選択を取り消す' })).toBeNull()
  expect(screen.queryByRole('button', { name: '回答を保存する' })).toBeNull()
})

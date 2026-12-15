// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  expect(submit.disabled).toBe(true)
  expect(screen.getByRole('status').textContent).toBe('未回答が3問あります。')
  fireEvent.submit(submit.form!)
  expect(onSubmit).not.toHaveBeenCalled()
  const difficulty = within(screen.getByRole('group', { name: 'HTMLの教材の難しさはどうでしたか？' }))
  expect(difficulty.getByText(/HTMLで題名・見出し・段落を書く/)).toBeTruthy()
  expect(difficulty.queryByRole('radio', { name: 'あてはまる' })).toBeNull()
  await user.click(difficulty.getByRole('radio', { name: 'やや難しかった' }))
  expect(screen.queryByRole('radio', { name: '見ていない・体験していない' })).toBeNull()
  expect(screen.queryByRole('radio', { name: '回答しない' })).toBeNull()
  const recommendationQuestion = within(screen.getByRole('group', { name: recommendation.text }))
  const selection = recommendationQuestion.getByRole<HTMLInputElement>('radio', { name: 'あてはまる' })
  await user.click(selection)
  expect(selection.checked).toBe(true)
  expect(submit.disabled).toBe(true)
  expect(screen.getByRole('status').textContent).toBe('未回答が1問あります。')
  await user.click(screen.getByRole('button', { name: '最初の未回答へ' }))
  const last = within(screen.getByRole('group', { name: 'また利用したいですか？' }))
  expect(document.activeElement).toBe(last.getByRole('radio', { name: 'あてはまらない' }))
  await user.click(last.getByRole('radio', { name: 'あてはまる' }))
  expect(submit.disabled).toBe(false)
  await user.click(recommendationQuestion.getByRole('button', { name: '選択を取り消す' }))
  expect(selection.checked).toBe(false)
  expect(document.activeElement).toBe(recommendationQuestion.getByRole('radio', { name: 'あてはまらない' }))
  expect(submit.disabled).toBe(true)
  fireEvent.submit(submit.form!)
  expect(onSubmit).not.toHaveBeenCalled()
  await user.click(selection)
  await user.click(submit)
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ next_clarity: 2, html_difficulty: 4, follow: 2 })
})

it('does not create an empty submission when no question applies', async () => {
  const onSubmit = vi.fn()
  render(<SurveyWithDraft
    survey={{ ...legacySurvey, questions: [{ ...recommendation, available: false }] }}
    onSubmit={onSubmit}
  />)
  expect(screen.getByText(/提出は不要です/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '回答を保存する' })).toBeNull()
  fireEvent.submit(screen.getByRole<HTMLButtonElement>('button', { name: 'ログイン画面へ戻る' }).form!)
  expect(onSubmit).not.toHaveBeenCalled()
})

it('checks the displayed scale even for restored drafts and focuses the receipt after saving', () => {
  const onSubmit = vi.fn()
  const props = { onDraftChange: vi.fn(), onSubmit, onLogout: vi.fn() }
  const { rerender } = render(<PostLearningSurvey {...props} survey={legacySurvey} draftAnswers={{ next_clarity: 3 }} />)
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  expect(submit.disabled).toBe(true)
  rerender(<PostLearningSurvey {...props} survey={legacySurvey} draftAnswers={{ next_clarity: 'unanswered' }} />)
  expect(submit.disabled).toBe(true)
  document.documentElement.scrollTop = 1500
  rerender(<PostLearningSurvey {...props} survey={{ ...legacySurvey, answers: { next_clarity: 1 } }} draftAnswers={{}} />)
  expect(document.activeElement).toBe(screen.getByRole('status'))
  expect(document.documentElement.scrollTop).toBe(0)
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

it.each(['', '   ', '  実践で理解できた。\n質問もあります。  '])('keeps feedback optional and requires every rating (%s)', async text => {
  const user = userEvent.setup()
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  render(<SurveyWithDraft survey={{ ...legacySurvey, feedback_enabled: true }} onSubmit={onSubmit} />)
  const feedback = screen.getByRole<HTMLTextAreaElement>('textbox', { name: /感想・意見（任意）/ })
  expect(feedback.maxLength).toBe(1000)
  fireEvent.change(feedback, { target: { value: text } })
  const save = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  expect(save.disabled).toBe(true)
  await user.click(screen.getByRole('radio', { name: 'あてはまる' }))
  await user.click(save)
  expect(onSubmit.mock.calls).toEqual([[{ next_clarity: 2 }, ...(text.trim() ? [text.trim()] : [])]])
})

it('keeps old forms unchanged and renders submitted feedback as plain text', () => {
  const { rerender } = render(<SurveyWithDraft survey={legacySurvey} onSubmit={vi.fn()} />)
  expect(screen.queryByRole('textbox')).toBeNull()
  rerender(<SurveyWithDraft survey={{ ...legacySurvey, feedback_enabled: true, answers: { next_clarity: 2 },
    feedback: '<strong>感想</strong>' }} onSubmit={vi.fn()} />)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getByText('<strong>感想</strong>')).toBeTruthy()
})

it.each([15, 17, 20])('requires all %i eligible ratings and allows an empty comment', async count => {
  const revised = count >= 17
  const appSurvey = count === 20
  const support = ['error_explanation', 'review_guidance']
  const difficultyIds = [
    'material_difficulty_html', 'material_difficulty_css', 'material_difficulty_js',
    'practice_difficulty_html', 'practice_difficulty_css', 'practice_difficulty_js',
  ]
  const ids = [
    ...(appSurvey ? ['app_usability', 'initial_recommendation_fit'] : []),
    'next_clarity', 'reason_understanding', 'recommendation_acceptance',
    ...(revised ? ['reason_acceptance', 'timing_fit'] : ['order_fit']),
    ...(appSurvey ? ['learning_sequence_fit', ...difficultyIds, ...support] : [...support, ...difficultyIds]),
    'reflection_understanding', revised ? 'reflection_future_practice' : 'reflection_next_action',
    'continuation_intent', ...(revised ? ['learning_continuation_intent'] : []),
  ]
  const scale = ['全くそう思わない', 'あまりそう思わない', 'どちらともいえない', 'ややそう思う', 'とてもそう思う']
    .map((label, i) => ({ value: i + 1, label }))
  const difficulty = ['易しすぎた', 'やや易しかった', 'ちょうどよかった', 'やや難しかった', '難しすぎた']
    .map((label, i) => ({ value: i + 1, label }))
  const survey: ExperimentSurvey = {
    id: 'synthetic-current', version: appSurvey ? 'follow-up/6' : revised ? 'follow-up/3' : 'follow-up/2', answers: null, feedback_enabled: true, scale,
    questions: ids.map(id => ({
      id, text: id, available: true, scale: id.includes('_difficulty_') ? difficulty : undefined,
    })),
  }
  const onSubmit = vi.fn()
  render(<SurveyWithDraft survey={survey} onSubmit={onSubmit} />)
  const groups = screen.getAllByRole('group')
  expect(groups).toHaveLength(count)
  expect(screen.getByRole('textbox', { name: /任意/ })).toBeTruthy()
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  for (const group of groups) {
    expect(submit.disabled).toBe(true)
    fireEvent.click(within(group).getByRole('radio', { name: /どちらともいえない|ちょうどよかった/ }))
  }
  expect(submit.disabled).toBe(false)
  await userEvent.setup().click(submit)
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(Object.fromEntries(ids.map(id => [id, 3])))
})

it.each([
  ['seeded', '課題のひな形に含まれていた'],
  ['natural', '実践中の編集で生じた'],
] as const)('shows the %s reference beside the actual support questions', (origin, text) => {
  const survey: ExperimentSurvey = {
    ...legacySurvey, version: 'follow-up/4', error_origin: origin, error_node_id: 'css-811',
    error_code: 'E_EXP_CSS_DECLARATION_SEPARATOR',
    questions: [
      { id: 'error_explanation', section: 'エラー支援', text: '原因が分かりましたか。', available: true },
      { id: 'review_guidance', section: 'エラー支援', text: '復習先は分かりましたか。', available: false },
    ],
  }
  render(<SurveyWithDraft survey={survey} onSubmit={vi.fn()} />)
  const support = screen.getByRole('region', { name: 'エラー支援' })
  expect(support.textContent).toContain('CSSで一覧の色と余白を変える')
  expect(support.textContent).toContain(text + '「CSS宣言の区切りの欠落」')
  expect(screen.queryByText('復習先は分かりましたか。')).toBeNull()
})

const routeSurvey: ExperimentSurvey = {
  ...legacySurvey, version: 'follow-up/5', recommendation_node_id: 'js-830',
  initial_node_id: 'css-811', sequence_node_ids: ['html-810', 'css-811', 'js-830'],
  questions: [
    { ...recommendation, section: '推薦について' },
    { id: 'initial_recommendation_fit', section: '出発点と順番', text: '『○○』は合っていましたか。', available: true },
    { id: 'learning_sequence_fit', section: '出発点と順番', text: '学んだ順番は合っていましたか。', available: true },
  ],
}

it('separates the original suggestion, actual first visits and last recommendation', async () => {
  const user = userEvent.setup()
  const onSubmit = vi.fn()
  render(<SurveyWithDraft survey={routeSurvey} onSubmit={onSubmit} />)
  expect(screen.getByText(/アンケートの提出は任意です/)).toBeTruthy()
  const items = screen.getAllByRole('listitem').map(el => el.textContent)
  expect(items).toHaveLength(3)
  expect(items[1]).toContain('CSSで一覧の色と余白を変える')
  expect(screen.getByText('『' + items[1] + '』は合っていましたか。')).toBeTruthy()
  expect(screen.getByRole('region', { name: '推薦について' }).textContent).toContain(items[2])
  expect(screen.queryByText('推薦の設問で振り返る単元')).toBeNull()
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  for (const field of screen.getAllByRole('group')) {
    expect(submit.disabled).toBe(true)
    await user.click(within(field).getAllByRole('radio')[0])
  }
  await user.click(submit)
  expect(onSubmit.mock.calls[0][0]).toEqual({ next_clarity: 1, initial_recommendation_fit: 1, learning_sequence_fit: 1 })
})

it('does not substitute the latest recommendation for a missing anchor', () => {
  render(<SurveyWithDraft survey={{ ...routeSurvey, initial_node_id: null }} onSubmit={vi.fn()} />)
  expect(screen.getByRole('alert').textContent).toContain('振り返る単元')
  expect(screen.queryByRole('radio')).toBeNull()
})

it('asks about the whole experience without a fallback to the last unit and accepts a blank comment', async () => {
  const survey: ExperimentSurvey = {
    id: 'synthetic-v6', version: 'follow-up/6', answers: null, feedback_enabled: true, scale: legacySurvey.scale,
    questions: [
      { id: 'app_usability', text: '全体を通して、このアプリで学習を進めやすかった。', available: true },
      { id: 'error_explanation', text: 'エラーの原因が分かった。', available: false },
      { id: 'review_guidance', text: '見直す場所が分かった。', available: true },
    ],
  }
  const onSubmit = vi.fn()
  const { rerender } = render(<SurveyWithDraft survey={survey} onSubmit={onSubmit} />)
  expect(screen.getByText('学習お疲れさまでした。')).toBeTruthy()
  expect(screen.getByText('このアンケートでは、アプリの使いやすさや、学習を進める中で感じたことについてお伺いします。')).toBeTruthy()
  expect(screen.getByText('初回診断から学習を終えるまでの体験全体を振り返り、ご自身の率直な感想をお聞かせください。')).toBeTruthy()
  expect(screen.queryByText(/推薦カードから最後|提出は任意|保存後は変更|エラーの原因が分かった/)).toBeNull()
  const feedback = screen.getByRole<HTMLTextAreaElement>('textbox', {
    name: 'ご意見・ご感想（任意）',
    description: /使いにくかった点、学習中に困ったこと.*名前やメールアドレスなどの個人情報は記入しないでください。/,
  })
  expect(feedback.maxLength).toBe(1000)
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
  fireEvent.click(within(screen.getByRole('group', { name: survey.questions[0].text })).getAllByRole('radio')[0])
  expect(submit.disabled).toBe(true)
  fireEvent.click(within(screen.getByRole('group', { name: survey.questions[2].text })).getAllByRole('radio')[1])
  await userEvent.setup().click(submit)
  const answers = { app_usability: 1, review_guidance: 2 }
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(answers)
  rerender(<SurveyWithDraft survey={{ ...survey, answers, feedback: '感想' }} onSubmit={onSubmit} />)
  expect(screen.getByRole('heading', { name: 'ご意見・ご感想' })).toBeTruthy()
  expect(screen.getByText('感想')).toBeTruthy()
  expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: '回答を保存する' })).toBeNull()
})

it('never uses old chapter, error or visit references on the app-wide survey', () => {
  const survey: ExperimentSurvey = {
    ...routeSurvey, version: 'follow-up/6', error_origin: 'seeded', error_node_id: 'css-811',
    error_code: 'E_EXP_CSS_DECLARATION_SEPARATOR',
    questions: [
      recommendation,
      { id: 'learning_sequence_fit', text: '学んだ順番が自分に合っていた。', available: true },
      { id: 'practice_difficulty_css', text: 'CSSの難しさ', available: true, reference_node_id: 'css-912' },
      { id: 'error_explanation', text: 'エラーの説明', available: true },
    ],
  }
  render(<SurveyWithDraft survey={survey} onSubmit={vi.fn()} />)
  expect(screen.getAllByRole('group')).toHaveLength(4)
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByText(/振り返る単元|この欄では|ひな形に含まれていた/)).toBeNull()
})

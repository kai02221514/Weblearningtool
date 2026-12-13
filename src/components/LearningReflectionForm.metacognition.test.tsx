// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { LearningReflectionForm } from './LearningReflectionForm'
import { LearningReviewContext } from './LearningFlowProgress'
import { LearningReflections } from './LearningReflections'
import { METACOGNITION_NONE_LABEL, METACOGNITION_VERSION, type MetacognitionRecord } from '../features/learning/metacognition'

const saved: MetacognitionRecord = {
  nodeId: 'html-021',
  version: METACOGNITION_VERSION,
  conceptIds: ['inner-first'],
  note: '内側から閉じる理由を説明した。',
  updatedAt: '2026-12-12T00:00:00.000Z',
}

function renderForm(record?: MetacognitionRecord, previousRecommendations: string[] = []) {
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(<LearningReflectionForm
    currentNodeName="入れ子構造"
    learningObjective="閉じる順序を理解する"
    persistentProgress
    showPersonalReflection={false}
    metacognition={{ nodeId: 'html-021', saved: record }}
    previousRecommendations={previousRecommendations}
    recommendationOptions={[{ nodeId: 'html-040', label: 'リスト' }]}
    onComplete={onComplete}
    onDashboard={vi.fn()}
  />)
  return { user, onComplete }
}

const submit = () => screen.getByRole('button', { name: '振り返りを確定して単元を完了する' })

afterEach(cleanup)

it('keeps shortcuts available after clicking instructions or leaving the memo by clicking blank space', async () => {
  const { user, onComplete } = renderForm()
  const concept = screen.getByRole<HTMLInputElement>('checkbox', { name: '内側の要素から先に閉じる' })
  await user.click(screen.getByText(/数字キーで選択/))
  await user.keyboard('2')
  expect(concept.checked).toBe(true)
  await user.click(document.body)
  await user.keyboard('01{Enter}2')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('1\n2')
  await user.click(document.body)
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(submit())
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: null, difficulty: '', nextAction: '' },
    undefined,
    { conceptIds: ['inner-first'], note: '1\n2' },
    ['inner-first'],
  )
})

it('resumes numbered choices after a review returns focus to its navigation button', async () => {
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(<LearningReviewContext.Provider value={() => <p>前のステップ</p>}>
    <LearningReflectionForm currentNodeName="導入" learningObjective="三言語の役割を知る"
      showPersonalReflection={false} metacognition={{ nodeId: 'html-800' }}
      onComplete={onComplete} onDashboard={vi.fn()} />
  </LearningReviewContext.Provider>)
  const review = screen.getByRole('button', { name: '確認テストを見返す' })
  const concept = screen.getByRole<HTMLInputElement>('checkbox', { name: /HTMLで入力欄/ })
  review.focus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog')).toBeTruthy()
  await user.keyboard('1{Escape}')
  await waitFor(() => expect(document.activeElement).toBe(review))
  expect(concept.checked).toBe(false)
  await user.keyboard('1')
  expect(concept.checked).toBe(true)
  expect(document.activeElement).toBe(concept)
  expect(onComplete).not.toHaveBeenCalled()
})

it('leaves other controls alone and suspends shortcuts while a save is in flight', async () => {
  const { user, onComplete } = renderForm()
  const other = render(<button>別の操作</button>).getByRole('button', { name: '別の操作' })
  other.focus()
  await user.keyboard('20{Enter}')
  expect(document.activeElement).toBe(other)
  onComplete.mockReturnValueOnce(new Promise<void>(() => {}))
  await user.click(document.body)
  await user.keyboard('{Enter}{Enter}')
  expect(screen.getByRole('button', { name: /保存しています/ })).toBeTruthy()
  for (const key of ['2', '0', 'Enter']) expect(fireEvent.keyDown(document.body, { key })).toBe(true)
  expect(screen.getAllByRole<HTMLInputElement>('checkbox').every(input => !input.checked)).toBe(true)
  expect(onComplete).toHaveBeenCalledOnce()
})

it('selects concepts and preferences by number and requires a separate Enter to confirm', async () => {
  const { user, onComplete } = renderForm(undefined, ['CSSの基本'])
  const innerFirst = screen.getByRole<HTMLInputElement>('checkbox', { name: '内側の要素から先に閉じる' })
  expect(innerFirst.getAttribute('aria-keyshortcuts')).toBe('2')
  expect(screen.getByText(/数字キーで選択/)).toBeTruthy()
  await user.keyboard('2')
  expect(document.activeElement).toBe(innerFirst)
  expect(innerFirst.checked).toBe(true)
  await user.keyboard('4')
  expect(innerFirst.checked).toBe(false)
  await user.keyboard('2357')
  expect(screen.getByText('希望による優先を解除します。')).toBeTruthy()
  await user.keyboard('65{Enter}')
  expect(document.activeElement).toBe(submit())
  expect(fireEvent.keyDown(submit(), { key: 'Enter', repeat: true })).toBe(false)
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: null, difficulty: '', nextAction: '' },
    ['html-040'],
    { conceptIds: ['inner-first', 'indentation'], note: '' },
    ['inner-first', 'indentation'],
  )
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '学習一覧で次の推薦を見る' }))
})

it('preserves native editing, IME input and modal focus without selecting or submitting', async () => {
  const { user, onComplete } = renderForm()
  const heading = screen.getByRole('heading', { name: '学習の振り返り' })
  for (const options of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }, { ctrlKey: true }, { shiftKey: true }]) {
    expect(fireEvent.keyDown(heading, { key: '1', ...options })).toBe(true)
  }
  const dialog = document.createElement('dialog')
  dialog.open = true
  document.body.append(dialog)
  try {
    await user.keyboard('1{Enter}')
    expect(document.activeElement).toBe(heading)
  } finally {
    dialog.remove()
  }
  await user.keyboard('012{ArrowLeft}{Enter}3')
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toBe('1\n32')
  expect(screen.getAllByRole<HTMLInputElement>('checkbox').every(input => !input.checked)).toBe(true)
  expect(onComplete).not.toHaveBeenCalled()
})

it('keeps native radio arrows and the two-unit limit for numbered choices', async () => {
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(<LearningReflectionForm
    currentNodeName="入れ子構造"
    learningObjective="閉じる順序を理解する"
    recommendationOptions={['A', 'B', 'C'].map(label => ({ nodeId: label, label }))}
    onComplete={onComplete}
    onDashboard={vi.fn()}
  />)
  await user.keyboard('2')
  const goal = screen.getByRole<HTMLInputElement>('radio', { name: 'ヒントや例を見ながらできた' })
  expect(goal.checked).toBe(true)
  expect(fireEvent.keyDown(goal, { key: 'ArrowDown' })).toBe(true)
  await user.keyboard('567')
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'C' }).disabled).toBe(true)
  await user.keyboard('57{Enter}{Enter}')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: 'with_help', difficulty: '', nextAction: '' }, ['B', 'C'],
  )
})

it('keeps restored concepts in the saved record but recommends only a newly checked concept', async () => {
  const { user, onComplete } = renderForm(saved)
  const innerFirst = screen.getByRole<HTMLInputElement>('checkbox', { name: '内側の要素から先に閉じる' })
  const note = screen.getByRole<HTMLTextAreaElement>('textbox', { name: '学習メモ（任意）' })
  expect(innerFirst.checked).toBe(true)
  expect(note.value).toBe(saved.note)
  expect(note.maxLength).toBe(500)

  await user.click(screen.getByRole('checkbox', { name: '字下げで要素の親子関係を読み取りやすくする' }))
  expect(screen.queryByText(/前回の希望|最大2件/)).toBeNull()
  await user.click(screen.getByRole('checkbox', { name: 'リスト' }))
  expect(screen.getByText('選んだ単元を優先します。')).toBeTruthy()
  await user.clear(note)
  await user.type(note, '  字下げを使う。  ')
  await user.click(submit())

  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: null, difficulty: '', nextAction: '' },
    ['html-040'],
    { conceptIds: ['inner-first', 'indentation'], note: '字下げを使う。' },
    ['indentation'],
  )
})

it.each([true, false])('distinguishes explicit none from skipping (none selected: %s)', async explicitNone => {
  const { user, onComplete } = renderForm()
  const concept = screen.getByRole<HTMLInputElement>('checkbox', { name: '内側の要素から先に閉じる' })
  const none = screen.getByRole<HTMLInputElement>('checkbox', { name: METACOGNITION_NONE_LABEL })

  if (explicitNone) {
    await user.click(none)
    await user.click(concept)
    expect(none.checked).toBe(false)
    await user.click(none)
    expect(concept.checked).toBe(false)
  }

  await user.click(submit())
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: null, difficulty: '', nextAction: '' },
    undefined,
    { conceptIds: explicitNone ? ['none'] : [], note: '' },
    explicitNone ? ['none'] : undefined,
  )
})

it('submits a memo edit without using the restored concept as a recommendation input', async () => {
  const { user, onComplete } = renderForm(saved)
  const note = screen.getByRole('textbox', { name: '学習メモ（任意）' })
  await user.clear(note)
  await user.type(note, '次は例題を読み直す。')
  await user.click(submit())

  expect(onComplete).toHaveBeenCalledExactlyOnceWith(
    { goalAttainment: null, difficulty: '', nextAction: '' },
    undefined,
    { conceptIds: ['inner-first'], note: '次は例題を読み直す。' },
    undefined,
  )
})

it('displays saved concepts, a note, and a way to revisit the unit on the records page', async () => {
  const user = userEvent.setup()
  const onStartLearning = vi.fn()
  render(<LearningReflections
    onDashboard={vi.fn()}
    onStartLearning={onStartLearning}
    canStartLearning={() => true}
    reflections={[]}
    practiceReviews={[]}
    metacognition={[saved]}
  />)

  expect(screen.getByRole('heading', { name: '学習記録' })).not.toBeNull()
  expect(screen.getByText('内側の要素から先に閉じる')).not.toBeNull()
  expect(screen.getByText(saved.note)).not.toBeNull()
  await user.click(screen.getByRole('button', { name: /この単元を復習する.*入れ子/ }))
  expect(onStartLearning).toHaveBeenCalledExactlyOnceWith('html-021')
})

it('previews replacement, retention and removal of the active preference before completion', async () => {
  const { user, onComplete } = renderForm(undefined, ['CSSの基本'])
  expect(screen.getByText('前回の希望「CSSの基本」')).toBeTruthy()
  await user.click(screen.getByRole('checkbox', { name: 'リスト' }))
  expect(screen.getByText(/今回選んだ単元に変更/)).toBeTruthy()
  await user.click(screen.getByRole('radio', { name: '前回の希望を残す' }))
  expect(screen.getByText('前回の希望をそのまま使います。')).toBeTruthy()
  await user.click(screen.getByRole('radio', { name: '前回の希望を取り消す' }))
  expect(screen.getByText('希望による優先を解除します。')).toBeTruthy()
  expect(onComplete).not.toHaveBeenCalled()
  await user.click(submit())
  expect(onComplete.mock.calls[0][1]).toEqual([])
})

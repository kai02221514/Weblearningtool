// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ChapterQuiz, type ChapterQuizDraft } from './ChapterQuiz'

afterEach(cleanup)

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))
const submit = () => screen.getByRole('button', { name: '結果を見る' }) as HTMLButtonElement

it('requires one answer per example and passes with two correct answers', () => {
  const onComplete = vi.fn()
  const review = vi.fn()
  render(<ChapterQuiz number={5} onComplete={onComplete} review={review} onDashboard={vi.fn()} />)
  const prompts = screen.getAllByRole('radiogroup')
  expect(prompts).toHaveLength(3)
  expect(screen.getAllByRole('radio')).toHaveLength(9)
  expect(screen.queryByText(/ドットは/)).toBeNull()
  choose('「新着図書」だけ')
  choose('100px')
  expect(submit().disabled).toBe(true)
  choose('margin の 8px')
  fireEvent.click(submit())
  expect(screen.getByRole('status').textContent).toContain('3問中2問正解。合格です。')
  expect(screen.getByText(/ドットは/)).toBeTruthy()
  expect(screen.getByText(/80 \+ 16 \+ 4/)).toBeTruthy()
  expect(screen.getByText(/文字と枠線の間は内側の余白/)).toBeTruthy()
  for (const link of screen.getAllByRole('button', { name: /復習する/ })) fireEvent.click(link)
  expect(review.mock.calls).toEqual([['select'], ['width'], ['space']])
  fireEvent.click(screen.getByRole('button', { name: '実践課題へ進む' }))
  expect(onComplete).toHaveBeenCalledOnce()
})

it('keeps graded answers on return from review and clears them on retry', () => {
  function CourseWithReview() {
    const [draft, setDraft] = useState<ChapterQuizDraft>()
    const [reviewing, setReviewing] = useState(false)
    return reviewing
      ? <button onClick={() => setReviewing(false)}>テストに戻る</button>
      : <ChapterQuiz number={5} draft={draft} onDraft={setDraft} review={() => setReviewing(true)}
        onComplete={vi.fn()} onDashboard={vi.fn()} />
  }
  render(<CourseWithReview />)
  choose('「休館日」だけ')
  choose('96px')
  choose('padding の 6px')
  fireEvent.click(submit())
  fireEvent.click(screen.getAllByRole('button', { name: /復習する/ })[0])
  fireEvent.click(screen.getByRole('button', { name: 'テストに戻る' }))
  expect(screen.getByRole('status').textContent).toContain('3問中1問正解')
  expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(3)
  expect(screen.queryByRole('button', { name: '実践課題へ進む' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'もう一度解く' }))
  expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0)
  expect(submit().disabled).toBe(true)
})

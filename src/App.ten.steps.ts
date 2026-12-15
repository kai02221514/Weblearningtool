import { expect } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { chapterQuestions } from './features/expanded/chapterQuestions'
import { chapterPractice } from './features/expanded/practice'
import { chapters } from './features/expanded/model'

export const visitOrder = [1, 2, 4, 7, 8, 3, 9, 10, 5, 6] as const

const solution = new Map<number, string>([
  [2, '<p>教室に集まります。</p>'], [3, '<li>本を返す</li>'],
  [4, 'id="task-text" name="task"'], [5, 'color: navy;'], [7, '#task-text'],
  [8, 'event.preventDefault();'], [9, 'get("task")'],
])

export async function submitQuiz(number: number, user: UserEvent, correctCount: number) {
  await screen.findByRole('navigation', { name: '教材の目次' })
  expect(document.querySelectorAll('[data-material-section]')).toHaveLength(chapters[number - 1].sections.length)
  fireEvent.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
  for (const [index, question] of chapterQuestions[number].entries()) {
    const group = within(screen.getByRole('radiogroup'))
    const choice = index < correctCount ? question.key : (question.key + 1) % question.answers.length
    await user.click(group.getAllByRole('radio')[choice])
    fireEvent.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
  }
}

export async function passQuiz(number: number, user: UserEvent) {
  await submitQuiz(number, user, chapterQuestions[number].length)
  expect(screen.getAllByRole('button', { name: /^復習する/ })).toHaveLength(3)
  fireEvent.click(screen.getByRole('button', { name: number === 1 ? /振り返りへ進む/ : /実践課題へ進む/ }))
}

export function completePractice(number: number) {
  if (number === 1) {
    expect(screen.getByRole('heading', { name: '学習の振り返り' })).toBeTruthy()
    expect(screen.queryByText('実践課題')).toBeNull()
    return
  }
  const exercise = chapterPractice(number)
  if (exercise) {
    const edited = exercise.initialCode.replace(exercise.editSteps[0].target, solution.get(number)!)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: edited } })
    fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
    fireEvent.click(screen.getByRole('button', { name: 'プレビューを実行' }))
    for (const box of screen.getAllByRole('checkbox', { name: /^プレビューを目視確認/ })) fireEvent.click(box)
    fireEvent.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
  } else {
    fireEvent.click(screen.getAllByRole('radio')[number === 6 ? 2 : 0])
    fireEvent.click(screen.getByRole('button', { name: '判定して実行する' }))
    fireEvent.click(screen.getByRole('button', { name: '振り返りへ進む' }))
  }
}

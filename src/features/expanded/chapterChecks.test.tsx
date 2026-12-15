// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createEmptyQuizAnswerState, gradeQuizUiAnswerState, setQuizQuestionAnswer } from '../quiz/quizUiModel'
import { chapterQuizzes } from './ChapterQuiz'
import { chapterQuestions } from './chapterQuestions'
import { Course } from './Course'
import { pages } from './model'
import { readingChecks } from './ReadingCheck'

// Answer text is independent of the authored key and the order of the choices.
const answers = [
  ['HTML', 'color', '項目が増え、入力した文字も欄に残る'],
  ['図書館だより', 'title', '</strong>'],
  ['二件', 'ol', '買い物だけ'],
  ['due', 'deadline', '「登録」だけ'],
  ['「新着図書」だけ', '100px', 'padding の 6px'],
  ['セミコロン（;）', '「戻る」と「次へ」の間', '上下の端に一つずつ'],
  ['見つからないので null', '数値の5', '未入力'],
  ['ボタンをクリックしたとき', '明日：散歩', '名前は「返却」で、完了している'],
  ['data.get("task")', '項目は増えない', '「<b>返却</b>」が記号ごと並ぶ'],
  ['予約／全3件', '返却', '予約、返却'],
]

const readingAnswers: Record<string, string> = {
  '1.5': 'JavaScript',
  '2.6': '用事の一覧',
  '3.5': '<li>切手を買う</li>',
  '4.5': 'due',
  '6.6': "'#new-task'",
  '7.5': "form.addEventListener('submit', confirmTask)",
  '8.4': '図書館 15時',
  '8.5': 'task.title',
}

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

it('covers every chapter and every embedded reading check', () => {
  expect(chapterQuizzes).toHaveLength(10)
  expect(answers).toHaveLength(10)
  expect(new Set(chapterQuizzes.map(quiz => quiz.id)).size).toBe(10)
  expect(new Set(chapterQuizzes.map(quiz => quiz.questionSetVersion)).size).toBe(10)
  expect(new Set(chapterQuizzes.flatMap(quiz => quiz.questions.map(q => q.questionId))).size).toBe(30)
  expect(Object.keys(readingChecks).sort()).toEqual(Object.keys(readingAnswers).sort())
})

it.each(answers.map((expected, index) => ({ number: index + 1, expected })))(
  'grades all 27 answer combinations for chapter $number and points back to its readings',
  ({ number, expected }) => {
    const quiz = chapterQuizzes[number - 1]
    expect(quiz.questions).toHaveLength(3)
    expect(quiz.maxScore).toBe(3)
    expect(quiz.passScore).toBe(2)
    const choices = quiz.questions.map((question, index) => {
      const item = chapterQuestions[number][index]
      const page = pages.find(p => p.id === item.review)
      expect(page?.reading, item.review).toBeDefined()
      expect(page?.chapter.number).toBe(number)
      expect(question.sourceReference).toBe('expanded.html#' + item.review)
      expect(question.type).toBe('single-choice')
      expect(question.explanation.trim()).not.toBe('')
      expect(question.correctAnswer).toBe(expected[index])
      expect(question.choices.map(choice => choice.label)).toEqual(item.answers)
      expect(item.answers.every(label => label.trim().length > 0)).toBe(true)
      expect(new Set(item.answers.map(label => label.trim())).size).toBe(3)
      expect(item.answers[item.key]).toBe(expected[index])
      return question.choices
    })
    for (const first of choices[0]) for (const second of choices[1]) for (const third of choices[2]) {
      const selected = [first, second, third]
      const state = selected.reduce((current, choice, i) =>
        setQuizQuestionAnswer(current, quiz.questions[i], choice.id), createEmptyQuizAnswerState(quiz))
      const correct = selected.map((choice, i) => choice.label === expected[i])
      const score = correct.filter(Boolean).length
      const result = gradeQuizUiAnswerState(quiz, state)
      expect(result.questionResults.map(row => row.isCorrect)).toEqual(correct)
      expect(result.score).toBe(score)
      expect(result.passed).toBe(score >= 2)
    }
  },
)

function openCourse(id: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#' + id)
  render(<Course />)
}

function reviewAndReturn(button: HTMLElement, id: string, review: string) {
  fireEvent.click(button)
  expect(location.hash).toBe('#' + review)
  fireEvent(window, new Event('hashchange'))
  expect(screen.getByRole('heading', { level: 2, name: pages.find(page => page.id === review)!.title })).toBeTruthy()
  fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /戻る/ }))
  expect(location.hash).toBe('#' + id)
  fireEvent(window, new Event('hashchange'))
}

it('keeps a passing attempt across the actual review and return links in the introductory chapter', () => {
  openCourse('quiz-1')
  const selected = ['HTML', 'color', '項目が増え、入力欄は空になる']
  for (const name of selected) fireEvent.click(screen.getByRole('radio', { name }))
  fireEvent.click(screen.getByRole('button', { name: '結果を見る' }))
  reviewAndReturn(screen.getAllByRole('button', { name: /復習する/ })[2], 'quiz-1', '1.4')
  expect(screen.getByRole('status').textContent).toContain('3問中2問正解。合格です。')
  for (const name of selected) expect(screen.getByRole('radio', { name, checked: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '実践課題へ進む' }))
  expect(location.hash).toBe('#practice-1')
})

it.each([[5, 6], [9, 10]])('keeps separate answers for chapters %i and %i that share a source node', (left, right) => {
  expect(chapterQuizzes[left - 1].nodeId).toBe(chapterQuizzes[right - 1].nodeId)
  const goToQuiz = (number: number) => {
    history.replaceState(null, '', '#quiz-' + number)
    fireEvent(window, new Event('hashchange'))
  }
  openCourse('quiz-' + left)
  const earlier = answers[left - 1][0]
  const later = answers[right - 1][1]
  fireEvent.click(screen.getByRole('radio', { name: earlier }))
  goToQuiz(right)
  expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: later }))
  goToQuiz(left)
  expect(screen.getByRole('radio', { checked: true, name: earlier })).toBeTruthy()
  goToQuiz(right)
  expect(screen.getByRole('radio', { checked: true, name: later })).toBeTruthy()
})

it.each(Object.entries(readingAnswers))('restores the answer in %s and accepts a correction after review', (id, answer) => {
  openCourse(id)
  const item = readingChecks[id]
  const submit = () => screen.getByRole('button', { name: '答え合わせ' }) as HTMLButtonElement
  const status = () => screen.getByRole('status').textContent
  expect(submit().disabled).toBe(true)
  expect(screen.getByText('ヒントを読む').closest('details')?.open).toBe(false)
  const choices = screen.getAllByRole('radio')
  expect(choices).toHaveLength(3)
  const right = screen.getByRole('radio', { name: answer })
  const wrong = choices.filter(choice => choice !== right)
  fireEvent.click(wrong[0])
  fireEvent.click(submit())
  expect(status()).toContain('もう一度考えましょう。')
  const [firstWrong, secondWrong] = wrong.map(choice => choices.indexOf(choice))
  reviewAndReturn(screen.getByRole('button', { name: /復習する/ }), id, item.review)
  const restored = screen.getAllByRole('radio')
  expect(restored[firstWrong]).toBe(screen.getByRole('radio', { checked: true }))
  expect(status()).toContain('もう一度考えましょう。')
  fireEvent.click(restored[secondWrong])
  expect(status()).toBe('')
  fireEvent.click(submit())
  expect(status()).toContain('もう一度考えましょう。')
  fireEvent.click(screen.getByRole('radio', { name: answer }))
  fireEvent.click(submit())
  expect(status()).toContain('正解です。')
  expect(screen.queryByRole('button', { name: /復習する/ })).toBeNull()
})

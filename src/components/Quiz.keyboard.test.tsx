// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { LearningFlowProgress } from './LearningFlowProgress'
import { LearningReview } from './LearningReview'
import { Quiz } from './Quiz'

afterEach(cleanup)

function renderQuiz(nodeId = 'html-000') {
  const onAttemptFinalized = vi.fn()
  const onDashboard = vi.fn()
  const onComplete = vi.fn()
  render(
    <Quiz
      nodeId={nodeId}
      nodeName="HTML"
      onComplete={onComplete}
      onDashboard={onDashboard}
      onReturnToLearning={vi.fn()}
      onAttemptFinalized={onAttemptFinalized}
      attemptHistory={[]}
    />,
  )
  return { onAttemptFinalized, onDashboard, onComplete, user: userEvent.setup() }
}

it('focuses the quiz heading on entry and keeps the first action in the tab order', async () => {
  const { user } = renderQuiz()
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '確認テスト: HTML' }))
  await user.tab()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ダッシュボード' }))
})

it('preserves native Tab and Enter activation on quiz navigation buttons', async () => {
  const { onAttemptFinalized, onDashboard, user } = renderQuiz()

  const selectFirstChoice = () => user.click(screen.getAllByRole('radio')[0])
  const next = () => screen.getByRole('button', { name: '次の問題' })

  await selectFirstChoice()
  next().focus()
  expect(fireEvent.keyDown(next(), { key: 'Enter' })).toBe(true)
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(screen.getByText('問題 2 / 3')).toBeTruthy()

  await selectFirstChoice()
  next().focus()
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '前の問題' }))
  await user.keyboard('{Enter}')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()

  await user.click(next())
  next().focus()
  await user.keyboard('{Enter}')
  expect(screen.getByText('問題 3 / 3')).toBeTruthy()
  await selectFirstChoice()
  screen.getByRole('button', { name: '結果を見る' }).focus()
  await user.keyboard('{Enter}')
  expect(onAttemptFinalized).toHaveBeenCalledTimes(1)

  screen.getByRole('button', { name: 'ダッシュボード' }).focus()
  await user.keyboard('{Enter}')
  expect(onDashboard).toHaveBeenCalledTimes(1)
})

it('accepts shortcuts immediately on entry, scopes them to the quiz and preserves modified keys', async () => {
  const { user } = renderQuiz()
  await user.keyboard('1')
  expect(screen.getByRole('button', { name: '次の問題' }).hasAttribute('disabled')).toBe(false)
  expect(document.activeElement).toBe(screen.getAllByRole('radio')[0])

  screen.getByRole('region', { name: '文書の構造や意味を表すのはどれですか。' }).focus()
  await user.keyboard('1{ArrowDown}')
  expect(screen.getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true')
  await user.keyboard('{Control>}{Enter}{/Control}{Shift>}{Enter}{/Shift}')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()

  await user.keyboard('{ArrowRight}')
  expect(screen.getByText('問題 2 / 3')).toBeTruthy()
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  await user.keyboard('{Enter}')
  expect(screen.getByText('問題 2 / 3')).toBeTruthy()
})

it('keeps code input editing and submits only on an unmodified, non-composing Enter', async () => {
  const { onAttemptFinalized, user } = renderQuiz('html-010')
  for (let question = 0; question < 2; question += 1) {
    await user.click(screen.getAllByRole('radio')[0])
    await user.click(screen.getByRole('button', { name: '次の問題' }))
  }

  const answer = screen.getByRole('textbox')
  expect(document.activeElement).toBe(answer)
  await user.type(answer, 'boy')
  await user.keyboard('{ArrowLeft}d')
  expect((answer as HTMLInputElement).value).toBe('body')
  expect(fireEvent.keyDown(answer, { key: 'Enter', isComposing: true })).toBe(true)
  expect(fireEvent.keyDown(answer, { key: 'Enter', keyCode: 229 })).toBe(true)
  await user.keyboard('{Meta>}{Enter}{/Meta}')
  expect(onAttemptFinalized).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onAttemptFinalized).toHaveBeenCalledTimes(1)
})

it('allows a complete introductory quiz by number, arrows and Enter without a mouse or Tab', async () => {
  const { onComplete, onAttemptFinalized, user } = renderQuiz('html-800')
  const guide = () => document.getElementById('quiz-shortcuts')?.textContent
  expect(guide()).toContain('1〜3')
  expect(guide()).toContain('次の問題へ')
  await user.keyboard('{Enter}{ArrowRight}4')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  await user.keyboard('2{ArrowRight}{ArrowDown}{ArrowLeft}')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  expect(screen.getByRole('radio', { checked: true })).toBe(screen.getAllByRole('radio')[1])
  await user.keyboard('{Enter}')
  expect(screen.getByRole('radio', { checked: true })).toBe(screen.getAllByRole('radio')[0])
  await user.keyboard('{Enter}{ArrowUp}{ArrowRight}')
  expect(guide()).toContain('採点する')
  expect(screen.getByText('問題 3 / 3')).toBeTruthy()
  expect(onAttemptFinalized).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onAttemptFinalized).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ score: 3, passed: true }))
  expect(screen.getByText('合格おめでとうございます！')).toBe(document.activeElement)
  fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true })
  await user.keyboard('{Shift>}{Enter}{/Shift}')
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(100)
})

it('ignores shortcuts under a review or login dialog, during IME composition or on held keys', async () => {
  const { user } = renderQuiz('html-800')
  const heading = screen.getByRole('heading', { name: '確認テスト: HTML' })
  const dialog = render(<dialog open>教材</dialog>)
  await user.keyboard('1{ArrowDown}')
  dialog.rerender(<div role="dialog">教材</div>)
  await user.keyboard('3')
  dialog.rerender(<div role="alertdialog">再認証</div>)
  await user.keyboard('2')
  dialog.unmount()
  fireEvent.keyDown(heading, { key: '1', repeat: true })
  fireEvent.keyDown(heading, { key: 'ArrowDown', keyCode: 229 })
  fireEvent.keyDown(heading, { key: '2', isComposing: true })
  await user.keyboard('{Control>}1{/Control}{Alt>}2{/Alt}')
  expect(screen.queryByRole('radio', { checked: true })).toBeNull()
})

it('returns to question one on a deliberate Enter after failure without adding a second attempt', async () => {
  const { user, onAttemptFinalized, onComplete } = renderQuiz('html-800')
  await user.keyboard('1{Enter}2{Enter}1{Enter}')
  expect(screen.getByText('もう少し復習が必要です')).toBe(document.activeElement)
  await user.keyboard('{Enter}2')
  expect(screen.getByText('問題 1 / 3')).toBeTruthy()
  expect(screen.getByRole('radio', { checked: true })).toBe(screen.getAllByRole('radio')[1])
  expect(onAttemptFinalized).toHaveBeenCalledTimes(1)
  expect(onComplete).not.toHaveBeenCalled()
})

it('advances and submits once with Enter on a selected radio option', async () => {
  const { onAttemptFinalized, user } = renderQuiz()
  const question = () => screen.getByRole('region', { name: /[？。]$/ })

  for (let number = 1; number <= 3; number += 1) {
    expect(screen.getByText(`問題 ${number} / 3`)).toBeTruthy()
    question().focus()
    await user.tab()
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[0])
    await user.keyboard('[Space]')
    const selected = screen.getByRole('radio', { checked: true })
    expect(selected).toBe(screen.getAllByRole('radio')[0])
    expect(document.activeElement).toBe(selected)

    await user.keyboard('{Shift>}{Enter}{/Shift}')
    fireEvent.keyDown(selected, { key: 'Enter', isComposing: true })
    expect(screen.getByText(`問題 ${number} / 3`)).toBeTruthy()
    await user.keyboard('{Enter}')
  }

  expect(screen.getByText(/^正答率:/)).toBeTruthy()
  expect(onAttemptFinalized).toHaveBeenCalledTimes(1)
})

it('keeps the head and body example indented while answering, after grading and when reviewing', async () => {
  const { onAttemptFinalized, user } = renderQuiz('html-810')
  const example = '<head>\n  <title>用事メモ</title>\n</head>\n<body>\n  <h1>日曜日</h1>\n  <p>本を返す</p>\n</body>'
  const sources = (container: HTMLElement) => [...container.querySelectorAll('pre > code')].map(code => code.textContent)
  await user.keyboard('3{Enter}')
  expect(sources(screen.getByRole('region'))).toEqual([example])
  await user.keyboard('2{Enter}')
  const choice = screen.getByRole('radio', { name: '1. <p><strong>本</strong>を返す</p>' })
  expect(choice.closest('label')?.querySelector('code')?.textContent).toBe('<p><strong>本</strong>を返す</p>')
  await user.keyboard('1{Enter}')
  expect(sources(document.body)).toContain(example)
  const [attempt] = onAttemptFinalized.mock.calls[0]
  expect(attempt.score).toBe(3)

  cleanup()
  render(
    <LearningReview nodeId="html-810" nodeName="HTML" attempts={[attempt]} locked={false}>
      <LearningFlowProgress currentStep="practice" nodeId="html-810" />
    </LearningReview>,
  )
  await user.click(screen.getByRole('button', { name: '確認テストを見返す' }))
  expect(sources(screen.getByRole('dialog'))).toContain(example)
})

it.each([
  ['html-840', '1{Enter}', '<ul>\n  <li>読む</li>\n</ul>'],
  ['css-811', '3{Enter}', 'color: navy□\npadding: 0.5rem;'],
  ['js-830', '2{Enter}1{Enter}', 'const text = "<b>見本</b>";\nconst item = document.createElement("li");\n□\nlist.append(item);'],
])('displays %s source lines as literal code', async (nodeId, keys, source) => {
  const { user } = renderQuiz(nodeId)
  await user.keyboard(keys)
  const example = screen.getByRole('region').querySelector('pre > code')
  expect(example?.textContent).toBe(source)
  expect(example?.childElementCount).toBe(0)
})

it('keeps multiline choices intact for both the submitted and correct answer', async () => {
  const { user } = renderQuiz('html-010')
  const correct = '<!DOCTYPE html>\n<html>\n  <head></head>\n  <body></body>\n</html>'
  const submitted = '<!DOCTYPE html>\n<html>\n  <body></body>\n  <head></head>\n</html>'
  await user.keyboard('1{Enter}')
  const choices = screen.getAllByRole('radio')
  expect(choices[0].closest('label')?.querySelector('code')?.textContent).toBe(correct)
  expect(choices[1].closest('label')?.querySelector('code')?.textContent).toBe(submitted)
  await user.keyboard('2{Enter}')
  expect(screen.getByRole('region').querySelector('pre > code')?.textContent).toMatch(/^<!DOCTYPE html>[\s\S]*<\/html>$/)
  await user.keyboard('body{Enter}')
  expect(screen.getAllByText(/あなたの回答/)[1].querySelector('code')?.textContent).toBe(submitted)
  expect(screen.getAllByText(/正答:/)[1].querySelector('code')?.textContent).toBe(correct)
})

it('supports quiz keys after focus leaves the card without capturing input or overlay keys', async () => {
  const { user, onComplete, onAttemptFinalized } = renderQuiz('html-800')
  await user.click(document.body)
  expect(document.activeElement).toBe(document.body)
  fireEvent.keyDown(document.body, { key: '1', isComposing: true })
  fireEvent.keyDown(document.body, { key: '1', repeat: true })
  const modal = render(<div role="dialog">教材</div>)
  await user.keyboard('1')
  modal.unmount()
  const other = render(<textarea aria-label="メモ" />)
  const note = screen.getByRole('textbox', { name: 'メモ' })
  await user.type(note, '1{Enter}')
  expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  other.unmount()

  await user.keyboard('2')
  await user.click(document.body)
  await user.keyboard('{ArrowRight}1{Enter}3')
  await user.click(document.body)
  await user.keyboard('{Enter}')
  expect(onAttemptFinalized).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ score: 3, passed: true }))
  await user.click(document.body)
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith(100)
})

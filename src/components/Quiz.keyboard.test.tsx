// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Quiz } from './Quiz'

afterEach(cleanup)

function renderQuiz(nodeId = 'html-000') {
  const onAttemptFinalized = vi.fn()
  const onDashboard = vi.fn()
  render(
    <Quiz
      nodeId={nodeId}
      nodeName="HTML"
      onComplete={vi.fn()}
      onDashboard={onDashboard}
      onReturnToLearning={vi.fn()}
      onAttemptFinalized={onAttemptFinalized}
      attemptHistory={[]}
    />,
  )
  return { onAttemptFinalized, onDashboard, user: userEvent.setup() }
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

it('handles question shortcuts inside the question and preserves modified keys', async () => {
  const { user } = renderQuiz()
  await user.keyboard('1')
  expect(screen.getByRole('button', { name: '次の問題' }).hasAttribute('disabled')).toBe(true)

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

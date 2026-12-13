// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { getExperimentPracticeChallenge } from '../features/practice/experimentPracticeChallenges'
import { ExperimentPractice } from './ExperimentPractice'
import { PracticeChallenge } from './PracticeChallenge'

afterEach(cleanup)

function setupExperiment(navigationPending = false) {
  const challenge = getExperimentPracticeChallenge('html-840')!
  const onComplete = vi.fn()
  const onPracticeCheck = vi.fn()
  render(<ExperimentPractice challenge={challenge} onComplete={onComplete} onPracticeCheck={onPracticeCheck}
    onDashboard={vi.fn()} onStartLearning={vi.fn()} onDraftChange={vi.fn()} onErrorCheck={vi.fn()}
    canStartLearning={() => true} navigationPending={navigationPending} />)
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
  const solved = challenge.initialCode.replace('<!-- liを1つ追加する -->', '<li>課題を試す</li>')
  return { onComplete, onPracticeCheck, editor, solved, user: userEvent.setup() }
}

it('keeps the edited source, preview and visual confirmation when changing text size', async () => {
  const { editor, solved, onPracticeCheck, user } = setupExperiment()
  fireEvent.change(editor, { target: { value: solved } })
  editor.setSelectionRange(10, 14)
  await user.click(screen.getByRole('button', { name: '条件を確認' }))
  await user.click(screen.getByRole('button', { name: 'プレビューを実行' }))
  const frame = screen.getByTitle('実践課題のプレビュー')
  await user.click(screen.getByRole('checkbox'))
  const size = screen.getByRole<HTMLSelectElement>('combobox', { name: '文字サイズ' })
  expect(size.value).toBe('standard')
  for (const value of ['large', 'small', 'standard']) {
    await user.selectOptions(size, value)
    expect(screen.getByRole('main').dataset.textSize).toBe(value)
    expect(screen.getByRole('textbox')).toBe(editor)
    expect([editor.value, editor.selectionStart, editor.selectionEnd]).toEqual([solved, 10, 14])
    expect(screen.getByTitle('実践課題のプレビュー')).toBe(frame)
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true)
  }
  expect(onPracticeCheck).toHaveBeenCalledOnce()
})

it('suspends practice shortcuts in key help and restores them after Escape', async ({ onTestFinished }) => {
  // jsdom does not implement the top-layer selectors used by the placement engine.
  const matches = Element.prototype.matches
  const matcher = vi.spyOn(Element.prototype, 'matches').mockImplementation(function (selector) {
    return selector === ':popover-open' || selector === ':modal' ? false : matches.call(this, selector)
  })
  onTestFinished(() => matcher.mockRestore())
  const { user, editor, onPracticeCheck, onComplete } = setupExperiment()
  const trigger = screen.getByRole('button', { name: 'キー操作' })
  await user.click(trigger)
  const help = screen.getByRole('dialog', { name: '実践課題のキー操作' })
  expect(help.textContent).toContain('条件を確認')
  expect(help.textContent).toContain('プレビューを実行')
  await user.keyboard('123{Control>}{Enter}{Shift>}{Enter}{/Shift}{/Control}')
  expect(help.contains(document.activeElement)).toBe(true)
  expect(onPracticeCheck).not.toHaveBeenCalled()
  expect(screen.queryByTitle('実践課題のプレビュー')).toBeNull()
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  await waitFor(() => expect(document.activeElement).toBe(trigger))
  await user.keyboard('1')
  expect(document.activeElement).toBe(editor)
})

it('checks, previews, confirms and finishes an experiment exercise without a pointer or a second check', async () => {
  const { onComplete, onPracticeCheck, editor, solved, user } = setupExperiment()
  await user.keyboard('1')
  expect(document.activeElement).toBe(editor)
  fireEvent.change(editor, { target: { value: solved } })
  editor.setSelectionRange(10, 14)
  await user.keyboard('{Control>}{Enter}{/Control}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'コードのチェック' }))
  expect(onPracticeCheck).toHaveBeenCalledOnce()
  await user.keyboard('3')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '完了条件' }))
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Meta>}{Shift>}{Enter}{/Shift}{/Meta}')
  const heading = screen.getByRole('heading', { name: 'プレビュー' })
  expect(document.activeElement).toBe(heading)
  const frame = screen.getByTitle('実践課題のプレビュー')
  await user.keyboard('1')
  expect([editor.value, editor.selectionStart, editor.selectionEnd]).toEqual([solved, 10, 14])
  await user.tab({ shift: true })
  await user.keyboard('2')
  expect(document.activeElement).toBe(heading)
  expect(screen.getByTitle('実践課題のプレビュー')).toBe(frame)
  await user.keyboard('3')
  for (const box of screen.getAllByRole<HTMLInputElement>('checkbox')) {
    expect(document.activeElement).toBe(box)
    expect(box.checked).toBe(false)
    await user.keyboard('23')
    expect(document.activeElement).toBe(box)
    await user.keyboard(' ')
    await user.tab()
  }
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledOnce()
  expect(onPracticeCheck).toHaveBeenCalledOnce()
})

it('keeps code, ordinary keys, composition, modified keys and modal interaction separate from practice shortcuts', async () => {
  const { user, editor, onPracticeCheck } = setupExperiment()
  await user.keyboard('1')
  editor.setSelectionRange(0, editor.value.length)
  await user.keyboard('123{Enter}{ArrowLeft}')
  expect(editor.value).toBe('123\n')
  expect(editor.selectionStart).toBe(3)
  for (const modifier of [
    { repeat: true }, { isComposing: true }, { keyCode: 229 }, { altKey: true }, { metaKey: true },
  ]) {
    expect(fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true, ...modifier })).toBe(true)
  }
  for (const role of ['dialog', 'alertdialog']) {
    const modal = document.createElement('div')
    modal.setAttribute('role', role)
    document.body.append(modal)
    try {
      expect(fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })).toBe(true)
      expect(fireEvent.keyDown(document.body, { key: '2' })).toBe(true)
    } finally {
      modal.remove()
    }
  }
  expect(document.activeElement).toBe(editor)
  expect(onPracticeCheck).not.toHaveBeenCalled()
})

it('does not start a check or preview while opening another exercise', () => {
  const { editor, onPracticeCheck } = setupExperiment(true)
  fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })
  fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true, shiftKey: true })
  expect(onPracticeCheck).not.toHaveBeenCalled()
  expect(screen.queryByTitle('実践課題のプレビュー')).toBeNull()
})

it('keeps the standard exercise keyboard check and respects its pending save', async () => {
  const onRecordReview = vi.fn(() => new Promise<void>(() => {}))
  render(<PracticeChallenge nodeId="html-010" onComplete={vi.fn()} onDashboard={vi.fn()} onRecordReview={onRecordReview} persistReview />)
  const user = userEvent.setup()
  await user.keyboard('1{Meta>}{Enter}{/Meta}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'コードのチェック' }))
  await user.keyboard('{Control>}{Enter}{/Control}2')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'プレビュー' }))
  expect(onRecordReview).toHaveBeenCalledOnce()
})

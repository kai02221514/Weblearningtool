// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PracticeChallenge } from './PracticeChallenge'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'

afterEach(cleanup)

it('reports CSS detection and correction from the practice confirmation button', () => {
  const onErrorCheck = vi.fn()
  render(<PracticeChallenge nodeId="css-011" onComplete={() => {}} onDashboard={() => {}} onErrorCheck={onErrorCheck} />)
  const editor = screen.getByPlaceholderText('HTMLコードをここに入力...') as HTMLTextAreaElement
  const code = editor.value.replace('color = blue', 'color: blue')
  const check = screen.getByRole('button', { name: '条件を確認' })
  fireEvent.change(editor, { target: { value: code } })
  fireEvent.click(check)
  expect(onErrorCheck).toHaveBeenLastCalledWith(CSS_MISSING_SEMICOLON_ERROR_ID, 'detected')

  fireEvent.change(editor, { target: { value: code.replace('color: blue', 'color: blue;') } })
  fireEvent.click(check)
  expect(onErrorCheck).toHaveBeenLastCalledWith(CSS_MISSING_SEMICOLON_ERROR_ID, 'corrected')
})

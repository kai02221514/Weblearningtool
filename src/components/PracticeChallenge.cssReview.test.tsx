// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PracticeChallenge } from './PracticeChallenge'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'

afterEach(cleanup)

const cssSeparatorHint = '次のCSS宣言の前に区切りの `;` が必要です。'
const imageAltHint = /画像タグ（img）には、アクセシビリティのためalt属性/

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

it.each([
  ['same line', 'color: blue font-size: 20px;'],
  ['separate lines', 'color: blue\n      font-size: 20px;'],
])('shows and records the same CSS error as the recommendation check on %s', async (_, declarations) => {
  const onErrorCheck = vi.fn()
  const onRecordReview = vi.fn().mockResolvedValue(undefined)
  render(
    <PracticeChallenge
      nodeId="css-011"
      onComplete={() => {}}
      onDashboard={() => {}}
      onErrorCheck={onErrorCheck}
      onRecordReview={onRecordReview}
    />,
  )
  const editor = screen.getByPlaceholderText('HTMLコードをここに入力...') as HTMLTextAreaElement
  const code = editor.value.replace(/color = blue;?\s+font-size: 20px;?/, declarations)
  const check = screen.getByRole('button', { name: '条件を確認' })
  const confirm = async (value: string) => {
    fireEvent.change(editor, { target: { value } })
    fireEvent.click(check)
    await waitFor(() => expect(screen.queryByText('チェック結果を保存しています…')).toBeNull())
  }

  await confirm(code)
  expect(onErrorCheck).toHaveBeenNthCalledWith(1, CSS_MISSING_SEMICOLON_ERROR_ID, 'detected')
  expect(onRecordReview).toHaveBeenNthCalledWith(1, [CSS_MISSING_SEMICOLON_ERROR_ID])

  expect(screen.getAllByText(cssSeparatorHint)).toHaveLength(1)

  const imageWithoutAlt = '  <img src="example.png">\n</body>'
  await confirm(code.replace('</body>', imageWithoutAlt))
  expect(onErrorCheck).toHaveBeenNthCalledWith(2, CSS_MISSING_SEMICOLON_ERROR_ID, 'detected')
  expect(onRecordReview).toHaveBeenNthCalledWith(2, expect.arrayContaining([
    CSS_MISSING_SEMICOLON_ERROR_ID,
    'E_HTML_MISSING_REQUIRED_ATTR',
  ]))
  expect(onRecordReview.mock.calls[1][0]).toHaveLength(2)
  expect(screen.getAllByText(cssSeparatorHint)).toHaveLength(1)
  expect(screen.getByText(imageAltHint)).toBeTruthy()

  await confirm(code.replace('color: blue', 'color: blue;').replace('</body>', imageWithoutAlt))
  expect(onErrorCheck).toHaveBeenNthCalledWith(3, CSS_MISSING_SEMICOLON_ERROR_ID, 'corrected')
  expect(onRecordReview).toHaveBeenNthCalledWith(3, ['E_HTML_MISSING_REQUIRED_ATTR'])
  expect(screen.queryByText(cssSeparatorHint)).toBeNull()
  expect(screen.getByText(imageAltHint)).toBeTruthy()

  await confirm(code.replace(declarations, 'color: red font-size: 20px;'))
  expect(onErrorCheck).toHaveBeenNthCalledWith(4, CSS_MISSING_SEMICOLON_ERROR_ID, 'indeterminate')
  expect(onRecordReview).toHaveBeenNthCalledWith(4, [])
  expect(screen.queryByText(cssSeparatorHint)).toBeNull()

  await confirm(code.replace(declarations, 'color: blue;\n      font-size: 20px'))
  expect(onErrorCheck).toHaveBeenNthCalledWith(5, CSS_MISSING_SEMICOLON_ERROR_ID, 'corrected')
  expect(onRecordReview).toHaveBeenNthCalledWith(5, [])
  expect(screen.queryByText(cssSeparatorHint)).toBeNull()
})

it('allows retrying a failed CSS review save without a recommendation callback', async () => {
  const onRecordReview = vi.fn()
    .mockRejectedValueOnce(new Error('Synthetic save failure'))
    .mockResolvedValueOnce(undefined)
  render(
    <PracticeChallenge
      nodeId="css-011"
      onComplete={() => {}}
      onDashboard={() => {}}
      onRecordReview={onRecordReview}
    />,
  )
  const editor = screen.getByPlaceholderText('HTMLコードをここに入力...') as HTMLTextAreaElement
  const code = editor.value.replace(/color = blue\s+font-size: 20px/, 'color: blue font-size: 20px;')
  fireEvent.change(editor, { target: { value: code } })
  const check = screen.getByRole('button', { name: '条件を確認' })
  fireEvent.click(check)
  expect((await screen.findByRole('alert')).textContent).toContain('チェック結果を保存できませんでした')
  expect(onRecordReview).toHaveBeenNthCalledWith(1, [CSS_MISSING_SEMICOLON_ERROR_ID])
  expect(screen.getAllByText(cssSeparatorHint)).toHaveLength(1)

  fireEvent.click(check)
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  expect(onRecordReview).toHaveBeenNthCalledWith(2, [CSS_MISSING_SEMICOLON_ERROR_ID])
})

it('shows the assignment hint without recording a declaration-separator error', async () => {
  const onErrorCheck = vi.fn()
  const onRecordReview = vi.fn().mockResolvedValue(undefined)
  const draftCode = '<!DOCTYPE html><html><head><style>p { color = blue; font-size: 20px; }</style></head><body><p>Example</p></body></html>'
  render(
    <PracticeChallenge
      nodeId="css-011"
      draftCode={draftCode}
      onComplete={() => {}}
      onDashboard={() => {}}
      onErrorCheck={onErrorCheck}
      onRecordReview={onRecordReview}
    />,
  )

  expect(screen.getByText(/CSSのプロパティと値は/)).toBeTruthy()
  expect(screen.queryByText(cssSeparatorHint)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
  await waitFor(() => expect(screen.queryByText('チェック結果を保存しています…')).toBeNull())

  expect(onRecordReview).toHaveBeenCalledWith([])
  expect(onErrorCheck).toHaveBeenCalledWith(CSS_MISSING_SEMICOLON_ERROR_ID, 'indeterminate')
})

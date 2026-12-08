// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PracticeChallenge } from './PracticeChallenge'

afterEach(cleanup)

it.each([
  ['p { color: blue; font-size: 19px; }', true, false, false],
  ['p { color: red; font-size: 20px; }', false, true, false],
  ['p { color: blue; } p { font-size: 20px; }', true, true, false],
  ['p { color: blue; font-size: 20px; }', true, true, true],
] as const)('shows individual CSS conditions and enforces preview confirmation for %s', (css, color, size, sameRule) => {
  const onComplete = vi.fn()
  render(
    <PracticeChallenge
      nodeId="css-011"
      draftCode={`<!DOCTYPE html><html><head><style>${css}</style></head><body><p>Example</p></body></html>`}
      onComplete={onComplete}
      onDashboard={vi.fn()}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))

  const status = (label: string, passed: boolean) => {
    const item = screen.getAllByRole('listitem').find(candidate => candidate.textContent?.startsWith(label))
    expect(item).toBeDefined()
    expect(within(item!).getByText(passed ? '（確認済み）' : '（未達成）')).toBeTruthy()
  }
  status('color: blue; がある', color)
  status('font-size: 20px; がある', size)
  status('色とサイズの両方を同じpルール内で指定する', sameRule)

  const preview = screen.getByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
  const complete = screen.getByRole<HTMLButtonElement>('button', { name: /実践課題を完了して振り返りへ/ })
  expect(complete.disabled).toBe(true)
  expect(preview.disabled).toBe(!sameRule)

  if (sameRule) {
    fireEvent.click(preview)
    expect(complete.disabled).toBe(false)
    fireEvent.click(complete)
    expect(onComplete).toHaveBeenCalledTimes(1)
  }
})

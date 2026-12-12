// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LearningModule } from './LearningModule'

afterEach(cleanup)

it('opens experiment material in readable text view with in-page links and a real CSS preview', () => {
  render(<LearningModule currentNodeId="css-811" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  expect(screen.getByRole('tab', { name: 'テキスト形式' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText(/コードと「表示・動作」の枠を見比べてみましょう/)).toBeTruthy()
  expect(screen.getByRole('heading', { name: '今回学ぶこと' })).toBeTruthy()
  const contents = screen.getByRole('navigation', { name: '教材の目次' })
  const anchor = contents.querySelector('a')!
  expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(4)
  expect(document.getElementById(anchor.hash.slice(1))?.querySelector('h2')?.textContent).toBe(anchor.textContent)
  const frame = screen.getByTitle('二つの項目のうち一つに指定する のプレビュー')
  expect(frame.getAttribute('sandbox')).toBe('')
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
  const doc = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(doc.querySelector('.task')).not.toBeNull()
  expect(doc.querySelector('style')?.textContent).toContain('.task')
  expect(doc.querySelector('meta[http-equiv]')?.getAttribute('content')).toContain("form-action 'none'")
})

it('isolates the interactive lesson and provides a fresh preview when it is reset', () => {
  render(<LearningModule currentNodeId="js-820" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const title = '来館時刻の確認でイベントを見分ける のプレビュー'
  const original = screen.getByTitle(title)
  expect(original.getAttribute('sandbox')).toBe('allow-scripts allow-forms')
  expect(original.getAttribute('srcdoc')).toContain('addEventListener')
  fireEvent.click(screen.getByRole('button', { name: 'リセット' }))
  expect(screen.getByTitle(title)).not.toBe(original)
  expect(screen.getByTitle(title).getAttribute('srcdoc')).toBe(original.getAttribute('srcdoc'))
})

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { LearningModule } from './LearningModule'

afterEach(cleanup)

function renderLesson() {
  const onComplete = vi.fn()
  render(<LearningModule currentNodeId="html-810" currentNodeName="" onComplete={onComplete} onDashboard={vi.fn()} />)
  const slides = screen.getByRole('tab', { name: 'スライド形式' })
  const text = screen.getByRole('tab', { name: 'テキスト形式' })
  return { user: userEvent.setup(), slides, text, onComplete }
}

it('accepts shortcuts immediately after choosing slides or clicking either page button', async () => {
  const { user, slides, onComplete } = renderLesson()
  await user.click(slides)
  expect(document.activeElement).toBe(screen.getByRole('tabpanel'))
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByText('1 / 6')).toBeTruthy()
  await user.keyboard('{ArrowRight}{Enter}')
  expect(screen.getByText('3 / 6')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '前へ' }))
  await user.keyboard('{Enter}')
  expect(screen.getByText('3 / 6')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '次へ' }))
  await user.keyboard('{ArrowLeft}')
  expect(screen.getByText('3 / 6')).toBeTruthy()

  await user.keyboard('{Enter}{Enter}{Enter}{ArrowRight}')
  expect(screen.getByText('6 / 6')).toBeTruthy()
  const panel = screen.getByRole('tabpanel')
  for (const modifier of [
    { repeat: true }, { isComposing: true }, { keyCode: 229 },
    { altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
  ]) {
    expect(fireEvent.keyDown(panel, { key: 'Enter', ...modifier })).toBe(true)
  }
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledTimes(1)
})

it('preserves keyboard navigation on tabs and buttons, and enters the slide panel on explicit activation', async () => {
  const { user, text, slides, onComplete } = renderLesson()
  text.focus()
  await user.keyboard('{ArrowLeft}')
  await waitFor(() => expect(document.activeElement).toBe(slides))
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('tabpanel'))
  expect(screen.getByText('1 / 6')).toBeTruthy()
  await user.keyboard('{Enter}{Enter}')
  await user.tab()
  const previous = screen.getByRole('button', { name: '前へ' })
  expect(document.activeElement).toBe(previous)
  await user.keyboard('{Enter}')
  expect(screen.getByText('2 / 6')).toBeTruthy()
  expect(document.activeElement).toBe(previous)
  await user.tab({ shift: true })
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(slides)
  await user.keyboard('{ArrowRight}')
  await waitFor(() => expect(document.activeElement).toBe(text))
  await user.tab()
  await user.keyboard('{ArrowRight}{Enter}')
  expect(screen.getByRole('navigation', { name: '教材の目次' })).toBeTruthy()
  await user.click(slides)
  expect(screen.getByText('2 / 6')).toBeTruthy()
  expect(onComplete).not.toHaveBeenCalled()
})

it('respects keys already handled by the page and keeps code blocks scrollable', async () => {
  const { user, slides } = renderLesson()
  await user.click(slides)
  const panel = screen.getByRole('tabpanel')
  panel.addEventListener('keydown', event => event.preventDefault(), { once: true })
  await user.keyboard('{ArrowRight}')
  const code = screen.getByLabelText('HTML のコード')
  code.focus()
  expect(fireEvent.keyDown(code, { key: 'ArrowRight' })).toBe(true)
  expect(fireEvent.keyDown(code, { key: 'Enter' })).toBe(true)
  expect(screen.getByText('1 / 6')).toBeTruthy()
})

it('brings page controls back into view after reading down a long slide', async () => {
  const { user, slides } = renderLesson()
  await user.click(slides)
  const controls = screen.getByText('教材のページ').parentElement!
  controls.scrollIntoView = vi.fn()
  vi.spyOn(controls, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, -500))
  await user.keyboard('{ArrowRight}')
  expect(controls.scrollIntoView).toHaveBeenCalledTimes(1)
  await user.keyboard('{ArrowRight}')
  expect(controls.scrollIntoView).toHaveBeenCalledTimes(1)
})

it('switches formats with numbers and moves through the text headings without a mouse', async () => {
  const { user, text, slides, onComplete } = renderLesson()
  await user.keyboard('1{ArrowRight}')
  expect(slides.getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('2 / 6')).toBeTruthy()
  await user.keyboard('2')
  expect(text.getAttribute('aria-selected')).toBe('true')
  const headings = screen.getByRole('tabpanel').querySelectorAll('[data-material-section] > h2')
  await user.keyboard('{Enter}{ArrowRight}')
  expect(document.activeElement).toBe(headings[1])
  await user.keyboard('{ArrowLeft}')
  expect(document.activeElement).toBe(headings[0])
  for (let i = 1; i < headings.length; i++) await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(headings[headings.length - 1])
  expect(onComplete).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(onComplete).toHaveBeenCalledTimes(1)
})

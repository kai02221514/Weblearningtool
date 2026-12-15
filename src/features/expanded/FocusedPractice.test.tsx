// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Draft } from './Lab'
import { FocusedPractice } from './FocusedPractice'
import { pages } from './model'

afterEach(cleanup)

function openPractice(number: number, initial: Draft = { input: '' }) {
  const review = vi.fn()
  const onComplete = vi.fn()
  function Page() {
    const [draft, setDraft] = useState(initial)
    return <FocusedPractice number={number} draft={draft} review={review} onComplete={onComplete}
      save={patch => setDraft(current => ({ ...current, ...patch }))} />
  }
  render(<Page />)
  return { review, onComplete }
}

const sample = () => screen.getByTitle('見本の実行結果') as HTMLIFrameElement
const output = () => screen.getByTitle('実践の実行結果') as HTMLIFrameElement
const run = () => fireEvent.click(screen.getByRole('button', { name: '判定して実行する' }))

// jsdom does not navigate to srcDoc. Run the authored preview in a separate document.
function inspect(frame: HTMLIFrameElement, check: (doc: Document) => void) {
  const host = document.createElement('iframe')
  document.body.append(host)
  try {
    const doc = host.contentDocument!
    doc.open()
    doc.write(frame.getAttribute('srcdoc')!)
    doc.close()
    check(doc)
  } finally {
    host.remove()
  }
}

it.each([
  { number: 1, answer: '<button>下書きを保存</button>', targets: ['1.2'] },
  { number: 6, answer: '.tools', targets: ['flex', 'select', 'axes'] },
  { number: 10, answer: 'list.textContent = "";', targets: ['render', 'each', 'push', 'array'] },
])('chapter $number checks each option and previews exactly one edit', ({ number, answer, targets }) => {
  const { review, onComplete } = openPractice(number)
  const radios = screen.getAllByRole('radio') as HTMLInputElement[]
  expect(radios).toHaveLength(3)
  expect(screen.getByText('ヒントを読む').closest('details')?.open).toBe(false)
  expect(sample().getAttribute('sandbox')).toBe(number === 10 ? 'allow-scripts' : '')
  const initial = sample().getAttribute('srcdoc')!
  expect(initial).toContain("default-src 'none'")
  run()
  expect(screen.getByRole('status').textContent).toContain('一つ選んで')
  const responses = new Set<string>()
  for (const radio of radios.filter(option => option.value !== answer)) {
    fireEvent.click(radio)
    expect(screen.queryByTitle('実践の実行結果')).toBeNull()
    run()
    const message = screen.getByRole('status').textContent!
    expect(message).toContain('もう一度考えましょう')
    responses.add(message)
    expect(output().getAttribute('srcdoc')).toContain(radio.value)
    expect(screen.queryByText('振り返りへ進む')).toBeNull()
  }
  expect(responses.size).toBe(2)

  for (const target of targets) {
    const title = pages.find(page => page.id === target)!.title
    fireEvent.click(screen.getByRole('button', { name: name => name.replace(/\s+/g, ' ') === title.replace(/\s+/g, ' ') }))
  }
  expect(review.mock.calls).toEqual(targets.map(target => [target]))

  fireEvent.click(screen.getByRole('button', { name: 'もう一度試す' }))
  expect(screen.queryByTitle('実践の実行結果')).toBeNull()
  expect(screen.queryByRole('radio', { checked: true })).toBeNull()
  expect(document.activeElement).toBe(radios[0])
  fireEvent.click(radios.find(option => option.value === answer)!)
  run()
  expect(screen.getByRole('status').textContent).toContain('正解です')
  expect(output().getAttribute('sandbox')).toBe(sample().getAttribute('sandbox'))
  const changed = output().getAttribute('srcdoc')!
  if (number === 1) {
    expect(changed).toBe(initial.replace('保存', '下書きを保存'))
    inspect(output(), doc => expect(doc.querySelector('button')?.textContent).toBe('下書きを保存'))
  } else if (number === 6) {
    expect(changed).toBe(initial.replace('button { gap:', '.tools { gap:'))
    inspect(output(), doc => {
      const row = doc.defaultView!.getComputedStyle(doc.querySelector('.tools')!)
      expect([row.display, row.gap]).toEqual(['flex', '24px'])
    })
  } else {
    expect(changed).toBe(initial.replace('// 一覧を作り直す準備', answer))
    const titles = (doc: Document) => [...doc.querySelectorAll('li')].map(item => item.textContent)
    inspect(sample(), doc => expect(titles(doc)).toEqual(['返却', '返却', '買い物']))
    inspect(output(), doc => expect(titles(doc)).toEqual(['返却', '買い物']))
  }
  fireEvent.click(screen.getByRole('button', { name: '振り返りへ進む' }))
  expect(onComplete).toHaveBeenCalledOnce()
})

it('never runs arbitrary JavaScript from a saved answer', () => {
  const input = 'window.example = "unexpected";'
  openPractice(10, { input, checked: true })
  expect(sample().getAttribute('srcdoc')).not.toContain(input)
  expect(screen.queryByTitle('実践の実行結果')).toBeNull()
  expect(screen.queryByText('振り返りへ進む')).toBeNull()
})

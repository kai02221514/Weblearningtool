// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LearningModule } from './LearningModule'

afterEach(cleanup)

it('shows the interactive introduction with all three sources folded away', () => {
  render(<LearningModule currentNodeId="html-800" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const summary = screen.getByText('HTML・CSS・JavaScriptのコードを読む')
  const sources = summary.closest('details')!
  expect(sources.open).toBe(false)
  expect([...sources.querySelectorAll('pre')].map(block => block.getAttribute('aria-label')))
    .toEqual(['HTML のコード', 'CSS のコード', 'JavaScript のコード'])
  const frame = screen.getByTitle(/見本01.*のプレビュー/)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.closest('details')).toBeNull()
  const doc = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(doc.querySelector('button')?.textContent).toBe('追加')
  expect(doc.querySelector('style')?.textContent).toContain('background-color')
  expect(doc.querySelector('script')?.textContent).toContain('addEventListener')
})

it('opens experiment material in readable text view with in-page links and a real CSS preview', () => {
  render(<LearningModule currentNodeId="css-811" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  expect(screen.getByRole('tab', { name: 'テキスト形式' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText(/コードと「表示・動作」の枠を見比べてみましょう/)).toBeTruthy()
  expect(screen.getByRole('heading', { name: /CSSを加える前の文字色と余白を比べる/ })).toBeTruthy()
  const contents = screen.getByRole('navigation', { name: '教材の目次' })
  const anchor = contents.querySelector('a')!
  expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(4)
  expect(document.getElementById(anchor.hash.slice(1))?.querySelector('h2')?.textContent).toBe(anchor.textContent)
  const frame = screen.getByTitle(/見本12\s+二つの項目のうち一つに指定する のプレビュー/)
  expect(frame.getAttribute('sandbox')).toBe('')
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
  const doc = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(doc.querySelector('.task')).not.toBeNull()
  expect(doc.querySelector('style')?.textContent).toContain('.task')
  expect(doc.querySelector('meta[http-equiv]')?.getAttribute('content')).toContain("form-action 'none'")
})

it('isolates the interactive lesson and provides a fresh preview when it is reset', () => {
  render(<LearningModule currentNodeId="js-820" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const title = /見本17\s+入力・案内ボタン・送信で変わる行を比べる のプレビュー/
  const original = screen.getByTitle(title)
  expect(original.getAttribute('sandbox')).toBe('allow-scripts allow-forms')
  expect(original.getAttribute('srcdoc')).toContain('addEventListener')
  fireEvent.click(screen.getByRole('button', { name: 'リセット' }))
  expect(screen.getByTitle(title)).not.toBe(original)
  expect(screen.getByTitle(title).getAttribute('srcdoc')).toBe(original.getAttribute('srcdoc'))
})

it('links troubleshooting tips to the right section and renders markup as literal code', () => {
  render(<LearningModule currentNodeId="js-830" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const tips = screen.getByText('つまずいたときの早見表').closest('details')!
  fireEvent.click(tips.querySelector('summary')!)
  const links = tips.querySelectorAll('a')
  expect([...links].map(link => link.hash)).toEqual([
    '#material-js-830-form-data', '#material-js-830-trim', '#material-js-830-add',
  ])
  const section = document.getElementById('material-js-830-add')!
  expect(section.querySelector('b')).toBeNull()
  expect([...section.querySelectorAll('code')].some(code => code.textContent === '<b>見本</b>')).toBe(true)
  expect(section.querySelector('figure details')?.hasAttribute('open')).toBe(false)
})

it('leaves Enter to the answer disclosure on the last slide instead of opening the quiz', async () => {
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(<LearningModule currentNodeId="html-810" currentNodeName="" onComplete={onComplete} onDashboard={vi.fn()} />)
  await user.click(screen.getByRole('tab', { name: 'スライド形式' }))
  for (let i = 0; i < 5; i++) await user.click(screen.getByRole('button', { name: '次へ' }))
  const summary = screen.getByText('答えと理由を読む')
  const answer = summary.closest('details')!
  expect(answer.open).toBe(false)
  summary.focus()
  // jsdom does not synthesize native summary activation from Enter.
  expect(fireEvent.keyDown(summary, { key: 'Enter' })).toBe(true)
  await user.click(summary)
  expect(onComplete).not.toHaveBeenCalled()
  expect(answer.open).toBe(true)
})

it('uses one ordered list for the browser request, response and display in both formats', async () => {
  const user = userEvent.setup()
  render(<LearningModule currentNodeId="html-800" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  function expectSteps() {
    const section = screen.getByRole('heading', { name: /^1\.2/ }).closest('section')!
    const steps = section.querySelectorAll('ol > li')
    expect([...steps].map(step => step.textContent)).toEqual([
      'ブラウザーがページの場所を示すURLをもとに、ページのデータを求めます。',
      '求められたデータを返す仕組みを Webサーバー といいます。ここではWebサーバーからHTMLが届きます。',
      'ブラウザーがHTMLを読み、入力欄やボタン、一覧を表示します。',
    ])
    expect(steps[1].querySelector('strong')?.textContent).toBe('Webサーバー')
  }
  expectSteps()
  await user.click(screen.getByRole('tab', { name: 'スライド形式' }))
  await user.click(screen.getByRole('button', { name: '次へ' }))
  expectSteps()
})

it('keeps the writing exercise apart from the editor instructions and preserves indentation in its answer', async () => {
  const user = userEvent.setup()
  render(<LearningModule currentNodeId="html-810" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const section = screen.getByRole('heading', { name: /^2\.6/ }).closest('section')!
  expect(section.textContent).not.toMatch(/実践で書く場所|titleを書く|条件を確認|プレビューを実行/)
  await user.click(screen.getByText('答えと理由を読む'))
  expect(section.querySelector('details pre code')?.textContent).toContain(
    '<head>\n  <title>用事メモ｜明日</title>\n</head>\n<body>\n  <h1>明日の用事</h1>\n  <p>出かける前に確認します。</p>\n</body>',
  )
})

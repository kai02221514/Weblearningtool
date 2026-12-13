// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LearningModule } from './LearningModule'

afterEach(cleanup)

function sectionAt(number: string) {
  return screen.getByRole('heading', { level: 2, name: name => name.startsWith(number + '　') }).closest('section')!
}

function expectVisibleExcerpt(figure: HTMLElement, language: string, fragment: string) {
  const example = within(figure)
  const excerpt = example.getByLabelText(language + ' の抜粋')
  expect(excerpt.closest('details')).toBeNull()
  expect(excerpt.textContent).toContain(fragment)
  const frame = example.getByTitle(/のプレビュー$/)
  expect(frame.closest('details')).toBeNull()
  expect(frame.getAttribute('srcdoc')).toContain(excerpt.textContent)

  const summary = example.getByText('コード全体を見る')
  const source = summary.closest('details')!
  expect(source.open).toBe(false)
  fireEvent.click(summary)
  expect(source.open).toBe(true)
  const fullCode = within(source).getByLabelText(language + ' のコード')
  expect([...fullCode.querySelectorAll('mark')].map(line => line.textContent).join('\n')).toBe(excerpt.textContent)
  expect(example.getByTitle(/のプレビュー$/)).toBe(frame)
}

it('starts with the working preview and introduces one language at a time from the same source', () => {
  render(<LearningModule currentNodeId="html-800" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const introduction = within(sectionAt('1.1'))
  const summary = introduction.getByText('コード全体を見る')
  const sources = summary.closest('details')!
  expect(sources.open).toBe(false)
  expect(introduction.queryByLabelText(/の抜粋$/)).toBeNull()
  expect([...sources.querySelectorAll('pre')].map(block => block.getAttribute('aria-label')))
    .toEqual(['HTML のコード', 'CSS のコード', 'JavaScript のコード'])
  const frame = introduction.getByTitle(/見本01.*のプレビュー/)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.closest('details')).toBeNull()
  const doc = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(doc.querySelector('button')?.textContent).toBe('追加')
  expect(doc.querySelector('style')?.textContent).toContain('background-color')
  expect(doc.querySelector('script')?.textContent).toContain('addEventListener')
  for (const [section, language, fragment] of [
    ['1.2', 'HTML', '<button'],
    ['1.3', 'CSS', 'padding:'],
    ['1.4', 'JavaScript', 'list.append(item);'],
  ]) {
    const figure = within(sectionAt(section)).getByRole('figure', { name: /見本01/ })
    expect(within(figure).getAllByLabelText(/の抜粋$/)).toHaveLength(1)
    expect(within(figure).getByTitle(/のプレビュー$/).getAttribute('srcdoc')).toBe(frame.getAttribute('srcdoc'))
    expectVisibleExcerpt(figure, language, fragment)
  }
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
  const frame = within(sectionAt('5.2')).getByTitle(/見本12\s+二つの項目のうち一つに指定する のプレビュー/)
  expect(frame.getAttribute('sandbox')).toBe('')
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
  const doc = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(doc.querySelector('.task')).not.toBeNull()
  expect(doc.querySelector('style')?.textContent).toContain('.task')
  expect(doc.querySelector('meta[http-equiv]')?.getAttribute('content')).toContain("form-action 'none'")
})

it('targets the right excerpt when one section uses the same example twice', async () => {
  const user = userEvent.setup()
  render(<LearningModule currentNodeId="css-811" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const section = within(sectionAt('5.4'))
  const links = section.getAllByRole('button', { name: /見本14/ })
  expect(links).toHaveLength(2)
  const figures = section.getAllByRole('figure')
  expect(figures).toHaveLength(2)
  expect(new Set(figures.map(figure => within(figure).getByTitle(/のプレビュー$/).title)).size).toBe(2)
  for (const [index, fragment] of ['<body>', '<style>'].entries()) {
    await user.click(links[index])
    expect(document.activeElement).toBe(figures[index])
    expect(links[index].getAttribute('aria-controls')).toBe(figures[index].id)
    expect(within(figures[index]).getByLabelText('HTML の抜粋').textContent).toContain(fragment)
  }
})

it.each([
  ['js-810', '6.5', '16', 'HTML', '<input id="task-text"', '表示する'],
  ['js-820', '7.4', '17', 'JavaScript', 'event.preventDefault()', '確認する'],
  ['js-830', '8.3', '18', 'JavaScript', 'value.trim()', '調べる'],
])('pairs the task with an operable preview and visible code on the %s slide %s', async (nodeId, section, number, language, fragment, button) => {
  const user = userEvent.setup()
  render(<LearningModule currentNodeId={nodeId} currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  await user.click(screen.getByRole('tab', { name: 'スライド形式' }))
  for (let i = 1; i < Number(section.split('.')[1]); i++) await user.click(screen.getByRole('button', { name: '次へ' }))
  const figure = within(sectionAt(section)).getByRole('figure', { name: new RegExp('見本' + number) })
  const task = within(figure).getByText(new RegExp('「' + button + '」'), { selector: '.material-example-task' })
  expect(task.closest('details')).toBeNull()
  const frame = within(figure).getByTitle(/のプレビュー$/)
  expect(frame.getAttribute('srcdoc')).toContain(button + '</button>')
  expectVisibleExcerpt(figure, language, fragment)
})

it.each([
  ['html-810', '2.2', '段落を書き換えた後', '<p>終わったら印を付けます。</p>'],
  ['html-840', '3.1', '段落の中で改行した場合', '<p>水をやる\n本を返す</p>'],
  ['html-840', '3.4', '二件を加えた後の一覧', '  <li>本を返す</li>'],
  ['html-880', '4.1', '入力欄とボタンをまとめたフォーム', [
    '<form>',
    '  <label for="task-text">やること</label>',
    '  <input type="text" id="task-text">',
    '  <button type="submit">追加</button>',
    '</form>',
  ].join('\n')],
])('renders the exact HTML next to the comparison in %s section %s', (nodeId, number, label, fragment) => {
  render(<LearningModule currentNodeId={nodeId} currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const frame = within(sectionAt(number)).getByTitle(label + ' のプレビュー')
  const code = frame.closest('.material-example-grid')!.querySelector('pre code')!.textContent
  expect(code).toContain(fragment)
  expect(frame.getAttribute('srcdoc')).toContain(code)
  expect(frame.getAttribute('sandbox')).toBe('')
})

it('keeps previews intact when jumping or reading the explanation and resets only the chosen example', async () => {
  const user = userEvent.setup()
  render(<LearningModule currentNodeId="js-820" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const title = /見本17\s+入力・案内ボタン・送信で変わる行を比べる のプレビュー/
  const first = within(sectionAt('7.2')).getByTitle(title)
  const section = within(sectionAt('7.4'))
  const original = section.getByTitle(title)
  expect(original.getAttribute('sandbox')).toBe('allow-scripts allow-forms')
  expect(original.getAttribute('srcdoc')).toContain('addEventListener')
  const jump = section.getByRole('button', { name: '見本17へ' })
  await user.click(jump)
  const figure = original.closest('figure')!
  expect(document.activeElement).toBe(figure)
  expect(jump.getAttribute('aria-controls')).toBe(figure.id)
  const summary = section.getByText('結果と理由を確認')
  const result = summary.closest('details')!
  expect(result.open).toBe(false)
  await user.click(summary)
  expect(result.open).toBe(true)
  await user.click(summary)
  expect(result.open).toBe(false)
  expect(section.getByTitle(title)).toBe(original)
  await user.click(section.getByRole('button', { name: 'リセット' }))
  expect(section.getByTitle(title)).not.toBe(original)
  expect(section.getByTitle(title).getAttribute('srcdoc')).toBe(original.getAttribute('srcdoc'))
  expect(within(sectionAt('7.2')).getByTitle(title)).toBe(first)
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
  expect(within(section).getByText('コード全体を見る').closest('details')?.open).toBe(false)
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

it('keeps input attributes optional and shows the HTML id alongside the selector', () => {
  render(<LearningModule currentNodeId="js-810" currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const summary = within(sectionAt('6.2')).getByText('入力欄の type と size について')
  expect(summary.closest('details')!.open).toBe(false)
  fireEvent.click(summary)
  expect(summary.closest('details')!.open).toBe(true)
  const section = within(sectionAt('6.3'))
  expect(section.getByLabelText('HTML の抜粋').textContent).toContain('id="task-text"')
  expect(section.getByLabelText('JavaScript の抜粋').textContent).toContain('#task-text')
})

it.each([
  ['css-811', '5.5', 'CSS', ''],
  ['js-820', '7.1', 'JavaScript', 'allow-scripts'],
])('renders both visible excerpts in their own previews for %s', (id, number, language, sandbox) => {
  render(<LearningModule currentNodeId={id} currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const section = within(sectionAt(number).querySelector<HTMLElement>('.material-comparison')!)
  const excerpts = section.getAllByLabelText(language + ' の抜粋')
  const frames = section.getAllByTitle(/のプレビュー$/)
  expect(frames).toHaveLength(2)
  expect(excerpts).toHaveLength(2)
  frames.forEach((frame, index) => {
    expect(frame.getAttribute('sandbox')).toBe(sandbox)
    expect(frame.getAttribute('srcdoc')).toContain(excerpts[index].textContent)
    expect(frame.getAttribute('srcdoc')).not.toContain(excerpts[1 - index].textContent)
  })
  if (sandbox) {
    fireEvent.click(within(sectionAt(number)).getByText('両方をリセット'))
    expect(frames.every(frame => !frame.isConnected)).toBe(true)
  }
})

it.each([
  ['css-811', '5.5'],
  ['js-820', '7.1'],
])('jumps to the two examples in %s and places keyboard focus there', (id, number) => {
  render(<LearningModule currentNodeId={id} currentNodeName="" onComplete={vi.fn()} onDashboard={vi.fn()} />)
  const section = within(sectionAt(number))
  const jump = section.getByRole('button', { name: '比較を試す' })
  const comparison = section.getByRole('group', { name: '二つの例の比較' })
  expect(jump.getAttribute('aria-controls')).toBe(comparison.id)
  comparison.scrollIntoView = vi.fn()
  fireEvent.click(jump)
  expect(document.activeElement).toBe(comparison)
  expect(comparison.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
})

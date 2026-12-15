// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { reflections } from './reflections'
import { projects } from './Transfer'
import { checkPracticeSource } from '../practice/practiceSourceCheck'
import { Course } from './Course'
import { chapters, pages, pageId, lessons, check, source, preview, type Lesson } from './model'
import { EXPERIMENT_MATERIAL_VERSION } from '../material/pilotMaterials'

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

it('integrates all twenty activities in the chapter sequence without changing the v13 sources', () => {
  expect(EXPERIMENT_MATERIAL_VERSION).toBe('experiment-lessons/v13')
  expect(chapters.map(c => c.material.sections.length)).toEqual([5, 6, 5, 5, 3, 4, 6, 5, 4, 1])
  expect(chapters.map(c => c.sections.length)).toEqual([5, 6, 6, 5, 5, 6, 9, 8, 4, 5])
  expect(pages).toHaveLength(88)
  expect(new Set(pages.map(p => p.id)).size).toBe(pages.length)
  expect(lessons).toHaveLength(20)
  const readings = chapters.flatMap(c => c.sections)
  expect(readings).toHaveLength(59)
  expect(readings.filter(s => s.lesson).map(s => s.id).sort()).toEqual(lessons.map(l => l.id).sort())
  for (const c of chapters) {
    const original = c.material.sections.map(s => s.sectionId)
    expect(c.sections.filter(s => original.includes(s.section.sectionId)).map(s => s.section.sectionId).sort()).toEqual(original.sort())
    c.sections.forEach((s, index) => {
      expect(s.title.startsWith(c.number + '.' + (index + 1) + '　')).toBe(true)
      expect(pageId(s.key)).toBe(s.id)
      if (s.lesson) {
        expect(s.lesson.chapter).toBe(c.number)
        expect(s.section.blocks.at(-1)).toEqual({ kind: 'paragraph', content: s.lesson.explain })
      }
    })
    for (const group of c.groups) {
      expect(group.sections.length).toBeLessThanOrEqual(3)
      expect(group.sections.flatMap(s => s.lesson?.goals ?? []).length).toBeLessThanOrEqual(5)
    }
  }
  expect(chapters[4].sections.map(s => s.id)).toEqual(['5.1', 'select', '5.3', 'space', 'width'])
  expect(chapters[5].sections.map(s => s.id)).toEqual(['5.4', '5.5', '5.7', 'flex', 'axes', '5.6'])
  expect(chapters[8].sections.map(s => s.id)).toEqual(['8.1', '8.2', '8.3', '8.4'])
  expect(chapters[9].sections.map(s => s.id)).toEqual(['array', 'push', 'each', 'render', '8.5'])
  for (const c of chapters) {
    const base = c.material.sections
    const extra = c.sections.flatMap(s => s.lesson ? [s.lesson] : [])
    const prose = extra.map(l => [...(l.lead ?? []), l.explain, l.explore, l.predict, l.reason, l.quiz[0], ...l.quiz[1], l.quiz[3], l.task, l.result].join('').length)
    const baseText = base.flatMap(s => [...s.blocks, ...s.answer ?? []]).map(b => {
      if (b.kind === 'paragraph') return b.content
      if (b.kind === 'table') return b.rows.flat().join('')
      if (b.kind === 'list') return b.items.join('')
      return b.kind === 'code' ? '' : b.task + b.observe
    }).join('')
    console.info('分量', c.number, baseText.length, extra.length, extra.flatMap(l => l.goals).length,
      prose.reduce((a, b) => a + b, 0), Math.max(0, ...prose))
  }
})

function run(l: Lesson, answer?: string) {
  const code = source(l, answer)
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.body.innerHTML = code.html
  if (code.css) {
    const style = doc.createElement('style')
    style.textContent = code.css
    doc.head.append(style)
  }
  if (code.js) {
    const script = doc.createElement('script')
    script.textContent = code.js
    doc.body.append(script)
  }
  return doc
}

const outcomes: Record<string, [string, string]> = {
  types: ['21', '3'], branch: ['散歩', '用事を入力'], repeat: ['■■■', '■■■■'],
  function: ['今日：返却', '今日：買い物'], object: ['返却', 'false'],
  update: ['前：false 後：true', '前：false 後：false'], array: ['掃除／全2件', '返却／全2件'],
  push: ['掃除を取り消し、残り1件', '掃除を取り消し、残り2件'], each: ['掃除返却', '今日明日'],
}

it.each(lessons)('$id has a worked example, separate question, bounded diagnostic and executable solution', lesson => {
  const at = (id: string) => pages.findIndex(p => p.id === id)
  expect(at(lesson.review)).toBeGreaterThanOrEqual(0)
  expect(at(lesson.review)).toBeLessThan(at(lesson.id))
  expect(lesson.goals.length).toBeGreaterThan(0)
  expect(lesson.goals.length).toBeLessThanOrEqual(3)
  expect(lesson.template.split('□')).toHaveLength(2)
  const [prompt, choices, key, why] = lesson.quiz
  expect(new Set(choices).size).toBe(3)
  for (const value of [lesson.explain, lesson.predict, lesson.reason, prompt, choices[key], why,
    lesson.task, lesson.result, lesson.mistake[1]]) expect(value.trim().length).toBeGreaterThan(0)
  expect(check(lesson, '   ').state).toBe('empty')
  expect(check(lesson, lesson.mistake[0]).state).toBe('mistake')
  expect(check(lesson, '<script>1</script>').state).toBe('unknown')
  const solution = check(lesson, ' ' + lesson.accept[0] + ' ')
  if (solution.state !== 'correct') throw Error(lesson.id)
  expect(solution.code).not.toContain('□')
  for (const [i, answer] of [undefined, solution.code].entries()) {
    const doc = run(lesson, answer)
    const rendered = preview(source(lesson, answer))
    expect(rendered).toContain("default-src 'none'")
    expect(rendered).toContain(answer ?? lesson.html)
    const style = (selector: string) => doc.defaultView!.getComputedStyle(doc.querySelector(selector)!)
    switch (lesson.id) {
      case 'tags':
        expect(doc.querySelector('h1')?.textContent).toBe(i ? '週末' : undefined)
        expect(doc.querySelectorAll('p')).toHaveLength(i ? 1 : 2)
        break
      case 'list':
        expect([...doc.querySelectorAll('ol > li')].map(li => li.textContent))
          .toEqual(i ? ['本を借りる', '本を読む', '本を返す'] : ['本を借りる', '本を返す'])
        break
      case 'form':
        expect(doc.querySelector('form')?.checkValidity()).toBe(false)
        expect(doc.querySelector('button')?.type).toBe(i ? 'submit' : 'button')
        break
      case 'id': expect(doc.querySelector('label')?.control).toBe(i ? doc.querySelector('input') : null); break
      case 'class':
        expect(doc.querySelectorAll('li.today')).toHaveLength(i ? 2 : 1)
        expect(style('li:last-child').textDecoration === 'underline').toBe(Boolean(i))
        break
      case 'select': expect([...doc.querySelectorAll('p')].filter(el =>
        doc.defaultView!.getComputedStyle(el).color === 'rgb(0, 0, 128)').map(p => p.textContent))
        .toEqual(i ? ['散歩'] : ['返却', '買い物']); break
      case 'space': expect(style('.card').margin).toBe(i ? '20px' : '8px'); break
      case 'width': expect(style('.fit').boxSizing).toBe(i ? 'content-box' : 'border-box'); break
      case 'flex': expect(style('.row').display).toBe('flex'); expect(style('.row').gap).toBe(i ? '40px' : '24px'); break
      case 'axes': expect(style('.row').justifyContent).toBe(i ? 'center' : 'space-between'); expect(style('.row').alignItems).toBe('center'); break
      case 'render': {
        const input = doc.querySelector('input')!
        for (const title of ['散歩', '<b>洗濯</b>', '  ']) {
          input.value = title
          doc.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
          if (title.trim()) expect(input.value).toBe(i ? '' : title)
        }
        expect([...doc.querySelectorAll('li')].map(li => li.textContent)).toEqual(['散歩', '<b>洗濯</b>'])
        expect(doc.querySelector('b')).toBeNull()
        break
      }
      default: expect(doc.querySelector('#out, #tasks')?.textContent).toBe(outcomes[lesson.id][i])
    }
  }
})

it.each(chapters)('keeps chapter $number goals, closure and return links aligned', chapter => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const { sections, goal, number } = chapter
  const first = sections[0].id
  const reflection = reflections[number]
  const visit = (id: string) => {
    history.replaceState(null, '', '#' + id)
    fireEvent(window, new Event('hashchange'))
  }
  history.replaceState(null, '', '#' + first)
  render(<Course />)
  expect(screen.getByText('この章の目標').parentElement?.textContent).toContain(goal)
  const start = pages.findIndex(page => page.id === first)
  const end = pages.findIndex(page => page.id === 'reflect-' + number)
  expect(pages.slice(start, end + 1).map(page => page.id)).toEqual([
    ...sections.map(s => s.id), 'quiz-' + number, ...(number === 1 ? [] : ['practice-' + number]), 'reflect-' + number,
  ])
  visit('reflect-' + number)
  expect(screen.getByText(reflection.question)).toBeTruthy()
  expect(screen.getByText(reflection.answer)).toBeTruthy()
  const link = (name: RegExp) => screen.getByRole('link', { name }).getAttribute('href')
  expect(link(/章の初めに戻る/)).toBe('#' + first)
  const following = chapters[number]
  if (following) expect(link(/^第\d+章へ/)).toBe('#' + following.sections[0].id)
  else expect(link(/^目次へ戻る/)).toBe('#index')
  expect(sections.some(s => s.id === reflection.review)).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: /^復習する ·/ }))
  expect(location.hash).toBe('#' + reflection.review)
  fireEvent(window, new Event('hashchange'))
  fireEvent.click(screen.getByRole('button', { name: '振り返りに戻る' }))
  expect(location.hash).toBe('#reflect-' + number)
})

it('returns to a draft after review, supports keyboard submission and clears stale results', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#4.2')
  const user = userEvent.setup()
  render(<Course />)
  expect(screen.getByText('4.2　ラベルを押して入力欄に移る', { normalizer: s => s })).toBeTruthy()
  await user.click(screen.getByText('見本を実行する'))
  expect(screen.getByTitle('見本の実行結果').getAttribute('sandbox')).toBe('')
  await user.click(screen.getAllByRole('radio')[0])
  await user.click(screen.getByText('答え合わせ'))
  expect(screen.getByText(/もう一度考え/)).toBeTruthy()
  await user.click(screen.getAllByRole('radio')[2])
  await user.click(screen.getByText('答え合わせ'))
  expect(screen.getByText(/正解です/)).toBeTruthy()
  await user.selectOptions(screen.getByRole('combobox'), 'day')
  screen.getByText('判定して実行する').focus()
  await user.keyboard('{Enter}')
  expect(screen.getByText(/day は入力した値/)).toBeTruthy()
  await user.click(screen.getByText(/復習する/))
  await user.click(await screen.findByText('元の課題に戻る'))
  const field = await screen.findByDisplayValue('day')
  await user.selectOptions(field, 'due')
  await user.click(screen.getByText('判定して実行する'))
  expect(screen.getByTitle('実践の実行結果').getAttribute('srcdoc')).toContain('for="due"')
  await user.selectOptions(field, 'day')
  expect(screen.queryByTitle('実践の実行結果')).toBeNull()
})

it('opens ten quizzes and nine editors from the index', () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<Course />)
  expect(screen.getAllByText(/章末の確認テスト/)).toHaveLength(10)
  expect(screen.getAllByRole('link', { name: '実践課題' })).toHaveLength(9)
  expect(document.querySelector('a[href="#practice-1"]')).toBeNull()
  for (const c of chapters) expect(screen.getByText(c.goal)).toBeTruthy()
  for (const p of pages.filter(p => /^(quiz|practice)-/.test(p.id))) {
    history.replaceState(null, '', '#' + p.id)
    fireEvent(window, new Event('hashchange'))
    if (p.id.startsWith('quiz')) expect(screen.getByRole('heading', { name: '第' + p.chapter.number + '章の確認テスト' })).toBeTruthy()
    else {
      expect(screen.getByRole('button', { name: '条件を確認' })).toBeTruthy()
      expect(screen.getByRole('textbox')).toBeTruthy()
      expect(screen.queryByRole('radio')).toBeNull()
    }
  }
})

it.each([
  [2, '2.2', 'tags'], [3, '3.4', '3.4'], [4, '4.3', '4.3'], [5, '5.3', '5.3'],
  [6, '6.4', 'flex'], [7, '7.3', '6.3'], [8, '8.4', '7.4'], [9, '9.2', '8.2'], [10, '10.4', 'render'],
] as const)('links editor %i to its own example %s before any diagnosis', (number, section, target) => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#practice-' + number)
  render(<Course />)
  fireEvent.click(screen.getByRole('button', { name: section + 'で書き方を確認' }))
  expect(location.hash).toBe('#' + target)
  fireEvent(window, new Event('hashchange'))
  expect(screen.getByRole('heading', { level: 2, name: pages.find(p => p.id === target)!.title })).toBeTruthy()
})

it.each([
  [4, '4.3', '4.3'], [5, '5.3', '5.3'], [7, '7.3', '6.3'], [7, '7.6', '6.5'], [8, '8.4', '7.4'],
  [9, '9.2', '8.2'], [9, '9.4', '8.4'],
] as const)('routes a chapter %i error to section %s and keeps the draft', (number, section, target) => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const hash = '#practice-' + number
  history.replaceState(null, '', hash)
  render(<Course />)
  const editor = () => screen.getByRole('textbox') as HTMLTextAreaElement
  const code = editor().value
  const draft = section === '9.4'
    ? code.replace('get("text")', 'get("task")').replace('item.textContent', 'item.innerHTML')
    : code + '\n'
  fireEvent.change(editor(), { target: { value: draft } })
  fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
  fireEvent.click(screen.getByRole('button', { name: section + 'を復習する' }))
  expect(location.hash).toBe('#' + target)
  fireEvent(window, new Event('hashchange'))
  expect(screen.getByRole('heading', { level: 2, name: pages.find(p => p.id === target)!.title })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '元の課題に戻る' }))
  fireEvent(window, new Event('hashchange'))
  expect(location.hash).toBe(hash)
  expect(editor().value).toBe(draft)
})

it.each(projects)('checks syntax and executes the chapter $chapter transfer example', project => {
  const code = project.start.replace(project.initialLine, project.example)
  expect(checkPracticeSource(project.start)).toHaveLength(0)
  expect(project.start.split(project.initialLine)).toHaveLength(2)
  if (project.chapter === 6) {
    expect(project.start.split('flex-start')).toHaveLength(2)
    expect(code).toBe(project.start.replace('flex-start', 'center'))
  }
  expect(checkPracticeSource(code)).toHaveLength(0)
  const broken = code.replace(project.example, project.chapter === 4 ? 'for="due"></p><label'
    : project.chapter === 6 ? 'justify-content: ;' : 'const tasks = [')
  expect(checkPracticeSource(broken).some(issue => issue.blocksCompletion)).toBe(true)
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(code)
  doc.close()
  if (project.chapter === 4) {
    expect(doc.querySelector('label')?.control?.id).toBe('due')
    expect(doc.querySelector('form')?.checkValidity()).toBe(false)
  } else if (project.chapter === 6) {
    const style = doc.defaultView!.getComputedStyle(doc.querySelector('.tools')!)
    expect([style.width, style.boxSizing, style.display, style.gap, style.justifyContent])
      .toEqual(['200px', 'border-box', 'flex', '12px', 'center'])
  } else {
    expect(doc.querySelector('#result')?.textContent).toBe('2件／返却')
    const other = document.createElement('iframe')
    document.body.append(other)
    other.contentDocument!.write(code.replace('done: false', 'done: true'))
    expect(other.contentDocument!.querySelector('#result')?.textContent).toBe('1件／散歩')
  }
})

it.each(lessons)('checks both wrong choices and the key in $id', lesson => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#' + lesson.id)
  render(<Course />)
  for (const [index, radio] of screen.getAllByRole('radio').entries()) {
    fireEvent.click(radio)
    fireEvent.click(screen.getByText('答え合わせ'))
    expect(screen.getByText(index === lesson.quiz[2] ? /正解です/ : /もう一度考え/).textContent).toContain(lesson.quiz[3])
  }
})

it('shows all readings in the same order as next and previous links, without a second exercise list', () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<Course />)
  expect(screen.queryByText(/追加演習/)).toBeNull()
  const links = screen.getAllByRole('link').filter(link => !link.closest('details')).map(link => link.getAttribute('href'))
  expect(links.slice(1)).toEqual(pages.map(p => '#' + p.id))
  for (const [index, page] of pages.entries()) {
    if (!page.reading) continue
    history.replaceState(null, '', '#' + page.id)
    fireEvent(window, new Event('hashchange'))
    expect(screen.getByRole('heading', { level: 2, name: page.title })).toBeTruthy()
    const footer = within(screen.getByRole('navigation', { name: '節の移動' }))
    expect(footer.getByText(/^次へ/).getAttribute('href')).toBe('#' + pages[index + 1].id)
    if (index) expect(footer.getByText('前へ').getAttribute('href')).toBe('#' + pages[index - 1].id)
  }
})

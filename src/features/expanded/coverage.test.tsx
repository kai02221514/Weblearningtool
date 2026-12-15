// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { checkPracticeSource } from '../practice/practiceSourceCheck'
import { checkExperimentPracticeErrors } from '../practice/experimentErrorChecks'
import { evaluateExperimentPracticeCode, getExperimentPracticeChallenge } from '../practice/experimentPracticeChallenges'
import { exampleSources } from '../material/exampleSources'
import { TopicIndex } from './TopicIndex'
import { requirements } from './coverage'
import { chapterQuestions } from './chapterQuestions'
import { chapterPractice, practiceReview } from './practice'
import { chapters, check, lessons, pages, source, preview } from './model'

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
})

// An independent transcription of the original image and a feature of the
// runnable code that each corresponding chapter question should exercise.
const required = [
  ['HTML', '基本タグ', '<h1>'], ['HTML', 'フォーム', 'required'], ['HTML', 'id', 'for='], ['HTML', 'class', 'class='],
  ['CSS', 'セレクタ', '.news'], ['CSS', 'ボックスモデル', 'box-sizing'], ['CSS', 'Flexbox', 'gap:'],
  ['JavaScript', '基本文法', 'Number('], ['JavaScript', '関数', 'return'],
  ['JavaScript', '配列', '.push('], ['JavaScript', 'オブジェクト', 'task.done'],
]

it('maps all eleven source topics to the index and all twenty integrated activities', () => {
  expect(requirements.map(r => [r.subject, r.label])).toEqual(required.map(([s, l]) => [s, l]))
  expect(requirements.flatMap(r => [...r.activities]).sort()).toEqual(lessons.map(l => l.id).sort())
  render(<TopicIndex />)
  fireEvent.click(screen.getByText('必修11項目から探す'))
  const links = screen.getAllByRole('link')
  expect(links.map(link => link.getAttribute('href')).sort())
    .toEqual(['#4.3', ...lessons.map(l => '#' + l.id)].sort())
  for (const link of links) {
    const id = link.getAttribute('href')!.slice(1)
    const page = pages.find(page => page.id === id)!
    expect(link.textContent?.split(' ')[0]).toBe(page.title.split('　')[0])
    expect(link.textContent?.split(' ')[1]).toBeTruthy()
  }
})

const expectedAnswers: Record<string, string> = {
  tags: '<p>図書館へ行く</p>', list: 'ul', class: '一件もない', id: '一方は due、もう一方は memo', form: 'task',
  select: '三件すべて', space: '文字と枠の間', width: '76px', flex: '二つを囲む div', axes: 'justify-content: space-between',
  types: 'false', branch: 'else の中', repeat: '2個', function: '今日：掃除', object: 'false', update: 'task.done === true',
  array: 'tasks[2]', push: '返却', each: '一つも作られない', render: '3行',
}

it.each([...requirements])('$label connects an example, output, feedback, chapter question and review', topic => {
  const question = chapterQuestions[topic.chapter][topic.question - 1]
  expect(question.prompt).toContain(required.find(([, name]) => name === topic.label)![2])
  expect(topic.activities).toContain(question.review)
  for (const id of topic.activities) {
    const reading = pages.find(page => page.id === id)!.reading!
    const exercise = reading.lesson!
    expect(reading.section.blocks.some(b => b.kind === 'paragraph' && b.content.includes(exercise.explain))).toBe(true)
    expect(preview(source(exercise))).toContain(exercise.html)
    expect(exercise.quiz[1][exercise.quiz[2]]).toBe(expectedAnswers[id])
    expect(exercise.quiz[3]).toBeTruthy()
    expect(check(exercise, exercise.mistake[0])).toMatchObject({ state: 'mistake', hint: exercise.mistake[1] })
    expect(pages.find(p => p.id === exercise.review)?.reading).toBeDefined()
  }
})

function loadDocument(html: string) {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.open()
  doc.write(html)
  doc.close()
  return doc
}

function submit(doc: Document, text: string) {
  const field = doc.querySelector('input')!
  field.value = text
  const form = doc.querySelector('form')!
  if (form.checkValidity()) form.dispatchEvent(new Event('submit', { cancelable: true }))
}

const repairs: [number, string, string][] = [
  [2, '<!-- pを書く -->', '<p>教室に集まります。</p>'],
  [3, '<!-- liを1つ追加する -->', '<li>本を返す</li>'],
  [4, 'id="task-text"', 'id="task-text" name="task"'],
  [5, 'color: navy', 'color: navy;'],
  [6, '#task-txt', '#task-text'],
  [7, '// ここでフォームの標準送信を取り消す', 'event.preventDefault();'],
  [8, 'get("text")', 'get("task")'],
]

it.each(repairs)('executes a one-location repair in chapter %i and checks feedback', (number, from, to) => {
  const id = chapters[number - 1].node.id
  const fixed = getExperimentPracticeChallenge(id)!
  const initialCode = fixed.initialCode
  const originalSteps = [3, 1, 1, 1, 1, 2, 2]
  const exercise = chapterPractice(id)!
  expect(exercise.editSteps).toHaveLength(1)
  expect(exercise.editSteps[0].target).toBe(from)
  expect(exercise.initialCode.split(from)).toHaveLength(2)
  const solution = exercise.initialCode.replace(from, to)
  expect(checkPracticeSource(solution)).toHaveLength(0)
  expect(evaluateExperimentPracticeCode(exercise, solution).automaticChecksPassed).toBe(true)
  expect(pages.find(p => p.id === practiceReview(id, number))?.chapter.number).toBe(number)
  if (number === 2) expect(evaluateExperimentPracticeCode(exercise, exercise.initialCode).automaticChecksPassed).toBe(false)
  if (number === 3) expect(checkPracticeSource(exercise.initialCode.replace(from, '<li>本を返す</p>')).some(issue => issue.blocksCompletion)).toBe(true)
  if (number >= 4) {
    expect(checkExperimentPracticeErrors(id, exercise.initialCode).filter(e => e.status === 'detected')).toHaveLength(1)
    expect(checkExperimentPracticeErrors(id, solution).every(e => e.status === 'corrected')).toBe(true)
  }
  expect(getExperimentPracticeChallenge(id)!.editSteps).toHaveLength(originalSteps[number - 2])
  expect(getExperimentPracticeChallenge(id)!.initialCode).toBe(initialCode)
  const doc = loadDocument(solution)
  switch (number) {
    case 2: expect(doc.querySelector('p')?.textContent).toBe('教室に集まります。'); break
    case 3: expect(doc.querySelectorAll('ul > li')).toHaveLength(2); break
    case 4:
      expect(doc.querySelector('label')?.control).toBe(doc.querySelector('input'))
      expect(doc.querySelector('input')!.name).toBe('task')
      expect(doc.querySelector('form')!.checkValidity()).toBe(false)
      break
    case 5: expect(doc.defaultView!.getComputedStyle(doc.querySelector('.task')!).padding).toBe('0.5rem'); break
    case 6:
      doc.querySelector('input')!.value = '返却'
      doc.querySelector('button')!.click()
      expect(doc.querySelector('#task-preview')!.textContent).toBe('返却')
      break
    case 7:
      submit(doc, '本を返す')
      expect(doc.querySelector('#task-message')!.textContent).toBe('送信イベントを受け取りました')
      break
    case 8:
      for (const text of [' 本を返す ', '<b>見本</b>', '', '  ']) submit(doc, text)
      expect([...doc.querySelectorAll('li')].map(li => li.textContent)).toEqual(['本を返す', '<b>見本</b>'])
      expect(doc.querySelector('b')).toBeNull()
  }
})

it('runs the original app and guided examples for click, input, submit, form data and display', () => {
  const examples = chapters.flatMap(c => [...exampleSources(c.material).values()])
  expect(examples.map(e => e.exampleNumber).sort()).toEqual(Array.from({ length: 19 }, (_, i) => String(i + 1).padStart(2, '0')))
  const run = (n: string) => {
    const example = examples.find(e => e.exampleNumber === n)!
    return loadDocument(example.html + '<script>' + example.javascript + '</script>')
  }
  const first = run('01')
  first.querySelector('button')!.click()
  expect(first.querySelector('input')!.value).toBe('')
  expect(first.querySelectorAll('li')).toHaveLength(2)
  const display = run('16')
  display.querySelector('button')!.click()
  display.querySelector('input')!.value = '散歩'
  expect(display.querySelector('#preview')!.textContent).toBe('本を返す')
  display.querySelector('button')!.click()
  expect(display.querySelector('#preview')!.textContent).toBe('散歩')
  const events = run('17')
  const field = events.querySelector('input')!
  field.value = '掃除'
  field.dispatchEvent(new Event('input'))
  expect(events.querySelector('#preview')!.textContent).toBe('掃除')
  events.querySelector('button')!.click()
  expect(events.querySelector('#hint')!.textContent).toContain('本を返す')
  submit(events, '掃除')
  expect(events.querySelector('#count')!.textContent).toBe('送信 1 回')
  const data = run('18')
  submit(data, ' 牛乳 2本 ')
  expect(data.querySelector('#result')!.textContent).toBe('整えた後 →「牛乳 2本」')
  expect(data.querySelector('#other')!.textContent).toContain('null')
  const list = run('19')
  submit(list, '宿題')
  submit(list, '  ')
  expect(list.querySelectorAll('li')).toHaveLength(1)
  expect(list.querySelector('#message')!.textContent).toContain('空白以外')
})

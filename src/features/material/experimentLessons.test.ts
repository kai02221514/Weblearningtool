// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest'
import { EXPERIMENT_NODES } from '../../domain/experimentCurriculum'
import { checkHtmlStructure } from '../practice/htmlStructureCheck'
import { exampleExcerpt, exampleSources, resolveExample } from './exampleSources'
import { createMaterialCatalog } from './materialCatalog'
import { EXPERIMENT_MATERIAL_VERSION, resolveLearningMaterial } from './pilotMaterials'
import type { LearningMaterialExample } from './types'

function examplesFor(nodeId: string): LearningMaterialExample[] {
  return resolveLearningMaterial(nodeId)!.sections.flatMap(section => section.blocks)
    .filter(block => block.kind === 'example')
}

// As in the app, each authored lesson has its own document and script scope.
function loadExample(example: LearningMaterialExample) {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const doc = frame.contentDocument!
  doc.body.innerHTML = example.html
  const script = doc.createElement('script')
  script.textContent = example.javascript!
  doc.body.append(script)
  return doc
}

afterEach(() => document.body.replaceChildren())

it('keeps 44 sections and 19 numbered examples with exercises starting in the second unit', () => {
  expect(EXPERIMENT_MATERIAL_VERSION).toBe('experiment-lessons/v10')
  const units = EXPERIMENT_NODES.map(node => resolveLearningMaterial(node.id)!)
  expect(units.map(unit => unit.sections.length)).toEqual([5, 6, 5, 5, 7, 6, 5, 5])
  const sections = units.flatMap(unit => unit.sections)
  expect(new Set(sections.map(section => section.sectionId)).size).toBe(44)
  const titles = sections.map(section => section.title.split('　').slice(1).join('　'))
  expect(new Set(titles).size).toBe(44)
  expect(titles).not.toContain('今回学ぶこと')
  expect(sections.filter(section => section.troubleshooting)).toHaveLength(11)
  expect(sections.filter(section => section.answer)).toHaveLength(7)
  const examples = units.flatMap(unit => examplesFor(unit.nodeId))
  expect(examples).toHaveLength(19)
  examples.forEach((example, index) => {
    expect(example.title.startsWith('見本' + String(index + 1).padStart(2, '0') + '　')).toBe(true)
  })
})

it('resolves every repeated example within its own unit and shows the exact working lines', () => {
  let references = 0
  const placements = EXPERIMENT_NODES.map(node => {
    const material = resolveLearningMaterial(node.id)!
    const sources = exampleSources(material)
    return material.sections.map(section => section.blocks.flatMap(block => {
      if (block.kind !== 'example' && block.kind !== 'exampleRef') return []
      if (block.kind === 'exampleRef') references++
      const example = block.kind === 'exampleRef' ? resolveExample(sources, block) : block
      expect(example.task).toBe(block.task)
      expect(example.observe).toBe(block.observe)
      const focus = example.focus
      if (focus) {
        const { code, first, last } = exampleExcerpt(example, focus)
        expect(code).toContain(focus.from)
        if (focus.to) expect(code).toContain(focus.to)
        expect(sources.get(block.exampleNumber)![focus.language]!.split('\n').slice(first - 1, last).join('\n')).toBe(code)
      } else if (example.javascript) {
        expect(section.title).toMatch(/^1\.1/)
      }
      return [block.exampleNumber]
    }).join('+'))
  })
  expect(references).toBe(15)
  expect(placements).toEqual([
    ['01', '01', '01', '01', ''],
    ['02', '02', '03', '03', '04', ''],
    ['', '05', '06', '07', ''],
    ['', '08+09', '10', '10', ''],
    ['11', '12', '12+13', '14+14', '14', '15', ''],
    ['', '16', '16', '16', '16', ''],
    ['', '17', '17', '17', ''],
    ['', '18', '18', '19', ''],
  ])
})

it('rejects stale or ambiguous links and excerpts before the reader opens the lesson', () => {
  const unit = resolveLearningMaterial('js-810')!
  const example = examplesFor(unit.nodeId)[0]
  const reference = { kind: 'exampleRef', exampleNumber: example.exampleNumber, task: '試す', observe: '結果' }
  function compile(block: unknown) {
    const sections = [{ ...unit.sections[0], blocks: [example, block] }]
    return createMaterialCatalog({ version: 'test', materials: [{ ...unit, sections }] }, [unit.nodeId])
  }
  expect(() => compile(example)).toThrow(/Duplicate example/)
  expect(() => compile({ ...reference, exampleNumber: '00' })).toThrow(/Unknown example/)
  expect(() => compile({ ...reference, html: '<p>別のコード</p>' })).toThrow(/Invalid learning material/)
  const excerpt = (from: string, to?: string) => compile({ ...reference, focus: { language: 'html', from, to } })
  expect(() => excerpt('absent')).toThrow(/Missing or ambiguous/)
  expect(() => excerpt('task-text')).toThrow(/Missing or ambiguous/)
  expect(() => excerpt('<button', '<label')).toThrow(/Reversed/)
})

it.each(EXPERIMENT_NODES)('publishes concept-led material with valid preview examples for $id', node => {
  const material = resolveLearningMaterial(node.id)!
  expect(material.title).toBe(node.title)
  expect(material.sections[0].blocks[0].kind).toBe('paragraph')
  if (node.id !== 'html-800') expect(material.sections.at(-1)?.answer?.length).toBeGreaterThan(0)
  expect(material.references?.length).toBeGreaterThan(0)
  const examples = examplesFor(node.id)
  expect(examples.length).toBeGreaterThan(0)
  for (const example of examples) {
    expect(checkHtmlStructure(example.html), example.title).toEqual([])
  }
  // Short extracts and exercises may contain intentionally incomplete HTML or CSS.
  for (const section of material.sections) {
    expect(section.title).toMatch(/^\d\.\d\u3000.+/)
    for (const block of section.blocks) {
      if (block.kind === 'code') expect(block.content).not.toContain('<!doctype')
    }
  }
})

it('compares the three languages before introducing headings, paragraphs or editing', () => {
  const lesson = resolveLearningMaterial('html-800')!
  expect(JSON.stringify(lesson.sections)).not.toMatch(/見出し|段落|<h1>|<p>|実践課題/)
  const blocks = lesson.sections.flatMap(section => section.blocks)
  expect(blocks.some(block => block.kind === 'code')).toBe(false)
  expect(blocks[0]).toMatchObject({ kind: 'paragraph', content: expect.stringContaining('Webアプリ「やることリスト」') })
  const roles = blocks.find(block => block.kind === 'table')
  expect(roles?.rows.map(row => row[1])).toEqual(['**HTML**', '**CSS**', '**JavaScript**'])
  expect(lesson.sections.some(section => section.answer)).toBe(false)
  expect(lesson.sections[1].blocks.some(block => block.kind === 'list'
    && block.items.some(item => item.includes('Webサーバー')))).toBe(true)
})

it('demonstrates that editing alone leaves the list intact and clicking appends literal text', () => {
  const doc = loadExample(examplesFor('html-800')[0])
  const field = doc.querySelector('input')!
  const add = doc.querySelector('button')!
  const tasks = () => [...doc.querySelectorAll('li')].map(item => item.textContent)
  expect(field.value).toBe('本を返す')
  expect(tasks()).toEqual(['水をやる'])
  add.click()
  expect(field.value).toBe('')
  field.value = '<b>読む</b>'
  field.dispatchEvent(new Event('input'))
  expect(tasks()).toEqual(['水をやる', '本を返す'])
  add.click()
  field.value = '　 '
  add.click()
  expect(tasks()).toEqual(['水をやる', '本を返す', '<b>読む</b>'])
})

it('explains both tags before showing the whole HTML document in the first writing unit', () => {
  const lesson = resolveLearningMaterial('html-810')!
  const first = JSON.stringify(lesson.sections[0].blocks)
  for (const term of ['見出し', '段落', '開始タグ', '終了タグ', '<h1>', '</h1>', '<p>', '</p>']) {
    expect(first).toContain(term)
  }
  const example = examplesFor('html-810').find(item => item.title.startsWith('見本03'))!
  const doc = new DOMParser().parseFromString(example.html, 'text/html')
  expect(doc.querySelector('head > title')?.textContent).toBe('用事メモ｜練習')
  expect(doc.querySelector('body > h1')?.textContent).toBe('今日のやること')
  expect(doc.querySelector('body > h1 + p')?.textContent).toBe('予定を一つずつ確かめます。')
})

it('copies the current input only when the preview button is clicked', () => {
  const doc = loadExample(examplesFor('js-810')[0])
  const field = doc.querySelector('input')!
  const preview = doc.querySelector('#preview')!
  const show = doc.querySelector('button')!
  show.click()
  expect(preview.textContent).toBe('本を返す')
  field.value = '水をやる'
  field.dispatchEvent(new Event('input'))
  expect(preview.textContent).toBe('本を返す')
  show.click()
  expect(preview.textContent).toBe('水をやる')
  field.value = ''
  show.click()
  expect(preview.textContent).toBe('')
})

it('separates input, hint and valid submissions without navigating away', () => {
  const doc = loadExample(examplesFor('js-820')[0])
  const field = doc.querySelector('input')!
  const form = doc.querySelector('form')!
  form.requestSubmit()
  expect(doc.querySelector('#count')?.textContent).toBe('送信 0 回')
  field.value = '読む'
  field.dispatchEvent(new Event('input'))
  expect(doc.querySelector('#preview')?.textContent).toBe('読む')
  doc.querySelector<HTMLButtonElement>('#guide')!.click()
  expect(doc.querySelector('#hint')?.textContent).toContain('本を返す')
  expect(doc.querySelector('#count')?.textContent).toBe('送信 0 回')
  form.requestSubmit()
  form.requestSubmit()
  expect(doc.querySelector('#count')?.textContent).toBe('送信 2 回')
})

it('distinguishes a missing key from empty and trimmed strings', () => {
  const doc = loadExample(examplesFor('js-830')[0])
  const form = doc.querySelector('form')!
  const field = form.querySelector('input')!
  field.value = '  本 を返す　'
  form.requestSubmit()
  expect(doc.querySelector('#raw')?.textContent).toContain('「  本 を返す　」')
  expect(doc.querySelector('#other')?.textContent).toContain('null')
  expect(doc.querySelector('#result')?.textContent).toContain('「本 を返す」')
  for (const value of ['', ' 　']) {
    field.value = value
    form.requestSubmit()
    expect(doc.querySelector('#result')?.textContent).toContain('「」')
    expect(doc.querySelector('#other')?.textContent).toContain('null')
  }
})

it('appends literal text, clears successful entries and rejects blanks without losing previous items', () => {
  const doc = loadExample(examplesFor('js-830')[1])
  const field = doc.querySelector('input')!
  const submit = doc.querySelector('button')!
  const items = () => [...doc.querySelectorAll('#tasks > li')].map(item => item.textContent)
  field.value = ' 本を返す '
  submit.click()
  expect(field.value).toBe('')
  submit.click()
  expect(items()).toEqual(['本を返す'])
  field.value = ' 　'
  submit.click()
  expect(doc.querySelector('#message')?.textContent).toContain('空白以外')
  expect(items()).toEqual(['本を返す'])
  field.value = '<b>見本</b>'
  submit.click()
  expect(items()).toEqual(['本を返す', '<b>見本</b>'])
  expect(doc.querySelector('#tasks b')).toBeNull()
  expect(doc.querySelector('#message')?.textContent).toBe('')
  expect(field.value).toBe('')
})

it('shows a worked code example in each answer and puts practice instructions outside the answer', () => {
  const exercises = EXPERIMENT_NODES.flatMap(node =>
    resolveLearningMaterial(node.id)!.sections.filter(section => section.answer))
  for (const exercise of exercises) {
    expect(exercise.answer!.some(block => block.kind === 'code'), exercise.title).toBe(true)
    expect(JSON.stringify(exercise.answer), exercise.title).not.toMatch(/実践のひな形|実践で確かめること|プレビューを実行/)
  }
})

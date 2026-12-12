// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest'
import { EXPERIMENT_NODES } from '../../domain/experimentCurriculum'
import { checkHtmlStructure } from '../practice/htmlStructureCheck'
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

it('keeps the 44 lessons and 19 numbered examples in order with one exercise per unit', () => {
  expect(EXPERIMENT_MATERIAL_VERSION).toBe('experiment-lessons/v6')
  const units = EXPERIMENT_NODES.map(node => resolveLearningMaterial(node.id)!)
  expect(units.map(unit => unit.sections.length)).toEqual([6, 5, 5, 5, 7, 6, 5, 5])
  const sections = units.flatMap(unit => unit.sections)
  expect(new Set(sections.map(section => section.sectionId)).size).toBe(44)
  const titles = sections.map(section => section.title.split('　').slice(1).join('　'))
  expect(new Set(titles).size).toBe(44)
  expect(titles).not.toContain('今回学ぶこと')
  expect(sections.filter(section => section.troubleshooting)).toHaveLength(11)
  expect(sections.filter(section => section.answer)).toHaveLength(8)
  const examples = units.flatMap(unit => examplesFor(unit.nodeId))
  expect(examples).toHaveLength(19)
  examples.forEach((example, index) => {
    expect(example.title.startsWith('見本' + String(index + 1).padStart(2, '0') + '　')).toBe(true)
  })
})

it.each(EXPERIMENT_NODES)('publishes concept-led material with valid preview examples for $id', node => {
  const material = resolveLearningMaterial(node.id)!
  expect(material.title).toBe(node.title)
  expect(material.sections[0].blocks[0].kind).toBe('paragraph')
  expect(material.sections.at(-1)?.answer?.length).toBeGreaterThan(0)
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

it('introduces the relationship between web pages, browsers and HTML before code', () => {
  const lesson = resolveLearningMaterial('html-800')!
  const intro = lesson.sections[0].blocks.flatMap(block => block.kind === 'paragraph' ? [block.content] : []).join(' ')
  expect(intro).toMatch(/ブラウザー/)
  expect(intro).toMatch(/HTML/)
  expect(lesson.sections[1].blocks.some(block => block.kind === 'list'
    && block.items.some(item => item.includes('Webサーバー')))).toBe(true)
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

// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest'
import { EXPERIMENT_NODE_IDS } from '../../domain/experimentCurriculum'
import { checkHtmlStructure } from '../practice/htmlStructureCheck'
import { EXPERIMENT_MATERIAL_VERSION, resolveLearningMaterial } from './pilotMaterials'
import type { LearningMaterialExample } from './types'

function examplesFor(nodeId: string): LearningMaterialExample[] {
  return resolveLearningMaterial(nodeId)!.sections.flatMap(section => section.blocks)
    .filter(block => block.kind === 'example')
}

function loadExample(example: LearningMaterialExample) {
  const template = document.createElement('template')
  template.innerHTML = example.html
  document.body.append(template.content)
  const script = document.createElement('script')
  script.textContent = example.javascript ?? ''
  document.body.append(script)
}

afterEach(() => document.body.replaceChildren())

it.each(EXPERIMENT_NODE_IDS)('publishes concept-led material with valid preview examples for %s', nodeId => {
  const material = resolveLearningMaterial(nodeId)!
  const examples = examplesFor(nodeId)
  expect(EXPERIMENT_MATERIAL_VERSION).toBe('experiment-lessons/v4')
  expect(material.sections.length).toBeGreaterThanOrEqual(4)
  expect(material.sections[0].title).toBe('今回学ぶこと')
  expect(material.sections[0].blocks[0].kind).toBe('paragraph')
  expect(material.references?.length).toBeGreaterThan(0)
  expect(examples.length).toBeGreaterThan(0)
  for (const example of examples) {
    expect(checkHtmlStructure(example.html), example.title).toEqual([])
  }
  const examplesWithoutPreview = material.sections.flatMap(section => section.blocks)
    .filter(block => block.kind === 'code' && block.language !== 'javascript')
  expect(examplesWithoutPreview).toEqual([])
})

it('introduces the relationship between web pages, browsers and HTML before code', () => {
  const lesson = resolveLearningMaterial('html-800')!
  const intro = lesson.sections[0].blocks.flatMap(block => block.kind === 'paragraph' ? [block.content] : []).join(' ')
  expect(intro).toMatch(/ブラウザー/)
  expect(intro).toMatch(/HTML/)
  expect(lesson.sections.slice(0, 2).flatMap(section => section.blocks)
    .some(block => block.kind === 'paragraph' && /サーバー/.test(block.content))).toBe(true)
})

it('lets learners compare form names, empty input and whitespace using the lesson example', () => {
  loadExample(examplesFor('js-830')[0])
  const form = document.querySelector('form')!
  const field = form.querySelector('input')!
  field.value = '  月 の 石  '
  form.requestSubmit()
  expect(document.querySelector('#label-by-name')?.textContent).toContain('  月 の 石  ')
  expect(document.querySelector('#label-by-id')?.textContent).toContain('null')
  expect(document.querySelector('#label-verdict')?.textContent).toContain('「月 の 石」')
  field.value = ' 　'
  form.requestSubmit()
  expect(document.querySelector('#label-verdict')?.textContent).toContain('文字がありません')
})

it('shows angle brackets as text while still rendering authored emphasis', () => {
  loadExample(examplesFor('js-830')[1])
  document.querySelector<HTMLButtonElement>('#place-card')!.click()
  const board = document.querySelector('#noticeboard')!
  expect(board.textContent).toBe('<em>星</em>')
  expect(board.querySelector('em')).toBeNull()
  expect(document.querySelector('em')?.textContent).toBe('星')
})

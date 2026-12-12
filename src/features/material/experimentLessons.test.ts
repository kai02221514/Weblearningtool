// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest'
import { resolveLearningMaterial } from './pilotMaterials'

afterEach(() => document.body.replaceChildren())

it('runs the published capstone example with the form, list and text from the lesson', () => {
  const lesson = resolveLearningMaterial('js-830')
  const formMarkup = lesson?.sections
    .find(section => section.sectionId === 'js-830-form-data')?.blocks
    .find(block => block.kind === 'code' && block.language === 'html')
  const behavior = lesson?.sections
    .find(section => section.sectionId === 'js-830-add')?.blocks
    .find(block => block.kind === 'code' && block.language === 'javascript')
  if (formMarkup?.kind !== 'code' || behavior?.kind !== 'code') {
    throw new Error('The published Todo example needs HTML and JavaScript blocks')
  }

  // Execute only the repository-authored lesson example in the test DOM.
  const template = document.createElement('template')
  template.innerHTML = formMarkup.content
  document.body.append(template.content)
  const script = document.createElement('script')
  script.textContent = behavior.content
  document.body.append(script)

  const form = document.querySelector('form')
  const button = form?.querySelector('button')
  const input = form?.querySelector('input')
  const list = document.querySelector('ul')
  if (!form || !button || !input || !list) throw new Error('The published example is missing a form control or a list')

  input.value = '  水をやる  '
  button.click()
  expect(list.children).toHaveLength(1)
  expect(list.firstElementChild?.textContent).toBe('水をやる')
  expect(input.value).toBe('')

  // requestSubmit uses the same form submit handler without a button click.
  input.value = '<b>見本</b>'
  form.requestSubmit()
  expect(list.children).toHaveLength(2)
  expect(list.lastElementChild?.textContent).toBe('<b>見本</b>')
  expect(list.querySelector('b')).toBeNull()
  expect(input.value).toBe('')

  button.click()
  input.value = ' 　'
  form.requestSubmit()
  expect(list.children).toHaveLength(2)
})

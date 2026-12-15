// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resolveLearningMaterial } from '../material/pilotMaterials'
import { chapters, check, lessons } from './model'
import { pauses } from './reflections'
import { Course } from './Course'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

function openLesson(id: string) {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#' + id)
  render(<Course />)
}

it.each(chapters)('keeps the original ids and separates the revised chapter $number from v13', chapter => {
  const fixed = resolveLearningMaterial(chapter.node.id)!
  const combined = chapters.filter(c => c.node.id === chapter.node.id).flatMap(c => c.material.sections)
  expect(combined.map(s => s.sectionId).sort()).toEqual(fixed.sections.map(s => s.sectionId).sort())
  for (const s of chapter.material.sections) {
    const original = fixed.sections.find(item => item.sectionId === s.sectionId)!
    expect(s.blocks).not.toEqual(original.blocks)
    expect(s.answer).toBeUndefined()
  }
  if (chapter.number !== 1) expect(fixed.sections.some(s => s.answer)).toBe(true)
  for (const group of chapter.groups) {
    const lengths = group.sections.map(s => s.section.blocks.reduce((sum, block) =>
      sum + (block.kind === 'paragraph' && !block.summary ? block.content.replace(/\*\*|`/g, '').length : 0), s.lesson?.explore?.replace(/`/g, '').length ?? 0))
    expect(lengths.every(n => n > 0)).toBe(true)
    if (group !== chapter.groups.at(-1)) expect(pauses[group.sections.at(-1)!.id]).toBeTruthy()
    console.info('説明文', chapter.number, group.name, lengths.join('・'), lengths.reduce((a, b) => a + b))
  }
})

it.each(lessons)('$id replaces just one part and explains every incorrect edit', lesson => {
  openLesson(lesson.id)
  const edit = screen.getByRole('combobox')
  const submit = screen.getByText('判定して実行する')
  expect(screen.getByText('考え方のヒント').closest('details')?.open).toBe(false)
  expect(screen.getByText('ヒントを読む').closest('details')?.open).toBe(false)
  expect(lesson.edit.choices.filter(choice => check(lesson, choice).state === 'correct')).toEqual(lesson.accept)
  const [before, after] = lesson.template.split('□')
  const sample = lesson.css ?? lesson.js ?? lesson.html
  const original = sample.slice(before.length, sample.length - after.length)
  expect(original).not.toContain('\n')
  expect(lesson.accept[0]).not.toBe(original)
  if (lesson.id === 'list') expect(lesson.template.replace('  □\n', '')).toBe(sample)
  else expect(before + original + after).toBe(sample)
  fireEvent.click(submit)
  expect(screen.getByText(/コードを選んでください/)).toBeTruthy()
  for (const value of lesson.edit.choices) {
    fireEvent.change(edit, { target: { value } })
    expect(screen.queryByTitle('実践の実行結果')).toBeNull()
    fireEvent.click(submit)
    const result = check(lesson, value)
    if (value === lesson.accept[0]) {
      expect(result.state).toBe('correct')
      expect(screen.getByTitle('実践の実行結果').getAttribute('srcdoc')).toContain(before + value + after)
    } else {
      expect(result.state).toBe('mistake')
      expect(screen.getByText(result.hint)).toBeTruthy()
      expect(screen.queryByTitle('実践の実行結果')).toBeNull()
    }
  }
})

it('illustrates the box after prediction and describes the two axes when switched by keyboard', async () => {
  openLesson('space')
  expect(screen.queryByText(/文字から外側まで/)).toBeNull()
  fireEvent.click(screen.getByText('見本を実行する'))
  expect(screen.getByText(/文字から外側まで/)).toBeTruthy()
  history.replaceState(null, '', '#axes')
  fireEvent(window, new Event('hashchange'))
  const column = screen.getByRole('button', { name: '縦並び（column）' })
  column.focus()
  await userEvent.setup().keyboard('{Enter}')
  expect(column.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText(/縦並びでは主軸が上下/)).toBeTruthy()
  fireEvent.click(screen.getByText('横並び（row）'))
  expect(screen.getByText(/横並びでは主軸が左右/)).toBeTruthy()
})

it('displays the actual result of all three selector repairs and keeps the choice on return', async () => {
  openLesson('5.7')
  for (const value of ['li', '#today', '.today']) {
    fireEvent.click(screen.getByRole('radio', { name: value }))
    expect(screen.queryByTitle('選んだセレクタの実行結果')).toBeNull()
    fireEvent.click(screen.getByText('選んだコードを実行する'))
    expect(screen.getByTitle('選んだセレクタの実行結果').getAttribute('srcdoc')).toContain(value + ' {')
    if (value === '.today') expect(screen.getByText(/正解です/)).toBeTruthy()
    else {
      fireEvent.click(screen.getByText('5.2でセレクタを復習する'))
      fireEvent.click(await screen.findByText('元の課題に戻る'))
      await screen.findByRole('radio', { name: value, checked: true })
    }
  }
})

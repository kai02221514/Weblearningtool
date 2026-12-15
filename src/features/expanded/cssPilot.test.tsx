// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resolveLearningMaterial } from '../material/pilotMaterials'
import { chapters, check } from './model'
import { layout } from './layout'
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

it('limits the new reading to the development CSS unit and lists its reading load', () => {
  const css = chapters[4]
  for (const chapter of chapters) {
    const fixed = resolveLearningMaterial(chapter.node.id)!
    if (chapter !== css) {
      expect(chapter.material).toEqual(fixed)
      continue
    }
    expect(css.material.sections.map(s => s.sectionId).sort()).toEqual(fixed.sections.map(s => s.sectionId).sort())
    expect(fixed.sections.find(s => s.sectionId === 'css-811-apply')!.answer).toBeDefined()
    expect(css.material.sections.find(s => s.sectionId === 'css-811-apply')!.answer).toBeUndefined()
  }
  expect(css.groups.map(g => g.sections.length)).toEqual([2, 1, 2, 3, 2, 1])
  expect(layout).toHaveLength(5)
  for (const group of css.groups) {
    const lengths = group.sections.map(s => s.section.blocks.reduce((sum, block) =>
      sum + (block.kind === 'paragraph' && !block.summary ? block.content.replace(/\*\*|`/g, '').length : 0), s.lesson?.explore?.replace(/`/g, '').length ?? 0))
    expect(lengths.every(n => n > 0)).toBe(true)
    console.info('第5章の説明文', group.name, lengths.join('・'), lengths.reduce((a, b) => a + b))
  }
})

it.each(layout)('$id replaces just one part and explains every incorrect edit', lesson => {
  openLesson(lesson.id)
  const edit = screen.getByRole('combobox')
  const submit = screen.getByText('判定して実行する')
  expect(screen.getByText('考え方のヒント').closest('details')?.open).toBe(false)
  expect(screen.getByText('ヒントを読む').closest('details')?.open).toBe(false)
  expect(lesson.edit!.choices.filter(choice => check(lesson, choice).state === 'correct')).toEqual(lesson.accept)
  const [before, after] = lesson.template.split('□')
  expect(lesson.css!.startsWith(before) && lesson.css!.endsWith(after)).toBe(true)
  expect(lesson.css!.slice(before.length, lesson.css!.length - after.length)).not.toContain('\n')
  fireEvent.click(submit)
  expect(screen.getByText(/コードを選んでください/)).toBeTruthy()
  for (const value of lesson.edit!.choices) {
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

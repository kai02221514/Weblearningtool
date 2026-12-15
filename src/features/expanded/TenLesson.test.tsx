// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LearningReflectionForm } from '../../components/LearningReflectionForm'
import { TEN_NODE_IDS } from '../../domain/tenCurriculum'
import * as practice from '../practice/experimentPracticeChallenges'
import { HTML_STRUCTURE_MAX_LENGTH } from '../practice/htmlStructureCheck'
import { TenLesson, TenPractice, TenPracticeSummary, TenReflectionPrompt } from './TenLesson'
import { chapters } from './model'
import { chapterPractice } from './practice'
import { reflections } from './reflections'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  history.replaceState(null, '', '/')
})

const lessonProps = () => ({ onDashboard: vi.fn(), onComplete: vi.fn(), onReview: vi.fn() })
const practiceProps = () => ({
  ...lessonProps(), canStartLearning: vi.fn((id: string) => id.length > 0), onExample: vi.fn(),
  onDraftChange: vi.fn(), onPracticeCheck: vi.fn(), onErrorCheck: vi.fn(),
  onErrorDisplay: vi.fn(), onHint: vi.fn(),
})

it('describes what learners can understand or do by the end of each chapter', () => {
  expect(chapters[0].goal).toBe('ボタンの文字、色、押した後の動きを、HTML・CSS・JavaScriptがどう分担しているのか理解する。')
  for (const chapter of chapters.slice(1)) {
    expect(chapter.goal).toMatch(/(?:できる|られる)。$/)
  }
})

it.each(chapters)('keeps chapter $number inside the lesson until its final section', chapter => {
  const props = lessonProps()
  history.replaceState(null, '', '#practice-10')
  const { container } = render(<TenLesson number={chapter.number} {...props} />)
  expect(screen.getByText(chapter.goal)).toBeTruthy()
  expect(screen.getByRole('tab', { name: 'テキスト形式', selected: true })).toBeTruthy()
  const headings = Array.from(container.querySelectorAll('[data-material-section] > h2'))
  expect(headings.map(h => h.textContent)).toEqual(chapter.sections.map(s => s.title))
  const contents = within(screen.getByRole('navigation', { name: '教材の目次' }))
  const links = within(contents.getByRole('list')).getAllByRole('link')
  expect(links.map(link => link.textContent)).toEqual(chapter.sections.map(s => s.title))
  fireEvent.click(links[1])
  expect(document.activeElement).toBe(headings[1])
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
  expect(document.activeElement).toBe(headings[0])
  fireEvent.keyDown(document.activeElement!, { key: '1' })
  expect(screen.getByRole('tab', { name: 'スライド形式', selected: true })).toBeTruthy()
  expect(screen.getByText(chapter.goal)).toBeTruthy()
  for (const [index, section] of chapter.sections.entries()) {
    expect(container.querySelector('.material-section > h2')?.textContent).toBe(section.title)
    expect(!!container.querySelector('.lab select')).toBe(!!section.lesson)
    expect(container.querySelector('a[href^="#"]')).toBeNull()
    expect(props.onComplete).not.toHaveBeenCalled()
    const navigation = within(screen.getByRole('tabpanel'))
    if (index < chapter.sections.length - 1) {
      expect(navigation.queryByRole('button', { name: '教材を完了して確認テストへ' })).toBeNull()
      fireEvent.click(navigation.getByRole('button', { name: '次へ' }))
    } else {
      fireEvent.click(navigation.getByRole('button', { name: '教材を完了して確認テストへ' }))
    }
  }
  expect(props.onComplete).toHaveBeenCalledOnce()
  expect(location.hash).toBe('#practice-10')
})

it('keeps the current section and answers across both formats and respects native keys', async () => {
  const user = userEvent.setup()
  const props = lessonProps()
  render(<TenLesson number={1} {...props} />)
  await user.click(screen.getByRole('link', { name: /^1\.4/ }))
  await user.keyboard('1')
  expect(document.activeElement).toBe(screen.getByRole('tabpanel'))
  expect(screen.getByText('4 / 5')).toBeTruthy()
  await user.click(screen.getByRole('button', { name: '次へ' }))
  await user.keyboard('{ArrowRight}2')
  expect(document.activeElement?.textContent).toBe(chapters[0].sections[4].title)
  const choice = () => screen.getByRole<HTMLInputElement>('radio', { name: 'JavaScript' })
  await user.click(choice())
  await user.click(screen.getByText('答え合わせ'))
  expect(screen.getByText('正解です。')).toBeTruthy()
  await user.click(screen.getByRole('tab', { name: 'スライド形式' }))
  expect(choice().checked).toBe(true)
  const picker = screen.getByLabelText('節を選ぶ')
  for (const key of ['1', '2', 'ArrowLeft', 'ArrowRight', 'Enter']) {
    expect(fireEvent.keyDown(picker, { key })).toBe(true)
  }
  expect(props.onComplete).not.toHaveBeenCalled()
  await user.keyboard('{ArrowLeft}{Enter}{Enter}')
  expect(props.onComplete).toHaveBeenCalledOnce()
})

it('returns from a text exercise to the exact heading and keeps the selected answer', async () => {
  const user = userEvent.setup()
  const props = lessonProps()
  render(<TenLesson number={1} {...props} />)
  await user.click(screen.getByRole('radio', { name: 'CSS' }))
  await user.click(screen.getByText('答え合わせ'))
  await user.click(screen.getByRole('button', { name: /^復習する 1\.4/ }))
  expect(document.activeElement?.textContent).toBe(chapters[0].sections[3].title)
  await user.click(screen.getByRole('button', { name: '元の練習に戻る' }))
  expect(document.activeElement?.textContent).toBe(chapters[0].sections[4].title)
  expect(screen.getByRole('radio', { name: 'CSS', checked: true })).toBeTruthy()
  expect(props.onReview).not.toHaveBeenCalled()
  expect(props.onComplete).not.toHaveBeenCalled()
})

it('keeps multiple text exercises independent on the same page', () => {
  const props = lessonProps()
  render(<TenLesson number={8} {...props} />)
  const groups = screen.getAllByRole('group').filter(g => g.tagName === 'FIELDSET')
  const choices = groups.map(g => within(g).queryAllByRole<HTMLInputElement>('radio')[0]).filter(Boolean)
  expect(choices.length).toBeGreaterThan(1)
  for (const radio of choices) fireEvent.click(radio)
  expect(choices.every(r => r.checked)).toBe(true)
  expect(props.onComplete).not.toHaveBeenCalled()
})

it('restricts a review dialog to the requested chapter and close action', () => {
  const props = lessonProps()
  render(<TenLesson number={6} section="5.7" {...props} canStartLearning={() => true} reviewReturnLabel="解説に戻る" />)
  expect(screen.queryByText('ダッシュボード')).toBeNull()
  expect(screen.queryByRole('navigation', { name: '単元の学習段階' })).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: '#today' }))
  fireEvent.click(screen.getByText('選んだコードを実行する'))
  expect(screen.queryByText('5.2でセレクタを復習する')).toBeNull()
  fireEvent.change(screen.getByLabelText(/節を選ぶ/), { target: { value: '5' } })
  expect(screen.queryByText(/確認テストへ/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '解説に戻る' }))
  expect(props.onComplete).toHaveBeenCalledOnce()
  expect(props.onDashboard).not.toHaveBeenCalled()
  expect(props.onReview).not.toHaveBeenCalled()
})

it('preserves answers across a local review and delegates only accessible prerequisite chapters', () => {
  const props = lessonProps()
  const view = render(<TenLesson number={6} section="axes" {...props} />)
  const token = screen.getByLabelText(/□ に入れるコード/)
  fireEvent.change(token, { target: { value: 'center' } })
  fireEvent.click(screen.getAllByRole('radio')[0])
  fireEvent.click(screen.getByText('答え合わせ'))
  fireEvent.click(screen.getByText(/復習する 6.4/))
  fireEvent.click(screen.getByText('元の練習に戻る'))
  expect((screen.getByLabelText(/□ に入れるコード/) as HTMLSelectElement).value).toBe('center')
  expect(props.onReview).not.toHaveBeenCalled()

  view.rerender(<TenLesson number={6} section="5.7" {...props} canStartLearning={id => id === 'css-912'} />)
  fireEvent.click(screen.getByRole('radio', { name: '#today' }))
  fireEvent.click(screen.getByText('選んだコードを実行する'))
  expect(screen.queryByText('5.2でセレクタを復習する')).toBeNull()
  view.rerender(<TenLesson number={6} section="5.7" {...props} canStartLearning={id => id === 'css-911'} />)
  fireEvent.click(screen.getByText('5.2でセレクタを復習する'))
  expect(props.onReview).toHaveBeenCalledWith('select', 5)
})

it.each([
  [6, 'HTML・CSSのコード', 'flex', '.tools { gap: 24px; }', '.tools { gap: ; }'],
  [10, 'HTML・JavaScriptのコード', 'render', 'list.textContent = "";', 'list.textContent = ;'],
] as const)('uses the chapter %i editor through review, preview and reflection', (number, label, section, solution, broken) => {
  const props = practiceProps()
  const view = render(<TenPractice number={number} {...props} />)
  const editor = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: label })
  const finish = () => screen.getByRole<HTMLButtonElement>('button', { name: '実践課題を完了して振り返りへ' })
  const checkbox = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /^プレビューを目視確認/ })
  const check = () => fireEvent.click(screen.getByText('条件を確認'))
  const preview = () => fireEvent.click(screen.getByText('プレビューを実行'))
  const challenge = chapterPractice(number)!
  const target = challenge.editSteps[0].target
  expect(screen.queryByRole('radio')).toBeNull()
  expect(editor().value).toBe(challenge.initialCode)
  fireEvent.click(screen.getByRole('button', { name: /行目へ$/ }))
  expect(document.activeElement).toBe(editor())
  expect(editor().selectionStart).toBe(challenge.initialCode.indexOf(target))
  check()
  preview()
  expect(checkbox().disabled).toBe(true)
  fireEvent.change(editor(), { target: { value: challenge.initialCode.replace(target, broken) } })
  check()
  preview()
  expect(screen.getByRole('region', { name: '基本コードチェック' })).toBeTruthy()
  expect(checkbox().disabled).toBe(true)
  const draft = challenge.initialCode.replace(target, solution)
  fireEvent.change(editor(), { target: { value: draft } })
  expect(props.onDraftChange).toHaveBeenLastCalledWith(draft)
  fireEvent.click(screen.getByText(/で書き方を確認$/))
  expect(props.onExample).toHaveBeenCalledWith(section, number)
  view.rerender(<TenLesson number={number} section={section} {...props} />)
  view.rerender(<TenPractice number={number} {...props} draftCode={draft} />)
  expect(editor().value).toBe(draft)
  expect(screen.queryByTitle('実践課題のプレビュー')).toBeNull()
  check()
  expect(checkbox().disabled).toBe(true)
  preview()
  const frame = screen.getByTitle('実践課題のプレビュー')
  expect(frame.getAttribute('sandbox')).toBe(number === 10 ? 'allow-scripts allow-forms' : '')
  expect(frame.getAttribute('srcdoc')).toContain("default-src 'none'")
  expect(frame.getAttribute('srcdoc')).toContain(solution)
  expect(finish().disabled).toBe(true)
  fireEvent.click(checkbox())
  fireEvent.click(finish())
  expect(props.onComplete).toHaveBeenCalledOnce()
  expect(props.onErrorCheck).not.toHaveBeenCalled()
  expect(props.onErrorDisplay).not.toHaveBeenCalled()
  view.rerender(<TenPracticeSummary number={number} code={draft} />)
  expect(screen.getByLabelText('完了時のコード').textContent).toBe(draft)
  expect(screen.queryByRole('button')).toBeNull()
  expect(view.container.querySelector('iframe')).toBeNull()
})

it.each([2, 3, 4, 5, 7, 8, 9])('keeps the chapter %i editor and example separate from the seven diagnostic IDs', number => {
  const props = practiceProps()
  render(<TenPractice number={number} {...props} />)
  fireEvent.click(screen.getByText(/で書き方を確認$/))
  expect(props.onExample).toHaveBeenCalledWith(expect.any(String), number)
  expect(props.onReview).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('条件を確認'))
  expect(props.onPracticeCheck).toHaveBeenCalledOnce()
  const checks = props.onPracticeCheck.mock.calls[0][0]
  expect(checks).toHaveLength(number <= 3 ? 0 : number >= 8 ? 2 : 1)
  for (const check of checks) expect(props.onErrorCheck).toHaveBeenCalledWith(check.errorId, check.status)
  if (checks.length) {
    expect(props.onErrorDisplay).toHaveBeenCalledWith(expect.objectContaining({ origin: 'seeded', review_shown: true }))
  }
  for (const [node] of props.canStartLearning.mock.calls) expect(TEN_NODE_IDS).toContain(node)
})

it('distinguishes the chapter 8 submit listener from cancelling the default action', () => {
  const props = practiceProps()
  render(<TenPractice number={8} {...props} />)
  fireEvent.click(screen.getByText('条件を確認'))
  fireEvent.click(screen.getByRole('button', { name: '8.4を復習する' }))
  expect(props.onReview).toHaveBeenLastCalledWith('7.4', 8)

  const draft = chapterPractice(8)!.initialCode.replace('taskForm.addEventListener("submit"', 'submitButton.addEventListener("click"')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: draft } })
  fireEvent.click(screen.getByText('条件を確認'))
  expect(props.onErrorCheck).toHaveBeenCalledWith('E_EXP_JS_EVENT_BINDING', 'detected')
  fireEvent.click(screen.getByRole('button', { name: '8.2を復習する' }))
  expect(props.onReview).toHaveBeenLastCalledWith('7.2', 8)
})

it('leaves Enter on a disclosure to the browser instead of focusing the reflection submit button', () => {
  const onComplete = vi.fn()
  render(<LearningReflectionForm currentNodeName={chapters[5].title} learningObjective={chapters[5].goal}
    showPersonalReflection={false} metacognition={{ nodeId: 'css-912' }} onComplete={onComplete} onDashboard={vi.fn()}
    prompt={<TenReflectionPrompt number={6} onReview={vi.fn()} />} />)
  for (const summary of [screen.getByText('説明の例を読む'), screen.getByText(/^応用課題（任意）/)]) {
    summary.focus()
    // jsdom has no native keyboard activation for summary. Check the event is not cancelled.
    expect(fireEvent.keyDown(summary, { key: 'Enter' })).toBe(true)
    expect(document.activeElement).toBe(summary)
  }
  expect(onComplete).not.toHaveBeenCalled()
})

it('routes the section, chapter and edited code through support without collecting a second attempt', () => {
  const props = practiceProps()
  const draft = chapterPractice(9)!.initialCode.replace('item.textContent', 'item.innerHTML').replace('get("text")', 'get("task")')
  const view = render(<TenPractice number={9} {...props} />)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: draft } })
  expect(props.onDraftChange).toHaveBeenLastCalledWith(draft)
  fireEvent.click(screen.getByText('条件を確認'))
  fireEvent.click(screen.getByText('9.4を復習する'))
  expect(props.onReview).toHaveBeenCalledWith('8.4', 9)
  fireEvent.click(screen.getByText('3.4を復習する'))
  expect(props.onReview).toHaveBeenCalledWith('3.4', 3)
  const back = vi.fn()
  view.rerender(<TenLesson number={9} section="8.4" {...props} onReturnToPractice={back} />)
  fireEvent.click(screen.getByText('元の実践課題に戻る'))
  expect(back).toHaveBeenCalledOnce()
  expect(props.onComplete).not.toHaveBeenCalled()
  view.rerender(<TenPractice number={9} {...props} draftCode={draft} />)
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe(draft)
  expect(props.onPracticeCheck).toHaveBeenCalledOnce()
})

it.each(chapters)('does not submit reflection from the chapter $number prompt or optional exercise', ({ number }) => {
  const submit = vi.fn()
  const onReview = vi.fn()
  const { container } = render(<form onSubmit={submit}><TenReflectionPrompt number={number}
    onReview={onReview} canStartLearning={id => TEN_NODE_IDS[number - 1] === id} /></form>)
  expect(screen.getByText(reflections[number].question)).toBeTruthy()
  expect(!!container.querySelector('.transfer')).toBe([4, 6, 10].includes(number))
  for (const button of container.querySelectorAll('button')) expect(button.type).toBe('button')
  fireEvent.click(screen.getByText(/^復習する/))
  expect(onReview).toHaveBeenCalledWith(reflections[number].review, number)
  expect(submit).not.toHaveBeenCalled()
})

it('defers chapter 2 conditions until a broken closing tag is repaired and checked again', () => {
  const evaluate = vi.spyOn(practice, 'evaluateExperimentPracticeCode')
  const props = practiceProps()
  const broken = chapterPractice(2)!.initialCode.replace('<!-- pを書く -->', '<p>sssss</p')
  render(<TenPractice number={2} {...props} draftCode={broken} />)
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
  const check = () => fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
  const edit = (value: string) => fireEvent.change(editor, { target: { value } })
  const preview = () => fireEvent.click(screen.getByRole('button', { name: 'プレビューを実行' }))
  const visual = screen.getByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
  const complete = screen.getByRole<HTMLButtonElement>('button', { name: '実践課題を完了して振り返りへ' })

  check()
  expect(evaluate).not.toHaveBeenCalled()
  expect(props.onPracticeCheck).toHaveBeenCalledExactlyOnceWith([])
  expect(props.onErrorDisplay).not.toHaveBeenCalled()
  expect(screen.getByText('コードの指摘 1件')).toBeTruthy()
  expect(screen.getByText(/構文の誤りを直してもう一度「条件を確認」を押すと、自動確認/)).toBeTruthy()
  expect(screen.getByText('自動確認の項目（保留中）')).toBeTruthy()
  expect(screen.getAllByText('未確認')).toHaveLength(5)
  expect(screen.queryByText(/未達成/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '9行 13列へ' }))
  expect(document.activeElement).toBe(editor)
  expect(editor.selectionStart).toBe(broken.indexOf('</p'))
  fireEvent.click(screen.getByRole('button', { name: '2.2を復習する' }))
  expect(props.onReview).toHaveBeenCalledWith('tags', 2)
  preview()
  expect(visual.disabled).toBe(true)
  expect(complete.disabled).toBe(true)

  edit(broken.replace('sssss</p', '</p>'))
  expect(evaluate).not.toHaveBeenCalled()
  check()
  expect(screen.queryByText(/保留/)).toBeNull()
  expect(screen.getByText('自動確認の項目（4 / 5）')).toBeTruthy()
  const unmet = screen.getByRole('region', { name: '未達成の条件' })
  expect(within(unmet).getAllByRole('listitem')).toHaveLength(1)
  expect(unmet.textContent).toContain('説明')

  edit(broken.replace('</p', '</p>'))
  check()
  expect(screen.queryByText(/未達成/)).toBeNull()
  expect(screen.getByText('自動確認の項目（5 / 5）')).toBeTruthy()
  preview()
  fireEvent.click(visual)
  expect(complete.disabled).toBe(false)

  edit(broken)
  check()
  expect(evaluate).toHaveBeenCalledTimes(2)
  expect(props.onPracticeCheck).toHaveBeenCalledTimes(4)
  expect(screen.getByText('自動確認の項目（保留中）')).toBeTruthy()
  expect(visual.checked).toBe(false)
  expect(complete.disabled).toBe(true)
})

it('distinguishes malformed closing tags from omitted end tags the exercise needs to read', () => {
  const evaluate = vi.spyOn(practice, 'evaluateExperimentPracticeCode')
  const paragraph = (text: string) => chapterPractice(2)!.initialCode.replace('<!-- pを書く -->', text)
  render(<TenPractice number={2} {...practiceProps()} draftCode={paragraph('<p>説明</ p>')} />)
  const editor = screen.getByRole('textbox')
  const check = () => fireEvent.click(screen.getByText('条件を確認'))

  check()
  expect(evaluate).not.toHaveBeenCalled()
  expect(screen.getByText(/直後にタグ名を書いて/)).toBeTruthy()
  expect(screen.getByText(/構文の誤りを直して/)).toBeTruthy()
  expect(screen.queryByText(/未達成/)).toBeNull()
  expect(screen.getAllByText('未確認')).toHaveLength(5)

  fireEvent.change(editor, { target: { value: paragraph('<p>説明') } })
  check()
  expect(screen.getByText(/終了タグを省略せずに書き/)).toBeTruthy()
  expect(screen.queryByText('チェックの詳細')).toBeNull()
  expect(screen.getByText('自動確認の項目（保留中）')).toBeTruthy()
  expect(screen.getAllByText('未確認')).toHaveLength(5)
  expect(screen.queryByText(/構文の誤り|未達成|続けて「プレビューを実行」/)).toBeNull()
  fireEvent.click(screen.getByText('プレビューを実行'))
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ }).disabled).toBe(true)
  expect(screen.queryByText('コードに指摘はありません。')).toBeNull()

  fireEvent.change(editor, { target: { value: paragraph('<p>説明</p>') } })
  check()
  expect(screen.getByText('自動確認の項目（5 / 5）')).toBeTruthy()
  expect(screen.queryByText(/保留/)).toBeNull()
})

it('evaluates chapter 2 conditions when a missing DOM target only needs advice', () => {
  const draft = chapterPractice(2)!.initialCode.replace('<!-- pを書く -->', '<p>説明</p><script>document.getElementById("absent")</script>')
  render(<TenPractice number={2} {...practiceProps()} draftCode={draft} />)
  fireEvent.click(screen.getByText('条件を確認'))
  const diagnostics = screen.getByRole('region', { name: '基本コードチェック' })
  expect(within(diagnostics).getByText(/absent/)).toBeTruthy()
  expect(screen.queryByText(/保留/)).toBeNull()
  expect(screen.getByText('自動確認の項目（5 / 5）')).toBeTruthy()
})

it('keeps an oversized draft unassessed and gives the length limit instead of a syntax error', () => {
  const evaluate = vi.spyOn(practice, 'evaluateExperimentPracticeCode')
  const draft = chapterPractice(2)!.initialCode.padEnd(HTML_STRUCTURE_MAX_LENGTH + 1)
  render(<TenPractice number={2} {...practiceProps()} draftCode={draft} />)
  fireEvent.click(screen.getByText('条件を確認'))
  expect(evaluate).not.toHaveBeenCalled()
  expect(screen.getByText(/文字数を減らして/)).toBeTruthy()
  expect(screen.getByText('自動確認の項目（保留中）')).toBeTruthy()
  expect(screen.queryByText(/構文の誤り|未達成/)).toBeNull()
})

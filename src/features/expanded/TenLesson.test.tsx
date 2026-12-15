// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { LearningReflectionForm } from '../../components/LearningReflectionForm'
import { TEN_NODE_IDS } from '../../domain/tenCurriculum'
import { TenLesson, TenPractice, TenPracticeSummary, TenReflectionPrompt } from './TenLesson'
import { chapters } from './model'
import { chapterPractice } from './practice'
import { reflections } from './reflections'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

const lessonProps = () => ({ onDashboard: vi.fn(), onComplete: vi.fn(), onReview: vi.fn() })
const practiceProps = () => ({
  ...lessonProps(), canStartLearning: vi.fn((id: string) => id.length > 0), onExample: vi.fn(),
  onDraftChange: vi.fn(), onPracticeCheck: vi.fn(), onErrorCheck: vi.fn(),
  onErrorDisplay: vi.fn(), onHint: vi.fn(),
})

it.each(chapters)('keeps chapter $number inside the lesson until its final section', chapter => {
  const props = lessonProps()
  history.replaceState(null, '', '#practice-10')
  const { container } = render(<TenLesson number={chapter.number} {...props} />)
  expect(screen.getByText(chapter.goal)).toBeTruthy()
  for (const [index, section] of chapter.sections.entries()) {
    expect(container.querySelector('.material-section > h2')?.textContent).toBe(section.title)
    expect(!!container.querySelector('.lab select')).toBe(!!section.lesson)
    expect(container.querySelector('a[href^="#"]')).toBeNull()
    expect(props.onComplete).not.toHaveBeenCalled()
    const navigation = within(screen.getByRole('navigation', { name: '節の移動' }))
    if (index < chapter.sections.length - 1) {
      expect(navigation.queryByText(/確認テスト/)).toBeNull()
      fireEvent.click(navigation.getByRole('button', { name: /^次へ/ }))
    } else {
      fireEvent.click(navigation.getByRole('button', { name: '教材を完了して確認テストへ' }))
    }
  }
  expect(props.onComplete).toHaveBeenCalledOnce()
  expect(location.hash).toBe('#practice-10')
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
  [1, '<button>下書きを保存</button>'], [6, '.tools'], [10, 'list.textContent = "";'],
] as const)('keeps chapter %i choices local and separates them from the editor checks', (number, choice) => {
  const props = practiceProps()
  const view = render(<TenPractice number={number} {...props} />)
  fireEvent.click(screen.getByText('ヒントを読む'))
  fireEvent.click(screen.getByRole('radio', { name: choice }))
  expect(props.onDraftChange).toHaveBeenLastCalledWith(choice)
  fireEvent.click(screen.getByText('判定して実行する'))
  fireEvent.click(screen.getByText('振り返りへ進む'))
  expect(props.onComplete).toHaveBeenCalledOnce()
  for (const callback of [props.onPracticeCheck, props.onErrorCheck, props.onHint, props.onErrorDisplay]) {
    expect(callback).not.toHaveBeenCalled()
  }
  view.rerender(<TenPracticeSummary number={number} code={choice} />)
  expect(screen.getByLabelText('選んだコード').textContent).toBe(choice)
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

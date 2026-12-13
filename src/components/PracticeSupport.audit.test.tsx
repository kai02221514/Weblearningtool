// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import appHtml from '../../index.html?raw'
import { EXPERIMENT_INTRO_ID, EXPERIMENT_NODE_IDS, experimentLearningNodes } from '../domain/experimentCurriculum'
import { getMvpLearningNodes, MVP_NODE_IDS, type MvpNodeId } from '../domain/mvpScope'
import { getExperimentPracticeChallenge } from '../features/practice/experimentPracticeChallenges'
import { getPilotPracticeChallenge } from '../features/practice/pilotPracticeChallenges'
import { ExperimentPractice } from './ExperimentPractice'
import { LearningFlowProgress } from './LearningFlowProgress'
import { LearningReview } from './LearningReview'
import { PracticeChallenge } from './PracticeChallenge'

const completeLabel = '実践課題を完了して振り返りへ'
const checkLabel = '条件を確認'
const previewLabel = 'プレビューを実行'
const supportedPanels = ['課題内容', '完了条件', 'コードのチェック', '関連リソース']

const legacySolutions: Record<MvpNodeId, (source: string) => string> = {
  'html-000': source => source.replace('<h1></h1>', '<h1>お知らせ</h1>'),
  'html-010': source => source.replace('<!-- title要素を追加してください -->', '<title>案内</title>')
    .replace('<!-- p要素で自己紹介を書いてください -->', '<p>こんにちは</p>'),
  'html-020': source => source.replace('<!-- 最初の段落を閉じて区切りを追加 -->', '</p><hr>'),
  'html-021': source => source.replace('重要</p></strong>', '重要</strong></p>'),
  'html-022': source => source.replace('href="#intro"', 'href="#contact"'),
  'html-031': source => source.replace('<h2>タグの基本</h2>', '<h3>タグの基本</h3>'),
  'html-040': source => source.replace('<ul>', '<ol>').replace('</ul>', '</ol>')
    .replace('<p>練習問題を解く</p>', '<li>練習問題を解く</li>'),
  'css-000': source => source.replace('color: blue', 'color: green'),
  'css-010': source => source.replace(' style="color: blue;"', '')
    .replace('</head>', '<style>p { color: blue; }</style></head>'),
  'css-011': source => source.replace('color = blue', 'color: blue;')
    .replace('font-size: 20px', 'font-size: 20px;'),
  'css-020': source => source.replace('#notice', '.notice'),
  'css-060': source => source.replace('padding: 0', 'padding: 16px').replace('margin: 0', 'margin: 24px'),
}

const practiceIds = EXPERIMENT_NODE_IDS.filter(id => id !== EXPERIMENT_INTRO_ID)
const experimentSolutions: Record<typeof practiceIds[number], (source: string) => string> = {
  'html-810': source => source.replace('<!-- titleを書く -->', '<title>やること</title>')
    .replace('<!-- h1を書く -->', '<h1>今日のやること</h1>')
    .replace('<!-- pを書く -->', '<p>今日の案内</p>'),
  'html-840': source => source.replace('<!-- liを1つ追加する -->', '<li>課題を試す</li>'),
  'html-880': source => source.replace('id="task-text"', 'id="task-text" name="task"'),
  'css-811': source => source.replace('color: navy', 'color: navy;'),
  'js-810': source => source.replace('#task-txt', '#task-text'),
  'js-820': source => source.replace('submitButton.addEventListener("click"', 'taskForm.addEventListener("submit"')
    .replace('// ここでフォームの標準送信を取り消す', 'event.preventDefault();'),
  'js-830': source => source.replace('.get("text")', '.get("task")')
    .replace('item.innerHTML', 'item.textContent'),
}

function clickButton(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function completionButton() {
  return screen.getByRole<HTMLButtonElement>('button', { name: completeLabel })
}

function expectSupportPanels(title: string, description: string) {
  expect(screen.getByRole('heading', { name: title })).toBeTruthy()
  expect(screen.getAllByText(description, { exact: true }).length).toBeGreaterThan(0)
  for (const name of supportedPanels) expect(screen.getByText(name, { exact: true })).toBeTruthy()
}

function checkRelatedResource(
  nodes: readonly { id: string; title: string; prerequisites: readonly string[] }[],
  unitId: string,
  onStartLearning: ReturnType<typeof vi.fn>,
) {
  const currentUnit = nodes.find(node => node.id === unitId)!
  const prerequisite = nodes.find(node => node.id === currentUnit.prerequisites[0])
  if (!prerequisite) {
    expect(screen.getByText(/前提単元.*ありません/)).toBeTruthy()
    return
  }

  const summary = screen.getAllByText(prerequisite.title, { exact: true }).find(element => element.matches('summary'))
  expect(summary).toBeDefined()
  const disclosure = summary!.closest('details')!
  fireEvent.click(summary!)
  expect(disclosure.open).toBe(true)
  fireEvent.click(within(disclosure).getByRole('button', { name: 'この単元を復習する' }))
  expect(onStartLearning).toHaveBeenCalledWith(prerequisite.id)
}

function confirmPreview(count: number) {
  const checkboxes = screen.getAllByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
  expect(checkboxes).toHaveLength(count)
  expect(completionButton().disabled).toBe(true)
  for (const checkbox of checkboxes) {
    expect(checkbox.disabled).toBe(false)
    fireEvent.click(checkbox)
  }
  expect(completionButton().disabled).toBe(false)
  clickButton(completeLabel)
}

afterEach(cleanup)

it('keeps the standard practice preview isolated and preserves offline markup', () => {
  const source = '<!doctype html><a href="#contact">連絡先へ</a><h2 id="contact">連絡先</h2>'
    + '<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAICTAEAOw==" alt="例の画像">'
  render(<PracticeChallenge nodeId="html-022" initialCode={source} onComplete={vi.fn()} onDashboard={vi.fn()} />)

  const frame = screen.getByTitle('Code Preview')
  expect(frame.getAttribute('sandbox')).toBe('')
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
  const preview = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html')
  expect(preview.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toBe(
    "default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri about:",
  )
  expect(preview.querySelector('meta[name="referrer"]')?.getAttribute('content')).toBe('no-referrer')
  expect(preview.querySelector('base')?.getAttribute('href')).toBe('about:srcdoc')
  expect(preview.querySelector('a')?.getAttribute('href')).toBe('#contact')
  expect(preview.querySelector('#contact')?.textContent).toBe('連絡先')
  expect(preview.querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/gif/)
  expect(preview.querySelector('img')?.getAttribute('alt')).toBe('例の画像')
})

it('disallows separate documents in the app frames', () => {
  const entry = new DOMParser().parseFromString(appHtml, 'text/html')
  expect(entry.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content')).toBe("frame-src 'none'")
})

it('explains a locked resource in the standard curriculum', () => {
  const onStartLearning = vi.fn()
  render(<PracticeChallenge nodeId="html-040" onComplete={vi.fn()} onDashboard={vi.fn()}
    onStartLearning={onStartLearning} canStartLearning={() => false} />)
  const resources = screen.getByRole('region', { name: '関連リソース' })
  const summary = resources.querySelector('summary')!
  fireEvent.click(summary)
  const disclosure = summary.closest('details')!
  expect(within(disclosure).getByText('前提単元を完了すると開けます。')).toBeTruthy()
  expect(within(disclosure).queryByRole('button', { name: 'この単元を復習する' })).toBeNull()
  expect(onStartLearning).not.toHaveBeenCalled()
})

it('omits locked resource entries in the experiment curriculum', () => {
  render(<ExperimentPractice challenge={getExperimentPracticeChallenge('js-830')!}
    onComplete={vi.fn()} onDashboard={vi.fn()} onStartLearning={vi.fn()} canStartLearning={() => false}
    onErrorCheck={vi.fn()} onDraftChange={vi.fn()} />)
  const resources = screen.getByRole('region', { name: '関連リソース' })
  expect(resources.querySelector('summary')).toBeNull()
  expect(within(resources).getByText('今開ける関連単元はありません。')).toBeTruthy()
})

describe('practice support in the standard curriculum', () => {
  it.each(MVP_NODE_IDS)('%s displays all support and completes its worked example', nodeId => {
    const challenge = getPilotPracticeChallenge(nodeId)!
    const onComplete = vi.fn()
    const onStartLearning = vi.fn()
    const onErrorCheck = vi.fn()
    render(<PracticeChallenge nodeId={nodeId} onComplete={onComplete} onDashboard={vi.fn()}
      onStartLearning={onStartLearning} canStartLearning={() => true} onErrorCheck={onErrorCheck} />)

    expectSupportPanels(challenge.title, challenge.description)
    checkRelatedResource(getMvpLearningNodes(), nodeId, onStartLearning)
    expect(completionButton().disabled).toBe(true)
    if (nodeId === 'html-040') expect(screen.getByText(/リストの項目は.*li.*で囲みます/)).toBeTruthy()

    const solution = legacySolutions[nodeId](challenge.initialCode)
    expect(solution).not.toBe(challenge.initialCode)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: solution } })
    clickButton(checkLabel)
    confirmPreview(challenge.completionConditions.filter(condition => condition.mode === 'display-only').length)
    expect(onComplete).toHaveBeenCalledTimes(1)
    if (nodeId === 'html-021') expect(onErrorCheck).toHaveBeenLastCalledWith('E_HTML_INVALID_NESTING', 'corrected')
    if (nodeId === 'css-011') expect(onErrorCheck).toHaveBeenLastCalledWith('E_CSS_SYNTAX_MISSING_SEMICOLON', 'corrected')
  })

  it('accepts compatible markup while identifying an image without alt', () => {
    render(<PracticeChallenge nodeId="html-000" onComplete={vi.fn()} onDashboard={vi.fn()} />)
    const editor = screen.getByRole('textbox')
    const body = '<h1>What\'s next?</h1><img title="説明 > 追加" alt = "図" src="file.png">'
    const source = '<!doctype HTML><HTML><HEAD ><title>案内</title></HEAD><BODY>' + body + '</BODY></HTML>'
    fireEvent.change(editor, { target: { value: source } })
    expect(screen.queryByText(/宣言がありません|セクションが必要|引用符が正しく閉じられていません|img.*alt属性を追加/)).toBeNull()
    fireEvent.change(editor, { target: { value: source.replace('alt =', 'data-alt =') } })
    expect(screen.getByText(/img.*alt属性を追加/)).toBeTruthy()
  })
})

describe('practice support in the experimental curriculum', () => {
  it('reviews the same instructions with the completed code and no editor actions', () => {
    const challenge = getExperimentPracticeChallenge('js-830')!
    const solution = experimentSolutions['js-830'](challenge.initialCode)
    render(
      <LearningReview nodeId={challenge.nodeId} nodeName={challenge.title} code={solution} attempts={[]} locked={false}>
        <LearningFlowProgress currentStep="reflection" nodeId={challenge.nodeId} />
      </LearningReview>,
    )
    clickButton('実践課題を見返す')
    const review = within(screen.getByRole('dialog'))
    const edits = review.getByRole('list', { name: 'ひな形で編集する場所' })
    expect(edits.textContent).toContain('get("text")')
    expect(within(edits).queryByRole('button')).toBeNull()
    expect(review.getByRole('list', { name: 'プレビューで確かめること' }).textContent).toContain('<b>見本</b>')
    expect(review.getByLabelText('完了時のコード').textContent).toBe(solution)
  })

  it.each(practiceIds)('%s links steps to the current draft and keeps expanded preview instructions open', nodeId => {
    const challenge = getExperimentPracticeChallenge(nodeId)!
    const onDraftChange = vi.fn()
    const onPracticeCheck = vi.fn()
    render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
      onStartLearning={vi.fn()} canStartLearning={() => true} onErrorCheck={vi.fn()}
      onDraftChange={onDraftChange} onPracticeCheck={onPracticeCheck} />)

    const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
    const edits = screen.getByRole('list', { name: 'ひな形で編集する場所' })
    const summary = screen.getByText('プレビューの確認手順')
    const steps = summary.closest('details')!
    expect(steps.open).toBe(false)
    fireEvent.click(summary)
    expect(steps.open).toBe(true)
    const trials = screen.getByRole('list', { name: 'プレビューで確かめること' })
    expect(edits.tagName).toBe('OL')
    expect(trials.tagName).toBe('OL')
    expect(within(trials).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(within(edits).getAllByRole('button')).toHaveLength(challenge.editSteps.length)
    for (const { target, cursor } of challenge.editSteps) {
      const offset = editor.value.indexOf(target)
      expect(offset).toBeGreaterThanOrEqual(0)
      const line = editor.value.slice(0, offset).split('\n').length
      fireEvent.click(within(edits).getByRole('button', { name: line + '行目へ' }))
      expect(document.activeElement).toBe(editor)
      expect(editor.selectionStart).toBe(cursor === 'after' ? offset + target.length : offset)
      expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe(cursor === 'select' ? target : '')
    }
    expect(onDraftChange).not.toHaveBeenCalled()
    expect(onPracticeCheck).not.toHaveBeenCalled()
    clickButton(previewLabel)
    expect(steps.open).toBe(true)
    expect(screen.getByRole('list', { name: 'プレビューで確かめること' })).toBe(trials)
  })

  it('selects the entire HTML note and reports missing elements until the draft is complete', () => {
    const challenge = getExperimentPracticeChallenge('html-810')!
    render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
      onStartLearning={vi.fn()} canStartLearning={() => true} onErrorCheck={vi.fn()} onDraftChange={vi.fn()} />)
    const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
    const automatic = screen.getByText('自動確認の項目（0 / 5）').closest('details')!
    expect(automatic.open).toBe(false)
    clickButton('5行目へ')
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe('<!-- titleを書く -->')
    const draft = editor.value.replace('<!-- titleを書く -->', '<title>用事</title>\n')
    fireEvent.change(editor, { target: { value: draft } })
    expect(screen.queryByRole('button', { name: '5行目へ' })).toBeNull()
    clickButton('9行目へ')
    expect(editor.value.slice(editor.selectionStart, editor.selectionEnd)).toBe('<!-- h1を書く -->')
    clickButton(checkLabel)
    expect(screen.getByText('コードの指摘 2件')).toBeTruthy()
    expect(within(automatic).getByText('自動確認の項目（3 / 5）')).toBeTruthy()
    expect(automatic.open).toBe(false)
    const unmet = screen.getByRole('region', { name: '未達成の条件' })
    expect(unmet.closest('details')?.open).toBe(true)
    expect(within(unmet).getAllByRole('listitem')).toHaveLength(2)
    expect(unmet.textContent).toContain('見出し')
    expect(unmet.textContent).toContain('説明')
    expect(unmet.textContent).not.toContain('題名')
    fireEvent.change(editor, { target: { value: draft + '<!-- h1を書く -->' } })
    expect(screen.queryByRole('button', { name: '9行目へ' })).toBeNull()
    expect(screen.queryByRole('region', { name: '未達成の条件' })).toBeNull()
  })

  it.each(practiceIds)('%s displays all support and completes its worked example', nodeId => {
    const challenge = getExperimentPracticeChallenge(nodeId)!
    const onComplete = vi.fn()
    const onStartLearning = vi.fn()
    const onErrorCheck = vi.fn()
    render(<ExperimentPractice challenge={challenge} onComplete={onComplete} onDashboard={vi.fn()}
      onStartLearning={onStartLearning} canStartLearning={() => true} onErrorCheck={onErrorCheck} onDraftChange={vi.fn()} />)

    expectSupportPanels(challenge.title, challenge.description)
    checkRelatedResource(experimentLearningNodes, nodeId, onStartLearning)
    expect(completionButton().disabled).toBe(true)
    clickButton(checkLabel)
    for (const { errorId } of challenge.expectedErrors) {
      if (errorId !== 'E_EXP_JS_PREVENT_DEFAULT') expect(onErrorCheck).toHaveBeenCalledWith(errorId, 'detected')
    }

    const solution = experimentSolutions[nodeId](challenge.initialCode)
    expect(solution).not.toBe(challenge.initialCode)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: solution } })
    clickButton(checkLabel)
    for (const { errorId } of challenge.expectedErrors) expect(onErrorCheck).toHaveBeenCalledWith(errorId, 'corrected')
    expect(screen.getByText('チェックの詳細').closest('details')?.open).toBe(false)
    expect(screen.getByText(/「プレビューを実行」を押してください/)).toBeTruthy()
    expect(screen.getAllByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
      .every(checkbox => checkbox.disabled)).toBe(true)
    clickButton(previewLabel)
    const frame = screen.getByTitle('実践課題のプレビュー')
    const isJavaScript = nodeId.startsWith('js-')
    expect(frame.getAttribute('sandbox')).toBe(isJavaScript ? 'allow-scripts allow-forms' : nodeId === 'html-880' ? 'allow-forms' : '')
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(frame.getAttribute('srcdoc')).toContain(isJavaScript ? "script-src 'unsafe-inline'" : "script-src 'none'")
    expect(frame.getAttribute('srcdoc')).toContain("form-action 'none'")
    confirmPreview(challenge.completionConditions.filter(condition => condition.mode === 'display-only').length)
    expect(onComplete).toHaveBeenCalledTimes(1)
  })

  it('revokes visual confirmation on a runtime error and requires a corrected preview', () => {
    const challenge = getExperimentPracticeChallenge('js-810')!
    const solution = experimentSolutions['js-810'](challenge.initialCode)
    const onComplete = vi.fn()
    const onErrorCheck = vi.fn()
    const onErrorDisplay = vi.fn()
    render(<ExperimentPractice challenge={challenge} onComplete={onComplete} onDashboard={vi.fn()}
      draftCode={solution.replace('taskInput.value', 'taskInpt.value')}
      onStartLearning={vi.fn()} canStartLearning={() => true} onDraftChange={vi.fn()}
      onErrorCheck={onErrorCheck} onErrorDisplay={onErrorDisplay} />)

    function previewIdentity() {
      const frame = screen.getByTitle<HTMLIFrameElement>('実践課題のプレビュー')
      const channel = /channel: "([^"]+)"/.exec(frame.srcdoc)?.[1]
      expect(channel).toBeTruthy()
      return { source: frame.contentWindow, channel }
    }

    function report({ source, channel }: ReturnType<typeof previewIdentity>) {
      fireEvent(window, new MessageEvent('message', {
        origin: 'null', source,
        data: { type: 'practice-preview-error', channel, name: 'ReferenceError', line: 18, column: 9 },
      }))
    }

    clickButton(checkLabel)
    clickButton(previewLabel)
    const first = previewIdentity()
    const checkbox = screen.getByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
    fireEvent.click(checkbox)
    expect(completionButton().disabled).toBe(false)
    onErrorCheck.mockClear()
    report(first)
    expect(checkbox.checked).toBe(false)
    expect(checkbox.disabled).toBe(true)
    expect(completionButton().disabled).toBe(true)
    expect(screen.getByText(/実行エラーを直して/)).toBeTruthy()
    expect(onErrorCheck).not.toHaveBeenCalled()
    expect(onErrorDisplay).not.toHaveBeenCalled()

    clickButton(checkLabel)
    clickButton(previewLabel)
    expect(checkbox.disabled).toBe(true)
    clickButton(completeLabel)
    expect(onComplete).not.toHaveBeenCalled()

    fireEvent.change(screen.getByRole('textbox'), { target: { value: solution } })
    clickButton(checkLabel)
    expect(checkbox.disabled).toBe(true)
    clickButton(previewLabel)
    const corrected = previewIdentity()
    report({ ...corrected, source: first.source })
    report({ ...corrected, channel: first.channel })
    expect(screen.queryByRole('region', { name: 'JavaScriptの実行エラー' })).toBeNull()
    expect(checkbox.checked).toBe(false)
    confirmPreview(1)
    expect(onComplete).toHaveBeenCalledOnce()
  })

  it.each(['', '  \n', '<space-only-edit>'])('blocks empty and superficial edits %j in a manual task', draft => {
    const challenge = getExperimentPracticeChallenge('html-840')!
    const onComplete = vi.fn()
    render(<ExperimentPractice challenge={challenge} onComplete={onComplete} onDashboard={vi.fn()}
      onStartLearning={vi.fn()} canStartLearning={() => true} onErrorCheck={vi.fn()} onDraftChange={vi.fn()} />)

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: draft === '<space-only-edit>' ? challenge.initialCode.replace('<ul', '  <ul') : draft },
    })
    clickButton(previewLabel)
    clickButton(checkLabel)
    for (const checkbox of screen.getAllByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })) {
      expect(checkbox.disabled).toBe(true)
      fireEvent.click(checkbox)
    }
    expect(completionButton().disabled).toBe(true)
    expect(onComplete).not.toHaveBeenCalled()
  })
})

describe('worked JavaScript solutions in the experimental curriculum', () => {
  // jsdom does not run iframe srcdoc. Load only our own solved templates in a fresh document.
  function loadSolution(nodeId: 'js-810' | 'js-820' | 'js-830') {
    const { container } = render(<iframe />)
    const doc = container.querySelector('iframe')!.contentDocument!
    const challenge = getExperimentPracticeChallenge(nodeId)!
    doc.open()
    doc.write(experimentSolutions[nodeId](challenge.initialCode))
    doc.close()
    return { doc, field: doc.querySelector('input')!, button: doc.querySelector('button')! }
  }

  it('js-810 replaces the previous text only when the button is pressed again', () => {
    const { doc, field, button } = loadSolution('js-810')
    const preview = doc.querySelector('#task-preview')!
    fireEvent.input(field, { target: { value: '本を返す' } })
    button.click()
    expect(preview.textContent).toBe('本を返す')
    fireEvent.input(field, { target: { value: '水をやる' } })
    expect(preview.textContent).toBe('本を返す')
    button.click()
    expect(preview.textContent).toBe('水をやる')
  })

  it('js-820 handles a button click and a direct form submission, cancelling each default action', () => {
    const { doc, field, button } = loadSolution('js-820')
    const form = doc.querySelector('form')!
    const message = doc.querySelector('#task-message')!
    const cancelled: boolean[] = []
    form.addEventListener('submit', event => cancelled.push(event.defaultPrevented))
    field.value = '読む'
    button.click()
    expect(message.textContent).toBe('送信イベントを受け取りました')
    message.textContent = ''
    form.requestSubmit()
    expect(message.textContent).toBe('送信イベントを受け取りました')
    expect(cancelled).toEqual([true, true])
  })

  it('js-830 appends literal text, resets on success and leaves empty or whitespace submissions unchanged', () => {
    const { doc, field, button } = loadSolution('js-830')
    const items = () => [...doc.querySelectorAll('#task-list > li')].map(item => item.textContent)
    field.value = ' 本を返す '
    button.click()
    expect(items()).toEqual(['本を返す'])
    expect(field.value).toBe('')
    field.value = '<b>見本</b>'
    button.click()
    expect(items()).toEqual(['本を返す', '<b>見本</b>'])
    expect(doc.querySelector('#task-list b')).toBeNull()
    expect(field.value).toBe('')
    for (const blank of ['', ' 　']) {
      field.value = blank
      button.click()
      expect(items()).toEqual(['本を返す', '<b>見本</b>'])
      expect(field.value).toBe(blank)
    }
  })
})

it.each(practiceIds)('checks markup structure outside the task rules for %s', nodeId => {
  const challenge = getExperimentPracticeChallenge(nodeId)!
  const onErrorDisplay = vi.fn()
  const onComplete = vi.fn()
  render(<ExperimentPractice
    challenge={challenge}
    onComplete={onComplete}
    onDashboard={vi.fn()}
    onDraftChange={vi.fn()}
    onStartLearning={vi.fn()}
    onErrorCheck={vi.fn()}
    onErrorDisplay={onErrorDisplay}
    canStartLearning={() => true}
  />)

  const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
  const source = experimentSolutions[nodeId](challenge.initialCode)
  const misplaced = '<section><strong>短い例</section>'
  fireEvent.change(editor, { target: { value: source + '\n' + misplaced } })
  clickButton(checkLabel)
  clickButton(previewLabel)
  const structure = screen.getByRole('region', { name: '基本コードチェック' })
  const jump = within(structure).getByRole('button', { name: /行 .*列へ/ })
  fireEvent.click(jump)
  expect(document.activeElement).toBe(editor)
  expect(editor.selectionStart).toBeGreaterThanOrEqual(source.length + 1)
  expect(completionButton().disabled).toBe(true)
  expect(onErrorDisplay).not.toHaveBeenCalled()

  fireEvent.change(editor, { target: { value: source + '\n<section><strong>短い例</strong></section>' } })
  expect(screen.queryByRole('region', { name: '基本コードチェック' })).toBeNull()
  clickButton(checkLabel)
  clickButton(previewLabel)
  expect(screen.getByText('対象の構造・構文エラーと要素参照の問題は見つかりませんでした。')).toBeTruthy()
  const options = screen.getAllByRole<HTMLInputElement>('checkbox', { name: /プレビューを目視確認/ })
  for (const option of options) fireEvent.click(option)
  expect(completionButton().disabled).toBe(false)
  clickButton(completeLabel)
  expect(onComplete).toHaveBeenCalledOnce()
})

it('offers only startable related units when common CSS and JavaScript issues appear in an HTML task', () => {
  const challenge = getExperimentPracticeChallenge('html-810')!
  const onStartLearning = vi.fn()
  const cssUnit = experimentLearningNodes.find(node => node.id === 'css-811')!
  const jsUnit = experimentLearningNodes.find(node => node.id === 'js-810')!
  render(<ExperimentPractice
    challenge={challenge}
    draftCode={experimentSolutions['html-810'](challenge.initialCode) + '\n'
      + '<style>p { color: }</style>\n<script>document.getElementById("absent")</script>\n<script>const broken =</script>'}
    onComplete={vi.fn()}
    onDashboard={vi.fn()}
    onDraftChange={vi.fn()}
    onStartLearning={onStartLearning}
    onErrorCheck={vi.fn()}
    canStartLearning={nodeId => nodeId === 'css-811'}
  />)

  clickButton(checkLabel)
  const results = screen.getByRole('region', { name: '基本コードチェック' })
  expect(within(results).getByRole('heading', { name: 'CSS' })).toBeTruthy()
  expect(within(results).getByRole('heading', { name: 'JavaScript' })).toBeTruthy()
  expect(within(results).getByText(/absent/)).toBeTruthy()
  expect(within(results).queryByText(new RegExp(jsUnit.title))).toBeNull()
  expect(within(results).getAllByRole('button', { name: /行 .*列へ/ })).toHaveLength(3)
  fireEvent.click(within(results).getByRole('button', { name: cssUnit.title + 'を復習' }))
  expect(onStartLearning).toHaveBeenCalledExactlyOnceWith('css-811')
})

it('combines the CSS separator hints but retains the location, other errors and research event', () => {
  const challenge = getExperimentPracticeChallenge('css-811')!
  const onErrorDisplay = vi.fn()
  const onStartLearning = vi.fn()
  const onPracticeCheck = vi.fn()
  const onHint = vi.fn()
  render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
    onPracticeCheck={onPracticeCheck} onHint={onHint}
    onDraftChange={vi.fn()} onStartLearning={onStartLearning} onErrorCheck={vi.fn()}
    onErrorDisplay={onErrorDisplay} canStartLearning={() => true} />)
  clickButton(checkLabel)
  expect(screen.getByText('コードの指摘 1件')).toBeTruthy()
  expect(screen.queryByText(/直前の値の後に/)).toBeNull()
  expect(screen.getByText(/2つの宣言の間にセミコロン/)).toBeTruthy()
  clickButton('CSSで一覧の色と余白を変えるを復習')
  expect(onStartLearning).toHaveBeenCalledExactlyOnceWith('css-811')
  expect(onErrorDisplay).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    error_code: 'E_EXP_CSS_DECLARATION_SEPARATOR', origin: 'seeded', explanation_shown: true, review_shown: true,
  }))
  const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
  fireEvent.click(screen.getByRole('button', { name: /行 .*列へ/ }))
  expect(document.activeElement).toBe(editor)
  expect(editor.value.slice(0, editor.selectionStart)).toMatch(/navy$/)
  fireEvent.change(editor, { target: { value: challenge.initialCode + '<section><strong>例</section>' } })
  clickButton(checkLabel)
  expect(screen.getAllByRole('button', { name: /行 .*列へ/ })).toHaveLength(2)
  expect(onErrorDisplay).toHaveBeenCalledOnce()
  expect(onPracticeCheck).toHaveBeenCalledTimes(2)
  const hint = screen.getByText('ヒントと回答の目安').closest('details')!
  hint.open = true
  fireEvent(hint, new Event('toggle'))
  expect(onHint).toHaveBeenCalledOnce()
})

it('moves to the preview on a narrow screen and restores the same editor selection', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  try {
    const challenge = getExperimentPracticeChallenge('html-810')!
    render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
      onDraftChange={vi.fn()} onStartLearning={vi.fn()} onErrorCheck={vi.fn()} canStartLearning={() => true} />)
    const editor = screen.getByRole<HTMLTextAreaElement>('textbox')
    const code = experimentSolutions['html-810'](challenge.initialCode)
    fireEvent.change(editor, { target: { value: code } })
    editor.setSelectionRange(15, 18)
    clickButton(previewLabel)
    const heading = screen.getByRole('heading', { name: 'プレビュー' })
    expect(document.activeElement).toBe(heading)
    const frame = screen.getByTitle('実践課題のプレビュー')
    clickButton('コードを編集')
    expect(document.activeElement).toBe(editor)
    expect([editor.value, editor.selectionStart, editor.selectionEnd]).toEqual([code, 15, 18])
    clickButton('プレビューへ')
    expect(document.activeElement).toBe(heading)
    expect(screen.getByTitle('実践課題のプレビュー')).toBe(frame)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('distinguishes an initial edit from a new error after a successful check', () => {
  const challenge = getExperimentPracticeChallenge('css-811')!
  const onErrorDisplay = vi.fn()
  render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
    onDraftChange={vi.fn()} onStartLearning={vi.fn()} onErrorCheck={vi.fn()}
    onErrorDisplay={onErrorDisplay} canStartLearning={() => false} />)
  const editor = screen.getByRole('textbox')
  for (const value of [
    challenge.initialCode + ' ',
    challenge.initialCode.replace('color: navy', 'color: navy;'),
    challenge.initialCode,
  ]) {
    fireEvent.change(editor, { target: { value } })
    clickButton(checkLabel)
  }
  expect(onErrorDisplay.mock.calls.map(([event]) => event.origin)).toEqual(['unknown', 'natural'])
  expect(onErrorDisplay).toHaveBeenLastCalledWith(expect.objectContaining({ explanation_shown: true, review_shown: false }))
  expect(screen.queryByRole('button', { name: 'CSSで一覧の色と余白を変えるを復習' })).toBeNull()
})

it('does not count fixing the template before the first check as viewing support', () => {
  const challenge = getExperimentPracticeChallenge('css-811')!
  const onErrorDisplay = vi.fn()
  const onPracticeCheck = vi.fn()
  render(<ExperimentPractice challenge={challenge} onComplete={vi.fn()} onDashboard={vi.fn()}
    onDraftChange={vi.fn()} onStartLearning={vi.fn()} onErrorCheck={vi.fn()} onPracticeCheck={onPracticeCheck}
    onErrorDisplay={onErrorDisplay} canStartLearning={() => true} />)
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: challenge.initialCode.replace('color: navy', 'color: navy;') },
  })
  clickButton(checkLabel)
  expect(onPracticeCheck).toHaveBeenCalledWith([expect.objectContaining({ status: 'corrected' })])
  expect(onErrorDisplay).not.toHaveBeenCalled()
})

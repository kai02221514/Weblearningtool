import { useEffect, useId, useRef, useState } from 'react'
import { experimentLearningNodes, type ExperimentNodeId } from '../domain/experimentCurriculum'
import {
  checkExperimentPracticeErrors,
  type ExperimentPracticeErrorCheck,
  type ExperimentPracticeErrorId,
} from '../features/practice/experimentErrorChecks'
import { evaluateExperimentPracticeCode, type ExperimentPracticeChallengeDefinition } from '../features/practice/experimentPracticeChallenges'
import { HTML_STRUCTURE_MAX_LENGTH } from '../features/practice/htmlStructureCheck'
import { checkPracticeSource, type PracticeSourceDiagnostic, type PracticeSourceLanguage } from '../features/practice/practiceSourceCheck'
import { canCompletePractice } from '../features/practice/practiceCompletionGate'
import { createPracticePreviewDocument, createPracticeRuntimePreviewDocument } from '../features/practice/previewDocument'
import type { PracticeEvaluationResult } from '../features/practice/types'
import type { PracticeErrorDisplay } from '../utils/experimentSurvey'
import { PracticeEditSteps, PracticePreviewSteps } from './ExperimentPracticeSteps'
import { MaterialText } from './MaterialText'
import {
  PracticeCodeEditor, PracticeRelatedResources, PracticeWorkspace,
} from './PracticeWorkspace'
import { Button } from './ui/button'
import { Card, CardContent, CardFooter, CardHeader } from './ui/card'

type PreviewRun = { code: string; revision: number; channel?: string }
type RuntimeIssue = { name: string; missingValue: boolean; line: number; column: number }
type CodeCheck = {
  sourceDiagnostics: readonly PracticeSourceDiagnostic[]
  checks: readonly ExperimentPracticeErrorCheck[]
  evaluation: PracticeEvaluationResult | null
}
const sourceLanguages: readonly PracticeSourceLanguage[] = ['HTML', 'CSS', 'JavaScript']

interface Props {
  challenge: ExperimentPracticeChallengeDefinition
  resourceNodes?: typeof experimentLearningNodes
  example?: { label: string; open: () => void }
  draftCode?: string
  navigationPending?: boolean
  surveyError?: string
  onDraftChange: (code: string) => void
  onDashboard: () => void
  onComplete: () => void
  onStartLearning: (nodeId: string) => void
  onErrorReview?: (targetId: string) => void
  reviewTarget?: (nodeId: string, errorId?: ExperimentPracticeErrorId) => { id: string; label: string }
  canStartLearning: (nodeId: string) => boolean
  onPracticeCheck?: (checks: readonly ExperimentPracticeErrorCheck[]) => void
  onHint?: () => void
  onErrorCheck: (id: ExperimentPracticeErrorId, status: ExperimentPracticeErrorCheck['status']) => void
  onErrorDisplay?: (event: PracticeErrorDisplay) => void
}

export function ExperimentPractice({
  challenge, resourceNodes: related, example, draftCode, navigationPending = false, surveyError, onDraftChange,
  onDashboard, onComplete, onStartLearning, onErrorReview = onStartLearning, reviewTarget, canStartLearning,
  onErrorCheck, onErrorDisplay, onHint, onPracticeCheck,
}: Props) {
  const [code, setCode] = useState(draftCode ?? challenge.initialCode)
  const [preview, setPreview] = useState<PreviewRun | null>(null)
  const [codeCheck, setCodeCheck] = useState<CodeCheck | null>(null)
  const { sourceDiagnostics = [], checks = [], evaluation = null } = codeCheck ?? {}
  const [runtimeIssue, setRuntimeIssue] = useState<RuntimeIssue | null>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const previewFrame = useRef<HTMLIFrameElement>(null)
  const runtimeChannel = useRef<string | undefined>(undefined)
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [displayEvents, setDisplayEvents] = useState<PracticeErrorDisplay[]>([])
  const observed = useRef(new Map<ExperimentPracticeErrorId, ExperimentPracticeErrorCheck['status']>())
  const delivered = useRef(new Set<string>())
  const editorId = useId()
  const isJavaScript = challenge.nodeId.startsWith('js-')
  // The form exercises still need the browser's validation and submit event.
  let previewSandbox = ''
  if (isJavaScript) previewSandbox = 'allow-scripts allow-forms'
  else if (challenge.nodeId === 'html-880') previewSandbox = 'allow-forms'
  const currentNode = experimentLearningNodes.find(node => node.id === challenge.nodeId)
  const resourceNodes = related ?? experimentLearningNodes.filter(node => currentNode?.prerequisites.includes(node.id))
  const detected = checks.filter(error => error.status === 'detected')

  useEffect(() => {
    if (!onErrorDisplay) return
    for (const event of displayEvents) {
      if (delivered.current.has(event.id)) continue
      delivered.current.add(event.id)
      onErrorDisplay(event)
    }
  }, [displayEvents, onErrorDisplay])

  useEffect(() => {
    function receiveRuntimeIssue(event: MessageEvent) {
      const message = event.data
      if (event.origin !== 'null' || event.source !== previewFrame.current?.contentWindow
        || !runtimeChannel.current || message?.type !== 'practice-preview-error'
        || message.channel !== runtimeChannel.current || typeof message.name !== 'string'
        || !Number.isInteger(message.line) || !Number.isInteger(message.column)) return
      setRuntimeIssue({ name: message.name, missingValue: message.missingValue === true, line: message.line, column: message.column })
      setConfirmed([])
    }
    window.addEventListener('message', receiveRuntimeIssue)
    return () => window.removeEventListener('message', receiveRuntimeIssue)
  }, [])

  function edit(next: string) {
    setCode(next)
    setPreview(null)
    setCodeCheck(null)
    setRuntimeIssue(null)
    runtimeChannel.current = undefined
    setConfirmed([])
    onDraftChange(next)
  }

  function check() {
    const diagnostics = checkPracticeSource(code)
    // Keep task-specific feedback and attempt records even when the completion check must wait.
    const checkResults = checkExperimentPracticeErrors(challenge.nodeId, code)
    onPracticeCheck?.(checkResults)
    const initial = checkExperimentPracticeErrors(challenge.nodeId, challenge.initialCode)
    const events: PracticeErrorDisplay[] = []
    for (const check of checkResults) {
      onErrorCheck(check.errorId, check.status)
      const previous = observed.current.get(check.errorId)
      if (onErrorDisplay && check.status === 'detected' && previous !== 'detected') {
        const seeded = initial.some(item => item.errorId === check.errorId && item.status === 'detected')
        events.push({
          id: crypto.randomUUID(),
          error_code: check.errorId,
          origin: previous === 'corrected' ? 'natural' : seeded && code === challenge.initialCode ? 'seeded' : 'unknown',
          explanation_shown: true,
          review_shown: [check.directNodeId, ...check.auxiliaryNodeIds].some(canStartLearning),
        })
      }
      if (check.status !== 'indeterminate') observed.current.set(check.errorId, check.status)
    }
    setDisplayEvents(events)
    setCodeCheck({
      sourceDiagnostics: diagnostics,
      checks: checkResults,
      evaluation: aboveSourceLimit || diagnostics.some(issue => issue.blocksCompletion)
        ? null
        : evaluateExperimentPracticeCode(challenge, code),
    })
    setConfirmed([])
  }

  function initializePreview() {
    const channel = isJavaScript ? crypto.randomUUID() : undefined
    runtimeChannel.current = channel
    // Restarting unchanged code can hide errors that occur only after an interaction.
    // Keep the issue until edit() invalidates this code and its preview.
    if (window.matchMedia?.('(width < 52rem)').matches) {
      previewHeading.current?.focus({ preventScroll: true })
      previewHeading.current?.scrollIntoView?.({ block: 'start' })
    }
    setPreview(previous => ({ code, revision: (previous?.revision ?? 0) + 1, channel }))
    setConfirmed([])
  }

  const showPreview = preview !== null && preview.code === code
  // The task detector matches only a single .task rule with these two declarations.
  // Keep both checks for completion and logging, but attach the source position to the task hint.
  const separatorIssue = detected.some(error => error.errorId === 'E_EXP_CSS_DECLARATION_SEPARATOR')
    ? sourceDiagnostics.find(issue => issue.cssKind === 'missing-semicolon')
    : undefined
  const basicIssues = sourceDiagnostics.filter(issue => issue !== separatorIssue)
  const hasCode = Boolean(code.trim())
  const canRun = hasCode && !navigationPending
  const stripWhitespace = (value: string) => value.replace(/\s/g, '')
  const edited = hasCode && stripWhitespace(code) !== stripWhitespace(challenge.initialCode)
  const hasIndeterminateChecks = checks.some(error => error.status === 'indeterminate')
  const aboveSourceLimit = code.length > HTML_STRUCTURE_MAX_LENGTH
  const autoConditionPassed = Boolean(evaluation?.automaticChecksPassed)
  const automatic = challenge.completionConditions.filter(condition => condition.mode === 'limited-automatic')
  const automaticPaused = automatic.length > 0 && codeCheck?.evaluation === null
  const unsupportedMarkup = automaticPaused && !aboveSourceLimit && !sourceDiagnostics.some(issue => issue.blocksCompletion)
  const visual = challenge.completionConditions.filter(condition => condition.mode === 'display-only')
  const passedCount = evaluation?.conditionResults.filter(condition => condition.passed === true).length ?? 0
  const unmet = evaluation?.conditionResults.filter(condition => condition.passed === false) ?? []
  const issueCount = basicIssues.length + detected.length + unmet.length
  const showBasicCheck = aboveSourceLimit || basicIssues.length > 0 || (!issueCount && !runtimeIssue)
  const showCheckDetails = runtimeIssue || (codeCheck && (!unsupportedMarkup || issueCount > 0))
  const canConfirmPreview = !navigationPending && edited && showPreview && !runtimeIssue
    && autoConditionPassed && detected.length === 0
  const checked = canConfirmPreview && canCompletePractice(evaluation, confirmed)
  const previewPrompt = !runtimeIssue && edited && evaluation && !detected.length
    ? 'プレビューで動作を確かめてください。' : ''

  let checkSummary = `コードの指摘 ${issueCount}件`
  if (runtimeIssue) checkSummary = 'プレビューでJavaScriptの実行エラーを検出しました。'
  else if (aboveSourceLimit) checkSummary = '基本チェックの文字数上限を超えています。'
  else if (unsupportedMarkup) checkSummary = 'この課題の自動確認では、開始タグと終了タグの対応を読み取れませんでした。'
  else if (!issueCount && !edited) checkSummary = 'ひな形を編集してから、もう一度「条件を確認」を押します。'
  else if (!issueCount && hasIndeterminateChecks) checkSummary = '自動チェックで判定できない項目があります。'
  else if (!issueCount && !showPreview) checkSummary = '続けて「プレビューを実行」で結果を確かめましょう。'
  else if (!issueCount) checkSummary = 'コードに指摘はありません。'

  let completionHint = '編集後は「条件を確認」→「プレビューを実行」'
  if (runtimeIssue) {
    completionHint = 'JavaScriptの実行エラーを直して「条件を確認」を押し、もう一度「プレビューを実行」で動作を確かめてください。'
  } else if (codeCheck) {
    if (!edited) {
      completionHint = 'ひな形を課題の指示に沿って編集してください。'
    } else if (unsupportedMarkup) {
      completionHint = '見本に合わせて終了タグまで書き、もう一度「条件を確認」を押してください。'
    } else if (!evaluation) {
      completionHint = 'コードのチェックで修正する位置を確認し、直したらもう一度「条件を確認」を押してください。'
    } else if (!autoConditionPassed || detected.length > 0) {
      completionHint = '未達成の条件とコードのチェックを見直し、修正したらもう一度「条件を確認」を押してください。'
    } else if (!showPreview) {
      completionHint = '「プレビューを実行」を押してください。動作を確かめたあと、確認できた項目にチェックを入れます。'
    } else if (checked) {
      completionHint = '確認できました。振り返りに進みましょう。'
    } else {
      completionHint = 'プレビューで確かめた項目にチェックします。'
    }
  }

  function focusEditor(offset: number, end = offset) {
    const editor = document.getElementById(editorId)
    if (!(editor instanceof HTMLTextAreaElement)) return
    editor.focus({ preventScroll: true })
    editor.setSelectionRange(offset, end)
    // setSelectionRange alone can leave the caret outside the visible rows.
    // Lines do not wrap, so the editor and the gutter share one row height.
    const style = getComputedStyle(editor)
    const lineHeight = Number.parseFloat(style.lineHeight)
    const lines = editor.value.slice(0, offset).split('\n')
    if (Number.isFinite(lineHeight)) {
      const center = (lines.length - 0.5) * lineHeight + Number.parseFloat(style.paddingTop)
      editor.scrollTop = Math.max(0, center - editor.clientHeight / 2)
    }
    if (editor.scrollWidth > editor.clientWidth) {
      // Japanese text and tabs do not occupy a single monospace column each.
      const prefix = document.createElement('span')
      Object.assign(prefix.style, {
        position: 'fixed', visibility: 'hidden', whiteSpace: 'pre', font: style.font, tabSize: style.tabSize,
      })
      prefix.textContent = lines[lines.length - 1]
      document.body.append(prefix)
      const x = prefix.getBoundingClientRect().width
      prefix.remove()
      editor.scrollLeft = Math.max(0, x - editor.clientWidth / 2)
    }
    editor.scrollIntoView?.({ block: 'nearest' })
  }

  function locationButton(issue: PracticeSourceDiagnostic) {
    return (
      <Button type="button" variant="outline" size="sm"
        onClick={() => focusEditor(issue.offset)} disabled={navigationPending}>
        {issue.line}行 {issue.column}列へ
      </Button>
    )
  }

  function reviewLink(nodeId: string, errorId?: ExperimentPracticeErrorId) {
    const node = experimentLearningNodes.find(item => item.id === nodeId)
    if (!node || !canStartLearning(node.id)) return null
    const target = reviewTarget?.(node.id, errorId)
    return (
      <Button key={node.id} type="button" variant="outline" size="sm" disabled={navigationPending} onClick={() => onErrorReview(target?.id ?? node.id)}>
        {target?.label ?? node.title + 'を復習'}
      </Button>
    )
  }

  function visibleReviewLinks(nodeIds: readonly (ExperimentNodeId | undefined)[]) {
    return [...new Set(nodeIds)].filter((id): id is ExperimentNodeId => id !== undefined && canStartLearning(id))
  }

  const runtimeReview = runtimeIssue?.name === 'ReferenceError' || runtimeIssue?.missingValue ? 'js-810' : undefined
  const runtimeDescription = runtimeIssue?.name === 'ReferenceError'
    ? '未定義の変数または関数が使われました。名前の綴りと、使う位置より前で宣言しているかを確認してください。'
    : runtimeIssue?.missingValue
      ? '取得できなかった値に対して操作を行いました。対象の要素が存在し、取得する指定が合っているか確かめてください。'
      : 'プレビューの実行中にJavaScriptでエラーが発生しました。表示された行付近の値と処理を確認してください。'

  return (
    <PracticeWorkspace
      title={challenge.title}
      onCheck={canRun ? check : undefined}
      onRunPreview={canRun ? initializePreview : undefined}
      navigation={(
        <Button type="button" variant="outline" disabled={navigationPending} onClick={onDashboard}>
          学習一覧へ戻る
        </Button>
      )}
      brief={(
        <Card className="practice-panel">
          <CardHeader>
            <h2>課題内容</h2>
            <p className="text-muted-foreground">{challenge.description}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <PracticeEditSteps challenge={challenge} editor={navigationPending ? undefined : { code, focus: focusEditor }} />
            {example && (
              <Button type="button" variant="outline" disabled={navigationPending} onClick={example.open}>
                {example.label}
              </Button>
            )}
            <details className="practice-preview-steps">
              <summary>プレビューの確認手順</summary>
              <PracticePreviewSteps challenge={challenge} />
            </details>
            <details onToggle={event => { if (event.currentTarget.open) onHint?.() }}>
              <summary className="cursor-pointer">ヒントと回答の目安</summary>
              <ul className="practice-bullets mt-2 space-y-1 text-muted-foreground">
                {[...challenge.hints, ...challenge.acceptedSolutionConditions].map(hint => <li key={hint}><MaterialText>{hint}</MaterialText></li>)}
              </ul>
            </details>
          </CardContent>
        </Card>
      )}
      editor={(
        <Card className="practice-panel">
          <CardHeader>
            <h2>コードエディタ</h2>
            {navigationPending ? (
              <p role="status" className="text-sm text-muted-foreground">復習先を開いています。</p>
            ) : (
              <div className="practice-actions">
                <Button type="button" aria-keyshortcuts="Control+Enter Meta+Enter" disabled={!canRun} onClick={check}>条件を確認</Button>
                <Button type="button" aria-keyshortcuts="Control+Shift+Enter Meta+Shift+Enter" variant="outline" disabled={!canRun} onClick={initializePreview}>プレビューを実行</Button>
                <Button type="button" variant="ghost" onClick={() => edit(challenge.initialCode)}>ひな形に戻す</Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            <PracticeCodeEditor
              id={editorId}
              label={isJavaScript ? 'HTML・JavaScriptのコード' : challenge.nodeId.startsWith('css-') ? 'HTML・CSSのコード' : 'HTMLコード'}
              code={code}
              readOnly={navigationPending}
              onChange={edit}
            />
          </CardContent>
        </Card>
      )}
      preview={(
        <Card className="practice-panel">
          <CardHeader>
            <h2 ref={previewHeading} tabIndex={-1}>プレビュー</h2>
          </CardHeader>
          <CardContent>
            {showPreview ? (
              <iframe
                key={preview.revision}
                ref={previewFrame}
                title="実践課題のプレビュー"
                className="practice-preview-frame"
                sandbox={previewSandbox}
                referrerPolicy="no-referrer"
                srcDoc={preview.channel
                  ? createPracticeRuntimePreviewDocument(preview.code, preview.channel)
                  : createPracticePreviewDocument(preview.code)}
              />
            ) : (
              <div className="practice-preview-placeholder">
                <p className="text-muted-foreground">「プレビューを実行」を押すと、ここに結果が表示されます。課題内容の「プレビューの確認手順」に沿って試しましょう。</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      codeCheck={(
        <Card className="practice-panel">
          <CardHeader>
            <h2 tabIndex={-1}>コードのチェック</h2>
            <p role="status" className="practice-check-summary">
              {codeCheck || runtimeIssue ? checkSummary : '「条件を確認」を押すと、ここに結果が出ます。'}
            </p>
            {automaticPaused && (
              <p role="status">
                完了条件の自動確認を保留しています。
                {aboveSourceLimit ? '文字数を減らして' : unsupportedMarkup
                  ? 'この課題では </p> などの終了タグを省略せずに書き、'
                  : '構文の誤りを直して'}もう一度「条件を確認」を押すと、自動確認を行います。
              </p>
            )}
            {surveyError && <p role="alert" className="text-sm text-red-800">{surveyError}</p>}
          </CardHeader>
          {showCheckDetails && <details className="practice-check-details"
            open={Boolean(runtimeIssue || issueCount || hasIndeterminateChecks || aboveSourceLimit)}>
            <summary>チェックの詳細</summary>
            <div className="space-y-3">
              {codeCheck && showBasicCheck && (
                <section className="practice-structure-check" aria-label="基本コードチェック">
                  <h3>基本コードチェック</h3>
                  {aboveSourceLimit ? (
                    <p>チェックできる上限は {HTML_STRUCTURE_MAX_LENGTH.toLocaleString('ja-JP')} 文字です。</p>
                  ) : sourceDiagnostics.length === 0 ? (
                    <p>対象の構造・構文エラーと要素参照の問題は見つかりませんでした。</p>
                  ) : (
                    sourceLanguages.map(language => {
                      const issues = basicIssues.filter(issue => issue.language === language)
                      if (issues.length === 0) return null
                      const related = visibleReviewLinks(issues.map(issue => issue.relatedNodeId))
                      return (
                        <div className="practice-structure-language" key={language}>
                          <h4>{language}</h4>
                          <ul className="practice-structure-diagnostics">
                            {issues.map((issue, index) => (
                              <li key={`${issue.offset}-${index}`}>
                                <p>{issue.message}</p>
                                {locationButton(issue)}
                              </li>
                            ))}
                          </ul>
                          {related.length > 0 && <div className="practice-actions">{related.map(id => reviewLink(id))}</div>}
                        </div>
                      )
                    })
                  )}
                </section>
              )}
              {runtimeIssue && (
                <section className="practice-structure-check" aria-label="JavaScriptの実行エラー">
                  <h3>JavaScriptの実行エラー</h3>
                  <p role="status">{runtimeIssue.line > 0 ? `${runtimeIssue.line}行 ${runtimeIssue.column}列付近。 ` : ''}{runtimeDescription}</p>
                  {runtimeReview && reviewLink(runtimeReview)}
                </section>
              )}
              {unmet.length > 0 && (
                <section className="practice-structure-check" aria-label="未達成の条件">
                  <h3>未達成の条件</h3>
                  <ul className="practice-bullets">
                    {unmet.map(condition => <li key={condition.id}>{condition.label}</li>)}
                  </ul>
                </section>
              )}
              {checks.length > 0 && <h3 className="font-medium">課題固有のチェック</h3>}
              {checks.length > 0 && detected.length === 0 && !hasIndeterminateChecks && (
                <p className="text-muted-foreground">この課題の対象エラーは見つかりませんでした。{previewPrompt}</p>
              )}
              {hasIndeterminateChecks && (
                <p className="text-muted-foreground">自動チェックで判定できない項目があります。{previewPrompt}</p>
              )}
              {detected.map(error => {
                const direct = reviewLink(error.directNodeId, error.errorId)
                const auxiliaries = visibleReviewLinks(error.auxiliaryNodeIds).filter(id => id !== error.directNodeId)
                return (
                  <section key={error.errorId} className="space-y-2 rounded border border-orange-200 bg-orange-50 p-3">
                    <h3 className="font-medium">{error.label}</h3>
                    <p>{error.message}</p>
                    {(direct || separatorIssue) && (
                      <div className="practice-actions">
                        {separatorIssue && locationButton(separatorIssue)}
                        {direct}
                      </div>
                    )}
                    {auxiliaries.length > 0 && (
                      <div className="practice-actions">
                        <span className="text-sm">関連する復習先</span>
                        {auxiliaries.map(id => reviewLink(id))}
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
          </details>}
        </Card>
      )}
      completion={(
        <Card className="practice-panel">
          <CardHeader><h2 tabIndex={-1}>完了条件</h2></CardHeader>
          <CardContent className="space-y-3">
            <p role="status" className="text-sm text-muted-foreground">
              {completionHint}
            </p>
            {automatic.length > 0 && (
              <details className="practice-auto-conditions">
                <summary>自動確認の項目（{automaticPaused ? '保留中' : `${passedCount} / ${automatic.length}`}）</summary>
                <ul>
                  {automatic.map(condition => {
                    const result = evaluation?.conditionResults.find(item => item.id === condition.id)
                    return (
                      <li key={condition.id}>
                        {condition.label}
                        <span className="ml-2 text-sm text-muted-foreground">
                          {result?.passed === true ? '確認済み' : result?.passed === false ? '未達成' : '未確認'}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </details>
            )}
            <ul className="practice-visual-conditions">
              {visual.map(condition => (
                <li key={condition.id}>
                  <label className="practice-condition">
                    <input
                      type="checkbox"
                      aria-label={`プレビューを目視確認: ${condition.label}`}
                      disabled={!canConfirmPreview}
                      checked={confirmed.includes(condition.id)}
                      onChange={event => setConfirmed(current => event.target.checked
                        ? [...current, condition.id] : current.filter(id => id !== condition.id))}
                    />
                    <span>{condition.label}</span>
                  </label>
                </li>
              ))}
            </ul>
          </CardContent>
          <CardFooter>
            <Button type="button" className="w-full" disabled={!checked} onClick={onComplete}>
              実践課題を完了して振り返りへ
            </Button>
          </CardFooter>
        </Card>
      )}
      resources={(
        <PracticeRelatedResources
          emptyMessage={resourceNodes.length ? '今開ける関連単元はありません。' : undefined}
          nodes={resourceNodes.filter(node => canStartLearning(node.id))}
          onStartLearning={onStartLearning}
          canStartLearning={canStartLearning}
          navigationPending={navigationPending}
        />
      )}
    />
  )
}

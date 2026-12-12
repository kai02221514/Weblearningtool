import { useEffect, useRef, useState } from 'react'
import { experimentLearningNodes } from '../domain/experimentCurriculum'
import {
  checkExperimentPracticeErrors,
  type ExperimentPracticeErrorCheck,
  type ExperimentPracticeErrorId,
} from '../features/practice/experimentErrorChecks'
import { evaluateExperimentPracticeCode, type ExperimentPracticeChallengeDefinition } from '../features/practice/experimentPracticeChallenges'
import { canCompletePractice } from '../features/practice/practiceCompletionGate'
import type { PracticeEvaluationResult } from '../features/practice/types'
import type { PracticeErrorDisplay } from '../utils/experimentSurvey'
import { PracticeCodeEditor, PracticeRelatedResources, PracticeWorkspace } from './PracticeWorkspace'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'

const previewPolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'"

function previewDocument(code: string): string {
  // The browser processes this policy before any learner markup.
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${previewPolicy}"><meta charset="utf-8">${code}`
}

interface Props {
  challenge: ExperimentPracticeChallengeDefinition
  draftCode?: string
  navigationPending?: boolean
  surveyError?: string
  onDraftChange: (code: string) => void
  onDashboard: () => void
  onComplete: () => void
  onStartLearning: (nodeId: string) => void
  canStartLearning: (nodeId: string) => boolean
  onErrorCheck: (id: ExperimentPracticeErrorId, status: ExperimentPracticeErrorCheck['status']) => void
  onErrorDisplay?: (event: PracticeErrorDisplay) => void
}

export function ExperimentPractice({
  challenge, draftCode, navigationPending = false, surveyError, onDraftChange,
  onDashboard, onComplete, onStartLearning, canStartLearning,
  onErrorCheck, onErrorDisplay,
}: Props) {
  const [code, setCode] = useState(draftCode ?? challenge.initialCode)
  const [preview, setPreview] = useState<{ code: string; revision: number } | null>(null)
  const [evaluation, setEvaluation] = useState<PracticeEvaluationResult | null>(null)
  const [checks, setChecks] = useState<readonly ExperimentPracticeErrorCheck[]>([])
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [displayEvents, setDisplayEvents] = useState<PracticeErrorDisplay[]>([])
  const observed = useRef(new Map<ExperimentPracticeErrorId, ExperimentPracticeErrorCheck['status']>())
  const delivered = useRef(new Set<string>())
  const isJavaScript = challenge.nodeId.startsWith('js-')
  const currentNode = experimentLearningNodes.find(node => node.id === challenge.nodeId)
  const resourceNodes = experimentLearningNodes.filter(node => currentNode?.prerequisites.includes(node.id))
  const detected = checks.filter(error => error.status === 'detected')

  useEffect(() => {
    if (!onErrorDisplay) return
    for (const event of displayEvents) {
      if (delivered.current.has(event.id)) continue
      delivered.current.add(event.id)
      onErrorDisplay(event)
    }
  }, [displayEvents, onErrorDisplay])

  function edit(next: string) {
    setCode(next)
    setPreview(null)
    setEvaluation(null)
    setChecks([])
    setConfirmed([])
    onDraftChange(next)
  }

  function check() {
    const checkResults = checkExperimentPracticeErrors(challenge.nodeId, code)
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
    setChecks(checkResults)
    setEvaluation(evaluateExperimentPracticeCode(challenge, code))
    setConfirmed([])
  }

  function initializePreview() {
    setPreview(previous => ({ code, revision: (previous?.revision ?? 0) + 1 }))
    setConfirmed([])
  }

  const showPreview = preview !== null && preview.code === code
  const hasCode = Boolean(code.trim())
  const stripWhitespace = (value: string) => value.replace(/\s/g, '')
  const edited = hasCode && stripWhitespace(code) !== stripWhitespace(challenge.initialCode)
  const hasIndeterminateChecks = checks.some(error => error.status === 'indeterminate')
  const autoConditionPassed = Boolean(evaluation?.automaticChecksPassed)
  const canConfirmPreview = !navigationPending && edited && showPreview && autoConditionPassed && detected.length === 0
  const checked = canConfirmPreview && canCompletePractice(evaluation, confirmed)

  let completionHint = 'コードを編集して「条件を確認」を押し、「プレビューを実行」で動作を確かめます。'
  if (evaluation) {
    if (!edited) {
      completionHint = 'ひな形を課題の指示に沿って編集してください。'
    } else if (!autoConditionPassed || detected.length > 0) {
      completionHint = '未達成の条件とコードのチェックを見直し、修正したらもう一度「条件を確認」を押してください。'
    } else if (!showPreview) {
      completionHint = '「プレビューを実行」を押してください。動作を確かめたあと、確認できた項目にチェックを入れます。'
    } else {
      completionHint = 'プレビューで動作を確かめ、確認できた項目にチェックを入れます。'
    }
  }

  function reviewLink(nodeId: string) {
    const node = experimentLearningNodes.find(item => item.id === nodeId)
    if (!node) return null
    return canStartLearning(node.id) ? (
      <Button key={node.id} type="button" variant="outline" size="sm" disabled={navigationPending} onClick={() => onStartLearning(node.id)}>
        {node.title}を復習
      </Button>
    ) : (
      <p key={node.id} className="text-sm text-muted-foreground">{node.title}は前提単元の学習後に開けます。</p>
    )
  }

  return (
    <PracticeWorkspace
      title={challenge.title}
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
            <p>{challenge.learningObjective}</p>
            <ol className="list-decimal space-y-1 pl-5">
              {challenge.requirements.map(requirement => <li key={requirement}>{requirement}</li>)}
            </ol>
            <details>
              <summary className="cursor-pointer">ヒントと回答の目安</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                {[...challenge.hints, ...challenge.acceptedSolutionConditions].map(hint => <li key={hint}>{hint}</li>)}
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
                <Button type="button" disabled={!hasCode} onClick={check}>条件を確認</Button>
                <Button type="button" variant="outline" disabled={!hasCode} onClick={initializePreview}>プレビューを実行</Button>
                <Button type="button" variant="ghost" onClick={() => edit(challenge.initialCode)}>ひな形に戻す</Button>
              </div>
            )}
          </CardHeader>
          <CardContent>
            <PracticeCodeEditor
              label={isJavaScript ? 'HTML・JavaScriptのコード' : 'HTMLコード'}
              code={code}
              readOnly={navigationPending}
              onChange={edit}
            />
          </CardContent>
        </Card>
      )}
      preview={(
        <Card className="practice-panel">
          <CardHeader><h2>プレビュー</h2></CardHeader>
          <CardContent>
            {showPreview ? (
              <iframe
                key={preview.revision}
                title="実践課題のプレビュー"
                className="practice-preview-frame"
                sandbox={isJavaScript ? 'allow-scripts allow-forms' : 'allow-forms'}
                referrerPolicy="no-referrer"
                srcDoc={previewDocument(preview.code)}
              />
            ) : (
              <div className="practice-preview-placeholder">
                <p className="text-muted-foreground">「プレビューを実行」で現在のコードを試せます。</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      codeCheck={(
        <Card className="practice-panel">
          <CardHeader><h2>コードのチェック</h2></CardHeader>
          <CardContent className="space-y-3">
            {surveyError && <p role="alert" className="text-sm text-red-800">{surveyError}</p>}
            {!evaluation && <p className="text-muted-foreground">「条件を確認」を押すと、チェック結果が表示されます。</p>}
            {evaluation && checks.length === 0 && <p className="text-muted-foreground">この課題に設定されたエラーの自動検出はありません。完了条件を確認してください。</p>}
            {evaluation && checks.length > 0 && detected.length === 0 && !hasIndeterminateChecks && (
              <p className="text-muted-foreground">対象のエラーは見つかりませんでした。プレビューで動作を確かめてください。</p>
            )}
            {hasIndeterminateChecks && (
              <p className="text-muted-foreground">自動チェックで判定できない項目があります。プレビューで動作を確かめてください。</p>
            )}
            {detected.map(error => (
              <section key={error.errorId} className="space-y-2 rounded border border-orange-200 bg-orange-50 p-3">
                <h3 className="font-medium">{error.label}</h3>
                <p>{error.message}</p>
                <div className="practice-actions">{reviewLink(error.directNodeId)}</div>
                {error.auxiliaryNodeIds.length > 0 && (
                  <div className="practice-actions"><span className="text-sm">関連する復習先</span>
                    {error.auxiliaryNodeIds.map(reviewLink)}
                  </div>
                )}
              </section>
            ))}
          </CardContent>
        </Card>
      )}
      completion={(
        <Card className="practice-panel">
          <CardHeader><h2>完了条件</h2></CardHeader>
          <CardContent className="space-y-3">
            <p role="status" className="text-sm text-muted-foreground">
              {completionHint}
            </p>
            <ul className="space-y-2">
              {challenge.completionConditions.map(condition => {
                const result = evaluation?.conditionResults.find(item => item.id === condition.id)
                return (
                  <li key={condition.id}>
                    {condition.mode === 'display-only' ? (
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
                    ) : (
                      <p>
                        <span>{condition.label}</span>
                        <span className="ml-2 text-sm text-muted-foreground">
                          {result?.passed === true ? '確認済み' : result?.passed === false ? '未達成' : '未確認'}
                        </span>
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
            <Button type="button" className="w-full" disabled={!checked} onClick={onComplete}>
              実践課題を完了して振り返りへ
            </Button>
          </CardContent>
        </Card>
      )}
      resources={(
        <PracticeRelatedResources
          nodes={resourceNodes}
          onStartLearning={onStartLearning}
          canStartLearning={canStartLearning}
          navigationPending={navigationPending}
        />
      )}
    />
  )
}

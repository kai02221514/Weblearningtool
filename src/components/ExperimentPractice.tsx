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
import { LearningFlowProgress } from './LearningFlowProgress'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Textarea } from './ui/textarea'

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
  const [detected, setDetected] = useState<readonly ExperimentPracticeErrorCheck[]>([])
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [displayEvents, setDisplayEvents] = useState<PracticeErrorDisplay[]>([])
  const observed = useRef(new Map<ExperimentPracticeErrorId, ExperimentPracticeErrorCheck['status']>())
  const delivered = useRef(new Set<string>())
  const isJavaScript = challenge.nodeId.startsWith('js-')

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
    setDetected([])
    setConfirmed([])
    onDraftChange(next)
  }

  function check() {
    const checks = checkExperimentPracticeErrors(challenge.nodeId, code)
    const initial = checkExperimentPracticeErrors(challenge.nodeId, challenge.initialCode)
    const errors = checks.filter(check => check.status === 'detected')
    const events: PracticeErrorDisplay[] = []
    for (const check of checks) {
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
    setDetected(errors)
    setEvaluation(evaluateExperimentPracticeCode(challenge, code))
    setConfirmed([])
  }

  function initializePreview() {
    setPreview(previous => ({ code, revision: (previous?.revision ?? 0) + 1 }))
    setConfirmed([])
  }

  const showPreview = preview !== null && preview.code === code
  const edited = code.trim() !== challenge.initialCode.trim()
  const checked = !navigationPending && edited && preview?.code === code && evaluation !== null && detected.length === 0
    && canCompletePractice(evaluation, confirmed)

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
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <Button variant="outline" disabled={navigationPending} onClick={onDashboard}>学習一覧へ戻る</Button>
        <LearningFlowProgress currentStep="practice" />
        <Card>
          <CardHeader>
            <h1 className="text-xl font-semibold">{challenge.title}</h1>
            <p>{challenge.description}</p>
          </CardHeader>
          <CardContent className="space-y-4">
            <ol className="list-decimal space-y-1 pl-5">
              {challenge.requirements.map(requirement => <li key={requirement}>{requirement}</li>)}
            </ol>
            <details>
              <summary className="cursor-pointer">ヒント</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {challenge.hints.map(hint => <li key={hint}>{hint}</li>)}
              </ul>
            </details>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="font-medium" htmlFor="experiment-practice-code">{isJavaScript ? 'HTML・JavaScriptのコード' : 'HTMLコード'}</label>
                <Textarea id="experiment-practice-code" spellCheck={false} className="font-mono text-sm" rows={16}
                  value={code} readOnly={navigationPending} onChange={event => edit(event.target.value)} />
              </div>
              <div className="space-y-2">
                <h2 className="font-medium">プレビュー</h2>
                {showPreview ? (
                  <iframe key={preview.revision} title="実践課題のプレビュー" className="h-[220px] w-full rounded border bg-white"
                    sandbox={isJavaScript ? 'allow-scripts allow-forms' : 'allow-forms'} referrerPolicy="no-referrer" srcDoc={previewDocument(preview.code)} />
                ) : (
                  <p className="text-sm text-muted-foreground">コードを編集し、「プレビューを実行」で表示と操作を試してください。</p>
                )}
              </div>
            </div>
            {navigationPending ? (
              <p role="status" className="text-sm text-muted-foreground">復習先を開いています。</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={initializePreview}>プレビューを実行</Button>
                <Button type="button" onClick={check}>条件を確認</Button>
                <Button type="button" variant="ghost" onClick={() => edit(challenge.initialCode)}>ひな形に戻す</Button>
              </div>
            )}
            {surveyError && <p role="alert" className="text-sm text-red-800">{surveyError}</p>}
            {detected.map(error => (
              <section key={error.errorId} className="space-y-2 rounded border border-orange-200 bg-orange-50 p-3">
                <h2 className="font-medium">{error.label}</h2>
                <p>{error.message}</p>
                <div className="flex flex-wrap gap-2">{reviewLink(error.directNodeId)}</div>
                {error.auxiliaryNodeIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2"><span className="text-sm">関連する復習先</span>
                    {error.auxiliaryNodeIds.map(reviewLink)}
                  </div>
                )}
              </section>
            ))}
            {evaluation && (
              <fieldset className="space-y-3">
                <legend className="font-medium">完了条件</legend>
                <p role="status" className="text-sm text-muted-foreground">
                  {edited ? evaluation.note : 'ひな形を課題の指示に沿って編集してください。'}
                </p>
                {evaluation.conditionResults.map(condition => condition.mode === 'display-only' ? (
                  <label key={condition.id} className="flex items-start gap-2">
                    <input type="checkbox" className="mt-1" disabled={navigationPending || !showPreview || detected.length > 0}
                      checked={confirmed.includes(condition.id)} onChange={event => setConfirmed(current =>
                        event.target.checked ? [...current, condition.id] : current.filter(id => id !== condition.id),
                      )} />
                    <span>{condition.label}</span>
                  </label>
                ) : (
                  <p key={condition.id} className="text-sm">{condition.passed ? '確認済み' : '未達成'} {condition.label}</p>
                ))}
              </fieldset>
            )}
            <Button type="button" disabled={!checked} onClick={onComplete}>実践課題を完了して振り返りへ</Button>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}

import { MAX_REFLECTION_SELECTIONS } from '../features/route/reflectionOptions'
import './reflection-preference.css'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type ComponentProps } from 'react'
import { ArrowRight, CheckCircle, Home } from 'lucide-react'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Textarea } from './ui/textarea'
import { EXPERIMENT_INTRO_ID } from '../domain/experimentCurriculum'
import { LearningFlowProgress } from './LearningFlowProgress'
import type { LearningNodeId } from '../domain/mvpScope'
import {
  MAX_METACOGNITION_NOTE_LENGTH,
  METACOGNITION_CONCEPTS,
  METACOGNITION_NONE,
  METACOGNITION_NONE_LABEL,
  type MetacognitionAnswers,
  type MetacognitionRecord,
} from '../features/learning/metacognition'
import {
  GOAL_ATTAINMENT,
  hasReflection,
  type GoalAttainment,
  type ReflectionAnswers,
} from '../features/learning/learningRecords'

function Choice({ number, ...props }: ComponentProps<'input'> & { number: number }) {
  const key = number <= 9 ? String(number) : undefined
  return (
    <>
      <input {...props} aria-keyshortcuts={key} />
      {key && <kbd aria-hidden="true">{key}</kbd>}
    </>
  )
}

function handleReflectionKey(event: KeyboardEvent, page: HTMLDivElement) {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
    event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
    document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')) return

  const target = event.target
  if (!(target instanceof HTMLElement) || (target !== document.body && !page.contains(target)) ||
    target.closest('textarea, input:not([type="checkbox"]):not([type="radio"]), [contenteditable], [role="textbox"], a, select')) return
  if (event.repeat) {
    // Holding Enter to reach the button must not also submit or leave the result.
    if (event.key === 'Enter') event.preventDefault()
    return
  }
  if (event.key === 'Enter') {
    if (target.closest('button, summary')) return
    const submit = page.querySelector<HTMLButtonElement>('button[type="submit"]:enabled')
    if (!submit) return
    event.preventDefault()
    submit.focus()
  } else if (/^[0-9]$/.test(event.key)) {
    const choice = page.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `form [aria-keyshortcuts="${event.key}"]:enabled`,
    )
    if (!choice) return
    event.preventDefault()
    choice.focus()
    if (choice instanceof HTMLInputElement) choice.click()
  }
}

interface LearningReflectionFormProps {
  onComplete: (
    answers: ReflectionAnswers,
    selection?: readonly string[],
    metacognition?: MetacognitionAnswers,
    freshConceptIds?: readonly string[],
  ) => Promise<void> | void
  onDashboard: () => void
  persistentProgress?: boolean
  showPersonalReflection?: boolean
  currentNodeName: string
  learningObjective: string
  prompt?: ReactNode
  savedReflection?: ReflectionAnswers
  metacognition?: { nodeId: LearningNodeId; saved?: MetacognitionRecord }
  surveyNext?: boolean
  previousRecommendations?: readonly string[]
  recommendationOptions?: readonly { nodeId: string; label: string }[]
  researchSaveStatus?: 'pending' | 'retrying' | 'saved'
  onRetryResearchSave?: () => void
}

export function LearningReflectionForm({
  onComplete,
  onDashboard,
  persistentProgress = false,
  showPersonalReflection = true,
  currentNodeName,
  learningObjective,
  prompt,
  savedReflection,
  metacognition,
  surveyNext = false,
  previousRecommendations = [],
  recommendationOptions,
  researchSaveStatus,
  onRetryResearchSave,
}: LearningReflectionFormProps) {
  const [goalAttainment, setGoalAttainment] = useState<GoalAttainment | null>(savedReflection?.goalAttainment ?? null)
  const [difficulty, setDifficulty] = useState(savedReflection?.difficulty ?? '')
  const [nextAction, setNextAction] = useState(savedReflection?.nextAction ?? '')
  const [{ conceptIds, freshConceptIds }, setConceptSelection] = useState(() => ({
    conceptIds: metacognition?.saved?.conceptIds ?? [],
    freshConceptIds: [] as readonly string[],
  }))
  const [note, setNote] = useState(metacognition?.saved?.note ?? '')
  const [recommendationSelection, setRecommendationSelection] = useState<string[] | undefined>()
  const [isComplete, setIsComplete] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [completionError, setCompletionError] = useState('')
  const page = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    if (isSaving) return
    // Clicking plain text leaves focus on body. Closing a review can return it to the step navigation.
    const handleKey = (event: KeyboardEvent) => {
      if (page.current) handleReflectionKey(event, page.current)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isSaving])

  const hasPrevious = previousRecommendations.length > 0
  let preferenceMessage = hasPrevious ? '前回の希望をそのまま使います。' : '希望を指定せずに進めます。'
  if (recommendationSelection?.length === 0) preferenceMessage = '希望による優先を解除します。'
  else if (recommendationSelection) {
    preferenceMessage = hasPrevious ? '前回の希望を今回選んだ単元に変更します。' : '選んだ単元を優先します。'
  }

  const showsReflection = Boolean(metacognition) || showPersonalReflection
  const concepts = metacognition ? [...METACOGNITION_CONCEPTS[metacognition.nodeId], {
    id: METACOGNITION_NONE, label: METACOGNITION_NONE_LABEL,
  }] : []
  const goals = showPersonalReflection ? Object.entries(GOAL_ATTAINMENT) : []
  const recommendationOffset = concepts.length + (showPersonalReflection ? goals.length + 1 : 0)
  const hasSavedReflection = conceptIds.length > 0 || note.trim().length > 0
    || hasReflection({ goalAttainment, difficulty, nextAction })

  function selectConcept(id: string, checked: boolean) {
    const update = (current: readonly string[]) => {
      if (!checked) return current.filter(selected => selected !== id)
      if (id === METACOGNITION_NONE) return [METACOGNITION_NONE]
      return [...current.filter(selected => selected !== METACOGNITION_NONE && selected !== id), id]
    }
    setConceptSelection(current => ({
      conceptIds: update(current.conceptIds),
      freshConceptIds: update(current.freshConceptIds),
    }))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving || isComplete) return
    setCompletionError('')
    setIsSaving(true)
    try {
      const answers = { goalAttainment, difficulty: difficulty.trim(), nextAction: nextAction.trim() }
      if (metacognition) {
        await onComplete(
          answers,
          recommendationSelection,
          { conceptIds, note: note.trim() },
          freshConceptIds.length > 0 ? freshConceptIds : undefined,
        )
      } else if (recommendationSelection === undefined) {
        await onComplete(answers)
      } else {
        await onComplete(answers, recommendationSelection)
      }
      setIsComplete(true)
    } catch (error) {
      setCompletionError(error instanceof Error ? error.message : '単元の完了を保存できませんでした。')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div ref={page} className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        {!isComplete && (
          <Button onClick={onDashboard} variant="outline" disabled={isSaving}>
            <Home className="mr-2 h-4 w-4" /> 学習一覧へ戻る
          </Button>
        )}
        <LearningFlowProgress currentStep="reflection" nodeId={metacognition?.nodeId} disabled={isComplete || isSaving} />
        {!isComplete && prompt}
        <Card className="reflection-card">
          <CardHeader>
            <h1 ref={heading} tabIndex={-1} className="text-lg font-medium">
              {isComplete ? `${currentNodeName} を完了しました` : showsReflection ? '学習の振り返り' : '単元の完了'}
            </h1>
          </CardHeader>
          <CardContent>
            {isComplete ? (
              <div className="space-y-4">
                <p role="status">
                  {persistentProgress
                    ? hasSavedReflection
                      ? '単元の完了と、入力した振り返りを保存しました。学習一覧の「学習記録」から確認できます。'
                      : '単元の完了を保存しました。'
                    : '今回のセッションに単元の完了と、入力した振り返りを記録しました。'}
                </p>
                {(researchSaveStatus === 'pending' || researchSaveStatus === 'retrying') && (
                  <div className="space-y-3 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
                    <p role="status">
                      {researchSaveStatus === 'pending'
                        ? '研究用の学習記録が未送信です。再読み込み前にこの画面で再送できます。学習は続けられます。'
                        : '研究用の学習記録を再送しています…'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={onRetryResearchSave}
                      disabled={researchSaveStatus === 'retrying'}
                    >
                      研究用の記録を再送する
                    </Button>
                  </div>
                )}
                {researchSaveStatus === 'saved' && <p role="status">研究用の学習記録も保存しました。</p>}
                <Button onClick={onDashboard} autoFocus={researchSaveStatus !== 'pending' && researchSaveStatus !== 'retrying'}>
                  {surveyNext ? 'ホームでアンケートの案内を見る' : '学習一覧で次の推薦を見る'} <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            ) : (
              <form className="space-y-5" onSubmit={submit}>
                <div className="learning-key-guide">
                  {(showsReflection || Boolean(recommendationOptions?.length)) && <span>数字キーで選択・切り替え</span>}
                  {metacognition && <span><kbd>0</kbd> 学習メモへ</span>}
                  <span><kbd>Tab</kbd> 次の項目へ</span>
                  <span><kbd>Enter</kbd> 完了ボタンへ、もう一度押して確定</span>
                  {showsReflection && <span>文字入力中は <kbd>Enter</kbd> で改行、<kbd>Tab</kbd> で入力欄を出る</span>}
                </div>
                <p className="rounded-md bg-blue-50 p-3 text-sm">
                  <strong>「{currentNodeName}」の目標</strong><br />
                  {learningObjective}
                </p>
                {metacognition && (
                  <>
                    <fieldset className="space-y-2" disabled={isSaving}>
                      <legend className="font-medium">この単元でつまずいた概念はどれですか？</legend>
                      <p className="text-sm text-muted-foreground">
                        回答は任意です。複数選べます。新しく選んだ概念だけ、今回の学習中の復習推薦に反映します。
                        「{METACOGNITION_NONE_LABEL}」を選んで確定すると、この単元のつまずきに基づく推薦を解除します。
                      </p>
                      {concepts.map(({ id, label }, index) => (
                        <label key={id} className="flex min-h-8 items-center gap-2">
                          <Choice number={index + 1} type="checkbox" checked={conceptIds.includes(id)}
                            onChange={event => selectConcept(id, event.target.checked)} />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                    <div className="space-y-2">
                      <label htmlFor="metacognition-note" className="font-medium">学習メモ（任意）</label>
                      <p id="metacognition-note-hint" className="text-sm text-muted-foreground">
                        次に試したいことや、まだ説明しにくいことを500字以内で残せます。名前やメールアドレスなどの個人情報は書かないでください。
                      </p>
                      <Textarea id="metacognition-note" aria-keyshortcuts="0" maxLength={MAX_METACOGNITION_NOTE_LENGTH}
                        aria-describedby="metacognition-note-hint" value={note} disabled={isSaving}
                        onChange={event => setNote(event.target.value)}
                        placeholder={metacognition.nodeId === EXPERIMENT_INTRO_ID
                          ? 'たとえば「ボタンの見た目と、押した後の動きをどの言語が担当するか、もう一度確かめたい。」'
                          : 'たとえば「実践では正しく書けた。理由を説明するために、教材の例をもう一度見比べたい。」'}
                      />
                      {metacognition.saved && (
                        <p className="text-sm text-muted-foreground">
                          選択もメモも空欄で完了すると、前回の振り返りが残ります。
                        </p>
                      )}
                    </div>
                  </>
                )}
                {showPersonalReflection && <>
                <p className="text-sm text-muted-foreground">
                  {persistentProgress
                    ? '入力は任意です。学習記録に保存されます。名前などの個人情報は書かないでください。'
                    : '入力は任意です。学習記録は今回のセッション内で確認できます。'}
                </p>
                <fieldset className="space-y-2" disabled={isSaving}>
                  <legend className="font-medium">目標をどのくらい達成できましたか？</legend>
                  {goals.map(([value, label], index) => (
                    <label key={value} className="flex min-h-8 items-center gap-2">
                      <Choice number={concepts.length + index + 1} type="radio" name="goal-attainment" value={value}
                        checked={goalAttainment === value}
                        onChange={() => setGoalAttainment(value as GoalAttainment)}
                      />
                      {label}
                    </label>
                  ))}
                  <label className="flex min-h-8 items-center gap-2">
                    <Choice number={recommendationOffset} type="radio" name="goal-attainment" checked={goalAttainment === null}
                      onChange={() => setGoalAttainment(null)}
                    />
                    回答しない
                  </label>
                </fieldset>
                <div className="space-y-2">
                  <label htmlFor="reflection-difficulty" className="font-medium">どこで、なぜつまずきましたか？</label>
                  <Textarea id="reflection-difficulty" maxLength={500} value={difficulty} disabled={isSaving}
                    onChange={event => setDifficulty(event.target.value)}
                    placeholder="例：内側と外側のタグを見分けられず、閉じる順番が逆になった。"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="reflection-next-action" className="font-medium">次に試すこと・行動計画</label>
                  <Textarea id="reflection-next-action" maxLength={500} value={nextAction} disabled={isSaving}
                    onChange={event => setNextAction(event.target.value)}
                    placeholder="例：次の課題で、閉じタグを書く前に字下げで入れ子を確認する。"
                  />
                </div>
                </>}
                {recommendationOptions && recommendationOptions.length > 0 && (
                  <fieldset className="reflection-preference" disabled={isSaving}>
                    <legend>次に学びたい単元（任意）</legend>
                    <p>チェックすると、単元の完了後にホームの「おすすめルート」で優先します。前提単元や復習が先に出ることもあります。</p>
                    {recommendationOptions.length > 1 && (
                      <p>最大{Math.min(MAX_REFLECTION_SELECTIONS, recommendationOptions.length)}件まで選べます。</p>
                    )}
                    {recommendationOptions.map(({ nodeId, label }, index) => {
                      const selected = recommendationSelection?.includes(nodeId) ?? false
                      return (
                        <label key={nodeId}>
                          <Choice
                            number={recommendationOffset + index + 1}
                            type="checkbox"
                            checked={selected}
                            disabled={!selected && (recommendationSelection?.length ?? 0) >= MAX_REFLECTION_SELECTIONS}
                            onChange={event => {
                              const current = recommendationSelection ?? []
                              const next = event.target.checked ? [...current, nodeId] : current.filter(id => id !== nodeId)
                              setRecommendationSelection(next.length ? next : undefined)
                            }}
                          />
                          {label}
                        </label>
                      )
                    })}
                    {hasPrevious && (
                      <>
                        <p>前回の希望「{previousRecommendations.join('」「')}」</p>
                        <div className="reflection-actions">
                          <label>
                            <Choice number={recommendationOffset + recommendationOptions.length + 1} type="radio" name="route-reflection-action"
                              checked={recommendationSelection === undefined}
                              onChange={() => setRecommendationSelection(undefined)} />
                            前回の希望を残す
                          </label>
                          <label>
                            <Choice number={recommendationOffset + recommendationOptions.length + 2} type="radio" name="route-reflection-action"
                              checked={recommendationSelection?.length === 0}
                              onChange={() => setRecommendationSelection([])} />
                            前回の希望を取り消す
                          </label>
                        </div>
                      </>
                    )}
                    <p role="status">
                      <ArrowRight aria-hidden="true" size={18} />
                      {preferenceMessage}
                    </p>
                    <small>希望は今回の学習中だけ有効です。</small>
                  </fieldset>
                )}
                {completionError && <p role="alert" className="text-sm text-red-800">{completionError}</p>}
                <Button type="submit" disabled={isSaving}>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  {isSaving ? '学習記録を保存しています…' : showsReflection ? '振り返りを確定して単元を完了する' : '単元を完了する'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

import { isTenNodeId, isLocalPractice, TEN_EDITOR_MATERIAL, TEN_INTRO_ID } from '../domain/tenCurriculum'
import { EXPERIMENT_PRACTICE_ERRORS } from '../features/practice/experimentErrorChecks'
import { useId, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { getLearningNodes } from '../domain/mvpScope'
import type { PracticeErrorId } from '../features/learning/learningRecords'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'
import { SUBMISSION_NESTING_ERROR_ID } from '../features/practice/submissionNesting'
import type { ExperimentSurvey, SurveyAnswer, SurveyAnswers, SurveyQuestion } from '../utils/experimentSurvey'
import { Textarea } from './ui/textarea'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import './post-learning-survey.css'

interface Props {
  survey: ExperimentSurvey
  draftAnswers: SurveyAnswers
  onDraftChange: Dispatch<SetStateAction<SurveyAnswers>>
  draftFeedback?: string
  onFeedbackChange?: (text: string) => void
  onSubmit: (answers: SurveyAnswers, feedback?: string) => Promise<void>
  onLogout: () => void
  onDashboard?: () => void
}

const errorLabels: Partial<Record<PracticeErrorId, string>> = {
  [SUBMISSION_NESTING_ERROR_ID]: 'HTMLの終了タグの順序',
  [CSS_MISSING_SEMICOLON_ERROR_ID]: 'CSS宣言を区切るセミコロン',
}

const nodeTitles = new Map(getLearningNodes().map(node => [node.id, node.title]))

function groupAvailableQuestions(questions: readonly SurveyQuestion[]) {
  const groups: { title?: string; questions: SurveyQuestion[] }[] = []
  for (const question of questions) {
    if (!question.available) continue
    const group = groups.at(-1)
    if (group && group.title === question.section) group.questions.push(question)
    else groups.push({ title: question.section, questions: [question] })
  }
  return groups
}

function SurveyQuestionField({ question, showReference, sequence, scale, answer, saving, saved, onChange }: {
  question: SurveyQuestion
  showReference: boolean
  sequence?: string[]
  scale: ExperimentSurvey['scale']
  answer?: SurveyAnswer | 'not_applicable'
  saving: boolean
  saved: boolean
  onChange: (value?: number) => void
}) {
  const contextId = useId()
  const field = useRef<HTMLFieldSetElement>(null)
  const ref = showReference ? question.reference_node_id : undefined
  const unit = ref ? nodeTitles.get(ref) : undefined
  // Use the visit frozen at issuance. Older responses have no material version.
  const choice = ref && (ref === TEN_INTRO_ID || (isLocalPractice(ref)
    && question.reference_material_version !== TEN_EDITOR_MATERIAL))
  const format = ref && isTenNodeId(ref) && question.id.startsWith('practice_difficulty_')
    ? (choice ? '選択式' : 'コード編集') : undefined
  const groupScale = question.scale ?? scale

  return (
    <fieldset ref={field} className="post-survey-question" disabled={saving || saved} aria-describedby={unit || sequence ? contextId : undefined}>
      <legend>{question.text}</legend>
      {unit && <p id={contextId} className="post-survey-reference"><strong>振り返る単元</strong> {unit}{format && `（${format}）`}</p>}
      {sequence && (
        <ol id={contextId} aria-label="各単元を初めて開いた順番" className="post-survey-sequence">
          {sequence.map((name, index) => <li key={index}>{name}</li>)}
        </ol>
      )}
      <div className="post-survey-scale">
        {groupScale.map(option => (
          <label key={option.value} className="post-survey-option">
            <input
              type="radio"
              name={question.id}
              required={!saved}
              checked={answer === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {saved && (answer === 'unseen' || answer === 'unanswered' || answer === undefined) && (
        <p className="post-survey-answer-state">{answer === 'unseen' ? '未体験' : '未回答'}</p>
      )}
      {!saved && typeof answer === 'number' && (
        <Button type="button" className="post-survey-clear" variant="outline" onClick={() => {
          onChange()
          field.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
        }}>
          選択を取り消す
        </Button>
      )}
    </fieldset>
  )
}

export function PostLearningSurvey({ survey, draftAnswers, onDraftChange, draftFeedback, onFeedbackChange, onSubmit, onLogout, onDashboard }: Props) {
  const [localFeedback, setLocalFeedback] = useState('')
  const feedback = draftFeedback ?? localFeedback
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const receipt = useRef<HTMLParagraphElement>(null)
  const groupIdPrefix = useId()
  const routeForm = survey.version === 'follow-up/5'
  const appSurvey = survey.version === 'follow-up/6'
  const feedbackTitle = appSurvey ? 'ご意見・ご感想' : '今回の学習についての感想・意見'
  const initial = survey.initial_node_id && nodeTitles.get(survey.initial_node_id)
  const sequence = survey.sequence_node_ids?.map(id => nodeTitles.get(id))
  const groups = groupAvailableQuestions(survey.questions)
  const questions = groups.flatMap(group => group.questions)
  const missing = questions.filter(question =>
    !(question.scale ?? survey.scale).some(option => option.value === draftAnswers[question.id])
  ).length
  const canSubmit = survey.answers === null && questions.length > 0 && missing === 0
  const recommendation = !appSurvey && survey.recommendation_node_id ? nodeTitles.get(survey.recommendation_node_id) : undefined
  const errorLabel = !appSurvey && survey.error_code ? errorLabels[survey.error_code] ?? EXPERIMENT_PRACTICE_ERRORS.find(item => item.errorId === survey.error_code)?.label : undefined
  const errorUnit = survey.error_node_id && nodeTitles.get(survey.error_node_id)
  const hasReferenceContext = survey.recommendation_node_id !== undefined || survey.error_code !== undefined

  useLayoutEffect(() => {
    if (!receipt.current) return
    receipt.current.focus({ preventScroll: true })
    const viewport = document.scrollingElement ?? document.documentElement
    viewport.scrollTop = 0
  }, [survey.answers])

  const submit = async () => {
    if (submitting.current || !canSubmit) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      const ratings = Object.fromEntries(questions.map(({ id }) => [id, draftAnswers[id]]))
      if (survey.feedback_enabled && feedback.trim()) await onSubmit(ratings, feedback.trim())
      else await onSubmit(ratings)
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : '回答を保存できませんでした。')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  if (routeForm && questions.some(q =>
    (q.id === 'initial_recommendation_fit' && !initial) ||
    (q.id === 'learning_sequence_fit' && (!sequence || sequence.length < 2 || sequence.some(name => !name)))
  )) {
    return <main className="post-survey-page">
      <p role="alert">振り返る単元を確認できません。再読み込みしても表示されない場合は研究担当者にお知らせください。</p>
      <Button onClick={onLogout}>ログイン画面へ戻る</Button>
    </main>
  }

  return (
    <main className="post-survey-page">
      <Card className="post-survey">
        <CardHeader className="post-survey-header">
          <h1>学習後アンケート</h1>
          {survey.answers && <p ref={receipt} tabIndex={-1} className="post-survey-saved" role="status">回答を保存しました。</p>}
          {!survey.answers && questions.length > 0 && (appSurvey ? (
            <>
              <p>学習お疲れさまでした。</p>
              <p>このアンケートでは、アプリの使いやすさや、学習を進める中で感じたことについてお伺いします。</p>
              <p>初回診断から学習を終えるまでの体験全体を振り返り、ご自身の率直な感想をお聞かせください。</p>
            </>
          ) : (
            <p>アンケートの提出は任意です。提出する場合は、{survey.feedback_enabled ? '選択式の' : ''}全{questions.length}問に回答してください。保存後は変更できません。</p>
          ))}
          {!appSurvey && !survey.answers && groups.length > 0 && !hasReferenceContext && (
            <p className="text-sm text-muted-foreground">
              推薦カードから最後に始めた単元について回答してください。カードから始めていない場合は、最後に表示された開始可能なおすすめのうち、最上位の単元を振り返ってください。
              エラーの設問では、練習中に自分で生じさせたエラーで、案内が表示された最後のものを振り返ってください。
            </p>
          )}
          {((recommendation && !routeForm) || (errorLabel && !survey.error_origin)) && (
            <dl className="post-survey-context">
              {recommendation && !routeForm && (
                <div>
                  <dt>推薦の設問で振り返る単元</dt>
                  <dd>{recommendation}</dd>
                </div>
              )}
              {errorLabel && !survey.error_origin && (
                <div>
                  <dt>エラー支援の設問で振り返るエラー</dt>
                  <dd>{errorLabel}</dd>
                </div>
              )}
            </dl>
          )}
        </CardHeader>
        <CardContent className="post-survey-content">
          <form onSubmit={event => { event.preventDefault(); void submit() }} className="post-survey-form">
            {groups.length === 0 && <p>今回の体験に該当する設問はありません。提出は不要です。</p>}
            {groups.map(({ title, questions }, groupIndex) => {
              const titleId = title ? `${groupIdPrefix}-${groupIndex}` : undefined
              return (
                <section key={questions[0].id} className="post-survey-section" aria-labelledby={titleId}>
                  {title && <h2 id={titleId}>{title}</h2>}
                  {routeForm && recommendation && questions.some(q => q.id === 'next_clarity') && (
                    <p className="post-survey-reference">この欄では「<strong>{recommendation}</strong>」についてお答えください。</p>
                  )}
                  {survey.error_origin && errorLabel && questions.some(q =>
                    q.id === 'error_explanation' || q.id === 'review_guidance'
                  ) && (
                    <p className="post-survey-reference">
                      {errorUnit && <strong>「{errorUnit}」</strong>}
                      {survey.error_origin === 'seeded' ? '課題のひな形に含まれていた' : '実践中の編集で生じた'}
                      「{errorLabel}」について、表示された案内を思い出してください。
                    </p>
                  )}
                  {questions.map(question => (
                    <SurveyQuestionField
                      key={question.id}
                      showReference={!appSurvey}
                      question={routeForm && initial && question.id === 'initial_recommendation_fit'
                        ? { ...question, text: question.text.replace('『○○』', '『' + initial + '』') } : question}
                      sequence={routeForm && question.id === 'learning_sequence_fit'
                        ? sequence?.filter((name): name is string => !!name) : undefined}
                      scale={survey.scale}
                      answer={(survey.answers ?? draftAnswers)[question.id]}
                      saving={saving}
                      saved={survey.answers !== null}
                      onChange={value => onDraftChange(previous => {
                        const next = { ...previous }
                        if (value === undefined) delete next[question.id]
                        else next[question.id] = value
                        return next
                      })}
                    />
                  ))}
                </section>
              )
            })}
            {survey.feedback_enabled && questions.length > 0 && (
              <section className="post-survey-feedback">
                <h2>{survey.answers ? feedbackTitle : (
                  <label htmlFor="survey-feedback">{feedbackTitle}（任意）</label>
                )}</h2>
                {!survey.answers && (appSurvey ? (
                  <div id="feedback-guide">
                    <p>このアプリを使ってみて、良かった点、使いにくかった点、学習中に困ったこと、改善してほしい点などがあれば、自由にお書きください。</p>
                    <p>名前やメールアドレスなどの個人情報は記入しないでください。</p>
                  </div>
                ) : (
                  <p id="feedback-guide">良かった点、迷ったこと、改善してほしい点などを自由にお書きください。研究に使用するため、名前やメールアドレスなどの個人情報は書かないでください。</p>
                ))}
                {survey.answers ? (
                  <p className="saved-feedback">{survey.feedback || '記入なし'}</p>
                ) : (
                  <>
                    <Textarea id="survey-feedback" rows={5} maxLength={1000} disabled={saving}
                      aria-describedby="feedback-guide feedback-length"
                      value={feedback} onChange={event => (onFeedbackChange ?? setLocalFeedback)(event.target.value)} />
                    <small id="feedback-length">{feedback.length} / 1000文字</small>
                  </>
                )}
              </section>
            )}
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            {!survey.answers && questions.length > 0 && (
              <div className="post-survey-progress">
                <p role="status">{missing > 0 ? `未回答が${missing}問あります。` : 'すべての設問に回答しました。'}</p>
                {missing > 0 && (
                  <Button type="button" variant="outline" onClick={event => {
                    const input = event.currentTarget.form?.querySelector<HTMLInputElement>('input:invalid')
                    input?.focus()
                    input?.closest('fieldset')?.scrollIntoView?.({ block: 'center' })
                  }}>最初の未回答へ</Button>
                )}
              </div>
            )}
            <div className="post-survey-actions">
              {!survey.answers && questions.length > 0 && (
                <Button type="submit" disabled={saving || !canSubmit}>{saving ? '保存中…' : '回答を保存する'}</Button>
              )}
              {onDashboard && <Button type="button" variant="outline" onClick={onDashboard} disabled={saving}>学習一覧へ戻る</Button>}
              <Button type="button" variant="outline" onClick={onLogout} disabled={saving}>ログイン画面へ戻る</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}

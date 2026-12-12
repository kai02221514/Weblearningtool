import { EXPERIMENT_PRACTICE_ERRORS } from '../features/practice/experimentErrorChecks'
import { useId, useRef, useState } from 'react'
import { getLearningNodes } from '../domain/mvpScope'
import type { PracticeErrorId } from '../features/learning/learningRecords'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'
import { SUBMISSION_NESTING_ERROR_ID } from '../features/practice/submissionNesting'
import type { ExperimentSurvey, SurveyAnswer, SurveyAnswers, SurveyQuestion } from '../utils/experimentSurvey'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import './post-learning-survey.css'

interface Props {
  survey: ExperimentSurvey
  onSubmit: (answers: SurveyAnswers) => Promise<void>
  onLogout: () => void
  onDashboard?: () => void
}

const errorLabels: Partial<Record<PracticeErrorId, string>> = {
  [SUBMISSION_NESTING_ERROR_ID]: 'HTMLの終了タグの順序',
  [CSS_MISSING_SEMICOLON_ERROR_ID]: 'CSS宣言を区切るセミコロン',
}

const nodeTitles = new Map(getLearningNodes().map(node => [node.id, node.title]))
const optionalOptions = [
  { value: 'unseen', label: '見ていない・体験していない' },
  { value: 'unanswered', label: '回答しない' },
] as const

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

function SurveyQuestionField({ question, scale, answer, disabled, onChange }: {
  question: SurveyQuestion
  scale: ExperimentSurvey['scale']
  answer?: SurveyAnswer | 'not_applicable'
  disabled: boolean
  onChange: (value: SurveyAnswer) => void
}) {
  const contextId = useId()
  const unit = question.reference_node_id ? nodeTitles.get(question.reference_node_id) : undefined
  const groupScale = question.scale ?? scale
  const renderOption = (option: { value: SurveyAnswer; label: string }) => (
    <label key={option.value} className="post-survey-option">
      <input
        type="radio"
        name={question.id}
        checked={answer === option.value}
        onChange={() => onChange(option.value)}
      />
      <span>{option.label}</span>
    </label>
  )

  return (
    <fieldset className="post-survey-question" disabled={disabled} aria-describedby={unit ? contextId : undefined}>
      <legend>{question.text}</legend>
      {unit && <p id={contextId} className="post-survey-reference"><strong>振り返る単元</strong> {unit}</p>}
      <div className="post-survey-scale">
        {groupScale.map(renderOption)}
      </div>
      <div className="post-survey-alternatives">
        {optionalOptions.map(renderOption)}
      </div>
    </fieldset>
  )
}

export function PostLearningSurvey({ survey, onSubmit, onLogout, onDashboard }: Props) {
  const [answers, setAnswers] = useState<SurveyAnswers>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const groupIdPrefix = useId()
  const groups = groupAvailableQuestions(survey.questions)
  const recommendation = survey.recommendation_node_id ? nodeTitles.get(survey.recommendation_node_id) : undefined
  const errorLabel = survey.error_code ? errorLabels[survey.error_code] ?? EXPERIMENT_PRACTICE_ERRORS.find(item => item.errorId === survey.error_code)?.label : undefined
  const hasReferenceContext = survey.recommendation_node_id !== undefined || survey.error_code !== undefined

  const submit = async () => {
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      await onSubmit(answers)
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : '回答を保存できませんでした。')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <main className="post-survey-page">
      <Card className="post-survey">
        <CardHeader className="post-survey-header">
          <h1>学習後アンケート</h1>
          {survey.answers
            ? <p className="post-survey-saved" role="status">回答を保存しました。</p>
            : groups.length > 0 && <p>今回の学習を振り返り、当てはまる選択肢を選んでください。答えにくい設問は飛ばせます。</p>}
          {!survey.answers && groups.length > 0 && !hasReferenceContext && (
            <p className="text-sm text-muted-foreground">
              推薦カードから最後に始めた単元について回答してください。カードから始めていない場合は、最後に表示された開始可能なおすすめのうち、最上位の単元を振り返ってください。
              エラーの設問では、練習中に自分で生じさせたエラーで、案内が表示された最後のものを振り返ってください。
            </p>
          )}
          {(recommendation || errorLabel) && (
            <dl className="post-survey-context">
              {recommendation && (
                <div>
                  <dt>推薦の設問で振り返る単元</dt>
                  <dd>{recommendation}</dd>
                </div>
              )}
              {errorLabel && (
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
            {groups.length === 0 && <p>今回の体験に該当する設問はありません。</p>}
            {groups.map(({ title, questions }, groupIndex) => {
              const titleId = title ? `${groupIdPrefix}-${groupIndex}` : undefined
              return (
                <section key={questions[0].id} className="post-survey-section" aria-labelledby={titleId}>
                  {title && <h2 id={titleId}>{title}</h2>}
                  {questions.map(question => (
                    <SurveyQuestionField
                      key={question.id}
                      question={question}
                      scale={survey.scale}
                      answer={(survey.answers ?? answers)[question.id]}
                      disabled={saving || survey.answers !== null}
                      onChange={value => setAnswers(previous => ({ ...previous, [question.id]: value }))}
                    />
                  ))}
                </section>
              )
            })}
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            <div className="post-survey-actions">
              {!survey.answers && <Button type="submit" disabled={saving}>{saving ? '保存中…' : '回答を保存する'}</Button>}
              {onDashboard && <Button type="button" variant="outline" onClick={onDashboard} disabled={saving}>学習一覧へ戻る</Button>}
              <Button type="button" variant="outline" onClick={onLogout} disabled={saving}>ログイン画面へ戻る</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}

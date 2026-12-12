import { EXPERIMENT_PRACTICE_ERRORS } from '../features/practice/experimentErrorChecks'
import { useRef, useState } from 'react'
import { getLearningNodes } from '../domain/mvpScope'
import type { PracticeErrorId } from '../features/learning/learningRecords'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'
import { SUBMISSION_NESTING_ERROR_ID } from '../features/practice/submissionNesting'
import type { ExperimentSurvey, SurveyAnswers } from '../utils/experimentSurvey'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'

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

export function PostLearningSurvey({ survey, onSubmit, onLogout, onDashboard }: Props) {
  const [answers, setAnswers] = useState<SurveyAnswers>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const submitting = useRef(false)
  const questions = survey.questions.filter(question => question.available)
  const recommendation = getLearningNodes().find(node => node.id === survey.recommendation_node_id)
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
    <main className="min-h-screen bg-gray-50 px-4 py-8">
      <Card className="mx-auto max-w-2xl">
        <CardHeader>
          <h1 className="text-lg font-semibold">学習後アンケート</h1>
          {survey.answers && <p role="status">回答を保存しました。</p>}
          {!survey.answers && questions.length > 0 && !hasReferenceContext && (
            <p className="text-sm text-muted-foreground">
              推薦カードから最後に始めた単元について回答してください。カードから始めていない場合は、最後に表示された開始可能なおすすめのうち、最上位の単元を振り返ってください。
              エラーの設問では、練習中に自分で生じさせたエラーで、案内が表示された最後のものを振り返ってください。
            </p>
          )}
          {(recommendation || errorLabel) && (
            <dl className="space-y-2 rounded-md bg-muted px-3 py-2 text-sm">
              {recommendation && (
                <div>
                  <dt className="font-medium">推薦の設問で振り返る単元</dt>
                  <dd>{recommendation.title}</dd>
                </div>
              )}
              {errorLabel && (
                <div>
                  <dt className="font-medium">エラー支援の設問で振り返るエラー</dt>
                  <dd>{errorLabel}</dd>
                </div>
              )}
            </dl>
          )}
        </CardHeader>
        <CardContent>
          <form onSubmit={event => { event.preventDefault(); void submit() }} className="space-y-6">
            {questions.length === 0 && <p>今回の体験に該当する設問はありません。</p>}
            {questions.map(question => (
              <fieldset key={question.id} disabled={saving || survey.answers !== null} className="space-y-2">
                <legend className="mb-2 font-medium">{question.text}</legend>
                {[...survey.scale, { value: 'unseen' as const, label: '見ていない・体験していない' },
                  { value: 'unanswered' as const, label: '回答しない' }].map(option => (
                  <label key={option.value} className="flex min-h-8 items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={question.id}
                      checked={(survey.answers ?? answers)[question.id] === option.value}
                      onChange={() => setAnswers(previous => ({ ...previous, [question.id]: option.value }))}
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
            ))}
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            <div className="flex flex-wrap gap-3">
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

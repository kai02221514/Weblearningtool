import type { LearnerAccess } from '../utils/learnerSession'
import { useState } from 'react'
import { Button } from './ui/button'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Alert, AlertDescription } from './ui/alert'
import { BookOpen, ArrowRight, AlertCircle, CheckCircle } from 'lucide-react'
import { experimentDiagnosisQuestions, standardDiagnosisQuestions } from '../data/questionConfig'
import {
  isDiagnosisForCurriculum,
  validateDiagnosisAnswers,
  type DiagnosisAnswers,
} from '../../supabase/functions/_shared/diagnosis'
import { saveDiagnosis } from '../utils/auth'

export interface SurveyData {
  programming_experience?: string
  rule_confidence?: string
  knowledge_concept?: string
  [key: string]: string | undefined
}

interface SignupSurveyProps {
  userName: string
  accessToken: LearnerAccess
  onComplete: (answers: DiagnosisAnswers) => void
  saveAnswers?: (answers: DiagnosisAnswers, accessToken: LearnerAccess) => Promise<DiagnosisAnswers>
  initialAnswers?: DiagnosisAnswers
  preview?: boolean
  experimentCurriculum?: boolean
  needsNewDiagnosis?: boolean
  newConsentPeriod?: boolean
  fixedDiagnosis?: boolean
  onCancel?: () => void
  onReturnToLogin?: () => void
}

export function SignupSurvey({
  userName, accessToken, onComplete, initialAnswers, onCancel, onReturnToLogin, saveAnswers,
  preview = false, experimentCurriculum = false, needsNewDiagnosis = false, newConsentPeriod = false, fixedDiagnosis = false,
}: SignupSurveyProps) {
  const questionConfig = experimentCurriculum ? experimentDiagnosisQuestions : standardDiagnosisQuestions
  const [formData, setFormData] = useState<SurveyData>(() =>
    initialAnswers && isDiagnosisForCurriculum(initialAnswers, experimentCurriculum) ? { ...initialAnswers } : {}
  )
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [saveFailure, setSaveFailure] = useState<'retry' | 'conflict' | null>(null)
  const requiresLogin = saveFailure === 'conflict'
  const fixedAnswers = fixedDiagnosis && Boolean(initialAnswers)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault()
    if (isLoading || requiresLogin) return
    setError('')
    
    const unanswered = questionConfig.find(question => !formData[question.id])
    if (unanswered) {
      setError('すべての必須項目に回答してください')
      document.getElementById(unanswered.id)?.focus()
      return
    }

    const validation = validateDiagnosisAnswers({
      programming_experience: formData.programming_experience,
      rule_confidence: formData.rule_confidence,
      knowledge_concept: formData.knowledge_concept,
    })

    if (!validation.success || !isDiagnosisForCurriculum(validation.data, experimentCurriculum)) {
      setError('診断に必要な3項目へ回答してください')
      return
    }

    setIsLoading(true)

    try {
      const answers = saveAnswers
        ? await saveAnswers(validation.data, accessToken)
        : (await saveDiagnosis(validation.data, accessToken)).answers
      onComplete(answers)
    } catch (err: unknown) {
      if (fixedDiagnosis) setSaveFailure(err instanceof Error && err.name === 'DiagnosisFixedError' ? 'conflict' : 'retry')
      setError(err instanceof Error ? err.message : '診断の保存に失敗しました')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        <Card className="shadow-xl">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
              <BookOpen className="w-8 h-8 text-primary" />
            </div>
            <CardTitle className="text-2xl">{onCancel ? '診断に再回答する' : '初回診断（必須）'}</CardTitle>
            <CardDescription className="text-base mt-2">
              {requiresLogin ? '保存済みの初回診断と回答が異なります。'
                : fixedAnswers ? '保存済みの初回診断と同じ回答で手続きを続けてください。'
                : saveFailure === 'retry' ? '同じ回答で再送できます。ログインし直すと保存状況を確認できます。'
                : preview ? '3問に答えると、学習の開始位置と次のおすすめを確認できます。' : newConsentPeriod
                ? '今回の研究参加後の初回診断です。学習の開始位置を決める3問にお答えください。'
                : needsNewDiagnosis
                ? '教材に合わせて診断の内容を更新しました。もう一度3問にお答えください。完了した単元の記録は引き継がれます。'
                : `${userName}さんの回答を保存し、学習の開始位置と次に学ぶ単元を決めます。`}
            </CardDescription>
          </CardHeader>
          
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <Alert>
                <CheckCircle className="h-4 w-4" />
                <AlertDescription>
                  {fixedDiagnosis ? newConsentPeriod
                    ? 'この3問の回答を研究用の初回記録として保存します。保存後は回答を変更できません。'
                    : '初回診断の回答は保存後に変更できません。'
                    : preview ? '試読中の回答は画面を閉じると消えます。' : newConsentPeriod ? 'この3問の回答を研究用の初回記録として保存します。後から診断に再回答しても、初回記録は変わりません。'
                    : 'この診断で保存するのは、開始判定に必要な以下の3項目だけです。'}
                </AlertDescription>
              </Alert>

              {questionConfig.map((question) => (
                <div className="space-y-2" key={question.id}>
                  <Label htmlFor={question.id} className={experimentCurriculum ? 'leading-relaxed' : undefined}>
                    {question.label}
                  </Label>
                  {'tasks' in question && (
                    <div id="role-question" className="space-y-2 text-sm">
                      <p>{question.prompt}</p>
                      <ol className="space-y-1" style={{ listStyleType: 'decimal', paddingLeft: '1.5em' }}>
                        {question.tasks.map(task => <li key={task}>{task}</li>)}
                      </ol>
                    </div>
                  )}
                  <Select
                    disabled={isLoading || fixedAnswers || saveFailure !== null}
                    value={String(formData[question.id] ?? '')}
                    onValueChange={(value) => setFormData(prev => ({ ...prev, [question.id]: value }))}
                  >
                    <SelectTrigger id={question.id} aria-describedby={'tasks' in question ? 'role-question' : undefined}>
                      <SelectValue placeholder={question.placeholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {question.options.map(option => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
              
              {error && (
                <Alert className="mt-4" variant="destructive" role="alert" aria-live="assertive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="ml-3">
                    {error}
                  </AlertDescription>
                </Alert>
              )}
              
              {!requiresLogin && (
                <Button type="submit" className="w-full" size="lg" disabled={isLoading}>
                  {preview ? '診断結果とおすすめを見る' : isLoading ? '診断を保存しています...'
                    : fixedAnswers ? '保存済みの回答を再送する'
                    : saveFailure === 'retry' ? '同じ回答を再送する' : '診断を保存して推薦を見る'}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              )}
              {onCancel && (
                <Button type="button" variant="outline" className="w-full" onClick={onCancel} disabled={isLoading}>
                  変更せず学習一覧へ戻る
                </Button>
              )}
              {onReturnToLogin && (
                <Button type="button" variant="outline" className="w-full" onClick={onReturnToLogin} disabled={isLoading}>
                  ログイン画面へ戻る
                </Button>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

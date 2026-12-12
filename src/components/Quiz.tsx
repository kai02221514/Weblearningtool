import { useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback, type KeyboardEvent } from 'react'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Progress } from './ui/progress'
import { RadioGroup, RadioGroupItem } from './ui/radio-group'
import { Label } from './ui/label'
import { Input } from './ui/input'
import { Badge } from './ui/badge'
import { CheckCircle, XCircle, RotateCcw, ArrowRight, Home, AlertTriangle } from 'lucide-react'
import {
  QuizAttemptInputError,
  addQuizAttempt,
  getQuizAttemptState,
  type QuizAttemptResult,
} from '../features/quiz/attempts'
import {
  QuizGradingInputError,
  type QuizQuestionGradingResult,
} from '../features/quiz/grading'
import {
  createEmptyQuizAnswerState,
  buildQuizSubmission,
  getQuizQuestionAnswer,
  gradeQuizUiAnswerState,
  isQuizQuestionAnswered,
  isQuizReadyToSubmit,
  resolveQuizByNodeId,
  setQuizQuestionAnswer,
  type QuizUiAnswerState,
} from '../features/quiz/quizUiModel'
import type { QuizId, QuizQuestion } from '../features/quiz/types'
import { EXPERIMENT_INTRO_ID } from '../domain/experimentCurriculum'
import { LearningFlowProgress } from './LearningFlowProgress'

interface QuizProps {
  nodeId: string
  nodeName: string
  onComplete: (score: number) => void
  onDashboard: () => void
  onReturnToLearning: () => void
  onAttemptFinalized: (attempt: QuizAttemptResult) => void
  attemptHistory: readonly QuizAttemptResult[]
  includeReflection?: boolean
}

export function Quiz({
  nodeId,
  nodeName,
  onComplete,
  onDashboard,
  onReturnToLearning,
  onAttemptFinalized,
  attemptHistory,
  includeReflection,
}: QuizProps) {
  const quiz = resolveQuizByNodeId(nodeId)
  const continueLabel = nodeId === EXPERIMENT_INTRO_ID ? '合格済み：振り返りへ進む' : '合格済み：実践課題へ進む'
  const [currentQuestion, setCurrentQuestion] = useState(0)
  const [answers, setAnswers] = useState<QuizUiAnswerState>(() =>
    quiz === null ? {} : createEmptyQuizAnswerState(quiz)
  )
  const [currentAttempt, setCurrentAttempt] = useState<QuizAttemptResult | null>(null)
  const [attemptStartedAt, setAttemptStartedAt] = useState(() => new Date().toISOString())
  const [submitError, setSubmitError] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [nodeId])

  useEffect(() => {
    setCurrentQuestion(0)
    setAnswers(quiz === null ? {} : createEmptyQuizAnswerState(quiz))
    setCurrentAttempt(null)
    setAttemptStartedAt(new Date().toISOString())
    setSubmitError(null)
  }, [quiz])

  const attemptState = useMemo(() => {
    return quiz === null ? null : getQuizAttemptState(attemptHistory, quiz)
  }, [attemptHistory, quiz])

  const resultByQuestionId = useMemo(() => {
    return new Map(
      currentAttempt?.questionResults.map(result => [result.questionId, result]) ?? []
    )
  }, [currentAttempt])

  const handleAnswer = useCallback((answer: string) => {
    if (quiz === null) return

    const question = quiz.questions[currentQuestion]
    setAnswers(prevAnswers => setQuizQuestionAnswer(prevAnswers, question, answer))
  }, [currentQuestion, quiz])

  const submitQuiz = useCallback(() => {
    if (
      quiz === null
      || !isQuizReadyToSubmit(quiz, answers)
      || attemptState === null
      || !attemptState.canAttempt
    ) return

    try {
      const submission = buildQuizSubmission(quiz, answers)
      const gradingResult = gradeQuizUiAnswerState(quiz, answers)
      const addedAttempt = addQuizAttempt({
        attempts: attemptHistory,
        submission,
        gradingResult,
        attemptId: createQuizAttemptId(quiz.quizId, attemptState.nextAttemptNumber),
        startedAt: attemptStartedAt,
        submittedAt: new Date().toISOString(),
      })
      setCurrentAttempt(addedAttempt.attempt)
      onAttemptFinalized(addedAttempt.attempt)
      setSubmitError(null)
    } catch (error) {
      const detail = error instanceof QuizGradingInputError || error instanceof QuizAttemptInputError
        ? `${error.code}: ${JSON.stringify(error.details)}`
        : String(error)

      console.error('Quiz grading failed', detail)
      setSubmitError('確認テストの採点中に問題が発生しました。回答内容を確認してもう一度送信してください。')
    }
  }, [answers, attemptHistory, attemptStartedAt, attemptState, onAttemptFinalized, quiz])

  const retryQuiz = useCallback(() => {
    if (quiz === null || attemptState === null || !attemptState.canAttempt) return

    setCurrentQuestion(0)
    setAnswers(createEmptyQuizAnswerState(quiz))
    setCurrentAttempt(null)
    setAttemptStartedAt(new Date().toISOString())
    setSubmitError(null)
  }, [attemptState, quiz])

  const nextQuestion = useCallback(() => {
    if (quiz === null) return

    if (currentQuestion < quiz.questions.length - 1) {
      setCurrentQuestion(currentQuestion + 1)
    } else {
      submitQuiz()
    }
  }, [currentQuestion, quiz, submitQuiz])

  const prevQuestion = useCallback(() => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1)
    }
  }, [currentQuestion])

  const handleQuestionKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!quiz || event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    const question = quiz.questions[currentQuestion]
    const target = event.target
    const isCodeAnswer = target instanceof HTMLInputElement && target.id === 'quiz-code-answer'
    const radioHasFocus = target instanceof Element && target.closest('[role="radio"]') !== null
    const controls = 'button, a[href], input, textarea, select, [role="button"], [contenteditable]'
    if (!isCodeAnswer && !radioHasFocus && target instanceof Element && target.closest(controls)) return

    if (question.type === 'single-choice') {
      const choice = question.choices[Number(event.key) - 1]
      if (/^[1-9]$/.test(event.key) && choice) {
        handleAnswer(choice.id)
        event.preventDefault()
        return
      }

      // The radio group handles selection and focus when a radio has focus.
      if (radioHasFocus && event.key !== 'Enter') return

      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const currentAnswer = getQuizQuestionAnswer(answers, question)
        const currentIndex = currentAnswer?.type === 'single-choice'
          ? question.choices.findIndex(choice => choice.id === currentAnswer.choiceId)
          : -1
        const lastIndex = question.choices.length - 1
        const nextIndex = event.key === 'ArrowUp'
          ? (currentIndex > 0 ? currentIndex - 1 : lastIndex)
          : (currentIndex < lastIndex ? currentIndex + 1 : 0)
        handleAnswer(question.choices[nextIndex].id)
        event.preventDefault()
        return
      }
    }

    if (event.key === 'Enter' && (question.type === 'single-choice' || isCodeAnswer)) {
      if (isQuizQuestionAnswered(answers, question)) {
        nextQuestion()
        event.preventDefault()
      }
      return
    }

    if (isCodeAnswer) return
    if (event.key === 'ArrowLeft') {
      prevQuestion()
      event.preventDefault()
    } else if (event.key === 'ArrowRight' && currentQuestion < quiz.questions.length - 1 &&
      isQuizQuestionAnswered(answers, question)) {
      nextQuestion()
      event.preventDefault()
    }
  }

  if (quiz === null) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-4xl mx-auto px-4">
          <div className="mb-6">
            <LearningFlowProgress currentStep="quiz" nodeId={nodeId} includeReflection={includeReflection} />
          </div>
          <Card className="shadow-lg border-amber-200">
            <CardHeader className="text-center">
              <div className="w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center bg-amber-100">
                <AlertTriangle className="w-10 h-10 text-amber-700" />
              </div>
              <CardTitle className="text-2xl">このノードの確認テストは未対応です</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="text-center text-muted-foreground">
                学習一覧へ戻るか、教材を開き直してください。
              </div>
              <div className="flex gap-4 justify-center">
                <Button variant="outline" onClick={onDashboard}>
                  <Home className="w-4 h-4 mr-2" />
                  ダッシュボード
                </Button>
                <Button variant="outline" onClick={onReturnToLearning}>
                  <RotateCcw className="w-4 h-4 mr-2" />
                  学習に戻る
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (currentAttempt === null && attemptState?.latestAttempt?.passed) {
    const passedAttempt = attemptState.latestAttempt
    const percentage = Math.round((passedAttempt.score / passedAttempt.maxScore) * 100)
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-6">
        <LearningFlowProgress currentStep="quiz" nodeId={nodeId} includeReflection={includeReflection} />
        <Card>
          <CardHeader><CardTitle>この確認テストは合格済みです</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={() => onComplete(percentage)}>{continueLabel}</Button>
            <Button variant="outline" onClick={onDashboard}>ダッシュボード</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (currentAttempt !== null) {
    const percentage = Math.round((currentAttempt.score / currentAttempt.maxScore) * 100)

    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-4xl mx-auto px-4">
          <div className="mb-6">
            <LearningFlowProgress currentStep="quiz" nodeId={nodeId} includeReflection={includeReflection} />
          </div>
          <Card className="shadow-lg">
            <CardHeader className="text-center">
              <div className={`w-20 h-20 mx-auto mb-4 rounded-full flex items-center justify-center ${
                currentAttempt.passed ? 'bg-green-100' : 'bg-red-100'
              }`}>
                {currentAttempt.passed ? (
                  <CheckCircle className="w-10 h-10 text-green-600" />
                ) : (
                  <XCircle className="w-10 h-10 text-red-600" />
                )}
              </div>
              <CardTitle className="text-2xl">
                {currentAttempt.passed ? '合格おめでとうございます！' : 'もう少し復習が必要です'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center mb-6">
                <div className="text-4xl mb-2">
                  {currentAttempt.score} / {currentAttempt.maxScore}
                </div>
                <div className="text-xl mb-4">正答率: {percentage}%</div>
                <Badge variant={currentAttempt.passed ? 'default' : 'destructive'} className="text-lg px-4 py-2">
                  {currentAttempt.passed
                    ? `合格（${currentAttempt.passScore}/${currentAttempt.maxScore}以上）`
                    : `再挑戦が必要（${currentAttempt.passScore}/${currentAttempt.maxScore}未満）`}
                </Badge>
                <p className="text-sm text-muted-foreground mt-3">
                  {currentAttempt.attemptNumber}回目の受験
                </p>
              </div>

              <div className="space-y-4 mb-6">
                {quiz.questions.map((question, index) => {
                  const questionResult = resultByQuestionId.get(question.questionId)
                  if (questionResult === undefined) return null

                  return (
                    <Card
                      key={question.questionId}
                      className={questionResult.isCorrect ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          {questionResult.isCorrect ? (
                            <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                          ) : (
                            <XCircle className="w-5 h-5 text-red-600 mt-0.5" />
                          )}
                          <div className="flex-1 space-y-2">
                            <p className="mb-2">問題{index + 1}: {question.prompt}</p>
                            <p className="text-sm">
                              あなたの回答: {formatSubmittedAnswer(question, questionResult)}
                            </p>
                            <p className="text-sm">正答: {question.correctAnswer}</p>
                            <p className="text-sm text-muted-foreground">{question.explanation}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>

              <div className="quiz-result-actions flex flex-col gap-3">
                <Button variant="outline" onClick={onDashboard}>
                  <Home className="w-4 h-4 mr-2" />
                  ダッシュボード
                </Button>

                {!currentAttempt.passed && (
                  <Button variant="outline" onClick={onReturnToLearning}>
                    <RotateCcw className="w-4 h-4 mr-2" />
                    復習する
                  </Button>
                )}

                {!currentAttempt.passed && attemptState?.canAttempt && (
                  <Button onClick={retryQuiz}>
                    <RotateCcw className="w-4 h-4 mr-2" />
                    再受験する
                  </Button>
                )}

                {currentAttempt.passed && (
                  <Button onClick={() => onComplete(percentage)}>
                    {continueLabel}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  const progress = ((currentQuestion + 1) / quiz.questions.length) * 100
  const question = quiz.questions[currentQuestion]
  const currentAnswer = getQuizQuestionAnswer(answers, question)
  const isCurrentQuestionAnswered = isQuizQuestionAnswered(answers, question)

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-6">
          <LearningFlowProgress currentStep="quiz" nodeId={nodeId} includeReflection={includeReflection} />
        </div>
        <div className="mb-6">
          <div className="quiz-header-layout flex mb-2">
            <div className="quiz-header-copy">
              <h1 ref={headingRef} tabIndex={-1}>確認テスト: {nodeName}</h1>
              <p className="text-sm text-muted-foreground">
                {quiz.maxScore}問中{quiz.passScore}問以上の正解で合格です。
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={onDashboard}>
              <Home className="w-4 h-4 mr-2" />
              ダッシュボード
            </Button>
          </div>
          <div className="flex justify-between text-sm text-muted-foreground mb-2">
            <span>問題 {currentQuestion + 1} / {quiz.questions.length}</span>
            <span>{attemptState?.nextAttemptNumber ?? 1}回目の受験</span>
          </div>
          <Progress value={progress} />
        </div>

        <Card
          className="shadow-lg"
          role="region"
          aria-labelledby={question.questionId}
          tabIndex={0}
          onKeyDown={handleQuestionKeyDown}
        >
          <CardHeader>
            <CardTitle>問題 {currentQuestion + 1}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div id={question.questionId} className="text-lg whitespace-pre-wrap">{question.prompt}</div>

              {question.type === 'single-choice' && (
                <RadioGroup
                  aria-labelledby={question.questionId}
                  value={currentAnswer?.type === 'single-choice' ? currentAnswer.choiceId : ''}
                  onValueChange={(value) => handleAnswer(value)}
                >
                  {question.choices.map((choice, index) => {
                    const optionId = `${question.questionId}-${choice.id}`

                    return (
                      <Label
                        key={choice.id}
                        htmlFor={optionId}
                        className="flex items-center space-x-2 p-3 rounded border hover:bg-gray-50 cursor-pointer"
                      >
                        <RadioGroupItem
                          value={choice.id}
                          id={optionId}
                          onKeyDown={(event) => {
                            // Radix cancels Enter before it can bubble to the question card.
                            if (event.key === 'Enter') handleQuestionKeyDown(event)
                          }}
                        />
                        <span className="flex-1">
                          <span className="mr-2 text-muted-foreground">{index + 1}.</span>
                          {choice.presentation === 'code' ? (
                            <pre className="inline-block align-top whitespace-pre-wrap font-mono text-sm">
                              {choice.label}
                            </pre>
                          ) : (
                            choice.label
                          )}
                        </span>
                      </Label>
                    )
                  })}
                </RadioGroup>
              )}

              {question.type === 'code-completion' && (
                <div className="space-y-2">
                  <Label htmlFor="quiz-code-answer">答えを入力してください</Label>
                  <Input
                    id="quiz-code-answer"
                    placeholder="回答を入力"
                    value={currentAnswer?.type === 'code-completion' ? currentAnswer.answer : ''}
                    onChange={(event) => handleAnswer(event.target.value)}
                    className="text-lg p-4"
                  />
                </div>
              )}

              {submitError !== null && (
                <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert" aria-live="assertive">
                  {submitError}
                </div>
              )}

              <div className="flex justify-between pt-4">
                <Button
                  variant="outline"
                  onClick={prevQuestion}
                  disabled={currentQuestion === 0}
                >
                  前の問題
                </Button>

                <Button
                  onClick={nextQuestion}
                  disabled={!isCurrentQuestionAnswered}
                >
                  {currentQuestion === quiz.questions.length - 1 ? '結果を見る' : '次の問題'}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function formatSubmittedAnswer(
  question: QuizQuestion,
  result: QuizQuestionGradingResult,
): string {
  if (question.type === 'single-choice' && result.questionType === 'single-choice') {
    const submittedChoice = question.choices.find(choice => choice.id === result.submittedChoiceId)
    return submittedChoice?.label ?? '未回答'
  }

  if (question.type === 'code-completion' && result.questionType === 'code-completion') {
    return result.submittedAnswer ?? '未回答'
  }

  return '未回答'
}

function createQuizAttemptId(quizId: QuizId, attemptNumber: number): string {
  const randomId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

  return `${quizId}-attempt-${attemptNumber}-${randomId}`
}

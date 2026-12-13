import { CheckCircle, XCircle } from 'lucide-react'
import type { QuizAttemptResult } from '../features/quiz/attempts'
import type { QuizQuestionGradingResult } from '../features/quiz/grading'
import type { QuizDefinition, QuizQuestion } from '../features/quiz/types'
import { Card, CardContent } from './ui/card'

export function QuizAnswers({ quiz, attempt }: { quiz: QuizDefinition; attempt: QuizAttemptResult }) {
  const resultByQuestionId = new Map(attempt.questionResults.map(result => [result.questionId, result]))

  return (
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
                  <CheckCircle role="img" aria-label="正解" className="w-5 h-5 text-green-600 mt-0.5" />
                ) : (
                  <XCircle role="img" aria-label="不正解" className="w-5 h-5 text-red-600 mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-2" style={{ overflowWrap: 'anywhere' }}>
                  <p className="mb-2 whitespace-pre-wrap">問題{index + 1}: {question.prompt}</p>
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

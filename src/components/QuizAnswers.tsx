import { isTenNodeId, TEN_NODE_IDS } from '../domain/tenCurriculum'
import { TenQuizReview } from './TenReviewDialog'
import { CheckCircle, XCircle } from 'lucide-react'
import type { QuizAttemptResult } from '../features/quiz/attempts'
import type { QuizDefinition } from '../features/quiz/types'
import { Card, CardContent } from './ui/card'
import { MaterialText } from './MaterialText'
import { QuizChoiceText, QuizPrompt } from './QuizContent'

export function QuizAnswers({ quiz, attempt }: { quiz: QuizDefinition; attempt: QuizAttemptResult }) {
  const resultByQuestionId = new Map(attempt.questionResults.map(result => [result.questionId, result]))

  return (
    <div className="space-y-4 mb-6">
      {quiz.questions.map((question, index) => {
        const questionResult = resultByQuestionId.get(question.questionId)
        if (questionResult === undefined) return null

        const submitted = question.type === 'single-choice' && questionResult.questionType === 'single-choice'
          ? question.choices.find(choice => choice.id === questionResult.submittedChoiceId) : undefined
        const correct = question.type === 'single-choice'
          ? question.choices.find(choice => choice.id === question.correctChoiceId) : undefined
        const typed = questionResult.questionType === 'code-completion' ? questionResult.submittedAnswer : null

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
                  <div className="mb-2">問題{index + 1}: <QuizPrompt prompt={question.prompt} /></div>
                  <p className="text-sm">
                    あなたの回答: {submitted ? <QuizChoiceText choice={submitted} /> : typed ?? '未回答'}
                  </p>
                  <p className="text-sm">正答: {correct ? <QuizChoiceText choice={correct} /> : question.correctAnswer}</p>
                  <p className="text-sm text-muted-foreground">
                    <MaterialText>{question.explanation}</MaterialText>
                  </p>
                  {isTenNodeId(quiz.nodeId) && <TenQuizReview number={TEN_NODE_IDS.indexOf(quiz.nodeId) + 1} index={index} />}
                </div>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

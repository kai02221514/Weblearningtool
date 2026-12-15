import { tenPracticeKind } from '../../domain/tenCurriculum'
import { useLayoutEffect, useRef, useState } from 'react'
import { MaterialText } from '../../components/MaterialText'
import { QuizChoiceText, QuizPrompt } from '../../components/QuizContent'
import { resolveExperimentQuiz } from '../quiz/experimentQuizCatalog'
import {
  createEmptyQuizAnswerState, getQuizQuestionAnswer, gradeQuizUiAnswerState,
  isQuizReadyToSubmit, setQuizQuestionAnswer, type QuizUiAnswerState,
} from '../quiz/quizUiModel'
import type { QuizDefinition, SingleChoiceQuestion } from '../quiz/types'
import { chapters, pages } from './model'
import { chapterQuestions } from './chapterQuestions'

// Chapter pairs can share a source node. Keep its quizId for the scoring API only.
type ChapterQuizDefinition = QuizDefinition & { id: `expanded-quiz-${number}` }

export const chapterQuizzes = chapters.map(({ node, number }): ChapterQuizDefinition => {
  const base = resolveExperimentQuiz(node.id)!
  return {
    ...base,
    id: `expanded-quiz-${number}`,
    questionSetVersion: `${base.quizId}/v4.${number}`,
    sourceDocumentPath: 'src/features/expanded/chapterQuestions.ts',
    questions: chapterQuestions[number].map(({ review, prompt, answers, key, why }, index): SingleChoiceQuestion => ({
      nodeId: base.nodeId, questionId: `expanded-v4-${number}-${index}`, type: 'single-choice', difficulty: '基礎',
      prompt, explanation: why, sourceReference: 'expanded.html#' + review,
      choices: answers.map((label, i) => ({ label, id: 'choice-' + i, presentation: 'text' as const })),
      correctChoiceId: 'choice-' + key, correctAnswer: answers[key], acceptedAnswers: [],
      mainReviewNodeId: base.nodeId, relatedPrerequisiteNodeIds: [], researchMetadata: { notes: [] },
    })),
  }
})

export type ChapterQuizDraft = { answers: QuizUiAnswerState; graded: boolean }

export function ChapterQuiz({ number, onComplete, onDashboard, review, draft, onDraft }: {
  number: number
  onComplete: () => void
  onDashboard: () => void
  review: (target: string) => void
  draft?: ChapterQuizDraft
  onDraft?: (draft: ChapterQuizDraft) => void
}) {
  const quiz = chapterQuizzes[number - 1]
  const items = chapterQuestions[number]
  const initial = { answers: createEmptyQuizAnswerState(quiz), graded: false }
  const [local, setLocal] = useState(initial)
  const { answers, graded } = draft ?? local
  const save = onDraft ?? setLocal
  const result = graded ? gradeQuizUiAnswerState(quiz, answers) : undefined
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { heading.current?.focus() }, [graded])

  return <main className="course lab">
    <h1 id="course-heading" ref={heading} tabIndex={-1}>第{number}章の確認テスト</h1>
    {result
      ? <p role="status">{result.maxScore}問中{result.score}問正解。{result.passed ? '合格です。' : '解説を読んで、もう一度挑戦しましょう。'}</p>
      : <p>各問で答えを一つ選んでください。{quiz.maxScore}問中{quiz.passScore}問以上の正解で合格です。</p>}
    {quiz.questions.map((question, index) => {
      const answer = getQuizQuestionAnswer(answers, question)
      const target = items[index].review
      return <section key={question.questionId}>
        <h2>第{index + 1}問</h2>
        <div id={question.questionId}><QuizPrompt prompt={question.prompt} /></div>
        <div role="radiogroup" aria-labelledby={question.questionId}>
          {question.choices.map(choice => <label className="lab-choice" key={choice.id}>
            <input type="radio" name={question.questionId} disabled={graded}
              checked={answer?.type === 'single-choice' && answer.choiceId === choice.id}
              onChange={() => save({ answers: setQuizQuestionAnswer(answers, question, choice.id), graded: false })} />
            <QuizChoiceText choice={choice} />
          </label>)}
        </div>
        {result && <>
          <p><strong>{result.questionResults[index].isCorrect ? '正解です。' : '正解は' + question.correctAnswer + 'です。'}</strong></p>
          <p><MaterialText>{question.explanation}</MaterialText></p>
          <button type="button" onClick={() => review(target)}>復習する · {pages.find(p => p.id === target)?.title}</button>
        </>}
      </section>
    })}
    <div className="lab-actions">
      <button type="button" onClick={onDashboard}>目次に戻る</button>
      {result
        ? result.passed
          ? <button className="solid" type="button" onClick={onComplete}>{tenPracticeKind(number) === 'none' ? '振り返りへ進む' : '実践課題へ進む'}</button>
          : <button className="solid" type="button" onClick={() => save(initial)}>もう一度解く</button>
        : <button className="solid" type="button" disabled={!isQuizReadyToSubmit(quiz, answers)}
          onClick={() => save({ answers, graded: true })}>結果を見る</button>}
    </div>
  </main>
}

import { TEN_NODE_IDS, type TenNodeId } from '../../domain/tenCurriculum'
import { chapterQuestions } from '../expanded/chapterQuestions'
import type { QuizDefinition, SingleChoiceQuestion } from './types'

// The local reading link stays in the current chapter. Only an earlier unit
// teaching an identifiable prerequisite may also become a P4 recommendation.
type Readings = Partial<Record<TenNodeId, string>>
const prerequisitesByReview: Readonly<Record<string, Readings>> = {
  select: { 'html-940': 'class' },
  '5.5': { 'css-911': '5.3' },
  '6.5': { 'html-980': 'id' },
  '7.3': { 'js-910': '6.2' },
  update: { 'js-910': 'types' },
  '8.2': { 'html-980': '4.3' },
  '8.3': { 'js-910': 'branch' },
  '8.4': { 'html-940': '3.2' },
  each: { 'js-920': 'object', 'js-930': '8.4' },
}

const questionReadings = new Map<string, Readings>()

export function tenQuestionSection(questionId: string, nodeId: TenNodeId): string | undefined {
  return questionReadings.get(questionId)?.[nodeId]
}

const quizzes = new Map(TEN_NODE_IDS.map((nodeId, index) => {
  const quizId = `quiz-${nodeId}` as const
  const questions = chapterQuestions[index + 1].map(({ prompt, answers, review, key, why }, i): SingleChoiceQuestion => {
    const choices = answers.map((label, position) => ({
      id: `choice-${position + 1}`, label, presentation: 'text' as const,
    }))
    const questionId = `${nodeId}-q${i + 1}`
    const prerequisites = prerequisitesByReview[review] ?? {}
    questionReadings.set(questionId, { ...prerequisites, [nodeId]: review })
    return {
      nodeId, questionId,
      sourceReference: 'expanded.html#' + review,
      type: 'single-choice', difficulty: '基礎', prompt, choices,
      correctChoiceId: choices[key].id, correctAnswer: answers[key], acceptedAnswers: [],
      explanation: why, mainReviewNodeId: nodeId,
      relatedPrerequisiteNodeIds: Object.keys(prerequisites) as TenNodeId[],
      researchMetadata: { notes: [] },
    }
  })
  const definition: QuizDefinition = {
    nodeId, quizId, questionSetVersion: `${quizId}/v1.0`,
    passScore: 2, maxScore: questions.length, questions,
    sourceDocumentPath: 'src/features/expanded/chapterQuestions.ts',
  }
  return [nodeId, definition] as const
}))

export function resolveTenQuiz(nodeId: TenNodeId): QuizDefinition | null {
  return quizzes.get(nodeId) ?? null
}

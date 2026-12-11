import { getMvpLearningNodes, isMvpNodeId, MVP_NODE_IDS } from '../../domain/mvpScope'
import { mvpLessonDrafts } from '../material/mvpLessonDrafts'
import { css011Quiz } from './data/css-011'
import { html010Quiz } from './data/html-010'
import { html021Quiz } from './data/html-021'
import { choiceQuestion, html000Quiz, html020Quiz } from './data/submission-foundations'
import type { QuizDefinition } from './types'

export const PILOT_QUIZ_NODE_IDS = MVP_NODE_IDS

export type PilotQuizNodeId = (typeof PILOT_QUIZ_NODE_IDS)[number]

const prerequisitesByNodeId = new Map(getMvpLearningNodes().map(node => [
  node.id,
  node.prerequisites.filter(isMvpNodeId),
]))

const expandedQuizzes = mvpLessonDrafts.map(({ nodeId, questions }): QuizDefinition => ({
  quizId: `quiz-${nodeId}`,
  nodeId,
  questionSetVersion: `quiz-${nodeId}/v0.1`,
  passScore: 2,
  maxScore: questions.length,
  sourceDocumentPath: 'docs/content/pilot-quiz-prototype.md',
  questions: questions.map((question, index) => choiceQuestion(
    nodeId, index + 1, question.prompt, question.choices, question.correctIndex,
    question.explanation, prerequisitesByNodeId.get(nodeId) ?? [], 'D-033のMVP拡張草案。研究者内容レビュー待ち。',
  )),
}))

const quizByNodeId = new Map([
  html000Quiz,
  html010Quiz,
  html020Quiz,
  html021Quiz,
  css011Quiz,
  ...expandedQuizzes,
].map(quiz => [quiz.nodeId, quiz]))

export const PILOT_QUIZ_CATALOG: readonly QuizDefinition[] = MVP_NODE_IDS.map(nodeId => {
  const quiz = quizByNodeId.get(nodeId)
  if (!quiz) throw new Error(`Missing MVP quiz: ${nodeId}`)
  return quiz
})

export function getPilotQuizDefinitions(): readonly QuizDefinition[] {
  return PILOT_QUIZ_CATALOG
}

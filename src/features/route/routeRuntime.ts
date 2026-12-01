import type { QuizAttemptResult } from '../quiz/attempts'
import { SUBMISSION_NESTING_ERROR_ID, type SubmissionNestingCheck } from '../practice/submissionNesting'
import {
  decideStartNode,
  getMvpRouteCatalog,
  type DiagnosisAnswers,
  type ErrorHistoryEntry,
  type QuizResult,
  type RouteGenerationInput,
  type RouteGenerationResult,
  type StartNodeDecision,
} from '../../domain/routeGeneration'
import { routeGenerator } from '../../domain/routeGenerator'

export interface RouteProgressState {
  completedNodeIds: string[]
  assumedNodeIds: string[]
  inProgressNodeId: string | null
}

export interface RouteRuntimeState {
  diagnosis: StartNodeDecision | null
  progress: RouteProgressState
  quizResults: QuizResult[]
  errorHistory: ErrorHistoryEntry[]
  processedQuizAttemptIds: string[]
  result: RouteGenerationResult
}

export interface RouteDiagnosisSource {
  programming_experience?: string | null
  rule_confidence?: string | null
  knowledge_concept?: string | null
}

function generate(
  diagnosis: StartNodeDecision | null,
  progress: RouteProgressState,
  quizResults: QuizResult[],
  errorHistory: ErrorHistoryEntry[],
): RouteGenerationResult {
  const input: RouteGenerationInput = {
    catalog: getMvpRouteCatalog(),
    diagnosis,
    progress,
    quizResults,
    errorHistory,
    reflections: [],
    maxRecommendations: 3,
  }

  return routeGenerator(input)
}

export function createInitialRouteRuntimeState(): RouteRuntimeState {
  const progress: RouteProgressState = {
    completedNodeIds: [],
    assumedNodeIds: [],
    inProgressNodeId: null,
  }

  return {
    diagnosis: null,
    progress,
    quizResults: [],
    errorHistory: [],
    processedQuizAttemptIds: [],
    result: generate(null, progress, [], []),
  }
}

export function pickRouteDiagnosisAnswers(
  source: RouteDiagnosisSource,
): DiagnosisAnswers {
  return {
    programming_experience: source.programming_experience,
    rule_confidence: source.rule_confidence,
    knowledge_concept: source.knowledge_concept,
  }
}

export function applyDiagnosis(
  state: RouteRuntimeState,
  answers: DiagnosisAnswers,
): RouteRuntimeState {
  const diagnosis = decideStartNode(answers)
  const progress = {
    ...state.progress,
    assumedNodeIds: [...diagnosis.assumedNodeIds],
  }

  return {
    ...state,
    diagnosis,
    progress,
    result: generate(diagnosis, progress, state.quizResults, state.errorHistory),
  }
}

export function startRouteNode(
  state: RouteRuntimeState,
  nodeId: string,
): RouteRuntimeState {
  return {
    ...state,
    progress: {
      ...state.progress,
      inProgressNodeId: nodeId,
    },
  }
}

export function completeRouteNode(
  state: RouteRuntimeState,
  nodeId: string,
): RouteRuntimeState {
  const alreadyCompleted = state.progress.completedNodeIds.includes(nodeId)
  const isReviewCompletion = alreadyCompleted
    && state.progress.inProgressNodeId === nodeId

  if (alreadyCompleted && !isReviewCompletion) return state

  const progress = {
    ...state.progress,
    completedNodeIds: alreadyCompleted
      ? state.progress.completedNodeIds
      : [...state.progress.completedNodeIds, nodeId],
    inProgressNodeId: null,
  }

  return {
    ...state,
    progress,
    result: generate(state.diagnosis, progress, state.quizResults, state.errorHistory),
  }
}

export function toRouteQuizResult(attempt: QuizAttemptResult): QuizResult {
  return {
    quizId: attempt.quizId,
    nodeId: attempt.nodeId,
    passed: attempt.passed,
    score: Math.round((attempt.score / attempt.maxScore) * 100),
    attempt: attempt.attemptNumber,
    takenAt: attempt.submittedAt,
  }
}

export function recordQuizAttempt(
  state: RouteRuntimeState,
  attempt: QuizAttemptResult,
): RouteRuntimeState {
  if (state.processedQuizAttemptIds.includes(attempt.attemptId)) return state

  const quizResult = toRouteQuizResult(attempt)
  const quizResults = [
    ...state.quizResults.filter(existing => !(
      existing.quizId === quizResult.quizId && existing.attempt === quizResult.attempt
    )),
    quizResult,
  ]

  return {
    ...state,
    quizResults,
    processedQuizAttemptIds: [...state.processedQuizAttemptIds, attempt.attemptId],
    result: generate(state.diagnosis, state.progress, quizResults, state.errorHistory),
  }
}

export function recordSubmissionNestingCheck(
  state: RouteRuntimeState,
  check: SubmissionNestingCheck,
  checkedAt: string,
): RouteRuntimeState {
  const previous = state.errorHistory.find(entry => entry.errorId === SUBMISSION_NESTING_ERROR_ID)
  if (check === 'indeterminate' || (check === 'corrected' && (!previous || previous.resolved))) return state
  if (check === 'detected' && previous && !previous.resolved) return state

  const entry: ErrorHistoryEntry = check === 'corrected' && previous
    ? { ...previous, resolved: true }
    : {
        errorId: SUBMISSION_NESTING_ERROR_ID,
        occurrenceCount: (previous?.occurrenceCount ?? 0) + 1,
        lastOccurredAt: checkedAt,
        resolved: false,
      }
  const errorHistory = [
    ...state.errorHistory.filter(error => error.errorId !== entry.errorId),
    entry,
  ]
  return {
    ...state,
    errorHistory,
    result: generate(state.diagnosis, state.progress, state.quizResults, errorHistory),
  }
}

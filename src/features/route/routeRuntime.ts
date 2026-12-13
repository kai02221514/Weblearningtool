import { EXPERIMENT_CURRICULUM, experimentRouteCatalog, isExperimentNodeId } from '../../domain/experimentCurriculum'
import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import { isLearningNodeId, type LearningNodeId } from '../../domain/mvpScope'
import { getConceptReviewTargets, METACOGNITION_NONE } from '../learning/metacognition'
import { getReflectionOptions, MAX_REFLECTION_SELECTIONS } from './reflectionOptions'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../practice/cssDeclarationCheck'
import type { QuizAttemptResult } from '../quiz/attempts'
import { resolveQuizByNodeId } from '../quiz/quizUiModel'
import { SUBMISSION_NESTING_ERROR_ID, type SubmissionNestingCheck } from '../practice/submissionNesting'
import {
  decideStartNode,
  getMvpRouteCatalog,
  type ConceptReflectionReview,
  type DiagnosisAnswers,
  type ErrorHistoryEntry,
  type QuizResult,
  type ReflectionEntry,
  type RouteCatalog,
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

interface ConceptReflection {
  sourceNodeId: LearningNodeId
  submittedAt: string
  targets: readonly ConceptReflectionReview[]
}

export interface RouteRuntimeState {
  catalog: RouteCatalog
  diagnosis: StartNodeDecision | null
  progress: RouteProgressState
  quizResults: QuizResult[]
  errorHistory: ErrorHistoryEntry[]
  lastErrorCheckAt: Record<string, string>
  latestReflection: ReflectionEntry | null
  conceptReflections: readonly ConceptReflection[]
  processedQuizAttemptIds: string[]
  result: RouteGenerationResult
}

export interface RouteDiagnosisSource {
  programming_experience?: string | null
  rule_confidence?: string | null
  knowledge_concept?: string | null
}

export function completedRequiredUnits({ catalog, progress, result }: RouteRuntimeState) {
  const satisfied = new Set([...progress.completedNodeIds, ...result.effectiveAssumedNodeIds])
  return catalog.nodes.length > 0 && catalog.nodes.every(({ nodeId }) => satisfied.has(nodeId))
}

export function activeReflectionTargets({ latestReflection, progress }: Pick<RouteRuntimeState, 'latestReflection' | 'progress'>) {
  return latestReflection?.struggledNodeIds.filter(nodeId =>
    !progress.completedNodeIds.includes(nodeId) && !progress.assumedNodeIds.includes(nodeId),
  ) ?? []
}

function withGeneratedRoute(state: Omit<RouteRuntimeState, 'result'>): RouteRuntimeState {
  const { catalog, diagnosis, progress, quizResults, errorHistory, latestReflection, conceptReflections } = state
  const input: RouteGenerationInput = {
    catalog,
    diagnosis,
    progress,
    quizResults,
    errorHistory,
    reflections: latestReflection ? [{
      ...latestReflection,
      struggledNodeIds: activeReflectionTargets(state),
    }] : [],
    conceptReviews: conceptReflections.flatMap(reflection => reflection.targets),
    maxRecommendations: 3,
  }

  return { ...state, result: routeGenerator(input) }
}

export function createInitialRouteRuntimeState(
  curriculum?: typeof EXPERIMENT_CURRICULUM,
): RouteRuntimeState {
  const catalog = curriculum === EXPERIMENT_CURRICULUM ? experimentRouteCatalog : getMvpRouteCatalog()
  const progress: RouteProgressState = {
    completedNodeIds: [],
    assumedNodeIds: [],
    inProgressNodeId: null,
  }

  return withGeneratedRoute({
    catalog,
    diagnosis: null,
    progress,
    quizResults: [],
    errorHistory: [],
    lastErrorCheckAt: {},
    latestReflection: null,
    conceptReflections: [],
    processedQuizAttemptIds: [],
  })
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
  const diagnosis = decideStartNode(answers, state.catalog === experimentRouteCatalog)
  const progress = {
    ...state.progress,
    assumedNodeIds: [...diagnosis.assumedNodeIds],
  }

  return withGeneratedRoute({ ...state, diagnosis, progress })
}

export function startRouteNode(
  state: RouteRuntimeState,
  nodeId: string,
): RouteRuntimeState {
  if (!state.catalog.nodes.some(node => node.nodeId === nodeId)) return state
  const progress = { ...state.progress, inProgressNodeId: nodeId }
  return state.catalog === experimentRouteCatalog
    ? withGeneratedRoute({ ...state, progress })
    : { ...state, progress }
}

export function completeRouteNode(
  state: RouteRuntimeState,
  nodeId: string,
): RouteRuntimeState {
  if (!state.catalog.nodes.some(node => node.nodeId === nodeId)) return state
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

  const conceptReflections = state.conceptReflections.map(reflection => ({
    ...reflection,
    targets: reflection.targets.filter(target => target.nodeId !== nodeId),
  }))
  return withGeneratedRoute({ ...state, progress, conceptReflections })
}

export function toRouteQuizResult(attempt: QuizAttemptResult): QuizResult {
  const result: QuizResult = {
    quizId: attempt.quizId,
    nodeId: attempt.nodeId,
    passed: attempt.passed,
    score: Math.round((attempt.score / attempt.maxScore) * 100),
    attempt: attempt.attemptNumber,
    takenAt: attempt.submittedAt,
  }
  if (attempt.passed || attempt.incorrectQuestionIds.length === 0) return result

  const quiz = resolveQuizByNodeId(attempt.nodeId)
  if (!quiz || quiz.quizId !== attempt.quizId || quiz.questionSetVersion !== attempt.questionSetVersion) {
    return result
  }

  const incorrectIds = new Set(attempt.incorrectQuestionIds)
  const incorrectPrerequisites = quiz.questions
    .filter(question => incorrectIds.has(question.questionId))
    .flatMap(question => question.relatedPrerequisiteNodeIds.map(nodeId => ({
      nodeId,
      questionId: question.questionId,
    })))

  if (incorrectPrerequisites.length > 0) {
    result.auxiliaryReview = { questionSetVersion: quiz.questionSetVersion, incorrectPrerequisites }
  }
  return result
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

  return withGeneratedRoute({
    ...state,
    quizResults,
    processedQuizAttemptIds: [...state.processedQuizAttemptIds, attempt.attemptId],
  })
}

export function recordSubmissionNestingCheck(
  state: RouteRuntimeState,
  check: SubmissionNestingCheck,
  checkedAt: string,
): RouteRuntimeState {
  return recordPracticeErrorCheck(state, SUBMISSION_NESTING_ERROR_ID, check, checkedAt)
}

export function recordPracticeErrorCheck(
  state: RouteRuntimeState,
  errorId: string,
  check: SubmissionNestingCheck,
  checkedAt: string,
): RouteRuntimeState {
  const isLegacyError = errorId === SUBMISSION_NESTING_ERROR_ID || errorId === CSS_MISSING_SEMICOLON_ERROR_ID
  const accepted = state.catalog === experimentRouteCatalog
    ? EXPERIMENT_PRACTICE_ERRORS.some(error => error.errorId === errorId)
    : isLegacyError
  if (!accepted) return state
  const timestamp = Date.parse(checkedAt)
  const latest = state.lastErrorCheckAt[errorId]
  if (!Number.isFinite(timestamp) || (latest && timestamp < Date.parse(latest))) return state

  const previous = state.errorHistory.find(entry => entry.errorId === errorId)
  if (check === 'indeterminate' || (check === 'corrected' && (!previous || previous.resolved))) return state
  if (check === 'detected' && previous && !previous.resolved) return state

  const entry: ErrorHistoryEntry = check === 'corrected' && previous
    ? { ...previous, resolved: true }
    : {
        errorId,
        occurrenceCount: (previous?.occurrenceCount ?? 0) + 1,
        lastOccurredAt: checkedAt,
        resolved: false,
      }
  const errorHistory = [
    ...state.errorHistory.filter(error => error.errorId !== entry.errorId),
    entry,
  ]
  return withGeneratedRoute({
    ...state,
    errorHistory,
    lastErrorCheckAt: { ...state.lastErrorCheckAt, [errorId]: checkedAt },
  })
}

export function recordRouteReflection(
  state: RouteRuntimeState,
  nodeId: string,
  selection: readonly string[] | undefined,
  submittedAt: string,
): RouteRuntimeState {
  if (selection === undefined || !isLearningNodeId(nodeId) || (state.catalog === experimentRouteCatalog) !== isExperimentNodeId(nodeId)) return state
  const timestamp = Date.parse(submittedAt)
  if (!Number.isFinite(timestamp)) return state
  if (state.latestReflection && timestamp < Date.parse(state.latestReflection.submittedAt)) return state

  const allowed = getReflectionOptions(nodeId, state.progress.completedNodeIds, state.progress.assumedNodeIds)
  const struggledNodeIds = [...new Set(selection)]
  if (struggledNodeIds.length > MAX_REFLECTION_SELECTIONS
    || struggledNodeIds.some(selected => !allowed.some(option => option.nodeId === selected))) return state

  const latestReflection = { nodeId, struggledNodeIds, submittedAt }
  return withGeneratedRoute({ ...state, latestReflection })
}

export function recordConceptReflection(
  state: RouteRuntimeState,
  sourceNodeId: string,
  conceptIds: readonly string[] | undefined,
  submittedAt: string,
): RouteRuntimeState {
  if (!conceptIds?.length || !isLearningNodeId(sourceNodeId)
    || !state.catalog.nodes.some(node => node.nodeId === sourceNodeId)) return state

  const timestamp = Date.parse(submittedAt)
  const previous = state.conceptReflections.find(reflection => reflection.sourceNodeId === sourceNodeId)
  if (!Number.isFinite(timestamp) || (previous && timestamp < Date.parse(previous.submittedAt))) return state

  const clear = conceptIds.includes(METACOGNITION_NONE)
  const targets: ConceptReflectionReview[] = clear ? [] : getConceptReviewTargets(sourceNodeId, conceptIds)
    .filter(target => state.catalog.nodes.some(node => node.nodeId === target.nodeId))
    .map(target => ({ ...target, sourceNodeId, submittedAt }))
  if (!clear && targets.length === 0) return state

  return withGeneratedRoute({
    ...state,
    conceptReflections: [
      ...state.conceptReflections.filter(reflection => reflection.sourceNodeId !== sourceNodeId),
      { sourceNodeId, submittedAt, targets },
    ],
  })
}

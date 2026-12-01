import { describe, expect, it } from 'vitest'
import { decideStartNode, getMvpRouteCatalog, type RouteGenerationInput } from '../../domain/routeGeneration'
import { routeGenerator } from '../../domain/routeGenerator'
import { pilotPracticeChallenges } from '../practice/pilotPracticeChallenges'
import { checkSubmissionNesting, SUBMISSION_NESTING_ERROR_ID } from '../practice/submissionNesting'
import { applyDiagnosis, completeRouteNode, createInitialRouteRuntimeState, recordSubmissionNestingCheck } from './routeRuntime'
import { getUnmetPrerequisites, SUBMISSION_NODE_IDS } from './submissionScope'

const catalog = getMvpRouteCatalog()
const novice = { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'unknown' } as const
const experienced = { programming_experience: 'yes', rule_confidence: 'confident', knowledge_concept: 'structure_style' } as const
const confirmedAt = '2026-12-01T08:00:00.000Z'
const initialExercise = pilotPracticeChallenges['html-021'].initialCode
const correctedExercise = initialExercise.replace('</p></strong>', '</strong></p>')

function inputs(answers: typeof novice | typeof experienced, completedNodeIds: string[] = []): RouteGenerationInput {
  const diagnosis = decideStartNode(answers)
  return {
    catalog,
    diagnosis,
    progress: { completedNodeIds, assumedNodeIds: [...diagnosis.assumedNodeIds], inProgressNodeId: null },
    errorHistory: [],
    quizResults: [],
    reflections: [],
    maxRecommendations: 3,
  }
}

// 固定順はカタログ順の最初の未完了単元。前提を同じ学習状態で確認する。
function firstFixedNode(input: RouteGenerationInput): string | null {
  return catalog.nodes.find(node => !input.progress.completedNodeIds.includes(node.nodeId)
    && getUnmetPrerequisites(node.nodeId, input.progress).length === 0)?.nodeId ?? null
}

describe('D-032 synthetic comparison with the fixed route', () => {
  it('agrees for a novice and changes the entry for diagnosed experience', () => {
    const noviceInput = inputs(novice)
    expect(firstFixedNode(noviceInput)).toBe('html-000')
    expect(routeGenerator(noviceInput).nextNodeId).toBe('html-000')

    const experiencedInput = inputs(experienced)
    expect(firstFixedNode(experiencedInput)).toBe('html-000')
    expect(routeGenerator(experiencedInput).nextNodeId).toBe('html-010')
  })

  it('returns an assumed node for quiz review until the confirmed passing attempt', () => {
    const input = inputs(experienced)
    const attempt = { quizId: 'quiz-html-000', nodeId: 'html-000', takenAt: confirmedAt, score: 33, passed: false, attempt: 1 }
    const failed = routeGenerator({ ...input, quizResults: [attempt] })
    const passed = routeGenerator({
      ...input,
      quizResults: [attempt, { ...attempt, attempt: 2, passed: true, score: 100, takenAt: '2026-12-01T08:05:00.000Z' }],
    })
    expect(firstFixedNode(input)).toBe('html-000')
    expect(failed.nextNodeId).toBe('html-000')
    expect(failed.route[0]?.reasons.some(reason => reason.reasonCode === 'QUIZ_FAILED')).toBe(true)
    expect(passed.nextNodeId).toBe('html-010')
  })

  it('adds a review cause for nesting and preserves a different cause after correction', () => {
    const input = inputs(novice, [...SUBMISSION_NODE_IDS])
    const nesting = { errorId: SUBMISSION_NESTING_ERROR_ID, occurrenceCount: 1, lastOccurredAt: confirmedAt, resolved: false }
    const other = { errorId: 'E_HTML_MISSING_REQUIRED_ATTR', occurrenceCount: 1, lastOccurredAt: '2026-12-01T07:50:00.000Z', resolved: false }
    const active = { ...input, errorHistory: [nesting, other] }
    const corrected = { ...input, errorHistory: [{ ...nesting, resolved: true }, other] }
    expect(firstFixedNode(active)).toBe('html-022')
    expect(firstFixedNode(corrected)).toBe('html-022')
    expect(routeGenerator(active).nextNodeId).toBe('html-021')
    const after = routeGenerator(corrected)
    expect(after.nextNodeId).toBe('html-022')
    expect(after.route.some(node => node.reasons.some(reason => reason.evidence.refId === nesting.errorId))).toBe(false)
    expect(after.route[0]?.reasons.some(reason => reason.evidence.refId === other.errorId)).toBe(true)
    expect(routeGenerator(corrected)).toEqual(after)
  })
})

describe('submission nesting exercise', () => {
  it('distinguishes the crossed template, correct nesting and an unclosed tag', () => {
    expect(checkSubmissionNesting(initialExercise)).toBe('detected')
    expect(checkSubmissionNesting(correctedExercise)).toBe('corrected')
    expect(checkSubmissionNesting(correctedExercise.replace('</strong>', ''))).toBe('indeterminate')
    expect(checkSubmissionNesting(correctedExercise.replace('<strong>重要</strong>', '<!-- <strong>重要</p></strong> -->'))).toBe('indeterminate')
  })

  it('records onset, correction and recurrence without treating repeated checks as new events', () => {
    const start = applyDiagnosis(createInitialRouteRuntimeState(), novice)
    const complete = SUBMISSION_NODE_IDS.reduce(completeRouteNode, start)
    const first = recordSubmissionNestingCheck(complete, 'detected', confirmedAt)
    expect(first.result.nextNodeId).toBe('html-021')
    expect(recordSubmissionNestingCheck(first, 'detected', confirmedAt)).toBe(first)
    expect(recordSubmissionNestingCheck(first, 'indeterminate', confirmedAt)).toBe(first)

    const corrected = recordSubmissionNestingCheck(first, 'corrected', confirmedAt)
    expect(corrected.errorHistory[0]).toMatchObject({ occurrenceCount: 1, resolved: true })
    expect(corrected.result.nextNodeId).toBe('html-022')
    const againAt = '2026-12-01T08:05:00.000Z'
    const again = recordSubmissionNestingCheck(corrected, 'detected', againAt)
    expect(again.result.nextNodeId).toBe('html-021')
    expect(again.errorHistory[0]).toMatchObject({ occurrenceCount: 2, lastOccurredAt: againAt, resolved: false })
  })
})

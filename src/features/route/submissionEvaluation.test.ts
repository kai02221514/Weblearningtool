import { describe, expect, it } from 'vitest'
import { decideStartNode, getMvpRouteCatalog, type RouteGenerationInput } from '../../domain/routeGeneration'
import { routeGenerator } from '../../domain/routeGenerator'
import { evaluatePracticeCode } from '../practice/evaluatePractice'
import { pilotPracticeChallenges } from '../practice/pilotPracticeChallenges'
import { checkSubmissionNesting, SUBMISSION_NESTING_ERROR_ID } from '../practice/submissionNesting'
import { addQuizAttempt, getQuizAttemptState, type QuizAttemptResult } from '../quiz/attempts'
import { gradeQuizSubmission, type QuizSubmission } from '../quiz/grading'
import { resolvePilotQuizByNodeId } from '../quiz/quizUiModel'
import { applyDiagnosis, completeRouteNode, createInitialRouteRuntimeState, recordSubmissionNestingCheck, toRouteQuizResult } from './routeRuntime'
import { getUnmetPrerequisites, SUBMISSION_NODE_IDS } from './submissionScope'

const catalog = getMvpRouteCatalog()
const novice = { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'unknown' } as const
const experienced = { programming_experience: 'yes', rule_confidence: 'confident', knowledge_concept: 'structure_style' } as const
const confirmedAt = '2026-12-01T08:00:00.000Z'
const initialExercise = pilotPracticeChallenges['html-021'].initialCode
const correctedExercise = initialExercise.replace('</p></strong>', '</strong></p>')
const correctedExerciseWithAttribute = correctedExercise.replace('<html>', '<html lang="ja">')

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
  const progress = {
    completedNodeIds: input.progress.completedNodeIds,
    effectiveAssumedNodeIds: routeGenerator(input).effectiveAssumedNodeIds,
  }
  return catalog.nodes.find(node => !progress.completedNodeIds.includes(node.nodeId)
    && getUnmetPrerequisites(node.nodeId, progress).length === 0)?.nodeId ?? null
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
    const quiz = resolvePilotQuizByNodeId('html-000')
    if (!quiz) throw new Error('The html-000 pilot quiz is missing')

    const submit = (attempts: readonly QuizAttemptResult[], correctCount: number, submittedAt: string) => {
      const submission: QuizSubmission = {
        quizId: quiz.quizId,
        answers: quiz.questions.map((question, index) => {
          if (question.type !== 'single-choice') throw new Error('Expected an html-000 single-choice question')
          const choice = question.choices.find(candidate =>
            (candidate.id === question.correctChoiceId) === (index < correctCount))
          if (!choice) throw new Error(`Missing synthetic choice for ${question.questionId}`)
          return { questionId: question.questionId, type: 'single-choice', choiceId: choice.id }
        }),
      }
      return addQuizAttempt({
        attempts,
        submission,
        gradingResult: gradeQuizSubmission(quiz, submission),
        attemptId: `submission-quiz-${attempts.length + 1}`,
        startedAt: confirmedAt,
        submittedAt,
      })
    }

    const failed = submit([], 1, confirmedAt)
    const passed = submit(failed.attempts, 2, '2026-12-01T08:05:00.000Z')

    for (const { attempts, allowsPractice, adaptiveNode } of [
      { attempts: failed.attempts, allowsPractice: false, adaptiveNode: 'html-000' },
      { attempts: passed.attempts, allowsPractice: true, adaptiveNode: 'html-010' },
    ]) {
      const snapshot = { ...input, quizResults: attempts.map(toRouteQuizResult) }
      const adaptive = routeGenerator(snapshot)
      expect(firstFixedNode(snapshot)).toBe('html-000')
      expect(adaptive.nextNodeId).toBe(adaptiveNode)
      expect(adaptive.route[0]?.reasons.some(reason => reason.reasonCode === 'QUIZ_FAILED')).toBe(!allowsPractice)

      // The same quiz attempt state gates practice on the tested unit in either order.
      const gate = getQuizAttemptState(attempts, quiz)
      expect(gate.latestAttempt?.passed).toBe(allowsPractice)
      expect(gate.canAttempt).toBe(!allowsPractice)
    }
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
    expect(checkSubmissionNesting(correctedExerciseWithAttribute)).toBe('corrected')
    expect(checkSubmissionNesting(correctedExercise.replace('</strong>', ''))).toBe('indeterminate')
    expect(checkSubmissionNesting(correctedExercise.replace('<strong>重要</strong>', '<!-- <strong>重要</p></strong> -->'))).toBe('indeterminate')
  })

  it('uses the practice result to clear the nesting reason even with HTML attributes', () => {
    const start = applyDiagnosis(createInitialRouteRuntimeState(), novice)
    const complete = SUBMISSION_NODE_IDS.reduce(completeRouteNode, start)
    const active = recordSubmissionNestingCheck(complete, checkSubmissionNesting(initialExercise), confirmedAt)
    const unclosed = correctedExerciseWithAttribute.replace('</strong>', '')
    expect(recordSubmissionNestingCheck(active, checkSubmissionNesting(unclosed), confirmedAt)).toBe(active)

    const result = evaluatePracticeCode('html-021', correctedExerciseWithAttribute)
    expect(result.automaticChecksPassed).toBe(true)
    const corrected = checkSubmissionNesting(correctedExerciseWithAttribute, result)
    const resolved = recordSubmissionNestingCheck(active, corrected, confirmedAt)
    expect(resolved.errorHistory[0]).toMatchObject({ errorId: SUBMISSION_NESTING_ERROR_ID, resolved: true })
    expect(resolved.result.nextNodeId).toBe('html-022')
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

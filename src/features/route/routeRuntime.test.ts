import { describe, expect, it } from 'vitest'
import { getMvpLearningNodes, MVP_NODE_IDS } from '../../domain/mvpScope'
import type { QuizAttemptResult } from '../quiz/attempts'
import { html010Quiz } from '../quiz/data/html-010'
import { html021Quiz } from '../quiz/data/html-021'
import {
  applyDiagnosis,
  completeRouteNode,
  createInitialRouteRuntimeState,
  pickRouteDiagnosisAnswers,
  recordQuizAttempt,
  recordPracticeErrorCheck,
  recordRouteReflection,
  startRouteNode,
  toRouteQuizResult,
} from './routeRuntime'
import {
  formatRecommendationReason,
  formatRouteWarning,
  getPresentedRecommendations,
  getRouteStatusMessage,
} from './routePresentation'

function html010Attempt(
  attemptNumber: number,
  passed: boolean,
): QuizAttemptResult {
  return {
    attemptId: `quiz-html-010-attempt-${attemptNumber}`,
    quizId: html010Quiz.quizId,
    nodeId: html010Quiz.nodeId,
    questionSetVersion: html010Quiz.questionSetVersion,
    attemptNumber,
    answers: [],
    score: passed ? html010Quiz.passScore : html010Quiz.passScore - 1,
    maxScore: html010Quiz.maxScore,
    passScore: html010Quiz.passScore,
    passed,
    startedAt: `2026-09-03T10:${attemptNumber}0:00.000Z`,
    submittedAt: `2026-09-03T10:${attemptNumber}5:00.000Z`,
    correctQuestionIds: [],
    incorrectQuestionIds: [],
    questionResults: [],
    attemptModelVersion: 'quiz-attempt/1.0',
  }
}

describe('route runtime integration', () => {
  it('starts without demo progress and presents the generated top three from html-000', () => {
    const state = createInitialRouteRuntimeState()

    expect(state.progress).toEqual({
      completedNodeIds: [],
      assumedNodeIds: [],
      inProgressNodeId: null,
    })
    expect(state.processedQuizAttemptIds).toEqual([])
    expect('recommendedStartNodeIds' in state.progress).toBe(false)
    expect(state.result.status).toBe('insufficient-input')
    expect(state.result.route[0]?.nodeId).toBe('html-000')
    expect(state.result.presentedCount).toBe(3)
    expect(state.result.warnings).toContain('DIAGNOSIS_MISSING')
  })

  it.each([
    [{ programming_experience: 'no' }, 'DG-RULE-1'],
    [{
      programming_experience: 'yes',
      rule_confidence: 'low',
      knowledge_concept: 'visual_only',
    }, 'DG-RULE-2'],
  ])('applies %s as %s and starts at html-000', (answers, ruleId) => {
    const state = applyDiagnosis(createInitialRouteRuntimeState(), answers)

    expect(state.diagnosis?.matchedRuleId).toBe(ruleId)
    expect(state.diagnosis?.startNodeId).toBe('html-000')
    expect(state.progress.assumedNodeIds).toEqual([])
    expect(state.result.route[0]?.nodeId).toBe('html-000')
  })

  it('uses only K-group answers and replaces assumptions immediately on re-answer', () => {
    const surveyData = {
      programming_experience: 'yes',
      rule_confidence: 'partial',
      knowledge_concept: 'somewhat',
      levelScore: 999,
      level: 'advanced',
      occupation: 'engineer',
    }
    const rule3 = applyDiagnosis(
      createInitialRouteRuntimeState(),
      pickRouteDiagnosisAnswers(surveyData),
    )

    expect(rule3.diagnosis?.usedAnswers.map(answer => answer.questionId)).toEqual([
      'programming_experience',
      'rule_confidence',
      'knowledge_concept',
    ])
    expect(rule3.diagnosis?.matchedRuleId).toBe('DG-RULE-3')
    expect(rule3.diagnosis?.startNodeId).toBe('html-010')
    expect(rule3.progress.assumedNodeIds).toEqual(['html-000'])
    expect(rule3.result.route[0]?.nodeId).toBe('html-010')

    const reAnswered = applyDiagnosis(rule3, {
      programming_experience: 'no',
    })
    expect(reAnswered.diagnosis?.matchedRuleId).toBe('DG-RULE-1')
    expect(reAnswered.progress.assumedNodeIds).toEqual([])
    expect(reAnswered.result.route[0]?.nodeId).toBe('html-000')
  })

  it('completes an in-progress node, clears it, and regenerates the route', () => {
    const initial = createInitialRouteRuntimeState()
    const started = startRouteNode(initial, 'html-000')

    expect(started.progress.inProgressNodeId).toBe('html-000')
    expect(started.result).toBe(initial.result)
    expect(getPresentedRecommendations(started.result)).toEqual(
      getPresentedRecommendations(initial.result),
    )

    const completed = completeRouteNode(started, 'html-000')
    expect(completed.progress.completedNodeIds).toEqual(['html-000'])
    expect(completed.progress.inProgressNodeId).toBeNull()
    expect(completed.result).not.toBe(initial.result)
    expect(completed.result.route.some(item => item.nodeId === 'html-000')).toBe(false)
  })

  it('ignores a duplicate completion notification when the completed node was not restarted', () => {
    const started = startRouteNode(createInitialRouteRuntimeState(), 'html-000')
    const completed = completeRouteNode(started, 'html-000')

    const duplicate = completeRouteNode(completed, 'html-000')
    expect(duplicate).toBe(completed)
    expect(duplicate.progress.completedNodeIds).toEqual(['html-000'])
    expect(duplicate.result).toBe(completed.result)
  })

  it('regenerates deterministically when a completed node is restarted and completed as review', () => {
    const initiallyCompleted = completeRouteNode(
      startRouteNode(createInitialRouteRuntimeState(), 'html-000'),
      'html-000',
    )
    const reviewStarted = startRouteNode(initiallyCompleted, 'html-000')

    expect(reviewStarted.progress.inProgressNodeId).toBe('html-000')
    expect(reviewStarted.result).toBe(initiallyCompleted.result)

    const reviewCompleted = completeRouteNode(reviewStarted, 'html-000')
    const routePosition = new Map<string, number>(
      reviewCompleted.result.route.map((item, index) => [item.nodeId, index]),
    )
    const nodeById = new Map(getMvpLearningNodes().map(node => [node.id, node]))

    expect(reviewCompleted).not.toBe(reviewStarted)
    expect(reviewCompleted.progress.completedNodeIds).toEqual(['html-000'])
    expect(new Set(reviewCompleted.progress.completedNodeIds).size).toBe(1)
    expect(reviewCompleted.progress.inProgressNodeId).toBeNull()
    expect(reviewCompleted.result).not.toBe(reviewStarted.result)
    expect(reviewCompleted.result).toEqual(initiallyCompleted.result)
    expect(reviewCompleted.result.route.map(item => item.order)).toEqual(
      reviewCompleted.result.route.map((_, index) => index + 1),
    )

    for (const item of reviewCompleted.result.route) {
      expect(MVP_NODE_IDS).toContain(item.nodeId)
      expect(item.reasons.length).toBeGreaterThan(0)
      expect(item.reasons).toEqual(expect.arrayContaining([
        expect.objectContaining({
          reasonCode: expect.any(String),
          evidence: expect.objectContaining({
            kind: expect.any(String),
            refId: expect.any(String),
          }),
        }),
      ]))

      for (const prerequisiteId of nodeById.get(item.nodeId)?.prerequisites ?? []) {
        if (reviewCompleted.progress.completedNodeIds.includes(prerequisiteId)) continue
        expect(routePosition.get(prerequisiteId)).toBeLessThan(routePosition.get(item.nodeId)!)
      }
    }
  })

  it('maps a failed quiz, includes its prerequisite, and ignores the same attempt notification', () => {
    const attempt = html010Attempt(1, false)
    const quizResult = toRouteQuizResult(attempt)

    expect(quizResult).toEqual({
      quizId: 'quiz-html-010',
      nodeId: 'html-010',
      passed: false,
      score: 33,
      attempt: 1,
      takenAt: '2026-09-03T10:15:00.000Z',
    })

    const updated = recordQuizAttempt(createInitialRouteRuntimeState(), attempt)
    expect(updated.result.route.slice(0, 2).map(item => item.nodeId)).toEqual([
      'html-000',
      'html-010',
    ])
    expect(updated.result.route.find(item => item.nodeId === 'html-010')?.reasons)
      .toEqual(expect.arrayContaining([
        expect.objectContaining({
          reasonCode: 'QUIZ_FAILED',
          evidence: expect.objectContaining({
            kind: 'quiz',
            refId: 'quiz-html-010',
          }),
        }),
      ]))

    const duplicate = recordQuizAttempt(updated, attempt)
    expect(duplicate).toBe(updated)
    expect(duplicate.quizResults).toHaveLength(1)
    expect(duplicate.processedQuizAttemptIds).toEqual([attempt.attemptId])
  })

  it('clears the failed-quiz recommendation when a later retry passes', () => {
    const failed = recordQuizAttempt(
      createInitialRouteRuntimeState(),
      html010Attempt(1, false),
    )
    const passed = recordQuizAttempt(failed, html010Attempt(2, true))

    expect(passed.quizResults).toHaveLength(2)
    expect(passed.result.route.flatMap(item => item.reasons))
      .not.toEqual(expect.arrayContaining([
        expect.objectContaining({ reasonCode: 'QUIZ_FAILED' }),
      ]))
  })
})

describe('D-036 quiz auxiliary review', () => {
  function html021Attempt(attemptNumber: number, passed: boolean, incorrectQuestionIds: string[]): QuizAttemptResult {
    return {
      ...html010Attempt(attemptNumber, passed),
      attemptId: `quiz-html-021-attempt-${attemptNumber}`,
      quizId: html021Quiz.quizId,
      nodeId: html021Quiz.nodeId,
      questionSetVersion: html021Quiz.questionSetVersion,
      incorrectQuestionIds,
    }
  }

  const firstFailure = html021Attempt(1, false, ['html-021-q2', 'html-021-q3'])
  const auxiliaryReason = { reasonCode: 'QUIZ_AUXILIARY_REVIEW' }

  it('returns the completed prerequisite once, with traceable evidence and a distinct Dashboard reason', () => {
    const state = ['html-000', 'html-010', 'html-020'].reduce(
      (runtime, nodeId) => completeRouteNode(runtime, nodeId),
      createInitialRouteRuntimeState(),
    )
    const failed = recordQuizAttempt(state, firstFailure)
    expect(failed.result.route.slice(0, 2).map(item => item.nodeId)).toEqual(['html-021', 'html-020'])
    const auxiliary = failed.result.route.filter(item => item.nodeId === 'html-020')
    expect(auxiliary).toHaveLength(1)
    const [item] = auxiliary
    expect(item.reasons.map(reason => reason.reasonCode)).toEqual(['REVIEW', 'QUIZ_AUXILIARY_REVIEW'])
    const evidence = item.reasons.find(reason => reason.reasonCode === 'QUIZ_AUXILIARY_REVIEW')?.evidence
    expect(evidence).toMatchObject({ kind: 'quiz', refId: 'quiz-html-021' })
    expect(JSON.parse(evidence?.detail ?? '{}')).toEqual({
      attempt: 1,
      takenAt: firstFailure.submittedAt,
      questionSetVersion: html021Quiz.questionSetVersion,
      questionIds: ['html-021-q2', 'html-021-q3'],
    })
    expect(getPresentedRecommendations(failed.result)[1]?.reasons).toEqual(expect.arrayContaining([
      expect.objectContaining({ ...auxiliaryReason, message: expect.stringContaining('確認テストで誤答した問題') }),
    ]))
    expect(getPresentedRecommendations(failed.result, nodeId => nodeId !== 'html-021')
      .flatMap(recommendation => recommendation.reasons)).not.toContainEqual(expect.objectContaining(auxiliaryReason))
  })

  it('updates question evidence per retry and clears only the quiz reasons after passing', () => {
    const initial = recordPracticeErrorCheck(
      createInitialRouteRuntimeState(), 'E_HTML_INVALID_NESTING', 'detected', '2026-09-03T10:00:00Z',
    )
    const failed = recordQuizAttempt(initial, firstFailure)
    const retry = html021Attempt(2, false, ['html-021-q1', 'html-021-q3', 'unmapped-question'])
    const retried = recordQuizAttempt(failed, retry)
    const reason = retried.result.route.find(item => item.nodeId === 'html-020')?.reasons
      .find(item => item.reasonCode === 'QUIZ_AUXILIARY_REVIEW')
    expect(JSON.parse(reason?.evidence.detail ?? '{}')).toMatchObject({
      attempt: 2,
      questionIds: ['html-021-q3'],
    })
    const passed = recordQuizAttempt(retried, html021Attempt(3, true, ['html-021-q2']))
    const reasons = passed.result.route.flatMap(item => item.reasons.map(item => item.reasonCode))
    expect(reasons).toContain('ERROR_REMEDIATION')
    expect(reasons).not.toContain('QUIZ_FAILED')
    expect(reasons).not.toContain('QUIZ_AUXILIARY_REVIEW')
  })

  it('keeps the main reason for a failed attempt without a matching question-set version', () => {
    const mismatched = { ...firstFailure, questionSetVersion: 'quiz-html-021/v0.99' } as QuizAttemptResult
    const failed = recordQuizAttempt(createInitialRouteRuntimeState(), mismatched)
    expect(failed.result.route.find(item => item.nodeId === 'html-021')?.reasons)
      .toContainEqual(expect.objectContaining({ reasonCode: 'QUIZ_FAILED' }))
    expect(failed.result.route.flatMap(item => item.reasons))
      .not.toContainEqual(expect.objectContaining(auxiliaryReason))
  })
})

describe('route presentation', () => {
  it('keeps routeGenerator order and limits the Dashboard view to presentedCount', () => {
    const result = createInitialRouteRuntimeState().result
    const presented = getPresentedRecommendations(result)

    expect(presented.map(item => item.node.id)).toEqual(
      result.route.slice(0, result.presentedCount).map(item => item.nodeId),
    )
    expect(presented).toHaveLength(3)
    expect(presented[0]?.reasons[0]).toEqual(expect.objectContaining({
      reasonCode: expect.any(String),
      evidenceKind: expect.any(String),
      evidenceRefId: expect.any(String),
    }))
  })

  it('formats reasons, warnings, and every result status deterministically', () => {
    const message = formatRecommendationReason({
      reasonCode: 'QUIZ_FAILED',
      evidence: { kind: 'quiz', refId: 'quiz-html-010' },
    })

    expect(message).toBe('確認テストの不合格結果に基づく復習候補です。')
    expect(formatRouteWarning('DIAGNOSIS_MISSING')).toContain('診断が未回答')
    expect(['active', 'completed', 'insufficient-input', 'error'].map(getRouteStatusMessage))
      .toEqual([
        '現在の入力に基づく推薦です。',
        'MVP対象の学習ノードはすべて完了しています。',
        '診断・進捗入力がまだないため、安全側の入口から候補を生成しています。',
        '推薦の生成中にエラーが発生しました。',
      ])
  })

  it.each([
    'UNKNOWN_ID:node-outside-mvp',
    'UNKNOWN_ID:quiz-outside-mvp',
    'UNKNOWN_ID:error-outside-mvp',
  ] as const)('uses neutral wording for %s', warning => {
    const message = formatRouteWarning(warning)
    expect(message).toContain('不明なID')
    expect(message).not.toContain('ノードID')
  })
})

describe('session-only route reflection', () => {
  const at = '2026-12-02T01:00:00.000Z'
  const later = '2026-12-02T01:01:00.000Z'
  const hasReason = (state: ReturnType<typeof createInitialRouteRuntimeState>, nodeId: string, code: string) =>
    state.result.route.some(node => node.nodeId === nodeId && node.reasons.some(reason => reason.reasonCode === code))

  it('distinguishes skip, replacement, and explicit clearing without removing another reason', () => {
    const initial = recordPracticeErrorCheck(createInitialRouteRuntimeState(), 'E_HTML_INVALID_NESTING', 'detected', at)
    const selected = recordRouteReflection(initial, 'html-020', ['html-021', 'html-021'], at)
    expect(selected.latestReflection?.struggledNodeIds).toEqual(['html-021'])
    expect(hasReason(selected, 'html-021', 'REFLECTION_FLAG')).toBe(true)
    expect(recordRouteReflection(selected, 'css-010', undefined, later)).toBe(selected)
    expect(recordRouteReflection(selected, 'css-010', ['html-021'], later)).toBe(selected)
    const replaced = recordRouteReflection(selected, 'css-010', ['css-011'], later)
    expect(hasReason(replaced, 'css-011', 'REFLECTION_FLAG')).toBe(true)
    expect(hasReason(replaced, 'html-021', 'REFLECTION_FLAG')).toBe(false)
    expect(recordRouteReflection(replaced, 'html-020', ['html-021'], at)).toBe(replaced)
    const cleared = recordRouteReflection(replaced, 'css-010', [], later)
    expect(hasReason(cleared, 'css-011', 'REFLECTION_FLAG')).toBe(false)
    expect(hasReason(cleared, 'html-021', 'ERROR_REMEDIATION')).toBe(true)
  })

  it('removes the reflection reason when its suggested unit is completed', () => {
    const selected = recordRouteReflection(createInitialRouteRuntimeState(), 'html-020', ['html-021'], at)
    const withError = recordPracticeErrorCheck(selected, 'E_HTML_INVALID_NESTING', 'detected', at)
    expect(hasReason(withError, 'html-021', 'REFLECTION_FLAG')).toBe(true)
    const completed = completeRouteNode(withError, 'html-021')
    expect(hasReason(completed, 'html-021', 'REFLECTION_FLAG')).toBe(false)
    expect(hasReason(completed, 'html-021', 'ERROR_REMEDIATION')).toBe(true)
    expect(recordRouteReflection(completed, 'html-020', ['html-021'], later)).toBe(completed)
    expect(createInitialRouteRuntimeState().latestReflection).toBeNull()
  })
})

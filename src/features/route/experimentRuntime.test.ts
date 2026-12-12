import { describe, expect, it } from 'vitest'
import { EXPERIMENT_CURRICULUM, EXPERIMENT_NODE_IDS } from '../../domain/experimentCurriculum'
import { MVP_NODE_IDS } from '../../domain/mvpScope'
import { resolveLearningMaterial } from '../material/pilotMaterials'
import { getExperimentPracticeChallenge } from '../practice/experimentPracticeChallenges'
import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import { resolveQuizByNodeId } from '../quiz/quizUiModel'
import { applyDiagnosis, completeRouteNode, createInitialRouteRuntimeState, recordPracticeErrorCheck } from './routeRuntime'

describe('experiment curriculum', () => {
  it('has eight lessons and quizzes with practice starting at the second unit', () => {
    const state = applyDiagnosis(createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM), {
      programming_experience: 'yes',
      rule_confidence: 'partial',
      knowledge_concept: 'roles_correct',
    })
    expect(state.result.nextNodeId).toBe('html-810')
    expect(state.progress.assumedNodeIds).toEqual(['html-800'])
    expect(state.result.catalogVersion).toBe('experiment-todo/v2')
    expect(state.progress.completedNodeIds).toEqual([])
    expect(EXPERIMENT_NODE_IDS).toHaveLength(8)
    expect(state.result.dataVersion).toBe('experiment-errors/v1')
    expect(completeRouteNode(state, 'html-010')).toBe(state)
    expect(completeRouteNode(createInitialRouteRuntimeState(), 'html-810').progress.completedNodeIds).toEqual([])
    expect(MVP_NODE_IDS).toHaveLength(12)
    for (const id of EXPERIMENT_NODE_IDS) {
      expect(resolveLearningMaterial(id)?.sections.length).toBeGreaterThan(0)
      expect(resolveQuizByNodeId(id)?.questions).toHaveLength(3)
      if (id === 'html-800') expect(getExperimentPracticeChallenge(id)).toBeUndefined()
      else expect(getExperimentPracticeChallenge(id)?.completionConditions.length).toBeGreaterThan(0)
    }
  })

  it('skips only the introduction when all three conditions hold, including after re-diagnosis', () => {
    const initial = createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM)
    for (const programming_experience of ['yes', 'no', undefined]) {
      for (const rule_confidence of ['none', 'low', 'partial', 'confident', undefined]) {
        for (const knowledge_concept of [
          'roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown',
          'structure_style', 'somewhat', 'unknown', 'visual_only', undefined,
        ]) {
          const answers = { programming_experience, rule_confidence, knowledge_concept }
          const skip = programming_experience === 'yes' && ['partial', 'confident'].includes(rule_confidence ?? '')
            && knowledge_concept === 'roles_correct'
          const state = applyDiagnosis(initial, answers)
          expect(state.result.nextNodeId).toBe(skip ? 'html-810' : 'html-800')
          expect(state.result.effectiveAssumedNodeIds).toEqual(skip ? ['html-800'] : [])
          if (skip) {
            expect(state.diagnosis?.usedAnswers).toContainEqual({ questionId: 'knowledge_concept', value: 'roles_correct' })
            const changed = applyDiagnosis(completeRouteNode(state, 'html-810'), {
              ...answers, knowledge_concept: 'roles_unknown',
            })
            expect(changed.progress.assumedNodeIds).toEqual([])
            expect(changed.progress.completedNodeIds).toEqual(['html-810'])
            expect(changed.result.nextNodeId).toBe('html-800')
          }
        }
      }
    }
  })

  it.each(EXPERIMENT_PRACTICE_ERRORS)('routes $errorId to its scoped direct and auxiliary units and clears it after correction', error => {
    const initial = EXPERIMENT_NODE_IDS.reduce(completeRouteNode, createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM))
    const time = '2026-12-12T00:00:00Z'
    const detected = recordPracticeErrorCheck(initial, error.errorId, 'detected', time)
    expect(detected.result.route.filter(candidate => candidate.reasons.some(reason =>
      reason.evidence.refId === error.errorId,
    )).map(candidate => candidate.nodeId)).toEqual([error.directNodeId, ...error.auxiliaryNodeIds])
    expect(recordPracticeErrorCheck(detected, error.errorId, 'indeterminate', time)).toBe(detected)
    const corrected = recordPracticeErrorCheck(detected, error.errorId, 'corrected', time)
    expect(corrected.result.route).toEqual([])
    const repeated = recordPracticeErrorCheck(corrected, error.errorId, 'detected', '2026-12-12T00:00:01Z')
    expect(repeated.errorHistory[0]).toMatchObject({ occurrenceCount: 2, resolved: false })
    const legacy = createInitialRouteRuntimeState()
    expect(recordPracticeErrorCheck(legacy, error.errorId, 'detected', time)).toBe(legacy)
  })
})

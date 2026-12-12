import { describe, expect, it } from 'vitest'
import { EXPERIMENT_CURRICULUM, EXPERIMENT_NODE_IDS } from '../../domain/experimentCurriculum'
import { MVP_NODE_IDS } from '../../domain/mvpScope'
import { METACOGNITION_CONCEPTS, getConceptReviewTargets } from '../learning/metacognition'
import { formatRecommendationReason } from './routePresentation'
import {
  applyDiagnosis,
  completeRouteNode,
  createInitialRouteRuntimeState,
  recordConceptReflection,
  recordRouteReflection,
  recordSubmissionNestingCheck,
  startRouteNode,
  type RouteRuntimeState,
} from './routeRuntime'

const first = '2026-12-12T01:00:00Z'
const second = '2026-12-12T01:01:00Z'
const third = '2026-12-12T01:02:00Z'

function completedThroughNesting() {
  return ['html-000', 'html-010', 'html-020', 'html-021'].reduce(
    completeRouteNode,
    applyDiagnosis(createInitialRouteRuntimeState(), { programming_experience: 'no' }),
  )
}

function reasonsFor(state: RouteRuntimeState, nodeId: string) {
  return state.result.route.find(candidate => candidate.nodeId === nodeId)?.reasons ?? []
}

describe('concept reflection recommendations', () => {
  it('maps every defined concept in the standard and experiment curriculums', () => {
    for (const source of [...MVP_NODE_IDS, ...EXPERIMENT_NODE_IDS]) {
      const concepts = METACOGNITION_CONCEPTS[source]
      expect(concepts.length).toBeGreaterThan(0)
      for (const concept of concepts) {
        expect(getConceptReviewTargets(source, [concept.id])[0]?.conceptIds).toEqual([concept.id])
      }
    }
  })

  it('recommends a completed unit once and describes the newly selected concepts', () => {
    const state = recordConceptReflection(completedThroughNesting(), 'html-021',
      ['inner-first', 'parent-child', 'inner-first'], first)
    expect(state.result.nextNodeId).toBe('html-021')
    expect(state.result.route.filter(candidate => candidate.nodeId === 'html-021')).toHaveLength(1)
    expect(state.progress.completedNodeIds).toContain('html-021')
    const reasons = reasonsFor(state, 'html-021')
    const concept = reasons.find(reason => reason.reasonCode === 'REFLECTION_FLAG')!
    expect(concept.evidence.reflectionConcepts).toEqual({
      sourceNodeId: 'html-021', conceptIds: ['parent-child', 'inner-first'],
    })
    expect(formatRecommendationReason(concept)).toContain('内側の要素から先に閉じる')
    expect(reasons.some(reason => reason.reasonCode === 'REVIEW')).toBe(true)
  })

  it('preserves independent manual and practice causes and their priority', () => {
    const manual = recordRouteReflection(completedThroughNesting(), 'html-021', ['html-040'], first)
    const concepts = recordConceptReflection(manual, 'html-021', ['inner-first'], second)
    const error = recordSubmissionNestingCheck(concepts, 'detected', third)
    expect(error.result.nextNodeId).toBe('html-021')
    expect(reasonsFor(error, 'html-021').map(reason => reason.reasonCode))
      .toEqual(expect.arrayContaining(['ERROR_REMEDIATION', 'REFLECTION_FLAG', 'REVIEW']))
    const cleared = recordConceptReflection(error, 'html-021', ['none'], third)
    expect(reasonsFor(cleared, 'html-021').map(reason => reason.reasonCode))
      .toEqual(expect.arrayContaining(['ERROR_REMEDIATION', 'REVIEW']))
    expect(reasonsFor(cleared, 'html-021').some(reason => reason.evidence.reflectionConcepts)).toBe(false)
    expect(reasonsFor(cleared, 'html-040').some(reason => reason.evidence.refId === 'html-040')).toBe(true)
  })

  it('keeps other sources, skips empty inputs and rejects reports older than an explicit clear', () => {
    const a = recordConceptReflection(completedThroughNesting(), 'html-021', ['inner-first'], first)
    const b = recordConceptReflection(a, 'html-020', ['opening-closing-tags'], second)
    expect(recordConceptReflection(b, 'html-021', [], second)).toBe(b)
    const cleared = recordConceptReflection(b, 'html-021', ['none'], third)
    expect(recordConceptReflection(cleared, 'html-021', ['inner-first'], second)).toBe(cleared)
    expect(reasonsFor(cleared, 'html-020').some(reason => reason.evidence.reflectionConcepts)).toBe(true)
    expect(reasonsFor(cleared, 'html-021').some(reason => reason.evidence.reflectionConcepts)).toBe(false)
  })

  it('clears a target after completing its review and can renew it on a new selection', () => {
    const initial = completedThroughNesting()
    const source = recordConceptReflection(initial, 'html-021', ['inner-first'], first)
    const review = completeRouteNode(startRouteNode(source, 'html-021'), 'html-021')
    expect(reasonsFor(review, 'html-021')).toEqual([])
    expect(recordConceptReflection(review, 'html-021', undefined, second)).toBe(review)
    const renewed = recordConceptReflection(review, 'html-021', ['inner-first'], second)
    expect(reasonsFor(renewed, 'html-021').some(reason => reason.evidence.reflectionConcepts)).toBe(true)
  })

  it('supports prerequisites as review targets without withdrawing an assumption', () => {
    const initial = applyDiagnosis(createInitialRouteRuntimeState(), {
      programming_experience: 'yes', rule_confidence: 'confident', knowledge_concept: 'structure_style',
    })
    const recently = recordConceptReflection(initial, 'css-000', ['structure-vs-style'], first)
    expect(recently.result.nextNodeId).toBe('html-000')
    expect(recently.progress.assumedNodeIds).toEqual(['html-000'])
    expect(recently.result.effectiveAssumedNodeIds).toEqual(['html-000'])
    expect(reasonsFor(recently, 'html-000').some(reason => reason.reasonCode === 'REVIEW')).toBe(true)
    expect(recordConceptReflection(recently, 'js-830', ['form-data'], second)).toBe(recently)
    expect(recordConceptReflection(recently, 'css-000', ['unrecognized'], second)).toBe(recently)
  })

  it('uses the experiment graph and restarts with no history after a new session', () => {
    const initial = createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM)
    const allComplete = initial.catalog.nodes.map(node => node.nodeId).reduce(completeRouteNode, initial)
    const reflection = recordConceptReflection(allComplete, 'js-830', ['form-data'], first)
    expect(reflection.result.route.map(candidate => candidate.nodeId)).toEqual(['js-830'])
    expect(reasonsFor(reflection, 'js-830').map(reason => reason.reasonCode)).toEqual(['REVIEW', 'REFLECTION_FLAG'])
    const restored = allComplete.progress.completedNodeIds.reduce(completeRouteNode,
      createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM))
    expect(restored.result.route).toEqual([])
  })
})

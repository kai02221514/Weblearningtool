import { describe, expect, it } from 'vitest'
import { EXPERIMENT_CURRICULUM, EXPERIMENT_NODE_IDS, isExperimentNodeId } from '../../domain/experimentCurriculum'
import { TEN_CATALOG_VERSION, TEN_CURRICULUM, TEN_ERROR_DATA_VERSION, TEN_INTRO_ID,
  TEN_NODE_IDS, tenLearningNodes, tenRouteCatalog, isTenNodeId, toTenNodeId, type TenNodeId } from '../../domain/tenCurriculum'
import { validateCatalog } from '../../domain/routeGeneratorSupport'
import { tenReviewSection } from './tenReviewSection'
import { chapters } from '../expanded/model'
import { practiceReview } from '../expanded/practice'
import { chapterQuestions } from '../expanded/chapterQuestions'
import { METACOGNITION_CONCEPTS, getConceptReviewTargets } from '../learning/metacognition'
import { getPracticeErrorMappings } from '../learning/learningRecords'
import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import { gradeQuizSubmission, type QuizSubmission } from '../quiz/grading'
import { addQuizAttempt, type QuizAttemptResult } from '../quiz/attempts'
import { resolveQuizByNodeId } from '../quiz/quizUiModel'
import { getReflectionOptions } from './reflectionOptions'
import { getUnmetPrerequisites } from './submissionScope'
import { getPresentedRecommendations } from './routePresentation'
import {
  applyDiagnosis, completedRequiredUnits, completeRouteNode, createInitialRouteRuntimeState,
  recordConceptReflection, recordPracticeErrorCheck, recordQuizAttempt, recordRouteReflection,
  startRouteNode, type RouteRuntimeState,
} from './routeRuntime'

const answers = { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' }
const now = '2026-12-15T10:00:00.000Z'
const later = '2026-12-15T10:05:00.000Z'
const fresh = () => createInitialRouteRuntimeState(TEN_CURRICULUM)
const first = () => applyDiagnosis(fresh(), { ...answers, programming_experience: 'no' })
const completed = (...ids: string[]) => ids.reduce(completeRouteNode, first())
const reasons = (state: RouteRuntimeState, id: string) =>
  state.result.route.find(entry => entry.nodeId === id)?.reasons.map(reason => reason.reasonCode) ?? []

function attempt(nodeId: TenNodeId, score: number, attempts: QuizAttemptResult[] = []) {
  const quiz = resolveQuizByNodeId(nodeId)!
  const submission: QuizSubmission = {
    quizId: quiz.quizId,
    answers: quiz.questions.map((question, index) => {
      if (question.type !== 'single-choice') throw Error(question.questionId)
      const choiceId = index < score ? question.correctChoiceId
        : question.choices.find(choice => choice.id !== question.correctChoiceId)!.id
      return { type: 'single-choice', questionId: question.questionId, choiceId }
    }),
  }
  return addQuizAttempt({
    attempts, submission, gradingResult: gradeQuizSubmission(quiz, submission),
    attemptId: nodeId + '-' + attempts.length, startedAt: now, submittedAt: attempts.length ? later : now,
  }).attempt
}

describe('ten-chapter recommendation reading links', () => {
  it.each(TEN_NODE_IDS)('links every selectable concept in %s to a reading inside the chapter', nodeId => {
    const before = completed(...TEN_NODE_IDS)
    const readings = chapters[TEN_NODE_IDS.indexOf(nodeId)].sections.map(section => section.id)
    for (const { id } of METACOGNITION_CONCEPTS[nodeId]) {
      const state = recordConceptReflection(before, nodeId, [id], now)
      expect(readings, id).toContain(tenReviewSection(nodeId, state))
      expect(tenReviewSection(nodeId, recordConceptReflection(state, nodeId, ['none'], later))).toBeUndefined()
    }
  })

  it.each(TEN_NODE_IDS)('finds the first incorrect question in %s, including questions without prerequisites', nodeId => {
    const before = completed(...TEN_NODE_IDS)
    const firstFailure = attempt(nodeId, 0)
    const state = recordQuizAttempt(before, firstFailure)
    const chapter = TEN_NODE_IDS.indexOf(nodeId) + 1
    expect(tenReviewSection(nodeId, state)).toBe(chapterQuestions[chapter][0].review)
    const again = recordQuizAttempt(state, attempt(nodeId, 1, [firstFailure]))
    expect(tenReviewSection(nodeId, again)).toBe(chapterQuestions[chapter][1].review)
    const passed = recordQuizAttempt(state, attempt(nodeId, 2, [firstFailure]))
    expect(tenReviewSection(nodeId, passed)).toBeUndefined()
  })

  it('only opens a matching prerequisite section for each P4 quiz reason', () => {
    const before = completed(...TEN_NODE_IDS)
    const fifth = recordQuizAttempt(before, attempt('css-911', 0))
    expect(tenReviewSection('html-940', fifth)).toBe('class')
    const sixth = recordQuizAttempt(before, attempt('css-912', 0))
    expect(tenReviewSection('css-911', sixth)).toBe('5.3')
    const seventh = recordQuizAttempt(before, attempt('js-910', 0))
    expect(tenReviewSection('html-980', seventh)).toBe('id')
    const eighth = recordQuizAttempt(before, attempt('js-920', 0))
    expect(tenReviewSection('js-910', eighth)).toBe('6.2')
    const late = recordQuizAttempt(before, attempt('js-920', 1))
    expect(tenReviewSection('js-910', late)).toBe('types')
    const ninth = recordQuizAttempt(before, attempt('js-930', 0))
    expect(tenReviewSection('html-980', ninth)).toBe('4.3')
    expect(tenReviewSection('js-910', ninth)).toBe('branch')
    expect(tenReviewSection('html-940', ninth)).toBe('3.2')
    const tenth = recordQuizAttempt(before, attempt('js-940', 1))
    expect(tenReviewSection('js-920', tenth)).toBe('object')
    expect(tenReviewSection('js-930', tenth)).toBe('8.4')
  })

  it.each(EXPERIMENT_PRACTICE_ERRORS)('resolves each active target of $errorId and clears after correction', error => {
    const state = recordPracticeErrorCheck(completed(...TEN_NODE_IDS), error.errorId, 'detected', now)
    const corrected = recordPracticeErrorCheck(state, error.errorId, 'corrected', later)
    const chapter = TEN_NODE_IDS.indexOf(toTenNodeId(error.directNodeId)) + 1
    for (const source of [error.directNodeId, ...error.auxiliaryNodeIds]) {
      const nodeId = toTenNodeId(source)
      const readings = chapters[TEN_NODE_IDS.indexOf(nodeId)].sections.map(section => section.id)
      const section = tenReviewSection(nodeId, state)
      expect(readings).toContain(section)
      expect(section).toBe(practiceReview(source, chapter, source === error.directNodeId ? error.errorId : undefined))
      expect(tenReviewSection(nodeId, corrected)).toBeUndefined()
    }
  })

  it('prefers P2 to P3 to P4 to P5 for the same recommendation', () => {
    const p5 = recordConceptReflection(completed(...TEN_NODE_IDS), 'html-980', ['label-link'], now)
    expect(tenReviewSection('html-980', p5)).toBe('id')
    const p4 = recordPracticeErrorCheck(p5, 'E_EXP_JS_EVENT_BINDING', 'detected', later)
    expect(tenReviewSection('html-980', p4)).toBe('form')
    const p3 = recordQuizAttempt(p4, attempt('html-980', 0))
    expect(tenReviewSection('html-980', p3)).toBe('id')
    const p2 = recordPracticeErrorCheck(p3, 'E_EXP_FORM_INPUT_NAME', 'detected', now)
    expect(tenReviewSection('html-980', p2)).toBe('4.3')
    expect(tenReviewSection('js-920', p2)).toBe('7.2')
    const recent = recordPracticeErrorCheck(p2, 'E_EXP_JS_PREVENT_DEFAULT', 'detected', '2026-12-15T10:06:00.000Z')
    expect(tenReviewSection('js-920', recent)).toBe('7.4')
  })

  it('does not reuse an old quiz version, unrelated chapter, preference or eight-unit recommendation', () => {
    const before = completed(...TEN_NODE_IDS)
    const failed = attempt('js-940', 1)
    const mismatch = recordQuizAttempt(before, { ...failed, questionSetVersion: 'quiz-js-940/v0.9' })
    expect(tenReviewSection('js-940', mismatch)).toBeUndefined()
    expect(tenReviewSection('js-930', mismatch)).toBeUndefined()
    const concept = recordConceptReflection(before, 'css-912', ['flex-axes'], now)
    expect(tenReviewSection('css-912', concept)).toBe('axes')
    expect(tenReviewSection('css-911', concept)).toBeUndefined()
    expect(tenReviewSection('css-811', concept)).toBeUndefined()
    expect(tenReviewSection('css-912', { ...concept, catalog: createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM).catalog })).toBeUndefined()
    const preference = recordRouteReflection(completed(...TEN_NODE_IDS.slice(0, 5)), 'css-911', ['css-912'], now)
    expect(tenReviewSection('css-912', preference)).toBeUndefined()
    expect(tenReviewSection(TEN_INTRO_ID, first())).toBeUndefined()
  })
})

describe('ten independent learning units', () => {
  it('keeps catalog IDs and quiz histories separate from the eight-unit edition', () => {
    const state = first()
    expect(state.result.catalogVersion).toBe(TEN_CATALOG_VERSION)
    expect(state.result.dataVersion).toBe(TEN_ERROR_DATA_VERSION)
    expect(state.result.route.map(entry => entry.nodeId)).toEqual(TEN_NODE_IDS)
    expect(state.result.presentedCount).toBe(3)
    expect(TEN_NODE_IDS.some(isExperimentNodeId)).toBe(false)
    expect(EXPERIMENT_NODE_IDS.some(isTenNodeId)).toBe(false)
    const legacy = applyDiagnosis(createInitialRouteRuntimeState(EXPERIMENT_CURRICULUM), answers, true)
    expect(legacy.result.effectiveAssumedNodeIds).toEqual(['html-800'])
    expect(legacy.result.nextNodeId).toBe('html-810')
    expect(recordQuizAttempt(legacy, attempt('css-912', 1))).toBe(legacy)
    expect(completeRouteNode(state, 'css-811')).toBe(state)
    expect(recordRouteReflection(state, 'js-820', ['js-830'], now)).toBe(state)
    expect(recordConceptReflection(state, 'js-830', ['form-data'], now)).toBe(state)
    expect(validateCatalog({ ...tenRouteCatalog, nodes: tenRouteCatalog.nodes.slice(1) })).toBeNull()
    expect(validateCatalog({ ...tenRouteCatalog, nodes: tenRouteCatalog.nodes.map(node =>
      node.nodeId === TEN_INTRO_ID ? { ...node, prerequisites: ['js-940'] } : node) })).toBeNull()
  })

  it('requires experience, confidence and correct language roles to assume only the introduction', () => {
    for (const programming_experience of ['yes', 'no']) {
      for (const rule_confidence of ['none', 'low', 'partial', 'confident']) {
        for (const knowledge_concept of ['roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown']) {
          const state = applyDiagnosis(fresh(), { programming_experience, rule_confidence, knowledge_concept })
          const skip = programming_experience === 'yes' && ['partial', 'confident'].includes(rule_confidence)
            && knowledge_concept === 'roles_correct'
          expect(state.result.nextNodeId).toBe(skip ? 'html-910' : TEN_INTRO_ID)
          expect(state.result.effectiveAssumedNodeIds).toEqual(skip ? [TEN_INTRO_ID] : [])
          expect(state.progress.completedNodeIds).toEqual([])
        }
      }
    }
    expect(applyDiagnosis(fresh(), { ...answers, knowledge_concept: 'structure_style' }).result.nextNodeId).toBe(TEN_INTRO_ID)
  })

  it('restores a failed introduction without inventing an attempt and honours the next pass', () => {
    const restored = applyDiagnosis(fresh(), answers, true)
    expect(restored.result.nextNodeId).toBe(TEN_INTRO_ID)
    expect(restored.quizResults).toEqual([])
    expect(restored.result.effectiveAssumedNodeIds).toEqual([])
    const remaining = TEN_NODE_IDS.slice(1).reduce(completeRouteNode, restored)
    expect(completedRequiredUnits(remaining)).toBe(false)
    const passed = recordQuizAttempt(remaining, attempt(TEN_INTRO_ID, 2))
    expect(passed.result.effectiveAssumedNodeIds).toEqual([TEN_INTRO_ID])
    expect(passed.quizResults).toHaveLength(1)
    expect(completedRequiredUnits(passed)).toBe(true)
    const retaken = applyDiagnosis(passed, { ...answers, rule_confidence: 'low' })
    expect(completedRequiredUnits(retaken)).toBe(false)
    expect(completedRequiredUnits(completeRouteNode(retaken, TEN_INTRO_ID))).toBe(true)
    const failure = recordQuizAttempt(applyDiagnosis(fresh(), answers), attempt(TEN_INTRO_ID, 1))
    expect(failure.result.nextNodeId).toBe(TEN_INTRO_ID)
    expect(failure.result.effectiveAssumedNodeIds).toEqual([])
  })

  it('opens two paths after chapter 2 and requires chapters 3 and 8 before 9', () => {
    const ready = (completedNodeIds: string[]) => tenLearningNodes.filter(node =>
      !completedNodeIds.includes(node.id) && !getUnmetPrerequisites(node.id,
        { completedNodeIds, effectiveAssumedNodeIds: [] }).length).map(node => node.id)
    const two = ['html-900', 'html-910']
    expect(ready(two)).toEqual(['html-940', 'html-980'])
    expect(ready([...two, 'html-940'])).toEqual(['html-980', 'css-911'])
    const eight = [...two, 'html-980', 'js-910', 'js-920']
    expect(ready(eight)).toEqual(['html-940'])
    expect(ready([...eight, 'html-940'])).toEqual(['css-911', 'js-930'])
    expect(ready([...eight, 'html-940', 'js-930'])).toEqual(['css-911', 'js-940'])
    const progress = startRouteNode(completed(...two), 'html-980')
    expect(progress.result.nextNodeId).toBe('html-980')
  })

  it.each(TEN_NODE_IDS)('uses three original questions and a 2/3 pass threshold in %s', id => {
    const quiz = resolveQuizByNodeId(id)!
    expect(quiz.quizId).toBe('quiz-' + id)
    expect(quiz.questionSetVersion).toBe('quiz-' + id + '/v1.0')
    const chapter = TEN_NODE_IDS.indexOf(id) + 1
    expect(quiz.questions.map(q => q.prompt)).toEqual(chapterQuestions[chapter].map(q => q.prompt))
    expect(quiz.questions.map(q => q.correctAnswer)).toEqual(chapterQuestions[chapter].map(q => q.answers[q.key]))
    expect(quiz.questions.map(q => q.questionId)).toEqual([id + '-q1', id + '-q2', id + '-q3'])
    expect(attempt(id, 1).passed).toBe(false)
    expect(attempt(id, 2).passed).toBe(true)
  })

  it('keeps P3 in the failed unit, sends P4 to the earlier unit, and clears both on retry', () => {
    const before = completed(...TEN_NODE_IDS.slice(0, 5))
    const failed = attempt('css-912', 0)
    const state = recordQuizAttempt(before, failed)
    expect(reasons(state, 'css-912')).toContain('QUIZ_FAILED')
    expect(reasons(state, 'css-911')).toContain('QUIZ_AUXILIARY_REVIEW')
    const passed = recordQuizAttempt(state, attempt('css-912', 2, [failed]))
    expect(reasons(passed, 'css-911')).toEqual([])
    expect(reasons(passed, 'css-912')).not.toContain('QUIZ_FAILED')
    const final = recordQuizAttempt(completed(...TEN_NODE_IDS.slice(0, 9)), attempt('js-940', 1))
    expect(reasons(final, 'js-940')).toContain('QUIZ_FAILED')
    expect(reasons(final, 'js-930')).toContain('QUIZ_AUXILIARY_REVIEW')
  })

  it.each(EXPERIMENT_PRACTICE_ERRORS)('maps P2 and P4 separately for $errorId', error => {
    const before = completed(...TEN_NODE_IDS)
    const state = recordPracticeErrorCheck(before, error.errorId, 'detected', now)
    const main = toTenNodeId(error.directNodeId)
    const auxiliary = error.auxiliaryNodeIds.map(toTenNodeId)
    expect(state.result.route.map(item => item.nodeId)).toEqual([main, ...auxiliary])
    expect(getPresentedRecommendations(state.result)[0].reasons
      .find(reason => reason.reasonCode === 'ERROR_REMEDIATION')?.message).toContain('この単元')
    expect(getPracticeErrorMappings([error.errorId], main)[0].nodeRefs.map(ref => ref.nodeId)).toEqual([main, ...auxiliary])
    expect(recordPracticeErrorCheck(state, error.errorId, 'indeterminate', later)).toBe(state)
    expect(recordPracticeErrorCheck(state, error.errorId, 'corrected', later).result.route).toHaveLength(0)
  })

  it('exposes P5 follow-up options only for unsatisfied units and supplies missing prerequisites', () => {
    for (const [source, target] of [['html-980', 'js-910'], ['css-911', 'css-912'], ['js-910', 'js-920'],
      ['js-920', 'js-930'], ['js-930', 'js-940']]) {
      expect(getReflectionOptions(source, [], []).map(option => option.nodeId)).toEqual([target])
      expect(getReflectionOptions(source, [target], [])).toEqual([])
      expect(getReflectionOptions(source, [], [target])).toEqual([])
    }
    const state = recordRouteReflection(completed('html-900', 'html-910', 'html-980', 'js-910', 'js-920'),
      'js-920', ['js-930'], now)
    expect(state.result.nextNodeId).toBe('html-940')
    expect(reasons(state, 'html-940')).toContain('PREREQUISITE')
    expect(reasons(state, 'js-930')).toContain('REFLECTION_FLAG')
  })

  it('retains distinct P5 reviews for already completed chapters and clears only the reviewed chapter', () => {
    for (const id of TEN_NODE_IDS) {
      const concepts = METACOGNITION_CONCEPTS[id].map(item => item.id)
      expect(getConceptReviewTargets(id, concepts)).toEqual([{ nodeId: id, conceptIds: concepts }])
    }
    const css = recordConceptReflection(completed(...TEN_NODE_IDS), 'css-912', ['flex-axes'], now)
    const both = recordConceptReflection(css, 'js-940', ['redraw'], later)
    expect(both.result.route.map(item => item.nodeId)).toEqual(['js-940', 'css-912'])
    const reviewed = completeRouteNode(startRouteNode(both, 'js-940'), 'js-940')
    expect(reviewed.result.route.map(item => item.nodeId)).toEqual(['css-912'])
    expect(recordConceptReflection(reviewed, 'css-912', ['none'], later).result.route).toEqual([])
  })
})

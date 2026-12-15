import { TEN_CATALOG_VERSION, TEN_NODE_IDS, isTenNodeId, type TenNodeId } from '../../domain/tenCurriculum'
import { currentErrorStates, currentQuizResults, timestampValue, validateCatalog } from '../../domain/routeGeneratorSupport'
import { chapters } from '../expanded/model'
import type { ExperimentPracticeErrorId } from '../practice/experimentErrorChecks'
import { tenQuestionSection } from '../quiz/tenQuizCatalog'
import type { RouteRuntimeState } from './routeRuntime'

// Reading IDs survive chapter splits and differ from the numbers printed in headings.
const conceptSections: Record<TenNodeId, Record<string, string>> = {
  'html-900': { 'html-structure': '1.2', 'css-appearance': '1.3', 'js-interaction': '1.4' },
  'html-910': { 'heading-paragraph': 'tags', 'head-body': '2.3', 'inner-first': '2.5' },
  'html-940': { 'ordered-list': 'list', 'unordered-list': '3.2', 'list-item': '3.2', 'class-name': 'class' },
  'html-980': { 'label-link': 'id', 'field-name': '4.3', 'submit-button': 'form' },
  'css-911': { selector: 'select', 'property-value': '5.3', 'declaration-separator': '5.3', 'box-model': 'width' },
  'css-912': { 'selector-match': '5.7', 'flex-gap': 'flex', 'flex-axes': 'axes', focus: '5.6' },
  'js-910': {
    'select-by-id': '6.3', 'current-value': '6.4', 'missing-element': '6.5',
    'value-type': 'types', branch: 'branch', repeat: 'repeat',
  },
  'js-920': {
    'event-kind': '7.2', callback: '7.3', 'default-action': '7.4',
    'return-value': 'function', 'object-property': 'object',
  },
  'js-930': { 'form-data': '8.2', 'validate-text': '8.3', 'append-text': '8.4' },
  'js-940': { 'array-index': 'array', 'push-pop': 'push', 'for-of': 'each', redraw: 'render' },
}

type ErrorReading = { direct: string; auxiliary?: string }
const errorSections: Partial<Record<string, ErrorReading>> = {
  E_EXP_CSS_DECLARATION_SEPARATOR: { direct: '5.3' },
  E_EXP_FORM_INPUT_NAME: { direct: '4.3' },
  E_EXP_JS_DOM_SELECTOR: { direct: '6.3', auxiliary: 'id' },
  E_EXP_JS_EVENT_BINDING: { direct: '7.2', auxiliary: 'form' },
  E_EXP_JS_PREVENT_DEFAULT: { direct: '7.4' },
  E_EXP_JS_FORMDATA_KEY: { direct: '8.2', auxiliary: '4.3' },
  E_EXP_JS_HTML_OUTPUT: { direct: '8.4', auxiliary: '3.4' },
} satisfies Record<ExperimentPracticeErrorId, ErrorReading>

// Only a reason in the current route can open a reading. The route displays
// reasons in a fixed order, which differs from their recommendation priority.
export function tenReviewSection(nodeId: string, state: RouteRuntimeState): string | undefined {
  if (!isTenNodeId(nodeId) || state.catalog.catalogVersion !== TEN_CATALOG_VERSION) return
  const reasons = state.result.route.find(item => item.nodeId === nodeId)?.reasons
  if (!reasons?.length) return
  const catalog = validateCatalog(state.catalog)
  if (!catalog) return

  const sections = chapters[TEN_NODE_IDS.indexOf(nodeId)].sections
  const candidates: { id: string; priority: number; time: number; count: number }[] = []
  function add(id: string | undefined, priority: number, time = 0, count = 0) {
    if (id && sections.some(section => section.id === id)) candidates.push({ id, priority, time, count })
  }

  const errors = currentErrorStates(state.errorHistory, new Set(), catalog).current
  const quizzes = currentQuizResults(state.quizResults, new Set(), catalog).current
  for (const { reasonCode, evidence } of reasons) {
    if (reasonCode === 'ERROR_REMEDIATION') {
      const error = errors.find(({ entry }) => entry.errorId === evidence.refId && !entry.resolved)
      const target = error?.mapping.nodeRefs.find(ref => ref.nodeId === nodeId)
      if (!error || !target) continue
      const direct = target.priority === 1
      const reading = errorSections[error.entry.errorId]
      if (!reading) continue
      add(direct ? reading.direct : reading.auxiliary, direct ? 2 : 4,
        timestampValue(error.entry.lastOccurredAt), error.entry.occurrenceCount)
    } else if (reasonCode === 'QUIZ_FAILED' || reasonCode === 'QUIZ_AUXILIARY_REVIEW') {
      const quiz = quizzes.find(result => result.quizId === evidence.refId && !result.passed)
      if (!quiz || !isTenNodeId(quiz.nodeId)) continue
      const direct = reasonCode === 'QUIZ_FAILED'
      if (direct !== (nodeId === quiz.nodeId)) continue
      const ids = direct ? quiz.incorrectQuestionIds : quiz.auxiliaryReview?.incorrectPrerequisites
        .filter(target => target.nodeId === nodeId).map(target => target.questionId)
      for (const questionId of ids ?? []) {
        add(tenQuestionSection(questionId, nodeId), direct ? 3 : 4, timestampValue(quiz.takenAt), quiz.attempt)
      }
    } else if (reasonCode === 'REFLECTION_FLAG' && evidence.reflectionConcepts?.sourceNodeId === nodeId) {
      for (const concept of evidence.reflectionConcepts.conceptIds) add(conceptSections[nodeId][concept], 5)
    }
  }
  // Stable sort keeps question and concept order within the same submission.
  return candidates.sort((a, b) => a.priority - b.priority || b.time - a.time || b.count - a.count)[0]?.id
}

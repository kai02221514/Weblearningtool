import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import { getMvpErrorMapping, type MvpErrorMapping } from '../../data/errorMappings'
import { isTenNodeId, toTenNodeId } from '../../domain/tenCurriculum'
import type { LearningNodeId } from '../../domain/mvpScope'

export const GOAL_ATTAINMENT = {
  achieved: '自力でできた',
  with_help: 'ヒントや例を見ながらできた',
  needs_practice: 'もう少し練習が必要',
} as const

export type GoalAttainment = keyof typeof GOAL_ATTAINMENT

export interface ReflectionAnswers {
  goalAttainment: GoalAttainment | null
  difficulty: string
  nextAction: string
}

export interface LearningReflection extends ReflectionAnswers {
  nodeId: LearningNodeId
  updatedAt: string
}

export interface PracticeReview {
  nodeId: LearningNodeId
  errorIds: readonly PracticeErrorId[]
}

export const PRACTICE_ERROR_IDS = [
  'E_HTML_MISSING_CLOSING_TAG',
  'E_HTML_INVALID_NESTING',
  'E_HTML_MISSING_REQUIRED_ATTR',
  'E_HTML_HEADING_STRUCTURE',
  'E_CSS_SYNTAX_MISSING_SEMICOLON',
  'E_HTML_CSS_ROLE_CONFUSION',
] as const

export type PracticeErrorId = typeof PRACTICE_ERROR_IDS[number] | typeof EXPERIMENT_PRACTICE_ERRORS[number]["errorId"]

export const SRK_LABELS = {
  skill: 'Skill（操作・記号の抜け）',
  rule: 'Rule（構文・記述規則）',
  knowledge: 'Knowledge（概念・意味づけ）',
}

export function isPracticeErrorId(value: unknown): value is PracticeErrorId {
  return PRACTICE_ERROR_IDS.some(id => id === value) || EXPERIMENT_PRACTICE_ERRORS.some(error => error.errorId === value)
}

export function isGoalAttainment(value: unknown): value is GoalAttainment {
  return Object.keys(GOAL_ATTAINMENT).some(key => key === value)
}

const roleConfusionMapping = {
  id: 'E_HTML_CSS_ROLE_CONFUSION',
  label: '見た目の指定をHTMLの属性に書いている',
  srk: 'knowledge',
  nodeRefs: [{ nodeId: 'css-000', priority: 1, reason: 'HTMLとCSSの役割の違い' }],
} satisfies Pick<MvpErrorMapping, 'id' | 'label' | 'srk' | 'nodeRefs'>

export function getPracticeErrorMapping(id: PracticeErrorId, sourceNodeId?: string) {
  const experimental = EXPERIMENT_PRACTICE_ERRORS.find(error => error.errorId === id)
  if (experimental) {
    const ten = sourceNodeId && isTenNodeId(sourceNodeId)
    return {
      id,
      label: experimental.message,
      srk: experimental.srk,
      nodeRefs: [
        { nodeId: ten ? toTenNodeId(experimental.directNodeId) : experimental.directNodeId, priority: 1 },
        ...experimental.auxiliaryNodeIds.map(nodeId => ({ nodeId: ten ? toTenNodeId(nodeId) : nodeId, priority: 2 })),
      ],
    }
  }
  return id === roleConfusionMapping.id ? roleConfusionMapping : getMvpErrorMapping(id)
}

export function getPracticeErrorMappings(errorIds: readonly PracticeErrorId[], sourceNodeId?: string) {
  const order = { knowledge: 0, rule: 1, skill: 2 }
  return [...new Set(errorIds)].flatMap(id => getPracticeErrorMapping(id, sourceNodeId) ?? [])
    .sort((a, b) => order[a.srk] - order[b.srk])
}

export function hasReflection(answers: ReflectionAnswers): boolean {
  return Boolean(answers.goalAttainment || answers.difficulty.trim() || answers.nextAction.trim())
}

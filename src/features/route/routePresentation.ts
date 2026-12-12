import { METACOGNITION_CONCEPTS } from '../learning/metacognition'
import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import type {
  RecommendationReason,
  RouteGenerationResult,
  RouteGenerationWarning,
} from '../../domain/routeGeneration'
import { getLearningNodes, type LearningNode } from '../../domain/mvpScope'
import { SUBMISSION_NESTING_ERROR_ID } from '../practice/submissionNesting'

export interface PresentedRecommendation {
  node: LearningNode
  order: number
  reasons: {
    reasonCode: RecommendationReason['reasonCode']
    message: string
    evidenceKind: RecommendationReason['evidence']['kind']
    evidenceRefId: string
  }[]
}

const reasonLabels: Record<RecommendationReason['reasonCode'], string> = {
  IN_PROGRESS: '学習中の単元を続ける候補です。',
  ERROR_REMEDIATION: '未解消のエラーに対応する復習候補です。',
  QUIZ_FAILED: '確認テストの不合格結果に基づく復習候補です。',
  QUIZ_AUXILIARY_REVIEW: '確認テストで誤答した問題に関連する前提単元です。',
  REFLECTION_FLAG: '振り返りで次に確認したい単元として選ばれました。',
  NEXT_UNLOCKED: '先に学ぶ必要がある単元を踏まえ、今すぐ始められます。',
  DIAGNOSIS_START: '初回診断の回答に合わせて、最初に学ぶ単元として選びました。',
  PREREQUISITE: '後続候補に必要な前提単元です。',
  REVIEW: '完了または習得仮定後に復習が必要になった候補です。',
}

const warningLabels: Record<'DIAGNOSIS_INCOMPLETE' | 'DIAGNOSIS_MISSING' | 'CATALOG_INVALID' | 'NON_MVP_OUTPUT', string> = {
  DIAGNOSIS_INCOMPLETE: '診断回答が不完全なため、HTMLの入口から案内しています。',
  DIAGNOSIS_MISSING: '診断が未回答のため、HTMLの入口から案内しています。',
  CATALOG_INVALID: '学習カタログを確認できないため、推薦を生成できませんでした。',
  NON_MVP_OUTPUT: 'MVP対象外の推薦が検出されたため、推薦を表示していません。',
}

const nodeById = new Map(getLearningNodes().map(node => [node.id, node]))

export function formatRecommendationReason(reason: RecommendationReason): string {
  const reflection = reason.evidence.reflectionConcepts
  if (reason.reasonCode === 'REFLECTION_FLAG' && reflection) {
    const labels = METACOGNITION_CONCEPTS[reflection.sourceNodeId]
      .filter(concept => reflection.conceptIds.includes(concept.id))
      .map(concept => `「${concept.label}」`)
    if (labels.length > 0) {
      const source = nodeById.get(reflection.sourceNodeId)
      const from = source ? `「${source.title}」の` : ''
      return `${from}振り返りで選んだ${labels.join('、')}を復習できます。`
    }
  }
  if (reason.reasonCode === 'ERROR_REMEDIATION' && reason.evidence.refId === SUBMISSION_NESTING_ERROR_ID) {
    return '入れ子の構造に誤りがありました。内側の要素から閉じる順序を復習しましょう。'
  }
  if (reason.reasonCode === 'ERROR_REMEDIATION') {
    const error = EXPERIMENT_PRACTICE_ERRORS.find(item => item.errorId === reason.evidence.refId)
    if (error) return error.message
  }
  if (reason.reasonCode === 'QUIZ_AUXILIARY_REVIEW') {
    const quizNode = nodeById.get(reason.evidence.refId.slice('quiz-'.length))
    if (quizNode) return `「${quizNode.title}」の確認テストで誤答した問題に関連する前提単元です。`
  }
  const target = reason.prerequisiteFor ? nodeById.get(reason.prerequisiteFor) : undefined
  const prerequisite = target ? ` 次に学ぶ単元: ${target.title}` : ''
  return `${reasonLabels[reason.reasonCode]}${prerequisite}`
}

export function formatRouteWarning(warning: RouteGenerationWarning): string {
  if (warning.startsWith('UNKNOWN_ID:')) {
    return `入力に含まれる不明なIDを除外しました: ${warning.slice('UNKNOWN_ID:'.length)}`
  }
  return warningLabels[warning]
}

export function getRouteStatusMessage(status: RouteGenerationResult['status']): string {
  switch (status) {
    case 'active':
      return '現在の入力に基づく推薦です。'
    case 'completed':
      return 'MVP対象の学習ノードはすべて完了しています。'
    case 'insufficient-input':
      return '診断・進捗入力がまだないため、安全側の入口から候補を生成しています。'
    case 'error':
      return '推薦の生成中にエラーが発生しました。'
  }
}

export function getPresentedRecommendations(
  result: RouteGenerationResult,
  includeNode?: (nodeId: string) => boolean,
): PresentedRecommendation[] {
  const route = includeNode
    ? result.route.filter(item => includeNode(item.nodeId))
    : result.route.slice(0, result.presentedCount)
  return route.flatMap(item => {
    const node = nodeById.get(item.nodeId)
    if (!node) return []

    const reasons = item.reasons.filter(reason => (
      !includeNode || (
        (!reason.prerequisiteFor || includeNode(reason.prerequisiteFor)) &&
        (reason.reasonCode !== 'QUIZ_AUXILIARY_REVIEW' || includeNode(reason.evidence.refId.slice('quiz-'.length)))
      )
    ))
    if (reasons.length === 0) return []

    return [{
      node,
      order: item.order,
      reasons: reasons.map(reason => ({
        reasonCode: reason.reasonCode,
        message: formatRecommendationReason(reason),
        evidenceKind: reason.evidence.kind,
        evidenceRefId: reason.evidence.refId,
      })),
    }]
  }).slice(0, result.presentedCount)
}

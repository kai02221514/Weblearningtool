import { toTenNodeId } from '../../domain/tenCurriculum'
import { METACOGNITION_CONCEPTS } from '../learning/metacognition'
import { EXPERIMENT_PRACTICE_ERRORS } from '../practice/experimentErrorChecks'
import type {
  RecommendationReason,
  RouteGenerationResult,
  RouteGenerationWarning,
  StartNodeRuleId,
} from '../../domain/routeGeneration'
import { getLearningNodes, type LearningNode } from '../../domain/mvpScope'
import { SUBMISSION_NESTING_ERROR_ID } from '../practice/submissionNesting'
import { CSS_MISSING_SEMICOLON_ERROR_ID } from '../practice/cssDeclarationCheck'

export interface PresentedRecommendation {
  node: LearningNode
  order: number
  reasons: {
    reasonCode: RecommendationReason['reasonCode']
    label: string
    message: string
    evidenceKind: RecommendationReason['evidence']['kind']
    evidenceRefId: string
  }[]
}

const reasonLabels: Record<RecommendationReason['reasonCode'], string> = {
  IN_PROGRESS: 'このセッションで学習中の単元です。',
  ERROR_REMEDIATION: '未解消のエラーに対応する復習候補です。',
  QUIZ_FAILED: '確認テストの不合格結果に基づく復習候補です。',
  QUIZ_AUXILIARY_REVIEW: '確認テストで誤答した問題に関連する前提単元です。',
  REFLECTION_FLAG: '振り返りで次に確認したい単元として選ばれました。',
  NEXT_UNLOCKED: '教材の学習順に沿った次の候補です。',
  DIAGNOSIS_START: '初回診断の回答に合わせて、最初に学ぶ単元として選びました。',
  PREREQUISITE: '後続候補に必要な前提単元です。',
  REVIEW: '完了または習得仮定後に復習が必要になった候補です。',
}

const reasonLabelsShort: Record<RecommendationReason['reasonCode'], string> = {
  IN_PROGRESS: '学習中',
  ERROR_REMEDIATION: '実践課題の誤り',
  QUIZ_FAILED: '確認テストの復習',
  QUIZ_AUXILIARY_REVIEW: '確認テストの前提',
  REFLECTION_FLAG: '振り返り',
  NEXT_UNLOCKED: '教材の学習順',
  DIAGNOSIS_START: '初回診断',
  PREREQUISITE: '次の単元の前提',
  REVIEW: '既習内容の復習',
}

const diagnosisReasons: Record<StartNodeRuleId, string> = {
  'DG-RULE-1': 'プログラミング未経験という回答をもとに、HTMLの基礎から案内します。',
  'DG-RULE-2': 'HTML・CSSのルールや役割についての回答をもとに、HTMLの基礎から案内します。',
  'DG-RULE-3': '経験とHTML・CSSの理解についての回答をもとに、HTML文書の基本から案内します。',
  'DG-RULE-4': '診断の回答をまだ確認できないため、HTMLの基礎から案内します。',
}

const warningLabels: Record<'DIAGNOSIS_INCOMPLETE' | 'DIAGNOSIS_MISSING' | 'CATALOG_INVALID' | 'NON_MVP_OUTPUT', string> = {
  DIAGNOSIS_INCOMPLETE: '診断回答が不完全なため、HTMLの入口から案内しています。',
  DIAGNOSIS_MISSING: '診断が未回答のため、HTMLの入口から案内しています。',
  CATALOG_INVALID: '学習カタログを確認できないため、推薦を生成できませんでした。',
  NON_MVP_OUTPUT: 'MVP対象外の推薦が検出されたため、推薦を表示していません。',
}

const nodeById = new Map(getLearningNodes().map(node => [node.id, node]))

export function formatRecommendationReason(reason: RecommendationReason, nodeId?: string): string {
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
  if (reason.reasonCode === 'DIAGNOSIS_START' && Object.hasOwn(diagnosisReasons, reason.evidence.refId)) {
    if (nodeId === 'html-810' || nodeId === 'html-910') {
      return 'プログラミング経験と規則の理解があり、三つの言語の役割も正しく選べたため、導入を省いてHTMLの書き方から始めます。'
    }
    if (nodeId === 'html-800' || nodeId === 'html-900') return 'まず、同じページでHTML・CSS・JavaScriptが何を担当するかを見てみましょう。'
    return diagnosisReasons[reason.evidence.refId as StartNodeRuleId]
  }
  if (reason.reasonCode === 'ERROR_REMEDIATION') {
    if (reason.evidence.refId === SUBMISSION_NESTING_ERROR_ID) {
      return nodeId === 'html-040'
        ? '実践課題で見つかった入れ子の誤りを踏まえ、リストの親子関係を見直します。'
        : '実践課題で終了タグの順序に誤りがありました。内側の要素から閉じる順序を見直します。'
    }
    if (reason.evidence.refId === CSS_MISSING_SEMICOLON_ERROR_ID) {
      return '実践課題でCSS宣言の区切りが抜けていたため、セミコロンの書き方を見直します。'
    }
    const error = EXPERIMENT_PRACTICE_ERRORS.find(item => item.errorId === reason.evidence.refId)
    if (error) {
      return nodeId === error.directNodeId || nodeId === toTenNodeId(error.directNodeId)
        ? `実践課題で「${error.label}」が見つかったため、この単元を見直します。`
        : `実践課題で見つかった「${error.label}」に関係する基礎を見直します。`
    }
  }
  if (reason.reasonCode === 'QUIZ_AUXILIARY_REVIEW') {
    const quizNode = nodeById.get(reason.evidence.refId.slice('quiz-'.length))
    if (quizNode) return `「${quizNode.title}」の確認テストで誤答した問題に関連する前提単元です。`
  }
  if (reason.reasonCode === 'NEXT_UNLOCKED') {
    const prerequisiteTitles = nodeById.get(reason.evidence.refId)?.prerequisites
      .flatMap(id => {
        const prerequisite = nodeById.get(id)
        return prerequisite ? [`「${prerequisite.title}」`] : []
      })
    if (prerequisiteTitles?.length) return `${prerequisiteTitles.join('と')}で学ぶ内容を土台にする単元です。`
  }
  const target = reason.prerequisiteFor ? nodeById.get(reason.prerequisiteFor) : undefined
  if (reason.reasonCode === 'PREREQUISITE' && target) {
    return `候補の「${target.title}」に進むために必要な単元です。`
  }
  return reasonLabels[reason.reasonCode]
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
        label: reasonLabelsShort[reason.reasonCode],
        message: formatRecommendationReason(reason, item.nodeId),
        evidenceKind: reason.evidence.kind,
        evidenceRefId: reason.evidence.refId,
      })),
    }]
  }).slice(0, result.presentedCount)
}

import { EXPERIMENT_INTRO_ID, type ExperimentNodeId } from './experimentCurriculum'
import type { LearningNode } from './mvpScope'

export const TEN_CURRICULUM = 'experiment-ten'
export const TEN_CATALOG_VERSION = 'experiment-ten/v1'
export const TEN_ERROR_DATA_VERSION = 'experiment-ten-errors/v1'

export const TEN_NODE_IDS = [
  'html-900', 'html-910', 'html-940', 'html-980', 'css-911',
  'css-912', 'js-910', 'js-920', 'js-930', 'js-940',
] as const
export type TenNodeId = typeof TEN_NODE_IDS[number]
export const TEN_INTRO_ID = TEN_NODE_IDS[0]
export function isIntroWithoutPractice(nodeId?: string) {
  return nodeId === TEN_INTRO_ID || nodeId === EXPERIMENT_INTRO_ID
}

export function tenPracticeKind(chapter: number) {
  return chapter === 1 ? 'none' : 'editor'
}

// These two units retain their original collection boundary across both formats.
export function isLocalPractice(nodeId: string) {
  return nodeId === 'css-912' || nodeId === 'js-940'
}

export const TEN_EDITOR_MATERIAL = 'experiment-lessons/ten-v2'

export function tenMaterialVersion(nodeId: TenNodeId) {
  return isLocalPractice(nodeId) ? TEN_EDITOR_MATERIAL : 'experiment-lessons/ten-v1'
}

const ids = new Set<string>(TEN_NODE_IDS)

export function isTenNodeId(id: string): id is TenNodeId {
  return ids.has(id)
}

// The original direct-edit exercises belong to these chapters. This is not
// a conversion of previous completions or of the split chapters' quiz results.
const practiceTargets: Record<ExperimentNodeId, TenNodeId> = {
  'html-800': 'html-900', 'html-810': 'html-910', 'html-840': 'html-940', 'html-880': 'html-980',
  'css-811': 'css-911', 'js-810': 'js-910', 'js-820': 'js-920', 'js-830': 'js-930',
}

export function toTenNodeId(id: ExperimentNodeId): TenNodeId {
  return practiceTargets[id]
}

const units: Record<TenNodeId, { title: string; summary: string; prerequisites: TenNodeId[] }> = {
  'html-900': {
    title: 'Webページが動く仕組み',
    summary: 'ボタンの文字、色、押した後の動きを、HTML・CSS・JavaScriptがどう分担するか確かめます。',
    prerequisites: [],
  },
  'html-910': {
    title: 'HTMLで文章を構成する',
    summary: 'ブラウザーのタブに出る題名とページの見出しを書き分け、段落を加えます。',
    prerequisites: ['html-900'],
  },
  'html-940': {
    title: '一覧を作って項目を分類する',
    summary: '箇条書きと番号付きの手順を使い分け、同じ種類の項目に共通の目印を付けます。',
    prerequisites: ['html-910'],
  },
  'html-980': {
    title: '入力フォームを作る',
    summary: 'ラベルと入力欄を結び付け、送信する値に名前を付けます。',
    prerequisites: ['html-910'],
  },
  'css-911': {
    title: 'CSSで見た目を整える',
    summary: '色を変えたい項目を選び、文字の周りの余白や枠線を含めた幅を求めます。',
    prerequisites: ['html-940'],
  },
  'css-912': {
    title: 'CSSでレイアウトを整える',
    summary: '指定が効かない原因を探し、Flexboxでボタンを並べる向きや間隔を調整します。',
    prerequisites: ['css-911'],
  },
  'js-910': {
    title: 'JavaScriptで表示を変える',
    summary: '入力した文字を読み取り、値の種類や条件、繰り返しの回数から表示を予想します。',
    prerequisites: ['html-980'],
  },
  'js-920': {
    title: 'ユーザーの操作に応じて処理する',
    summary: '操作に応じて関数を呼び出し、用事の名前を保ったまま完了状態を変えます。',
    prerequisites: ['js-910'],
  },
  'js-930': {
    title: '入力したデータを処理する',
    summary: 'フォームから用事を取り出し、前後の空白を除いて文字が残るときだけ一覧に加えます。',
    prerequisites: ['html-940', 'js-920'],
  },
  'js-940': {
    title: '複数のデータを管理して表示する',
    summary: '用事を配列で管理し、追加や取り消しのたびに重複のない一覧を作り直します。',
    prerequisites: ['js-930'],
  },
}

export const tenLearningNodes = TEN_NODE_IDS.map(id => ({
  id, ...units[id],
  type: id === TEN_INTRO_ID ? 'concept' : 'skill',
  tags: id === TEN_INTRO_ID ? ['HTML', 'CSS', 'JavaScript']
    : [id.startsWith('html-') ? 'HTML' : id.startsWith('css-') ? 'CSS' : 'JavaScript'],
})) satisfies readonly LearningNode[]

export const tenRouteCatalog = {
  catalogVersion: TEN_CATALOG_VERSION,
  nodes: tenLearningNodes.map(node => ({ nodeId: node.id, prerequisites: node.prerequisites })),
}

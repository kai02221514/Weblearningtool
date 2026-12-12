import type { LearningNode } from './mvpScope'

export const EXPERIMENT_CURRICULUM = 'experiment-v1'
export const EXPERIMENT_CATALOG_VERSION = 'experiment-todo/v1'
export const EXPERIMENT_ERROR_DATA_VERSION = 'experiment-errors/v1'

export const EXPERIMENT_NODES = [
  { id: 'html-800', title: 'HTMLで画面の骨組みを読む', summary: '見出し・段落・HTML/CSS/JavaScriptの役割を対応付ける。', prerequisites: [], type: 'concept', tags: ['HTML'] },
  { id: 'html-810', title: 'HTML文書の基本骨格', summary: 'headとbodyを使い、ページのタイトルと表示内容を分ける。', prerequisites: ['html-800'], type: 'skill', tags: ['HTML'] },
  { id: 'html-840', title: '一覧をリストで表す', summary: 'ulとliでタスクや投稿を並べる。', prerequisites: ['html-810'], type: 'skill', tags: ['HTML'] },
  { id: 'html-880', title: '入力フォームを作る', summary: 'label、input、name、送信ボタンを組み合わせる。', prerequisites: ['html-810'], type: 'skill', tags: ['HTML'] },
  { id: 'css-811', title: 'CSSで一覧を読みやすくする', summary: 'クラスを選び、色と余白を指定する。', prerequisites: ['html-840'], type: 'skill', tags: ['CSS'] },
  { id: 'js-810', title: 'JavaScriptで入力欄を参照する', summary: 'DOMから要素を見つけ、入力された文字を読む。', prerequisites: ['html-880'], type: 'skill', tags: ['JavaScript'] },
  { id: 'js-820', title: 'イベントとイベントリスナー', summary: '入力や送信をきっかけに関数を実行する。', prerequisites: ['js-810'], type: 'skill', tags: ['JavaScript'] },
  { id: 'js-830', title: 'フォームの入力を一覧に追加する', summary: 'FormDataで入力を取り出し、タスクや投稿として画面に表示する。', prerequisites: ['html-840', 'js-820'], type: 'skill', tags: ['JavaScript'] },
] as const

export type ExperimentNodeId = (typeof EXPERIMENT_NODES)[number]['id']
export const EXPERIMENT_NODE_IDS = EXPERIMENT_NODES.map(node => node.id)
const experimentIds = new Set<string>(EXPERIMENT_NODE_IDS)

export function isExperimentNodeId(id: string): id is ExperimentNodeId {
  return experimentIds.has(id)
}

export const experimentLearningNodes: readonly LearningNode[] = EXPERIMENT_NODES.map(node => ({
  ...node, prerequisites: [...node.prerequisites], tags: [...node.tags],
}))

export const experimentRouteCatalog = {
  catalogVersion: EXPERIMENT_CATALOG_VERSION,
  nodes: experimentLearningNodes.map(node => ({ nodeId: node.id, prerequisites: node.prerequisites })),
}

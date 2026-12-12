import type { LearningNode } from './mvpScope'

export const EXPERIMENT_CURRICULUM = 'experiment-v1'
export const EXPERIMENT_CATALOG_VERSION = 'experiment-todo/v2'
export const EXPERIMENT_ERROR_DATA_VERSION = 'experiment-errors/v1'

export const EXPERIMENT_NODES = [
  { id: 'html-800', title: 'HTML・CSS・JavaScriptの役割を知る', summary: 'やることリストの構造、見た目、操作に応じた動きを見比べる。', prerequisites: [], type: 'concept', tags: ['HTML', 'CSS', 'JavaScript'] },
  { id: 'html-810', title: 'HTMLで題名・見出し・段落を書く', summary: 'タブに出る題名と、ページに表示する見出し・段落を書き分ける。', prerequisites: ['html-800'], type: 'skill', tags: ['HTML'] },
  { id: 'html-840', title: '用事を一件ずつ一覧にする', summary: 'ulとliで用事を並べ、手順にはolを使う。', prerequisites: ['html-810'], type: 'skill', tags: ['HTML'] },
  { id: 'html-880', title: '入力欄とボタンでフォームを作る', summary: 'label、input、name、送信ボタンを組み合わせる。', prerequisites: ['html-810'], type: 'skill', tags: ['HTML'] },
  { id: 'css-811', title: 'CSSで一覧の色と余白を変える', summary: 'クラスを選び、色と余白を指定する。', prerequisites: ['html-840'], type: 'skill', tags: ['CSS'] },
  { id: 'js-810', title: 'JavaScriptで入力した文字を表示する', summary: 'DOMから要素を見つけ、入力された文字を読む。', prerequisites: ['html-880'], type: 'skill', tags: ['JavaScript'] },
  { id: 'js-820', title: '入力・クリック・送信に応じて処理を動かす', summary: '入力や送信をきっかけに関数を実行する。', prerequisites: ['js-810'], type: 'skill', tags: ['JavaScript'] },
  { id: 'js-830', title: '送信した用事を一覧に追加する', summary: 'FormDataで入力を取り出し、用事を一件ずつ一覧に加える。', prerequisites: ['html-840', 'js-820'], type: 'skill', tags: ['JavaScript'] },
] as const

export type ExperimentNodeId = (typeof EXPERIMENT_NODES)[number]['id']
export const EXPERIMENT_INTRO_ID = EXPERIMENT_NODES[0].id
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

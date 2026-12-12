import { MVP_NODE_IDS, type LearningNodeId } from '../../domain/mvpScope'

export const PILOT_MATERIAL_NODE_IDS = MVP_NODE_IDS

export type PilotMaterialNodeId = (typeof PILOT_MATERIAL_NODE_IDS)[number]

export interface LearningMaterialExample {
  kind: 'example'
  title: string
  html: string
  css?: string
  javascript?: string
  observe: string
}

export type LearningMaterialBlock =
  | LearningMaterialExample
  | {
      kind: 'paragraph'
      content: string
    }
  | {
      kind: 'code'
      language: 'html' | 'css' | 'javascript'
      content: string
    }
  | {
      kind: 'list'
      ordered: boolean
      items: readonly string[]
    }
  | {
      kind: 'table'
      headers: readonly string[]
      rows: readonly (readonly string[])[]
    }

export interface LearningMaterialSection {
  sectionId: string
  title: string
  blocks: readonly LearningMaterialBlock[]
  answer?: readonly LearningMaterialBlock[]
  troubleshooting?: { symptom: string; hint: string }
}

export const MATERIAL_REVIEW_STATUSES = [
  '研究者レビュー済み・予備試行前',
  '提出版草案・研究者内容レビュー待ち',
  '研究者内容レビュー済み',
  '実験教材案・研究者最終確認待ち',
] as const

export interface LearningMaterialDefinition {
  nodeId: LearningNodeId
  title: string
  reviewStatus: (typeof MATERIAL_REVIEW_STATUSES)[number]
  statusNote: string
  sourceDocumentPath: string
  sourceSection: string
  references?: readonly { label: string; url: string }[]
  sections: readonly LearningMaterialSection[]
}

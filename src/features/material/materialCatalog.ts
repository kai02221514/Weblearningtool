import { exampleExcerpt, exampleSources, resolveExample } from './exampleSources'
import { isLearningNodeId, MVP_NODE_IDS, type LearningNodeId } from '../../domain/mvpScope'
import {
  MATERIAL_REVIEW_STATUSES,
  type LearningMaterialBlock,
  type LearningMaterialDefinition,
  type LearningMaterialSection,
} from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isNonemptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(item => typeof item === 'string')
}

function isGuide(value: Record<string, unknown>) {
  const { exampleNumber, task, observe, focus } = value
  return (value.inputLine === undefined || hasText(value.inputLine)) && hasText(exampleNumber) && /^\d{2}$/.test(exampleNumber) && hasText(task) && hasText(observe)
    && (focus === undefined || (isRecord(focus)
      && (focus.language === 'html' || focus.language === 'css' || focus.language === 'javascript')
      && hasText(focus.from) && (focus.to === undefined || hasText(focus.to))))
}

function isBlock(value: unknown): value is LearningMaterialBlock {
  if (!isRecord(value)) return false

  switch (value.kind) {
    case 'exampleRef':
      return isGuide(value) && !('html' in value || 'css' in value || 'javascript' in value)
    case 'example':
      return isGuide(value) && hasText(value.title) && hasText(value.html)
        && (value.css === undefined || (hasText(value.css) && !/<\/style[\s/>]/i.test(value.css)))
        && (value.javascript === undefined || (hasText(value.javascript) && !/<\/script[\s/>]/i.test(value.javascript)))
    case 'comparison':
      return (value.language === 'css' || value.language === 'javascript')
        && hasText(value.task) && hasText(value.observe)
        && Array.isArray(value.cases) && value.cases.length === 2
        && value.cases.every(item => isRecord(item) && hasText(item.label) && hasText(item.html)
          && hasText(item.code) && !/<\/(style|script)[\s/>]/i.test(item.code)
          && (item.setup === undefined || (value.language === 'javascript'
            && hasText(item.setup) && !/<\/script[\s/>]/i.test(item.setup))))
    case 'paragraph':
      return hasText(value.content) && (value.summary === undefined || hasText(value.summary))
    case 'code':
      return (value.language === 'html' || value.language === 'css' || value.language === 'javascript') && hasText(value.content)
        && (value.previewLabel === undefined || (value.language === 'html' && hasText(value.previewLabel)))
    case 'list':
      return typeof value.ordered === 'boolean' && isNonemptyStringArray(value.items)
    case 'table': {
      const { headers, rows } = value
      return isNonemptyStringArray(headers) && Array.isArray(rows)
        && rows.every(row => isNonemptyStringArray(row) && row.length === headers.length)
    }
    default:
      return false
  }
}

function isBlockList(value: unknown): value is LearningMaterialBlock[] {
  return Array.isArray(value) && value.length > 0 && value.every(isBlock)
}

function isSection(value: unknown): value is LearningMaterialSection {
  return isRecord(value) && hasText(value.sectionId) && hasText(value.title)
    && isBlockList(value.blocks)
    && (value.answer === undefined || isBlockList(value.answer))
    && (value.troubleshooting === undefined || (isRecord(value.troubleshooting)
      && hasText(value.troubleshooting.symptom) && hasText(value.troubleshooting.hint)))
}

function isMaterial(value: unknown): value is LearningMaterialDefinition {
  if (!isRecord(value) || typeof value.nodeId !== 'string' || !isLearningNodeId(value.nodeId)) return false

  const { title, reviewStatus, statusNote, sourceDocumentPath, sourceSection, sections, references } = value
  return hasText(title) && MATERIAL_REVIEW_STATUSES.some(status => status === reviewStatus)
    && hasText(statusNote) && hasText(sourceDocumentPath) && hasText(sourceSection)
    && Array.isArray(sections) && sections.length > 0 && sections.every(isSection)
    && new Set(sections.map(section => section.sectionId)).size === sections.length
    && (references === undefined || (Array.isArray(references) && references.every(reference =>
      isRecord(reference) && hasText(reference.label) && typeof reference.url === 'string' && /^https:\/\//.test(reference.url),
    )))
}

export function createMaterialCatalog(data: unknown, nodeIds: readonly LearningNodeId[] = MVP_NODE_IDS): {
  version: string
  materials: readonly LearningMaterialDefinition[]
  byNodeId: ReadonlyMap<string, LearningMaterialDefinition>
} {
  if (!isRecord(data) || !hasText(data.version) || !Array.isArray(data.materials)) {
    throw new Error('Learning material data needs a version and a materials array.')
  }

  const { version, materials } = data
  const byNodeId = new Map<string, LearningMaterialDefinition>()
  for (const [index, material] of materials.entries()) {
    if (!isMaterial(material)) {
      const label = isRecord(material) && hasText(material.nodeId) ? material.nodeId : index + 1
      throw new Error(`Invalid learning material in ${version}: ${label}`)
    }
    if (!nodeIds.includes(material.nodeId)) {
      throw new Error(`Invalid learning material in ${version}: ${material.nodeId}`)
    }
    if (byNodeId.has(material.nodeId)) {
      throw new Error(`Duplicate learning material in ${version}: ${material.nodeId}`)
    }
    const sources = exampleSources(material)
    for (const section of material.sections) {
      for (const block of [...section.blocks, ...(section.answer ?? [])]) {
        if (block.kind !== 'example' && block.kind !== 'exampleRef') continue
        const example = block.kind === 'exampleRef' ? resolveExample(sources, block) : block
        if (example.inputLine) exampleExcerpt(example, { language: 'html', from: example.inputLine })
        if (example.focus) exampleExcerpt(example, example.focus)
      }
    }
    byNodeId.set(material.nodeId, material)
  }

  return {
    version,
    materials: nodeIds.map(nodeId => {
      const material = byNodeId.get(nodeId)
      if (!material) throw new Error(`Missing learning material in ${version}: ${nodeId}`)
      return material
    }),
    byNodeId,
  }
}

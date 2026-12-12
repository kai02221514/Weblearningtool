import experimentMaterialData from '../../data/materials/experiment-v1.json'
import { EXPERIMENT_NODE_IDS } from '../../domain/experimentCurriculum'
import activeMaterialData from '../../data/materials/active.json'
import { createMaterialCatalog } from './materialCatalog'
import type { LearningMaterialDefinition } from './types'

const activeCatalog = createMaterialCatalog(activeMaterialData)

export const PILOT_MATERIAL_VERSION = activeCatalog.version
export const PILOT_MATERIAL_CATALOG = activeCatalog.materials

export function getPilotLearningMaterials(): readonly LearningMaterialDefinition[] {
  return PILOT_MATERIAL_CATALOG
}

export function resolvePilotLearningMaterial(
  nodeId: string,
): LearningMaterialDefinition | null {
  return activeCatalog.byNodeId.get(nodeId) ?? null
}

const experimentCatalog = createMaterialCatalog(experimentMaterialData, EXPERIMENT_NODE_IDS)
export const EXPERIMENT_MATERIAL_VERSION = experimentCatalog.version

export function resolveLearningMaterialWithVersion(nodeId: string): {
  material: LearningMaterialDefinition
  version: string
} | null {
  const catalog = experimentCatalog.byNodeId.has(nodeId) ? experimentCatalog : activeCatalog
  const material = catalog.byNodeId.get(nodeId)
  return material ? { material, version: catalog.version } : null
}

export function resolveLearningMaterial(nodeId: string): LearningMaterialDefinition | null {
  return resolveLearningMaterialWithVersion(nodeId)?.material ?? null
}

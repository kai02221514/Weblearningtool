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

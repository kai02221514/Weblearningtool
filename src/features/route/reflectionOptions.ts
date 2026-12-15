import { getLearningNodes, type LearningNodeId } from '../../domain/mvpScope'

export const MAX_REFLECTION_SELECTIONS = 2

const reflectionTargets: Readonly<Partial<Record<string, readonly LearningNodeId[]>>> = {
  'html-020': ['html-021'],
  'html-021': ['html-040'],
  'html-880': ['js-810'],
  'js-810': ['js-820'],
  'js-820': ['js-830'],
  'css-010': ['css-011'],
  'html-980': ['js-910'],
  'css-911': ['css-912'],
  'js-910': ['js-920'],
  'js-920': ['js-930'],
  'js-930': ['js-940'],
}

export function getReflectionOptions(
  sourceNodeId: string,
  completedNodeIds: readonly string[],
  assumedNodeIds: readonly string[],
) {
  if (!Object.hasOwn(reflectionTargets, sourceNodeId)) return []
  const targets = reflectionTargets[sourceNodeId] ?? []
  return getLearningNodes()
    .filter(node => targets.some(id => id === node.id)
      && !completedNodeIds.includes(node.id) && !assumedNodeIds.includes(node.id))
    .map(node => ({ nodeId: node.id, label: node.title }))
}

import { getLearningNodes, type MvpNodeId } from '../../domain/mvpScope'
import type { RouteProgressState } from './routeRuntime'

export const SUBMISSION_NODE_IDS = [
  'html-000', 'html-010', 'html-020', 'html-021',
] as const satisfies readonly MvpNodeId[]

const submissionNodes = new Set<string>(SUBMISSION_NODE_IDS)
const learningNodesById = new Map<string, ReturnType<typeof getLearningNodes>[number]>(
  getLearningNodes().map(node => [node.id, node]),
)

export function isSubmissionNode(nodeId: string): boolean {
  return submissionNodes.has(nodeId)
}

export function getUnmetPrerequisites(
  nodeId: string,
  progress: Pick<RouteProgressState, 'completedNodeIds' | 'assumedNodeIds'>,
): string[] {
  return (learningNodesById.get(nodeId)?.prerequisites ?? []).filter(id => (
    !progress.completedNodeIds.includes(id) && !progress.assumedNodeIds.includes(id)
  ))
}

export function canStartSubmissionNode(
  nodeId: string,
  progress: Pick<RouteProgressState, 'completedNodeIds' | 'assumedNodeIds'>,
): boolean {
  return isSubmissionNode(nodeId) && getUnmetPrerequisites(nodeId, progress).length === 0
}

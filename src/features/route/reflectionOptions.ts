export const MAX_REFLECTION_SELECTIONS = 2

interface ReflectionOption {
  nodeId: string
  label: string
}

const reflectionOptions: Readonly<Partial<Record<string, readonly ReflectionOption[]>>> = {
  'html-020': [{ nodeId: 'html-021', label: '入れ子の閉じ順' }],
  'html-021': [{ nodeId: 'html-040', label: 'リストの入れ子' }],
  'css-010': [{ nodeId: 'css-011', label: 'CSS宣言の書き方' }],
}

export function getReflectionOptions(
  sourceNodeId: string,
  completedNodeIds: readonly string[],
  assumedNodeIds: readonly string[],
): readonly ReflectionOption[] {
  if (!Object.hasOwn(reflectionOptions, sourceNodeId)) return []
  return (reflectionOptions[sourceNodeId] ?? []).filter(({ nodeId }) =>
    !completedNodeIds.includes(nodeId) && !assumedNodeIds.includes(nodeId),
  )
}

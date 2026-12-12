export const MAX_REFLECTION_SELECTIONS = 2

interface ReflectionOption {
  nodeId: string
  label: string
}

const reflectionOptions: Readonly<Partial<Record<string, readonly ReflectionOption[]>>> = {
  'html-020': [{ nodeId: 'html-021', label: '入れ子の閉じ順' }],
  'html-021': [{ nodeId: 'html-040', label: 'リストの入れ子' }],
  'html-880': [{ nodeId: 'js-810', label: '入力欄をJavaScriptから見つける' }],
  'js-810': [{ nodeId: 'js-820', label: '操作に応じて入力を読み取る' }],
  'js-820': [{ nodeId: 'js-830', label: '読み取った入力を一覧に表示する' }],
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

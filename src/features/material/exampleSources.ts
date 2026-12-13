import type { ExampleFocus, LearningExampleReference, LearningMaterialDefinition, LearningMaterialExample } from './types'

export function exampleSources(material: LearningMaterialDefinition) {
  const sources = new Map<string, LearningMaterialExample>()
  for (const section of material.sections) {
    for (const block of section.blocks) {
      if (block.kind !== 'example') continue
      if (sources.has(block.exampleNumber)) throw new Error('Duplicate example in ' + material.nodeId + ': ' + block.exampleNumber)
      sources.set(block.exampleNumber, block)
    }
  }
  return sources
}

export function resolveExample(sources: ReadonlyMap<string, LearningMaterialExample>, block: LearningExampleReference) {
  const source = sources.get(block.exampleNumber)
  if (!source) throw new Error('Unknown example: ' + block.exampleNumber)
  return { ...source, task: block.task, observe: block.observe, focus: block.focus, inputLine: block.inputLine }
}

// Use source anchors instead of copied code or fragile absolute line numbers.
// An edit that invalidates the lesson should fail validation, not show unrelated lines.
export function exampleExcerpt(example: LearningMaterialExample, focus: ExampleFocus) {
  const source = example[focus.language] ?? ''
  function lineOf(anchor: string, end = false) {
    const index = source.indexOf(anchor)
    if (index < 0 || index !== source.lastIndexOf(anchor)) {
      throw new Error('Missing or ambiguous source line for ' + example.title + ': ' + anchor)
    }
    const position = end ? index + anchor.length : index
    return source.slice(0, position).split('\n').length
  }
  const first = lineOf(focus.from)
  const last = lineOf(focus.to ?? focus.from, true)
  if (last < first) throw new Error('Reversed source range for ' + example.title)
  return { code: source.split('\n').slice(first - 1, last).join('\n'), first, last }
}

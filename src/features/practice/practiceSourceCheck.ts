import type { ExperimentNodeId } from '../../domain/experimentCurriculum'
import { checkCssSyntax, type CssSyntaxDiagnostic } from './cssSyntaxCheck'
import { inspectPracticeHtml } from './htmlStructureCheck'
import { checkJavaScriptSyntax } from './javascriptSyntaxCheck'

export type PracticeSourceLanguage = 'HTML' | 'CSS' | 'JavaScript'

export interface PracticeSourceDiagnostic {
  cssKind?: CssSyntaxDiagnostic['kind']
  language: PracticeSourceLanguage
  message: string
  offset: number
  line: number
  column: number
  relatedNodeId?: ExperimentNodeId
  blocksCompletion: boolean
}

const listTags = new Set(['ol', 'ul', 'li'])
const formTags = new Set(['form', 'label', 'input', 'button', 'select', 'textarea'])

function htmlReviewNode(tag: string): ExperimentNodeId {
  if (listTags.has(tag)) return 'html-840'
  if (formTags.has(tag)) return 'html-880'
  return 'html-810'
}

function positionInSource(source: string, offset: number) {
  const lines = source.slice(0, offset).split(/\r\n|\n|\r/)
  return { offset, line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 }
}

export function checkPracticeSource(source: string): readonly PracticeSourceDiagnostic[] {
  const { diagnostics, embedded, ids } = inspectPracticeHtml(source)
  const results: PracticeSourceDiagnostic[] = diagnostics.map(diagnostic => ({
    ...diagnostic,
    language: 'HTML',
    relatedNodeId: htmlReviewNode(diagnostic.expectedTag ?? diagnostic.tag),
    blocksCompletion: true,
  }))

  for (const block of embedded) {
    if (results.length >= 30) break
    if (block.language === 'css') {
      for (const issue of checkCssSyntax(block.source)) {
        results.push({
          ...positionInSource(source, block.offset + issue.offset),
          language: 'CSS',
          cssKind: issue.kind,
          message: issue.message,
          relatedNodeId: 'css-811',
          blocksCompletion: true,
        })
      }
    } else {
      for (const issue of checkJavaScriptSyntax(block.source, { module: block.module, ids })) {
        results.push({
          ...positionInSource(source, block.offset + issue.offset),
          language: 'JavaScript',
          message: issue.message,
          relatedNodeId: issue.kind === 'missing-dom-target' ? 'js-810' : undefined,
          blocksCompletion: issue.kind !== 'missing-dom-target',
        })
      }
    }
  }
  return results.sort((a, b) => a.offset - b.offset).slice(0, 30)
}

import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { getMvpLearningNodes, MVP_NODE_IDS } from '../../domain/mvpScope'
import { PILOT_PRACTICE_NODE_IDS } from '../practice/types'
import { PILOT_QUIZ_NODE_IDS } from '../quiz/quizCatalog'
import { createMaterialCatalog } from './materialCatalog'
import {
  getPilotLearningMaterials,
  PILOT_MATERIAL_VERSION,
  resolvePilotLearningMaterial,
} from './pilotMaterials'
import {
  PILOT_MATERIAL_NODE_IDS,
  type LearningMaterialDefinition,
  type PilotMaterialNodeId,
} from './types'

interface DisplayToken {
  kind: 'text' | 'code'
  value: string
}

const expectedSectionTitlesByNodeId = {
  'html-022': ["属性名と属性値","同じページ内へのリンク"],
  'html-031': ["見出しは情報の階層を表す","見た目を変えるとき"],
  'html-040': ["順序付きと順序なしのリスト","項目をリストの中に入れる"],
  'css-000': ["HTMLの構造とCSSによる見た目","同じHTMLに別の見た目を付ける"],
  'css-010': ["外部・内部・インラインの違い","ファイルの場所を確かめる"],
  'css-020': ["要素・class・idで対象を選ぶ","意図した要素に届くか確かめる"],
  'css-060': ["内容・内側の余白・枠・外側の余白","余白の位置を見比べる"],
  'html-000': ['構造・見た目・動き', '書いた構造をプレビューで確かめる'],
  'html-010': [
    '3.1 最小のHTML文書',
    '3.2 <!DOCTYPE html> の役割',
    '3.3 html要素の役割',
    '3.4 head要素の役割',
    '3.5 body要素の役割',
    '3.6 よくある間違い',
  ],
  'html-020': ['開始タグ・内容・終了タグ', '内容と終了タグを持たない要素'],
  'html-021': [
    '4. html-021: 入れ子構造',
    '4.1 要素の中に要素を入れる（入れ子）',
    '4.2 閉じる順序の規則',
    '4.3 交差した入れ子は誤り',
    '4.4 インデントで構造を見やすくする',
    '4.5 よくある間違い',
  ],
  'css-011': [
    '5. css-011: CSS基本構文',
    '5.1 CSSルールセットの基本形',
    '5.2 複数の宣言を書く',
    '5.3 記号の書き間違いに注意',
    '5.4 色の指定（この単元で扱う最小範囲）',
    '5.5 この単元で使うプロパティ',
    '5.6 よくある間違い',
  ],
} as const

const sourceSectionHeadingByNodeId = {
  'html-022': '## MVP html-022: 属性',
  'html-031': '## MVP html-031: 見出し階層',
  'html-040': '## MVP html-040: リスト',
  'css-000': '## MVP css-000: CSSとは何か',
  'css-010': '## MVP css-010: CSSの適用方法',
  'css-020': '## MVP css-020: 基本セレクタ',
  'css-060': '## MVP css-060: ボックスモデル',
  'html-000': '## 提出版 html-000: HTMLとは何か',
  'html-010': '## 3. html-010: HTML基本骨格',
  'html-020': '## 提出版 html-020: 要素とタグ',
  'html-021': '## 4. html-021: 入れ子構造',
  'css-011': '## 5. css-011: CSS基本構文',
} as const

const sourceDocument = readFileSync(
  new URL('../../../docs/content/pilot-material-draft.md', import.meta.url),
  'utf8',
)

function normalizeDisplayText(value: string): string {
  return value
    .replaceAll('`', '')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeSourceLineEndings(value: string): string {
  return value.replace(/\r\n?/g, '\n')
}

function textToken(value: string): DisplayToken {
  return { kind: 'text', value: normalizeDisplayText(value) }
}

function codeToken(value: string): DisplayToken {
  return { kind: 'code', value }
}

function getSourceSection(
  normalizedSourceDocument: string,
  nodeId: (typeof PILOT_MATERIAL_NODE_IDS)[number],
): string {
  const startHeading = sourceSectionHeadingByNodeId[nodeId]
  const start = normalizedSourceDocument.indexOf(startHeading)
  if (start < 0) throw new Error(`Missing source heading: ${startHeading}`)

  const nextSection = normalizedSourceDocument.indexOf(
    '\n## ',
    start + startHeading.length,
  )
  return normalizedSourceDocument.slice(start, nextSection < 0 ? undefined : nextSection)
}

function requirePilotNodeId(nodeId: string): PilotMaterialNodeId {
  const knownId = PILOT_MATERIAL_NODE_IDS.find(id => id === nodeId)
  if (!knownId) throw new Error(`Unknown pilot material: ${nodeId}`)
  return knownId
}

function getSourceDisplayTokens(
  source: string,
  nodeId: (typeof PILOT_MATERIAL_NODE_IDS)[number],
): DisplayToken[] {
  const normalizedSourceDocument = normalizeSourceLineEndings(source)
  const tokens: DisplayToken[] = []
  let paragraphLines: string[] = []
  let codeLines: string[] | null = null

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return
    tokens.push(textToken(paragraphLines.join(' ')))
    paragraphLines = []
  }

  for (const line of getSourceSection(normalizedSourceDocument, nodeId).split('\n')) {
    if (line.startsWith('```')) {
      flushParagraph()
      if (codeLines === null) {
        codeLines = []
      } else {
        tokens.push(codeToken(codeLines.join('\n')))
        codeLines = null
      }
      continue
    }

    if (codeLines !== null) {
      codeLines.push(line)
      continue
    }

    const heading = line.match(/^#{2,3}\s+(.+)$/)
    if (heading) {
      flushParagraph()
      tokens.push(textToken(heading[1]))
      continue
    }

    const listItem = line.match(/^\s*(?:[-*]|\d+\.)\s+(.+)$/)
    if (listItem) {
      flushParagraph()
      tokens.push(textToken(listItem[1]))
      continue
    }

    if (/^\|(?:\s*:?-+:?\s*\|)+$/.test(line)) {
      flushParagraph()
      continue
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      flushParagraph()
      tokens.push(
        ...line
          .slice(1, -1)
          .split('|')
          .map(textToken),
      )
      continue
    }

    if (line.trim() === '') {
      flushParagraph()
      continue
    }

    paragraphLines.push(line)
  }

  flushParagraph()

  const material = resolvePilotLearningMaterial(nodeId)
  if (!material) throw new Error(`Missing pilot material: ${nodeId}`)

  return tokens[0]?.kind === 'text'
    && tokens[0].value === normalizeDisplayText(material.sections[0].title)
    ? tokens
    : tokens.slice(1)
}

function getMaterialDisplayTokens(material: LearningMaterialDefinition): DisplayToken[] {
  return material.sections.flatMap(section => [
    textToken(section.title),
    ...section.blocks.flatMap(block => {
      if (block.kind === 'comparison') return [textToken(block.task), textToken(block.observe), ...block.cases.map(item => codeToken(item.code))]
      if (block.kind === 'paragraph') return [textToken(block.content)]
      if (block.kind === 'code') return [codeToken(block.content)]
      if (block.kind === 'exampleRef') return [textToken(block.task), textToken(block.observe)]
      if (block.kind === 'example') {
        const sources = [block.html, block.css, block.javascript].filter((source): source is string => source !== undefined)
        return [textToken(block.title), ...sources.map(codeToken), textToken(block.observe)]
      }
      if (block.kind === 'list') return block.items.map(textToken)
      return [...block.headers, ...block.rows.flat()].map(textToken)
    }),
  ])
}

function removeFirstTokenSequence(
  tokens: DisplayToken[],
  deleted: DisplayToken[],
): DisplayToken[] {
  const start = tokens.findIndex((_, index) => (
    deleted.every((token, offset) => (
      tokens[index + offset]?.kind === token.kind
      && tokens[index + offset]?.value === token.value
    ))
  ))
  if (start < 0) {
    throw new Error(`Missing deletion fixture: ${deleted.map(token => token.value).join(' / ')}`)
  }
  return [...tokens.slice(0, start), ...tokens.slice(start + deleted.length)]
}

function changeFirstCodeIndentation(
  material: LearningMaterialDefinition,
): LearningMaterialDefinition {
  let changed = false
  const sections = material.sections.map(section => ({
    ...section,
    blocks: section.blocks.map(block => {
      if (changed || block.kind !== 'code') return block

      const content = block.content.replace('\n  ', '\n')
      if (content === block.content) {
        throw new Error(`Missing indented code fixture: ${material.nodeId}`)
      }
      changed = true
      return { ...block, content }
    }),
  }))

  return { ...material, sections }
}

function getMaterialText(nodeId: (typeof PILOT_MATERIAL_NODE_IDS)[number]): string {
  const material = resolvePilotLearningMaterial(nodeId)
  if (!material) throw new Error(`Missing pilot material: ${nodeId}`)

  return material.sections
    .flatMap(section => [
      section.title,
      ...section.blocks.flatMap(block => {
        if (block.kind === 'paragraph' || block.kind === 'code') return [block.content]
        if (block.kind === 'comparison') return [block.task, block.observe, ...block.cases.map(item => item.code)]
        if (block.kind === 'exampleRef') return [block.task, block.observe]
        if (block.kind === 'example') return [block.title, block.html, block.css ?? '', block.javascript ?? '', block.observe]
        if (block.kind === 'list') return [...block.items]
        return [...block.headers, ...block.rows.flat()]
      }),
    ])
    .join('\n')
}

describe('pilot learning material catalog', () => {
  it('uses the same canonical pilot node ids as quiz and practice', () => {
    expect(PILOT_MATERIAL_NODE_IDS).toEqual(MVP_NODE_IDS)
    expect(PILOT_MATERIAL_NODE_IDS).toEqual(PILOT_QUIZ_NODE_IDS)
    expect(PILOT_MATERIAL_NODE_IDS).toEqual(PILOT_PRACTICE_NODE_IDS)
    expect(getPilotLearningMaterials().map(material => material.nodeId)).toEqual([...MVP_NODE_IDS])

    const mvpNodeIds = new Set(MVP_NODE_IDS)
    const catalogNodeIds = new Set(getMvpLearningNodes().map(node => node.id))
    for (const nodeId of PILOT_MATERIAL_NODE_IDS) {
      expect(mvpNodeIds.has(nodeId)).toBe(true)
      expect(catalogNodeIds.has(nodeId)).toBe(true)
    }
  })

  it('validates and selects replacement content under the same node IDs', () => {
    const [first, ...rest] = getPilotLearningMaterials()
    const replacement = {
      ...first,
      sections: [{
        sectionId: 'new-edition',
        title: '新版の見出し',
        blocks: [{ kind: 'paragraph', content: '新版の本文' }],
      }],
    }
    const catalog = createMaterialCatalog({
      version: 'replacement/v2',
      materials: [...rest, replacement],
    })

    expect(catalog.version).toBe('replacement/v2')
    expect(catalog.byNodeId.get(first.nodeId)).toEqual(replacement)
    expect(catalog.materials.map(material => material.nodeId)).toEqual([...MVP_NODE_IDS])
  })

  it('rejects missing, duplicate, and unusable lessons', () => {
    const materials = getPilotLearningMaterials()
    const [first, ...rest] = materials
    const withMaterials = (entries: unknown[]) => createMaterialCatalog({ version: 'invalid/v1', materials: entries })

    expect(() => withMaterials(rest)).toThrow('Missing learning material')
    expect(() => withMaterials([...materials, first])).toThrow('Duplicate learning material')
    expect(() => withMaterials([{ ...first, sections: [{ ...first.sections[0], blocks: [] }] }, ...rest]))
      .toThrow('Invalid learning material')
  })

  // The reviewed source below describes the original material edition.
  const testOriginalEdition = it.runIf(PILOT_MATERIAL_VERSION === 'mvp-lessons/v1')

  testOriginalEdition('keeps source references and section order aligned with the reviewed draft', () => {
    const materials = getPilotLearningMaterials()

    expect(materials.map(material => material.nodeId)).toEqual([...PILOT_MATERIAL_NODE_IDS])
    for (const material of materials) {
      const reviewedSubmission = material.nodeId === 'html-000' || material.nodeId === 'html-020'
      const existingPilot = ['html-010', 'html-021', 'css-011'].includes(material.nodeId)
      expect(material.reviewStatus).toBe(
        reviewedSubmission ? '研究者内容レビュー済み'
          : existingPilot ? '研究者レビュー済み・予備試行前' : '提出版草案・研究者内容レビュー待ち',
      )
      expect(material.sourceDocumentPath).toBe('docs/content/pilot-material-draft.md')
      expect(material.sourceSection).toContain(material.nodeId)
      expect(material.sections.map(section => section.title)).toEqual(
        expectedSectionTitlesByNodeId[material.nodeId],
      )
      expect(new Set(material.sections.map(section => section.sectionId)).size).toBe(
        material.sections.length,
      )
      expect(material.sections.every(section => section.blocks.length > 0)).toBe(true)
    }
  })

  testOriginalEdition('matches every displayed value to the corresponding reviewed source section in order', () => {
    for (const material of getPilotLearningMaterials()) {
      expect(getMaterialDisplayTokens(material)).toEqual(
        getSourceDisplayTokens(sourceDocument, requirePilotNodeId(material.nodeId)),
      )
    }
  })

  testOriginalEdition('produces identical display tokens from LF and CRLF source documents', () => {
    const lfSourceDocument = normalizeSourceLineEndings(sourceDocument)
    const crlfSourceDocument = lfSourceDocument.replaceAll('\n', '\r\n')

    for (const nodeId of PILOT_MATERIAL_NODE_IDS) {
      expect(getSourceDisplayTokens(crlfSourceDocument, nodeId)).toEqual(
        getSourceDisplayTokens(lfSourceDocument, nodeId),
      )
    }
  })

  testOriginalEdition('detects code indentation changes that alter the reviewed source', () => {
    const material = resolvePilotLearningMaterial('html-010')
    if (!material) throw new Error('Missing pilot material: html-010')

    expect(getMaterialDisplayTokens(changeFirstCodeIndentation(material))).not.toEqual(
      getSourceDisplayTokens(sourceDocument, requirePilotNodeId(material.nodeId)),
    )
  })

  testOriginalEdition('detects deleted paragraphs, list items, code blocks, and table rows', () => {
    const deletionCases = [
      {
        nodeId: 'html-010' as const,
        deleted: [
          textToken('Webページの元になるHTMLファイルには、共通の骨格がある。次のコードは、この単元で覚える最小のHTML文書である。'),
        ],
      },
      {
        nodeId: 'html-010' as const,
        deleted: [textToken('最初の行に <!DOCTYPE html> を書く。')],
      },
      {
        nodeId: 'html-021' as const,
        deleted: [codeToken('<p><strong>重要</strong>なお知らせです。</p>')],
      },
      {
        nodeId: 'css-011' as const,
        deleted: [
          textToken('セレクタ'),
          textToken('p'),
          textToken('どのHTML要素に適用するかを指定する'),
        ],
      },
    ]

    for (const { nodeId, deleted } of deletionCases) {
      const sourceTokens = getSourceDisplayTokens(sourceDocument, nodeId)
      const material = resolvePilotLearningMaterial(nodeId)
      if (!material) throw new Error(`Missing pilot material: ${nodeId}`)
      const materialTokens = getMaterialDisplayTokens(material)
      expect(removeFirstTokenSequence(materialTokens, deleted)).not.toEqual(
        sourceTokens,
      )
    }
  })

  testOriginalEdition('preserves reviewed node-specific examples without mixing materials', () => {
    const html010 = getMaterialText('html-010')
    const html021 = getMaterialText('html-021')
    const css011 = getMaterialText('css-011')

    expect(html010).toContain('<!DOCTYPE html>')
    expect(html010).toContain('<title>ページのタイトル</title>')
    expect(html010).not.toContain('<p><strong>重要</strong>なお知らせです。</p>')
    expect(html010).not.toContain('font-size: 20px;')

    expect(html021).toContain('<p><strong>重要</strong>なお知らせです。</p>')
    expect(html021).toContain('<p><strong>重要</p></strong>')
    expect(html021).not.toContain('<title>ページのタイトル</title>')
    expect(html021).not.toContain('font-size: 20px;')

    expect(css011).toContain('「プロパティ: 値;」のひとまとまりを宣言と呼ぶ。')
    expect(css011).toContain('font-size: 20px;')
    expect(css011).not.toContain('<title>ページのタイトル</title>')
    expect(css011).not.toContain('<p><strong>重要</strong>なお知らせです。</p>')
  })

  it('returns no fallback material for unsupported nodes', () => {
    expect(resolvePilotLearningMaterial('html-022')?.nodeId).toBe('html-022')
    expect(resolvePilotLearningMaterial('css-010')?.nodeId).toBe('css-010')
    expect(resolvePilotLearningMaterial('unknown-node')).toBeNull()
  })
})

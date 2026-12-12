import { parse, type ChildNode, type CssSyntaxError } from 'postcss'

export const CSS_SYNTAX_MAX_LENGTH = 50_000
const MAX_DIAGNOSTICS = 20

type CssSyntaxKind = 'unclosed-block' | 'unexpected-closing-brace' | 'unclosed-bracket'
  | 'unclosed-comment' | 'unclosed-string' | 'missing-colon' | 'missing-semicolon'
  | 'extra-colon' | 'empty-value' | 'invalid-at-rule' | 'syntax-error'

export interface CssSyntaxDiagnostic {
  kind: CssSyntaxKind
  offset: number
  message: string
}

const parseHints: Readonly<Record<string, Pick<CssSyntaxDiagnostic, 'kind' | 'message'>>> = {
  'Unclosed block': { kind: 'unclosed-block', message: 'このルールを閉じる「}」が見つかりません。' },
  'Unexpected }': { kind: 'unexpected-closing-brace', message: 'この「}」に対応する「{」がありません。' },
  'Unclosed bracket': { kind: 'unclosed-bracket', message: 'この括弧に対応する閉じ括弧を追加してください。' },
  'Unclosed comment': { kind: 'unclosed-comment', message: 'コメントを「*/」で閉じてください。' },
  'Unclosed string': { kind: 'unclosed-string', message: '文字列を、開いたときと同じ引用符で閉じてください。' },
  'Missed semicolon': { kind: 'missing-semicolon', message: '続けて別の宣言を書くときは、直前の値の後に「;」を入れてください。' },
  'Double colon': { kind: 'extra-colon', message: 'プロパティ名と値の間の「:」を1つにしてください。' },
  'At-rule without name': { kind: 'invalid-at-rule', message: '「@」の後にルール名を書いてください。' },
}

function missingColon(source: string, offset: number): CssSyntaxDiagnostic | undefined {
  // PostCSS has already rejected this input. Give a colon hint only when the
  // surrounding text looks like a declaration with separate property and value.
  const before = source.slice(0, offset)
  const delimiter = Math.max(before.lastIndexOf('{'), before.lastIndexOf(';'), before.lastIndexOf('}'))
  if (delimiter < 0 || source[delimiter] === '}') return undefined
  const clause = /^[\t\n\f\r ]*([-a-z_][a-z\d_-]*)[\t\n\f\r ]+(?=[\w#'"(.-])/i.exec(source.slice(delimiter + 1))
  if (!clause) return undefined
  return {
    kind: 'missing-colon',
    offset: delimiter + 1 + clause[0].indexOf(clause[1]) + clause[1].length,
    message: 'プロパティ名と値の間に「:」を入れてください。',
  }
}

function syntaxDiagnostic(source: string, error: CssSyntaxError, bomOffset: number): CssSyntaxDiagnostic | undefined {
  const position = error.input?.offset
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 0) return undefined
  const offset = Math.min(position + bomOffset, source.length)
  if (Object.hasOwn(parseHints, error.reason)) return { ...parseHints[error.reason], offset }
  if (error.reason.startsWith('Unknown word')) {
    const declaration = missingColon(source, offset)
    if (declaration) return declaration
  }
  return { kind: 'syntax-error', offset, message: 'この位置のCSSを読み取れません。プロパティや記号の前後を確認してください。' }
}

export function checkCssSyntax(source: string): readonly CssSyntaxDiagnostic[] {
  if (source.length > CSS_SYNTAX_MAX_LENGTH) return []
  const bomOffset = /^[\uFEFF\uFFFE]/.test(source) ? 1 : 0
  let descendants: ChildNode[]
  try {
    // Only parse source text. Disable source maps and do not resolve imports or run plugins.
    descendants = parse(source, { map: false, from: undefined }).nodes.slice().reverse()
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'CssSyntaxError') return []
    const diagnostic = syntaxDiagnostic(source, error as CssSyntaxError, bomOffset)
    return diagnostic ? [diagnostic] : []
  }

  const diagnostics: CssSyntaxDiagnostic[] = []
  while (descendants.length && diagnostics.length < MAX_DIAGNOSTICS) {
    const node = descendants.pop()!
    if ((node.type === 'rule' || node.type === 'atrule') && node.nodes) {
      for (let i = node.nodes.length - 1; i >= 0; i -= 1) descendants.push(node.nodes[i])
    }
    if (node.type !== 'decl' || node.prop.startsWith('--') || node.value.replace(/\/\*[\s\S]*?\*\//g, '').trim()) continue
    const position = node.source?.start?.offset
    if (position === undefined) continue
    diagnostics.push({
      kind: 'empty-value', offset: position + bomOffset, message: 'このプロパティに設定する値を書いてください。',
    })
  }
  return diagnostics
}

import { parse, tokenizer, tokTypes, type AnyNode, type CallExpression, type Options, type Pattern, type TokenType } from 'acorn'

const MAX_SOURCE_LENGTH = 50_000
const simpleIdSelector = /^#((?:--|-?[A-Za-z_\u0080-\u{10FFFF}])[-\w\u0080-\u{10FFFF}]*)$/u

type DiagnosticKind = 'javascript-syntax' | 'missing-dom-target'

export interface JavaScriptDiagnostic {
  kind: DiagnosticKind
  offset: number
  message: string
}

interface JavaScriptCheckOptions {
  module?: boolean
  ids?: ReadonlySet<string>
}

const delimiters = new Map<TokenType, TokenType>([
  [tokTypes.parenL, tokTypes.parenR],
  [tokTypes.bracketL, tokTypes.bracketR],
  [tokTypes.braceL, tokTypes.braceR],
  [tokTypes.dollarBraceL, tokTypes.braceR],
])
const closingTokens = new Set(delimiters.values())

function findUnclosedDelimiter(source: string, options: Options) {
  const openings: { offset: number; open: TokenType; close: TokenType }[] = []
  try {
    for (const token of tokenizer(source, options)) {
      const close = delimiters.get(token.type)
      if (close) openings.push({ offset: token.start, open: token.type, close })
      else if (closingTokens.has(token.type) && openings.pop()?.close !== token.type) return undefined
    }
  } catch {
    return undefined
  }
  return openings.at(-1)
}

function syntaxDiagnostic(source: string, error: { message: string; pos: number }, options: Options): JavaScriptDiagnostic {
  let offset = error.pos
  let message = 'この位置のJavaScriptを確認してください。前後の記号や式の書き方を見直します。'
  if (error.message.startsWith('Unterminated string')) {
    message = '文字列を閉じる引用符が見つかりません。始まりと同じ引用符で閉じます。'
  } else if (error.message.startsWith('Unterminated template')) {
    message = 'テンプレートリテラルの終わりにバッククォート（`）があるか確かめます。'
  } else if (error.message.startsWith('Unterminated comment')) {
    message = '複数行コメントを閉じる「*/」が見つかりません。'
  } else if (error.message.startsWith('Unterminated regular expression')) {
    message = '正規表現を閉じる「/」があるか確かめます。'
  } else if (error.message.includes('has already been declared')) {
    message = '同じ範囲に同名の宣言があります。変数や関数の名前を見直します。'
  } else if (error.message.includes("'return' outside of function")) {
    message = 'return は関数の中に書きます。関数の開始と終了の括弧を確認します。'
  } else if (error.message.includes('sourceType: module')) {
    message = 'import や export を使うときは、script タグに type="module" を指定します。'
  } else if (error.message.startsWith('Unexpected token')) {
    const unclosed = offset === source.length ? findUnclosedDelimiter(source, options) : undefined
    if (unclosed) {
      offset = unclosed.offset
      message = `「${unclosed.open.label}」を閉じる「${unclosed.close.label}」が見つかりません。`
    } else {
      message = offset === source.length
        ? 'コードが途中で終わっています。式の続きや閉じ括弧を確かめます。'
        : 'ここに置けない記号や語があります。直前の括弧や区切りを確かめます。'
    }
  }
  return { kind: 'javascript-syntax', offset, message }
}

function isAstNode(value: unknown): value is AnyNode {
  return typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'string'
    && 'start' in value && typeof value.start === 'number'
}

function* walk(root: AnyNode): Iterable<AnyNode> {
  const pending = [root]
  while (pending.length > 0) {
    const node = pending.pop()!
    yield node
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (isAstNode(child)) pending.push(child)
      } else if (isAstNode(value)) {
        pending.push(value)
      }
    }
  }
}

function bindingUsesDocument(pattern: Pattern | null | undefined): boolean {
  switch (pattern?.type) {
    case 'Identifier': return pattern.name === 'document'
    case 'AssignmentPattern': return bindingUsesDocument(pattern.left)
    case 'RestElement': return bindingUsesDocument(pattern.argument)
    case 'ArrayPattern': return pattern.elements.some(bindingUsesDocument)
    case 'ObjectPattern': return pattern.properties.some(property =>
      bindingUsesDocument(property.type === 'RestElement' ? property.argument : property.value))
    default: return false
  }
}

function declaresDocument(node: AnyNode): boolean {
  switch (node.type) {
    case 'VariableDeclarator': return bindingUsesDocument(node.id)
    case 'CatchClause': return bindingUsesDocument(node.param)
    case 'ClassDeclaration':
    case 'ClassExpression': return node.id?.name === 'document'
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression': return node.id?.name === 'document' || node.params.some(bindingUsesDocument)
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier': return node.local.name === 'document'
    default: return false
  }
}

function idLookup(call: CallExpression): { id: string; offset: number } | undefined {
  const { callee } = call
  const [argument] = call.arguments
  if (call.optional || callee.type !== 'MemberExpression' || callee.computed || callee.optional
    || callee.object.type !== 'Identifier' || callee.object.name !== 'document' || callee.property.type !== 'Identifier'
    || call.arguments.length !== 1 || argument.type !== 'Literal' || typeof argument.value !== 'string') return undefined

  const method = callee.property.name
  let id: string | undefined
  if (method === 'getElementById') id = argument.value
  else if (method === 'querySelector') id = simpleIdSelector.exec(argument.value)?.[1]
  if (!id || id.length > 80 || /\s/.test(id)) return undefined
  return { id, offset: argument.start }
}

function checkDomLookups(program: AnyNode, ids: ReadonlySet<string>): JavaScriptDiagnostic[] {
  const diagnostics: JavaScriptDiagnostic[] = []
  for (const node of walk(program)) {
    // Skip this hint if document might mean a locally defined value.
    if (declaresDocument(node)) return []
    if (node.type !== 'CallExpression') continue
    const lookup = idLookup(node)
    if (lookup && !ids.has(lookup.id)) {
      diagnostics.push({
        kind: 'missing-dom-target', offset: lookup.offset,
        message: `静的なHTMLに id=${JSON.stringify(lookup.id)} が見当たりません。id の綴りを確かめます。JavaScriptで後から要素を作る場合は、作ったあとに取得します。`,
      })
    }
  }
  return diagnostics.sort((left, right) => left.offset - right.offset)
}

// Parse learner text without executing it. DOM hints only compare literal ID lookups to
// supplied markup, and do not infer runtime state, dynamic selectors or element creation.
// Oversized or unusually deep input can exceed the check's limits.
export function checkJavaScriptSyntax(source: string, options: JavaScriptCheckOptions = {}): JavaScriptDiagnostic[] {
  if (source.length > MAX_SOURCE_LENGTH) return []
  const parserOptions: Options = { ecmaVersion: 'latest', sourceType: options.module ? 'module' : 'script' }
  try {
    const program = parse(source, parserOptions)
    return options.ids ? checkDomLookups(program, options.ids) : []
  } catch (error) {
    if (error instanceof SyntaxError && 'pos' in error && typeof error.pos === 'number') {
      return [syntaxDiagnostic(source, { message: error.message, pos: error.pos }, parserOptions)]
    }
    if (error instanceof RangeError) return []
    throw error
  }
}

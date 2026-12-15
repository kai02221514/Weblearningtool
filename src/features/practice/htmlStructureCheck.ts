export const HTML_STRUCTURE_MAX_LENGTH = 50_000
const MAX_DIAGNOSTICS = 20

type DiagnosticKind = 'missing-close-tag' | 'mismatched-close-tag' | 'unexpected-close-tag'
  | 'misnested-close-tag' | 'self-closing-html-tag' | 'incomplete-tag'

export interface HtmlStructureDiagnostic {
  kind: DiagnosticKind
  offset: number
  line: number
  column: number
  message: string
  tag: string
  expectedTag?: string
}

export type EmbeddedPracticeSource =
  | { language: 'css'; source: string; offset: number }
  | { language: 'javascript'; source: string; offset: number; module: boolean }

interface HtmlPracticeInspection {
  diagnostics: readonly HtmlStructureDiagnostic[]
  embedded: readonly EmbeddedPracticeSource[]
  ids?: ReadonlySet<string>
}

type Namespace = 'html' | 'svg' | 'math'

interface Attribute { value: string; offset: number }
const trackedAttributes = new Set(['encoding', 'id', 'style', 'type', 'src'])
const javascriptTypes = new Set(['', 'module', 'text/javascript', 'application/javascript',
  'text/ecmascript', 'application/ecmascript', 'application/x-javascript', 'text/jscript',
  'text/x-javascript', 'text/x-ecmascript', 'application/x-ecmascript', 'text/livescript',
  'text/javascript1.0', 'text/javascript1.1', 'text/javascript1.2', 'text/javascript1.3', 'text/javascript1.4', 'text/javascript1.5'])


interface Tag {
  tag: string
  offset: number
  end: number
  closing: boolean
  selfClosing: boolean
  attributes: ReadonlyMap<string, Attribute>
}

interface OpenTag {
  tag: string
  offset: number
  namespace: Namespace
  encoding?: string
  noted?: boolean
  incorrectClosers?: HtmlStructureDiagnostic[]
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const TEXT_TAGS = new Set(['script', 'style', 'title', 'textarea', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript'])
const HEAD_CONTENT = new Set(['base', 'link', 'meta', 'title', 'noscript', 'noframes', 'style', 'script', 'template'])
const FOLLOWING_TAGS: Readonly<Record<string, readonly string[]>> = {
  li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], rt: ['rt', 'rp'], rp: ['rt', 'rp'],
  p: ['address', 'article', 'aside', 'blockquote', 'details', 'dialog', 'div', 'dl', 'fieldset', 'figcaption', 'figure',
    'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'main', 'menu', 'nav', 'ol', 'p',
    'pre', 'search', 'section', 'table', 'ul'],
  option: ['option', 'optgroup', 'hr'], optgroup: ['optgroup', 'hr'],
  thead: ['tbody', 'tfoot'], tbody: ['tbody', 'tfoot'], tr: ['tr'], td: ['td', 'th'], th: ['td', 'th'],
}
const END_OF_PARENT = new Set(['html', 'head', 'body', 'li', 'dd', 'rt', 'rp', 'option', 'optgroup',
  'colgroup', 'caption', 'tbody', 'tfoot', 'tr', 'td', 'th'])
const P_REQUIRES_END = new Set(['a', 'audio', 'del', 'ins', 'map', 'noscript', 'video'])
const SVG_HTML_CHILDREN = new Set(['foreignobject', 'desc', 'title'])
const MATH_HTML_CHILDREN = new Set(['mi', 'mo', 'mn', 'ms', 'mtext'])

function asciiLower(value: string): string {
  return value.replace(/[A-Z]/g, char => char.toLowerCase())
}

function skipSpace(source: string, from: number): number {
  while (/[\t\n\f\r ]/.test(source[from] ?? '')) from += 1
  return from
}

// Read attributes before treating > or /> as markup. In unquoted values a slash is literal.
function readTag(source: string, offset: number, namePattern: RegExp): Tag | null {
  const closing = source[offset + 1] === '/'
  namePattern.lastIndex = offset + (closing ? 2 : 1)
  const name = namePattern.exec(source)?.[0]
  if (!name) return null
  const tag = asciiLower(name)
  let index = namePattern.lastIndex
  const attributes = new Map<string, Attribute>()

  while ((index = skipSpace(source, index)) < source.length && source[index] !== '<') {
    if (source[index] === '>') return { tag, offset, end: index + 1, closing, selfClosing: false, attributes }
    if (source[index] === '/' && source[index + 1] === '>') {
      return { tag, offset, end: index + 2, closing, selfClosing: true, attributes }
    }
    const nameStart = index
    while (index < source.length && !/[\t\n\f\r =/><]/.test(source[index])) index += 1
    if (nameStart === index) {
      index += 1
      continue
    }
    const attribute = asciiLower(source.slice(nameStart, index))
    index = skipSpace(source, index)
    if (source[index] !== '=') {
      if (trackedAttributes.has(attribute) && !attributes.has(attribute)) {
        attributes.set(attribute, { value: '', offset: nameStart })
      }
      continue
    }
    index = skipSpace(source, index + 1)
    const quote = source[index]
    let valueStart = index
    if (quote === '"' || quote === "'") {
      valueStart += 1
      index = source.indexOf(quote, valueStart)
      if (index === -1) break
    } else {
      while (index < source.length && !/[\t\n\f\r >]/.test(source[index])) index += 1
    }
    if (trackedAttributes.has(attribute) && !attributes.has(attribute)) {
      attributes.set(attribute, { value: source.slice(valueStart, index), offset: valueStart })
    }
    if (quote === '"' || quote === "'") index += 1
  }
  return { tag, offset, end: -1, closing, selfClosing: false, attributes }
}

function rawTextEnd(source: string, tag: string, from: number): number {
  if (tag !== 'script') {
    const close = new RegExp(`</${tag}(?=[\\t\\n\\f\\r />])`, 'gi')
    close.lastIndex = from
    return close.exec(source)?.index ?? -1
  }

  // The HTML tokenizer handles old script comments without interpreting JavaScript strings.
  const scriptMarker = /<!--|-->|<\/?script(?=[\t\n\f\r />])/gi
  scriptMarker.lastIndex = from
  let state: 'data' | 'escaped' | 'double-escaped' = 'data'
  for (let match = scriptMarker.exec(source); match; match = scriptMarker.exec(source)) {
    const marker = asciiLower(match[0])
    if (marker.startsWith('</')) {
      if (state !== 'double-escaped') return match.index
      state = 'escaped'
    } else if (marker === '<!--' && state === 'data') state = 'escaped'
    else if (marker === '-->') state = 'data'
    else if (marker.startsWith('<script') && state === 'escaped') state = 'double-escaped'
  }
  return -1
}

function declarationEnd(source: string, offset: number): number {
  const declarationPart = /"[^"]*"|'[^']*'|>/g
  declarationPart.lastIndex = offset + 2
  for (let match = declarationPart.exec(source); match; match = declarationPart.exec(source)) {
    if (match[0] === '>') return match.index + 1
  }
  return source.length
}

function namespaceFor(tag: Tag, parent: OpenTag | undefined): Namespace {
  if (parent?.namespace === 'svg' && !SVG_HTML_CHILDREN.has(parent.tag)) return 'svg'
  if (parent?.namespace === 'math') {
    const htmlAnnotation = parent.tag === 'annotation-xml' && ['text/html', 'application/xhtml+xml'].includes(parent.encoding ?? '')
    const htmlText = MATH_HTML_CHILDREN.has(parent.tag) && tag.tag !== 'mglyph' && tag.tag !== 'malignmark'
    if (parent.tag === 'annotation-xml' && tag.tag === 'svg') return 'svg'
    if (!htmlAnnotation && !htmlText) return 'math'
  }
  return tag.tag === 'svg' ? 'svg' : tag.tag === 'math' ? 'math' : 'html'
}

function canOmitAtParentEnd(frame: OpenTag, parent: OpenTag | undefined): boolean {
  if (frame.namespace !== 'html') return false
  if (frame.tag !== 'p') return END_OF_PARENT.has(frame.tag)
  return !parent || (parent.namespace === 'html' && !P_REQUIRES_END.has(parent.tag) && !parent.tag.includes('-'))
}

function omitBeforeOpening(stack: OpenTag[], incoming: Tag): void {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const frame = stack[index]
    if (frame.namespace !== 'html') return
    const matches = frame.tag === 'head' ? !HEAD_CONTENT.has(incoming.tag)
      : frame.tag === 'colgroup' ? incoming.tag !== 'col' && incoming.tag !== 'template'
        : frame.tag === 'caption' ? ['colgroup', 'thead', 'tbody', 'tfoot', 'tr'].includes(incoming.tag)
          : Object.hasOwn(FOLLOWING_TAGS, frame.tag) && FOLLOWING_TAGS[frame.tag].includes(incoming.tag)
    if (matches) stack.length = index
    else if (!canOmitAtParentEnd(frame, stack[index - 1])) return
  }
}

function sourceLocation(lineStarts: readonly number[], offset: number): { line: number; column: number } {
  let left = 0
  let right = lineStarts.length
  while (left + 1 < right) {
    const middle = Math.floor((left + right) / 2)
    if (lineStarts[middle] <= offset) left = middle
    else right = middle
  }
  return { line: left + 1, column: offset - lineStarts[left] + 1 }
}

// This is a source-pairing check for text/html, not a content-model validator.
// The input is only scanned as text. Positions use textarea offsets, with CRLF as one line break.
export function checkHtmlStructure(source: string): readonly HtmlStructureDiagnostic[] {
  return inspectPracticeHtml(source).diagnostics
}

export function inspectPracticeHtml(source: string): HtmlPracticeInspection {
  const diagnostics: HtmlStructureDiagnostic[] = []
  const embedded: EmbeddedPracticeSource[] = []
  if (source.length > HTML_STRUCTURE_MAX_LENGTH) return { diagnostics, embedded }
  const ids = new Set<string>()
  let idsComplete = true
  const stack: OpenTag[] = []
  const skippedClosers = new Map<string, number>()
  const lineStarts = [0, ...Array.from(source.matchAll(/\r\n|[\r\n]/g), match => match.index + match[0].length)]
  const namePattern = /[A-Za-z][^\t\n\f\r />"'<=]*/y
  const commentEnd = /--!?>/g

  function report(kind: DiagnosticKind, offset: number, tag: string, message: string, expectedTag?: string) {
    const diagnostic = { kind, offset, ...sourceLocation(lineStarts, offset), tag, message, expectedTag }
    if (diagnostics.length < MAX_DIAGNOSTICS) diagnostics.push(diagnostic)
    return diagnostic
  }

  function close(token: Tag) {
    const { tag, offset } = token
    let matching = stack.length - 1
    while (matching >= 0 && stack[matching].tag !== tag) matching -= 1
    if (matching === -1) {
      const skipCount = skippedClosers.get(tag) ?? 0
      if (skipCount > 0) {
        skippedClosers.set(tag, skipCount - 1)
        return
      }
      const open = stack.at(-1)
      if (open && !(open.namespace === 'html' && VOID_TAGS.has(tag)) && !canOmitAtParentEnd(open, stack.at(-2))) {
        const diagnostic = report('mismatched-close-tag', offset, tag,
          `</${tag}> に対応する開きタグがありません。<${open.tag}> を閉じる場合は </${open.tag}> と書きます。`, open.tag)
        open.incorrectClosers ??= []
        open.incorrectClosers.push(diagnostic)
      } else {
        report('unexpected-close-tag', offset, tag, `</${tag}> に対応する開きタグがありません。`)
      }
      return
    }

    while (stack.length - 1 > matching && canOmitAtParentEnd(stack.at(-1)!, stack.at(-2))) stack.pop()
    const last = stack.at(-1)!
    if (stack.length - 1 > matching) {
      report('misnested-close-tag', offset, tag,
        `</${tag}> の前に <${last.tag}> を閉じてください。先に </${last.tag}> と書きます。`, last.tag)
      for (const frame of stack.slice(matching + 1)) {
        skippedClosers.set(frame.tag, (skippedClosers.get(frame.tag) ?? 0) + 1)
      }
    } else {
      for (const diagnostic of last.incorrectClosers ?? []) {
        diagnostic.kind = 'unexpected-close-tag'
        diagnostic.message = `</${diagnostic.tag}> に対応する開きタグがありません。`
        delete diagnostic.expectedTag
      }
    }
    stack.length = matching
  }

  let interrupted = false
  for (let cursor = 0; cursor < source.length && diagnostics.length < MAX_DIAGNOSTICS;) {
    const offset = source.indexOf('<', cursor)
    if (offset === -1) break
    cursor = offset + 1
    if (source.startsWith('<!--', offset)) {
      commentEnd.lastIndex = offset + 4
      const commentClose = commentEnd.exec(source)
      cursor = commentClose ? commentClose.index + commentClose[0].length : source.length
      continue
    }
    if (source.startsWith('<![CDATA[', offset)) {
      const end = source.indexOf(']]>', offset + 9)
      cursor = end === -1 ? source.length : end + 3
      continue
    }
    if (source.startsWith('<!', offset) || source.startsWith('<?', offset)) {
      cursor = declarationEnd(source, offset)
      continue
    }
    const token = readTag(source, offset, namePattern)
    if (!token) {
      if (source.startsWith('</', offset)) {
        const tag = stack.at(-1)?.tag ?? ''
        report('incomplete-tag', offset, tag, `終了タグは </${tag || 'p'}> のように、</ の直後にタグ名を書いてください。`)
      }
      continue
    }
    if (token.end === -1) {
      report('incomplete-tag', offset, token.tag, `<${token.closing ? '/' : ''}${token.tag}> の末尾や属性の引用符を確認してください。`)
      interrupted = true
      break
    }
    cursor = token.end
    if (token.closing) {
      close(token)
      continue
    }

    const id = token.attributes.get('id')?.value
    if (id?.includes('&')) idsComplete = false
    if (id) ids.add(id)
    const inlineStyle = token.attributes.get('style')
    if (inlineStyle?.value && !inlineStyle.value.includes('&')) {
      embedded.push({ language: 'css', source: inlineStyle.value, offset: inlineStyle.offset })
    }

    omitBeforeOpening(stack, token)
    const namespace = namespaceFor(token, stack.at(-1))
    if (namespace === 'html' ? VOID_TAGS.has(token.tag) : token.selfClosing) continue
    const frame: OpenTag = { tag: token.tag, offset: token.offset, namespace, encoding: token.attributes.get('encoding')?.value.toLowerCase() }
    stack.push(frame)
    skippedClosers.delete(token.tag)
    if (token.selfClosing) {
      report('self-closing-html-tag', offset, token.tag,
        `<${token.tag}/> はHTMLで要素を閉じません。<${token.tag}> と </${token.tag}> を書いてください。`, token.tag)
      frame.noted = true
    }
    if (namespace === 'html' && TEXT_TAGS.has(token.tag)) {
      cursor = rawTextEnd(source, token.tag, token.end)
      if (cursor === -1) {
        if (!frame.noted) report('missing-close-tag', offset, token.tag, `<${token.tag}> を閉じる </${token.tag}> が見つかりません。`, token.tag)
        interrupted = true
        break
      }
      const code = source.slice(token.end, cursor)
      const type = token.attributes.get('type')?.value.toLowerCase().trim() ?? ''
      if (token.tag === 'style' && (!type || type === 'text/css')) {
        embedded.push({ language: 'css', source: code, offset: token.end })
      } else if (token.tag === 'script' && !token.attributes.has('src') && javascriptTypes.has(type)) {
        embedded.push({ language: 'javascript', source: code, offset: token.end, module: type === 'module' })
      }
    }
  }
  if (!interrupted && diagnostics.length < MAX_DIAGNOSTICS) {
    for (let index = stack.length - 1; index >= 0 && diagnostics.length < MAX_DIAGNOSTICS; index -= 1) {
      const frame = stack[index]
      if (!frame.noted && !frame.incorrectClosers?.length && !canOmitAtParentEnd(frame, stack[index - 1])) {
        report('missing-close-tag', frame.offset, frame.tag, `<${frame.tag}> を閉じる </${frame.tag}> が見つかりません。`, frame.tag)
      }
    }
  }
  diagnostics.sort((first, second) => first.offset - second.offset)
  return { diagnostics, embedded, ids: idsComplete && !interrupted ? ids : undefined }
}

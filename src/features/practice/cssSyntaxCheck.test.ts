import { describe, expect, it } from 'vitest'
import { checkCssSyntax, CSS_SYNTAX_MAX_LENGTH } from './cssSyntaxCheck'

describe('checkCssSyntax', () => {
  it.each([
    ['.task { color: navy', 'unclosed-block', 0],
    ['.task { color: navy } }', 'unexpected-closing-brace', 22],
    ['.task { color: rgb(0, 0, 0; }', 'unclosed-bracket', 18],
    ['.task { content: "open; }', 'unclosed-string', 17],
    ['.task { color: navy; /* open }', 'unclosed-comment', 21],
    ['.task { color: navy\n  padding: 1rem; }', 'missing-semicolon', 19],
    ['.task { color navy; }', 'missing-colon', 13],
    ['.task { color:: navy; }', 'extra-colon', 14],
  ])('diagnoses %s at the original offset', (source, kind, offset) => {
    expect(checkCssSyntax(source)).toEqual([expect.objectContaining({ kind, offset, message: expect.any(String) })])
  })

  it('does not misclassify an unfinished selector as a declaration missing a colon', () => {
    const result = checkCssSyntax('.task')
    expect(result).toHaveLength(1)
    expect(result[0].kind).toBe('syntax-error')
  })

  it('finds empty ordinary values inside nested blocks and permits empty custom properties', () => {
    const source = ':root { --gap:; }\r\n@media (width > 500px) {\r\n  .task { color: /* empty */; padding: !important; content: ""; }\r\n}'
    expect(checkCssSyntax(source)).toEqual([
      expect.objectContaining({ kind: 'empty-value', offset: source.indexOf('color') }),
      expect.objectContaining({ kind: 'empty-value', offset: source.indexOf('padding') }),
    ])
  })

  it('preserves offsets after a byte-order mark and CRLF', () => {
    const source = '\uFEFF.task {\r\n  padding:;\r\n}'
    expect(checkCssSyntax(source)).toEqual([expect.objectContaining({ kind: 'empty-value', offset: source.indexOf('padding') })])
    const parserError = '\uFEFF.task {\r\n  padding: 1rem;\r\n}}'
    expect(checkCssSyntax(parserError)).toEqual([expect.objectContaining({ kind: 'unexpected-closing-brace', offset: parserError.lastIndexOf('}') })])
  })

  it.each([
    '/* .x { nope } */ .task { color: navy; padding: .5rem }',
    '.task::before { content: "{};:/* */"; background: url(https://example.invalid/a[b].png?q=font-size:1px) }',
    '.task { --any: { tokens: x }; --empty: ; color: var(--missing,); & > b { font-weight: bold } }',
    '@media (width > 300px) { .task[data-label="x]y"] { width: calc(100% - 1rem); color: color(display-p3 1 0 0) } }',
    '/*# sourceMappingURL=unused.css.map */\n.task { color: navy }',
    '.empty {}',
  ])('accepts valid structure and syntax in %s', (source) => {
    expect(checkCssSyntax(source)).toEqual([])
  })

  it('bounds both oversized input and the number of declaration hints', () => {
    expect(checkCssSyntax(' '.repeat(CSS_SYNTAX_MAX_LENGTH) + '{')).toEqual([])
    expect(checkCssSyntax('.a { color:; }\n'.repeat(30))).toHaveLength(20)
  })
})

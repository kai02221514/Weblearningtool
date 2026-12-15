import { describe, expect, it } from 'vitest'
import { checkHtmlStructure, HTML_STRUCTURE_MAX_LENGTH } from './htmlStructureCheck'

function oneError(source: string) {
  const result = checkHtmlStructure(source)
  expect(result).toHaveLength(1)
  return result[0]
}

describe('checkHtmlStructure', () => {
  it('points to the open tag when a required end tag is missing', () => {
    const code = '<main>\r\n  <section>項目'
    const result = checkHtmlStructure(code)
    expect(result).toHaveLength(2)
    expect(result[1]).toMatchObject({ kind: 'missing-close-tag', tag: 'section', line: 2, column: 3, offset: code.indexOf('<section>') })
    expect(result[1].message).toContain('</section>')
    expect(checkHtmlStructure(`${code}</section></main>`)).toEqual([])
  })

  it('identifies a closing-tag mismatch and names both tags', () => {
    const code = '<div>\n  内容</section>'
    const result = oneError(code)
    expect(result).toMatchObject({ kind: 'mismatched-close-tag', tag: 'section', expectedTag: 'div', line: 2, column: 5, offset: code.indexOf('</') })
    expect(result.message).toContain('</div>')
    expect(checkHtmlStructure(code.replace('</section>', '</div>'))).toEqual([])
  })

  it('detects crossed tags at the incorrect closer and keeps recovery from cascading', () => {
    const code = '<p><strong>重要</p></strong>'
    expect(oneError(code)).toMatchObject({ kind: 'misnested-close-tag', tag: 'p', expectedTag: 'strong', offset: code.indexOf('</p>') })
    expect(checkHtmlStructure('<p><strong>重要</strong></p>')).toEqual([])
  })

  it('identifies additional closing tags even when surrounding markup is valid', () => {
    expect(oneError('</div>')).toMatchObject({ kind: 'unexpected-close-tag', tag: 'div', line: 1, column: 1, offset: 0 })
    expect(oneError('<div></aside></div>')).toMatchObject({ kind: 'unexpected-close-tag', tag: 'aside', offset: 5 })
    expect(oneError('<div><br></br></div>')).toMatchObject({ kind: 'unexpected-close-tag', tag: 'br' })
  })

  it('consumes comments, escaped text and quoted attributes before scanning tags', () => {
    const code = `<!DOCTYPE html PUBLIC "this > example">\n<!-- <div></aside> -->
      <main data-example="a > b <fake>" title='</main> " >'>2 &lt; 3 &lt;div&gt;<img alt="a > b"></main>`
    expect(checkHtmlStructure(code)).toEqual([])
    const source = '<div title="残りの属性 > <span>'
    expect(oneError(source)).toMatchObject({ kind: 'incomplete-tag', tag: 'div', offset: 0 })
  })

  it('does not treat code or raw-text examples as markup', () => {
    const code = `<title>タグ <div></span></title>
    <style>.example::after { content: "<span></div>" }</style>
    <script type="module">const hi = "<div></span>"; const amounts = 1 < 2;</script>
    <textarea><strong></main>&lt;/textarea&gt;</textarea>
    <script><!--<script>"<div>"</script>--></script><main><p>本文</main>`
    expect(checkHtmlStructure(code)).toEqual([])
    const unclosedScript = '<main><script>const hi = "<span>"; </main>'
    expect(oneError(unclosedScript)).toMatchObject({ kind: 'missing-close-tag', tag: 'script', offset: unclosedScript.indexOf('<script>') })
  })

  it.each([
    '<ul><li>一つ<li>二つ</ul>',
    '<ul><li><p>一つ<li><p>二つ</ul>',
    '<div><p>説明<h2>見出し</h2><p>補足</div>',
    '<dl><dt>用語<dd>説明<dt>次<dd>次の説明</dl>',
    '<ruby>漢<rt>かん<rt>Kan</ruby>',
    '<select><optgroup label="A"><option>1<option>2<optgroup label="B"><option>3</select>',
    '<table><thead><tr><th>Open<tbody><tr><td>one<td>two<tr><td>three</table>',
    '<!doctype html><html><head><meta charset="utf-8"><title>教材</title><body><p>本文',
    '<!doctype html><html><head><title>教材</title><main><p>本文</main>',
  ])('accepts permitted omitted end tags in %s', code => {
    expect(checkHtmlStructure(code)).toEqual([])
  })

  it('reports an invalid closing tag even when the element can omit its end tag', () => {
    const source = '<body><p>説明</ p></body>'
    expect(oneError(source)).toMatchObject({ kind: 'incomplete-tag', tag: 'p', offset: source.indexOf('</ p>') })
    expect(checkHtmlStructure('<body><p>説明</body>')).toEqual([])
    expect(checkHtmlStructure('<script>const text = "</ p>"</script><!-- </ p> -->')).toEqual([])
  })

  it('does not allow optional paragraph omission where an explicit tag is required', () => {
    expect(oneError('<my-card><p>内側</my-card>')).toMatchObject({ kind: 'misnested-close-tag', tag: 'my-card', expectedTag: 'p' })
    expect(checkHtmlStructure('<my-card><p>内側</p></my-card>')).toEqual([])
  })

  it('handles HTML voids and the distinct SVG/MathML self-closing syntax', () => {
    const code = '<Main><input type="text"/><hr><img src=a/> <my-widget><svg viewBox="0 0 10 10">'
      + '<path d="a > b" /><g><use href="#figure"/></g><![CDATA[<not-a-tag>]]>'
      + '<foreignObject><div><br><p>本文</p></div></foreignObject></svg></my-widget>'
      + '<math><mrow><mi>x</mi><mspace width="1em" /></mrow></math></MAIN>'
    expect(checkHtmlStructure(code)).toEqual([])
    expect(oneError('<svg><path d=token/></svg>')).toMatchObject({ kind: 'misnested-close-tag', expectedTag: 'path' })
    expect(oneError('<my-widget />')).toMatchObject({ kind: 'self-closing-html-tag', tag: 'my-widget' })
  })

  it('limits large inputs and repeated errors without scanning past the budget', () => {
    expect(checkHtmlStructure('x'.repeat(HTML_STRUCTURE_MAX_LENGTH) + '<div>')).toEqual([])
    expect(checkHtmlStructure('</bogus>'.repeat(500))).toHaveLength(20)
  })
})

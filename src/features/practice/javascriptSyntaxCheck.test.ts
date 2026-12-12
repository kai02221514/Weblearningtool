import { describe, expect, it } from 'vitest'
import { checkJavaScriptSyntax } from './javascriptSyntaxCheck'

describe('checkJavaScriptSyntax', () => {
  it('parses the form exercise patterns without resolving browser APIs', () => {
    expect(checkJavaScriptSyntax(`
      const form = document.querySelector('#task-form');
      form.addEventListener('submit', event => {
        event.preventDefault();
        const task = new FormData(form).get('task');
        if (typeof task !== 'string' || task.trim() === '') return;
        document.querySelector('#task-message').textContent = task.trim();
      });
    `, { ids: new Set(['task-form', 'task-message']) })).toEqual([])
  })

  it.each([
    ['const name = "用事', '"', '文字列を閉じる引用符'],
    ['const list = ["用事"', '[', '「[」を閉じる「]」'],
    ['function show() {\n  return "(";', '{', '「{」を閉じる「}」'],
    ['show("用事"', '(', '「(」を閉じる「)」'],
    ['/* 説明', '/', '複数行コメントを閉じる'],
    ['const item = );', ')', 'ここに置けない記号'],
    ['return 1;', 'return', 'return は関数の中'],
  ])('provides a Japanese explanation at the relevant location for %s', (source, token, message) => {
    expect(checkJavaScriptSyntax(source)).toEqual([{
      kind: 'javascript-syntax', offset: source.indexOf(token), message: expect.stringContaining(message),
    }])
  })

  it('uses UTF-16 offsets with CRLF and non-ASCII text', () => {
    const source = '// 🌱\r\nconst name = );'
    expect(checkJavaScriptSyntax(source)[0]).toMatchObject({ offset: source.indexOf(')') })
  })

  it('uses module syntax only when selected', () => {
    const source = 'export const title = "やること";'
    expect(checkJavaScriptSyntax(source, { module: true })).toEqual([])
    expect(checkJavaScriptSyntax(source)).toEqual([{
      kind: 'javascript-syntax', offset: 0, message: expect.stringContaining('type="module"'),
    }])
  })

  it('reports absent, literal ID lookups in source order', () => {
    const source = `const input = document.getElementById('task-text');
      document.querySelector('#task-summary');
      document.querySelector('#task-form');`
    expect(checkJavaScriptSyntax(source, { ids: new Set(['task-form']) })).toEqual([
      { kind: 'missing-dom-target', offset: source.indexOf("'task-text'"), message: expect.stringContaining('id="task-text"') },
      { kind: 'missing-dom-target', offset: source.indexOf("'#task-summary'"), message: expect.stringContaining('id="task-summary"') },
    ])
  })

  it('skips lookups with complex selectors, nonliteral parameters and other receivers', () => {
    expect(checkJavaScriptSyntax(`
      // document.getElementById('commented');
      document.querySelector('.task');
      document.querySelector('#task > li');
      document.querySelector('#' + key);
      document.getElementById(name);
      parentElement.querySelector('#task');
    `, { ids: new Set() })).toEqual([])
  })

  it('compares the actual literal value and skips DOM comparison with no supplied HTML', () => {
    expect(checkJavaScriptSyntax(String.raw`document.getElementById('task\u002Dform');`, { ids: new Set(['task-form']) })).toEqual([])
    expect(checkJavaScriptSyntax("document.querySelector('#task');")).toEqual([])
  })

  it('supports literal CSS IDs containing non-ASCII letters or a leading hyphen', () => {
    const source = `document.querySelector('#用事'); document.querySelector('#-item');`
    expect(checkJavaScriptSyntax(source, { ids: new Set(['-item']) })).toEqual([
      { kind: 'missing-dom-target', offset: source.indexOf("'#用事'"), message: expect.stringContaining('id="用事"') },
    ])
  })

  it('does not assume document is the browser document when it may be shadowed', () => {
    expect(checkJavaScriptSyntax(`
      function findTask({ document }) {
        return document.getElementById('task');
      }
    `, { ids: new Set() })).toEqual([])
  })

  it('returns syntax feedback before trying to check element IDs', () => {
    expect(checkJavaScriptSyntax("document.querySelector('#missing'); const value = (", { ids: new Set() }))
      .toEqual([expect.objectContaining({ kind: 'javascript-syntax' })])
  })
})

import { useRef } from 'react'
import { MaterialCode, MaterialText } from '../../components/MaterialText'
import type { Draft } from './Lab'
import { pages, preview } from './model'

type Practice = {
  title: string
  goal: string
  prompt: string
  hint: string
  review: string[]
  template: { html: string; css?: string; js?: string }
  start: string
  choices: [code: string, explanation: string][]
  key: number
}

const practices: Partial<Record<number, Practice>> = {
  1: {
    title: 'ボタンの文字を変える',
    goal: '「保存」ボタンを見ただけで、何を保存するのか分かるようにします。「下書きを保存」の文字がすべてボタンの中に収まるようにしましょう。',
    prompt: '見本のHTMLをどの一行に置き換えますか。ここでは文字の位置だけを確かめます。ボタンを押しても保存はされません。',
    template: { html: '□' },
    start: '<button>保存</button>',
    choices: [
      ['下書きを<button>保存</button>', '「下書きを」がボタンの左に出ます。最初の `<button>` より前に書いた文字は、ボタンの外に表示されます。'],
      ['<button>下書きを保存</button>', '「下書きを保存」がすべてボタンの中にあります。`<button>` と `</button>` の間の文字だけを書き換えました。'],
      ['<button>下書きを</button>保存', '「保存」がボタンの右に出ます。`</button>` の位置でボタンの中身が終わるためです。'],
    ],
    key: 1,
    hint: '見本では「保存」のすぐ前とすぐ後に、どんな記号や文字が並んでいますか。',
    review: ['1.2'],
  },
  6: {
    title: '横に並ぶボタンの間を空ける',
    goal: '「前へ」と「次へ」の間を24px空けるために `gap` を書きました。ところが、二つのボタンはくっついたままです。',
    prompt: 'ボタンは横並びのまま、「前へ」の位置を変えずに間を空けます。CSSの二行目では、どのセレクタを使いますか。',
    template: {
      html: '<div class="tools">\n  <button>前へ</button>\n  <button>次へ</button>\n</div>',
      css: '.tools { display: flex; }\n□ { gap: 24px; }',
    },
    start: 'button',
    choices: [
      ['#tools', '`#tools` が探すのは `id="tools"` です。二つのボタンを囲む `div` には、どの属性で名前を付けましたか。'],
      ['button', '見本と同じく、それぞれのボタンに `gap` が付きます。ボタン同士の間隔は、二つを並べている親要素で決めます。'],
      ['.tools', '二つを囲む `div` に `display: flex` と `gap` がそろいました。「前へ」の左端は動かず、ボタンの間だけが24px空きます。'],
    ],
    key: 2,
    hint: 'どの要素が二つのボタンを並べていますか。CSSの一行目と、その要素の開始タグを見比べてみましょう。',
    review: ['flex', 'select', 'axes'],
  },
  10: {
    title: '一覧を作り直すときに、前の表示を消す',
    goal: '配列には「返却」と「買い物」が一件ずつしかないのに、画面には「返却」が二度出ます。配列の順に、用事が一件ずつ並ぶように直しましょう。',
    prompt: '`draw()` を呼ぶのは、最初に「返却」を表示するときと、「買い物」を加えた後の二回です。繰り返しの直前にある `//` で始まるメモを、どの一行に置き換えますか。',
    template: {
      html: '<ul id="tasks"></ul>',
      js: `const list = document.querySelector("#tasks");
const tasks = ["返却"];

function draw() {
  □
  for (const title of tasks) {
    const item = document.createElement("li");
    item.textContent = title;
    list.append(item);
  }
}

draw();
tasks.push("買い物");
draw();`,
    },
    start: '// 一覧を作り直す準備',
    choices: [
      ['list.textContent = "";', '画面の一覧だけを空にしてから、配列の中身を先頭から並べます。二回目は「返却」「買い物」の順に一件ずつ表示されます。'],
      ['tasks.pop();', '表示する直前に、配列から最後の用事を取り除いています。一回目は「返却」、二回目は「買い物」が消えるので、どちらも画面に出ません。'],
      ['list.textContent = tasks[0];', '最初の用事を文字として一覧に書いた後、繰り返しの中でもう一度項目にしています。先頭の「返却」が二度出るのはこのためです。'],
    ],
    key: 0,
    hint: '一回目に作った項目は画面に残っています。二回目も配列から全件を取り出すなら、先に空にするのは配列と画面のどちらでしょうか。',
    review: ['render', 'each', 'push', 'array'],
  },
}

function Example({ practice, code, title }: { practice: Practice; code: string; title: string }) {
  const { html, css, js } = practice.template
  const source = { html: html.replace('□', code), css: css?.replace('□', code), js: js?.replace('□', code) }
  return <div className="lab-grid">
    <div>
      <MaterialCode language="HTML">{source.html}</MaterialCode>
      {source.css && <MaterialCode language="CSS">{source.css}</MaterialCode>}
      {source.js && <MaterialCode language="JavaScript">{source.js}</MaterialCode>}
    </div>
    <div className="lab-output">
      <h3>{title}</h3>
      <iframe title={title} sandbox={source.js ? 'allow-scripts' : ''} referrerPolicy="no-referrer" srcDoc={preview(source)} />
    </div>
  </div>
}

export function FocusedPracticeSummary({ number, code }: { number: number; code?: string }) {
  const practice = practices[number]
  if (!practice) return null
  const selected = practice.choices.find(([choice]) => choice === code)
  return <>
    <h3>{practice.title}</h3>
    <p><MaterialText>{practice.goal}</MaterialText></p>
    {selected && <>
      <h3>選んだコード</h3>
      <pre tabIndex={0} aria-label="選んだコード"><code>{selected[0]}</code></pre>
      <p><MaterialText>{selected[1]}</MaterialText></p>
    </>}
  </>
}

export function FocusedPractice({ number, draft, save, review, onComplete, canReview }: {
  number: number
  draft: Draft
  save: (patch: Partial<Draft>) => void
  review: (id: string) => void
  onComplete: () => void
  canReview?: (id: string) => boolean
}) {
  const firstChoice = useRef<HTMLInputElement>(null)
  const practice = practices[number]
  if (!practice) throw new Error('No focused practice for chapter ' + number)

  // A draft can come from another page. Only a lesson's own choices reach the iframe.
  const selected = practice.choices.find(([code]) => code === draft.input)
  const result = draft.checked ? selected : undefined
  const correct = result === practice.choices[practice.key]

  return <main className="course lab">
    <small>第{number}章の実践課題</small>
    <h1 id="course-heading" tabIndex={-1}>{practice.title}</h1>
    <p><MaterialText>{practice.goal}</MaterialText></p>
    <section>
      <h2>変更前の見本</h2>
      <Example practice={practice} code={practice.start} title="見本の実行結果" />
    </section>
    <section>
      <h2>一か所変えて試す</h2>
      <fieldset>
        <legend><MaterialText>{practice.prompt}</MaterialText></legend>
        {practice.choices.map(([code], index) => <label className="lab-choice" key={code}>
          <input type="radio" ref={index === 0 ? firstChoice : undefined} name="practice" value={code}
            checked={draft.input === code} onChange={() => save({ input: code, checked: false })} />
          <code>{code}</code>
        </label>)}
      </fieldset>
      <details className="material-details">
        <summary>ヒントを読む</summary>
        <p><MaterialText>{practice.hint}</MaterialText></p>
      </details>
      <button type="button" className="solid" onClick={() => save({ checked: true })}>判定して実行する</button>
      <div role="status">
        {draft.checked && !result && <p>実行するコードを一つ選んでください。</p>}
        {result && <p><strong>{correct ? '正解です。' : 'もう一度考えましょう。'}</strong><MaterialText>{result[1]}</MaterialText></p>}
      </div>
      {result && <>
        <Example practice={practice} code={result[0]} title="実践の実行結果" />
        <div className="lab-actions">
          <button type="button" onClick={() => {
            save({ checked: false, input: '' })
            firstChoice.current?.focus()
          }}>もう一度試す</button>
          {correct && <button type="button" className="solid" onClick={onComplete}>振り返りへ進む</button>}
        </div>
      </>}
    </section>
    <section>
      <h2>復習する</h2>
      <div className="lab-actions">
        {practice.review.filter(id => !canReview || canReview(id)).map(id =>
          <button type="button" key={id} onClick={() => review(id)}>{pages.find(page => page.id === id)?.title}</button>)}
      </div>
    </section>
  </main>
}

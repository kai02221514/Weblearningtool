import { MaterialCode } from '../../components/MaterialText'
import { exampleSources } from '../material/exampleSources'
import { chapters, preview } from './model'
import type { Draft } from './Lab'

const original = exampleSources(chapters[4].material).get('13')!
const html = original.html.replace('class="task"', 'class="today"')
const choices = ['#today', '.today', 'li']

export function CssRepair({ draft, save, review, canReview }: {
  draft?: Draft
  save: (draft: Draft) => void
  review: (id: string) => void
  canReview?: (id: string) => boolean
}) {
  const selected = draft?.input ?? ''
  const css = original.css!.replace('.task', selected)
  return <div className="lab">
    <section>
      <details className="material-details"><summary>ヒントを読む</summary>
        <p>一件目の開始タグには、どの属性が付いていますか。二件目にも同じ属性があるか見比べてください。</p>
      </details>
      <fieldset>
        <legend>一件目を選ぶセレクタ</legend>
        {choices.map(value => <label key={value} className="lab-choice">
          <input type="radio" name="repair" checked={value === selected}
            onChange={() => save({ input: value })} /> <code>{value}</code>
        </label>)}
      </fieldset>
      <button disabled={!selected} onClick={() => save({ input: selected, checked: true })}>選んだコードを実行する</button>
      <div role="status">{draft?.checked && <p>{selected === '.today'
        ? '正解です。クラス名が today の一件目だけに、紺色の文字と余白が戻ります。'
        : selected === 'li' ? 'li では二件とも選ばれます。一件目だけに付いたクラス名を使ってみましょう。'
          : '#today は id が today の要素を探します。ここではどちらの項目にも id がありません。'}</p>}</div>
      {draft?.checked && <>
        <div className="lab-grid">
          <MaterialCode language="CSS">{css}</MaterialCode>
          <div className="lab-output"><iframe title="選んだセレクタの実行結果" sandbox="" srcDoc={preview({ html, css })} /></div>
        </div>
        {selected !== '.today' && (!canReview || canReview('select')) && <button onClick={() => review('select')}>5.2でセレクタを復習する</button>}
      </>}
    </section>
  </div>
}

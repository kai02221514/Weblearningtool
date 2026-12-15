import { useState } from 'react'
import { MaterialCode, MaterialText } from '../../components/MaterialText'
import { CssDiagram } from './CssDiagram'
import { check, pages, preview, source, type Lesson } from './model'

function Code({ code }: { code: ReturnType<typeof source> }) {
  return <>
    <MaterialCode language="HTML">{code.html}</MaterialCode>
    {code.css && <MaterialCode language="CSS">{code.css}</MaterialCode>}
    {code.js && <MaterialCode language="JavaScript">{code.js}</MaterialCode>}
  </>
}

function Output({ title, code }: { title: string; code: ReturnType<typeof source> }) {
  const [version, reset] = useState(0)
  return <div className="lab-output">
    <h3>{title}</h3>
    <iframe key={version} sandbox={code.js ? 'allow-scripts allow-forms' : code.html.includes('<form') ? 'allow-forms' : ''}
      title={title} referrerPolicy="no-referrer" srcDoc={preview(code)} />
    <button type="button" onClick={() => reset(version + 1)}>表示を初めに戻す</button>
  </div>
}

export type Draft = { input: string; choice?: number; graded?: boolean; checked?: boolean; seen?: boolean }
export function Lab({ lesson, draft, save, review }: {
  lesson: Lesson
  draft: Draft
  save: (patch: Partial<Draft>) => void
  review: (id: string) => void
}) {
  const [question, choices, key, why] = lesson.quiz
  const feedback = draft.checked ? check(lesson, draft.input) : null
  const sample = source(lesson)
  const practice = source(lesson, lesson.template)
  const goBack = <div className="lab-actions">
    <button type="button" onClick={() => document.getElementById('course-heading')?.focus()}>この節の説明を読み直す</button>
    <button type="button" onClick={() => review(lesson.review)}>復習する {pages.find(p => p.id === lesson.review)?.title}</button>
  </div>

  return <div className="lab">
    <section>
      <div className="lab-grid">
        <div><Code code={sample} /></div>
        <div>
          <h3>{lesson.edit ? '実行する前に考えてみよう' : '練習 結果を予想する'}</h3>
          <p>{lesson.predict}</p>
          {draft.seen ? <>
            <div id="sample-result" tabIndex={-1}><Output title="見本の実行結果" code={sample} /></div>
            <details className="material-details"><summary>答えと理由を読む</summary><p>{lesson.reason}</p></details>
          </> : <button className="solid" onClick={() => {
            save({ seen: true })
            requestAnimationFrame(() => document.getElementById('sample-result')?.focus())
          }}>見本を実行する</button>}
        </div>
      </div>
      {lesson.explore && <p><MaterialText>{lesson.explore}</MaterialText></p>}
      {(draft.seen || lesson.id === 'axes') && <CssDiagram id={lesson.id} />}
    </section>
    <section>
      <h2>理解を確かめる</h2>
      <fieldset><legend>{question}</legend>
        {choices.map((value, i) => <label key={value} className="lab-choice">
          <input type="radio" name="answer" checked={draft.choice === i}
            onChange={() => save({ choice: i, graded: false })} /> <code>{value}</code>
        </label>)}
      </fieldset>
      {lesson.edit && <details className="material-details"><summary>考え方のヒント</summary><p>{lesson.edit.quizHint}</p></details>}
      <button disabled={draft.choice === undefined} onClick={() => save({ graded: true })}>答え合わせ</button>
      <div role="status">{draft.graded && <p>{draft.choice === key ? '正解です。' : 'もう一度考えましょう。'}{why}</p>}</div>
      {draft.graded && draft.choice !== key && goBack}
    </section>
    <section id="lab-practice" tabIndex={-1}>
      <h2>{lesson.edit ? '一か所変えて試す' : 'コードを書いて試す'}</h2>
      <p>{lesson.task}</p>
      {lesson.edit
        ? <details className="material-details"><summary>ヒントを読む</summary><p>{lesson.edit.hint}</p></details>
        : <p className="lab-note">見本と同じ表記で、□ の部分だけを書きます。指定の形に合ったら下に結果が出ます。</p>}
      <div className="lab-grid">
        <div>{lesson.id === 'render'
          ? <><MaterialCode language="JavaScript" excerpt>{lesson.template.slice(lesson.template.indexOf('form.addEventListener'))}</MaterialCode>
            <details className="material-details"><summary>HTMLと関数を含む全体を読む</summary><Code code={practice} /></details></>
          : <Code code={practice} />}</div>
        <div>
          <form onSubmit={event => { event.preventDefault(); save({ checked: true }) }}>
            <label htmlFor="token">□ に入れるコード</label>
            {lesson.edit ? <select id="token" value={draft.input}
              onChange={event => save({ input: event.target.value, checked: false })}>
              <option value="">選んでください</option>
              {lesson.edit.choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}
            </select> : <input id="token" type="text" maxLength={80} autoComplete="off" spellCheck={false} value={draft.input}
              onChange={event => save({ input: event.target.value, checked: false })} />}
            <button className="solid">判定して実行する</button>
          </form>
          <div role="status">{feedback && <p>{feedback.state === 'correct' && (lesson.edit ? '正解です。' : '指定のコードが完成しました。確認する結果　')}{feedback.hint}</p>}</div>
          {feedback?.state === 'correct' && <>
            <Output title="実践の実行結果" code={source(lesson, feedback.code)} />
            <details className="material-details"><summary>完成したコード</summary><Code code={source(lesson, feedback.code)} /></details>
          </>}
          {feedback && feedback.state !== 'correct' && <>
            {goBack}
            <details className="material-details"><summary>解答例を確認する</summary><p><code>{lesson.accept[0]}</code> {lesson.result}</p></details>
          </>}
        </div>
      </div>
    </section>
  </div>
}

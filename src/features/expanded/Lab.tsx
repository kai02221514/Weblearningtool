import { useId, useRef, useState } from 'react'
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
export function Lab({ lesson, draft, save, review, canReview, onReread }: {
  lesson: Lesson
  draft: Draft
  save: (patch: Partial<Draft>) => void
  review: (id: string) => void
  canReview?: (id: string) => boolean
  onReread?: () => void
}) {
  const tokenId = useId()
  const sampleResult = useRef<HTMLDivElement>(null)
  const [question, choices, key, why] = lesson.quiz
  const feedback = draft.checked ? check(lesson, draft.input) : null
  const sample = source(lesson)
  const practice = source(lesson, lesson.template)
  const goBack = <div className="lab-actions">
    <button type="button" onClick={onReread ?? (() => document.getElementById('course-heading')?.focus())}>この節の説明を読み直す</button>
    {(!canReview || canReview(lesson.review)) && <button type="button" onClick={() => review(lesson.review)}>
      復習する {pages.find(p => p.id === lesson.review)?.title}
    </button>}
  </div>

  return <div className="lab">
    <section>
      <div className="lab-grid">
        <div><Code code={sample} /></div>
        <div>
          <h3>実行する前に考えてみよう</h3>
          <p><MaterialText>{lesson.predict}</MaterialText></p>
          {draft.seen ? <>
            <div ref={sampleResult} tabIndex={-1}><Output title="見本の実行結果" code={sample} /></div>
            <details className="material-details"><summary>答えと理由を読む</summary><p>{lesson.reason}</p></details>
          </> : <button className="solid" onClick={() => {
            save({ seen: true })
            requestAnimationFrame(() => sampleResult.current?.focus())
          }}>見本を実行する</button>}
        </div>
      </div>
      {lesson.explore && <p><MaterialText>{lesson.explore}</MaterialText></p>}
      {(draft.seen || lesson.id === 'axes') && <CssDiagram id={lesson.id} />}
    </section>
    <section>
      <h2>理解を確かめる</h2>
      <fieldset><legend><MaterialText>{question}</MaterialText></legend>
        {choices.map((value, i) => <label key={value} className="lab-choice">
          <input type="radio" name={tokenId} checked={draft.choice === i}
            onChange={() => save({ choice: i, graded: false })} /> <code>{value}</code>
        </label>)}
      </fieldset>
      <details className="material-details"><summary>考え方のヒント</summary><p>{lesson.edit.quizHint}</p></details>
      <button disabled={draft.choice === undefined} onClick={() => save({ graded: true })}>答え合わせ</button>
      <div role="status">{draft.graded && <p>{draft.choice === key ? '正解です。' : 'もう一度考えましょう。'}<MaterialText>{why}</MaterialText></p>}</div>
      {draft.graded && draft.choice !== key && goBack}
    </section>
    <section tabIndex={-1}>
      <h2>一か所変えて試す</h2>
      <p><MaterialText>{lesson.task}</MaterialText></p>
      <details className="material-details"><summary>ヒントを読む</summary><p>{lesson.edit.hint}</p></details>
      <div className="lab-grid">
        <div>{lesson.id === 'render'
          ? <><MaterialCode language="JavaScript" excerpt>{lesson.template.slice(lesson.template.indexOf('form.addEventListener'))}</MaterialCode>
            <details className="material-details"><summary>HTMLと関数を含む全体を読む</summary><Code code={practice} /></details></>
          : <Code code={practice} />}</div>
        <div>
          <form onSubmit={event => { event.preventDefault(); save({ checked: true }) }}>
            <label htmlFor={tokenId}>□ に入れるコード</label>
            <select id={tokenId} value={draft.input}
              onChange={event => save({ input: event.target.value, checked: false })}>
              <option value="">選んでください</option>
              {lesson.edit.choices.map(choice => <option key={choice} value={choice}>{choice}</option>)}
            </select>
            <button className="solid">判定して実行する</button>
          </form>
          <div role="status">{feedback && <p>{feedback.state === 'correct' && '正解です。'}{feedback.hint}</p>}</div>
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

import { useId } from 'react'
import { MaterialText } from '../../components/MaterialText'
import { introChecks } from './introReading'
import { formChecks } from './formReading'
import { eventChecks } from './eventReading'
import { listChecks } from './listReading'
import type { Draft } from './Lab'
import { pages } from './model'

type Check = {
  prompt: string
  choices: readonly string[]
  key: number
  why: string
  hint: string
  review: string
}

export const readingChecks: Record<string, Check> = {
  ...introChecks, ...formChecks, ...eventChecks, ...listChecks,
}

export function ReadingCheck({ item, draft, save, review }: {
  item: Check
  draft?: Draft
  save: (draft: Draft) => void
  review: (id: string) => void
}) {
  const groupName = useId()
  const correct = draft?.choice === item.key
  return <div className="lab">
    <section>
      <fieldset>
        <legend><MaterialText>{item.prompt}</MaterialText></legend>
        {item.choices.map((label, choice) => <label className="lab-choice" key={label}>
          <input type="radio" name={groupName} checked={draft?.choice === choice}
            onChange={() => save({ input: '', choice })} />
          <span><MaterialText>{label}</MaterialText></span>
        </label>)}
      </fieldset>
      <details className="material-details">
        <summary>ヒントを読む</summary>
        <p><MaterialText>{item.hint}</MaterialText></p>
      </details>
      <button disabled={draft?.choice === undefined}
        onClick={() => save({ input: '', choice: draft?.choice, graded: true })}>答え合わせ</button>
      <div role="status">{draft?.graded && <p>
        <strong>{correct ? '正解です。' : 'もう一度考えましょう。'}</strong>
        <MaterialText>{item.why}</MaterialText>
      </p>}</div>
      {draft?.graded && !correct && <button onClick={() => review(item.review)}>
        復習する {pages.find(p => p.id === item.review)?.title}
      </button>}
    </section>
  </div>
}

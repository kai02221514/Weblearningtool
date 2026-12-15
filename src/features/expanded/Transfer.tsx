import { useLayoutEffect, useRef, useState } from 'react'
import { MaterialCode } from '../../components/MaterialText'
import { checkPracticeSource } from '../practice/practiceSourceCheck'
import { createPracticePreviewDocument, createPracticeRuntimePreviewDocument } from '../practice/previewDocument'
import { pages } from './model'

export const projects = [
  {
    chapter: 4, title: '「期限」を押して入力を始められるようにする',
    task: '最初に見本を実行し、「期限」の文字を押してみてください。欄を直接押すと入力できますが、ラベルを押しても欄に移れません。入力した値を送る名前は day のままにして、ラベルの移動先を直します。',
    start: '<h1>提出予定</h1>\n<form>\n  <label for="day">期限</label>\n  <input id="due" name="day" required>\n  <button type="submit">登録</button>\n</form>',
    initialLine: 'for="day"',
    editLabel: 'ラベルの for の値だけを変更して、もう一度実行してください。',
    hint: '移動先の目印は、入力した値の名前と違っていても構いません。input の id を見つけましょう。',
    example: 'for="due"',
    why: 'ラベルから移る先は id が due の欄です。値を取り出すときには name の day を使います。',
    observe: '「期限」を押すとカーソルが現れます。空欄で「登録」を押したときに案内が出ることも確かめましょう。外部には送信しません。',
    review: ['id', '4.3', 'form'],
  },
  {
    chapter: 6, title: '「保存」と「取消」をまとめて中央に寄せる',
    task: 'まず、コードを変えずに「書き方を調べて実行する」を押して、ボタンの位置を確かめましょう。flex-start は主軸の始まりに寄せる指定で、この例では左端です。次に、二つのボタンの間隔を12pxに保ったまま、両方をまとめて枠の中央に寄せます。',
    start: `<div class="tools">
  <button>保存</button>
  <button>取消</button>
</div>
<style>
  .tools {
    box-sizing: border-box;
    width: 200px;
    padding: 8px;
    border: 2px solid navy;
    display: flex;
    gap: 12px;
    justify-content: flex-start;
    align-items: center;
  }
</style>`,
    editLabel: 'justify-content の値だけを変更して、もう一度実行してください。',
    initialLine: 'justify-content: flex-start;',
    hint: 'この見本では、ボタンが並ぶ左右の方向が主軸です。上下の位置は、交差軸に沿ってボタンをそろえる align-items で決まります。今回は主軸に沿って動かすので、align-items は変えません。',
    example: 'justify-content: center;',
    why: 'flex-start のときは、ボタンが左に寄り、余った幅は右に残ります。center にすると余った幅が左右に等しく分かれます。ボタン同士の間隔は gap で決まるので、12px のままです。',
    observe: '「保存」の左と「取消」の右に同じだけ空きがありますか。枠線の太さと内側の余白を変えずに、二つのボタンが中央に移ったかを見比べましょう。',
    review: ['class', 'select', 'width', 'flex', 'axes'],
  },
  {
    chapter: 10, title: '未完了の用事だけを取り出す',
    task: '三件のうち「掃除」だけが完了しています。まず見本を実行して、何件と出るか、最初の用事が何かを確かめましょう。次に、まだ済んでいない用事だけを数えるように変えます。',
    initialLine: 'task.done === true',
    editLabel: 'if の条件で、done と比べる値だけを変えてください。',
    hint: 'pending は条件に合う用事の名前を順に配列へ加えます。「返却」と「散歩」の done はどちらも同じ値です。',
    start: `<p id="result"></p>
<script>
const plans = [
  { title: "掃除", done: true },
  { title: "返却", done: false },
  { title: "散歩", done: false }
];
function pending(tasks) {
  const names = [];
  for (const task of tasks) {
    if (task.done === true) {
      names.push(task.title);
    }
  }
  return names;
}
const names = pending(plans);
document.querySelector("#result").textContent =
  names.length + "件／" + names[0];
</script>`,
    example: 'task.done === false',
    why: 'done が false のときだけ名前を加えます。関数が返す配列には「返却」「散歩」の順に名前が入るので、長さは2、先頭は「返却」です。',
    observe: '表示が「1件／掃除」から「2件／返却」に変わります。どの用事が条件に合ったか、配列を上からたどって確かめましょう。',
    review: ['branch', 'function', 'update', 'push', 'each'],
  },
]

export function Transfer({ project, value, save, review, canReview }: {
  project: typeof projects[number]
  value?: string
  save: (code: string) => void
  review: (id: string) => void
  canReview?: (id: string) => boolean
}) {
  const code = value ?? project.start
  const [run, setRun] = useState<{ channel: string; issues: ReturnType<typeof checkPracticeSource> }>()
  const [runtime, setRuntime] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const js = project.chapter === 10
  useLayoutEffect(() => {
    if (!run || !js) return
    const receive = (event: MessageEvent) => {
      if (event.origin !== 'null' || !frame.current || event.source !== frame.current.contentWindow
        || event.data?.type !== 'practice-preview-error' || event.data.channel !== run.channel) return
      setRuntime('実行中にエラーが出ました。関数が配列を返しているか、変数名とプロパティ名が合っているか確認しましょう。')
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [run, js])

  return <details className="material-details transfer" open={value !== undefined}>
    <summary>応用課題（任意） · {project.title}</summary>
    <p>{project.task}</p>
    {project.hint && <details className="material-details">
      <summary>ヒントを読む</summary>
      <p>{project.hint}</p>
    </details>}
    <label htmlFor="project">{project.editLabel}</label>
    <textarea id="project" rows={Math.min(18, code.split('\n').length + 4)} spellCheck={false} maxLength={12000}
      value={code} onChange={e => { save(e.target.value); setRun(undefined); setRuntime('') }} />
    <button type="button" disabled={!code.trim()} onClick={() => {
      setRuntime('')
      setRun({ channel: crypto.randomUUID(), issues: checkPracticeSource(code) })
    }}>書き方を調べて実行する</button>
    <div role="status">
      {run?.issues.map((issue, index) => <p key={index}>{issue.line}行目 · {issue.message}</p>)}
      {runtime && <p>{runtime}</p>}
    </div>
    {run && !run.issues.some(i => i.blocksCompletion) &&
      <iframe ref={frame} key={run.channel} title="応用課題の結果" referrerPolicy="no-referrer"
        sandbox={js ? 'allow-scripts' : project.chapter === 4 ? 'allow-forms' : ''}
        srcDoc={js ? createPracticeRuntimePreviewDocument(code, run.channel) : createPracticePreviewDocument(code)} />}
    <p>自動チェックは一部の書き方に限ります。次の結果と自分で比べてください。</p>
    <p>{project.observe}</p>
    <div className="lab-actions">{project.review.filter(id => !canReview || canReview(id)).map(id => <button type="button" key={id} onClick={() => review(id)}>
      復習 · {pages.find(p => p.id === id)?.title}</button>)}</div>
    <details className="material-details"><summary>記入例と理由</summary>
      <MaterialCode language={js ? 'JavaScript' : project.chapter === 4 ? 'HTML' : 'CSS'}>{project.example}</MaterialCode>
      <p>{project.why}</p>
    </details>
  </details>
}

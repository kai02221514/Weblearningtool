import { useLayoutEffect, useRef, useState } from 'react'
import { MaterialCode } from '../../components/MaterialText'
import { checkPracticeSource } from '../practice/practiceSourceCheck'
import { createPracticePreviewDocument, createPracticeRuntimePreviewDocument } from '../practice/previewDocument'
import { pages } from './model'

export const projects = [
  {
    chapter: 4, title: '期限を入力するフォームを作る',
    task: '見出しの下に label と input を自分で書きます。ラベルは「期限」、入力欄の id は due、name は day とし、入力を必須にします。',
    start: '<h1>提出予定</h1>\n<form>\n  <!-- ここに書く -->\n  <button type="submit">登録</button>\n</form>',
    example: '<label for="due">期限</label>\n<input id="due" name="day" required>',
    why: 'for が参照するのは due、送信データを読む名前は day です。',
    observe: '「期限」を押すと欄に移り、空のまま登録すると案内が出ます。name はコードで確認します。外部送信は行いません。',
    review: ['tags', 'form', 'id'],
  },
  {
    chapter: 5, title: '「保存」と「取消」をまとめて中央に寄せる',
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
    chapter: 8, title: '未完了の用事だけを取り出す',
    task: 'pending の中を書きます。空の配列を用意し、for...of で一件ずつ調べ、done が false のときだけ title を配列に加えます。最後に配列を返します。',
    start: `<p id="result"></p>
<script>
const plans = [
  { title: "掃除", done: true },
  { title: "返却", done: false },
  { title: "散歩", done: false }
];
function pending(tasks) {
  // ここに書く
}
const names = pending(plans);
document.querySelector("#result").textContent =
  names.length + "件／" + names[0];
</script>`,
    example: 'const names = [];\nfor (const task of tasks) {\n  if (task.done === false) {\n    names.push(task.title);\n  }\n}\nreturn names;',
    why: '名前だけを追加するため、返された配列の先頭は最初に見つけた未完了の用事の名前です。',
    observe: '「2件／返却」が出ます。次に返却の done を true に変えると「1件／散歩」になります。',
    review: ['branch', 'function', 'update', 'push', 'each'],
  },
]

export function Transfer({ project, value, save, review }: {
  project: typeof projects[number]
  value?: string
  save: (code: string) => void
  review: (id: string) => void
}) {
  const code = value ?? project.start
  const [run, setRun] = useState<{ channel: string; issues: ReturnType<typeof checkPracticeSource> }>()
  const [runtime, setRuntime] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const js = project.chapter === 8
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
    <label htmlFor="project">{project.editLabel ?? '「ここに書く」の行を置き換えます'}</label>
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
    <div className="lab-actions">{project.review.map(id => <button key={id} onClick={() => review(id)}>
      復習 · {pages.find(p => p.id === id)?.title}</button>)}</div>
    <details className="material-details"><summary>記入例と理由</summary>
      <MaterialCode language={js ? 'JavaScript' : project.chapter === 4 ? 'HTML' : 'CSS'}>{project.example}</MaterialCode>
      <p>{project.why}</p>
    </details>
  </details>
}

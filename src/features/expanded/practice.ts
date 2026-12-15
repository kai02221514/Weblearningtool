import { tenPracticeKind } from '../../domain/tenCurriculum'
import type { ExperimentPracticeErrorId } from '../practice/experimentErrorChecks'
import { chapters } from './model'
import {
  definePractice, getExperimentPracticeChallenge, practicePage, previewCondition,
  type ExperimentPracticeChallengeDefinition,
} from '../practice/experimentPracticeChallenges'

const layoutPractice = definePractice({
  nodeId: 'css-912',
  title: '横に並ぶボタンの間を空ける',
  description: '「前へ」と「次へ」がくっついています。「前へ」の位置を変えずに、ボタンの間だけを24px空けましょう。',
  learningObjective: 'Flexboxで並べた子要素の間隔を、親要素のgapで調整できます。',
  initialCode: practicePage('ページの移動', `    <div class="tools">
      <button>前へ</button>
      <button>次へ</button>
    </div>`, `    <style>
      .tools { display: flex; }
      button { gap: 24px; }
    </style>`),
  editSteps: [
    { target: 'button { gap: 24px; }', action: 'この行の `button` を、二つのボタンを囲む要素のセレクタに書き換えます。' },
  ],
  previewSteps: [
    '「前へ」と「次へ」が左からこの順に並び、「前へ」の左側に余白が増えていないか見ます。',
    'ボタンの間に空きができたら、コードでその間隔が `24px` になっているか確かめます。',
  ],
  completionConditions: [
    previewCondition('button-gap', '二つのボタンは横並びのまま、間だけが24px空いている'),
  ],
  hints: ['6.4の見本で `display: flex;` と `gap` を指定したのは、親要素と子要素のどちらでしたか。'],
  acceptedSolutionConditions: ['親の `div` には `class="tools"` が付いているので、`.tools { gap: 24px; }` と書けます。'],
})

const redrawPractice = definePractice({
  nodeId: 'js-940',
  title: '一覧を作り直すときに、前の表示を消す',
  description: '配列に「買い物」を加えて一覧を作り直すと、「返却」が二度表示されます。配列の順に、用事が一件ずつ並ぶように直しましょう。',
  learningObjective: '配列に用事を残したまま、画面の一覧だけを空にして描き直せます。',
  initialCode: practicePage('用事の一覧', `    <ul id="tasks"></ul>
    <script>
      const list = document.querySelector("#tasks");
      const tasks = ["返却"];

      function draw() {
        // 一覧を作り直す準備
        for (const title of tasks) {
          const item = document.createElement("li");
          item.textContent = title;
          list.append(item);
        }
      }

      draw();
      tasks.push("買い物");
      draw();
    </script>`),
  editSteps: [
    { target: '// 一覧を作り直す準備', cursor: 'select', action: 'このメモを、繰り返しの前に一覧の表示を空にする一行に置き換えます。' },
  ],
  previewSteps: ['「返却」「買い物」の順に二件だけ並び、「返却」が重複していないか確かめます。'],
  completionConditions: [
    previewCondition('redraw-list', '「返却」「買い物」の順に一件ずつ表示されている'),
  ],
  hints: ['10.4の `draw()` の最初の一行に注目します。用事を残す配列は `tasks`、表示する一覧は `list` です。'],
  acceptedSolutionConditions: ['`list.textContent = "";` と書くと、配列を変えずに一覧だけを空にできます。'],
})

// Start from the same complete page as the editor's diagnostics. Prefill all
// but the one change the learner is practising, without mutating the catalog.
export function chapterPractice(number: number): ExperimentPracticeChallengeDefinition | undefined {
  if (tenPracticeKind(number) !== 'editor') return
  // These chapters share their reading sources with chapters 5 and 9, but have their own exercises.
  if (number === 6) return layoutPractice
  if (number === 10) return redrawPractice
  const id = chapters[number - 1].node.id
  const original = getExperimentPracticeChallenge(id)
  if (!original) throw new Error('Missing practice for chapter ' + number)
  const { initialCode, editSteps } = original
  switch (id) {
    case 'html-810':
      return {
        ...original,
        title: '見出しの下に説明を一段落加える',
        description: 'タブの題名と見出しは書いてあります。見出しの下のメモを一行の説明に置き換えましょう。',
        initialCode: initialCode.replace('<!-- titleを書く -->', '<title>用事メモ</title>')
          .replace('<!-- h1を書く -->', '<h1>今日のやること</h1>'),
        editSteps: [editSteps[2]],
      }
    case 'html-840':
      return { ...original, description: '「見本を読む」の下にもう一件加えます。新しい用事にも箇条書きの点が付くようにしましょう。' }
    case 'html-880':
      return { ...original, title: '入力した用事に送信用の名前を付ける' }
    case 'css-811':
      return {
        ...original,
        description: '「見本を読む」だけを紺色にして、文字の周りに余白を付けます。二つの指定が両方とも効くように直しましょう。',
        hints: ['5.3で使った書き方を思い出しましょう。波括弧の中では、改行だけでは一つ目の宣言がどこで終わるか伝わりません。'],
      }
    case 'js-810':
      return { ...original, description: '用事を入力しても、「文字を表示」を押したときに段落に写りません。入力欄の目印と、それを探す行を見比べましょう。' }
    case 'js-820':
      return {
        ...original,
        description: '「追加」を押しても、入力欄でEnterキーを押しても、同じページに結果を残せるようにします。送信を受け取る関数は登録済みです。',
        initialCode: initialCode.replace('submitButton.addEventListener("click"', 'taskForm.addEventListener("submit"'),
        editSteps: [editSteps[1]],
        hints: ['送信の情報を受け取る引数は `event` です。標準の動作を取り消す書き方を見本17で確認できます。', 'プレビューでは外部への送信が制限されます。画面が移らない場合も、8.4で使った取り消しの一行を確かめましょう。'],
      }
    case 'js-830':
      return {
        ...original,
        description: '「追加」を押しても一覧に用事が増えません。入力した値を受け取れるように、取り出すときのキーを一か所直します。',
        initialCode: initialCode.replace('item.innerHTML', 'item.textContent'),
        editSteps: [editSteps[0]],
        hints: ['項目が増えないときは、入力欄の `name` と `get` に渡す名前を比べます。記号だけが消えるときは、9.4で `item.textContent` に文字を入れた行を見直しましょう。', original.hints[1]],
      }
    default: return original
  }
}

export const practiceExamples: Record<string, string> = {
  'html-810': 'tags', 'html-840': '3.4', 'html-880': '4.3', 'css-811': '5.3',
  'css-912': 'flex', 'js-810': '6.3', 'js-820': '7.4', 'js-830': '8.2', 'js-940': 'render',
}

export function practiceReview(nodeId: string, from: number, errorId?: ExperimentPracticeErrorId) {
  // When the element is missing, the editor reports both the null lookup
  // and the more specific selector mismatch. Each has its own explanation.
  if (from === 7 && nodeId === 'js-810' && !errorId) return '6.5'
  if (errorId === 'E_EXP_JS_EVENT_BINDING') return '7.2'
  if (errorId === 'E_EXP_JS_HTML_OUTPUT') return '8.4'
  if (from === 7 && nodeId === 'html-880') return 'id'
  if (from === 8 && nodeId === 'html-880') return 'form'
  return practiceExamples[nodeId] ?? '1.1'
}

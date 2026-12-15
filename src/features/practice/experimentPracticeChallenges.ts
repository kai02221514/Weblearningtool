import type { PracticeChallengeDefinition, PracticeCompletionCondition, PracticeEvaluationResult } from './types'
import type { EXPERIMENT_INTRO_ID, ExperimentNodeId } from '../../domain/experimentCurriculum'
import { evaluateDocumentStructure } from './evaluatePractice'
import { EXPERIMENT_PRACTICE_ERRORS, type ExperimentPracticeErrorMapping } from './experimentErrorChecks'

type ExperimentPracticeNodeId = Exclude<ExperimentNodeId, typeof EXPERIMENT_INTRO_ID> | 'css-912' | 'js-940'
type ExperimentExpectedError = Pick<ExperimentPracticeErrorMapping, 'errorId' | 'label' | 'srk'>

export interface ExperimentPracticeChallengeDefinition
  extends Omit<PracticeChallengeDefinition, 'practiceId' | 'nodeId' | 'expectedErrors' | 'requirements'> {
  practiceId: `practice-${ExperimentPracticeNodeId}`
  nodeId: ExperimentPracticeNodeId
  expectedErrors: readonly ExperimentExpectedError[]
  editSteps: readonly {
    target: string
    action: string
    cursor?: 'select' | 'after'
  }[]
  previewSteps: readonly string[]
}

type ChallengeContent = Omit<ExperimentPracticeChallengeDefinition, 'practiceId' | 'expectedErrors' | 'sourceReferences'>

function page(title: string, body: string, head = ''): string {
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8">
    <title>${title}</title>${head ? `\n${head}` : ''}
  </head>
  <body>
${body}
  </body>
</html>`
}

const taskInput = '      <input type="text" id="task-text" name="task" required>'
const form = `    <form id="task-form">
      <label for="task-text">やること</label>
${taskInput}
      <button type="submit" id="task-submit">追加</button>
    </form>`

const show = (id: string, label: string): PracticeCompletionCondition => ({ id, label, mode: 'display-only' })
const structure = (id: string, label: string): PracticeCompletionCondition => ({ id, label, mode: 'limited-automatic' })

function challenge(content: ChallengeContent): ExperimentPracticeChallengeDefinition {
  return {
    practiceId: `practice-${content.nodeId}`,
    ...content,
    expectedErrors: EXPERIMENT_PRACTICE_ERRORS.filter(error => error.nodeId === content.nodeId),
    sourceReferences: { materialSections: [content.learningObjective], quizQuestionIds: [] },
  }
}

export { challenge as definePractice, page as practicePage, show as previewCondition }

const challenges = [
  challenge({
    nodeId: 'html-810',
    title: 'やることリストのページに題名・見出し・段落を書く',
    description: '3つのメモを <!-- から --> まで記号ごと置き換えます。好きな文章を開始タグと終了タグで囲みましょう。',
    learningObjective: '文書の題名は head に、見出しと段落は body に書きます。',
    initialCode: `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8">
    <!-- titleを書く -->
  </head>
  <body>
    <!-- h1を書く -->
    <!-- pを書く -->
  </body>
</html>`,
    editSteps: [
      { target: '<!-- titleを書く -->', cursor: 'select', action: '「用事メモ」など、タブの題名を `title` で囲みます。' },
      { target: '<!-- h1を書く -->', cursor: 'select', action: '「今日のやること」など、ページの見出しを `h1` で囲みます。' },
      { target: '<!-- pを書く -->', cursor: 'select', action: '「予定を一つずつ確かめます。」など、説明の文を `p` で囲みます。' },
    ],
    previewSteps: [
      '見出しの下に説明の段落が表示されるか見ます。',
      'この画面のタブ名は変わりません。題名はコードの `head` の中で確認します。',
    ],
    completionConditions: [
      structure('doctype-first', '文書の先頭に <!doctype html> がある'),
      structure('head-before-body', 'html の中で head の次に body がある'),
      structure('title-in-head', 'head の中の title に題名が書かれている'),
      structure('heading-text', 'body の中の h1 に見出しが書かれている'),
      structure('paragraph-in-body', 'body の中の p に説明が書かれている'),
      show('preview-content', 'プレビューに見出しがあり、その下に説明の段落が表示される'),
    ],
    acceptedSolutionConditions: ['見本03で、`head` にある `title` と、`body` にある `h1`、`p` を探しましょう。'],
    hints: ['`<!--` と `-->` で囲んだ部分はコメントです。この中にタグを書いても表示されないので、記号が残っていないか確かめましょう。'],
  }),
  challenge({
    nodeId: 'html-840',
    title: 'やることをリストで表示する',
    description: '「見本を読む」の下に、「本を返す」などの用事をもう1件加えます。',
    learningObjective: 'ul の中に、用事を1件ずつ li で書きます。',
    initialCode: page('やることリスト', `    <h1>やること</h1>
    <ul id="task-list">
      <li>見本を読む</li>
      <!-- liを1つ追加する -->
    </ul>`),
    editSteps: [
      { target: '<!-- liを1つ追加する -->', cursor: 'select', action: 'すぐ上の行を手本に、メモ全体を新しい用事の `li` に置き換えます。' },
    ],
    previewSteps: ['「見本を読む」のすぐ下に2件目が並び、両方の先頭に点が付くか見ます。'],
    completionConditions: [show('preview-list', '「見本を読む」と追加した用事がこの順に並び、それぞれの先頭に点が付く')],
    acceptedSolutionConditions: ['2件目の文章は自由です。1件目と同じ `ul` の中に書きます。'],
    hints: ['用事を1件ずつ `<li>` と `</li>` で囲みます。'],
  }),
  challenge({
    nodeId: 'html-880',
    title: '「やること」の入力欄に値を取り出すためのキーを付ける',
    description: '入力した用事を task というキーで取り出せるように、input の行だけを編集します。',
    learningObjective: 'ラベルから欄に移るための目印と、入力値を取り出すキーを使い分けます。',
    initialCode: page('入力フォーム', `    <h1>やることを入力</h1>
${form.replace(' name="task"', '')}`),
    editSteps: [
      { target: 'id="task-text"', cursor: 'after', action: 'この後ろにキーを指定する属性を加え、前後を半角スペースで区切ります。' },
    ],
    previewSteps: [
      '「やること」を押すと入力欄にカーソルが移ります。',
      '空欄で「追加」を押すと入力を促す案内が出ます。',
      'この2つはキーがなくても動きます。キーが `task` かどうかは `input` の行で確かめます。',
    ],
    completionConditions: [
      show('label-target', 'ラベルを押すと入力欄にカーソルが移る'),
      show('required-input', '空欄のまま追加すると、ブラウザーが入力を促す'),
      show('name-task', '入力欄の id を保ったまま、キーに task を指定したことをコードで確かめた'),
    ],
    acceptedSolutionConditions: ['`input` の開始タグに `name="task"` を加えます。'],
    hints: ['ラベルの `for` と欄の `id` はすでに一致しています。4.3節でキーを決めた属性を探しましょう。'],
  }),
  challenge({
    nodeId: 'css-811',
    title: 'リストの項目に色と余白を付ける',
    description: '「見本を読む」のクラス名を手がかりに、色と余白を指定する CSS を直します。',
    learningObjective: 'クラス名から対象のルールを探し、二つの宣言を区切ります。',
    initialCode: page('リストの見た目', `    <h1>やること</h1>
    <ul>
      <li class="task">見本を読む</li>
      <li>調べたことを書く</li>
    </ul>`, `    <style>
      .task {
        color: navy
        padding: 0.5rem;
      }
    </style>`),
    editSteps: [
      { target: 'color: navy', cursor: 'after', action: '値は変えずに、次の `padding` と区切る記号を行末に1つ加えます。' },
    ],
    previewSteps: ['「見本を読む」だけが濃い青になり、点と文字の間隔が「調べたことを書く」より広くなるか比べます。'],
    completionConditions: [show('preview-styled', '「見本を読む」だけが濃い青になり、点と文字の間が二件目より広い')],
    acceptedSolutionConditions: ['プロパティと値の間にはコロン、続く宣言との間にはセミコロンを書きます。'],
    hints: ['`class="task"` に対応するセレクターは `.task` です。'],
  }),
  challenge({
    nodeId: 'js-810',
    title: '「文字を表示」を押した時点の用事を段落に表示する',
    description: '「文字を表示」を押しても用事が段落に写りません。入力欄を探す JavaScript の1行を直します。',
    learningObjective: 'id で入力欄を見つけ、ボタンを押した時点の値が表示されることを確かめます。',
    initialCode: page('入力のプレビュー', `    <h1>入力のプレビュー</h1>
    <form id="task-form">
      <label for="task-text">やること</label>
${taskInput}
      <button type="button" id="show-task">文字を表示</button>
    </form>
    <p id="task-preview"></p>
    <script>
      const taskInput = document.querySelector("#task-txt");
      const taskPreview = document.querySelector("#task-preview");
      const previewButton = document.querySelector("#show-task");

      // ボタンを押した後に動く処理です。登録の書き方は次の単元で学びます。
      previewButton.addEventListener("click", () => {
        taskPreview.textContent = taskInput.value;
      });
    </script>`),
    editSteps: [
      { target: '#task-txt', action: '`#` の後ろを `input` の `id` と同じつづりに直します。' },
    ],
    previewSteps: [
      '「本を返す」と入力して「文字を表示」を押すと、段落にも「本を返す」と出ます。',
      '欄を「水をやる」に書き換えます。段落はもう一度ボタンを押したときに「水をやる」に変わります。',
    ],
    completionConditions: [show('preview-value', '入力し直しても段落には「本を返す」が残り、もう一度押すと「水をやる」に変わる')],
    acceptedSolutionConditions: ['`id="task-text"` の欄は `#task-text` で選びます。'],
    hints: ['`taskInput` は見本16の `field` に当たります。`querySelector` の指定を1文字ずつ比べましょう。'],
  }),
  challenge({
    nodeId: 'js-820',
    title: '「追加」のクリックとEnterキーで同じメッセージを表示する',
    description: 'フォームの送信を1つのリスナーで受け取り、同じページにメッセージを表示します。',
    learningObjective: 'フォームの送信を受け取り、ページの移動を取り消してメッセージを表示します。',
    initialCode: page('送信イベント', `    <h1>送信イベント</h1>
${form}
    <p id="task-message" role="status"></p>
    <script>
      const taskForm = document.querySelector("#task-form");
      const submitButton = document.querySelector("#task-submit");
      const taskMessage = document.querySelector("#task-message");

      submitButton.addEventListener("click", (event) => {
        // ここでフォームの標準送信を取り消す
        taskMessage.textContent = "送信イベントを受け取りました";
      });
    </script>`),
    editSteps: [
      { target: 'submitButton.addEventListener', action: '登録先をフォームに、`"click"` を送信のイベント名に変えます。' },
      { target: '// ここでフォームの標準送信を取り消す', cursor: 'select', action: '`//` から行末まではメモです。`//` も含めて、ページ移動を止める1行に置き換えます。' },
    ],
    previewSteps: [
      '「本を返す」と入力して「追加」を押すと、「送信イベントを受け取りました」と出ます。',
      'もう一度「プレビューを実行」を押して表示を消します。「本を返す」と入力し、変換を確定してから Enter を押して、同じ文が出るか見ます。',
    ],
    completionConditions: [
      show('preview-submit', '「追加」と Enter を別々に試し、どちらでも同じページに「送信イベントを受け取りました」と出る'),
      show('submit-code', 'フォームへの登録と、既定の動作を取り消す行をコードでも確かめた'),
    ],
    acceptedSolutionConditions: ['`taskForm` に `"submit"` を登録し、メッセージを表示する前に `event.preventDefault();` を書きます。'],
    hints: [
      '`taskForm` がフォーム、`submitButton` がボタンです。Enter でもボタンのクリックが起きることがあります。',
      'プレビューでは外部への送信が制限されます。画面が移らないときも、7.4節の取り消しの一行を確かめましょう。',
    ],
  }),
  challenge({
    nodeId: 'js-830',
    title: '入力した用事をやることリストの末尾に追加する',
    description: '「追加」を押すたびに一覧の末尾に用事が1件増えるよう、JavaScript の2か所を直します。',
    learningObjective: 'フォームから値を取り出し、前の用事を残して新しい li に文字を入れます。',
    initialCode: page('ミニTodo', `    <h1>やること</h1>
${form}
    <ul id="task-list"></ul>
    <script>
      const taskForm = document.querySelector("#task-form");
      const taskList = document.querySelector("#task-list");

      taskForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const title = new FormData(taskForm).get("text");
        if (typeof title !== "string" || title.trim() === "") return;

        const item = document.createElement("li");
        item.innerHTML = title.trim();
        taskList.append(item);
        taskForm.reset();
      });
    </script>`),
    editSteps: [
      { target: 'get("text")', action: '引用符の中を入力欄の `name` と同じ値にします。' },
      { target: 'item.innerHTML', action: 'ドットの右側に、文字をそのまま表示するプロパティ名を書きます。' },
    ],
    previewSteps: [
      '「本を返す」、次に「`<b>見本</b>`」と入力し、その都度「追加」を押します。欄が空に戻り、2件目には記号も表示されます。',
      '空欄のまま「追加」を押し、次にスペースだけを入れてもう一度押します。一覧は2件のままです。',
    ],
    completionConditions: [
      show('preview-appended', '追加のたびに入力欄が空に戻る'),
      show('preview-text-only', '「本を返す」の下に「<b>見本</b>」が記号ごと並ぶ'),
      show('preview-reject-blank', '空欄や空白だけなら2件のまま'),
    ],
    acceptedSolutionConditions: ['`get` には `name` の値 `"task"` を渡します。`item.textContent` に `title.trim()` の結果を入れます。'],
    hints: [
      '1件も増えないときは8.2節の `get` に渡す名前を、記号が消えたときは8.4節の `item` に文字を入れる行を見直しましょう。',
      'スペースだけのときは追加する前に処理が終わります。見本19のような独自の案内はこの課題では不要です。',
    ],
  }),
]

export function getExperimentPracticeChallenge(nodeId: string): ExperimentPracticeChallengeDefinition | undefined {
  return challenges.find(challenge => challenge.nodeId === nodeId)
}

export function evaluateExperimentPracticeCode(
  challenge: ExperimentPracticeChallengeDefinition,
  code: string,
): PracticeEvaluationResult | null {
  const structureChecks = challenge.nodeId === 'html-810' ? evaluateDocumentStructure(code) : null
  if (challenge.nodeId === 'html-810' && !structureChecks) return null
  const conditionResults = challenge.completionConditions.map(condition => ({
    ...condition,
    passed: condition.mode === 'display-only' ? null : structureChecks?.[condition.id] === true,
  }))
  return {
    conditionResults,
    automaticChecksPassed: conditionResults.every(condition => condition.passed !== false),
    note: structureChecks
      ? 'HTMLの構造を確認しました。見た目はプレビューで確認してください。'
      : 'チェックの案内を確認し、プレビューで完了条件を確かめてください。',
  }
}

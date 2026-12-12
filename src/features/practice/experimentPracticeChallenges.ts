import type { PracticeChallengeDefinition, PracticeCompletionCondition, PracticeEvaluationResult } from './types'
import { evaluatePracticeCode } from './evaluatePractice'
import { EXPERIMENT_PRACTICE_ERRORS, type ExperimentPracticeErrorMapping } from './experimentErrorChecks'

type ExperimentPracticeNodeId =
  | 'html-800' | 'html-810' | 'html-840' | 'html-880' | 'css-811' | 'js-810' | 'js-820' | 'js-830'
type ExperimentExpectedError = Pick<ExperimentPracticeErrorMapping, 'errorId' | 'label' | 'srk'>

export interface ExperimentPracticeChallengeDefinition
  extends Omit<PracticeChallengeDefinition, 'practiceId' | 'nodeId' | 'expectedErrors'> {
  practiceId: `practice-${ExperimentPracticeNodeId}`
  nodeId: ExperimentPracticeNodeId
  expectedErrors: readonly ExperimentExpectedError[]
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

const challenges = [
  challenge({
    nodeId: 'html-800',
    title: 'やることページの見出しを決める',
    description: 'やることをまとめるページに、自分で考えた見出しを付けます。',
    learningObjective: '見出しと説明の段落を、タグの組で見分けます。',
    initialCode: page('やることページ', `    <h1></h1>
    <p>このページに、やることをまとめます。</p>`),
    requirements: [
      'ひな形の下の方で、説明の段落のすぐ上にある空の見出しを探します。',
      '見出しの文字だけを入れます。上の方の設定と、説明の文章はそのまま残します。',
    ],
    completionConditions: [
      structure('heading-text', '本文の h1 に文字が入っている'),
      show('heading-preview', '自分で付けた見出しの下に、元の説明が段落として表示される'),
    ],
    acceptedSolutionConditions: ['見出しは自由です。例えば「今週の用事」と書けます。'],
    hints: ['<h1>と</h1>の間に文字を入れます。'],
  }),
  challenge({
    nodeId: 'html-810',
    title: '文書の骨組みに題名と本文を入れる',
    description: 'タブに使う題名と、ページを開いた人が読む説明を一つずつ書きます。',
    learningObjective: '文書の情報と本文を、それぞれの役割に合う場所に置きます。',
    initialCode: `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="utf-8">
    <!-- titleを書く -->
  </head>
  <body>
    <!-- pを書く -->
  </body>
</html>`,
    requirements: [
      '先頭の宣言や head、body の順序は保ち、二つのメモをそれぞれ <!-- から --> まで記号ごと置き換えます。',
      '一つ目には文書の題名、二つ目には説明の段落を、それぞれ開始タグと終了タグで囲んで書きます。',
      '題名はコードで、説明はプレビューで確かめます。この画面のタブ名は変わりません。',
    ],
    completionConditions: [
      structure('doctype-first', '文書の先頭にDOCTYPEがある'),
      structure('head-before-body', 'htmlの中でheadの次にbodyがある'),
      structure('title-in-head', 'headに空でないtitleがある'),
      structure('paragraph-in-body', 'bodyに空でないpがある'),
      show('preview-content', 'プレビューには説明の段落だけが表示される'),
    ],
    acceptedSolutionConditions: ['titleとpの文章は自由'],
    hints: ['見本03で head の中の title と body の中の p を探しましょう。メモの記号が残ると、中に書いたタグは働きません。'],
  }),
  challenge({
    nodeId: 'html-840',
    title: 'やることをリストで表示する',
    description: '箇条書きで、順番を問わないやることの一覧を作ります。',
    learningObjective: 'ulとliの関係を理解し、項目を追加できる形にする。',
    initialCode: page('やることリスト', `    <h1>やること</h1>
    <ul id="task-list">
      <li>見本を読む</li>
      <!-- liを1つ追加する -->
    </ul>`),
    requirements: [
      '「見本を読む」を一件目に残し、同じ一覧の末尾に自分の用事を一件加えます。',
      'メモの <!-- から --> までを新しい一件分のコードに置き換え、点がいくつ付くか数えます。',
    ],
    completionConditions: [show('preview-list', '「見本を読む」と自分の用事がこの順に並び、それぞれの先頭に点が付く')],
    acceptedSolutionConditions: ['liの文章は自由。ulの開始タグと終了タグの内側に書く'],
    hints: ['項目ごとに<li>と</li>で囲みます。'],
  }),
  challenge({
    nodeId: 'html-880',
    title: '名前付きの入力欄を用意する',
    description: '「やること」の欄に入力した値を、task というキーで取り出せるようにします。',
    learningObjective: 'ラベルから欄に移るための目印と、入力値を取り出すキーを使い分けます。',
    initialCode: page('入力フォーム', `    <h1>やることを入力</h1>
${form.replace(' name="task"', '')}`),
    requirements: [
      'input の行にキーを指定する属性を一つ加えます。今ある id や required、ラベル、ボタンはそのまま残します。',
      'プレビューで「やること」を押し、次に空欄のまま「追加」を押します。',
      'この二つの動作はキーがなくても試せます。キーが付いたかは input の行で確かめます。',
    ],
    completionConditions: [
      show('label-target', 'ラベルを押すと入力欄にカーソルが移る'),
      show('required-input', '空欄のまま追加すると、ブラウザーが入力を促す'),
      show('name-task', '入力欄の id を保ったまま、キーに task を指定したことをコードで確かめた'),
    ],
    acceptedSolutionConditions: ['input の開始タグの中に、半角スペースで区切って name="task" を加えます。'],
    hints: ['ラベルの for と欄の id はすでに一致しています。4.3節でキーを決めた属性を探しましょう。'],
  }),
  challenge({
    nodeId: 'css-811',
    title: 'リストの項目に色と余白を付ける',
    description: '「見本を読む」に指定した色と余白が、どちらも反映されません。CSS の記号を一つ補って直します。',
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
    requirements: [
      '「見本を読む」の class を読み、上の style の中から対応するルールを探します。',
      '色や余白の値は変えず、二つの宣言の間を直します。',
      '「調べたことを書く」と比べて、文字色と、箇条書きの点から文字までの間隔を確かめます。',
    ],
    completionConditions: [show('preview-styled', '「見本を読む」だけが濃い青になり、点と文字の間が二件目より広い')],
    acceptedSolutionConditions: ['.taskの中でcolor: navyとpadding: 0.5remを別々の宣言として書く'],
    hints: ['class="task"に対応するCSSの選択範囲は.taskです。', 'プロパティと値にはコロン、続く宣言との間にセミコロンを書きます。'],
  }),
  challenge({
    nodeId: 'js-810',
    title: '入力中の文字をプレビューする',
    description: '「文字を表示」を押しても、入力した用事が段落に写りません。入力欄を探す指定を直します。',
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
    requirements: [
      '入力欄の id と、script の中で taskInput を作る行を見比べます。直すのはその行のセレクターだけです。',
      '「本を返す」と入力して「文字を表示」を押し、段落を読みます。',
      '欄を「水をやる」に書き換え、もう一度ボタンを押す前と後で段落を比べます。',
    ],
    completionConditions: [show('preview-value', '入力し直しても段落には「本を返す」が残り、もう一度押すと「水をやる」に変わる')],
    acceptedSolutionConditions: ['task-textというidは#task-textで選ぶ'],
    hints: ['taskInput は見本16の field に当たります。querySelector の # の後ろを id と一文字ずつ比べましょう。'],
  }),
  challenge({
    nodeId: 'js-820',
    title: 'フォーム送信を1つのリスナーで受け取る',
    description: '追加ボタンをクリックしたときと入力欄でEnterを押したときに、同じ処理を動かします。',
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
    requirements: [
      '今ある addEventListener の登録先とイベント名を、フォームの送信を受け取る組み合わせに変えます。',
      '(event) => { の次の行で、// から行末までのメモを、送信時の既定の動作を取り消す一行に置き換えます。',
      '用事を入力し、「追加」を押してメッセージを確認します。',
      '「プレビューを実行」をもう一度押して表示を消します。用事を入れ直し、日本語の変換を確定してから欄で Enter を押します。',
    ],
    completionConditions: [
      show('preview-submit', '「追加」と Enter を別々に試し、どちらでも同じページに「送信イベントを受け取りました」と出る'),
      show('submit-code', 'フォームへの登録と、既定の動作を取り消す行をコードでも確かめた'),
    ],
    acceptedSolutionConditions: ['taskForm に "submit" を登録し、メッセージを表示する前に event.preventDefault(); を書きます。'],
    hints: [
      'taskForm がフォーム、submitButton がボタンです。Enter でもボタンのクリックが起きることがあります。',
      'プレビューでは外部への送信が制限されます。画面が移らないときも、7.4節の取り消しの一行を確かめましょう。',
    ],
  }),
  challenge({
    nodeId: 'js-830',
    title: '入力値からミニTodoの項目を追加する',
    description: '入力した用事を一件ずつ追加し、タグのように見える文字もそのまま読める一覧にします。',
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
    requirements: [
      '入力欄の name を読み、FormData から値を取り出す get のキーを直します。HTML はそのままにします。',
      '新しい li に文字を入れる行を直します。空白を調べる行と、一覧への追加、入力欄を戻す処理は残します。',
      '「本を返す」、次に「<b>見本</b>」を記号ごと入力し、一件ずつ「追加」を押します。',
      '続けて空欄のまま一度、次にスペースだけを入れてもう一度「追加」を押し、件数を確かめます。',
    ],
    completionConditions: [
      show('preview-appended', '一件目と二件目が順に並び、追加に成功するたびに欄が空に戻る'),
      show('preview-text-only', '「本を返す」の下に「<b>見本</b>」が記号ごと表示される'),
      show('preview-reject-blank', '空欄でもスペースだけでも、元の二件のまま増えない'),
    ],
    acceptedSolutionConditions: ['get には name の値 "task" を渡します。item.textContent に title.trim() の結果を入れます。'],
    hints: [
      '一件も増えないときは、8.2節で get に渡す名前を、記号が消えたときは、8.4節で item に文字を入れる行を見直しましょう。',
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
): PracticeEvaluationResult {
  const pilotNode = challenge.nodeId === 'html-800' ? 'html-000' : challenge.nodeId === 'html-810' ? 'html-010' : undefined
  const limitedResults = pilotNode ? evaluatePracticeCode(pilotNode, code).conditionResults : []
  const conditionResults = challenge.completionConditions.map(condition => ({
    ...condition,
    passed: condition.mode === 'display-only' ? null : limitedResults.find(item => item.id === condition.id)?.passed === true,
  }))
  return {
    conditionResults,
    automaticChecksPassed: conditionResults.every(condition => condition.passed !== false),
    note: pilotNode
      ? 'HTMLの構造を確認しました。見た目はプレビューで確認してください。'
      : 'チェックの案内を確認し、プレビューで完了条件を確かめてください。',
  }
}

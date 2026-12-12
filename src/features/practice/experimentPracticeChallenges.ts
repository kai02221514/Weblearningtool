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
    description: '見出しに好きな題名を入れ、説明文との表示の違いを見比べます。',
    learningObjective: '見出しと段落をHTMLの構造として表す。',
    initialCode: page('やることページ', `    <h1></h1>
    <p>このページに、やることをまとめます。</p>`),
    requirements: ['h1の中に題名を書く', 'プレビューで見出しと段落を見比べる'],
    completionConditions: [
      structure('heading-text', '本文のh1に題名がある'),
      show('heading-preview', '見出しと説明の段落がプレビューに表示される'),
    ],
    acceptedSolutionConditions: ['題名は自由。例は「今日のやること」'],
    hints: ['<h1>と</h1>の間に文字を入れます。'],
  }),
  challenge({
    nodeId: 'html-810',
    title: '文書の骨組みに題名と本文を入れる',
    description: '用意されたHTML文書で、headの題名とbodyの段落を書き分けます。',
    learningObjective: '文書情報と画面に表示する内容を置く場所を見分ける。',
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
    requirements: ['先頭のDOCTYPEとhead・bodyの順序を保つ', 'headにtitleを書く', 'bodyにpで説明を書く'],
    completionConditions: [
      structure('doctype-first', '文書の先頭にDOCTYPEがある'),
      structure('head-before-body', 'htmlの中でheadの次にbodyがある'),
      structure('title-in-head', 'headに空でないtitleがある'),
      structure('paragraph-in-body', 'bodyに空でないpがある'),
      show('preview-content', 'プレビューの本文にpの文章が表示される'),
    ],
    acceptedSolutionConditions: ['titleとpの文章は自由'],
    hints: ['titleはページの題名、pは本文の段落です。'],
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
    requirements: ['ulの内側にliを1つ追加する', '見本と追加した内容が別々の項目として並ぶことを確認する'],
    completionConditions: [show('preview-list', '見本と追加した項目が、それぞれ箇条書きで表示される')],
    acceptedSolutionConditions: ['liの文章は自由。ulの開始タグと終了タグの内側に書く'],
    hints: ['項目ごとに<li>と</li>で囲みます。'],
  }),
  challenge({
    nodeId: 'html-880',
    title: '名前付きの入力欄を用意する',
    description: 'フォームの入力欄にnameを付け、ラベル、入力欄、送信ボタンの役割を確認します。',
    learningObjective: 'form・label・input・送信ボタンを組み合わせ、入力値に名前を付ける。',
    initialCode: page('入力フォーム', `    <h1>やることを入力</h1>
${form.replace(' name="task"', '')}`),
    requirements: ['入力欄にname="task"を追加する', 'ラベルのforと入力欄のidを同じ値にする', 'ボタンのtype="submit"と入力欄のrequiredを保つ'],
    completionConditions: [
      show('label-target', 'ラベルを押すと入力欄にカーソルが移る'),
      show('required-input', '空欄のまま追加すると、ブラウザーが入力を促す'),
      show('name-task', '入力欄にname="task"があることをコードで確かめた'),
    ],
    acceptedSolutionConditions: ['forとidは同じ名前にし、取得時に使うnameはtaskにする'],
    hints: ['idはHTML内の場所を特定する名前です。nameはフォームから値を取り出すときに使います。'],
  }),
  challenge({
    nodeId: 'css-811',
    title: 'リストの項目に色と余白を付ける',
    description: 'classで対象を選び、文字色と項目内側の余白を指定します。',
    learningObjective: 'クラスセレクターの範囲を理解し、複数のCSS宣言を書く。',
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
    requirements: ['.taskのルールで2つの宣言を区切る', 'classが付いた項目だけに文字色と余白が付くことを確かめる'],
    completionConditions: [show('preview-styled', 'classが付いた項目だけ、濃い青の文字と内側の余白が表示される')],
    acceptedSolutionConditions: ['.taskの中でcolor: navyとpadding: 0.5remを別々の宣言として書く'],
    hints: ['class="task"に対応するCSSの選択範囲は.taskです。', 'プロパティと値にはコロン、続く宣言との間にセミコロンを書きます。'],
  }),
  challenge({
    nodeId: 'js-810',
    title: '入力中の文字をプレビューする',
    description: 'JavaScriptのセレクターを入力欄のidに合わせ、ボタンで現在の値を表示します。',
    learningObjective: 'DOMの要素を取得し、入力欄のvalueを別の要素の文字として表示する。',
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
    requirements: ['taskInputを取得するセレクターを入力欄のidに合わせる', '違う文字を入力してボタンを押し、現在の値に変わることを確かめる'],
    completionConditions: [show('preview-value', '2回違う言葉を入力して「文字を表示」を押すたび、プレビュー内の段落が現在の入力値に変わる')],
    acceptedSolutionConditions: ['task-textというidは#task-textで選ぶ'],
    hints: ['セレクターが要素と一致しないとquerySelectorはnullを返します。'],
  }),
  challenge({
    nodeId: 'js-820',
    title: 'フォーム送信を1つのリスナーで受け取る',
    description: '追加ボタンをクリックしたときと入力欄でEnterを押したときに、同じ処理を動かします。',
    learningObjective: 'フォームのsubmitを受け取り、標準のページ遷移を取り消す。',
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
      'taskFormのsubmitイベントにリスナーを登録する',
      'リスナー内でevent.preventDefault()を呼ぶ',
      '文字を入力して追加ボタンを押す。プレビューを実行し直し、もう一度文字を入力してEnterを押す',
    ],
    completionConditions: [show('preview-submit', '追加ボタンとEnterを別々に試し、どちらでもメッセージが出て画面が移動しない')],
    acceptedSolutionConditions: ['送信リスナーはフォームに1つ付け、標準送信を取り消す'],
    hints: ['イベントを受け取る先は、クリックされるボタンと送信されるフォームで異なります。', 'フォームにrequiredの未入力欄がある間は、標準の検証で送信が止まります。'],
  }),
  challenge({
    nodeId: 'js-830',
    title: '入力値からミニTodoの項目を追加する',
    description: '送信した文字列をFormDataから読み取り、新しいリスト項目として追加します。',
    learningObjective: 'フォームの文字列を検証し、新しいliに文章として追加する。',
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
    requirements: ['FormDataのキーを入力欄のnameに合わせる', '作成したliに入力文字を文字列として表示する', '異なる入力を2つ追加し、空白だけでは追加されないことを確かめる'],
    completionConditions: [
      show('preview-appended', '2つの言葉を順に送信すると別々の項目が追加され、送信のたびに入力欄が空に戻る'),
      show('preview-text-only', '「<b>見本</b>」と入力して送信すると、タグを含む文字がそのまま表示される'),
      show('preview-reject-blank', '空欄または空白だけでは項目が追加されない'),
    ],
    acceptedSolutionConditions: ['nameとFormData.getのキーを一致させる', '入力の表示にはtextContentを使う', '配列・外部通信・保存は不要'],
    hints: ['FormData.getはキーがなければnullを返します。trimの前に文字列か確かめます。', '新しい投稿欄を作るときも、フォームから値を読み、1件ずつ表示する流れは共通です。'],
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

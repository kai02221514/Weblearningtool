import type { ExperimentNodeId } from '../../domain/experimentCurriculum'
import type { QuizDefinition } from './types'

type Question = readonly [prompt: string, answers: readonly [correct: string, other: string, other: string], explanation: string, review?: ExperimentNodeId]

const questions: Record<ExperimentNodeId, readonly Question[]> = {
  'html-800': [
    ['画面の見出しを表す要素は？', ['h1', 'p', 'style'], 'h1は見出し、pは段落を表す。'],
    ['一覧の文字色の指定を書く言語は？', ['CSS', 'HTML', 'JavaScript'], 'この教材では、CSSの宣言で文字色を指定する。'],
    ['「追加」ボタンの操作を受けて入力を読み、一覧に新しい項目を作る処理を書く言語は？', ['JavaScript', 'HTML', 'CSS'], 'この教材では、入力を読み取って一覧を更新する処理をJavaScriptで書く。'],
  ],
  'html-810': [
    ['ページに表示する見出しを書く場所は？', ['body', 'head', 'DOCTYPE'], 'bodyにページ上の内容を書く。', 'html-800'],
    ['ブラウザーのタブに表示する名前を書く要素は？', ['title', 'h1', 'p'], 'head内のtitleがタブの名前になる。'],
    ['headとbodyの両方を包む要素は？', ['html', 'title', 'h1'], 'htmlの中にheadとbodyを置く。'],
  ],
  'html-840': [
    ['順序を付けない一覧を包む要素は？', ['ul', 'p', 'li'], 'ulが一覧、liがその中の各項目を表す。'],
    ['タスクをもう1件追加するには？', ['同じulの中にliを1件追加する', '見出しをもう1件追加する', 'headの中にliを書く'], '各タスクを同じulの中にある別々のliにする。', 'html-810'],
    ['番号に意味のある手順に向く要素は？', ['ol', 'ul', 'title'], 'olは順序のある一覧を表す。'],
  ],
  'html-880': [
    ['labelのforと同じ値を付けるものは？', ['入力欄のid', '入力欄のname', 'ボタンの文字'], 'forとidでラベルと入力欄を結び付ける。'],
    ['FormDataで入力を取り出すときのキーは？', ['入力欄のname', '入力欄のid', 'labelの表示文字'], 'フォームデータにはnameがキーとして入る。'],
    ['フォームを送信するボタンのtypeは？', ['submit', 'button', 'reset'], 'type="submit"でフォームを送信する。'],
  ],
  'css-811': [
    ['class="task"の項目を選ぶセレクタは？', ['.task', '#task', 'task'], 'クラス名の前にドットを置く。'],
    ['colorとpaddingを続けて書くとき、宣言の区切りは？', ['セミコロン', 'コロン', '空白だけ'], 'コロンはプロパティと値の間、セミコロンは宣言の区切り。'],
    ['入力やボタンをキーボードで選んだ位置を確認するために残すものは？', ['フォーカスが見える表示', '常に同じ色の背景', 'すべての枠線を消す指定'], '操作中の部品が分かるよう、フォーカス表示を残す。'],
  ],
  'js-810': [
    ['id="task-text"の入力欄を探す引数は？', ['"#task-text"', '".task-text"', '"task-text"'], 'querySelectorではidに#を付ける。', 'html-880'],
    ['変数inputが入力欄を指しているとき、現在の入力文字を読むには？', ['input.value', 'input.name', 'input.id'], 'valueは現在の入力、nameはフォーム内のデータ名、idは文書内の要素名。', 'html-880'],
    ['querySelectorの結果がnullなら何を確認する？', ['セレクタとHTMLのid、要素が作られる順序', '入力欄のvalueが空かどうか', '入力欄のラベルに表示する文章'], '一致する要素がないか、まだ作られていないとnullになる。'],
  ],
  'js-820': [
    ['送信ボタンやEnterによるフォーム送信を受け取る対象は？', ['formのsubmit', '入力欄のclick', 'ボタンのinput'], 'フォーム本体のsubmitを聞く。', 'html-880'],
    ['送信されたときにだけhandleSubmitを実行する書き方は？', ['form.addEventListener("submit", handleSubmit)', 'form.addEventListener("submit", handleSubmit())', 'handleSubmit()'], '関数を呼ばず、リスナーとして渡す。'],
    ['送信時の画面遷移を止めてその場で表示を更新するには？', ['event.preventDefault()', 'form.reset()', 'event.type'], 'preventDefaultは既定動作を取り消し、ハンドラーの残りは続く。'],
  ],
  'js-830': [
    ['name="task"の入力値をFormDataから取り出すには？', ['data.get("task")', 'data.get("#task-text")', 'data.value'], 'フォームで指定したnameをキーにする。', 'html-880'],
    ['空白だけの入力を除外しつつ、文章の途中の空白を残すには？', ['trimで両端の空白を除いて空文字か確かめる', '最初の1文字だけが空白か確かめる', '文章内の空白をすべて取り除く'], 'trimは両端の空白を除くので、空白だけの入力は空文字になる。'],
    ['「<b>」と入力された文字を文字どおりliに表示するには？', ['li.textContentに設定する', 'li.innerHTMLに設定する', 'liのidに設定する'], 'textContentで入力をHTMLとして解釈せず表示できる。', 'js-810'],
  ],
}

const catalog = new Map(Object.entries(questions).map(([id, items]) => {
  const nodeId = id as ExperimentNodeId
  const quizId = `quiz-${nodeId}` as const
  const definition: QuizDefinition = {
    nodeId,
    quizId,
    questionSetVersion: `${quizId}/v1.0`,
    passScore: 2,
    maxScore: items.length,
    sourceDocumentPath: 'docs/content/experiment-curriculum-v1.md',
    questions: items.map(([prompt, answers, explanation, review], index) => {
      const options = answers.map((label, choice) => ({ id: `choice-${choice + 1}`, label, presentation: 'text' as const }))
      const shift = (index + id.charCodeAt(id.length - 2)) % options.length
      return {
        questionId: `${nodeId}-q${index + 1}`,
        nodeId,
        sourceReference: `docs/content/experiment-curriculum-v1.md#${nodeId}`,
        type: 'single-choice',
        difficulty: '基礎',
        prompt,
        choices: [...options.slice(shift), ...options.slice(0, shift)],
        correctChoiceId: options[0].id,
        correctAnswer: answers[0],
        acceptedAnswers: [],
        explanation,
        mainReviewNodeId: nodeId,
        relatedPrerequisiteNodeIds: review ? [review] : [],
        researchMetadata: { notes: [] },
      }
    }),
  }
  return [nodeId, definition] as const
}))

export function resolveExperimentQuiz(nodeId: ExperimentNodeId): QuizDefinition | null {
  return catalog.get(nodeId) ?? null
}

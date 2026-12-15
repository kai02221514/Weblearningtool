import type { Lesson } from './model'
import { findOutput, output } from './language'

const list = '<ul id="tasks" aria-live="polite"></ul>'
const findList = 'const list = document.querySelector("#tasks");\n'
const input = `<form id="entry">
  <label for="task-text">用事</label>
  <input id="task-text" name="task" required>
  <button type="submit">追加</button>
</form>
` + list

const array = findOutput + `const tasks = ["掃除", "返却"];
out.textContent = tasks[0] + "／全" + tasks.length + "件";`

const push = findOutput + `const tasks = ["散歩"];
tasks.push("掃除");
const removed = tasks.pop();
out.textContent = removed + "を取り消し、残り" + tasks.length + "件";`

const each = findList + `const tasks = [
  { title: "掃除", day: "今日" },
  { title: "返却", day: "明日" }
];
for (const task of tasks) {
  const item = document.createElement("li");
  item.textContent = task.title;
  list.append(item);
}`

const render = findList + `const tasks = [];
const form = document.querySelector("#entry");

function draw() {
  list.textContent = "";
  for (const task of tasks) {
    const item = document.createElement("li");
    item.textContent = task.title;
    list.append(item);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const value = data.get("task");
  if (typeof value !== "string") return;
  const text = value.trim();
  if (text === "") return;
  tasks.push({ title: text, done: false });
  draw();
  // 次の入力の準備
});`

export const tasks: Lesson[] = [
  {
    id: 'array', chapter: 10, title: '配列から何件目の用事を取り出すか指定する', goals: ['配列', '添字', 'length'],
    lead: [
      '第9章では、フォームの送信時に、入力の前後の空白を取り除きました。文字が残った場合だけ、用事を `li` 要素として一覧に加えました。用事が増えたら、一覧を全部読まなくても、最初の用事と件数だけを一目で確かめられると便利です。',
      'そこで、画面の一覧とは別に、JavaScriptで用事を順番に覚えておきます。使うのは **配列** です。まずは二件の用事を角括弧 `[ ]` の中にコンマで区切って書き、この配列を `tasks` と呼びます。',
    ],
    explain: '`tasks[0]` の `0` は、位置を表す番号です。この番号を **添字** と呼び、先頭から0、1、2と数えます。件数は `tasks.length` で読めます。見本では、取り出した用事と件数を `+` でつないで段落に表示します。',
    html: output, js: array,
    predict: '段落に出る用事は「掃除」と「返却」のどちらでしょうか。「全」の後に出る数も予想してください。',
    reason: '「掃除／全2件」と表示されます。先頭の添字は0で、配列には「掃除」と「返却」の二件が入っています。',
    quiz: ['見本の配列の末尾に「散歩」が加わりました。三件目の用事を取り出す式はどれですか。', ['tasks[2]', 'tasks[3]', 'tasks.length'], 0, '三件の添字は0、1、2です。tasks.length は件数の3を返します。最後の添字は、件数から1を引いた数です。'],
    task: '見本と同じ二件のうち、二件目の「返却」を表示します。件数の表示はそのまま残してください。',
    template: array.replace('tasks[0]', 'tasks[□]'), accept: ['1'],
    mistake: ['0', '0で取り出せるのは先頭の「掃除」です。「返却」はその次にあります。'],
    edit: {
      choices: ['0', '1', '2'],
      quizHint: '「掃除」を0として「返却」「散歩」と順番を数えます。',
      hint: '見本で「掃除」に使った番号を一つ進めます。',
      other: ['2', '2は三件目を指します。この配列に三件目はないので、読むと値がないことを表す undefined になります。'],
    },
    result: '「返却／全2件」と表示されます。取り出す位置が変わっても、配列の件数は変わりません。', review: '8.4',
  },
  {
    id: 'push', chapter: 10, title: '用事を追加して、最後の一件を取り消す', goals: ['push', 'pop'],
    lead: [
      '「散歩」の後に、間違えて「掃除」を追加しました。直前の操作を取り消すには、配列の末尾から一件取り除けばよさそうです。',
      '`tasks.push("掃除")` は、配列の末尾に「掃除」を加えます。反対に、`tasks.pop()` は末尾の一件を取り除き、その値を返します。取り消した用事の名前を表示できるよう、返ってきた値を `removed` に入れます。',
    ],
    explain: '`const` で宣言した `tasks` に別の配列を代入することはできませんが、同じ配列の中身は変えられます。`push` と `pop` が一回ずつ動くと、件数はどう変わるでしょうか。',
    html: output, js: push,
    predict: '取り消した用事の名前と、残った件数を予想してください。',
    reason: '取り消したのは最後に加えた「掃除」です。最初は一件、追加した時点で二件、取り消した後は「散歩」一件に戻ります。',
    quiz: ['見本で「掃除」の後に「返却」も追加してから、一回だけ pop() を呼びます。removed に入るのはどれですか。', ['散歩', '返却', '掃除'], 1, '追加した順に「散歩」「掃除」「返却」と並ぶので、末尾から取り出すと「返却」です。最初の二件は配列に残ります。'],
    task: '「掃除」を取り消した後に「散歩」と「返却」が残るよう、最初の配列だけを変えます。',
    template: push.replace('["散歩"]', '□'), accept: ['["散歩", "返却"]'],
    mistake: ['["散歩"]', 'これは見本と同じ一件です。後から加えた「掃除」を取り消すと、「散歩」しか残りません。'],
    edit: {
      choices: ['["散歩"]', '["散歩", "返却", "掃除"]', '["散歩", "返却"]'],
      quizHint: 'pop() を呼ぶ直前に、いちばん後ろにある用事を考えます。',
      hint: '配列を作った後に「掃除」を一回加えて一回取り除きます。最初から入っていた用事はどうなりますか。',
      other: ['["散歩", "返却", "掃除"]', 'この配列にもう一度「掃除」を加えると「掃除」が二件になります。最後の一件を取り消しても、最初の「掃除」が残ります。'],
    },
    result: '「掃除を取り消し、残り2件」と表示されます。配列には最初に入れた二件が残ります。', review: 'array',
  },
  {
    id: 'each', chapter: 10, title: '配列の用事を一件ずつ画面に並べる', goals: ['オブジェクトの配列', 'for...of'],
    lead: [
      'これまで配列に入れていたのは、用事の名前だけでした。予定日も残すために、第8章で使ったオブジェクトに名前 `title` と予定日 `day` をまとめます。配列の中で一組の波括弧 `{ }` が一件分です。',
      '件数が増えるたびに `tasks[0]`、`tasks[1]` と書き足すのは大変です。そこで、`for (const task of tasks)` を使って、配列 `tasks` の用事を先頭から一件ずつ順に読みます。読んだ用事は配列に残ります。',
    ],
    explain: '`of` の右にある `tasks` は配列全体、左の `task` は今読んでいる一件です。繰り返しの中で `li` を作り、`task.title` をその項目に書き込んでから一覧に加えます。',
    html: list, js: each,
    predict: '二つの項目にどの文字が、どの順番で並ぶでしょうか。予定日も見えますか。',
    reason: '一件目の title は「掃除」、二件目は「返却」です。day も配列の中に残っていますが、項目に書き込むのは title だけです。',
    quiz: ['見本の配列を空の配列 [] に変えて実行すると、新しい li はいくつ作られますか。', ['一つ', '二つ', '一つも作られない'], 2, '配列に用事が一件もないので、繰り返しの中にある createElement の行も実行されません。'],
    task: '用事の名前に代えて、それぞれの予定日を一覧に表示します。項目に書き込む値を選んでください。',
    template: each.replace('task.title', '□'), accept: ['task.day'],
    mistake: ['task.title', 'title には用事の名前が入っています。同じ一件の中で、予定日が入っているのはどこでしょうか。'],
    edit: {
      choices: ['task.day', 'tasks.length', 'task.title'],
      quizHint: 'li を作る行は、配列の用事を一件読むたびに一回動きます。',
      hint: '一件目の「今日」と二件目の「明日」の左に、共通して書かれている名前を探します。',
      other: ['tasks.length', '配列全体の件数を読むので、どちらの項目にも2と表示されます。今読んでいる一件の中から予定日を探しましょう。'],
    },
    result: '「今日」「明日」の順に並びます。配列は同じまま、画面に出す情報を切り替えられました。', review: 'object',
  },
  {
    id: 'render', chapter: 10, title: 'フォームから用事を追加し、一覧を作り直す', goals: ['配列からの再描画'],
    lead: [
      '第9章のフォームと、配列から一覧を作る処理を組み合わせましょう。配列 `tasks` は空の状態から始めます。用事が残るのは、このプレビューを開いている間だけです。',
      'コードの下のほうにある `form.addEventListener` から読みます。送信のたびに入力を読み、両端の空白を取っても文字が残るか調べます。',
      '文字が残っていたら、今度は名前と完了状態を記録します。`tasks.push` の行で、用事の名前 `title` と未完了を表す `done: false` を一件にまとめて配列に加えます。',
    ],
    explain: '次に呼ぶ `draw()` は、配列の先頭から全件を並べ直す関数です。最初の `list.textContent = "";` が消すのは、画面に並んでいる項目だけです。',
    html: input, js: render,
    predict: '「掃除」を追加し、欄に残った文字を「返却」に書き換えて追加します。二回目に一覧を空にした後、どの用事が何件並ぶでしょうか。',
    reason: '配列には「掃除」と「返却」の二件が残っています。draw() は前の表示を消してから、この二件を一件ずつ画面に書き直します。',
    quiz: ['draw() で一覧を空にする一行だけを消します。「掃除」「返却」と追加した後、画面には何行並びますか。', ['3行', '2行', '1行'], 0, '前の「掃除」が画面に残ったまま、「掃除」と「返却」が書き足されます。配列の件数は二件でも、画面には三行並びます。'],
    task: '用事を追加したら、次の用事をすぐに入力できるように、入力欄だけを空にします。最後のコメント（// で始まるメモ）をどの一行に置き換えますか。',
    template: render.replace('// 次の入力の準備', '□'), accept: ['form.reset();'],
    mistake: ['draw();', '一覧をもう一度作り直しても、入力欄の文字は残ります。フォームを初めの状態に戻す操作を探しましょう。'],
    edit: {
      choices: ['draw();', 'form.reset();', 'tasks.pop();'],
      quizHint: '最初に表示した一行が残っています。二回目の draw() では、配列から何件を画面に加えるでしょうか。',
      hint: '見本19で用事を加えた直後の行を思い出しましょう。初めの状態に戻したいのは、用事を入力したフォームです。',
      other: ['tasks.pop();', '最後に追加した用事が配列から消えてしまいます。入力欄と、用事を残しておく配列は別々です。'],
    },
    result: '「掃除」「返却」と追加してみましょう。その都度、欄が空に戻り、一覧には二件が残ります。スペースだけを送っても件数は増えません。', review: '8.4',
  },
]

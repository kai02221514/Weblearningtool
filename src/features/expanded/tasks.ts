import type { Lesson } from './model'
import { findOutput, output } from './language'

const list = '<ul id="tasks"></ul>'
const findList = 'const list = document.querySelector("#tasks");\n'
const input = '<form id="entry">\n  <label>用事 <input name="task" required></label>\n  <button>追加</button>\n</form>\n' + list
const draw = `function draw() {
  list.textContent = "";
  for (const task of tasks) {
    const item = document.createElement("li");
    item.textContent = task.title;
    list.append(item);
  }
}`

const submit = `const form = document.querySelector("#entry");
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = new FormData(form).get("task").trim();
  if (title === "") return;
  tasks.push({ title: title, done: false });
  draw();
  form.reset();
});`

export const tasks: Lesson[] = [
  {
    id: 'array', chapter: 8, title: '順番で用事を取り出す', goals: ['配列', '添字', 'length'],
    explain: 'これまでは用事を受け取るたびに li を作って画面に足しました。後から件数を調べたり、最後の一件を取り消したりできるように、JavaScript側にも用事を残します。順番のある値のまとまりが配列です。角括弧の中に値をコンマで区切って並べます。位置を表す添字は0から始まり、length は件数です。HTMLの一覧とは別に、プログラムが扱うデータを持てます。',
    html: output, js: findOutput + 'const tasks = ["掃除", "洗濯"];\nout.textContent = tasks[0] + "／全" + tasks.length + "件";',
    predict: '先頭の用事と件数を予想してください。',
    reason: '「掃除／全2件」です。先頭は0番、最後は1番です。2番には値がなく、読むと undefined になります。',
    quiz: ['3件の配列で最後の値を読む式は？', ['tasks[2]', 'tasks[3]', 'tasks.length'], 0, '添字は0、1、2です。最後の添字は件数から1を引きます。'],
    task: '二つ目の用事を表示します。添字を入れます。',
    template: findOutput + 'const tasks = ["散歩", "読書", "掃除"];\nout.textContent = tasks[□];', accept: ['1'], mistake: ['2', '添字2は三つ目です。最初を0として数えます。'],
    result: '「読書」だけが表示されます。', review: '3.2',
  },
  {
    id: 'push', chapter: 8, title: '末尾に追加し、最後の一件を取り消す', goals: ['push', 'pop'],
    explain: '配列の後ろに .push(値) を付けて呼ぶと末尾に一件加わります。.pop() は末尾を取り除き、その値を返します。どちらも配列そのものを変更します。画面に出すには変更後の値を読みます。',
    html: output, js: findOutput + 'const tasks = ["散歩"];\ntasks.push("掃除");\nconst removed = tasks.pop();\nout.textContent = removed + "を取り消し、残り" + tasks.length + "件";',
    predict: '取り消されるのはどちらですか。',
    reason: '後から加えた掃除です。残るのは散歩の1件です。配列と同じく const で作ったオブジェクトの中身も変更できます。',
    quiz: ['空の配列 [] に2回、一件ずつ push すると length は？', ['0', '2', '1'], 1, '0件から1件ずつ増えます。'],
    task: '「掃除」を最後に追加する操作の名前を入れます。',
    template: findOutput + 'const tasks = ["散歩"];\ntasks.□("掃除");\nout.textContent = tasks[1];', accept: ['push'], mistake: ['pop', '末尾を取り除く操作です。新しい用事を加える操作を選びます。'],
    result: '二つ目に「掃除」が入り、段落にも「掃除」が出ます。', review: 'array',
  },
  {
    id: 'each', chapter: 8, title: '一件ずつ取り出して一覧を作る', goals: ['for...of', 'オブジェクトの配列'],
    explain: '第7章で作った、名前を持つオブジェクトを配列に入れてみます。for (const task of tasks) は配列 tasks の先頭から一件ずつ task に取り出します。添字を自分で増やす必要はありません。一件はオブジェクトなので、task.title で名前を読めます。毎回、新しい li を作って一覧に加えます。',
    html: list, js: findList + 'const tasks = [{ title: "掃除" }, { title: "返却" }];\nfor (const task of tasks) {\n  const item = document.createElement("li");\n  item.textContent = task.title;\n  list.append(item);\n}',
    predict: 'li はいくつ作られますか。',
    reason: '2個です。配列の一件ごとに波括弧の中が一度動き、「掃除」「返却」の順になります。空の配列なら一度も動きません。',
    quiz: ['この例を空の配列で実行したら？', ['1件出る', 'エラーで止まる', '何も並ばない'], 2, '取り出せる値がないため、最初から繰り返しの外へ進みます。'],
    task: '二つの用事を順に表示します。一件ずつ値を取り出すキーワードを入れます。',
    template: findList + 'const plans = [{ title: "散歩" }, { title: "洗濯" }];\nfor (const plan □ plans) {\n  const item = document.createElement("li");\n  item.textContent = plan.title;\n  list.append(item);\n}', accept: ['of'], mistake: ['in', 'in ではこの配列の位置を表すキーが渡ります。名前を持つ一件そのものを取り出しましょう。'],
    result: '散歩、洗濯の順に二つの項目が出ます。', review: 'array',
  },
  {
    id: 'render', chapter: 8, title: 'フォームから何度追加しても重複させない', goals: ['データからの再描画'],
    explain: 'フォームで受け取った用事も同じように並べてみましょう。ページを開いている間は用事を配列に持ち、ul に表示します。draw は画面の一覧だけを空にして、配列から全件を並べ直す関数です。送信時は入力値の空白を取り除き、空でなければ一件を配列に追加し、draw を呼びます。欄の名前は task に固定しています。再読み込みすると配列は消えます。',
    html: input, js: findList + 'const tasks = [];\n' + draw + '\n' + submit,
    predict: '「掃除」「返却」の順で追加してください。二回目に掃除が重複しないのはなぜですか。',
    reason: 'draw の最初に list.textContent を空にするためです。配列は残るので、一度消えた掃除も返却と一緒に一件ずつ出ます。空白だけなら追加前に return で終了します。',
    quiz: ['draw の先頭で画面を空にする行だけを消すと、2回追加した後は何行？', ['3行', '2行', '1行'], 0, '前の1行に配列の全2件を足すため、最初の用事が重複します。'],
    task: '送信後に全件を並べ直す関数の名前を入れます。散歩、洗濯、空白だけの順に試します。',
    template: findList + 'const tasks = [];\n' + draw + '\n' + submit.replace('  draw();', '  □();'), accept: ['draw'], mistake: ['tasks', 'tasks はデータを入れた配列です。function の後に書いた表示用の関数名を使います。'],
    result: '散歩と洗濯が一行ずつ残ります。空白だけの入力で行は増えません。', review: 'each',
  },
]

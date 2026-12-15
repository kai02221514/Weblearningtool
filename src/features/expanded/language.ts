import type { Lesson } from './model'

export const output = '<p id="out"></p>'
export const findOutput = 'const out = document.querySelector("#out");\n'

const types = findOutput + 'const n = document.querySelector("input").value;\nout.textContent = n + 1;'
const branch = findOutput + 'const title = "散歩";\nif (title === "") {\n  out.textContent = "用事を入力";\n} else {\n  out.textContent = title;\n}'
const repeat = findOutput + 'for (let i = 0; i < 3; i += 1) {\n  out.textContent += "■";\n}'
const label = findOutput + 'function label(title) {\n  return "今日：" + title;\n}\nout.textContent = label("返却");'
const task = 'const task = { title: "返却", done: false };\n'
const readTask = findOutput + task + 'out.textContent = task.title;'
const changeTask = findOutput + task + 'out.textContent = "前：" + task.done;\ntask.done = true;\nout.textContent += " 後：" + task.done;'

export const language: Lesson[] = [
  {
    id: 'types', chapter: 7, title: '入力した件数に1を足す', goals: ['文字列と数値', '型変換', '真偽値'],
    lead: [
      '用事が2件あり、もう1件追加します。欄には数字の2が見えますが、`value` から読み取れるのは文字列の `"2"` です。数値の `2` とは値の種類（型）が違います。',
      '数値どうしの `+` は足し算です。片方が文字列なら、もう片方も文字列にしてつなぎます。数字を表す文字列を数値に変えるには、`Number("2")` のように書きます。',
    ],
    explain: 'この見本では、`label` の中に `input` を入れて、ラベルと入力欄を結び付けています。JavaScriptではタグ名 `input` で欄を探し、今の値を `n` に入れます。`out` は結果を書く段落です。見本を開いたときに一度だけ実行するので、後から欄を編集しても表示は変わりません。',
    html: '<label>件数 <input value="2" size="3"></label>\n' + output, js: types,
    predict: '段落に出るのは 3 と 21 のどちらでしょうか。最後の行で、+ の左右の型に注目してください。',
    reason: '21 と出ます。n は文字列の "2" なので、数値の 1 も文字列になり、"2" と "1" がつながります。',
    explore: '型と値が両方とも同じかを調べる記号が `===` です。両方とも同じなら `true`（真）、違えば `false`（偽）になります。この二つの値を **真偽値** と呼びます。',
    quiz: ['"3" === 3 の結果はどれですか。', ['true', 'false', '6'], 1, '左は文字列、右は数値なので型が違います。Number("3") === 3 なら、どちらも数値の 3 なので true です。'],
    task: '今の件数に1を足して 3 と表示します。最後の行で、+ の左側だけを変えてください。',
    template: types.replace('n + 1', '□ + 1'), accept: ['Number(n)'],
    mistake: ['n', '見本と同じく、文字列の "2" に "1" がつながります。n の値を数値に変換し、その結果に 1 を足しましょう。'],
    edit: {
      choices: ['n', '"n"', 'Number(n)'],
      quizHint: '引用符の内側にある数字を、JavaScriptはどの型として扱うでしょうか。',
      hint: '入力欄から読んだ値を、足し算ができる型に変えてから使います。',
      other: ['"n"', '引用符で囲むと、変数の中身を読まずに文字の n を使います。この場合は n1 と表示されます。'],
    },
    result: 'Number(n) で数値の 2 に変えてから 1 を足すので、段落に 3 と出ます。', review: '6.4',
  },
  {
    id: 'branch', chapter: 7, title: '欄が空のときだけ入力を促す', goals: ['比較', 'if と else'],
    lead: ['空の欄から読み取った文字列をそのまま段落に写すと、何も見えません。そんなときだけ「用事を入力」と案内を出しましょう。この見本では入力欄を使いません。「散歩」と入力したと仮定して、`const title = "散歩";` で文字列を用意します。'],
    explain: '`if` の丸括弧に条件を書きます。条件が `true` なら最初の波括弧の中を、`false` なら `else` に続く波括弧の中を実行します。`=` は代入、`===` は型と値が同じかを調べる記号です。',
    html: output, js: branch,
    predict: 'title と "" を比べると、二つの処理のうちどちらが実行されますか。段落の文字を予想しましょう。',
    reason: '「散歩」と出ます。空文字列とは違うので条件が false になり、else の中で title の文字が段落に写ります。',
    quiz: ['title を "用事を入力" に変えました。「用事を入力」と表示したのはどの処理ですか。', ['else の中', 'if の最初の波括弧の中', '両方を順に実行した'], 0, '「用事を入力」という文字が入っているので、空欄ではありません。案内と同じ文字が見えても、実際に動いたのは else の中です。'],
    task: '今度は、条件が成立して案内が出る場合を試します。title にどの値を入れますか。候補の " " は、半角スペースが一つ入った文字列です。',
    template: branch.replace('= "散歩";', '= □;'), accept: ['""'],
    mistake: ['" "', 'スペースも一文字です。条件は成立せず、else の中でスペースだけが段落に写ります。'],
    edit: {
      choices: ['" "', '""', '"用事を入力"'],
      quizHint: '表示された文字だけで判断せず、title が空文字列かどうかを確かめます。',
      hint: 'if の丸括弧の中で、title と比べている値を見ましょう。',
      other: ['"用事を入力"', '案内と同じ文字が見えますが、条件は成立しません。入力した文字をそのまま写す処理が動きます。'],
    },
    result: '空文字列どうしを比べたので条件が成立し、最初の波括弧の中で「用事を入力」と表示されます。', review: 'types',
  },
  {
    id: 'repeat', chapter: 7, title: '用事の件数だけ四角を並べる', goals: ['let', 'for', '加算代入'],
    lead: ['用事の数を一目で確かめられるように、一件につき一つの「■」を並べます。先ほどは条件で処理を選びました。今度は、同じ処理をいつまで繰り返すかを条件で決めます。'],
    explain: '`for` の丸括弧の中は、`;` で三つに区切ります。最初の `let i = 0` で数を用意し、`i < 3`（3未満）の間だけ波括弧の中を実行します。一回終わるごとに `i += 1` で1を足します。値を入れ直す変数には `let` を使います。',
    html: output, js: repeat,
    predict: '段落の文字列に += で「■」を一つずつつなぎます。i がいくつのときに四角が増え、最後に何個並びますか。',
    reason: '0、1、2 のときに一つずつ増えるので、全部で3個です。i が 3 になると、次の四角を足す前に繰り返しが終わります。',
    quiz: ['最初の値だけを let i = 1 に変えると、四角はいくつ並びますか。', ['4個', '3個', '2個'], 2, '1、2 のときだけ増えます。3 になると i < 3 が成り立ちません。'],
    task: '見本と同じく0から数え始めて、四角を4個並べます。条件の中の数だけを変えましょう。',
    template: repeat.replace('< 3', '< □'), accept: ['4'],
    mistake: ['3', '見本と同じ3個です。もう一つ増やすには、i が 3 のときも条件が成り立つようにします。'],
    edit: {
      choices: ['4', '3', '5'],
      quizHint: '1から始めて、3より小さい数を順に挙げてみましょう。',
      hint: '4個目の四角を足すとき、i は 3 です。その次の値で止めます。',
      other: ['5', 'i が 4 のときにも四角を足すので、0から数えると全部で5個になります。'],
    },
    result: 'i が 0、1、2、3 と変わるたびに一つずつ増え、四角が4個並びます。', review: 'branch',
  },
  {
    id: 'function', chapter: 8, title: '用事の名前を受け取り、表示する文字列を返す', goals: ['引数', '戻り値'],
    lead: ['送信のときはブラウザーが関数に `event` を渡していました。今度は自分で用事の名前を渡して、「今日：」を付けた文字列を受け取ってみましょう。'],
    explain: '最後の行にある `label("返却")` から読みます。関数 `label` は引数の `"返却"` を `title` という名前で受け取ります。`return` で関数を終え、呼び出し元に返す値を **戻り値** といいます。',
    html: output, js: label,
    predict: 'label が返す文字列は何ですか。その文字列を段落に写すのは、どの行でしょうか。',
    reason: 'label は「今日：」と「返却」をつないで「今日：返却」を返します。最後の行がその文字列を out.textContent に代入します。',
    quiz: ['呼び出しを label("掃除") に変えると、何が返りますか。', ['掃除', '今日：title', '今日：掃除'], 2, 'title は受け取った値に付けた名前です。ここでは「掃除」を使って「今日：掃除」を返します。'],
    task: '同じ関数を使って「今日：買い物」と表示します。最後の行の右側を選んでください。',
    template: label.replace('label("返却")', '□'), accept: ['label("買い物")'],
    mistake: ['"買い物"', 'このまま段落に写すと「買い物」だけが出ます。「今日：」を付けるには、用事の名前を関数に渡しましょう。'],
    edit: {
      choices: ['"買い物"', 'label("買い物")', 'label("今日：買い物")'],
      quizHint: 'return の行で、引用符に囲まれた部分と変数の部分を見分けましょう。',
      hint: '「今日：」は関数の中で付けています。呼び出すときに何を渡せばよいでしょうか。',
      other: ['label("今日：買い物")', '引数に付けた「今日：」に関数がもう一度「今日：」を付けるので、二重になります。'],
    },
    result: '用事の名前が「買い物」に変わり、段落に「今日：買い物」と出ます。', review: '7.3',
  },
  {
    id: 'object', chapter: 8, title: '一件の用事に名前と完了状態を持たせる', goals: ['オブジェクト', 'プロパティの参照'],
    lead: [
      '「返却」という文字だけでは、本をもう返したかどうかは分かりません。用事の名前と、済ませたかどうかを一組にしておきましょう。',
      '第7章では、入力欄を表すオブジェクトから `field.value` で文字を読みました。ここでは一件の用事を表す **オブジェクト** を自分で作り、`task` と呼びます。',
    ],
    explain: '波括弧 `{ }` の中で、プロパティの名前と値をコロン `:` で結び、組と組をコンマ `,` で区切ります。`title` は用事の名前、`done` は完了状態です。未完了は `false`、完了は `true` で表します。ドットの右に、読みたいプロパティの名前を書きます。',
    html: output, js: readTask,
    predict: '段落に出るのは用事の名前だけでしょうか。完了状態も一緒に出るでしょうか。',
    reason: '「返却」だけです。task には二つのプロパティがありますが、最後の行で読み取るのは title の値だけです。',
    quiz: ['見本の task.done には、どの値が入っていますか。', ['"false"', 'false', '"返却"'], 1, 'done の右にあるのは、引用符のない真偽値の false です。文字列の "false" とは型が違います。'],
    task: '用事の名前に代えて、完了したかどうかを段落に表示します。ドットの右側だけを変えましょう。',
    template: readTask.replace('task.title', 'task.□'), accept: ['done'],
    mistake: ['title', 'title は用事の名前です。このままだと「返却」と表示されます。'],
    edit: {
      choices: ['done', 'title'],
      quizHint: 'コロンの右にある値に、引用符が付いているか確かめましょう。',
      hint: '波括弧の中で、真偽値が入っているプロパティを探してください。',
    },
    result: '段落には false と表示されます。「返却」はまだ済んでいないという意味です。', review: '6.4',
  },
  {
    id: 'update', chapter: 8, title: '用事を済ませたら、完了状態を書き換える', goals: ['プロパティへの代入', 'const と参照'],
    lead: ['本を返したら、用事の名前「返却」を残して完了状態だけを変えます。`const` で宣言した `task` に別のオブジェクトを入れ直すことはできませんが、同じ用事の `done` には新しい値を代入できます。'],
    explain: '最初に `task.done` を読み、「前：」に続けて段落に表示します。次に `task.done = true;` を実行し、もう一度読み取った値を `+=` で段落の末尾に書き足します。',
    html: output, js: changeTask,
    predict: 'done を書き換えると、すでに段落に写した「前：」の後ろの文字も変わるでしょうか。',
    reason: '「前：false 後：true」と出ます。最初に段落に写した文字は残り、書き換えた後に読み取った値だけが true になります。',
    quiz: ['状態を書き換えずに、完了したかどうかを調べる式はどれですか。', ['task.done === true', 'task.done = true', 'task = true'], 0, '=== は比較です。task.done = true は完了状態を変えます。task そのものに代入しようとすると、const で宣言した変数なのでエラーになります。'],
    task: 'まだ本を返していない場合を試します。見本の `task.done` に代入する値だけを、未完了を表す値に変えましょう。',
    template: changeTask.replace('done = true', 'done = □'), accept: ['false'],
    mistake: ['true', 'true は完了を表します。見本と同じく、「後：」の右に true と出ます。'],
    edit: {
      choices: ['true', 'false'],
      quizHint: '記号の右側を代入する場合と、左右の値を比較する場合を区別しましょう。',
      hint: '用事を作ったときは未完了でした。波括弧の中で done に付けた値を探してください。',
    },
    result: '「前：false 後：false」と出ます。未完了を表す値を代入したので、用事の状態は変わりません。', review: 'object',
  },
]

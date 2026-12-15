type Question = {
  review: string
  prompt: string
  answers: [string, string, string]
  key: 0 | 1 | 2
  why: string
}

export const chapterQuestions: Record<number, [Question, Question, Question]> = {
  1: [
    {
      review: '1.2', prompt: 'このボタンに表示する言葉を「保存」に変えます。どの言語で書かれた箇所を直しますか。\n<button>追加</button>',
      answers: ['CSS', 'HTML', 'JavaScript'], key: 1,
      why: 'ここではHTMLの開始タグと終了タグの間にある「追加」が、ボタンに表示されます。色や押した後の動きはそのままで構いません。',
    },
    {
      review: '1.3', prompt: 'ボタンに次のCSSを使っています。文字の色だけを変えたいとき、どの指定を探しますか。\nbutton {\n  background-color: navy;\n  color: white;\n  padding: 8px;\n}',
      answers: ['color', 'background-color', 'padding'], key: 0,
      why: '文字色を決めるのは `color` です。`background-color` は背景色、`padding` は内側の余白を決めます。',
    },
    {
      review: '1.4', prompt: '「追加」を押すと次の二行が順に動きます。最後の一行だけを取り除くと、どうなりますか。\nlist.append(item);\nfield.value = "";',
      answers: ['項目が増えず、入力欄は空になる', '項目が増え、入力欄は空になる', '項目が増え、入力した文字も欄に残る'], key: 2,
      why: '一行目で一覧の末尾に項目を加えます。入力欄を空にしていたのは二行目なので、取り除くと入力した文字は残ります。',
    },
  ],
  2: [
    {
      review: 'tags', prompt: 'このページの主な見出しはどれですか。\n<h1>図書館だより</h1>\n<p>新着図書</p>\n<p>今月の休館日</p>',
      answers: ['新着図書', '今月の休館日', '図書館だより'], key: 2,
      why: '`h1` が囲んでいるのは「図書館だより」です。ほかの二つは `p` で囲まれた段落です。',
    },
    {
      review: '2.3', prompt: 'タブに表示する題名を決めるのは、どの要素ですか。\n<head><title>図書館</title></head>\n<body><h1>お知らせ</h1><p>明日は休館です。</p></body>',
      answers: ['title', 'h1', 'p'], key: 0,
      why: '文書の題名は `head` の中の `title` に書きます。「お知らせ」と「明日は休館です。」は本文に表示されます。',
    },
    {
      review: '2.5', prompt: '「休館」だけを重要な言葉として示します。□ に入るのはどれですか。\n<p>明日は<strong>休館□です。</p>',
      answers: ['<strong>', '</strong>', '</p>'], key: 1,
      why: '段落の中で開いた `strong` を「休館」の直後で閉じます。「です。」も段落に含まれるので、`</p>` は最後に置きます。',
    },
  ],
  3: [
    {
      review: '3.2', prompt: 'この一覧で、一つずつ点が付く項目は何件ですか。\n<ul>\n  <li>ノートと鉛筆</li>\n  <li>消しゴム</li>\n</ul>',
      answers: ['一件', '二件', '三件'], key: 1,
      why: '文中に品物は三つありますが、`li` は二つです。「ノートと鉛筆」が一つの項目になります。',
    },
    {
      review: 'list', prompt: '次の二件を、書かれた順に進める手順として示します。二件全体を囲むのはどの要素ですか。\n<li>用紙を受け取る</li>\n<li>名前を書く</li>',
      answers: ['li', 'ul', 'ol'], key: 2,
      why: '順序に意味があるので `ol` で囲みます。手順を一件ずつ囲む `li` はそのまま使えます。',
    },
    {
      review: 'class', prompt: '「返却」と同じクラス名が付いた項目は、ほかにどれがありますか。\n<ul>\n  <li class="today">返却</li>\n  <li class="later">予約</li>\n  <li class="today">買い物</li>\n</ul>',
      answers: ['買い物だけ', '予約だけ', '予約と買い物'], key: 0,
      why: '「返却」と「買い物」の `class` の値は両方とも `today` です。項目が離れていても同じ分類にできます。',
    },
  ],
  4: [
    {
      review: 'id', prompt: '「期限」の文字を押したときに二つ目の欄に移るには、□ に何を書きますか。\n<label for="□">期限</label>\n<input id="memo" name="task">\n<input id="due" name="day">',
      answers: ['memo', 'day', 'due'], key: 2,
      why: '二つ目の欄の `id` は `due` です。`day` はデータを取り出す名前、`memo` は一つ目の欄の目印です。',
    },
    {
      review: '4.3', prompt: 'この欄に「日曜日」と入力しました。値を探すキーは何ですか。\n<input id="day" name="deadline">',
      answers: ['day', 'deadline', '日曜日'], key: 1,
      why: '`name` の値がキーになります。入力した「日曜日」が、そのキーで取り出す値です。',
    },
    {
      review: 'form', prompt: '入力欄が空のままです。どのボタンを押すとブラウザーが入力を促しますか。\n<form>\n  <input name="title" required>\n  <button type="button">確認</button>\n  <button type="submit">登録</button>\n</form>',
      answers: ['「登録」だけ', '「確認」だけ', 'どちらも'], key: 0,
      why: '送信を始めるのは `type="submit"` の「登録」です。そのときにブラウザーが `required` の付いた欄を調べます。',
    },
  ],
  5: [
    {
      review: 'select',
      prompt: '次のHTMLに `.news { color: navy; }` を適用すると、どの文字が紺色になりますか。\n<p id="news">休館日</p>\n<p class="news">新着図書</p>',
      answers: ['「休館日」だけ', '「新着図書」だけ', '「休館日」と「新着図書」の両方'],
      key: 1,
      why: '`.news` の先頭のドットは、クラス名で要素を選ぶ印です。`class="news"` が付いた「新着図書」だけが紺色になります。`id="news"` の「休館日」を選ぶには `#news` を使います。',
    },
    {
      review: 'width',
      prompt: '次のCSSを適用した `<div class="card">` の幅は、左右の枠線を含めて何pxですか。\n.card {\n  box-sizing: content-box;\n  width: 80px;\n  padding: 8px;\n  border: 2px solid navy;\n}',
      answers: ['80px', '96px', '100px'],
      key: 2,
      why: '`content-box` を指定すると、`width` は内容の幅を表します。内容の幅80pxに、左右の内側の余白（8pxずつ）と枠線（2pxずつ）を足すと、全体の幅は 80 + 16 + 4 = 100px です。',
    },
    {
      review: 'space',
      prompt: '次のCSSで「予約」の文字を枠で囲みました。文字と枠線の間を広げるには、どの値を大きくしますか。\n.card {\n  padding: 6px;\n  border: 2px solid navy;\n  margin: 8px;\n}',
      answers: ['padding の 6px', 'border の 2px', 'margin の 8px'], key: 0,
      why: '文字と枠線の間は内側の余白です。`padding` を大きくすると、その分だけ文字が枠線から離れます。`border` の最初の値は枠線の太さ、`margin` は枠線の外側の余白です。',
    },
  ],
  6: [
    {
      review: '5.5',
      prompt: '文字色と余白を両方とも指定できるように、□ に記号を一つ入れます。どれを選びますか。\n.task {\n  color: navy□\n  padding: 8px;\n}',
      answers: ['コロン（:）', 'ドット（.）', 'セミコロン（;）'], key: 2,
      why: '二つの宣言の境目にはセミコロン `;` が必要です。改行だけでは区切れず、ブラウザーが次の行まで色の値として読むため、文字色も余白も反映されません。',
    },
    {
      review: 'flex',
      prompt: '二つのボタンを横に並べます。`gap: 12px` で空きができるのはどこですか。\n<div class="row">\n  <button>戻る</button>\n  <button>次へ</button>\n</div>\n<style>\n  .row { display: flex; gap: 12px; }\n</style>',
      answers: ['「戻る」と「次へ」の間', '「戻る」の左と「次へ」の右', '各ボタンの文字と枠線の間'], key: 0,
      why: '`gap` は隣り合う要素の間に空きを作ります。ここでは二つのボタンの間だけが12px空きます。ボタンの文字と枠線の間を広げるには、ボタンに `padding` を指定します。',
    },
    {
      review: 'axes',
      prompt: '横書きのページで、二つのボタンを縦に並べます。高さに余裕があるとき、ボタンはどこに並びますか。\n<div class="tools">\n  <button>保存</button>\n  <button>取消</button>\n</div>\n<style>\n  .tools {\n    display: flex;\n    height: 160px;\n    flex-direction: column;\n    justify-content: space-between;\n    align-items: center;\n  }\n</style>',
      answers: ['左右の端に一つずつ', '上下の端に一つずつ', '上下の中央に二つまとめて'], key: 1,
      why: '`column` で縦に並べると主軸は上下です。`justify-content: space-between` で「保存」が上端、「取消」が下端に来ます。`align-items: center` がそろえるのは左右の位置です。',
    },
  ],
  7: [
    {
      review: '6.5', prompt: 'このページで、入力欄を探した結果はどれですか。\n<input id="memo" name="task">\n<p id="out"></p>\n<script>\n  const field = document.querySelector("#task");\n</script>',
      answers: ['入力欄', '段落', '見つからないので null'], key: 2,
      why: '`#task` は `id="task"` を探します。`name` の一致では選べないので、入力欄なら `#memo` と書きます。',
    },
    {
      review: 'types', prompt: '次の二行を実行した後、`result` はどんな値になりますか。\nconst text = "3";\nconst result = Number(text) + 2;',
      answers: ['数値の5', '文字列の「32」', '文字列の「5」'], key: 0,
      why: '`Number(text)` で文字列を数値の3に変えてから2を足します。変換せずに `text + 2` と書くと「32」になります。',
    },
    {
      review: 'branch', prompt: '`out` は表示先の段落です。次のコードを実行すると、段落に何が出ますか。\nconst text = "";\nif (text === "") {\n  out.textContent = "未入力";\n} else {\n  out.textContent = "受付済み";\n}',
      answers: ['受付済み', '未入力', '何も出ない'], key: 1,
      why: '`text` は空文字列なので、`text === ""` が成り立ちます。最初の波括弧の中が実行されます。',
    },
  ],
  8: [
    {
      review: '7.3', prompt: 'この行を実行すると、関数 `showHint` はいつ呼び出されますか。\nbutton.addEventListener("click", showHint);',
      answers: ['登録した瞬間', 'ボタンをクリックしたとき', '欄の文字を書き換えたとき'], key: 1,
      why: '`showHint` は関数そのものです。`click` が起きたときに呼び出せるよう登録しています。`showHint()` と書くと、その場で呼び出します。',
    },
    {
      review: 'function', prompt: '次の関数を呼び出すと、`label` に何が入りますか。\nfunction mark(title) {\n  return "明日：" + title;\n}\nconst label = mark("散歩");',
      answers: ['散歩', '明日：title', '明日：散歩'], key: 2,
      why: '渡した「散歩」が `title` に入ります。「明日：」を付けた文字列が `return` で呼び出し元に返ります。',
    },
    {
      review: 'update', prompt: '二行目を実行すると、この用事はどんな状態ですか。\nconst task = { title: "返却", done: false };\ntask.done = true;',
      answers: ['名前は「返却」で、完了している', '名前は「返却」で、未完了のまま', '名前が「true」に変わる'], key: 0,
      why: '`task.done` への代入で完了を表す値だけが `true` に変わります。`task.title` は「返却」のままです。',
    },
  ],
  9: [
    {
      review: '8.2',
      prompt: '次のフォームに「予約」と入力し、送信しました。`new FormData(form)` で作った `data` から「予約」を取り出す式はどれですか。\n<form>\n  <input id="memo" name="task">\n  <button type="submit">追加</button>\n</form>',
      answers: ['data.get("task")', 'data.get("memo")', 'data.get("予約")'], key: 0,
      why: '送信する値のキーは `name` に書いた `task` です。`memo` は欄の `id` で、「予約」は取り出したい値です。',
    },
    {
      review: '8.3',
      prompt: '`value` は半角スペースだけの文字列です。送信時に呼ばれる関数の中で、次の処理をするとどうなりますか。\nconst text = value.trim();\nif (text === "") return;\nconst item = document.createElement("li");\nitem.textContent = text;\nlist.append(item);',
      answers: ['スペースを含む項目が一つ増える', '空の項目が一つ増える', '項目は増えない'], key: 2,
      why: '`trim()` で両端の空白を取ると、一文字も残りません。`text === ""` が成り立つので、`return` で関数を終えます。新しい `li` を作る行には進みません。',
    },
    {
      review: '8.4',
      prompt: '一覧 `list` には「予約」が一件あります。次のコードを実行すると、一覧はどう変わりますか。\nconst item = document.createElement("li");\nitem.textContent = "<b>返却</b>";\nlist.append(item);',
      answers: ['太字の「返却」が末尾に並ぶ', '「<b>返却</b>」が記号ごと並ぶ', '一件目の「予約」が「返却」に変わる'], key: 1,
      why: '`textContent` は `<b>` や `</b>` も文字として扱います。`list.append(item)` で新しい項目を末尾に加えるため、一件目の「予約」も残ります。',
    },
  ],
  10: [
    {
      review: 'array', prompt: '用事の名前と全体の件数を段落 `out` に表示します。画面に出るのはどれですか。\nconst tasks = ["予約", "受け取り", "返却"];\nout.textContent = tasks[0] + "／全" + tasks.length + "件";',
      answers: ['予約／全2件', '返却／全3件', '予約／全3件'], key: 2,
      why: '`tasks[0]` は先頭の「予約」です。最後の添字は2ですが、`tasks.length` が表すのは配列全体の件数なので3です。',
    },
    {
      review: 'push', prompt: '二行目を実行した直後、`tasks[1]` でどの値を取り出せますか。\nconst tasks = ["予約"];\ntasks.push("返却");',
      answers: ['返却', '予約', '2'], key: 0,
      why: '`push` は末尾に「返却」を加えます。先頭の「予約」が添字0なので、追加した用事は添字1です。件数は `tasks.length` で読みます。',
    },
    {
      review: 'each', prompt: '`list` は空の一覧です。次の処理で、用事はどの順に並びますか。\nconst tasks = [{ title: "予約" }, { title: "返却" }];\nfor (const task of tasks) {\n  const item = document.createElement("li");\n  item.textContent = task.title;\n  list.append(item);\n}',
      answers: ['返却、予約', '予約、返却', '返却だけ'], key: 1,
      why: '`for...of` はこの配列の先頭から一件ずつ取り出します。毎回新しい `li` を末尾に加えるため、一件目も残ります。',
    },
  ],
}

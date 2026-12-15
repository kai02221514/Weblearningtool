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
      prompt: '次のHTMLに `.news { color: navy; }` を適用すると、どの文字が紺色になりますか？\n<p id="news">休館日</p>\n<p class="news">新着図書</p>',
      answers: ['「休館日」だけ', '「新着図書」だけ', '「休館日」と「新着図書」の両方'],
      key: 1,
      why: '`.news` の先頭のドットは、クラス名で要素を選ぶ印です。`class="news"` が付いた「新着図書」だけが紺色になります。`id="news"` の「休館日」を選ぶには `#news` を使います。',
    },
    {
      review: 'width',
      prompt: '次のCSSを適用した `<div class="card">` の幅は、左右の枠線を含めて何pxですか？\n.card {\n  box-sizing: content-box;\n  width: 80px;\n  padding: 8px;\n  border: 2px solid navy;\n}',
      answers: ['80px', '96px', '100px'],
      key: 2,
      why: '`content-box` を指定すると、`width` は内容の幅を表します。内容の幅80pxに、左右の内側の余白（8pxずつ）と枠線（2pxずつ）を足すと、全体の幅は 80 + 16 + 4 = 100px です。',
    },
    {
      review: 'flex',
      prompt: '二つのボタンを横に並べます。`gap: 12px` で空きができるのはどこですか？\n<div class="row">\n  <button>戻る</button>\n  <button>次へ</button>\n</div>\n<style>\n  .row { display: flex; gap: 12px; }\n</style>',
      answers: ['「戻る」と「次へ」の間', '「戻る」の左と「次へ」の右', '各ボタンの文字と枠線の間'],
      key: 0,
      why: '`gap` は隣り合う要素の間に空きを作ります。ここでは二つのボタンの間だけが12px空きます。ボタンの文字と枠線の間を広げるには、ボタンに `padding` を指定します。',
    },
  ],
  6: [
    {
      review: '6.5', prompt: 'このページで、入力欄を探した結果はどれですか。\n<input id="memo" name="task">\n<p id="out"></p>\n<script>\n  const field = document.querySelector("#task");\n</script>',
      answers: ['入力欄', '段落', '見つからないので null'], key: 2,
      why: '`#task` は `id="task"` を探します。`name` の一致では選べないので、入力欄なら `#memo` と書きます。',
    },
    {
      review: 'types', prompt: '次の二行を実行した後、result はどんな値になりますか。\nconst text = "3";\nconst result = Number(text) + 2;',
      answers: ['数値の5', '文字列の「32」', '文字列の「5」'], key: 0,
      why: '`Number(text)` で文字列を数値の3に変えてから2を足します。変換せずに `text + 2` と書くと「32」になります。',
    },
    {
      review: 'branch', prompt: '`out` は表示先の段落です。次のコードを実行すると、段落に何が出ますか。\nconst text = "";\nif (text === "") {\n  out.textContent = "未入力";\n} else {\n  out.textContent = "受付済み";\n}',
      answers: ['受付済み', '未入力', '何も出ない'], key: 1,
      why: '`text` は空文字列なので、`text === ""` が成り立ちます。最初の波括弧の中が実行されます。',
    },
  ],
  7: [
    {
      review: '7.3', prompt: 'ここでは関数をいつ呼び出しますか。ボタンはまだ押していません。\nbutton.addEventListener("click", showHint);',
      answers: ['登録した瞬間', 'ボタンをクリックしたとき', '欄の文字を書き換えたとき'], key: 1,
      why: '`showHint` は関数そのものです。`click` が起きたときに呼び出せるよう登録しています。`showHint()` と書くと、その場で呼び出します。',
    },
    {
      review: 'function', prompt: '次の関数を呼び出すと、label に何が入りますか。\nfunction mark(title) {\n  return "明日：" + title;\n}\nconst label = mark("散歩");',
      answers: ['散歩', '明日：title', '明日：散歩'], key: 2,
      why: '渡した「散歩」が `title` に入ります。「明日：」を付けた文字列が `return` で呼び出し元に返ります。',
    },
    {
      review: 'update', prompt: '二行目を実行すると、この用事はどんな状態ですか。\nconst task = { title: "返却", done: false };\ntask.done = true;',
      answers: ['名前は「返却」で、完了している', '名前は「返却」で、未完了のまま', '名前が「true」に変わる'], key: 0,
      why: '`task.done` への代入で完了を表す値だけが `true` に変わります。`task.title` は「返却」のままです。',
    },
  ],
  8: [
    {
      review: '8.3', prompt: '次は送信時に呼ばれる関数の一部です。`value` が半角スペースだけの文字列なら、配列 `tasks` に何が加わりますか。\nconst text = value.trim();\nif (text === "") return;\ntasks.push(text);',
      answers: ['スペースだけの一件', '空文字列の一件', '何も加わらない'], key: 2,
      why: '両端の空白を取り除くと文字が残りません。`return` で関数の処理が終わるため、`push` まで進みません。',
    },
    {
      review: 'push', prompt: '二行目を実行した直後、tasks[1] は何ですか。\nconst tasks = ["予約"];\ntasks.push("返却");',
      answers: ['返却', '予約', '2'], key: 0,
      why: '`push` は末尾に「返却」を加えます。先頭の「予約」が添字0なので、追加した用事は添字1です。件数は `tasks.length` で読みます。',
    },
    {
      review: 'each', prompt: '次の処理で表示する名前は、どの順に並びますか。list は空の一覧です。\nconst tasks = [{ title: "予約" }, { title: "返却" }];\nfor (const task of tasks) {\n  const item = document.createElement("li");\n  item.textContent = task.title;\n  list.append(item);\n}',
      answers: ['返却、予約', '予約、返却', '返却だけ'], key: 1,
      why: '`for...of` はこの配列の先頭から一件ずつ取り出します。毎回新しい `li` を末尾に加えるため、一件目も残ります。',
    },
  ],
}

import type { Lesson } from './model'

const heading = '<p>週末</p>\n<p>本を返す</p>'
const steps = '<ol>\n  <li>本を借りる</li>\n  <li>本を返す</li>\n</ol>'
const today = '<style>.today { text-decoration: underline; }</style>\n<ul>\n  <li class="today">掃除</li>\n  <li>読書</li>\n</ul>'
const field = '<label for="day">期限</label>\n<input id="due" name="day">'
const form = '<form>\n  <label for="task-text">用事</label>\n  <input id="task-text" name="task" required>\n  <button type="button">追加</button>\n</form>'

export const markup: Lesson[] = [
  {
    id: 'tags', chapter: 2, title: '見出しと説明を分ける', goals: ['基本タグ'],
    explain: '今度は文章を変えずに、囲むタグだけを変えてみましょう。次の例では、上の「週末」をページの見出しにするつもりでした。',
    html: heading,
    predict: '「週末」と「本を返す」は、見出しと説明に分かれて見えるでしょうか。',
    reason: 'どちらも p で囲まれているので、二つの段落として並びます。最初の行に書いただけでは見出しになりません。',
    quiz: ['この例で「本を返す」の下にもう一段落加えるには、どの行を続けますか。', ['<h1>図書館へ行く</h1>', '<p>図書館へ行く</p>', '</p>図書館へ行く<p>'], 1, '段落は <p> で始まり、</p> で終わります。h1 で囲むと見出しになります。'],
    task: '一行目を主な見出しに変えます。「週末」という文字はそのまま残してください。',
    template: heading.replace('<p>週末</p>', '□'), accept: ['<h1>週末</h1>'],
    mistake: ['<h1>週末</p>', '見出しを始めたのに、終わりが段落になっています。スラッシュの後の名前を見直しましょう。'],
    edit: { choices: ['<p>週末</p>', '<h1>週末</p>', '<h1>週末</h1>'], quizHint: '段落を表すタグの名前と、スラッシュの位置を確かめます。', hint: '文字の前後にあるタグの名前を、両方とも見出しに合わせます。', other: ['<p>週末</p>', 'これでは見本と同じ段落です。見出しを表すタグを探しましょう。'] },
    result: '「週末」が見出しになり、その下に「本を返す」という段落が残ります。', review: '2.1',
  },
  {
    id: 'list', chapter: 3, title: '用事と手順を書き分ける', goals: ['リストの種類'],
    explain: '本を借りてから返すまでの手順を `ol` で表してみましょう。一つずつを `li` で囲むのは、順不同の一覧と同じです。',
    html: steps,
    predict: '「本を返す」の前には何が表示されますか。数字を直接書いた行があるかも確かめましょう。',
    reason: '「2.」が付きます。ol の中にある二つ目の li なので、ブラウザーが順に番号を付けます。',
    quiz: ['順番を気にせず買える品物の一覧に変えます。全体を囲む要素はどれですか。', ['ul', 'ol', 'li'], 0, '順番に意味がない一覧には ul を使います。ol は順序のある一覧、li はその中の一項目です。'],
    task: '「本を借りる」と「本を返す」の間に「本を読む」を一つの手順として入れます。',
    template: steps.replace('  <li>本を返す', '  □\n  <li>本を返す'), accept: ['<li>本を読む</li>'],
    mistake: ['<ol>本を読む</ol>', 'ol は手順全体を囲む要素です。すぐ上の項目のタグを見てください。'],
    edit: { choices: ['<ol>本を読む</ol>', '<li>本を読む</li>', '<p>本を読む</p>'], quizHint: '買う順番を入れ替えても、必要な品物は変わるでしょうか。', hint: '前後の手順と同じ形で囲めば、番号も順番に付きます。', other: ['<p>本を読む</p>', 'p は段落です。手順の一つとして番号が付く要素を探しましょう。'] },
    result: '「本を読む」が2番目に入り、「本を返す」は3番目になります。', review: '3.2',
  },
  {
    id: 'class', chapter: 3, title: '今日の用事に同じ目印を付ける', goals: ['class'],
    lead: [
      '一覧が長くなると、今日済ませたい用事が埋もれてしまいます。順番を入れ替えずに、今日の分にだけ下線を引いてみましょう。',
      '`<li class="today">` のように、開始タグに `class` 属性を書き足します。引用符で囲んだ `today` が、この項目に付けた **クラス名** です。',
    ],
    explain: '同じ仲間にしたい項目には、何件でも同じクラス名を付けられます。ここでは `style` の中に、`today` の付いた項目に下線を引くCSSを用意しました。CSSの書き方は第5章で扱います。',
    html: today,
    predict: '「掃除」と「読書」のうち、下線が付くのはどちらですか。',
    reason: '「掃除」です。class で分類し、その分類にCSSが下線を付けています。クラス名を付けただけで線が引かれるわけではありません。',
    quiz: ['一件目のクラス名を tomorrow に変え、CSSはそのままにします。下線が付く項目は何件ですか。', ['二件', '一件', '一件もない'], 2, 'today という目印がどちらの項目にもないため、下線を引く対象がなくなります。'],
    task: '「読書」も今日の用事に加えます。「掃除」と同じ下線が付くように、二件目の開始タグを選んでください。',
    template: today.replace('<li>読書', '□読書'), accept: ['<li class="today">'],
    mistake: ['<li class=".today">', 'ドットも名前に含まれてしまいます。HTMLには「掃除」と同じ名前だけを書きます。'],
    edit: { choices: ['<li class="today">', '<li class=".today">', '<li class="tomorrow">'], quizHint: '「読書」の開始タグにも目印があるか確かめましょう。', hint: '一件目の引用符の中と、候補の引用符の中を見比べます。', other: ['<li class="tomorrow">', 'tomorrow は別の分類です。このCSSは today の項目だけに下線を付けます。'] },
    result: '「掃除」と「読書」の両方に下線が付きます。', review: '3.4',
  },
  {
    id: 'id', chapter: 4, title: 'ラベルと入力欄を結び付ける', goals: ['id', 'for'],
    explain: '同じページの中で `id` は重複させません。複数の要素に同じ名前を付けられる `class` との違いです。今度は「期限」のラベルと欄を見てみましょう。`name` は入力した値に付ける名前です。次の節で使い方を確かめます。',
    html: field,
    predict: '「期限」の文字を押すと、隣の欄にカーソルが入るでしょうか。',
    reason: '入りません。ラベルが探しているのは id が day の欄です。ここで day と書かれているのは name のほうです。',
    quiz: ['同じページにもう一つ欄を作ります。二つの id をどう付ければ、一つずつ区別できますか。', ['両方とも due', '両方とも day', '一方は due、もう一方は memo'], 2, '同じ id が二つあると、どちらの欄を指すか区別できません。それぞれに別の名前を付けます。'],
    task: '「期限」を押したときに欄に移れるよう、ラベルの for だけを直します。',
    template: field.replace('for="day"', 'for="□"'), accept: ['due'],
    mistake: ['day', 'day は入力した値の名前です。ラベルと結び付けるには id の値を使います。'],
    edit: { choices: ['day', 'due', '期限'], quizHint: 'id は一つの要素を指す目印です。', hint: 'input に書いてある二つの属性のうち、id の引用符の中を見ましょう。', other: ['期限', '「期限」は画面に表示する文字です。移動先の欄の目印を探しましょう。'] },
    result: '「期限」の文字を押してから、欄に「明日」と入力できるか試してください。', review: '4.1',
  },
  {
    id: 'form', chapter: 4, title: '送信前に空欄を見つける', goals: ['フォーム', 'name'],
    explain: 'では、ボタンを一つだけ残したフォームで、空欄のチェックが働く条件を確かめましょう。入力欄の `required` は残してあります。',
    html: form,
    predict: '用事を書かずに「追加」を押します。入力を促す案内は出ますか。',
    reason: 'このボタンは type="button" なので、押しても送信の手続きが始まりません。必須欄のチェックも始まりません。',
    quiz: ['このフォームで「返却」と入力しました。送信するときに「返却」と組になるキーはどれですか。', ['task', 'task-text', '返却'], 0, '入力欄の name が task なので、キーは task です。task-text は欄の目印、返却は入力した値です。'],
    task: '空欄のまま「追加」を押すと案内が出るように、ボタンの種類を変えます。',
    template: form.replace('type="button"', 'type="□"'), accept: ['submit'],
    mistake: ['button', 'この種類では送信が始まりません。送信を始めるボタンを選んでください。'],
    edit: { choices: ['button', 'submit'], quizHint: 'ラベルの for が指す目印と、送信に使う名前を区別しましょう。', hint: '見本10の「追加」ボタンで type に何を指定したか思い出しましょう。' },
    result: '何も入力せずに「追加」を押すと、ブラウザーが入力を促します。', review: '4.3',
  },
]

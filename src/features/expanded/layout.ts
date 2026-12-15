import type { Lesson } from './model'

const card = '<div class="card">買い物</div>\n<div>次の用事</div>'
const buttons = '<div class="row">\n  <button>追加</button>\n  <button>取消</button>\n</div>'
const select = '.today { color: navy; }'
const space = '.card {\n  padding: 12px;\n  border: 2px solid navy;\n  margin: 8px;\n  background: lightblue;\n}'
const width = 'div {\n  width: 100px;\n  padding: 10px;\n  border: 2px solid navy;\n}\n.fit { box-sizing: border-box; }'
const flex = '.row {\n  display: flex;\n  gap: 24px;\n}'
const axes = '.row {\n  display: flex;\n  height: 100px;\n  background: lightblue;\n  gap: 8px;\n  justify-content: space-between;\n  align-items: center;\n}'

export const layout: Lesson[] = [
  {
    id: 'select', chapter: 5, title: '色を変える項目をセレクタで選ぶ', goals: ['セレクタ'],
    lead: ['次は、三件の用事のうち、今日済ませたい二件だけを紺色にしてみましょう。用事を一件ずつ段落 `p` に書き、今日の分に `class="today"` を付けます。'],
    explain: 'セレクタを `p` と書くと、すべての段落を選びます。`.today` はクラス名が `today` の要素を選びます。`id` は一つの要素を見分けるための目印です。同じページの中で、複数の要素に同じ `id` の値を付けてはいけません。「散歩」の `id="walk"` を使うなら、先頭に `#` を付けて `#walk` と書きます。ドットや `#` はCSSで使う印です。',
    html: '<p class="today">返却</p>\n<p id="walk">散歩</p>\n<p class="today">買い物</p>',
    css: select,
    predict: '「返却」「散歩」「買い物」のうち、紺色になるのはどれでしょうか。',
    reason: '「返却」と「買い物」です。離れた段落でも、同じクラス名が付いていれば一つのルールで色を変えられます。',
    quiz: ['見本の .today を p に変えます。紺色になる用事はどれですか。', ['「散歩」だけ', '「返却」と「買い物」', '三件すべて'], 2, 'どの用事も p で囲まれています。要素名で選ぶと、class や id が違っていても三件とも選ばれます。'],
    task: '「散歩」だけを紺色にします。見本のセレクタをどれに置き換えますか。',
    template: select.replace('.today', '□'), accept: ['#walk'], mistake: ['.walk', 'ドットはクラス名を探す印です。「散歩」に付いている属性は id です。'],
    edit: { quizHint: '三つの開始タグを見比べます。共通している要素名は何でしょうか。', choices: ['.walk', '#walk', 'p'], hint: '「散歩」の開始タグを見て、名前の前に付ける印を決めましょう。', other: ['p', 'p では三件とも紺色になります。「散歩」だけに付いている id を使います。'] },
    result: '「散歩」だけが紺色になり、ほかの二件は元の文字色に戻ります。', review: 'class',
  },
  {
    id: 'space', chapter: 5, title: '文字と枠の間を広げる？　枠の外を空ける？', goals: ['padding', 'border', 'margin'],
    lead: [
      '用事の周りに枠を付けると、余白がどこにあるのか見分けやすくなります。「買い物」を `div` で囲み、`card` というクラス名を付けてみましょう。`div` は、内容をひとまとめにする要素です。',
      'CSSでは、要素を一つの箱として扱います。中心にあるのは文字などの内容です。その周りを、内側の余白、枠線、外側の余白が順に囲みます。この仕組みを **ボックスモデル** と呼びます。',
      '文字が枠に近すぎるときは、内側の余白 `padding` を広げます。枠ごと次の用事から離したいときは、外側の余白 `margin` を広げます。',
    ],
    explain: '境目になる枠線が `border` です。`2px` は太さが2ピクセル、`solid` は実線、`navy` は紺色を表します。背景には `background: lightblue;` で水色を付けます。',
    html: card, css: space,
    predict: '文字と枠の間、枠と「次の用事」の間。水色になるのはどちらでしょうか。',
    reason: '文字と枠の間です。背景は padding の部分にも付きます。枠の外の margin は透明なので、ページの背景が見えます。',
    quiz: ['padding を 12px から 20px に変えると、どこが広がりますか。', ['文字と枠の間', '枠線の太さ', '枠の外側の余白'], 0, 'padding は枠の内側の余白です。枠線の太さは border、外側の余白は margin が決めます。'],
    task: '文字と枠の間はそのままにして、枠と「次の用事」の間を20px空けたいとき、どの指定を入れますか。',
    template: space.replace('margin: 8px', '□'), accept: ['margin: 20px'], mistake: ['padding: 20px', 'padding を大きくすると、文字と枠の間が広がります。変えたいのは枠の外側です。'],
    edit: { quizHint: '枠を境に、文字がある側と、次の用事がある側に分けて考えましょう。', choices: ['padding: 20px', 'border: 20px solid navy', 'margin: 20px'], hint: '「次の用事」が枠の内側と外側のどちらにあるか考えましょう。', other: ['border: 20px solid navy', 'border を変えると、枠線自体が太くなります。線の外側の余白を指定しましょう。'] },
    result: '枠と「次の用事」の間が12px広がりました。文字と枠の間は12pxのままです。', review: '5.3',
  },
  {
    id: 'width', chapter: 5, title: '同じ幅を指定した二つの枠がそろわない理由', goals: ['content-box', 'border-box'],
    lead: [
      '一覧に並べる二つの枠に、同じ幅を指定したのに、右端がそろいません。原因は、指定した幅に余白と枠線を含めるかどうかです。',
      '幅は `width` で指定し、どこまでを幅に含めるかは `box-sizing` で決めます。上の `div` では、`box-sizing` を省略したので初期値の `content-box` が使われます。内容の幅を100px確保してから、左右に余白と枠線を足します。',
    ],
    explain: '下の `div` には `class="fit"` を付けました。`.fit` のルールに `box-sizing: border-box;` と書くと、内容、左右の内側の余白、枠線がすべて100pxの中に収まります。外側の `margin` は、どちらの幅にも含みません。',
    html: '<div>上の用事</div>\n<div class="fit">下の用事</div>', css: width,
    predict: '上の枠の左端から右端までは何ピクセルでしょうか。下の枠と何ピクセル違いますか。',
    reason: '上は124pxです。内容の100pxに、余白を左右10pxずつ、枠線を左右2pxずつ足します。下は枠まで含めて100pxなので、差は24pxです。',
    quiz: ['下の枠で、文字を入れる部分の幅は何pxですか。', ['100px', '76px', '80px'], 1, '枠全体の100pxから、左右の余白20pxと枠線4pxを引きます。余白だけを引いた80pxには、まだ枠線が含まれています。'],
    task: '左右の枠線を含めた幅が上下とも124pxになるように、下の枠の box-sizing を変えます。',
    template: width.replace('border-box', '□'), accept: ['content-box'], mistake: ['border-box', '下の枠は100pxのままです。上の枠のように、まず内容に100pxを使える設定にしましょう。'],
    edit: { quizHint: '左右それぞれの余白と枠線を、全体の幅から引きます。', choices: ['content-box', 'border-box'], hint: '上の div には box-sizing を書いていません。初期値では、何に100pxを使いますか。' },
    result: 'どちらも内容の幅が100pxになり、枠線まで含めた幅が124pxでそろいます。', review: 'space',
  },
  {
    id: 'flex', chapter: 6, title: '二つのボタンの間だけを空ける', goals: ['Flexbox', 'gap'],
    lead: [
      '用事の一覧の上に「追加」と「取消」を並べます。ボタンが近すぎると、押し間違えそうです。「追加」の位置はそのままにして、ボタン同士の間だけを広げましょう。',
      'ここでは二つの `button` を一つの `div` で囲みます。囲む側の `div` が親要素で、そのすぐ内側にある二つの `button` が子要素です。',
    ],
    explain: '**Flexbox** は、親要素の中で子要素を横や縦に並べる仕組みです。親の `.row` に `display: flex;` と書くと、この横書きの例ではボタンが左から右に並びます。`gap` は隣り合う子要素の間に空きを作ります。',
    html: buttons, css: flex,
    predict: '24pxの空きは、「追加」の左にもできるでしょうか。',
    reason: '24px空くのはボタン同士の間だけです。左端にも余白を作りたければ、親要素の padding を使えます。',
    quiz: ['二つのボタンをまとめて並べるには、どの要素に display: flex を指定しますか。', ['「追加」の button', '二つを囲む div', '「取消」の button'], 1, '二つのボタンの並び方は、両方を囲む親要素で決めます。見本の .row がその div を選んでいます。'],
    task: '「追加」の左端は動かさず、ボタン同士の間隔だけを40pxに広げます。どの指定を入れますか。',
    template: flex.replace('gap: 24px', '□'), accept: ['gap: 40px'], mistake: ['padding: 40px', '親要素の内側に余白ができ、「追加」の左にも空きができます。'],
    edit: { quizHint: '二つの開始タグと、それらをひとまとめにしているタグを見分けましょう。', choices: ['margin: 40px', 'gap: 40px', 'padding: 40px'], hint: '二つのボタンを囲む領域と、ボタンとボタンの間を区別しましょう。', other: ['margin: 40px', 'margin は二つのボタンを囲む親要素の外側を空けます。'] },
    result: 'ボタンの間が40pxに広がります。「追加」の左端は動きません。', review: 'space',
  },
  {
    id: 'axes', chapter: 6, title: '並べる向きに合わせてボタンの位置を決める', goals: ['主軸', '交差軸', 'flex-direction'],
    lead: [
      '今度は「追加」と「取消」を水色の帯の両端に置き、高さの中央にそろえます。帯の高さは `height: 100px;` です。',
      'Flexboxでは、ボタンを並べる向きを **主軸**、それと直角に交わる向きを **交差軸** と呼びます。横並びなら主軸は左右、交差軸は上下です。',
      '主軸に沿って余った空間をどう使うかは `justify-content` で決めます。`space-between` は最初と最後のボタンを両端に置き、余った分を間に配ります。`center` なら二つをまとめて中央に寄せます。',
    ],
    explain: '交差軸に沿って位置をそろえるのは `align-items` です。値を `center` にすると、横並びのボタンが上下の中央にそろいます。',
    html: buttons, css: axes,
    explore: '並べる向きは `flex-direction` で決めます。省略したときの値は `row` です。この横書きの例で `column` に変えると、ボタンが上から下に並びます。図で向きを切り替えて、主軸がどう変わるか確かめましょう。',
    predict: 'ボタン同士の間隔は、gap で指定した8pxぴったりでしょうか。水色の帯の幅に余裕がある場合を考えてください。',
    reason: '8pxより広くなります。space-between は、gap の8pxに加えて、帯の余った幅も二つのボタンの間に配ります。',
    quiz: ['図で縦並び（column）に変えたとき、上下の両端にボタンを置くのはどの指定ですか。', ['align-items: center', 'gap: 8px', 'justify-content: space-between'], 2, '縦並びでは上下が主軸です。主軸の両端に置く指定は justify-content: space-between です。align-items は左右の位置をそろえます。'],
    task: '見本の横並びに戻ります。ボタンの間を8pxだけ空けて、二つをまとめて帯の中央に寄せます。',
    template: axes.replace('space-between', '□'), accept: ['center'], mistake: ['space-between', '両端に分かれたままです。余った幅を左右の端に半分ずつ残す値を選びましょう。'],
    edit: { quizHint: '縦並びで上下に伸びる軸の名前を図で確認しましょう。', choices: ['space-between', 'center'], hint: '横並びでは左右が主軸です。両端に分けず、二つをひとまとめにする値を探しましょう。' },
    result: 'ボタンの間には8pxだけ残り、二つが水色の帯の中央に並びます。', review: 'flex',
  },
]

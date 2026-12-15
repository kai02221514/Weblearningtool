import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition, LearningMaterialSection } from '../material/types'

export const cssPauses: Record<string, string> = {
  select: '今日の用事が二件あるとき、同じクラス名を付けておくと、何が便利でしょうか。',
  '5.3': '文字の色と余白を続けて指定するとき、二つの宣言をどの記号で区切りましたか。',
  width: '枠を含めて幅を100pxに収めたいとき、box-sizing にどの値を指定しますか。',
  '5.7': '色と余白を指定した二行が合っていても、どちらも反映されないことがあります。HTMLとCSSのどこを見比べますか。',
  axes: 'ボタンを縦に並べたとき、左右の位置をそろえるのはどの指定でしたか。',
}

const paragraph = (content: string): LearningMaterialBlock => ({ kind: 'paragraph', content })

// Reuse the working HTML and CSS. Keep the source ids for existing bookmarks.
export function cssReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  const examples = exampleSources(base)
  const list = examples.get('11')!.html
  const rules = examples.get('13')!.css!
  const sections: LearningMaterialSection[] = [
    {
      sectionId: 'css-811-purpose', title: '5.1　先に取り組む用事に目印を付ける',
      blocks: [
        paragraph('用事の一覧を開いたとき、先に取り組む一件がすぐに見つかるようにしましょう。第3章の練習では、「掃除」と「読書」に同じクラス名を付けると、CSSによって両方に下線が付きました。今回は「見本を読む」だけを紺色にします。'),
        paragraph('まず、二つの `li` の開始タグを比べてください。一件目だけに `class="task"` と書いてあります。`class` は、同じ扱いにしたい要素に共通の名前を付けるための属性です。引用符で囲んだ `task` が、その名前（クラス名）です。'),
        {
          ...examples.get('11')!, title: '見本11　HTMLだけで作った一覧',
          task: 'クラス名を付けた一件目は、二件目と違う色で表示されるでしょうか。',
          observe: '二件とも同じ色です。`task` は項目を見分けるための名前です。どんな色にするかは、まだ決めていません。',
        },
        paragraph('文字の色や余白など、ページの見た目を指定する言語が **CSS** です。次は、HTMLに書いた `task` を手がかりに、色を変える項目をCSSで選びます。'),
      ],
    },
    {
      sectionId: 'css-811-class', title: '5.2　色を変える項目をセレクタで選ぶ',
      blocks: [
        paragraph('「見本を読む」に付けたクラス名は `task` でした。CSSでは、先頭にドットを付けて `.task` と書くと、この名前を持つ要素を選べます。どの要素に指定を適用するかを示す部分が **セレクタ** です。'),
        {
          ...examples.get('12')!, title: '見本12　クラス名を使って文字色を変える',
          task: 'HTMLの `task` とCSSの `.task` を見つけてください。紺色になるのはどちらの用事ですか。',
          observe: '「見本を読む」だけが紺色になります。二つ目の `li` には `task` というクラス名が付いていません。',
        },
        paragraph('セレクタに続く波括弧 `{ }` の中に、選んだ要素の見た目を書きます。`color: navy;` は「文字色を紺色にする」という指定です。セレクタから閉じ波括弧までを一つの **ルール** と呼びます。'),
      ],
    },
    {
      sectionId: 'css-811-rule', title: '5.3　文字を紺色にしたまま、余白を加える',
      blocks: [
        paragraph('「見本を読む」を箇条書きの点から少し離すため、色を指定した波括弧の中に一行足します。'),
        paragraph('`color: navy;` は一つの **宣言** です。変えるものを表す **プロパティ** `color` と、具体的な **値** `navy` の間にコロン `:` を置きます。'),
        paragraph('宣言の区切りはセミコロン `;` です。二つ目の宣言では `padding` で文字の周りに余白を付けます。'),
        {
          ...examples.get('13')!, title: '見本13　文字の周りに余白を加えた一覧',
          task: '一件目と二件目で、点から文字までの間隔を比べてください。二件の文字色はどうなっていますか。',
          observe: '紺色の「見本を読む」だけ、点から文字までの間隔が広がります。`padding` に値を一つ書くと、上下左右に同じ幅の余白が付きます。',
        },
        paragraph('`rem` は、ページ全体を囲む `html` 要素の文字サイズを基準にした長さの単位です。`0.5rem` はその半分です。基準が16ピクセルなら、8ピクセルずつ空きます。'),
        paragraph('章末の実践では、HTMLの `<style>` と `</style>` の間にあるCSSで、二つの宣言の区切りを確かめます。'),
      ],
    },
    {
      sectionId: 'css-811-placement', title: '5.4　HTMLの目印から、直したいCSSを探す',
      blocks: [
        paragraph('第5章で「見本を読む」の文字に色と余白を付けました。余白だけをもう少し広げるには、どの行を直せばよいでしょうか。見本14ではHTMLとCSSが一つのファイルに入っています。まず、HTMLで用事の名前を探し、どんな目印が付いているか確かめます。'),
        {
          ...examples.get('14')!, title: '見本14　一覧の項目からクラス名を読み取る',
          task: '本文を囲む `body` の中で「見本を読む」を探します。開始タグにあるクラス名を使うと、セレクタはどう書けますか。',
          observe: '一件目のクラス名は `task` です。CSSでは、この名前の前にドットを付けた `.task` を探します。',
        },
        paragraph('次は同じファイルの上のほうにある `head` を見ます。この中の `<style>` から `</style>` までが、CSSを書いた部分です。'),
        {
          kind: 'exampleRef', exampleNumber: '14', focus: { language: 'html', from: '<style>', to: '</style>' },
          task: '紺色を保ったまま余白を広げるには、どの値を大きくしますか。',
          observe: '`.task` の中にある `padding` の値を、例えば `0.5rem` から `1rem` に変えます。`color` の値は `navy` のままです。',
        },
        paragraph('「コード全体を見る」を開くと、一つのファイルの中で `style` と `body` の位置を確かめられます。'),
      ],
    },
    {
      sectionId: 'css-811-debug', title: '5.5　文字色も余白も変わらない原因を探す',
      blocks: [
        paragraph('別の例を見てみましょう。文字色だけを指定したときは、「見本を読む」が紺色になっていました。ところが、余白を指定する行を足すと、文字色も余白も反映されなくなりました。HTMLにある `class="task"` とCSSの `.task` は合っています。次に調べるのは、二つの宣言の境目です。'),
        {
          kind: 'comparison', language: 'css',
          task: '二つの一覧を比べて、色と余白が付いているほうを探してください。コードでは `navy` のすぐ後にどんな違いがありますか。',
          cases: [
            { label: '書き足した直後', html: list, code: rules.replace('navy;', 'navy') },
            { label: '一文字直した後', html: list, code: rules },
          ],
          observe: '最後の宣言の末尾では、セミコロン `;` を省略できます。この例でも、文字色だけを指定したときは `;` を省略していました。次の宣言を加えるときは、二つの宣言を `;` で区切ります。改行だけで区切ると、ブラウザーは `navy` から次の行の `0.5rem` までを色の値として読みます。色として使えず、余白の指定も独立していないため、両方とも反映されません。',
        },
        paragraph('行を追加した後に表示がおかしくなったら、書き足した行と、その一つ前の行末を続けて読んでみてください。'),
      ],
    },
    {
      sectionId: 'css-811-apply', title: '5.7　クラス名を変えたら、どの行を直す？',
      blocks: [
        paragraph('今度は宣言の区切りが正しいのに、色も余白も付きません。「見本を読む」のクラス名を `task` から `today` に変えた後、CSSは元のままです。'),
        { kind: 'code', language: 'html', content: list.replace('class="task"', 'class="today"') },
        { kind: 'code', language: 'css', content: rules },
        paragraph('一件目だけに色と余白を付けるには、CSSの先頭にある `.task` をどれに置き換えますか。'),
      ],
    },
    {
      sectionId: 'css-811-focus', title: '5.6　キーボードで操作する場所に輪郭を付ける',
      blocks: [
        paragraph('見本15には、用事を入力する欄 `input` と「追加」ボタン `button` があります。欄に文字を入力してTabキーを押すと、次に操作できるのはどちらでしょうか。'),
        paragraph('入力欄やボタンが次のキー操作を受け付けるとき、その要素に **フォーカス** があるといいます。見本では青い輪郭が目印です。'),
        {
          ...examples.get('15')!, title: '見本15　入力欄からボタンへ移動する',
          task: '入力欄に `a` と打ち、Tabキーを押します。続けてShiftキーを押しながらTabキーを押すと、青い輪郭と文字はどうなりますか。',
          observe: '通常、輪郭が入力欄から「追加」に移り、もう一度入力欄に戻ります。`a` は欄に残ります。この見本では移動だけを試すので、ボタンを押しても用事は増えません。',
        },
        paragraph('`:focus-visible` は、フォーカスがある要素のうち、ブラウザーが目印を表示したほうがよいと判断したものを選ぶ条件です。コンマ `,` で二つのセレクタを並べ、どちらにも同じ輪郭を使っています。'),
        paragraph('端末や設定によってはTabキーでボタンに移れません。キーボードが使えないときも、次の表で輪郭が付く場所をたどれます。'),
        {
          kind: 'table', headers: ['条件に合うセレクタ', '輪郭が付く場所'],
          rows: [['`input:focus-visible`', '「やること」の入力欄'], ['`button:focus-visible`', '「追加」ボタン']],
        },
        { kind: 'paragraph', summary: '輪郭の太さ、色、位置の指定を読み解く', content: '`outline` は輪郭です。`2px solid #1456a0` は、太さが2ピクセルの実線で、色は青という指定です。ここでの `#` は色を表す番号の先頭に付きます。`outline-offset` は部品から輪郭までの間隔です。' },
        paragraph('青い輪郭が「追加」に移っても、文字は欄に残ります。輪郭を目で追うと、次のキー操作を受け付ける場所が分かります。'),
      ],
    },
  ]
  return { ...base, sections }
}

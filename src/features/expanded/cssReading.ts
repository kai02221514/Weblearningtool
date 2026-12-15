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
        paragraph('第3章では「掃除」と「読書」に同じ目印を付け、用意してあったCSSで下線を引きました。今度は自分でCSSを指定して、先に取り組む「見本を読む」だけを紺色にしてみましょう。'),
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
      sectionId: 'css-811-rule', title: '5.3　文字の色を変えたまま、余白を足す',
      blocks: [
        paragraph('「見本を読む」の文字を、箇条書きの点から少し離してみましょう。色の指定はそのまま残し、同じ波括弧の中にもう一行書き足します。'),
        paragraph('`color: navy;` のうち、変えるものを示す `color` が **プロパティ**、具体的な色を示す `navy` が **値** です。間にコロン `:` を置きます。この一組の指定を **宣言** と呼びます。'),
        paragraph('宣言を二つ書くときは、セミコロン `;` で区切ります。二つ目の宣言に使う `padding` は、文字の周りに空ける余白を決めます。'),
        {
          ...examples.get('13')!, title: '見本13　文字の周りに余白を加えた一覧',
          task: '一件目と二件目で、点から文字までの間隔を比べてください。二件の文字色はどうなっていますか。',
          observe: '紺色の「見本を読む」だけ、点から文字までの間隔が広がります。`padding` に値を一つ書くと、上下左右に同じ幅の余白が付きます。',
        },
        paragraph('`rem` は、ページ全体を囲む `html` 要素の文字サイズを基準にした長さの単位です。`0.5rem` はその半分です。基準が16ピクセルなら、8ピクセルずつ空きます。'),
        paragraph('最後の宣言では `;` を省けますが、後から行を足しやすいように、ここでは毎行の末尾に書きます。'),
      ],
    },
    {
      sectionId: 'css-811-placement', title: '5.4　HTMLの目印から、直したいCSSを探す',
      blocks: [
        paragraph('余白の広さを調整するには、どこに書いた `padding` を直せばよいでしょうか。章末の実践課題では、HTMLとCSSが一つのファイルに入っています。「見本を読む」がある一覧を使って、目的の行を探してみましょう。'),
        {
          ...examples.get('14')!, title: '見本14　一覧の項目からクラス名を読み取る',
          task: '本文を囲む `body` の中で「見本を読む」を探します。開始タグにあるクラス名を使うと、セレクタはどう書けますか。',
          observe: '一件目のクラス名は `task` です。CSSでは、この名前の前にドットを付けた `.task` を探します。',
        },
        paragraph('次は同じファイルの先頭にある `head` を見ます。この中の `<style>` から `</style>` までが、CSSを書いた部分です。'),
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
        paragraph('余白の行を書き足したら、今まで付いていた文字色まで消えてしまいました。HTMLにある `class="task"` とCSSの `.task` は合っています。次に調べるのは、二つの宣言の境目です。'),
        {
          kind: 'comparison', language: 'css',
          task: '二つの一覧を比べて、色と余白が付いているほうを探してください。コードでは `navy` のすぐ後にどんな違いがありますか。',
          cases: [
            { label: '書き足した直後', html: list, code: rules.replace('navy;', 'navy') },
            { label: '一文字直した後', html: list, code: rules },
          ],
          observe: '改行だけでは宣言が区切られません。`;` が抜けると、ブラウザーは `navy` から次の行の `0.5rem` までを色の値として読みます。色として使えず、余白の指定も独立していないため、両方とも反映されません。',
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
        paragraph('ボタンを並べたら、キーボードでも使えるか確かめましょう。例えば、用事を入力してからTabキーを押したとき、次に操作するのがどのボタンか分かるでしょうか。'),
        paragraph('キーボードの操作を受け付ける位置を **フォーカス** と呼びます。ここでは入力欄と「追加」ボタンのどちらにフォーカスがあるか、青い輪郭で見分けます。'),
        {
          ...examples.get('15')!, title: '見本15　入力欄からボタンへ移動する',
          task: '入力欄に `a` と打ち、Tabキーを押します。続けてShiftキーを押しながらTabキーを押すと、青い輪郭と文字はどうなりますか。',
          observe: '通常、輪郭が入力欄から「追加」に移り、もう一度入力欄に戻ります。`a` は欄に残ります。この見本では移動だけを試すので、ボタンを押しても用事は増えません。',
        },
        paragraph('セレクタの `:focus-visible` は、ブラウザーがフォーカスの位置を示す必要があると判断したときに当てはまる条件です。コンマ `,` で二つのセレクタを並べ、どちらにも同じ輪郭を使っています。'),
        paragraph('端末や設定によってはTabキーでボタンに移れません。キーボードが使えないときも、次の表で輪郭が付く場所をたどれます。'),
        {
          kind: 'table', headers: ['条件に合うセレクタ', '輪郭が付く場所'],
          rows: [['`input:focus-visible`', '「やること」の入力欄'], ['`button:focus-visible`', '「追加」ボタン']],
        },
        { kind: 'paragraph', summary: '輪郭の太さ、色、位置の指定を読み解く', content: '`outline` は輪郭です。`2px solid #1456a0` は、太さが2ピクセルの実線で、色は青という指定です。ここでの `#` は色を表す番号の先頭に付きます。`outline-offset` は部品から輪郭までの間隔です。' },
        paragraph('輪郭がボタンに移ったとき、入力した文字はどこに残っていましたか。次の章では、入力欄に残った文字をJavaScriptで読み取ります。'),
      ],
    },
  ]
  return { ...base, sections }
}

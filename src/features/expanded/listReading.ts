import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition, LearningMaterialSection } from '../material/types'

const paragraph = (content: string): LearningMaterialBlock => ({ kind: 'paragraph', content })

export const listChecks = {
  '8.5': {
    prompt: '入力欄はこのまま使います。「本を返す」を読み取るには、`data.get("task")` をどう書き換えますか。',
    choices: ['data.get("task-text")', 'data.get("todo")', 'data.get("#todo")'],
    key: 1,
    hint: '入力欄を探すときと、送信された値を探すときでは、手がかりにする属性が違います。見本18で二つの結果を比べてみましょう。',
    why: 'この欄の `name` は `todo` です。`get` に渡すのは、この名前だけです。元の `"task"` では値が見つからず、`null` が返ります。文字列かどうかを調べる行で処理が終わるため、用事は増えません。`"todo"` に直すと「本を返す」が取り出せて、配列に加えるところまで進めます。',
    review: '8.2',
  },
}

export function listReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  const examples = exampleSources(base)
  const sections: LearningMaterialSection[] = [
    {
      sectionId: 'js-830-goal', title: '8.1　二件目を追加しても、一件目を残す',
      blocks: [
        paragraph('「本を返す」と入力した後で、もう一つ「水をやる」という用事を思い出しました。同じ段落の文字を書き換えると、最初に書いた「本を返す」が消えてしまいます。'),
        paragraph('二件とも残すには、用事を一件ずつ別の項目にして、次のように並べます。'),
        { kind: 'list', ordered: false, items: ['本を返す', '水をやる'] },
        paragraph('第3章では、一覧を作るときに `ul` の中に項目の数だけ `li` を書きました。今度は、フォームで受け取った用事をJavaScriptで一件ずつ `li` にします。'),
        paragraph('まずは、送信した文字が一覧に届くまでをたどります。次に、用事を配列に残しておくと、件数を調べたり、一覧を作り直したりできることを確かめましょう。'),
      ],
    },
    {
      sectionId: 'js-830-form-data', title: '8.2　送信した値を name で取り出す',
      blocks: [
        paragraph('第4章で、用事の欄には `id` と `name` を付けました。「本を返す」と入力したとき、どちらの名前でこの値を取り出せるでしょうか。'),
        { kind: 'code', language: 'html', content: '<input id="task-text" name="task" size="10">' },
        paragraph('`form` は、この欄を含むフォームです。`new FormData(form)` は、送信する項目の名前と値をまとめたオブジェクトを作ります。`new` は新しく作るという意味です。ここでは作ったものを `data` と呼びます。'),
        paragraph('`data.get(\'task\')` のようにキーを渡すと、その名前に対応する最初の値が返ります。見本で二つの名前を試し、結果を比べましょう。'),
        {
          ...examples.get('18')!, title: '見本18　同じ入力を二つの名前で調べる',
          task: '「本を返す」と入力して「調べる」を押します。次に欄を空にして、もう一度押します。`task` と `task-text` のどちらの行が変わりますか。',
          observe: '`task` の行が「本を返す」から「」に変わります。名前が合っているので、空欄からも空の文字列を取り出せます。`task-text` は欄の `id` です。この名前の送信データは見つからないので、二回とも `null` と表示されます。',
        },
        {
          kind: 'table', headers: ['探すもの', '手がかり', 'この欄での書き方'],
          rows: [
            ['画面の入力欄', '`id` の前に `#` を付ける', "`document.querySelector('#task-text')`"],
            ['送信した用事', '`name` の値をそのまま使う', "`data.get('task')`"],
          ],
        },
        { kind: 'paragraph', summary: '送信するたびに FormData を作るのはなぜ？', content: '`data` に入るのは、作った時点での値です。後から欄を書き換えても、すでに作った `data` は変わりません。新しい入力を読むため、送信のたびに作り直します。' },
        paragraph('見本18では、空欄でも調べられるように `required` を外しています。三行目の「整えた後」が何を表すか、次はスペースを含む用事で確かめましょう。'),
      ],
    },
    {
      sectionId: 'js-830-trim', title: '8.3　空白だけの用事を見分ける',
      blocks: [
        paragraph('スペースだけの用事は一覧に加えたくありません。では、「牛乳 2本」の途中の空白は残せるでしょうか。'),
        paragraph('そこで、取り出した文字列 `value` に `trim()` を使います。`value.trim()` は両端の空白を除いた新しい文字列を返します。元の `value` や入力欄の文字は変わりません。'),
        {
          kind: 'exampleRef', exampleNumber: '18',
          focus: { language: 'javascript', from: 'if (typeof value', to: 'result.textContent =' },
          task: '「牛乳 2本」の前後にもスペースを一つずつ入れ、「調べる」を押します。「task」と「整えた後」のかぎ括弧の中を比べてください。スペースだけを入れると、どうなるでしょうか。',
          observe: '「整えた後」には、牛乳と2本の間の空白だけが残ります。スペースだけを入力すると、両端から取り除いた後に一文字も残らないので「」と表示されます。',
        },
        paragraph('表では、半角スペースを一つずつ `␣` で示します。'),
        {
          kind: 'table', headers: ['入力', '`trim()` の結果', '次の見本で一覧に加えるか'],
          rows: [
            ['`␣牛乳␣2本␣`', '`牛乳␣2本`', '加える'],
            ['`␣␣` や全角スペースだけ', '空文字列', '加えない'],
            ['空欄', '空文字列', '加えない'],
          ],
        },
        paragraph("抜粋の最初の行で `typeof value !== 'string'` を調べるのは、名前の取り違えにも備えるためです。`typeof` で型を調べ、`!==` で文字列の型を表す `'string'` と異なるかを確かめます。文字列でなければ、`return` で関数を終えます。これで `null` に `trim()` を使ってエラーになるのを防げます。"),
        paragraph('文字列だと分かったら、両端の空白を取った結果を `text` に入れます。`text === ""` が成り立つときは、一覧に加える文字がありません。'),
        {
          kind: 'paragraph', summary: '二つの条件を一行で書いたときの読み方',
          content: '実践課題の `if (typeof title !== "string" || title.trim() === "") return;` も同じ判定です。`title` は取り出した値、`||` は「または」を表します。左側で文字列でないと分かれば、右側の `trim()` を実行せずに関数を終えます。文字列のときだけ、右側で空かどうかを調べます。',
        },
      ],
    },
    {
      sectionId: 'js-830-add', title: '8.4　用事を一件ずつ一覧の末尾に加える',
      blocks: [
        paragraph('「本を返す」の次に、HTMLのメモ「`<b>見本</b>`」を追加してみます。タグの形をした部分も、入力したとおりに残しておきたいところです。'),
        paragraph('見本の `list` は一覧の `ul`、`text` は両端の空白を取った用事です。文字が残っているときだけ、次の四行を実行します。'),
        {
          ...examples.get('19')!, title: '見本19　追加した用事と入力欄の変化',
          task: '「本を返す」と入力し、「追加」を押します。次に `<b>見本</b>` を記号も含めて入力し、もう一度押します。最初の用事と二件目の記号はどうなりますか。',
          observe: '「本を返す」の下に `<b>見本</b>` が記号ごと並びます。毎回新しい `li` を作るので、最初の用事は残ります。空に戻るのは入力欄です。',
        },
        {
          kind: 'list', ordered: true, items: [
            "`document.createElement('li')` で空の項目を作ります。渡すのは要素名なので、`<` と `>` は付けません。まだ画面には出ません。",
            '`item.textContent` に用事を入れます。`textContent` は記号も文字として扱います。`innerHTML` を使うと、`<b>` などがタグとして解釈されます。',
            '`list.append(item)` で、新しい項目を一覧の末尾に加えます。ここで初めて、その項目が画面に現れます。',
            '`form.reset()` で欄を最初の空の状態に戻します。見本全体をやり直したいときは、枠の「リセット」を押します。',
          ],
        },
        paragraph('一覧に二件残したまま、空欄で「追加」を押します。次に、スペースだけを入れて押してみましょう。どちらも項目は増えませんが、処理が止まる場所は違います。'),
        {
          kind: 'table', headers: ['入力', 'どこで止まるか'],
          rows: [
            ['空欄', '`required` があるので、ブラウザーが入力を促します。`submit` は起きません。'],
            ['スペースだけ', '`submit` が起き、`trim()` の結果が空文字列になります。一覧の下に案内を出して処理を終えます。'],
          ],
        },
        paragraph('「水をやる」に直して追加すると、案内が消えて三件目が並びます。一覧に加えた用事を、JavaScriptからも順番に取り出せるようにしてみましょう。'),
      ],
    },
    {
      sectionId: 'js-830-transfer', title: '8.5　入力した用事が一覧に届かない原因を探す',
      blocks: [
        paragraph('ここまでのアプリで「本を返す」を追加したとき、入力した文字はどこを通って画面に戻ってくるでしょうか。'),
        {
          kind: 'list', ordered: true, items: [
            'フォームの `submit` が起きると、`FormData` から入力した値を取り出します。',
            '値が文字列なら、`trim()` で両端の空白を取ります。文字が残った場合だけ、`push` で用事を配列に加えます。',
            '`draw()` が配列を先頭から読み、用事ごとに作った `li` を一覧に並べます。',
          ],
        },
        paragraph('この流れのどこかで、文字が一覧まで届かなくなりました。入力欄の `name` を `task` から `todo` に変えたところ、「本を返す」と入力して「追加」を押しても何も増えません。値を取り出す部分に注目してください。'),
        { kind: 'code', language: 'html', content: '<input id="task-text" name="todo" required>' },
        { kind: 'code', language: 'javascript', content: 'const data = new FormData(form);\nconst value = data.get("task");\nif (typeof value !== "string") return;\nconst text = value.trim();' },
      ],
    },
  ]
  return { ...base, sections }
}

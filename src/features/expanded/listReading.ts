import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition, LearningMaterialSection } from '../material/types'

const paragraph = (content: string): LearningMaterialBlock => ({ kind: 'paragraph', content })

export const listChecks = {
  '8.4': {
    prompt: '見本19に「図書館 15時」と入力し、さらに前後にスペースを一つずつ入れてから「追加」を押します。新しい項目の文字はどうなりますか。',
    choices: ['図書館15時', '図書館 15時', '何も追加されない'],
    key: 1,
    hint: '見本18で「牛乳 2本」のどの空白が残ったかを思い出しましょう。',
    why: '前後のスペースは `trim()` で取り除かれます。「図書館」と「15時」の間のスペースは残り、そのまま一件の用事として表示されます。',
    review: '8.3',
  },
  '8.5': {
    prompt: '「本を返す」「水をやる」の順に表示するには、`item.textContent =` の右側をどれに変えますか。',
    choices: ['tasks.title', 'task.title', 'task.done'],
    key: 1,
    hint: '配列全体と、繰り返しの中で取り出した一件を区別しましょう。「本を返す」の左にあるプロパティ名は何ですか。',
    why: '一件目の `task.title` は「本を返す」、二件目は「水をやる」です。`title` は一件ごとの `task` にあります。配列 `tasks` 自体に `title` というプロパティはありません。`task.done` を読むと、完了状態が表示されます。',
    review: 'each',
  },
}

export function listReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  const examples = exampleSources(base)
  const sections: LearningMaterialSection[] = [
    {
      sectionId: 'js-830-goal', title: '8.1　二件目を追加しても、一件目を残す',
      blocks: [
        paragraph('第8章では、入力するたびに欄の文字を段落に写しました。「本を返す」の次に「水をやる」と入力したら、どうなるでしょうか。同じ段落を書き換えると、一件目の「本を返す」は消えてしまいます。'),
        paragraph('二件とも残すには、用事を一件ずつ別の項目にして、次のように並べます。'),
        { kind: 'list', ordered: false, items: ['本を返す', '水をやる'] },
        paragraph('第3章では、一覧を作るときに `ul` の中に項目の数だけ `li` を書きました。今度は、フォームで受け取った用事をJavaScriptで一件ずつ `li` にします。'),
        paragraph('その前に、フォームの中から用事の文字を取り出し、空白だけの入力を見分けられるようにしましょう。'),
      ],
    },
    {
      sectionId: 'js-830-form-data', title: '8.2　フォームの値をnameで取り出す',
      blocks: [
        paragraph('第4章では、入力欄に `id` と `name` を付けました。フォームのデータから「本を返す」を取り出すときは、どちらを使うでしょうか。'),
        { kind: 'code', language: 'html', content: '<input id="task-text" name="task" size="10">' },
        paragraph('`form` は、この欄を含むフォームです。`new FormData(form)` で、送信する項目の名前と値をまとめたオブジェクトを新しく作り、`data` と呼びます。'),
        paragraph('`data.get(\'task\')` のようにキーを渡すと、その名前に対応する最初の値が返ります。見本で二つの名前を試し、結果を比べましょう。'),
        {
          ...examples.get('18')!, title: '見本18　同じ入力を二つの名前で調べる',
          task: '「本を返す」と入力して「調べる」を押します。次に欄を空にして、もう一度押します。`task` と `task-text` のどちらの行が変わりますか。',
          observe: '`task` の行が「本を返す」から「」に変わります。`name` が一致すれば、空欄からも空文字列を取り出せます。`task-text` は欄の `id` です。この名前の送信データは見つからないので、二回とも `null` と表示されます。',
        },
        {
          kind: 'table', headers: ['探すもの', '手がかり', 'この欄での書き方'],
          rows: [
            ['画面の入力欄', '`id` の前に `#` を付ける', "`document.querySelector('#task-text')`"],
            ['フォームに入力した用事の値', '`name` の値をそのまま使う', "`data.get('task')`"],
          ],
        },
        { kind: 'paragraph', summary: '送信するたびに FormData を作るのはなぜ？', content: '`data` に入るのは、作った時点での値です。後から欄を書き換えても、すでに作った `data` は変わりません。新しい入力を読むため、送信のたびに作り直します。' },
        paragraph('見本18では、空欄も試せるように `required` を外しています。次は三行目の「整えた後」を調べます。'),
      ],
    },
    {
      sectionId: 'js-830-trim', title: '8.3　空白だけの用事を見分ける',
      blocks: [
        paragraph('スペースだけの用事は一覧に加えたくありません。では、「牛乳 2本」の途中の空白は残せるでしょうか。'),
        paragraph('取り出した文字列を `value` とすると、`value.trim()` は両端の空白を除いた新しい文字列を返します。元の `value` や入力欄の文字は変わりません。'),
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
        paragraph("`null` に `trim()` を使うとエラーになります。そこで最初の行では `typeof value` で型を調べ、文字列の型 `'string'` と異なる場合（`!==`）は `return` で関数を終えます。"),
        paragraph('文字列なら、両端の空白を取った結果を `text` に入れます。次の見本では `text === ""` のときに追加を止めます。'),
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
        paragraph('入力欄を「水をやる」に直して追加すると、案内が消えて三件目が並びます。最後に、用事の途中にもスペースがある場合を確かめましょう。'),
      ],
    },
    {
      sectionId: 'js-830-transfer', title: '8.5　完了状態の代わりに用事の名前を表示する',
      blocks: [
        paragraph('本は返しましたが、水やりはまだです。一覧を作り直すと、用事の名前が出るはずの場所に `true` と `false` が並んでしまいました。'),
        paragraph('配列には名前も完了状態も残っています。空の一覧 `list` に一件ずつ加えるとき、どちらを取り出しているか、繰り返しの中をたどりましょう。'),
        { kind: 'code', language: 'javascript', content: 'const tasks = [\n  { title: "本を返す", done: true },\n  { title: "水をやる", done: false }\n];\nfor (const task of tasks) {\n  const item = document.createElement("li");\n  item.textContent = task.done;\n  list.append(item);\n}' },
      ],
    },
  ]
  return { ...base, sections }
}

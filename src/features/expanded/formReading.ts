import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition } from '../material/types'

function paragraph(content: string): LearningMaterialBlock {
  return { kind: 'paragraph', content }
}

export function formReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  const examples = exampleSources(base)
  return { ...base, sections: [
    {
      sectionId: 'html-880-purpose', title: '4.1　一覧に加えたい用事を入力する',
      blocks: [
        paragraph('段落に「本を返す」と書けば、ページを開くとその用事が読めます。ところが、用事を思い出すたびにHTMLを書き直すのは大変です。ページを開いたまま、新しい用事を入力できるようにしましょう。'),
        paragraph('まずは入力欄と「追加」ボタンを作ります。この二つをひと組にして、入力した内容をまとめて渡せるようにするのが **フォーム** です。`<form>` から `</form>` までに何が入っているか、画面と見比べてください。'),
        { kind: 'code', language: 'html', previewLabel: '用事を入力するフォーム',
          content: '<form>\n  <label for="task-text">やること</label>\n  <input type="text" id="task-text" name="task">\n  <button type="submit">追加</button>\n</form>' },
        { kind: 'table', headers: ['HTML', '画面で確かめること'], rows: [
          ['`label`', '「やること」という文字が、何を入力するかを伝えます。これがラベルです。'],
          ['`input`', '`type="text"` で一行の入力欄を作ります。`input` に終了タグはありません。「本を返す」と打ってみてください。'],
          ['`button`', '開始タグと終了タグで囲んだ「追加」が、ボタンに表示されます。'],
        ] },
        paragraph('入力したデータを送り先に渡すことを **送信** といいます。`type="submit"` は送信を始めるボタンの指定です。この章では送信の準備までを試します。見本から外部へデータは送りません。入力した用事を一覧に加える処理は第9章で作ります。'),
      ],
    },
    {
      sectionId: 'html-880-label', title: '4.2　ラベルを押して入力欄に移る',
      blocks: [
        paragraph('小さな欄を狙わなくても、「やること」の文字を押すだけで入力を始められます。文字と欄を結び付けているのは、どの部分でしょうか。'),
        { ...examples.get('08')!, title: '見本08　文字を押して入力を始める',
          task: '「やること」を押して、文字の入力位置を示すカーソルがどこに出るか確かめましょう。',
          observe: '入力欄にカーソルが現れます。ラベルの `for` と欄の `id` に、同じ `task-text` という値が入っています。' },
        paragraph('`id` は、ページの中で一つの要素を指すための目印です。`id="task-text"` では、等号の右の引用符の中が目印の名前です。`label` の `for` に、移動先の欄と同じ名前を書きます。'),
        { ...examples.get('09')!, title: '見本09　入力欄の目印だけを変えた場合',
          task: '「やること」を押した後、今度は欄を直接押します。見本08と違うのはどちらの操作ですか。',
          observe: '欄を直接押せば入力できますが、ラベルからは移れません。`for` はまだ `task-text` を探しています。欄に合わせるなら、ラベルを `for="memo-text"` に変えます。' },
      ],
    },
    {
      sectionId: 'html-880-name', title: '4.3　用事と期限を名前で見分ける',
      blocks: [
        paragraph('「本を返す」と「明日」を一緒に送るとき、受け取る側には、どちらが用事でどちらが期限かを知らせる必要があります。そこで、送る値に名前を付けます。'),
        paragraph('値を探す手がかりになる名前を **キー** と呼びます。キーを決めるのが `name` 属性です。たとえば、`name="task"` の欄に「本を返す」と入力すると、`task` と「本を返す」が一組になります。'),
        { kind: 'exampleRef', exampleNumber: '10', focus: { language: 'html', from: '<label', to: '<input' },
          task: '「やること」を押して「本を返す」と入力し、「水をやる」に書き換えます。画面の入力欄で今の値を、コードでその値を探すキーを確かめましょう。',
          observe: '今の値は「水をやる」です。書き換わったのは入力した文字だけなので、キーは `task` のままです。' },
        { kind: 'table', headers: ['確かめたいこと', '手がかり'], rows: [
          ['ラベルからどこへ移るか', '`for` と一致する欄の `id`'],
          ['どの名前で取り出すか', '入力欄の `name`'],
          ['取り出す値は何か', 'その欄に今入っている文字'],
        ] },
        paragraph('同じ開始タグに複数の属性を書くときは、`id="task-text" name="task"` のように属性の間に半角スペースを入れます。`name` がなくても欄には入力できますが、その値は送信するデータに入りません。'),
      ],
    },
    {
      sectionId: 'html-880-submit', title: '4.4　空欄のまま送信するのを防ぐ',
      blocks: [
        paragraph('用事を入力し忘れたまま「追加」を押したとき、空欄だと気付けるようにしましょう。`input` に `required` と書くと、その欄は **入力必須** になります。この属性は名前だけで有効です。この入力欄では、文字が一つもないと送信できません。スペースだけでも必須のチェックは通ります。スペースだけの入力も除く方法は第9章で扱います。'),
        paragraph('次の見本にはボタンが二つあります。`type="button"` は押しても送信を始めません。`type="submit"` のボタンを押すと、送信の前にブラウザーが必須の欄を確かめます。'),
        { ...examples.get('10')!, title: '見本10　ボタンの種類と空欄のチェック',
          task: '何も入力せずに、まず「独立したボタン」、次に「追加」を押してください。入力を促す案内が出るのはどちらでしょうか。',
          observe: '「追加」を押すと案内が出ます。欄が空のままなので、ブラウザーは送信を止めます。案内の文言はブラウザーによって異なります。' },
      ],
    },
    {
      sectionId: 'html-880-apply', title: '4.5　期限を付けて用事を送る',
      blocks: [
        paragraph('用事と一緒に期限も入力できるようにしました。「やること」には「本を返す」、「期限」には「明日」と入れたとします。'),
        { kind: 'code', language: 'html', content: '<form>\n  <label for="task-text">やること</label>\n  <input id="task-text" name="task" required>\n  <label for="due-text">期限</label>\n  <input id="due-text" name="□">\n  <button type="submit">追加</button>\n</form>' },
        paragraph('「期限」を押すと二つ目の入力欄に移るよう、ラベルと入力欄はすでに結び付けてあります。残っているのは、送信するデータに期限をどの名前で入れるかです。'),
      ],
    },
  ] }
}

export const formChecks = {
  '4.5': {
    prompt: '受け取る側が `due` というキーで「明日」を探します。□ に入れるのはどれですか。',
    choices: ['due-text', 'due', '明日'], key: 1,
    hint: 'ラベルの移動先、送信する値の名前、実際に入力した文字を分けて考えましょう。',
    why: '`name="due"` と書くと、`due` と「明日」が一組になります。`due-text` はラベルが探す欄の目印です。期限が変わってもキーは変わりません。',
    review: '4.3',
  },
}

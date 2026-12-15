import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition, LearningMaterialSection } from '../material/types'

const paragraph = (content: string): LearningMaterialBlock => ({ kind: 'paragraph', content })
const detail = (summary: string, content: string): LearningMaterialBlock => ({ kind: 'paragraph', summary, content })
const code = (content: string): LearningMaterialBlock => ({ kind: 'code', language: 'javascript', content })

// Keep the original example numbers and runnable sources. The expanded course
// assigns the visible section numbers after inserting the interactive lessons.
export function eventReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  switch (base.nodeId) {
    case 'js-810': return { ...base, sections: readInput(base) }
    case 'js-820': return { ...base, sections: handleEvents(base) }
    default: return base
  }
}

function readInput(base: LearningMaterialDefinition): LearningMaterialSection[] {
  const example = exampleSources(base).get('16')!
  return [
    {
      sectionId: 'js-810-goal', title: '6.1　入力した用事を欄の下にも表示する',
      blocks: [
        paragraph('用事を登録する前に、入力した内容を確認できるようにしましょう。第4章で作った入力欄とボタンの下に、確認用の段落を置きます。'),
        paragraph('HTMLで三つの部品を用意し、**JavaScript** でボタンを押したときの動きを決めます。入力欄の文字を読み取り、段落に写すという手順です。'),
        paragraph('一度表示した用事を欄で書き換えると、段落の文字もすぐに変わるでしょうか。'),
      ],
    },
    {
      sectionId: 'js-810-try', title: '6.2　欄の文字と段落の文字が変わる瞬間を比べる',
      blocks: [
        paragraph('「やること」の欄に初めから入っている「本を返す」は、`input` の `value="本を返す"` で決めています。ボタンの下にある「まだ表示していません」は、`<p>` と `</p>` の間に書いた文字です。'),
        {
          ...example, title: '見本16　入力欄と段落に表示される用事',
          task: '「表示する」を押してから、欄の文字を「水をやる」に変えます。もう一度ボタンを押す直前と直後で、段落にはそれぞれ何と表示されますか。',
          observe: '押す直前には一度目に写した「本を返す」が残っています。二度目に押すと、その時点の入力を写すので「水をやる」に変わります。',
        },
        paragraph('同じ見本で別の用事を試すには「リセット」を押します。初めの表示に戻ったら、今度は一度もボタンを押さずに欄を書き換えてみてください。'),
        detail('入力欄の幅と、入力できる文字数', '`type` を省いた `input` は一行のテキスト欄です。`size="10"` は欄の幅の目安です。10文字を超える用事も入力できます。'),
      ],
    },
    {
      sectionId: 'js-810-dom', title: '6.3　querySelectorで入力欄、ボタン、段落を探す',
      blocks: [
        paragraph('ブラウザーはHTMLを読み、文書や要素をプログラムで扱える形にします。この仕組みを **DOM** と呼びます。'),
        paragraph('情報や機能をまとめたものが **オブジェクト** です。文書を表す `document` には要素を探す機能 `querySelector` があり、ドット `.` でつないで使います。'),
        paragraph('文字の並びを **文字列** と呼びます。ここでは、文字列を引用符で囲んで書きます。`querySelector` の丸括弧の中には、どの要素を探すかを表す **セレクタ** を文字列で指定します。入力欄の `id` が `task-text` なら、名前の前に `#` を付けて `"#task-text"` と書きます。'),
        {
          kind: 'exampleRef', exampleNumber: '16', inputLine: '<input id=',
          focus: { language: 'javascript', from: 'const field =', to: 'const preview =' },
          task: 'どの行の `#` の後ろが入力欄の `id` と一致しますか。「本を返す」を「散歩」に書き換えて「表示する」を押してみましょう。',
          observe: '一行目の `#task-text` が `id="task-text"` に一致します。ボタンを押すと、見つけた入力欄から「散歩」を読み取ります。',
        },
        paragraph('`querySelector` は条件に合う最初の要素を返します。値に名前を付けて後から使えるようにしたものが **変数** です。ここでは `const` で変数 `field` を宣言します。`field` は見つけた入力欄を指します。欄の `id` は変わりません。`;` は文の区切りです。'),
        {
          kind: 'table', headers: ['探す場所', 'セレクタ', '見つけた要素を指す変数'],
          rows: [['入力欄', '`#task-text`', '`field`'], ['ボタン', '`#show`', '`button`'], ['段落', '`#preview`', '`preview`']],
        },
        detail('引用符とドットの読み方', '文字列は `\'#task-text\'` と `"#task-text"` のどちらでも書けます。同じ種類の要素に `class="task"` という共通の目印を付けた場合は、`document.querySelector(\'.task\')` と書けます。引用符の外のドットは機能を選ぶ記号で、中のドットはクラス名で探す印です。'),
      ],
    },
    {
      sectionId: 'js-810-value', title: '6.4　valueで入力を読み、textContentで段落を書き換える',
      blocks: [
        paragraph('入力欄の目印や今の入力内容など、オブジェクトが持つ個々の情報を **プロパティ** と呼びます。ドットの右に名前を書き、`field.value` で今の入力内容を、`preview.textContent` で段落の文字を扱います。'),
        paragraph('ボタンを押すと、次の一行が動きます。代入の記号 `=` の右側で何を読み、左側のどこに書き込むのか、順にたどってみましょう。'),
        {
          kind: 'exampleRef', exampleNumber: '16', focus: { language: 'javascript', from: 'preview.textContent =' },
          task: '欄の文字を「ノートを買う」に直して「表示する」を押します。段落に文字が写った後、入力欄には何が残りますか。',
          observe: 'どちらにも「ノートを買う」と出ます。`field.value` で今の文字を読み、段落の `preview.textContent` に書き込みました。この一行で書き換えたのは段落だけなので、入力欄の文字はそのままです。',
        },
        paragraph('`const` で宣言した変数 `field` に別の要素を代入することはできません。同じ欄を使い続けていても、入力し直せば `value` は変わります。'),
        {
          kind: 'table', headers: ['右側を変えた場合', '「ノートを買う」と入力したときの表示'],
          rows: [['`field.value`', 'ノートを買う'], ['`field.id`', 'task-text（欄の目印）'], ['`field.name`', 'task（送信する値の名前）']],
        },
        paragraph('では、欄に数字を打ち込んだときも、読み取れるのは文字でしょうか。'),
      ],
      troubleshooting: { symptom: '用事の代わりに欄の目印が出る', hint: '代入の右側で、今の入力を読む value を使っているか確かめます。' },
    },
    {
      sectionId: 'js-810-null', title: '6.5　空の入力欄と、見つからない入力欄を区別する',
      blocks: [
        paragraph('用事が表示されないのは、入力欄が空だったからでしょうか。それとも、欄が見つからなかったのでしょうか。'),
        {
          kind: 'exampleRef', exampleNumber: '16', focus: { language: 'html', from: '<input id=' },
          task: '「表示する」を一度押し、欄の文字をすべて消します。もう一度押すと、段落の「本を返す」はどうなりますか。',
          observe: '段落からも消えます。`field.value` で読んだのは、文字が一つもない **空文字列** です。`\'\'` や `""` と書きます。この値で段落の文字を置き換えました。',
        },
        paragraph('今度は、入力欄の `id` はそのままで、探す条件のハイフン `-` だけをアンダースコア `_` に変えた例です。'),
        code("const field = document.querySelector('#task_text');"),
        paragraph('条件に合う要素が見つからないと、`querySelector` は `null` を返します。`null` から `value` を読もうとするとエラーになり、段落を書き換える前に処理が止まります。'),
        {
          kind: 'table', headers: ['調べる場所', '値', '「表示する」を押した結果'],
          rows: [['見つけた欄の `field.value`', '`\'\'`', '段落の文字が消える'], ['欄を探した結果の `field`', '`null`', '元の段落が残る']],
        },
        paragraph('欄が見つかったら、今度は中身を調べて、空のときだけ案内を出してみましょう。'),
        detail('実践課題で入力欄を探す行の見つけ方', 'HTMLの `<script>` と `</script>` の間がJavaScriptです。実践課題では入力欄を `taskInput` と呼びます。つづりが合っていても、探す時点で入力欄がまだ作られていなければ、結果は `null` です。'),
      ],
      troubleshooting: { symptom: '入力欄を探せない', hint: '入力欄の id と、セレクタの # より後のつづりを比べます。' },
    },
    {
      sectionId: 'js-810-transfer', title: '6.6　入力欄のidを変えたら、どこを直す？',
      blocks: [
        paragraph('やることリストの入力欄の `id` を、`task-text` から `new-task` に変えました。ラベルを押すと欄に移れるのに、「表示する」を押しても段落の文字が変わりません。'),
        { kind: 'code', language: 'html', content: '<label for="new-task">やること</label>\n<input id="new-task" name="task" value="本を返す">' },
        paragraph('文字を写す処理はそのままです。入力欄を探す行を見直すと、見本16で使った名前が残っていました。'),
        code("const field = document.querySelector('#task-text');"),
      ],
    },
  ]
}

function handleEvents(base: LearningMaterialDefinition): LearningMaterialSection[] {
  const example = exampleSources(base).get('17')!
  const comparison = base.sections.flatMap(section => section.blocks).find(block => block.kind === 'comparison')
  if (!comparison) throw new Error('Missing input and click examples in ' + base.nodeId)

  return [
    {
      sectionId: 'js-820-goal', title: '7.1　文字を写すタイミングを変える',
      blocks: [
        paragraph('第7章では「表示する」を押すと用事が段落に写りました。今度は入力のたびに表示を変えます。'),
        paragraph('処理をまとめて、必要なときに呼び出せるようにしたものを **関数** といいます。見本16と同じように、文字を写す処理を `showTask` という関数にまとめます。'),
        code('function showTask() {\n  preview.textContent = field.value;\n}'),
        paragraph('`function` の後に関数名を書きます。波括弧 `{ }` の中は、この関数が呼ばれたときに動きます。'),
        paragraph('ブラウザーは入力やクリックを **イベント** として知らせます。どの合図で関数を呼ぶか、二つの例を比べましょう。'),
        {
          ...comparison,
          task: '両方の欄に「読む」と入力し、変換を確定します。「表示する」を押す前に、どちらの「入力待ち」が変わりますか。次にボタンを押して比べましょう。',
          observe: '入力欄の `input` を合図にした例では、入力すると「読む」と出ます。ボタンの `click` を合図にした例では、押すまで「入力待ち」のままです。どちらも `showTask` が、その時点の文字を写します。',
        },
        paragraph('`addEventListener` で、イベントが起きたときに呼ぶ関数を **登録** します。ドットの前が登録先です。丸括弧の中には、イベント名と関数をコンマ `,` で区切って書きます。'),
        detail('入力欄とイベントに共通する input という名前', 'HTMLの `<input>` は入力欄を作るタグです。JavaScriptの `\'input\'` は、利用者が欄の内容を変えたことを知らせるイベントの名前です。'),
      ],
    },
    {
      sectionId: 'js-820-types', title: '7.2　入力、ボタンのクリック、送信を区別する',
      blocks: [
        paragraph('入力の途中で書き方を確かめられるように、「記入例を見る」ボタンを付けました。押しても送信を始めないよう、`type="button"` にします。送信用の `type="submit"` を指定するのは「確認する」だけです。'),
        paragraph('今度は、入力、クリック、フォームの送信に別々の関数を登録します。三つの段落がそれぞれいつ変わるかを追いましょう。'),
        {
          ...example, title: '見本17　三つの操作と表示の変化',
          task: '「読む」と入力して変換を確定し、「記入例を見る」「確認する」の順に押します。最後に入力欄に戻り、Enterキーを押します。送信回数はいつ増えましたか。',
          observe: '入力すると「読む」が写り、「記入例を見る」を押すと「記入例　本を返す」が出ます。送信回数は「確認する」を押すと1回、入力欄でEnterキーを押すと2回になります。',
        },
        {
          kind: 'table', headers: ['登録先', 'イベント名', '呼ばれる関数と役割'],
          rows: [
            ['入力欄 `field`', '`input`', '`showTask` が入力を写す'],
            ['記入例のボタン `guide`', '`click`', '`showHint` が記入例を表示する'],
            ['フォーム `form`', '`submit`', '`countSubmissions` が送信を数える'],
          ],
        },
        paragraph('数えているのは、フォームで `submit` が起きた回数です。用事を外部には送りません。'),
      ],
    },
    {
      sectionId: 'js-820-listener', title: '7.3　showHintとshowHint()を使い分ける',
      blocks: [
        paragraph('「記入例を見る」を押すまで例を隠しておきます。段落 `hint` に記入例を書く関数が `showHint` です。'),
        code("function showHint() {\n  hint.textContent = '記入例　本を返す';\n}"),
        paragraph('イベントに応じて呼ばれる関数を **イベントリスナー** といいます。登録するのは関数そのものです。コンマの後ろで、関数名に丸括弧が付いているか見てください。'),
        {
          kind: 'exampleRef', exampleNumber: '17', focus: { language: 'javascript', from: 'guide.addEventListener' },
          task: '欄に「読む」と入力してから、「記入例を見る」を押します。「記入例は非表示」の段落は、どのタイミングで変わりますか。',
          observe: '入力中は変わりません。ボタンを押すと、登録しておいた `showHint` が呼ばれ、「記入例　本を返す」と表示されます。',
        },
        {
          kind: 'table', headers: ['コンマの後ろ', '登録の行を実行するときの違い'],
          rows: [
            ['`showHint`', '関数を渡しておく。クリックすると呼ばれる'],
            ['`showHint()`', 'その場で関数を呼ぶ。押す前に記入例が出る'],
            ['`"showHint"`', '文字列を渡す。関数として登録できない'],
          ],
        },
        paragraph('用意した関数を渡す代わりに、その場で関数を書くこともできます。次は矢印 `=>` を使った **アロー関数** の例です。'),
        code("guide.addEventListener('click', () => {\n  hint.textContent = '記入例　本を返す';\n});"),
        paragraph('関数を呼び出すときに渡す値を **引数** といいます。この関数では引数を使わないので、矢印の前の丸括弧 `()` の中には何も書きません。波括弧の中が動くのは、やはりボタンを押したときです。'),
      ],
    },
    {
      sectionId: 'js-820-default', title: '7.4　同じページにとどまって送信回数を数える',
      blocks: [
        paragraph('「確認する」を押せば必ず送信回数が増えるでしょうか。見本17では、入力欄に `required` を付けて入力を必須にしています。'),
        {
          kind: 'exampleRef', exampleNumber: '17', inputLine: '<input id=',
          focus: { language: 'javascript', from: 'function countSubmissions(event)', to: "count.textContent = '送信 ' + total + ' 回';\n}" },
          task: '空欄で「確認する」を押し、次に「書く」と入力してもう一度押します。最後に表示される回数を予想してから、試してみましょう。',
          observe: '空欄でもボタンの `click` は起きますが、必須欄の検査で止まるので0回のままです。「書く」と入力して押すと、検査を通って `submit` が起き、「送信 1 回」と出ます。',
        },
        paragraph('通常、フォームを送信するとブラウザーは送信先を開こうとします。これが送信時の **既定の動作** です。今回は同じページで回数を数え続けたいので、この動作を取り消します。'),
        paragraph('フォームで `submit` が起きると、ブラウザーは送信の情報をまとめたオブジェクトを引数として関数に渡します。この関数では、その値を `event` という名前で受け取ります。`event.preventDefault()` で既定の動作を取り消しても、関数の処理は続きます。'),
        paragraph('回数は `let total = 0;` で初めに0にしておきます。送信のたびに `total += 1;` で1を足して表示します。'),
        detail('Enterキーでも送信できる理由', 'このフォームでは、入力欄でEnterキーを押しても送信ボタンが作動します。ボタンの `click` は、必須欄の検査より前に起こり得ます。検査を通った送信だけを扱うには、フォームの `submit` を受け取ります。'),
        detail('実践課題でページが移らないとき', '実践課題では、アロー関数の矢印の前に `(event)` と書いて、送信の情報を受け取ります。プレビューでは外部への送信も制限しています。ページが移らない場合も、関数の中に `event.preventDefault()` があるか確かめてください。'),
      ],
    },
    {
      sectionId: 'js-820-transfer', title: '7.5　ボタンとEnterキーで同じ処理を呼び出す',
      blocks: [
        paragraph('用事を段落に写す関数 `confirmTask` を用意しました。送信ボタンを押したときも、入力欄でEnterキーを押したときも、ブラウザーにこの関数を呼んでもらいましょう。'),
        paragraph('`form` はフォーム、`field` は入力欄、`button` は送信ボタン、`preview` は段落です。最後の一行で関数を登録しましょう。'),
        code("function confirmTask(event) {\n  event.preventDefault();\n  preview.textContent = field.value;\n}\n\n□;"),
      ],
    },
  ]
}

export const eventChecks = {
  '6.6': {
    prompt: '入力欄を新しい `id` で探すには、`querySelector` の丸括弧の中をどれに置き換えますか。',
    choices: ["'#task'", "'#new-task'", "'.new-task'"],
    key: 1,
    hint: '入力欄の目印と、送信するときの名前を区別しましょう。セレクタの先頭の記号にも注目してください。',
    why: '`id="new-task"` を選ぶには `#new-task` を使います。`task` は `name` の値です。`.new-task` はクラス名を探します。入力した文字はこれまでどおり `field.value` で読めます。',
    review: '6.3',
  },
  '7.5': {
    prompt: '必須欄が空なら文字を写さず、検査を通った送信だけを受け取ります。□ に入るのはどの行ですか。',
    choices: ["button.addEventListener('click', confirmTask)", "field.addEventListener('input', confirmTask)", "form.addEventListener('submit', confirmTask)"],
    key: 2,
    hint: '欄が空のままボタンを押したとき、クリックとフォームの送信のどちらが起きたかを思い出しましょう。',
    why: 'フォームの `submit` は、必須欄の検査を通ったときに起きます。ボタンの `click` は空欄でも起こり、入力欄の `input` は入力の途中でも起こります。',
    review: '7.4',
  },
}

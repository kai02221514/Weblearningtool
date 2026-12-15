import { exampleSources } from '../material/exampleSources'
import type { LearningMaterialBlock, LearningMaterialDefinition, LearningMaterialSection } from '../material/types'

const paragraph = (content: string): LearningMaterialBlock => ({ kind: 'paragraph', content })
const note = (summary: string, content: string): LearningMaterialBlock => ({ kind: 'paragraph', summary, content })

// Keep the original static examples, including the deliberately misnested tags in 2.5.
function codeFrom(base: LearningMaterialDefinition, sectionId: string) {
  const section = base.sections.find(item => item.sectionId === sectionId)
  const code = section?.blocks.find(block => block.kind === 'code')
  if (!code) throw new Error('Missing HTML sample in ' + sectionId)
  return code
}

function roles(base: LearningMaterialDefinition): LearningMaterialSection[] {
  const examples = exampleSources(base)
  return [
    {
      sectionId: 'html-800-roles', title: '1.1　「追加」を押す前と後を見比べる',
      blocks: [
        paragraph('図書館で借りた本の返却日が近づいています。忘れないうちに、やることリストに書き留めておきましょう。'),
        paragraph('ChromeやSafariのように、Web上の文書（**Webページ**）を開くアプリを **ブラウザー** と呼びます。このリストはブラウザーで使える **Webアプリ** の一例です。'),
        paragraph('「表示・動作」の枠（**プレビュー**）で試せます。「本を返す」と書いてあるのが、文字を打ち込める **入力欄** です。'),
        {
          ...examples.get('01')!, title: '見本01　やることリストに一件加える',
          task: '一覧には「水をやる」が一件あります。「追加」を一度押したら、「本を返す」はどこに残るでしょうか。入力欄と一覧を見比べてください。',
          observe: '「水をやる」の下に「本を返す」が加わり、入力欄は空になります。用事を一覧に残し、次の用事をすぐに入力できるようにしてあります。',
        },
        paragraph('「リセット」で元に戻せます。第1章ではボタンの文字、色、押した後の動きを、どの言語が受け持つかに注目します。読むのは各節で示す行だけです。「コード全体を見る」は開かずに進められます。'),
      ],
    },
    {
      sectionId: 'html-800-browser', title: '1.2　HTMLで「追加」をボタンとして置く',
      blocks: [
        paragraph('「やること」と「追加」はどちらも短い言葉です。ブラウザーは、どちらをボタンとして表示するか、何を手がかりに決めるのでしょうか。'),
        paragraph('ページの中身と構造を表す言語が **HTML** です。言語の決まりに沿って文字や記号を並べたものを **コード** と呼びます。まずは各行の先頭で、`<` に続く名前と画面に出る日本語を探してみましょう。'),
        {
          kind: 'exampleRef', exampleNumber: '01', focus: { language: 'html', from: '<label', to: '<button' },
          task: 'ボタンを表す `<button` で始まる行を探してください。`>` のすぐ後に、どんな言葉が書かれていますか。',
          observe: '「追加」がボタンの文字です。一行目の `label` で囲んだ「やること」は、二行目の `input` で作った入力欄の説明です。',
        },
        paragraph('ボタンに書く言葉を「登録」に変えるなら、`button` の行の「追加」を書き換えます。では、文字はそのままで、色だけを変えたいときはどうでしょうか。'),
        note('ブラウザーはどこからHTMLを受け取る？', '例えばインターネット上のページを開くとき、ブラウザーはページの場所を示すURLをもとに、Webサーバーにデータを求めます。Webサーバーが返したHTMLを読み取ると、ブラウザーはボタンや入力欄を表示できます。'),
      ],
    },
    {
      sectionId: 'html-800-style', title: '1.3　CSSでボタンの背景色と文字色を決める',
      blocks: [
        paragraph('「追加」がはっきり読めるように、文字と背景の色を別々に指定してみましょう。HTMLで用意した部品の見た目を指定する言語が **CSS** です。'),
        paragraph('色の指定は、コロン `:` の左に「どこの色か」、右に「何色か」を書きます。行末のセミコロン `;` で指定を区切ります。'),
        {
          kind: 'exampleRef', exampleNumber: '01', focus: { language: 'css', from: 'background-color:', to: 'padding:' },
          task: '`white` は白を表します。プレビューで白いのは、ボタンの背景と「追加」の文字のどちらですか。',
          observe: '白いのは「追加」の文字です。文字色だけを変えるなら、`color` の行の `white` を書き換えます。背景色を決める `background-color` は、青を表す `#1456a0` のままです。',
        },
        paragraph('「追加」の文字と青い部分の端には、少し間があります。この内側の余白を調整するのが `padding` です。余白の広さを表す数値と単位は第5章で扱います。色や余白を変えても、押したときに用事が増える仕組みは同じです。'),
      ],
    },
    {
      sectionId: 'html-800-action', title: '1.4　用事を加える処理をJavaScriptで読む',
      blocks: [
        paragraph('「本を返す」と入力する途中で、「本」だけが一覧に加わっては困ります。どの操作を合図に入力欄を読み、一覧に用事を加えるかを決めましょう。操作に応じた処理を書く言語が **JavaScript** です。'),
        {
          kind: 'exampleRef', exampleNumber: '01', focus: { language: 'javascript', from: 'const item =', to: "field.value = '';" },
          task: '「本を返す」を「花を買う」に書き換えた直後と、「追加」を押した直後で、一覧はそれぞれ何件でしょうか。',
          observe: '書き換えただけなら「水をやる」の一件です。「追加」を押すと、その時点の入力を読み取って「花を買う」を末尾に加えるので、二件になります。',
        },
        paragraph('抜粋の最後の二行を読みましょう。`list.append(item);` は「一覧 `list` の末尾に新しい一件 `item` を加える」という処理です。次の行の `field.value = \'\';` で入力欄を空にします。`\'\'` は、文字が一つもない **空文字列** を表します。'),
        note('ボタンを押したことは、どこで分かる？', 'ボタンを押した合図も確かめたいときは、「コード全体を見る」を開いて、JavaScriptの最後の行を見てみましょう。`click` はボタンが押された合図です。`addTask` は、用事を加える処理をひとまとめにした **関数** の名前です。操作と関数の結び付け方は第8章で扱います。'),
      ],
    },
    {
      sectionId: 'html-800-tools', title: '1.5　直したいところから言語を選ぶ',
      blocks: [
        paragraph('「追加」ボタンを直してほしいと頼まれました。ボタンの何を変えたいのか、もう少し詳しく聞くと、どのコードを開けばよいかが分かります。'),
        {
          kind: 'table', headers: ['変えたいこと', '見直すところ'],
          rows: [
            ['「追加」を「登録」と書き換える', '**HTML** の `button` で囲んだ文字'],
            ['文字とボタンの端の間を広げる', '**CSS** の `padding` で指定した余白'],
            ['押したら新しい用事を先頭に加える', '**JavaScript** で一件を加える処理'],
          ],
        },
        paragraph('表の三つ目では、ボタンの文字も色もそのままです。押した後の動きだけを変えたいので、用事を加える処理を探します。'),
      ],
    },
  ]
}

function documentStructure(base: LearningMaterialDefinition): LearningMaterialSection[] {
  const examples = exampleSources(base)
  return [
    {
      sectionId: 'html-810-elements', title: '2.1　見出しと段落の始まりと終わりを読む',
      blocks: [
        paragraph('何のページか伝えるため、主な **見出し** を「今日のやること」にします。その下に使い方を一文添えましょう。'),
        paragraph('HTMLでは、`<h1>` のように `<` と `>` で囲んだ目印を **タグ** と呼びます。主な見出しを表す `h1` は、英字の `h` と数字の `1` です。'),
        {
          ...examples.get('02')!, title: '見本02　見出しと使い方の説明',
          task: '一行目のうち、プレビューに出るのはどの部分ですか。`<h1>` や `</h1>` も表示されるでしょうか。',
          observe: '`<h1>` と `</h1>` の間の「今日のやること」です。ブラウザーはタグを読んで文字の役割を判断するので、タグ自体は表示されません。',
        },
        paragraph('見出しの始まりを示す **開始タグ** が `<h1>`、終わりを示す **終了タグ** が `</h1>` です。終了タグでは `<` の直後にスラッシュ `/` を付けます。両端のタグと中の文字で一つの `h1` **要素** です。'),
        paragraph('二行目の `p` 要素は **段落** を表します。この例では、一文で使い方を説明しています。文が複数でも、内容がまとまっていれば一つの段落にできます。'),
        note('タグが画面にそのまま出たら', 'タグに使う英数字と記号は半角で書きます。全角の `＜` は、半角の `<` に似ていてもタグの始まりとして読み取られません。'),
      ],
    },
    {
      sectionId: 'html-810-reading', title: '2.2　見出しを残して説明の一文だけを変える',
      blocks: [
        paragraph('使い方をもう少し具体的に伝えるため、説明を「終わったら印を付けます。」に変えます。「今日のやること」はそのまま残します。'),
        {
          kind: 'exampleRef', exampleNumber: '02',
          task: '変更前の見本です。古い説明がどこで終わるか、二行目の終了タグを探してください。書き換えるのはどの文字ですか。',
          observe: '`<p>` と `</p>` の間の「予定を一つずつ確かめます。」です。前後のタグを残すと、新しい説明も段落として表示されます。',
        },
        paragraph('次のプレビューで、説明が見出しの下にあるか、新しい文に変わったかを確かめましょう。'),
        codeFrom(base, 'html-810-reading'),
        paragraph('見出しの文字だけを変えたいときも同じです。まず画面で変えたい言葉を探し、コードの中でその前後のタグを確かめます。'),
      ],
    },
    {
      sectionId: 'html-810-parts', title: '2.3　タブに出る題名と本文の見出しを書き分ける',
      blocks: [
        paragraph('ブラウザーで複数のページを開くと、ページを切り替える **タブ** にそれぞれ題名が付きます。用事のページを見つけやすいように、タブには「用事メモ｜練習」と表示しましょう。'),
        paragraph('一つのページを作るHTML全体を **HTML文書** と呼びます。文書についての情報を `head` に、ページを開いて読む本文を `body` に分けて書きます。題名の `title` と見出しの `h1` はそれぞれどちらにあるでしょうか。'),
        {
          kind: 'exampleRef', exampleNumber: '03', focus: { language: 'html', from: '<head>', to: '</body>' },
          task: '「用事メモ｜練習」と「今日のやること」のうち、プレビューに出るのはどちらですか。どのタグに囲まれていますか。',
          observe: '「今日のやること」です。`body` の中の `h1` が見出し、その下の `p` が説明です。`head` の中の `title` に書いた「用事メモ｜練習」は、この文書を単独で開いたときにタブに出る題名です。',
        },
        paragraph('見本は教材のページに埋め込んであるので、教材を開いているタブの題名は変わりません。題名はコードの `title` の行で確かめます。'),
      ],
      troubleshooting: { symptom: '見出しを直してもタブの題名が変わりません。', hint: 'この見本の題名は、head の中の title で確認できます。' },
    },
    {
      sectionId: 'html-810-document', title: '2.4　HTML文書の先頭から本文までをたどる',
      blocks: [
        paragraph('見本03で `head` より前の二行を見てみましょう。'),
        paragraph('一行目の `<!doctype html>` は、標準の表示方法を使うように伝える宣言です。次の `html` 要素が `head` と `body` を囲みます。'),
        {
          ...examples.get('03')!, title: '見本03　日本語で書いた用事のページ',
          task: '日本語を示す `ja` はどの開始タグにありますか。「コード全体を見る」で、対になる終了タグも探しましょう。',
          observe: '二行目の `<html lang="ja">` にあります。終了タグ `</html>` は本文が終わった後です。文書全体で主に使う言語が日本語だと分かります。',
        },
        paragraph('開始タグの名前の後に空白を入れて書き足す設定が **属性** です。`lang` が属性名で、等号 `=` の右に **値** の `ja` を二重引用符 `"` で囲んで書きます。'),
        paragraph('`<meta charset="utf-8">` は文字をUTF-8という決まりで読むための指定です。`meta` は中身を囲まないので、終了タグはありません。'),
        note('実践課題のコードにあるメモの読み方', 'あらかじめ用意されたコードを、ひな形と呼びます。ひな形の `<!--` と `-->` で囲まれた部分は、画面に表示されないメモ（コメント）です。実践では前後の記号も含めて、メモ全体を自分のHTMLに置き換えます。'),
      ],
    },
    {
      sectionId: 'html-810-close', title: '2.5　段落の中で重要な部分を示す',
      blocks: [
        paragraph('「まず見本を読みます。」という一文の中で、特に大切なのは「見本」の二文字です。この部分だけを `strong` で囲むと、どこが重要かを伝えられます。'),
        paragraph('段落の `p` の中に `strong` を置くように、ある要素の内側に別の要素を入れる形を **入れ子** と呼びます。'),
        {
          ...examples.get('04')!, title: '見本04　重要な部分の終わりを示す位置',
          task: '「を読みます。」は、`strong` で囲んだ部分に含まれますか。終了タグが二つあるので、どちらが先に来るか確かめてください。',
          observe: '「見本」の直後に `</strong>` があるので、通常はその二文字だけが太字になります。「を読みます。」も同じ段落の一部なので、`</p>` は句点の後にあります。',
        },
        paragraph('次は **誤った例** です。内側の `strong` を閉じる前に、外側の段落を閉じている箇所を探してください。'),
        codeFrom(base, 'html-810-close'),
        paragraph('「見本」の直後に `</strong>`、文末に `</p>` を置くと、見本04と同じ形に戻ります。内側から順に閉じ、囲んだ文字の範囲も確かめましょう。'),
      ],
    },
    {
      sectionId: 'html-810-apply', title: '2.6　練習　タブの題名だけを変える',
      blocks: [
        paragraph('土曜日に図書館へ本を返しに行きます。いくつかのページを開いていても、週末の用事を書いたページがすぐに見つかるようにしましょう。'),
        { kind: 'code', language: 'html', content: '<head>\n  <title>用事の一覧</title>\n</head>\n<body>\n  <h1>今日のやること</h1>\n  <p>本を返す</p>\n</body>' },
      ],
    },
  ]
}

function lists(base: LearningMaterialDefinition): LearningMaterialSection[] {
  const examples = exampleSources(base)
  return [
    {
      sectionId: 'html-840-purpose', title: '3.1　改行すると用事は二件に分かれる？',
      blocks: [
        paragraph('見出しと説明の下に、「水をやる」と「本を返す」の二件を載せます。用事の部分だけを取り出し、一つの段落の中で改行しました。画面でも二行に分かれるでしょうか。'),
        codeFrom(base, 'html-840-purpose'),
        paragraph('この段落では、表示する幅に余裕があれば二件が一行に続きます。画面の幅が狭くて二行に折り返されても、`<p>` と `</p>` は一組なので、一つの段落です。'),
        paragraph('二件の用事として扱うには、どこからどこまでが一件かをタグで示します。こうして関連する項目をまとめた一覧を **リスト** と呼びます。'),
      ],
    },
    {
      sectionId: 'html-840-items', title: '3.2　一覧全体をulで、一件ずつをliで囲む',
      blocks: [
        paragraph('「水をやる」と「本を返す」は、どちらを先に済ませても構いません。順序を指定しない一覧は `ul` で囲み、中に用事を一件ずつ `li` で書きます。`li` の最初の文字は小文字のエルです。'),
        {
          ...examples.get('05')!, title: '見本05　今日の用事を箇条書きにする',
          task: '「今日の用事」にも箇条書きの点が付くでしょうか。`<ul>` と `</ul>` の間で、`<li>` の数と画面の点の数を比べます。',
          observe: '点は二つです。「今日の用事」は小見出しを表す `h2` で、一覧の外にあります。一覧の中では「水をやる」と「本を返す」が一件ずつ `li` で囲まれています。',
        },
        paragraph('この入れ子では、二つの `li` を直接囲む `ul` が **親要素**、そのすぐ内側の `li` が **子要素** です。行の先頭に空白を入れる **字下げ** で、同じ親を持つ二件をそろえてあります。'),
      ],
    },
    {
      sectionId: 'html-840-parent-child', title: '3.3　メモと手順で一覧を囲むタグを変える',
      blocks: [
        paragraph('「ノートを開く」「日付を書き込む」という二つの作業をメモに残します。作業を挙げるだけなら `ul` を使えます。先にノートを開いてから日付を書くという手順を伝えるには、一覧を `ol` で囲みます。'),
        {
          ...examples.get('06')!, title: '見本06　同じ二件をメモと手順で見比べる',
          task: '二つの「日付を書き込む」の前には何が付きますか。一件を囲むタグも変わっていますか。',
          observe: 'メモでは点、手順では「2.」が付きます。一件を囲むタグはどちらも `li` です。`ol` ではブラウザーが上から順に番号を振るので、自分で数字を書き足す必要はありません。',
        },
        paragraph('点や番号の見た目はCSSでも変えられます。タグを選ぶときの手がかりは、二件を入れ替えると伝えたいことが変わるかどうかです。'),
      ],
    },
    {
      sectionId: 'html-840-empty', title: '3.4　空の一覧に用事を書き足す',
      blocks: [
        paragraph('朝、今日の用事をまだ一件も書いていないとき、一覧の部分はどうなっているでしょうか。あとから書き足せるように、先に一覧だけを用意してみます。'),
        {
          ...examples.get('07')!, title: '見本07　最初の用事を入れる前の一覧',
          task: '説明の下に箇条書きの点はいくつありますか。最後の行にある、一覧の開始タグと終了タグの間を調べましょう。',
          observe: '点は付いていません。`<ul id="task-list">` のすぐ後に `</ul>` があり、その間に `li` が一つもないからです。',
        },
        paragraph('`id` は、同じ文書の中で一つの要素を見分けるための属性です。この一覧に付けた `task-list` という名前は、ほかの要素の `id` には使いません。'),
        paragraph('ここに二件を書き足しました。「本を返す」の行のすぐ上とすぐ下にある終了タグを見比べてください。'),
        codeFrom(base, 'html-840-empty'),
        paragraph('一件目を `</li>` で閉じた後、一覧を閉じる `</ul>` の手前に二件目を置きます。用事が増えても今日の分だけを見分けられるよう、次は一件ずつ目印を付けてみましょう。'),
      ],
      troubleshooting: { symptom: '用事を二つ書いても点が一つしか付きません。', hint: '用事ごとに li で囲み、二つの li を同じ ul の中に置きます。' },
    },
    {
      sectionId: 'html-840-apply', title: '3.5　練習　一覧の最後にもう一件加える',
      blocks: [
        paragraph('図書館の帰りに郵便局へ寄る用事もありました。「水をやる」と「本を返す」が並ぶ一覧に、三件目の「切手を買う」を書き足しましょう。'),
        { kind: 'code', language: 'html', content: '<ul id="task-list">\n  <li>水をやる</li>\n  <li>本を返す</li>\n  □\n</ul>' },
      ],
    },
  ]
}

export const introChecks = {
  '1.5': {
    prompt: '用事を追加するたびに、一覧の件数も書き換えることにしました。押した後に件数を更新する処理は、どの言語で書きますか。',
    choices: ['HTML', 'CSS', 'JavaScript'],
    key: 2,
    hint: '見本01でボタンを押したとき、一覧に一件追加したのはどの言語の処理でしたか。',
    why: '「追加」を押して用事が一件増えたら、新しい件数を表示します。この処理もJavaScriptで書けます。',
    review: '1.4',
  },
  '2.6': {
    prompt: 'タブの題名だけを「週末の予定」に変えます。どの文字を書き換えますか。',
    choices: ['今日のやること', '用事の一覧', '本を返す'],
    key: 1,
    hint: '見本03のプレビューに出なかった題名は、どの要素の中にありましたか。',
    why: 'タブの題名は `head` にある `title` の「用事の一覧」です。`body` にある「今日のやること」と「本を返す」は、本文の見出しと段落なので残します。',
    review: '2.3',
  },
  '3.5': {
    prompt: '「切手を買う」にも箇条書きの点が付くように、□ に入れる一行を選んでください。',
    choices: ['`<p>切手を買う</p>`', '`<ul>切手を買う</ul>`', '`<li>切手を買う</li>`'],
    key: 2,
    hint: 'すぐ上で「本を返す」を囲んでいるタグと、三件全体を囲むタグを見比べましょう。',
    why: '一件の用事は `li` で囲みます。`p` は段落、`ul` は一覧全体です。三件目も同じ一覧に入るように、最後の `</ul>` の前に置きます。',
    review: '3.4',
  },
}

export function introReading(base: LearningMaterialDefinition): LearningMaterialDefinition {
  switch (base.nodeId) {
    case 'html-800': return { ...base, sections: roles(base) }
    case 'html-810': return { ...base, sections: documentStructure(base) }
    case 'html-840': return { ...base, sections: lists(base) }
    default: return base
  }
}

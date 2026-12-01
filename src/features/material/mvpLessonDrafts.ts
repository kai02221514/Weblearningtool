import type { MvpNodeId } from '../../domain/mvpScope'

interface CurriculumQuestion {
  prompt: string
  choices: readonly [string, string, string]
  correctIndex: 0 | 1 | 2
  explanation: string
}

interface MvpLessonDraft {
  nodeId: MvpNodeId
  title: string
  lesson: {
    conceptTitle: string
    concept: string
    exampleLanguage: 'html' | 'css'
    example: string
    applicationTitle: string
    application: string
  }
  questions: readonly [CurriculumQuestion, CurriculumQuestion, CurriculumQuestion]
  practice: {
    title: string
    body: string
    instruction: string
    hint: string
  }
}

export const mvpLessonDrafts = [
  {
    nodeId: 'html-022',
    title: "属性",
    lesson: {
      conceptTitle: "属性名と属性値",
      concept: "属性は開始タグに書き、要素に追加の情報を与えます。下の例では href が属性名、#contact が属性値です。href の値は引用符で囲みます。",
      exampleLanguage: 'html',
      example: "<a href=\"#contact\">連絡先へ移動</a>\n<h2 id=\"contact\">連絡先</h2>",
      applicationTitle: "同じページ内へのリンク",
      application: "href を #contact にすると、リンクは id が contact の要素を指します。id は同じ文書内で重複させません。",
    },
    questions: [
      {
        prompt: "属性を書く位置はどこですか。",
        choices: ["開始タグの中","終了タグの後ろ","要素の内容の中"],
        correctIndex: 0,
        explanation: "属性は開始タグの中に書きます。",
      },
      {
        prompt: "<a href=\"#contact\"> の属性名はどれですか。",
        choices: ["a","#contact","href"],
        correctIndex: 2,
        explanation: "href が属性名で、#contact は属性値です。",
      },
      {
        prompt: "href=\"#contact\" のリンク先に対応する指定はどれですか。",
        choices: ["id=\"#contact\"","id=\"contact\"","class=\"contact\""],
        correctIndex: 1,
        explanation: "# はリンク先を示す記号です。id の値には # を含めません。",
      },
    ],
    practice: {
      title: "ページ内リンクをつなごう",
      body: "<a href=\"#intro\">連絡先へ移動</a>\n<div style=\"min-height: 18rem\">案内</div>\n<h2 id=\"contact\">連絡先</h2>",
      instruction: "リンクの href を #contact に変更し、クリックすると連絡先の見出しへ移動することを確かめる。",
      hint: "href の # の後ろをリンク先の id と一致させます。",
    },
  },
  {
    nodeId: 'html-031',
    title: "見出し階層",
    lesson: {
      conceptTitle: "見出しは情報の階層を表す",
      concept: "h1 は文書全体の主題、h2 はその下の章、h3 は章の中の節に使えます。h4 から h6 も、さらに深い階層を表します。",
      exampleLanguage: 'html',
      example: "<h1>学習ガイド</h1>\n<h2>HTML</h2>\n<h3>タグの基本</h3>\n<h2>CSS</h2>",
      applicationTitle: "見た目を変えるとき",
      application: "見出しレベルは文書内の位置に合わせて選びます。文字の大きさだけを変えたい場合は CSS を使います。",
    },
    questions: [
      {
        prompt: "文書全体の主題を示す見出しはどれですか。",
        choices: ["h3","h1","h6"],
        correctIndex: 1,
        explanation: "h1 はこの例では文書全体の主題です。",
      },
      {
        prompt: "h2「HTML」の中の節「タグの基本」には何を使いますか。",
        choices: ["h3","h1","h2"],
        correctIndex: 0,
        explanation: "章より一段深い節には h3 を使います。",
      },
      {
        prompt: "見出しの階層を保ったまま文字サイズを変える方法はどれですか。",
        choices: ["タグを全部 h1 にする","見出しを段落にする","CSSで文字サイズを指定する"],
        correctIndex: 2,
        explanation: "タグで階層を表し、文字サイズは CSS で指定できます。",
      },
    ],
    practice: {
      title: "見出しを章と節に分けよう",
      body: "<h1>学習ガイド</h1>\n<h2>HTML</h2>\n<h2>タグの基本</h2>\n<h2>CSS</h2>",
      instruction: "「タグの基本」を HTML の節を表す h3 に変更し、章と節の表示を確認する。",
      hint: "見出しを変えるときは開始タグと終了タグをそろえます。",
    },
  },
  {
    nodeId: 'html-040',
    title: "リスト",
    lesson: {
      conceptTitle: "順序付きと順序なしのリスト",
      concept: "順序に意味がある手順には ol、順序を要求しない項目の集まりには ul を使います。どちらも、各項目を li で囲みます。",
      exampleLanguage: 'html',
      example: "<ol>\n  <li>教材を読む</li>\n  <li>練習問題を解く</li>\n</ol>",
      applicationTitle: "項目をリストの中に入れる",
      application: "この例では ol の直下に li を2つ置きます。項目を追加するときも、新しい li を同じ階層に置きます。",
    },
    questions: [
      {
        prompt: "作業手順のように順序が重要なリストはどれですか。",
        choices: ["ul","li","ol"],
        correctIndex: 2,
        explanation: "順序付きリストには ol を使います。",
      },
      {
        prompt: "順序を要求しない持ち物一覧の外枠には何を使いますか。",
        choices: ["ul","ol","li"],
        correctIndex: 0,
        explanation: "順序なしリストには ul を使います。",
      },
      {
        prompt: "ul の下の各項目には何を使いますか。",
        choices: ["p","li","h2"],
        correctIndex: 1,
        explanation: "リストの各項目は li で囲みます。",
      },
    ],
    practice: {
      title: "手順を番号付きリストにしよう",
      body: "<ul>\n  <li>教材を読む</li>\n  <p>練習問題を解く</p>\n</ul>",
      instruction: "外枠を ol にし、2つの項目を li で囲んで、番号付きで表示されることを確認する。",
      hint: "項目の li は ol の内側に置きます。",
    },
  },
  {
    nodeId: 'css-000',
    title: "CSSとは何か",
    lesson: {
      conceptTitle: "HTMLの構造とCSSによる見た目",
      concept: "HTMLの p 要素が段落を表し、CSSの color は文字色を指定します。スタイルを変えても、段落であることは変わりません。",
      exampleLanguage: 'html',
      example: "<style>\n  p { color: blue; }\n</style>\n<p>お知らせ</p>",
      applicationTitle: "同じHTMLに別の見た目を付ける",
      application: "blue を green に置き換えると色が変わります。段落のタグと文章を保ったまま、CSSだけを変更できます。",
    },
    questions: [
      {
        prompt: "段落の文字色を指定するのはどれですか。",
        choices: ["HTML","CSS","JavaScript"],
        correctIndex: 1,
        explanation: "文字色は CSS で指定できます。",
      },
      {
        prompt: "この例で段落という構造を表しているのはどれですか。",
        choices: ["p 要素","blue の値","color の宣言"],
        correctIndex: 0,
        explanation: "p 要素が段落を表します。",
      },
      {
        prompt: "color の値だけを変えると、何が変わりますか。",
        choices: ["段落の数","段落の文章","文字色"],
        correctIndex: 2,
        explanation: "CSSの color だけを変えた場合、文字色が変わります。",
      },
    ],
    practice: {
      title: "同じ段落の色を変えよう",
      body: "<style>\n  p { color: blue; }\n</style>\n<p>お知らせ</p>",
      instruction: "p 要素と文章を保ち、CSSだけを編集して文字色が緑になることを確認する。",
      hint: "color の値を green に変えます。",
    },
  },
  {
    nodeId: 'css-010',
    title: "CSSの適用方法",
    lesson: {
      conceptTitle: "外部・内部・インラインの違い",
      concept: "外部CSSは別のファイルに書き、link 要素で読み込みます。内部CSSは同じ文書内の style 要素に書き、インラインCSSは対象要素の style 属性に書きます。",
      exampleLanguage: 'html',
      example: "<head>\n  <link rel=\"stylesheet\" href=\"styles.css\">\n  <style>p { color: green; }</style>\n</head>\n<body>\n  <p style=\"color: blue;\">案内</p>\n</body>",
      applicationTitle: "ファイルの場所を確かめる",
      application: "例の href はHTMLファイルと同じ場所にある styles.css を指します。styles フォルダ内であれば styles/styles.css と書きます。",
    },
    questions: [
      {
        prompt: "別のCSSファイルを読み込む要素はどれですか。",
        choices: ["p","style","link"],
        correctIndex: 2,
        explanation: "link 要素に rel=\"stylesheet\" と href を指定します。",
      },
      {
        prompt: "同じHTML文書の head にCSSルールを書く方法はどれですか。",
        choices: ["内部CSS","外部CSS","インラインCSS"],
        correctIndex: 0,
        explanation: "同じ文書の style 要素に書く方法は内部CSSです。",
      },
      {
        prompt: "p 要素の style 属性に書く方法はどれですか。",
        choices: ["外部CSS","インラインCSS","内部CSS"],
        correctIndex: 1,
        explanation: "対象要素の style 属性に宣言を書く方法はインラインCSSです。",
      },
    ],
    practice: {
      title: "インラインの色を内部CSSに移そう",
      body: "<p style=\"color: blue;\">案内</p>\n<p>日程</p>",
      instruction: "style 属性を外し、head 内の style 要素にルールを書いて、2つの段落が青くなることを確認する。",
      hint: "style 要素に p { color: blue; } と書きます。",
    },
  },
  {
    nodeId: 'css-020',
    title: "基本セレクタ",
    lesson: {
      conceptTitle: "要素・class・idで対象を選ぶ",
      concept: "p は p 要素、.notice は class 属性に notice を持つ要素、#summary は id が summary の要素を選びます。",
      exampleLanguage: 'html',
      example: "<style>\n  p { color: black; }\n  .notice { font-weight: bold; }\n  #summary { border: 1px solid; }\n</style>\n<p class=\"notice\">重要なお知らせ</p>\n<p id=\"summary\">概要</p>",
      applicationTitle: "意図した要素に届くか確かめる",
      application: "同じ class を複数の要素に使えます。ページ内でひとつの対象を示す id は重複させません。属性の値とセレクタの名前が一致するかを確かめます。",
    },
    questions: [
      {
        prompt: "class=\"notice\" を選ぶセレクタはどれですか。",
        choices: ["notice","#notice",".notice"],
        correctIndex: 2,
        explanation: "class セレクタは . で始まります。",
      },
      {
        prompt: "id=\"summary\" を選ぶセレクタはどれですか。",
        choices: ["#summary",".summary","summary"],
        correctIndex: 0,
        explanation: "id セレクタは # で始まります。",
      },
      {
        prompt: "すべての p 要素を選ぶ基本セレクタはどれですか。",
        choices: [".p","p","#p"],
        correctIndex: 1,
        explanation: "要素名をそのまま書くと、その種類の要素を選べます。",
      },
    ],
    practice: {
      title: "対象の段落だけを太字にしよう",
      body: "<style>\n  #notice { font-weight: bold; }\n</style>\n<p class=\"notice\">重要なお知らせ</p>\n<p>通常のお知らせ</p>",
      instruction: "セレクタを直し、「重要なお知らせ」だけが太字になることを確認する。",
      hint: "HTMLでは notice が class 属性に書かれています。",
    },
  },
  {
    nodeId: 'css-060',
    title: "ボックスモデル",
    lesson: {
      conceptTitle: "内容・内側の余白・枠・外側の余白",
      concept: "内側から content、padding、border、margin の順です。padding は内容と枠の間、margin は枠の外側の余白です。",
      exampleLanguage: 'css',
      example: ".card {\n  padding: 16px;\n  border: 2px solid navy;\n  margin: 24px;\n}",
      applicationTitle: "余白の位置を見比べる",
      application: "背景と枠のある箱で padding を変えると、文字と枠の距離が変わります。margin を変えると、枠と周囲の要素の間隔が変わります。",
    },
    questions: [
      {
        prompt: "文字などの内容と枠の間の余白はどれですか。",
        choices: ["padding","margin","border"],
        correctIndex: 0,
        explanation: "padding は枠の内側にあります。",
      },
      {
        prompt: "枠と隣の箱の間隔を調整するのはどれですか。",
        choices: ["content","border","margin"],
        correctIndex: 2,
        explanation: "margin は枠の外側の余白です。",
      },
      {
        prompt: "padding の外側にあり、margin の内側にあるものはどれですか。",
        choices: ["content","border","padding"],
        correctIndex: 1,
        explanation: "border は padding と margin の境界にある枠です。",
      },
    ],
    practice: {
      title: "枠の内側と外側の余白を調整しよう",
      body: "<style>\n  .card {\n    background: #eef;\n    border: 2px solid navy;\n    padding: 0;\n    margin: 0;\n  }\n</style>\n<div class=\"card\">学習予定</div>\n<p>次の段落</p>",
      instruction: "padding と margin に別々の値を設定し、文字と枠の間隔と、枠と次の段落の間隔を確認する。",
      hint: "まず padding を 16px にし、次に margin を 24px に変えて違いを見比べます。",
    },
  },
] as const satisfies readonly MvpLessonDraft[]

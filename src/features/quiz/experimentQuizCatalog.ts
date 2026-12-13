import type { ExperimentNodeId } from '../../domain/experimentCurriculum'
import type { QuizChoice, QuizDefinition } from './types'

type Question = {
  prompt: string
  answers: readonly [string, string, string]
  presentation?: QuizChoice['presentation']
  correctIndex: 0 | 1 | 2
  explanation: string
  review?: ExperimentNodeId
}

const questions: Record<ExperimentNodeId, readonly [Question, Question, Question]> = {
  'html-800': [
    {
      prompt: 'やることリストに「消す」ボタンを加えます。この教材で HTML が担当するのはどれですか？',
      answers: ['「消す」の文字を赤くする', '「消す」と書いたボタンを置く', '押したときに用事を一件消す'],
      correctIndex: 1,
      explanation: 'HTML はページの中身と構造を表します。「消す」という文字をボタンとして置くのは HTML、文字の色は CSS、押したときに用事を消す処理は JavaScript が担当します。',
    },
    {
      prompt: '「追加」ボタンの文字や動きはそのままにして、文字の周りの余白を広げます。どの言語で指定しますか？',
      answers: ['CSS', 'HTML', 'JavaScript'],
      correctIndex: 0,
      explanation: '余白の広さは、文字の大きさや色と同じく見た目の指定です。CSS で変えられます。',
    },
    {
      prompt: '見本のやることリストで、JavaScript に書いた手順が働いたと分かるのはどの場面ですか？',
      answers: ['入力欄と「追加」ボタンがある', 'ボタンの背景が青く、文字が白い', '押すと一覧に入力した用事が増える'],
      correctIndex: 2,
      explanation: '見本では「追加」を押すと、入力を読み取って一覧に一件加えます。このように操作に応じて行う処理を JavaScript で書きます。',
    },
  ],
  'html-810': [
    {
      prompt: '次の HTML がブラウザーに伝えるのはどれですか？\n<h1>週末の用事</h1>\n<p>外出前に確認します。</p>',
      answers: ['一行目が段落、二行目が見出し', '一行目が青い文字、二行目が黒い文字', '一行目が見出し、二行目が段落'],
      correctIndex: 2,
      explanation: 'HTML のタグで文章の役割を伝えます。文字の色は指定していません。h1 で囲んだ「週末の用事」が主な見出しで、p で囲んだ説明が段落です。',
      review: 'html-800',
    },
    {
      prompt: '本文の見出しと段落を残して、ブラウザーのタブ名だけを変えます。どの文字を書き換えますか？\n<head>\n  <title>用事メモ</title>\n</head>\n<body>\n  <h1>日曜日</h1>\n  <p>本を返す</p>\n</body>',
      answers: ['日曜日', '用事メモ', '本を返す'],
      correctIndex: 1,
      explanation: 'タブ名に使う題名は head の中の title に書きます。body の中の h1 と p は本文なので、そのまま残します。',
    },
    {
      prompt: '本文に「本を返す」という段落を置きます。「本」だけを strong で囲み、内側から順に閉じているのはどれですか？',
      presentation: 'code',
      answers: ['<p><strong>本</strong>を返す</p>', '<p><strong>本を返す</strong></p>', '<p><strong>本</p>を返す</strong>'],
      correctIndex: 0,
      explanation: '「本」の直後で内側の strong を閉じ、「を返す」まで書いてから外側の p を閉じます。',
    },
  ],
  'html-840': [
    {
      prompt: '順番を指定しない一覧で、すべての項目をまとめて囲む要素はどれですか？',
      presentation: 'code',
      answers: ['ul', 'li', 'ol'],
      correctIndex: 0,
      explanation: '順番を指定しない一覧全体を ul で囲みます。li はその中の一件を表します。',
    },
    {
      prompt: '「読む」の次に、同じ一覧の二件目のタスクとして <li>書く</li> を入れます。どの位置ですか？\n<ul>\n  <li>読む</li>\n</ul>',
      answers: ['<ul> と <li> の間', '</ul> の直後', '</li> と </ul> の間'],
      correctIndex: 2,
      explanation: '一件目の </li> の後で、一覧が </ul> で閉じる前に入れます。先頭に入れると「書く」が一件目になります。',
      review: 'html-810',
    },
    {
      prompt: '「封筒に手紙を入れる」「封をする」をこの順に行う手順にします。二つの li を何で囲みますか？',
      answers: ['<ul> と </ul>', '<ol> と </ol>', '<li> と </li>'],
      correctIndex: 1,
      explanation: '順番にも意味がある手順は ol で囲みます。一件ずつを表す li は箇条書きと共通です。',
    },
  ],
  'html-880': [
    {
      prompt: '「メモ」を押すと下の入力欄に移るようにします。□ に入る値はどれですか？\n<label for="□">メモ</label>\n<input type="text" id="memo-text" name="memo">',
      answers: ['memo', 'memo-text', 'メモ'],
      correctIndex: 1,
      explanation: 'ラベルの for を入力欄の id とそろえます。name はフォームから値を取り出すときに使います。',
    },
    {
      prompt: 'この欄に「月曜」と入力しました。フォームのデータから「月曜」を取り出すキーはどれですか？\n<input type="text" id="day-text" name="day">',
      answers: ['day-text', '月曜', 'day'],
      correctIndex: 2,
      explanation: 'キーは name に書いた day です。入力した「月曜」は値で、day-text は欄を指す目印です。',
    },
    {
      prompt: '同じフォームに type="button" と type="submit" のボタンがあります。required の付いた欄が空のとき、どちらを押すと入力を促されますか？',
      answers: ['type="submit" のボタンだけ', '両方のボタン', 'type="button" のボタンだけ'],
      correctIndex: 0,
      explanation: 'type="submit" で送信を始めると、ブラウザーが必須欄を調べます。type="button" は単独で使うボタンです。',
    },
  ],
  'css-811': [
    {
      prompt: '一件目だけに class="memo" を付けました。このクラスの項目を選ぶセレクターはどれですか？',
      presentation: 'code',
      answers: ['memo', '.task', '.memo'],
      correctIndex: 2,
      explanation: 'クラス名 memo の前にドットを付けて .memo と書きます。memo だけでは要素名を探します。',
    },
    {
      prompt: '色と余白を別々に指定します。改行の直前の □ に何を入れますか？\ncolor: navy□\npadding: 0.5rem;',
      answers: ['セミコロン（;）', 'コロン（:）', '半角スペース'],
      correctIndex: 0,
      explanation: '宣言の区切りには改行してもセミコロンが必要です。コロンは color と navy のようにプロパティと値をつなぎます。',
    },
    {
      prompt: '見本15で、Tab キーを押すと青い輪郭が入力欄から「追加」ボタンへ移りました。今、フォーカスがあるのはどこですか？',
      answers: ['入力欄だけ', '「追加」ボタンだけ', '入力欄と「追加」ボタンの両方'],
      correctIndex: 1,
      explanation: '青い輪郭は次のキー操作を受け取る部品を示します。入力欄に文字が残っていても、フォーカスはボタンへ移っています。',
    },
  ],
  'js-810': [
    {
      prompt: 'この入力欄を id で探します。document.querySelector(□) に渡すのはどれですか？\n<input type="text" id="memo-text" name="memo">',
      presentation: 'code',
      answers: ['"#memo-text"', '"#memo"', '".memo-text"'],
      correctIndex: 0,
      explanation: 'id の値 memo-text の前に # を付けます。memo は name の値で、ドットで始めるとクラス名を探します。',
      review: 'html-880',
    },
    {
      prompt: '入力欄を field と呼びます。「読む」を「書く」に変えてからボタンを押しました。その時点の「書く」を読み取るのはどれですか？',
      presentation: 'code',
      answers: ['field.id', 'field.value', 'field.name'],
      correctIndex: 1,
      explanation: '押した時点で field.value を読むと、今の入力が得られます。入力し直しても欄の id と name は変わりません。',
      review: 'html-880',
    },
    {
      prompt: '入力欄を探した結果、field が null になりました。これはどの状態ですか？\nconst field = document.querySelector("#task-text");',
      answers: ['一致する欄があり、中身が空になっている', '一致する欄があり、まだボタンを押していない', '探した時点で条件に合う要素がない'],
      correctIndex: 2,
      explanation: '欄が空なら field.value が空文字列になります。field 自体が null なら、id のつづりと、検索時に欄が作られているかを確かめます。',
    },
  ],
  'js-820': [
    {
      prompt: '「追加」ボタンでも Enter でも、必須欄の検査を通った送信を数えたいとき、どのイベントを受け取りますか？',
      answers: ['入力欄の input', '追加ボタンの click', 'フォームの submit'],
      correctIndex: 2,
      explanation: 'フォームの submit は検査を通って送信に進むときに起きます。空欄でもボタンの click は起こり得るため、送信の回数とは限りません。',
      review: 'html-880',
    },
    {
      prompt: '案内ボタンを押したときに関数 showHint を呼びます。登録する時点では呼ばないように、□ に何を入れますか？\nguide.addEventListener("click", □);',
      presentation: 'code',
      answers: ['showHint()', 'showHint', '"showHint"'],
      correctIndex: 1,
      explanation: 'showHint は関数そのものです。showHint() はその場で関数を呼び、引用符で囲んだ "showHint" は文字列になります。',
    },
    {
      prompt: '送信回数 total は今 2 です。次の submit で、この順に処理するとどうなりますか？\nevent.preventDefault();\ntotal += 1;',
      answers: ['同じページにとどまり、3回になる', '同じページにとどまり、2回のまま', '送信先のページに移り、3回になる'],
      correctIndex: 0,
      explanation: 'preventDefault() が取り消すのは送信時のページ移動です。次の行は実行されるので、total は 2 から 3 に増えます。',
    },
  ],
  'js-830': [
    {
      prompt: 'この入力欄を含むフォームを form と呼びます。const data = new FormData(form); で作ったデータから、この欄の値を取り出すにはどれを使いますか？\n<input type="text" id="task-text" name="plan">',
      presentation: 'code',
      answers: ['data.get("task-text")', 'data.get("plan")', 'data.get("#task-text")'],
      correctIndex: 1,
      explanation: 'get に渡すキーは name の値 plan です。id や、要素を探すときの # 付きの指定は使いません。',
      review: 'html-880',
    },
    {
      prompt: '␣ は半角スペース一つを表します。「␣本␣を返す␣」と入力した文字列に trim() を使うと、どの文字列が返りますか？',
      answers: ['本␣を返す', '本を返す', '␣本␣を返す␣'],
      correctIndex: 0,
      explanation: 'trim() は両端の空白を取り除き、途中の空白は残します。スペースだけなら空文字列になるので、追加を止められます。',
    },
    {
      prompt: '一覧 list に二件目の用事を加えます。タグの記号もそのまま表示するには、□ に何を書きますか？\nconst text = "<b>見本</b>";\nconst item = document.createElement("li");\n□\nlist.append(item);',
      presentation: 'code',
      answers: ['item.innerHTML = text;', 'list.textContent = text;', 'item.textContent = text;'],
      correctIndex: 2,
      explanation: '新しい item の textContent に入れると、タグの記号も文字として残ります。innerHTML はタグを解釈し、一覧全体の textContent を変えると一件目が消えます。',
      review: 'js-810',
    },
  ],
}

const catalog = new Map(Object.entries(questions).map(([id, items]) => {
  const nodeId = id as ExperimentNodeId
  const quizId = `quiz-${nodeId}` as const
  const definition: QuizDefinition = {
    nodeId,
    quizId,
    questionSetVersion: `${quizId}/${nodeId === 'html-800' || nodeId === 'html-810' ? 'v1.2' : 'v1.1'}`,
    passScore: 2,
    maxScore: items.length,
    sourceDocumentPath: 'docs/content/experiment-question-audit.md',
    questions: items.map(({ prompt, answers, presentation = 'text', correctIndex, explanation, review }, index) => {
      const options = answers.map((label, choice) => ({ id: `choice-${choice + 1}`, label, presentation }))
      return {
        questionId: `${nodeId}-q${index + 1}`,
        nodeId,
        sourceReference: `docs/content/experiment-question-audit.md#${nodeId}`,
        type: 'single-choice',
        difficulty: '基礎',
        prompt,
        choices: options,
        correctChoiceId: options[correctIndex].id,
        correctAnswer: answers[correctIndex],
        acceptedAnswers: [],
        explanation,
        mainReviewNodeId: nodeId,
        relatedPrerequisiteNodeIds: review ? [review] : [],
        researchMetadata: { notes: [] },
      }
    }),
  }
  return [nodeId, definition] as const
}))

export function resolveExperimentQuiz(nodeId: ExperimentNodeId): QuizDefinition | null {
  return catalog.get(nodeId) ?? null
}

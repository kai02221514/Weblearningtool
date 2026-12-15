import { tenPracticeKind } from '../../domain/tenCurriculum'
import { exampleSources } from '../material/exampleSources'
import { EXPERIMENT_NODES, type ExperimentNodeId } from '../../domain/experimentCurriculum'
import { resolveLearningMaterial } from '../material/pilotMaterials'
import { createPracticePreviewDocument } from '../practice/previewDocument'
import { markup } from './markup'
import { introReading } from './introReading'
import { formReading } from './formReading'
import { eventReading } from './eventReading'
import { listReading } from './listReading'
import { cssReading } from './cssReading'
import { layout } from './layout'
import { language } from './language'
import { tasks } from './tasks'

export interface Lesson {
  id: string
  chapter: number
  title: string
  goals: string[]
  lead?: string[]
  explain: string
  explore?: string
  edit: { choices: string[]; hint: string; quizHint: string; other?: [input: string, feedback: string] }
  html: string
  css?: string
  js?: string
  predict: string
  reason: string
  quiz: [question: string, choices: [string, string, string], key: number, why: string]
  task: string
  practiceHtml?: string
  template: string
  accept: string[]
  mistake: [input: string, hint: string]
  result: string
  review: string
}

export const lessons = [...markup, ...layout, ...language, ...tasks]

// The eight fixed source materials supply examples and stable reading keys.
// Chapter order, goals, exercises and displayed numbering belong to this edition.
type Topic = [name: string, first: string, ...rest: string[]]
type ChapterPlan = {
  sourceId: ExperimentNodeId
  title: string
  goal: string
  groups: Topic[]
}

const outline: ChapterPlan[] = [
  {
    sourceId: 'html-800', title: 'Webページが動く仕組み',
    goal: 'ボタンの文字、色、押した後の動きを変えるとき、HTML・CSS・JavaScriptのどこを直すか選べます。',
    groups: [
      ['ページが表示されるまで', '1.1', '1.2'],
      ['三つの言語の役割', '1.3', '1.4', '1.5'],
    ],
  },
  {
    sourceId: 'html-810', title: 'HTMLで文章を構成する',
    goal: 'ブラウザーのタブに出る題名とページの見出しを書き分け、見出しの下に説明を一段落加えられます。',
    groups: [
      ['文章の役割', '2.1', '2.2'],
      ['文書の骨組み', '2.3', '2.4'],
      ['タグの組み合わせ', '2.5', '2.6'],
    ],
  },
  {
    sourceId: 'html-840', title: '一覧を作って項目を分類する',
    goal: '箇条書きと番号付きの手順を使い分け、同じ種類の項目に共通の目印を付けられます。',
    groups: [
      ['一覧の仕組み', '3.1', '3.2'],
      ['順序と項目の追加', '3.3', '3.4'],
      ['項目の分類と練習', 'class', '3.5'],
    ],
  },
  {
    sourceId: 'html-880', title: '入力フォームを作る',
    goal: '入力欄とラベルを結び付け、送信する値に名前を付けられます。空欄のときに入力を促す方法も試します。',
    groups: [
      ['ラベルと入力欄', '4.1', '4.2'],
      ['送信する値', '4.3'],
      ['送信前の確認', '4.4', '4.5'],
    ],
  },
  {
    sourceId: 'css-811', title: 'CSSで見た目を整える',
    goal: '色を変えたい項目を選び、文字の周りの余白や枠線を含めて、全体の幅が何pxになるか説明できます。',
    groups: [
      ['セレクタで項目を選ぶ', '5.1', '5.2'],
      ['色と余白の宣言を書く', '5.3'],
      ['ボックスモデル', 'space', 'width'],
    ],
  },
  {
    sourceId: 'css-811', title: 'CSSでレイアウトを整える',
    goal: '指定が効かない原因をHTMLとCSSから探し、二つのボタンを並べる向きや間隔を調整できます。',
    groups: [
      ['スタイルの確認と修正', '5.4', '5.5', '5.7'],
      ['Flexboxでボタンを並べる', 'flex', 'axes'],
      ['キーボードでの操作', '5.6'],
    ],
  },
  {
    sourceId: 'js-810', title: 'JavaScriptで表示を変える',
    goal: '入力欄の値を読み取り、値の種類や条件、繰り返しの回数から画面に何が出るか予想できます。',
    groups: [
      ['入力と表示のタイミング', '6.1', '6.2'],
      ['要素を探して文字を写す', '6.3', '6.4'],
      ['入力値と型', 'types', '6.5'],
      ['条件分岐と繰り返し', 'branch', 'repeat'],
      ['入力欄の変更', '6.6'],
    ],
  },
  {
    sourceId: 'js-820', title: 'ユーザーの操作に応じて処理する',
    goal: '操作に応じてどの関数が呼ばれるかを追い、用事の名前を保ったまま完了状態だけを変えられます。',
    groups: [
      ['入力・クリック・送信', '7.1', '7.2'],
      ['イベントと関数の登録', '7.3', '7.4'],
      ['関数の呼び出しと戻り値', 'function', '7.5'],
      ['オブジェクトと状態の更新', 'object', 'update'],
    ],
  },
  {
    sourceId: 'js-830', title: '入力したデータを処理する',
    goal: 'フォームから用事を取り出し、前後の空白を除いても文字が残るときだけ一覧に加えられます。',
    groups: [
      ['フォームから値を読む', '8.1', '8.2'],
      ['入力を調べて一覧に加える', '8.3', '8.4'],
    ],
  },
  {
    sourceId: 'js-830', title: '複数のデータを管理して表示する',
    goal: '配列に用事を追加したり、最後の一件を取り消したりできます。変更後も配列の一件につき一つの項目が並ぶように、一覧を作り直します。',
    groups: [
      ['配列に用事を残す', 'array', 'push'],
      ['配列から画面を作る', 'each', 'render'],
      ['一覧に出す情報を選ぶ', '8.5'],
    ],
  },
]

const embedded = new Map([
  ['2.2', 'tags'], ['3.3', 'list'], ['4.2', 'id'], ['4.4', 'form'], ['5.2', 'select'],
])

const readers = {
  'html-800': introReading, 'html-810': introReading, 'html-840': introReading, 'html-880': formReading,
  'css-811': cssReading, 'js-810': eventReading, 'js-820': eventReading, 'js-830': listReading,
}

const materials = EXPERIMENT_NODES.map(node => {
  const full = readers[node.id](resolveLearningMaterial(node.id)!)
  return { node, full, sources: exampleSources(full) }
})

export const chapters = outline.map(({ sourceId, title, goal, groups: topics }, index) => {
  const { node, full, sources } = materials.find(entry => entry.node.id === sourceId)!
  const number = index + 1
  const keys = new Set(topics.flatMap(([, ...ids]) => ids))
  const material = { ...full, title, sections: full.sections.filter(s => keys.has(s.title.split('　')[0])) }
  let position = 0
  const groups = topics.map(([name, ...keys]) => ({
    name,
    sections: keys.map(key => {
      const original = material.sections.find(section => section.title.startsWith(key + '　'))
      const lesson = lessons.find(l => l.id === (embedded.get(key) ?? key))
      if (!original && !lesson) throw new Error('Unknown section ' + key)
      const label = original ? original.title.slice(original.title.indexOf('　') + 1) : lesson!.title
      const title = number + '.' + (++position) + '　' + label
      const blocks = [...(original?.blocks ?? [])]
      if (lesson) {
        for (const content of [...(lesson.lead ?? []), lesson.explain]) blocks.push({ kind: 'paragraph', content })
      }
      const section = { ...original, title, sectionId: original?.sectionId ?? key, blocks }
      return { id: lesson?.id ?? key, key, title, section, lesson, topic: name }
    }),
  }))
  return { node, number, title, goal, material, sources, groups, sections: groups.flatMap(group => group.sections) }
})

export function check(lesson: Lesson, input: string) {
  const token = input.trim()
  if (!token) return { state: 'empty', hint: '□ に入れるコードを選んでください。' } as const
  if (token === lesson.edit.other?.[0]) return { state: 'mistake', hint: lesson.edit.other[1] } as const
  if (token === lesson.mistake[0]) return { state: 'mistake', hint: lesson.mistake[1] } as const
  const match = lesson.accept.find(answer => answer === token)
  if (!match) return { state: 'unknown', hint: 'この書き方は自動判定の対象外です。指定された部分だけを、見本と同じ表記で書いてください。' } as const
  return { state: 'correct', code: lesson.template.replace('□', match), hint: lesson.result } as const
}

export type PreviewSource = { html: string; css?: string; js?: string }

export function source(lesson: Lesson, solution?: string): PreviewSource {
  const html = solution ? lesson.practiceHtml ?? lesson.html : lesson.html
  if (lesson.css) return { html, css: solution ?? lesson.css }
  if (lesson.js) return { html, js: solution ?? lesson.js }
  return { html: solution ?? html }
}

// Only authored examples or a template completed with an approved token reach the frame.
export function preview(code: PreviewSource) {
  return createPracticePreviewDocument(code.html
    + (code.css ? '\n<style>' + code.css + '</style>' : '')
    + (code.js ? '\n<script>' + code.js + '</script>' : ''), Boolean(code.js))
}

export const pages = chapters.flatMap(chapter => {
  const { number, sections } = chapter
  const page = (id: string, title: string, reading?: typeof sections[number]) => ({ id, title, chapter, reading })
  return [
    ...sections.map(s => page(s.id, s.title, s)),
    page('quiz-' + number, '章末の確認テスト'),
    ...(tenPracticeKind(number) === 'none' ? [] : [page('practice-' + number, '実践課題')]),
    page('reflect-' + number, '振り返り'),
  ]
})

export function pageId(hash: string) {
  return pages.find(page => page.reading?.key === hash)?.id ?? hash
}

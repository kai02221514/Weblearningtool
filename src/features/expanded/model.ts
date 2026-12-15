import { EXPERIMENT_NODES } from '../../domain/experimentCurriculum'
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

// Positions in v13 stay stable for old bookmarks. The displayed numbers follow
// the integrated reading order, including exercises embedded in the same page.
type Topic = [name: string, first: string, ...rest: string[]]
const outline: [title: string, groups: Topic[]][] = [
  ['ページの構造と動き', [
    ['ページが表示されるまで', '1.1', '1.2'],
    ['三つの言語の役割', '1.3', '1.4', '1.5'],
  ]],
  ['HTMLで見出しと段落を書く', [
    ['文章の役割', '2.1', '2.2'],
    ['文書の骨組み', '2.3', '2.4'],
    ['タグの組み合わせ', '2.5', '2.6'],
  ]],
  ['用事を一覧にして分類する', [
    ['一覧の仕組み', '3.1', '3.2'],
    ['順序と項目の追加', '3.3', '3.4'],
    ['項目の分類と練習', 'class', '3.5'],
  ]],
  ['入力欄とボタンでフォームを作る', [
    ['ラベルと入力欄', '4.1', '4.2'],
    ['送信する値', '4.3'],
    ['送信前の確認', '4.4', '4.5'],
  ]],
  ['CSSで色・余白・配置を整える', [
    ['セレクタで項目を選ぶ', '5.1', '5.2'],
    ['色と余白の宣言を書く', '5.3'],
    ['ボックスモデル', 'space', 'width'],
    ['スタイルの確認と修正', '5.4', '5.5', '5.7'],
    ['Flexboxでボタンを並べる', 'flex', 'axes'],
    ['キーボードでの操作', '5.6'],
  ]],
  ['JavaScriptで入力を読み取り、条件に応じて表示する', [
    ['入力と表示のタイミング', '6.1', '6.2'],
    ['要素を探して文字を写す', '6.3', '6.4'],
    ['入力値と型', 'types', '6.5'],
    ['条件分岐と繰り返し', 'branch', 'repeat'],
    ['入力欄の変更', '6.6'],
  ]],
  ['イベントと関数で用事の状態を扱う', [
    ['入力・クリック・送信', '7.1', '7.2'],
    ['イベントと関数の登録', '7.3', '7.4'],
    ['関数の呼び出しと戻り値', 'function', '7.5'],
    ['オブジェクトと状態の更新', 'object', 'update'],
  ]],
  ['入力した用事を配列に保存して一覧を作る', [
    ['フォームから値を読む', '8.1', '8.2'],
    ['入力を調べて一覧に加える', '8.3', '8.4'],
    ['配列に用事を残す', 'array', 'push'],
    ['配列から画面を作る', 'each', 'render'],
    ['入力から表示まで', '8.5'],
  ]],
]

const embedded = new Map([
  ['2.2', 'tags'], ['3.3', 'list'], ['4.2', 'id'], ['4.4', 'form'], ['5.2', 'select'],
])

const readers = [introReading, introReading, introReading, formReading, cssReading, eventReading, eventReading, listReading]

export const chapters = EXPERIMENT_NODES.map((node, index) => {
  const [title, topics] = outline[index]
  const number = index + 1
  const base = resolveLearningMaterial(node.id)!
  const material = readers[index](base)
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
  return { node, number, title, material, groups, sections: groups.flatMap(group => group.sections) }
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

export function source(lesson: Lesson, solution?: string) {
  const html = solution ? lesson.practiceHtml ?? lesson.html : lesson.html
  if (lesson.css) return { html, css: solution ?? lesson.css }
  if (lesson.js) return { html, js: solution ?? lesson.js }
  return { html: solution ?? html }
}

// Only authored examples or a template completed with an approved token reach the frame.
export function preview(code: ReturnType<typeof source>) {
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
    ...(number === 1 ? [] : [page('practice-' + number, '実践課題')]),
    page('reflect-' + number, '振り返り'),
  ]
})

export function pageId(hash: string) {
  return pages.find(page => page.reading?.key === hash)?.id ?? hash
}

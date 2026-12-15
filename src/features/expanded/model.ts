import { EXPERIMENT_NODES } from '../../domain/experimentCurriculum'
import { resolveLearningMaterial } from '../material/pilotMaterials'
import { createPracticePreviewDocument } from '../practice/previewDocument'
import { markup } from './markup'
import { layout } from './layout'
import { language } from './language'
import { tasks } from './tasks'

export interface Lesson {
  id: string
  chapter: number
  title: string
  goals: string[]
  explain: string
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
// Group related tasks into independent stopping points, even in the longer chapters.
export const groups = [
  { name: '文章の構造', ids: ['tags'] },
  { name: '一覧と分類', ids: ['list', 'class'] },
  { name: '入力欄の設定', ids: ['form', 'id'] },
  { name: '対象を選ぶ', ids: ['select'] },
  { name: 'ボックスモデル', ids: ['space', 'width'] },
  { name: 'Flexbox', ids: ['flex', 'axes'] },
  { name: '値と条件', ids: ['types', 'branch'] },
  { name: '繰り返し', ids: ['repeat'] },
  { name: '関数の入出力', ids: ['function'] },
  { name: 'オブジェクト', ids: ['object', 'update'] },
  { name: '配列の基本', ids: ['array', 'push'] },
  { name: '配列と画面の連携', ids: ['each', 'render'] },
]

export const chapters = EXPERIMENT_NODES.map((node, index) => ({
  node,
  number: index + 1,
  material: resolveLearningMaterial(node.id)!,
  extra: lessons.filter(lesson => lesson.chapter === index + 1),
}))

export function check(lesson: Lesson, input: string) {
  const token = input.trim()
  if (!token) return { state: 'empty', hint: '□ に入れるコードを書いてください。' } as const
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
  const { number, material, extra } = chapter
  const page = (id: string, title: string) => ({ id, title, chapter })
  return [
    ...material.sections.map(section => page(section.title.split('　')[0], section.title)),
    ...extra.map((lesson, index) => page(lesson.id, number + '.' + (material.sections.length + index + 1) + '　' + lesson.title)),
    page('quiz-' + number, '基礎の確認テスト'),
    ...(number === 1 ? [] : [page('practice-' + number, '基礎の実践課題')]),
    page('reflect-' + number, '振り返り'),
  ]
})

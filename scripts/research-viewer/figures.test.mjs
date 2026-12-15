// @vitest-environment jsdom
import { Blob } from 'node:buffer'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { combine, loadSelection } from './dataset.mjs'
import { renderFigures, renderRouteExport } from './figures.mjs'
import { sampleFiles } from './sample.mjs'

const parent = document.body
const conditions = { 出力元: 'サンプル', 対象: '全体', 除外人数: '1人', 集計軸: '推薦理由' }
const groups = [{ label: '実践課題の誤り', direct: 2, yes: 1, no: 1 }]
const sample = async () => combine((await loadSelection(sampleFiles(true), true)).bundles).tables
const graph = () => parent.querySelector('svg')
const texts = svg => [...svg.querySelectorAll('text')].map(el => el.textContent)
function selectChart(title) {
  const select = parent.querySelector('select')
  select.value = title
  select.dispatchEvent(new Event('change'))
  return graph()
}

beforeEach(() => {
  vi.stubGlobal('Blob', Blob)
})

afterEach(() => {
  parent.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function downloads() {
  const files = []
  const objectUrl = vi.fn(() => 'blob:preview')
  const revoke = vi.fn()
  vi.stubGlobal('URL', { createObjectURL: objectUrl, revokeObjectURL: revoke })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { files.push(this.download) })
  vi.useFakeTimers()
  return { files, objectUrl, revoke }
}

it('推薦欄と一覧の二択を別の履修件数で示し、条件を付けたSVGを単独で開ける', async () => {
  const { files, objectUrl, revoke } = downloads()
  renderFigures(parent, await sample(), conditions, groups)
  expect(texts(graph())).toEqual(expect.arrayContaining(['集計対象 3人', '推薦欄', '一覧「はい」', '一覧「いいえ」']))
  expect(texts(graph()).slice(-3)).toEqual(['2', '1', '1'])
  parent.querySelectorAll('button')[1].click()
  expect(files).toEqual(['推薦の選択経路別件数.svg'])
  const svg = await objectUrl.mock.calls[0][0].text()
  expect(svg).toContain('除外人数 1人')
  expect(svg).toContain('集計軸 推薦理由')
  expect(svg).toContain('複数の理由')
  expect(svg).not.toMatch(/DEMO-|ヒントを見て|foreignObject|<image|<script/)
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(doc.documentElement.namespaceURI).toBe('http://www.w3.org/2000/svg')
  expect(texts(doc)).toEqual(texts(graph()))
  vi.runAllTimers()
  expect(revoke).toHaveBeenCalledWith('blob:preview')
})

it('同じ設問IDでも版を分け、尺度と支援の由来、未提出と対象外を区別する', async () => {
  const t = await sample()
  const first = t.answers.find(r => r.question_id === 'initial_recommendation_fit')
  Object.assign(first, { state: 'not_applicable', score: '' })
  renderFigures(parent, t, conditions, groups)
  const old = selectChart('アンケート回答の分布　follow-up/2').textContent
  expect(old).toContain('数値回答 0人　未提出 1人')
  expect(old).toContain('3 ちょうどよかった')
  expect(old).not.toContain('どちらともいえない')
  expect(old).not.toContain('由来別に集計')
  const current = selectChart('アンケート回答の分布　follow-up/5').textContent
  expect(current).toContain('3 どちらともいえない')
  expect(current).toContain('対象外 1人')
  expect(current).toContain('【教材由来】')
  expect(current).toContain('【自発】')
  expect(current).toContain('4点 1人')
  expect(current).not.toMatch(/未提出 1人|集計軸|DEMO-|ヒントを見て/)
})

it('同じ支援設問でも新票は利用全体、旧票は由来別の図を作る', async () => {
  const t = await sample()
  const ticket = { participant_id: 'DEMO-03', survey_id: 'S3', survey_version: 'follow-up/6' }
  t.surveys.push({ ...ticket, submitted: 'true' })
  const q = t.questions.find(r => r.question_id === 'error_explanation')
  t.questions.push({ ...q, survey_version: ticket.survey_version, question_text: 'アプリ全体の説明', position: '15' })
  t.answers.push({ ...ticket, question_id: q.question_id, state: 'answered', score: '5' })
  renderFigures(parent, t, conditions, groups)
  const current = selectChart('アンケート回答の分布　follow-up/6').textContent
  expect(current).toMatch(/15\s+アプリ全体の説明/)
  expect(current).toContain('5点 1人')
  expect(current).not.toMatch(/自発|教材由来|4点 1人/)
  const old = selectChart('アンケート回答の分布　follow-up/5').textContent
  expect(old).toContain('【教材由来】')
  expect(old).not.toContain('アプリ全体の説明')
})

it('一覧の自己申告を収集しなかった旧版は件数を表示しない', async () => {
  renderFigures(parent, await sample(), conditions, [{ label: '初回診断', direct: 1, listRecorded: false, yes: 0, no: 0 }])
  const chart = graph().textContent
  expect(chart).toContain('本人申告の記録がありません')
  expect(chart).not.toMatch(/一覧「はい」|一覧「いいえ」/)
})

it('再訪と複数セッションは参加者単位で合算し、記録なしを0秒で補わない', () => {
  const participants = ['a', 'b', 'c'].map(participant_id => ({ participant_id }))
  const record = (id, seconds) => ({ participant_id: id, node_id: 'html-900', seconds })
  const activity = [record('a', '0.1'), record('a', '0.2'), record('b', '0')]
  renderFigures(parent, { participants, activity, visits: [{ node_id: 'html-910' }] }, conditions, [])
  expect(texts(graph())).toEqual(expect.arrayContaining([
    '第1章 三言語の役割', '2人', '0.15', '0〜0.3', '第2章 文章の構成', '計測記録なし',
  ]))
  expect(graph().querySelectorAll('circle')).toHaveLength(2)
})

it('参加者を絞ったルート図は推薦理由と再訪を示し、直接選択と本人申告のはいだけを線で結ぶ', async () => {
  const t = await sample()
  const { objectUrl } = downloads()
  t.visits.push({ ...t.visits[1], visit_sequence: '5', recommendation_influence: 'no' })
  renderRouteExport(parent, t, 'DEMO-01', { 対象: '個人' })
  expect(graph()).toBeNull()
  parent.querySelectorAll('button')[1].click()
  const svg = await objectUrl.mock.calls[0][0].text()
  expect(svg).not.toMatch(/DEMO-|ヒントを見て/)
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(doc.querySelectorAll('path')).toHaveLength(3)
  expect(doc.querySelectorAll('path[stroke-dasharray]')).toHaveLength(1)
  for (const label of ['初回診断', '前提待ち', '2位', '初回', '再訪', '未完了', '本人申告「いいえ」', 'エラー支援']) {
    expect(doc.documentElement.textContent).toContain(label)
  }
})

it('旧版で履修順が不明なときは順序や初回を推定しない', async () => {
  const t = await sample()
  const { objectUrl } = downloads()
  delete t.visits[0].visit_sequence
  renderRouteExport(parent, t, 'DEMO-01', {})
  parent.querySelectorAll('button')[1].click()
  const svg = await objectUrl.mock.calls[0][0].text()
  expect(svg).toContain('履修順を確認できません')
  expect(svg).not.toMatch(/<path|再訪|履修 1/)
})

it('PNGは外部画像を読み込まず、表示と同じ文字を描画して保存する', async () => {
  const { files, objectUrl } = downloads()
  const context = { fillRect: vi.fn(), fillText: vi.fn(), scale: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(new Blob([], { type })))
  renderFigures(parent, await sample(), conditions, groups)
  await parent.querySelector('button').onclick()
  expect(context.scale).toHaveBeenCalledWith(2, 2)
  expect(context.fillText.mock.calls.map(([value]) => String(value))).toEqual(texts(graph()))
  expect(files).toEqual(['推薦の選択経路別件数.png'])
  expect(objectUrl.mock.calls[0][0].type).toBe('image/png')
})

it('描画できるデータがないときは保存操作を出さない', () => {
  renderFigures(parent, { participants: [], activity: [] }, {}, [])
  expect(parent.querySelector('button')).toBeNull()
  expect(parent.textContent).toContain('記録がありません')
})

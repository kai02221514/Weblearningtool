// @vitest-environment jsdom
import { Blob } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sampleFiles } from './sample.mjs'
import { showInspection } from './analysis-ui.mjs'

const el = id => document.getElementById(id)
const text = id => el(id).textContent
const button = (id, title) => [...el(id).querySelectorAll('button')].find(b => b.textContent.includes(title))
const change = (input, value) => {
  input.value = value
  input.dispatchEvent(new Event('change'))
}
const view = id => change(el('kind'), id)
const upload = async files => {
  const input = el('folder')
  Object.defineProperty(input, 'files', { value: files, configurable: true })
  await input.onchange()
  await vi.waitFor(() => expect(text('status')).toContain('CSV'))
  expect(el('failure').hidden).toBe(true)
}

beforeEach(async () => {
  vi.resetModules()
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('Blob', Blob)
  document.body.innerHTML = readFileSync('scripts/research-viewer/index.html', 'utf8')
  await import('./app.mjs')
  el('sample').click()
  await vi.waitFor(() => expect(el('results').hidden).toBe(false))
})
afterEach(() => {
  el('clear').click()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('10章版の通常の教材版の組み合わせと、要確認の教材版・評価票版を区別する', () => {
  const visits = [
    { node_id: 'html-910', material_version: 'experiment-lessons/ten-v1' },
    { node_id: 'css-912', material_version: 'experiment-lessons/ten-v2' },
    { node_id: 'js-940', material_version: 'experiment-lessons/ten-v2' },
  ]
  const surveys = ['follow-up/6', 'follow-up/5'].map(survey_version => ({ survey_version }))
  const warnings = () => {
    const parent = document.createElement('div')
    showInspection(parent, { totals: [] }, { visits, surveys, diagnoses: [], events: [], activity: [], reflections: [] })
    return [...parent.querySelectorAll('.check-warning')].map(p => p.textContent).join('')
  }
  expect(warnings()).toContain('follow-up/5、follow-up/6')
  surveys.pop()
  expect(warnings()).toBe('')
  visits[1].material_version = 'experiment-lessons/ten-v1'
  expect(warnings()).toContain('複数の教材版')
})

it('集計から該当する参加者の提示と順位を開き、元の対象者と明細に戻る', () => {
  view('selection')
  expect(text('analysis-tools')).toContain('前提待ち 1件')
  button('table', '次の単元の前提').click()
  expect(text('selection-detail')).toContain('一覧「はい」')
  button('selection-detail', '提示 2・1位').click()
  expect(el('participant').value).toBe('DEMO-01')
  expect(el('route-map').querySelector('details[open]').dataset.displayId).toBe('D2')
  expect(text('route-map')).toContain('理由変更')
  expect(text('analysis-tools')).toContain('SVGで保存')
  button('analysis-tools', '明細に戻る').click()
  expect(el('participant').value).toBe('')
  expect(text('selection-detail')).toContain('次の単元の前提')
  button('analysis-tools', '順位').click()
  expect(text('selection-detail')).toBe('')
  expect(el('table').querySelectorAll('tbody tr')).toHaveLength(2)
  view('figures')
  expect(el('analysis-tools').querySelector('svg').textContent).toContain('集計軸 順位')
  const chart = el('analysis-tools').querySelector('select')
  change(chart, '単元別の学習時間')
  expect(el('analysis-tools').querySelector('.dimensions').hidden).toBe(true)
  expect(el('analysis-tools').querySelector('svg').textContent).toContain('中央値')
})

it('参加者別の各記録が選択に追従し、消去後は残らない', () => {
  view('profile')
  button('table', 'DEMO-01').click()
  expect(el('download').hidden).toBe(true)
  expect(text('analysis-tools')).toContain('推薦が選択理由（本人申告）')
  const history = el('analysis-tools').querySelector('table[aria-label="初回と再訪の明細"]').textContent
  expect(history).not.toContain('recommendation')
  expect(history).toContain('色と余白初回推薦')
  for (const label of ['初回診断', '提示された候補', '確認テスト', '検出後に修正', 'アンケート回答', 'アンケートの参照先']) {
    expect(text('analysis-tools')).toContain(label)
  }
  change(el('participant'), 'DEMO-02')
  expect(text('analysis-tools')).not.toMatch(/DEMO-01|検出後に修正/)
  expect(text('analysis-tools')).toContain('未提出')
  el('clear').click()
  expect(text('results')).not.toContain('DEMO-')
})

it('同じ通常出力に追加CSVを読み込んでも検証用参加者を除外し、画面・図表・ZIPで一致する', async () => {
  const files = sampleFiles(true)
  await upload(files.filter(f => f.webkitRelativePath.startsWith('export/')))
  el('exclude-list').querySelector('input').click()
  await upload(files.filter(f => f.webkitRelativePath.startsWith('export-metrics/')))
  expect(el('exclude-list').querySelector('input').checked).toBe(true)
  expect(text('participant')).not.toContain('DEMO-01')
  view('inspection')
  expect(text('analysis-tools')).toContain('対象2人')
  expect(text('table')).not.toContain('DEMO-01')
  view('figures')
  expect(text('analysis-tools')).toContain('集計対象 2人')
  el('reset').click()
  expect(text('excluded-count')).toBe('1人')
  view('archive')
  const select = el('analysis-tools').querySelector('select')
  change(select, 'candidates')
  expect(text('table')).toContain('DEMO-02')
  expect(text('table')).not.toContain('DEMO-01')
  const url = vi.fn(() => 'blob:test')
  vi.stubGlobal('URL', { createObjectURL: url, revokeObjectURL: vi.fn() })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  vi.useFakeTimers()
  try {
    button('analysis-tools', 'ZIP').click()
    const archive = url.mock.calls[0][0]
    expect(archive.type).toBe('application/zip')
    const content = await archive.text()
    expect(content).toContain('DEMO-02')
    expect(content).not.toContain('DEMO-01')
    expect(content).toContain('除外人数')
    vi.runAllTimers()
  } finally {
    vi.useRealTimers()
  }
  el('include-all').click()
  expect(text('participant')).toContain('全参加者（3人）')
})

it('全員を除外した場合の空表示と対象復元、通常出力なしの表示を扱う', async () => {
  for (const input of el('exclude-list').querySelectorAll('input')) input.click()
  view('archive')
  expect(button('analysis-tools', 'ZIP').disabled).toBe(true)
  view('figures')
  expect(text('analysis-tools')).toContain('図にできる記録がありません')
  el('include-all').click()
  expect(text('analysis-tools')).toContain('集計対象 3人')
  await upload(sampleFiles().filter(f => f.webkitRelativePath.startsWith('export-metrics/')))
  view('inspection')
  expect(text('note')).toContain('未読込')
  view('figures')
  expect(text('analysis-tools')).toContain('単元別の学習時間')
  expect(text('analysis-tools')).not.toContain('推薦理由')
})

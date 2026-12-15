// @vitest-environment jsdom
import { Blob } from 'node:buffer'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { renderRouteMap } from './route-map.mjs'

const disconnect = vi.fn()
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect = disconnect
  })
})
afterEach(() => {
  document.body.replaceChildren()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const person = { participant_id: 'A' }
const display = { ...person, display_id: 'd', display_sequence: '1' }
const choice = { ...display, node_id: 'css-811', position: '2', startable: 'true' }
const visit = { ...choice, entry: 'recommendation', visit_sequence: '1', completed: 'true' }

it('表示順と履修順を分け、同じ人・表示・開始可能単元からの複数回の開始だけを結ぶ', () => {
  const other = { ...choice, participant_id: 'B', node_id: 'private' }
  const rows = {
    displays: [{ ...display, display_id: 'next', display_sequence: '2' }, other, display],
    candidates: [choice, other, { ...choice, node_id: 'js-810', position: '1', startable: 'false' }],
    visits: [{ ...visit, visit_sequence: '3' }, { ...visit, participant_id: 'B' },
      { ...visit, visit_sequence: '2' }, { ...visit, entry: 'list', display_id: '' },
      { ...visit, visit_sequence: '4', node_id: 'js-810' }],
  }
  const root = document.body
  renderRouteMap(root, rows, 'A')
  expect(root.textContent).not.toContain('private')
  expect(root.querySelector('.route-option').textContent).toContain('前提待ち')
  expect(root.querySelector('.route-chosen').textContent).toContain('2位')
  expect(root.querySelector('.route-offered li:last-child').textContent).toContain('候補なし')
  expect(root.querySelectorAll('path')).toHaveLength(2)
  const steps = [...root.querySelectorAll('.route-actual li')].map(item => item.textContent)
  expect(steps[0]).toContain('単元一覧から')
  expect(steps[1]).toContain('再訪')
  expect(steps[2]).toContain('提示 1 の2位から')
  expect(steps[3]).toContain('照合不可')
})

it('一覧からの自己申告は提示と順位を示し、「はい」だけを推薦欄と異なる線で結ぶ', () => {
  const list = { ...visit, entry: 'list', display_id: '', list_display_id: 'd' }
  const root = document.body
  renderRouteMap(root, {
    displays: [display], candidates: [choice],
    visits: [visit, { ...list, visit_sequence: '2', recommendation_influence: 'yes' },
      { ...list, visit_sequence: '3', recommendation_influence: 'no' },
      { ...list, visit_sequence: '4', list_display_id: '', recommendation_influence: '' }],
  }, 'A')
  const steps = [...root.querySelectorAll('.route-actual li')].map(item => item.textContent)
  expect(steps[0]).not.toContain('本人申告')
  for (const step of steps.slice(1, 3)) expect(step).toContain('単元一覧から（提示 1 の2位）')
  expect(steps[1]).toContain('本人申告）　はい')
  expect(steps[2]).toContain('本人申告）　いいえ')
  expect(steps[3]).not.toContain('本人申告')
  expect(root.querySelectorAll('path')).toHaveLength(2)
  expect(root.querySelectorAll('path.route-reported')).toHaveLength(1)
})

it('順序のない旧版と連番の欠落で開始順を推定せず、記録なしと区別する', () => {
  const root = document.body
  renderRouteMap(root, { displays: [{ ...display, display_sequence: undefined }], candidates: [choice],
    visits: [{ ...visit, visit_sequence: '2' }] }, 'A')
  expect(root.textContent.match(/順序を確認できません/g)).toHaveLength(2)
  expect(root.querySelector('li, svg')).toBeNull()
  root.replaceChildren()
  renderRouteMap(root, { displays: [], candidates: [], visits: [] }, 'A')
  expect(root.textContent.match(/記録なし/g)).toHaveLength(2)
})

it('直前の提示と同じ単元の順位と理由を比較し、候補の詳細に該当する履修だけを示す', () => {
  const before = { ...choice, reason_codes: '["NEXT_UNLOCKED"]', startable: 'false' }
  const after = { ...choice, display_id: 'e', position: '1', reason_codes: '["PREREQUISITE","REVIEW"]' }
  const reappearing = { ...choice, node_id: 'js-910', reason_codes: '["<b>new</b>"]' }
  const root = document.body
  renderRouteMap(root, {
    displays: [display, { ...display, display_id: 'e', display_sequence: '2' },
      { ...display, display_id: 'f', display_sequence: '3' }],
    candidates: [before, after, { ...reappearing, position: '3' }, { ...reappearing, display_id: 'f' },
      { ...after, display_id: 'f', reason_codes: '["REVIEW","PREREQUISITE"]' }],
    visits: [{ ...visit, display_id: 'e' }, { ...visit, visit_sequence: '2', entry: 'list',
      display_id: '', list_display_id: 'e', recommendation_influence: 'no' }],
  }, 'A')
  const row = (id, unit = 'css-811') => root.querySelector(`.route-option[data-display-id="${id}"][data-node-id="${unit}"]`)
  const item = row('e')
  expect(item.querySelector('.route-reasons').textContent).toContain('次の単元の前提')
  expect(item.querySelector('.route-change').textContent).toBe('2位 → 1位・理由変更・開始可能に変更')
  expect(item.open).toBe(false)
  item.querySelector('summary').click()
  expect(item.open).toBe(true)
  const details = item.querySelector('dl').textContent
  expect(details).toContain('2位　教材の学習順')
  expect(details).toContain('履修 1　推薦欄から')
  expect(details).toContain('履修 2　単元一覧から・本人申告「いいえ」')
  expect(row('f').querySelector('.route-change')).toBeNull()
  expect(row('f').textContent).toContain('紐付けなし')
  expect(row('f', 'js-910').textContent).toContain('前回は候補外')
  expect(root.querySelector('b')).toBeNull()
  expect(root.querySelectorAll('path')).toHaveLength(1)
})

it('テストの順序・実践判定と修正・複数セッションの時間を本人の当該履修に限定する', () => {
  const first = { ...visit, visit_id: 'v1' }
  const again = { ...visit, visit_id: 'v2', visit_sequence: '2' }
  const other = { ...first, participant_id: 'B' }
  const root = document.body
  renderRouteMap(root, {
    displays: [display], candidates: [choice], visits: [first, again, other],
    visit_stages: [{ ...first, stage: 'practice' }],
    events: [
      { ...first, kind: 'quiz', event_sequence: '2', passed: 'true', score: '3', max_score: '3' },
      { ...first, kind: 'quiz', event_sequence: '1', passed: 'false', score: '0', max_score: '3' },
      { ...first, kind: 'practice', event_sequence: '3', checks: '{"rule":"detected"}' },
      { ...first, kind: 'practice', event_sequence: '4', checks: '{"rule":"corrected"}' },
      { ...other, kind: 'practice', event_sequence: '1', checks: '{"private":"detected"}' },
    ],
    activity: [{ ...first, seconds: '61.2' }, { ...first, seconds: '5' }, { ...other, seconds: '101' }],
  }, 'A')
  const [one, two] = root.querySelectorAll('.route-outcome')
  one.querySelector('summary').click()
  expect(one.open).toBe(true)
  expect(one.textContent).toContain('0/3 不合格 → 3/3 合格')
  expect(one.textContent).toContain('実践判定 2回')
  expect(one.textContent).toContain('rule　条件達成')
  expect(one.textContent).toContain('66.2秒')
  expect(one.textContent).not.toContain('private')
  expect(two.textContent).not.toContain('合格')
  expect(two.textContent).toContain('計測 記録なし')
  expect(two.textContent).not.toContain('0秒')
})

it('追加記録の未読込と計測済みの0秒を区別する', () => {
  const v = { ...visit, visit_id: 'v' }
  const rows = { displays: [], candidates: [], visits: [v] }
  renderRouteMap(document.body, rows, 'A')
  expect(document.body.textContent).toContain('計測 未読込')
  document.body.replaceChildren()
  renderRouteMap(document.body, { ...rows, activity: [{ ...v, seconds: '0' }] }, 'A')
  expect(document.body.textContent).toContain('計測 0秒')
  expect(document.body.textContent).toContain('テスト 未読込')
})

it('サンプルを一覧から開き、参加者の変更・消去で前の図と描画監視を破棄する', async () => {
  vi.stubGlobal('Blob', Blob)
  document.body.innerHTML = readFileSync('scripts/research-viewer/index.html', 'utf8')
  await import('./app.mjs')
  const el = id => document.getElementById(id)
  el('sample').click()
  await vi.waitFor(() => expect(el('results').hidden).toBe(false))
  el('table').querySelector('.id-link').click()
  expect(el('kind').value).toBe('route-map')
  const map = el('route-map')
  expect(map.querySelectorAll('path')).toHaveLength(3)
  expect(map.querySelectorAll('path.route-reported')).toHaveLength(1)
  expect(map.textContent).toContain('単元一覧から（提示 2 の1位）')
  expect(el('note').textContent).toContain('破線')
  expect(map.textContent).toContain('エラー支援から')
  expect(map.textContent).toContain('未完了')
  expect(map.textContent).toContain('提示 3 の2位から')
  const select = id => {
    el('participant').value = id
    el('participant').dispatchEvent(new Event('change'))
  }
  select('DEMO-02')
  expect(disconnect).toHaveBeenCalledOnce()
  expect(map.textContent).not.toContain('DEMO-01')
  expect(map.textContent).toContain('本人申告）　いいえ')
  expect(map.querySelector('svg')).toBeNull()
  select('DEMO-01')
  el('clear').click()
  expect(map.childElementCount).toBe(0)
  expect(disconnect).toHaveBeenCalledTimes(2)
})

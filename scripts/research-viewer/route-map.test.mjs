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

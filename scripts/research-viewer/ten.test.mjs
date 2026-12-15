import { expect, it } from 'vitest'
import { comparison } from './comparison.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { sampleFiles } from './sample.mjs'
import { reports, units } from './reports.mjs'
import { TEN_NODE_IDS } from '../../src/domain/tenCurriculum'

it('10章の完了を独立して数え、再訪と選択式の記録対象外を区別する', async () => {
  const t = combine((await loadSelection(sampleFiles(true), true)).bundles).tables
  const who = t.participants[0].participant_id
  const edition = 'experiment-lessons/ten-v1'
  t.visits = [...TEN_NODE_IDS, 'css-912', 'js-940'].map((node_id, i) => ({
    node_id, visit_id: 'V' + (i+1), participant_id: who, visit_sequence: String(i+1),
    entry: 'list', material_version: edition, completed: 'true',
  }))
  t.visit_stages = []
  t.events = []
  t.activity = []
  expect(comparison(t).people[0]).toMatchObject({
    教材版: edition, 初回開始順: TEN_NODE_IDS.join(' → '), 再訪数: 2, 完了単元数: 10,
  })
  const rows = reports(t).find(table => table.id === 'units').rows
  expect(rows.filter(r => r.includes('選択式・判定収集なし'))).toHaveLength(2)
  expect(rows.filter(r => r.includes('実践なし')).map(row => row[1])).toEqual(['html-900 第1章 三言語の役割'])
  t.visit_stages = [{ participant_id: who, visit_id: 'V1', stage: 'practice' }]
  const historical = reports(t).find(table => table.id === 'units').rows
  expect(historical.filter(r => r.includes('選択式・判定収集なし'))).toHaveLength(3)
  for (const visit of t.visits) {
    if (visit.node_id === 'css-912' || visit.visit_id === 'V12') visit.material_version = 'experiment-lessons/ten-v2'
  }
  const updated = reports(t).find(table => table.id === 'units').rows
  expect(updated.find(row => row[1].startsWith('css-912'))).toContain('コード編集・判定収集なし')
  expect(updated.find(row => row[1].startsWith('js-940'))).toContain('選択式・コード編集・判定収集なし')
  for (const [i, id] of TEN_NODE_IDS.entries()) expect(units.get(id)).toContain('第' + (i + 1) + '章')
})

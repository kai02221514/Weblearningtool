import { expect, it } from 'vitest'
import { comparison } from './comparison.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { sampleFiles } from './sample.mjs'

const demo = async () => combine((await loadSelection(sampleFiles(), true)).bundles).tables

it('参加者単位で未発行、未提出、版にない設問、欠測を分け、原文を含めない', async () => {
  const t = await demo()
  t.participants.push({ participant_id: 'empty' })
  t.reflections = [{ participant_id: 'DEMO-01', note: 'PRIVATE' }]
  const rows = comparison(t)
  expect(rows.people).toHaveLength(4)
  expect(rows.people[0]).toMatchObject({ 初回開始順: 'css-811 → html-880 → js-810', 単一候補表示: 1,
    '開始位置・状態': '版に設問なし', 開始単元の一致: '一致', 参照単元: 'css-811' })
  expect(rows.people[1].状況).toBe('未提出')
  expect(rows.people[3]).toMatchObject({ 状況: '未発行', 開始: 'なし', 履修回数: 0 })
  expect(JSON.stringify(rows)).not.toContain('PRIVATE')
  delete t.events
  delete t.reflections
  delete t.visits[0].visit_sequence
  expect(comparison(t).people[0]).toMatchObject({ 初回開始順: '照合不可', 同一履修内修正: '未読込', 本文あり: '未読込' })
})

it('開始可能な順位、同一表示の複数回開始、一覧と別人の履修を区別する', async () => {
  const t = await demo()
  const v = t.visits[0]
  t.candidates.push({ ...t.candidates[0], node_id: 'html-880', position: '2' })
  t.displays.push({ ...t.displays[0], display_id: 'unused', display_sequence: '2' })
  t.candidates.push(...t.candidates.map(c => ({ ...c, display_id: 'unused' })))
  Object.assign(t.visits[3], { visit_id: v.visit_id, display_id: v.display_id, entry: 'recommendation' })
  Object.assign(t.visits[1], { display_id: v.display_id, entry: 'recommendation' })
  v.entry = 'list'
  expect(comparison(t).people[0]).toMatchObject({ 複数候補表示: 2, うち推薦経由開始あり: 1,
    うち最上位: 0, 初回入口: 'list', 開始単元の一致: '一致' })
  v.entry = 'recommendation'
  expect(comparison(t).people[0]).toMatchObject({ うち推薦経由開始あり: 1, うち複数順位: 1, うち最上位: 0 })
})

it('再訪・希望・修正は実際の次の履修で照合し、別履修の得点を転記しない', async () => {
  const t = await demo()
  const v = t.visits[0]
  t.visits[1].node_id = v.node_id
  t.visits[1].entry = 'support'
  t.events = [
    { ...v, event_sequence: '1', kind: 'practice', checks: '{"e":"detected"}' },
    { ...v, event_sequence: '2', kind: 'quiz', score: '0' },
    { ...v, event_sequence: '3', kind: 'preference', action: 'select', target: v.node_id },
    { ...t.visits[1], event_sequence: '4', kind: 'practice', checks: '{"e":"corrected"}' },
    { ...t.visits[2], event_sequence: '5', kind: 'preference', action: 'select', target: v.node_id },
  ]
  const { people, history } = comparison(t)
  expect(people[0]).toMatchObject({ 同一履修内修正: '0/1', 直後の支援先: '1/1', 重複: 0, 希望一致: '1/1', 再訪数: 1 })
  expect(history[0].初回得点).toBe('0')
  expect(history[1].初回得点).toBe('記録なし')
})

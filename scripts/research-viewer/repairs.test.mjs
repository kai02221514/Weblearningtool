import { expect, it } from 'vitest'
import { repairSummary } from './summary.mjs'
import { reports, toCsv } from './reports.mjs'

const source = { participant_id: 'a', node_id: 'css-811', visit_id: 'v1', entry: 'recommendation', visit_sequence: '1' }
const review = { ...source, entry: 'support', visit_id: 'v2', visit_sequence: '2' }
const attempt = (v, seq, checks) => ({ ...v, kind: 'practice', event_sequence: String(seq), checks: JSON.stringify(checks) })
const detected = attempt(source, 1, { css: 'detected' })
const fixed = attempt(review, 2, { css: 'corrected' })
const tables = { participants: [{participant_id: 'a'}], visits: [source, review] }
const report = data => reports(data).find(r => r.id === 'repairs')

it('監査と同じ5件の検出。主集計4件と支援先1件を合算しない', () => {
  const visits = [source, review]
  const events = [detected, fixed]
  for (let i = 3; i <= 6; i++) {
    const v = { ...source, visit_id: 'v' + i, visit_sequence: String(i) }
    visits.push(v)
    events.push(attempt(v, i * 2, { x: 'detected' }), attempt(v, i * 2 + 1, { x: 'corrected' }))
  }
  const result = report({ ...tables, visits: visits.reverse(), events: events.reverse() })
  expect(result.note).toContain('同じ履修内で修正 4/5件')
  expect(result.note).toContain('支援先で条件達成 1/1件')
  expect(result.rows).toHaveLength(5)
  expect(toCsv(result)).toContain('"後続判定なし","条件達成","","v1","1","v2","2"')
})
it('初回成功を除き、再検出・再判定は一組。主集計との重複を表示', () => {
  const r = repairSummary([source, review], [attempt(source, 1, { x: 'corrected' }), detected,
    attempt(source, 2, { css: 'detected' }), attempt(source, 3, { css: 'corrected' }),
    attempt(source, 4, { css: 'corrected' }), attempt(review, 5, { css: 'corrected' })])
  expect(r.main).toMatchObject({ total: 1, met: 1 })
  expect(r.support.met).toBe(1)
  expect(r.overlaps).toBe(1)
})
it.each([{ node_id: 'js-810' }, { entry: 'list' }, { entry: 'recommendation' }])('直後が対象外なら飛び越さない %s', diff => {
  const v = { ...review, visit_id: 'v3', visit_sequence: '3' }
  const r = repairSummary([source, { ...review, ...diff }, v], [detected, attempt(v, 3, { css: 'corrected' })])
  expect(r.details[0].support).toBe('対象外')
})
it('他人・別コードと結合しない。後続なし、判定不能、再検出を分離', () => {
  const r = repairSummary(tables.visits, [attempt(source, 1, { css: 'detected', b: 'detected', c: 'detected' }),
    attempt({ ...review, participant_id: 'b' }, 2, { css: 'corrected' }),
    attempt(review, 3, { wrong: 'corrected', b: 'indeterminate', c: 'detected' })])
  expect(r.support).toEqual({ met: 0, missing: 1, repeated: 1, unknown: 1, total: 3 })
})
it('欠落と対象なしを区別し、旧版や片方の出力では補足を算出しない', () => {
  expect(report(tables).note).toContain('照合不可')
  expect(report({ ...tables, events: [] }).note).toContain('対象なし')
  for (const visits of [undefined, [source, { ...review, visit_sequence: undefined }],
    [source, { ...review, visit_sequence: '3' }], [source, source]]) {
    expect(report({ ...tables, visits, events: [detected, fixed] }).note).toContain('照合不可')
  }
})

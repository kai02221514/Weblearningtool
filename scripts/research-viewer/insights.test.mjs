import { describe, expect, it } from 'vitest'
import { combine, loadSelection } from './dataset.mjs'
import { inspectionReport, selectionReport } from './insights.mjs'
import { scope } from './reports.mjs'
import { sampleFiles } from './sample.mjs'

async function sample(route = true) {
  const { bundles } = await loadSelection(sampleFiles(route), true)
  return combine(bundles).tables
}

function record(report, name) {
  const row = report.rows.find(r => r[0] === name)
  expect(row).toHaveLength(report.fields.length)
  return Object.fromEntries(report.fields.map((field, i) => [field, row[i]]))
}

describe('推薦と選択の集計', () => {
  it('開始できる候補だけを集計し、表示数、候補数、実人数、履修数を区別する', async () => {
    const t = await sample()
    const rank = selectionReport(t, 'rank')
    expect(rank).toMatchObject({ displays: 4, available: 6, waiting: 1, linked: 4, unmatched: 2 })
    expect(rank.rows).toEqual([
      ['1位', 2, 4, 1, 1, 1, 1],
      ['2位', 1, 2, 1, 0, 0, 1],
    ])
    const available = selectionReport(t, 'available')
    expect(available.rows).toEqual([
      ['開始可能1件・提示1位', 2, 2, 0, 1, 1, 0],
      ['開始可能2件・提示1位', 1, 2, 1, 0, 0, 1],
      ['開始可能2件・提示2位', 1, 2, 1, 0, 0, 1],
    ])
    const unit = selectionReport(t, 'unit')
    expect(record(unit, '色と余白')).toMatchObject({ 実人数: 2, 候補数: 2, 推薦欄から: 1, '一覧「いいえ」': 1 })
    expect(record(unit, '入力の表示')).toMatchObject({ 候補数: 1, 推薦欄から: 1, 対応なし: 0 })
  })

  it('前提待ちの2候補を除いても提示された3位のまま集計する', async () => {
    const t = await sample()
    const candidates = t.candidates.filter(c => c.display_id === 'D1')
    for (const c of candidates) c.startable = String(c.position === '3')
    const result = selectionReport({ displays: [t.displays[0]], candidates, visits: [] }, 'available')
    expect(record(result, '開始可能1件・提示3位')).toMatchObject({ 実人数: 1, 候補数: 1, 対応なし: 1 })
  })

  it('複数理由を各分類に1回ずつ含め、対応する明細と重複のない総数を残す', async () => {
    const t = await sample()
    const form = t.candidates.find(c => c.display_id === 'D2')
    form.reason_codes = '["PREREQUISITE","NEXT_UNLOCKED","PREREQUISITE"]'
    const report = selectionReport(t, 'reason')
    expect(report.linked).toBe(4)
    expect(record(report, '次の単元の前提')).toMatchObject({ 候補数: 1, '一覧「はい」': 1 })
    expect(record(report, '教材の学習順')).toMatchObject({ 候補数: 3, '一覧「はい」': 1, 対応なし: 2 })
    for (const reason of ['次の単元の前提', '教材の学習順']) {
      const { members } = report.groups.find(g => g.label === reason)
      expect(members.find(m => m.display_id === 'D2')).toMatchObject({
        participant_id: 'DEMO-01', node_id: 'html-880', sequence: '2', position: '1',
        visits: [{ visit_id: 'V2', entry: 'list', recommendation_influence: 'yes' }],
      })
    }
  })

  it('同一候補の複数履修を区別し、別参加者が同じ提示ID・履修IDを持っても取り違えない', async () => {
    const t = await sample()
    const other = t.visits.find(v => v.participant_id === 'DEMO-02')
    other.visit_id = 'V1'
    other.list_display_id = 'D1'
    t.displays.at(-1).display_id = t.candidates.at(-1).display_id = 'D1'
    t.visits.push({ ...t.visits[0], visit_id: 'V7', visit_sequence: '5', entry: 'list', display_id: '',
      list_display_id: 'D1', recommendation_influence: 'yes' })
    const report = selectionReport(t, 'unit')
    expect(report.linked).toBe(5)
    const css = report.groups.find(g => g.label === '色と余白')
    expect(css).toMatchObject({ direct: 1, yes: 1, no: 1, unlinked: 0 })
    expect(css.members.map(m => [m.participant_id, m.visits.map(v => v.entry)])).toEqual([
      ['DEMO-01', ['recommendation', 'list']], ['DEMO-02', ['list']],
    ])
    expect(record(selectionReport(t, 'available'), '開始可能1件・提示1位')).toMatchObject({ '一覧「いいえ」': 1 })
  })

  it('元の履修順を変更せず、紐付かない支援・一覧の後は再訪、欠番のある人だけは順序不明とする', async () => {
    const t = await sample()
    t.visits[0].visit_sequence = '4'
    t.visits.find(v => v.visit_id === 'V6').visit_sequence = '1'
    t.visits.find(v => v.visit_id === 'V4').visit_sequence = '2'
    t.visits.push({ ...t.visits.find(v => v.visit_id === 'V5'), visit_id: 'V8', visit_sequence: '2',
      entry: 'recommendation', display_id: 'D5' })
    t.displays.push({ ...t.displays[0], participant_id: 'DEMO-03', display_id: 'D5' })
    t.candidates.push({ ...t.candidates[0], participant_id: 'DEMO-03', display_id: 'D5' })
    const original = structuredClone(t)
    const report = selectionReport(t, 'phase')
    expect(report.rows).toEqual([
      ['初回', 1, 1, 1, 0],
      ['再訪', 2, 2, 0, 0],
      ['順序不明', 1, 0, 0, 1],
    ])
    expect(t).toEqual(original)
  })

  it('旧版の一覧履修に選択理由を補わず、順序のない履修を初回扱いしない', async () => {
    const t = await sample(false)
    for (const visit of t.visits) delete visit.visit_sequence
    for (const display of t.displays) delete display.display_sequence
    expect(selectionReport(t, 'phase').rows).toEqual([['順序不明', 1, 1, '記録なし', '記録なし']])
    const result = selectionReport(t, 'unit')
    expect(result).toMatchObject({ linked: 1, unmatched: 4 })
    expect(record(result, '色と余白')).toMatchObject({ 推薦欄から: 1, '一覧「はい」': '記録なし', '一覧「いいえ」': '記録なし' })
  })
})

describe('分析前の点検と対象者の絞り込み', () => {
  it('重複する完了や複数回の計測をまとめ、旧票の提出と完了確認を独立して扱う', async () => {
    const t = await sample()
    t.visits.find(v => v.visit_id === 'V6').completed = 'true'
    t.activity.push({ ...t.activity[0], session_id: 'T2' })
    t.activity.at(-2).seconds = '0'
    t.surveys[1].submitted = 'true'
    t.answers.at(-1).state = 'unseen'
    const report = inspectionReport(t)
    expect(Object.fromEntries(report.totals)).toEqual({
      対象: 3, 履修開始: 3, 完了確認: 1, 完了未確認: 2, 発行: 2, 提出: 2,
    })
    expect(record(report, 'DEMO-01')).toMatchObject({ 完了単元数: 3, 完了確認: '確認済み', '時間記録なし（履修）': 2, '数値回答（問）': 9 })
    expect(record(report, 'DEMO-02')).toMatchObject({ 完了確認: '未確認', アンケート: '提出済み', '未体験（旧版）（問）': 1 })
    expect(record(report, 'DEMO-03')).toMatchObject({ アンケート: '未発行', '時間記録なし（履修）': 0, '数値回答（問）': '—' })
  })

  it('通常出力なし、追加記録の未読込、読み込んだが記録のない場合を区別する', async () => {
    const t = await sample()
    const partial = inspectionReport({ participants: t.participants, diagnoses: t.diagnoses.slice(0, 1) })
    expect(partial.totals).toEqual([['対象', 3]])
    expect(record(partial, 'DEMO-02')).toMatchObject({
      履修開始: '未読込', 完了単元数: '未読込', アンケート: '未読込', 初回診断: '記録なし', '時間記録なし（履修）': '未読込',
    })
    delete t.activity
    delete t.diagnoses
    t.participants.push({ participant_id: '未開始' })
    const report = inspectionReport(t)
    expect(record(report, '未開始')).toMatchObject({ 履修開始: '記録なし', 初回診断: '未読込' })
    expect(record(report, 'DEMO-02')).toMatchObject({ '時間記録なし（履修）': '未読込', アンケート: '未提出', '提出前（問）': 1 })
  })

  it('除外者を選択肢・すべての参加者別データ・各集計から外し、解除すると元の範囲に戻る', async () => {
    const t = await sample()
    const excluded = new Set(['DEMO-01'])
    const { ids, rows } = scope(t, {}, '', excluded)
    expect(ids).toEqual(['DEMO-02', 'DEMO-03'])
    for (const data of Object.values(rows)) expect(data.some(r => r.participant_id === 'DEMO-01')).toBe(false)
    expect(rows.questions).toEqual(t.questions)
    expect(Object.fromEntries(inspectionReport(rows).totals)).toMatchObject({ 対象: 2, 発行: 1, 提出: 0 })
    expect(selectionReport(rows, 'rank').rows).toEqual([['1位', 1, 1, 0, 0, 1, 0]])
    expect(scope(t, {}, 'DEMO-01', excluded).rows.participants).toEqual([])
    excluded.clear()
    expect(scope(t, {}, '', excluded).rows).toEqual(t)
  })

  it('版条件は同じ提示内で照合し、該当者の履修全体を保持したうえで個人を指定できる', async () => {
    const t = await sample()
    t.displays[0].catalog_version = 'catalog-a'
    t.displays[1].route_version = 'route-b'
    expect(scope(t, { catalog_version: 'catalog-a', route_version: 'route-b' }, '').ids).toEqual([])
    const choice = scope(t, { catalog_version: 'demo' }, 'DEMO-01')
    expect(choice.ids).toEqual(['DEMO-01', 'DEMO-02'])
    expect(choice.rows.displays).toHaveLength(3)
    expect(choice.rows.visits).toHaveLength(4)
    expect(scope(t, { survey_version: 'follow-up/5' }, '', new Set(['DEMO-01'])).ids).toEqual([])
  })
})

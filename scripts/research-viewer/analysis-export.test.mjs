import { crc32 } from 'node:zlib'
import { expect, it } from 'vitest'
import { analysisReports, csvArchive } from './analysis-export.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { sampleFiles } from './sample.mjs'
import { scope, toCsv } from './reports.mjs'

async function sample(route = true) {
  const { bundles } = await loadSelection(sampleFiles(route), true)
  return combine(bundles).tables
}

function rows(reports, id) {
  const list = reports.find(r => r.id === id)
  return list.rows.map(row => Object.fromEntries(list.fields.map((field, i) => [field, row[i]])))
}

it('参加者、履修、提示候補で行数を保ち、入口と本人申告と前提待ちを区別する', async () => {
  const t = await sample()
  const reports = analysisReports(t)
  const people = rows(reports, 'participants')
  expect(people).toHaveLength(3)
  expect(people[0]).toMatchObject({ 履修回数: 4, 推薦欄から: 2, 一覧から: 1, '一覧・はい': 1, '一覧・いいえ': 0, 支援から: 1 })
  expect(people[1]).toMatchObject({ 推薦欄から: 0, '一覧・いいえ': 1, 提出状況: '未提出' })
  expect(people[2]).toMatchObject({ '一覧・はい': '', '一覧・いいえ': '', 提出状況: '未発行' })
  const visits = rows(reports, 'visits')
  expect(visits).toHaveLength(t.visits.length)
  expect(visits[0]).toMatchObject({ 入口: '推薦', 順位: '1', 推薦理由: '初回診断', 初回得点: '1', 再受験回数: 1, 計測秒: 231.5 })
  expect(visits[1]).toMatchObject({ 入口: '単元一覧', 推薦欄の表示ID: '', 一覧選択時の表示ID: 'D2', '推薦が選択理由（本人申告）': 'はい' })
  expect(visits[3]).toMatchObject({ 区分: '再訪', 入口: 'エラー支援', 順位: '', '推薦が選択理由（本人申告）': '' })
  const candidates = rows(reports, 'candidates')
  expect(candidates).toHaveLength(t.candidates.length)
  expect(candidates[0]).toMatchObject({ 順位: '1', 選択記録: 'あり', 推薦欄から: 1, 履修ID: 'V1' })
  expect(candidates[1]).toMatchObject({ 選択記録: '紐付けなし', 履修ID: '' })
  expect(candidates[2]).toMatchObject({ 選択記録: '前提待ち', 開始可能数: 2, 履修ID: '' })
  expect(candidates[3]).toMatchObject({ '一覧・はい': 1, 推薦欄から: '', 履修ID: 'V2' })
  expect(candidates.at(-1)).toMatchObject({ '一覧・いいえ': 1, 推薦欄から: '', 履修ID: 'V4' })
})

it('同じ提示候補への複数履修を1行に残し、別参加者の同じ表示IDは混ぜない', async () => {
  const t = await sample()
  t.candidates.at(-1).display_id = t.displays.at(-1).display_id = 'D1'
  t.visits.find(v => v.visit_id === 'V4').list_display_id = 'D1'
  t.visits.push({ ...t.visits[0], visit_id: 'extra', visit_sequence: '5', entry: 'list',
    display_id: '', list_display_id: 'D1', recommendation_influence: 'yes' })
  const reports = analysisReports(t)
  const candidates = rows(reports, 'candidates')
  expect(candidates).toHaveLength(t.candidates.length)
  expect(candidates[0]).toMatchObject({ 推薦欄から: 1, '一覧・はい': 1, '一覧・いいえ': '', 履修ID: 'V1、extra' })
  expect(candidates.at(-1)).toMatchObject({ 推薦欄から: '', '一覧・いいえ': 1, 履修ID: 'V4' })
})

it('票の版ごとに設問を横に並べ、状態を点数と別列に保ち、全列の説明と尺度を添える', async () => {
  const t = await sample()
  const q = id => t.answers.find(a => a.question_id === id)
  q('timing_fit').state = 'not_applicable'
  q('reason_acceptance').state = 'unseen'
  q('error_explanation').state = 'unanswered'
  const reports = analysisReports(t)
  expect(rows(reports, 'survey-1')).toMatchObject([{
    評価票版: 'follow-up/2', 提出状況: '未提出', 'Q8・状態': '提出前', 'Q8・点数': '',
  }])
  expect(rows(reports, 'survey-2')).toMatchObject([{
    参照エラーID: 'E1', 参照したエラーの由来: '教材由来',
    評価票版: 'follow-up/5', 提出状況: '提出済み', 'Q4・状態': '未体験（旧版）', 'Q4・点数': '',
    'Q5・状態': '対象外', 'Q5・点数': '', 'Q6・状態': '無回答', 'Q6・点数': '',
    'Q9・状態': '数値回答', 'Q9・点数': '3', 'Q19・点数': '3',
  }])
  const dictionary = rows(reports, 'dictionary')
  for (const report of reports.slice(0, -2)) {
    expect(dictionary.filter(r => r.表 === report.title && r.説明).map(r => r.列名)).toEqual(report.fields)
  }
  expect(dictionary.find(r => r.列名 === 'Q9・点数').説明).toMatch(/material_difficulty_css.*3 ちょうどよかった/)
})

it('旧版の選択理由、未読込の記録、計測されなかった時間にゼロを補わない', async () => {
  const t = await sample(false)
  delete t.events
  const reports = analysisReports(t)
  expect(rows(reports, 'participants')[0]).toMatchObject({ '一覧・はい': '', 合格回数: '' })
  expect(rows(reports, 'visits')[2]).toMatchObject({ 初回得点: '未読込', 計測秒: '記録なし', '推薦が選択理由（本人申告）': '' })
  const partial = analysisReports({ participants: t.participants, activity: t.activity })
  expect(rows(partial, 'participants')[0]).toMatchObject({ 提出状況: '未読込', 履修回数: '', 計測秒: 541.5 })
  expect(rows(partial, 'candidates')).toEqual([])
  expect(rows(partial, 'visits')).toEqual([])
})

it('絞り込み後の対象と条件を出し、除外ID、自由記述、メモを含めない', async () => {
  const t = await sample()
  t.reflections = [{ participant_id: 'DEMO-01', node_id: 'css-811', note: '非公開のメモ', concept_ids: '[]' }]
  const selected = scope(t, {}, '', new Set(['DEMO-02', 'DEMO-03'])).rows
  const reports = analysisReports(selected, { 除外人数: '2', 除外ID: 'DEMO-02', カタログ版: 'demo' })
  expect(rows(reports, 'conditions')).toEqual([{ 項目: '除外人数', 条件: '2' }, { 項目: 'カタログ版', 条件: 'demo' }])
  expect(rows(reports, 'participants')).toHaveLength(1)
  expect(rows(reports, 'visits')).toHaveLength(4)
  expect(rows(reports, 'candidates')).toHaveLength(6)
  const raw = reports.map(toCsv).join('')
  for (const secret of ['DEMO-02', 'DEMO-03', '非公開のメモ', t.comments[0].feedback]) expect(raw).not.toContain(secret)
})

it('一つのZIPから全CSVの索引・位置・CRC・UTF-8・BOM・式保護を確認できる', async () => {
  const reports = analysisReports(await sample(), { 対象: ' =1+2' })
  const archive = csvArchive(reports)
  expect(archive.type).toBe('application/zip')
  const data = await archive.arrayBuffer()
  const view = new DataView(data)
  const u16 = offset => view.getUint16(offset, true)
  const u32 = offset => view.getUint32(offset, true)
  const decode = (offset, length) => new TextDecoder().decode(new Uint8Array(data, offset, length))
  const end = data.byteLength - 22
  expect(u32(end)).toBe(0x06054b50)
  expect(u16(end + 10)).toBe(reports.length)
  let index = u32(end + 16)
  expect(index + u32(end + 12)).toBe(end)
  for (const r of reports) {
    expect(u32(index)).toBe(0x02014b50)
    const start = u32(index + 42)
    expect(u32(start)).toBe(0x04034b50)
    expect(u16(start + 6)).toBe(0x800)
    expect(u16(start + 8)).toBe(0)
    const length = u16(index + 28)
    const name = decode(index + 46, length)
    expect(name).toBe(decode(start + 30, length))
    expect(name).toContain(r.title.replaceAll('/', '_') + '.csv')
    expect(name).not.toMatch(/[/\\]/)
    const bytes = new Uint8Array(data, start + 30 + length, u32(index + 24))
    expect(crc32(bytes)).toBe(u32(index + 16))
    expect(crc32(bytes)).toBe(u32(start + 14))
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)).toBe(toCsv(r))
    expect([...bytes.slice(0, 3)]).toEqual([239, 187, 191])
    if (r.id === 'conditions') expect(new TextDecoder().decode(bytes)).toContain("' =1+2")
    index += 46 + length
  }
  expect(index).toBe(end)
})

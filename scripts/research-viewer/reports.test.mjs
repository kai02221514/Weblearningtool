import { summarize } from './summary.mjs'
import { describe, expect, it } from 'vitest'
import { loadSelection, combine } from './dataset.mjs'
import { scope, reports, scoringSheet, toCsv, questionReport, isRevisedItem } from './reports.mjs'
import { sampleFiles } from './sample.mjs'

function file(name, text, dir = 'extra') {
  const blob = new Blob([text])
  return { name, size: blob.size, webkitRelativePath: dir + '/' + name, arrayBuffer: () => blob.arrayBuffer() }
}

async function sample() {
  const { bundles } = await loadSelection(sampleFiles(), true)
  return combine(bundles)
}

const report = (rows, id) => reports(rows).find(item => item.id === id)

describe('研究データの選択と照合', () => {
  it('対象外ファイルを開かず通常・追加出力を別フォルダーから照合する', async () => {
    const { bundles, ignored } = await loadSelection([...sampleFiles(), { name: '.DS_Store' }, { name: 'test 1.csv' }], true)
    expect(ignored).toBe(2)
    expect(combine(bundles).tables.participants).toHaveLength(3)
    expect(report(combine(bundles).tables, 'preference').rows[0][4]).toContain('js-810')
  })
  it('追加CSVだけでも開け、空の自由記述・診断の未記録を区別する', async () => {
    const { bundles } = await loadSelection([file('comments.csv', 'participant_id,survey_id,feedback\r\np,s,\r\n')], false)
    const { tables } = combine(bundles)
    const filtered = scope(tables, {}, '')
    expect(filtered.ids).toEqual(['p'])
    expect(report(filtered.rows, 'comments').rows).toEqual([['p', '記入なし', '', 's']])
    expect(report(filtered.rows, 'diagnoses')).toBeUndefined()
    expect(report(filtered.rows, 'overview').fields).not.toContain('完了した履修')
  })
  it('独立した振り返りをアンケートに含めない', async () => {
    const { bundles } = await loadSelection([file('reflections.csv', 'participant_id,node_id,version,concept_ids,note\na,x,v,[],abc')], false)
    const list = reports(combine(bundles).tables)
    expect(list.map(item => item.id)).toEqual(['overview', 'reflections'])
  })
  it('欠落、重複出力、合計サイズ超過を拒否する', async () => {
    await expect(loadSelection(sampleFiles().filter(f => f.name !== 'events.csv'), true)).rejects.toThrow('events.csv')
    const twice = sampleFiles().filter(f => f.webkitRelativePath.startsWith('export-metrics/'))
    await expect(loadSelection([...sampleFiles(), ...twice.map(f => ({ ...f, webkitRelativePath: 'copy/' + f.name }))], true))
      .rejects.toThrow('同じ種類')
    await expect(loadSelection([{ name: 'events.csv', size: 17000000 }], false)).rejects.toThrow('16 MiB')
    await expect(loadSelection([file('visits.csv', '')], false)).rejects.toThrow('manifest.csv')
  })
  it.each(['events', 'comments', 'diagnoses', 'activity'])('%s を別参加者や別の履修に結び付けない', async table => {
    const { bundles, tables } = await sample()
    const row = tables[table].find(r => table !== 'events' || r.visit_id === 'V1')
    row.participant_id = table === 'diagnoses' ? 'absent' : 'DEMO-02'
    expect(() => combine(bundles)).toThrow(table + '.csv')
  })
  it.each([['1,3,2,true', '得点'], ['1,3,2,false', '欠落']])('不整合のある確認テストを拒否する %s', async (values, cause) => {
    const seq = cause === '欠落' ? 2 : 1
    const header = 'participant_id,event_sequence,visit_id,node_id,kind,occurrence,score,max_score,pass_score,passed,checks,action,target'
    await expect(loadSelection([file('events.csv', header + '\np,' + seq + ',v,n,quiz,1,' + values + ',,,')], false)).rejects.toThrow(cause)
  })
})

describe('表示とCSV保存', () => {
  it('人・版・種類の選択を保存にも適用し、ほかの記録や自由記述を含めない', async () => {
    const { tables } = await sample()
    const { rows, ids } = scope(tables, { survey_version: 'follow-up/4' }, 'DEMO-01')
    expect(ids).toEqual(['DEMO-01'])
    const quiz = report(rows, 'quiz')
    expect(quiz.rows.map(r => r[6])).toEqual(['不合格', '合格'])
    const csv = toCsv(quiz)
    expect(csv).toContain('DEMO-01')
    expect(csv).not.toContain('DEMO-02')
    expect(csv).not.toContain('ヒント')
    expect(report(rows, 'overview').rows[0].slice(1, 6)).toEqual([3, 2, 1, 2, 541.5])
    expect(report(rows, 'answers').rows).toHaveLength(7)
    expect(report(rows, 'surveys').rows[0].at(-1)).toBe('教材由来')
    expect(report(rows, 'units').rows[0].slice(2)).toEqual([1, 2, 1, 2, 1, 231.5])
  })
  it('同じ履修で検出した後だけ修正と判定する', async () => {
    const { tables } = await sample()
    const result = () => report(tables, 'practice').rows[1][3]
    expect(result()).toContain('検出後に修正')
    tables.events.find(e => e.kind === 'practice').visit_id = 'different'
    expect(result()).toContain('条件を満たす')
  })
  it('CSVで数式化を防止し、改行、カンマ、引用符、0点を保持する', () => {
    const csv = toCsv({ fields: ['原文', '得点'], rows: [[' =a,"b"\n次', 0], ['＋1', '']] })
    expect(csv).toBe('\uFEFF"原文","得点"\r\n"\' =a,""b""\n次","0"\r\n"\'＋1",""\r\n')
  })
})

it('選択肢別に未提出と中央値を区別し、参加者の選択を集計にも適用する', async () => {
  const { tables } = await sample()
  const aggregate = selected => questionReport(summarize(scope(tables, {}, selected).rows, {}).questions)
  const sameQuestion = aggregate('').rows.filter(r => r[1] === 'material_difficulty_css' && r[13] === 3)
  expect(sameQuestion.map(r => [r[0], ...r.slice(4, 11)])).toEqual([
    ['follow-up/2', 1, 0, 0, 0, 1, 0, null],
    ['follow-up/4', 1, 1, 0, 0, 0, 0, 3],
  ])
  expect(aggregate('DEMO-02').rows[2].slice(4)).toEqual([1, 0, 0, 0, 1, 0, null, undefined, undefined, 3, 'ちょうどよかった', 0])
})

it('改訂4項目の個人別CSVと設問別CSVに旧版・自由記述や他の項目を含めない', async () => {
  const { tables } = await sample()
  const revised = report(tables, 'revised')
  expect(revised.rows).toEqual([['DEMO-01', '4', '3', '2', '5', 'css-811 色と余白', 'html-880 フォーム', 'follow-up/4', 'S1']])
  expect(toCsv(revised)).toContain('"理由への納得","学習時点の適合","今後の練習・復習","学習継続意欲"')
  expect(report(tables, 'comments').rows[0].at(-1)).toBe('follow-up/4')
  expect(report(scope(tables, {}, 'DEMO-02').rows, 'revised')).toBeUndefined()
  const items = summarize(tables, {}).questions.filter(isRevisedItem)
  expect(items.map(q => q.question_id)).toEqual([
    'reason_acceptance', 'timing_fit', 'reflection_future_practice', 'learning_continuation_intent',
  ])
  expect(questionReport(items).rows).toHaveLength(20)
  expect(toCsv(questionReport(items))).not.toMatch(/follow-up\/2|ヒント|material_difficulty/)
  Object.assign(tables.answers[0], { state: 'not_applicable', score: '' })
  Object.assign(tables.answers[1], { state: 'unsubmitted', score: '' })
  expect(report(tables, 'revised').rows[0].slice(1, 3)).toEqual(['対象外', '提出前'])
})

it('separates support displays, frozen references and valid responses by origin and version', () => {
  const v = 'follow-up/4'
  const ids = ['a', 'b', 'c', 'd', 'e']
  const rows = ids.map((participant_id, index) => ({
    participant_id, survey_id: participant_id, survey_version: index === 4 ? 'follow-up/3' : v,
  }))
  const question = survey_version => ({ survey_version, question_id: 'error_explanation',
    scale: '[{"value":2,"label":"低"},{"value":4,"label":"高"}]' })
  const error = (participant_id, origin, error_id = 'E') => ({ participant_id, origin, error_id, explanation_shown: 'true' })
  const t = {
    participants: rows, visits: [], displays: [],
    errors: [error('a','natural'), error('a','seeded','other'), error('b','seeded'),
      error('b','seeded','second'), error('c','seeded'), error('d','unknown'), error('e','natural')],
    surveys: rows.map(r => ({ ...r, error_id: r.participant_id === 'd' ? '' : 'E' })),
    questions: [question(v), question('follow-up/3')],
    answers: rows.map((r,i) => ({ ...r, question_id: 'error_explanation', score: ['4','2','','','2'][i],
      state: ['answered','answered','unsubmitted','not_applicable','answered'][i] })),
  }
  const result = summarize(t, {}).questions
  expect(result).toHaveLength(4)
  expect(result[0]).toMatchObject({ survey_version: 'follow-up/3', median: 2 })
  expect(result[1]).toMatchObject({ originLabel: '自発', displayed: 1, referenced: 1, median: 4 })
  expect(result[2]).toMatchObject({ originLabel: '教材由来', displayed: 3, referenced: 2, applicable: 2,
    counts: { answered: 1, unsubmitted: 1 }, median: 2 })
  expect(result[3]).toMatchObject({ originLabel: '参照なし', applicable: 0, median: null, counts: { not_applicable: 1 } })
  expect(questionReport(result).rows[4].slice(-3)).toEqual(['教材由来', 3, 2])
  expect(summarize(scope(t, {}, 'a').rows, {}).questions[1]).toMatchObject({
    originLabel: '教材由来', displayed: 1, referenced: 0, median: null,
  })
})

describe('設問の参照先', () => {
  it('票の推薦、エラー、教材・実践、振り返りを発行時の履修で照合する', async () => {
    const { tables: t } = await sample()
    const s = t.surveys[0]
    const v = t.visits.find(v => v.visit_id === 'V1')
    const review = { ...v, visit_id: 'retry', display_id: '', entry: 'support', visit_sequence: '4' }
    t.visits.push(review)
    t.errors[0].visit_id = 'V3'
    t.errors[0].origin = 'natural'
    const q = t.answers.find(a => a.reference_visit_id === 'V1')
    q.reference_visit_id = review.visit_id
    const r = report(t, 'references')
    const row = id => r.rows.find(row => row.at(-1) === id && row.at(-2) === s.survey_id)
    expect(row('reason_acceptance').slice(5, 12)).toEqual([expect.stringContaining('css-811'), '推薦から開始', '', '1', 'V1', 'D1', '1'])
    expect(row('error_explanation').slice(5, 10)).toEqual([expect.stringContaining('js-810'), '自発のエラー', '別単元', '3', 'V3'])
    expect(row('reflection_future_practice')[9]).toBe('V2')
    expect(row('material_difficulty_css')[7]).toBe('同一単元・別履修')
    expect(row('material_difficulty_css').slice(15, 18)).toEqual([undefined, 0, ''])
    expect(row('reason_acceptance')[15]).toBeTruthy()
    expect(toCsv(r)).toContain('"retry"')
    expect(r.rows.some(row => row[3] === '提出前')).toBe(true)
  })
  it('表示候補だけの場合、対象外、参照なし、学習全体を区別する', async () => {
    const { tables: t } = await sample()
    t.surveys[0].visit_id = ''
    const q = t.answers.find(a => a.question_id === 'review_guidance')
    q.state = 'not_applicable'
    delete t.answers.find(a => a.reference_visit_id === 'V1').reference_visit_id
    const r = report(t, 'references')
    const row = id => r.rows.find(row => row.at(-1) === id)
    expect(row('reason_acceptance')[6]).toBe('候補表示のみ')
    expect(row('reason_acceptance')[9]).toBeUndefined()
    expect(row('review_guidance')[6]).toBe('対象外')
    expect(row('review_guidance')[12]).toBeUndefined()
    expect(row('material_difficulty_css')[6]).toBe('参照記録なし')
    expect(row('learning_continuation_intent')[6]).toBe('学習全体')
  })
})

it('採点用CSVには本文や概念を複製せず、本文のある参加者と単元だけを未採点で出す', () => {
  const reflections = Array.from({ length: 6 }, (_, i) => ({
    participant_id: i < 3 ? 'a' : 'b', node_id: 'node-' + i, version: 'v1',
    concept_ids: '["concept"]', note: i === 5 ? '　 ' : '合成メモ' + i,
  }))
  const sheet = scoringSheet(reflections)
  expect(sheet.note).toContain('2人・5件 ／ 本文なし 1件')
  expect(sheet.rows).toHaveLength(5)
  expect(sheet.rows[0]).toEqual(['a', 'node-0', 'v1', '', ''])
  expect(toCsv(sheet)).not.toMatch(/合成メモ|concept|node-5/)
  const { rows } = scope({ participants: [{ participant_id: 'a' }, { participant_id: 'b' }], reflections }, {}, 'b')
  expect(scoringSheet(rows.reflections).note).toContain('1人・2件')
  expect(scoringSheet([]).note).toContain('記録なし')
  expect(scoringSheet([reflections[5]]).rows).toEqual([])
})

it('照合表とCSVで集計対象をそろえ、発行時の対象をログの先頭で置換しない', async () => {
  const { tables } = await sample()
  const { rows } = scope(tables, {}, 'DEMO-01')
  rows.surveys[0].survey_version = 'follow-up/5'
  rows.route_references = [{ participant_id: 'DEMO-01', survey_id: 'S1', question_id: 'initial_recommendation_fit',
    display_id: 'other', node_id: 'html-880', position: '1' }]
  rows.reflections = [{ participant_id: 'DEMO-01', note: 'private text', concept_ids: '[]' }]
  const view = report(rows, 'comparison')
  expect(view.rows).toHaveLength(1)
  expect(view.rows[0][view.fields.indexOf('発行時の開始候補')]).toBe('html-880')
  expect(view.rows[0][view.fields.indexOf('発行時候補とログの一致')]).toBe('不一致')
  expect(toCsv(view)).not.toContain('private text')
  expect(report(rows, 'route-history').rows).toHaveLength(3)
  expect(report(rows, 'route-displays').rows).toHaveLength(1)
})

it('新版と旧版の支援表示人数を混ぜない', async () => {
  const { tables } = await sample()
  const newer = 'follow-up/5'
  tables.surveys[1].survey_version = newer
  tables.errors.push({ ...tables.errors[0], participant_id: 'DEMO-02' })
  tables.questions.push({ ...tables.questions.find(q => q.question_id === 'error_explanation'), survey_version: newer })
  const rows = summarize(tables, {}).questions.filter(q => q.question_id === 'error_explanation' && q.originLabel === '教材由来')
  expect(rows.map(q => [q.survey_version, q.displayed, q.referenced])).toEqual([['follow-up/4', 1, 1], [newer, 1, 0]])
})

it('新版サンプルの参照先、順番、点数を比較表に反映する', async () => {
  const { tables } = combine((await loadSelection(sampleFiles(true), true)).bundles)
  const view = report(tables, 'comparison')
  expect(view.rows[0][view.fields.indexOf('開始位置・点数')]).toBe('4')
  expect(view.rows[0][view.fields.indexOf('順序全体・点数')]).toBe('3')
  expect(view.rows[0][view.fields.indexOf('発行時の初回開始順')]).toBe('css-811 → html-880 → js-810')
  expect(report(tables, 'route-references').rows).toHaveLength(4)
})

it('一覧の申告は当該履修の明細とCSVに限り、推薦経由の集計や発行済みの参照先に加えない', async () => {
  const { tables } = combine((await loadSelection(sampleFiles(true), true)).bundles)
  const result = () => reports(tables)
  const before = result()
  const list = tables.visits.find(v => v.visit_id === 'V2')
  expect(list.entry).toBe('list')
  list.recommendation_influence = 'no'
  const after = result()
  for (const id of ['visits', 'route-history']) {
    const rows = view => view.find(r => r.id === id)
    const at = (view, visit) => rows(view).rows.find(row => row[rows(view).fields.indexOf('履修ID')] === visit)
    expect(at(before, 'V2').slice(-4)).toEqual(['はい', '2', '1', 'D2'])
    expect(at(after, 'V2').slice(-4)).toEqual(['いいえ', '2', '1', 'D2'])
    expect(at(after, 'V1').slice(-4)).toEqual(['', '', '', ''])
    expect(toCsv(rows(after))).toContain('"いいえ","2","1","D2"')
    expect(report((await sample()).tables, id).fields).not.toContain('一覧選択時の順位')
  }
  for (const id of ['route-map', 'comparison', 'route-displays', 'route-references', 'references']) {
    expect(before.find(r => r.id === id)).toEqual(after.find(r => r.id === id))
  }
  expect(before.find(r => r.id === 'route-map').rows[0].slice(-3)).toEqual([2, 1, 1])
})

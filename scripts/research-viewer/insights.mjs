import { groupRows, answerStates } from './summary.mjs'
import { units } from './reports.mjs'
import { matchRecommendations, reasonLabels } from './recommendation.mjs'

export const dimensions = {
  reason: '推薦理由', rank: '順位', unit: '単元', available: '開始可能数と順位', phase: '初回・再訪',
}

const displayKey = row => JSON.stringify([row.participant_id, row.display_id])
const byPerson = rows => groupRows(rows ?? [], row => row.participant_id)

// Classify visits on the entire history, including list and support entries
// without a recommendation. Missing order in legacy data stays unknown.
function visitPhases(visits) {
  const result = new Map()
  for (const history of byPerson(visits).values()) {
    history.sort((a, b) => Number(a.visit_sequence) - Number(b.visit_sequence))
    if (!history.every((v, i) => Number(v.visit_sequence) === i + 1)) continue
    const seen = new Set()
    for (const visit of history) {
      result.set(visit, seen.has(visit.node_id) ? '再訪' : '初回')
      seen.add(visit.node_id)
    }
  }
  return result
}

export function selectionReport(t, dimension) {
  const { byCandidate, byVisit } = matchRecommendations(t)
  const displays = new Map(t.displays.map(d => [displayKey(d), d]))
  const available = t.candidates.filter(c => c.startable === 'true')
  const listRecorded = t.visits.some(v => v.recommendation_influence !== undefined)
  const sizes = groupRows(available, displayKey)
  const phases = dimension === 'phase' && visitPhases(t.visits)
  const groups = new Map()
  function record(label, candidate, visits) {
    const { participant_id, display_id, node_id, position } = candidate
    if (!groups.has(label)) groups.set(label, {
      label, listRecorded, direct: 0, yes: 0, no: 0, unlinked: 0, people: new Set(), members: [],
    })
    const group = groups.get(label)
    group.people.add(participant_id)
    group.members.push({ participant_id, display_id, node_id, position, visits,
      sequence: displays.get(displayKey(candidate))?.display_sequence })
    if (!visits.length) group.unlinked++
    for (const v of visits) {
      if (v.entry === 'recommendation') group.direct++
      else if (v.recommendation_influence === 'yes') group.yes++
      else if (v.recommendation_influence === 'no') group.no++
    }
  }
  for (const c of available) {
    const visits = byCandidate.get(c)
    if (phases) {
      for (const [phase, matches] of groupRows(visits, v => phases.get(v) ?? '順序不明')) record(phase, c, matches)
      continue
    }
    const rank = c.position + '位'
    if (dimension === 'available') record('開始可能' + sizes.get(displayKey(c)).length + '件・提示' + rank, c, visits)
    else if (dimension === 'rank') record(rank, c, visits)
    else if (dimension === 'unit') record(units.get(c.node_id) ?? c.node_id, c, visits)
    else for (const reason of reasonLabels(c)) record(reason, c, visits)
  }
  const entries = [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'ja', { numeric: true }))
  if (phases) entries.sort((a, b) => ['初回', '再訪', '順序不明'].indexOf(a.label) - ['初回', '再訪', '順序不明'].indexOf(b.label))
  const fields = [dimensions[dimension], '実人数', ...(phases ? [] : ['候補数']), '推薦欄から', '一覧「はい」', '一覧「いいえ」', ...(phases ? [] : ['対応なし'])]
  const rows = entries.map(g => [g.label, g.people.size, ...(phases ? [] : [g.members.length]),
    g.direct, ...(listRecorded ? [g.yes, g.no] : ['記録なし', '記録なし']), ...(phases ? [] : [g.unlinked])])
  return {
    id: 'selection-' + dimension, title: '推薦と選択の集計', fields, rows, groups: entries,
    linked: byVisit.size, unmatched: t.visits.length - byVisit.size, available: available.length,
    waiting: t.candidates.length - available.length, displays: t.displays.length,
  }
}

export function inspectionReport(t) {
  const visits = byPerson(t.visits)
  const surveys = byPerson(t.surveys)
  const answers = byPerson(t.answers)
  const times = byPerson(t.activity)
  const diagnoses = byPerson(t.diagnoses)
  const missing = '未読込'
  const people = t.participants.map(({ participant_id: id }) => {
    const history = visits.get(id) ?? []
    const complete = new Set(history.filter(v => v.completed === 'true').map(v => v.node_id))
    const survey = surveys.get(id)?.[0]
    const measured = new Set(times.get(id)?.map(r => r.visit_id))
    const answersByState = groupRows(answers.get(id) ?? [], a => a.state)
    return {
      id, history, survey,
      // Earlier questionnaires could be issued while the learner was still working.
      confirmed: ['follow-up/3', 'follow-up/4', 'follow-up/5'].includes(survey?.survey_version),
      completed: complete.size, unmeasured: history.filter(v => !measured.has(v.visit_id)).length,
      states: Object.keys(answerStates).map(key => survey ? answersByState.get(key)?.length ?? 0 : '—'),
    }
  })
  const confirmed = people.filter(p => p.confirmed).length
  const totals = [
    ['対象', people.length], ['履修開始', people.filter(p => p.history.length).length],
    ['完了確認', confirmed], ['完了未確認', people.length - confirmed],
    ['発行', people.filter(p => p.survey).length],
    ['提出', people.filter(p => p.survey?.submitted === 'true').length],
  ]
  return {
    id: 'inspection', title: '分析前の点検',
    totals: t.visits ? totals : totals.slice(0, 1),
    note: t.visits
      ? '完了確認は終了後に発行する票（/3〜/5）の発行記録に基づきます。未確認には未発行・旧票を含み、中止とは判断できません。'
      : '通常出力が未読込です。現在の参加者数は読み込んだ記録に登場する人数です。',
    fields: ['参加者ID', '履修開始', '完了単元数', '完了確認', 'アンケート', '初回診断', '時間記録なし（履修）',
      'アンケート版', ...Object.values(answerStates).map(label => label + '（問）'), '教材版'],
    rows: people.map(p => [
      p.id, !t.visits ? missing : p.history.length ? 'あり' : '記録なし', t.visits ? p.completed : missing,
      !t.visits ? missing : p.confirmed ? '確認済み' : '未確認',
      !t.surveys ? missing : !p.survey ? '未発行' : p.survey.submitted === 'true' ? '提出済み' : '未提出',
      !t.diagnoses ? missing : diagnoses.has(p.id) ? 'あり' : '記録なし',
      t.activity && t.visits ? p.unmeasured : missing, p.survey?.survey_version,
      ...p.states, [...new Set(p.history.map(v => v.material_version).filter(Boolean))].join('、'),
    ]),
  }
}

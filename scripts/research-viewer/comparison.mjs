import { groupRows, repairSummary, answerStates } from './summary.mjs'

const absent = '記録なし'
const missing = '未読込'
const unknown = '照合不可'
const noBase = '対象なし'
const paired = (a, b) => a && b ? a === b ? '一致' : '不一致' : unknown
const ordered = (rows, key) => [...rows].sort((a, b) => +a[key] - +b[key])
const complete = (rows, key) => rows.every((r, i) => +r[key] === i + 1)
const join = values => values.join(' → ') || absent
const items = {
  app_usability: 'アプリの使いやすさ',
  next_clarity: '次の内容の明確さ', recommendation_acceptance: '推薦内容への納得',
  reason_understanding: '理由の理解', reason_acceptance: '理由への納得', timing_fit: '学習時点',
  initial_recommendation_fit: '開始位置', learning_sequence_fit: '順序全体',
  error_explanation: '説明の理解', review_guidance: '復習先の理解',
  reflection_understanding: '理解の振り返り', reflection_future_practice: '今後の練習',
  learning_continuation_intent: '継続意欲', continuation_intent: '再利用意向',
}

function responses(survey, answers) {
  const fields = {}
  for (const [id, title] of Object.entries(items)) {
    const answer = answers.find(a => a.question_id === id && a.survey_id === survey?.survey_id)
    fields[title + '・状態'] = !survey ? '未発行' : answer ? answerStates[answer.state] : '版に設問なし'
    fields[title + '・点数'] = answer?.state === 'answered' ? answer.score : ''
  }
  return fields
}

// Each display contributes at most once. A list entry never proves a card selection.
function opportunities(displays, candidates, visits) {
  return displays.map(display => {
    const options = ordered(candidates.filter(c => c.display_id === display.display_id && c.startable === 'true'), 'position')
    const starts = visits.filter(v => v.entry === 'recommendation' && v.display_id === display.display_id)
    const ranks = new Set(starts.map(v => options.find(c => c.node_id === v.node_id)?.position ?? unknown))
    const rank = ranks.size > 1 ? '複数順位' : [...ranks][0] ?? '紐付けなし'
    return {
      参加者ID: display.participant_id, 表示ID: display.display_id, 表示順: display.display_sequence || unknown,
      開始可能数: options.length, 最上位: options[0]?.node_id ?? noBase, 最上位順位: options[0]?.position ?? '',
      開始可能候補と理由: join(options.map(c => c.position + ' ' + c.node_id + ' ' + c.reason_codes)),
      推薦経由開始数: starts.length, 選択順位: rank, 履修ID: join(starts.map(v => v.visit_id)),
    }
  })
}

export function comparison(t) {
  const people = [], displays = [], history = []
  if (!t.visits) return { people, displays, history }
  const index = Object.fromEntries(Object.entries(t).map(([name, rows]) =>
    [name, groupRows(rows, row => row.participant_id)]))
  for (const { participant_id: id } of t.participants) {
    const rows = name => index[name]?.get(id) ?? []
    const visits = ordered(rows('visits'), 'visit_sequence')
    const events = ordered(rows('events'), 'event_sequence')
    const inOrder = complete(visits, 'visit_sequence')
    const units = [...new Set(visits.map(v => v.node_id))]
    const cards = ordered(rows('displays'), 'display_sequence')
    const opportunitiesForPerson = opportunities(cards, rows('candidates'), visits)
    displays.push(...opportunitiesForPerson)
    const initial = complete(cards, 'display_sequence')
      ? opportunitiesForPerson.find(r => r.開始可能数)?.最上位 ?? noBase : unknown
    const choices = opportunitiesForPerson.filter(r => r.開始可能数 > 1)
    const linked = choices.filter(r => r.推薦経由開始数)
    const survey = rows('surveys')[0]
    const refs = rows('route_references').filter(r => r.survey_id === survey?.survey_id)
    const fixed = refs.find(r => r.question_id === 'initial_recommendation_fit')
    const fixedOrder = ordered(refs.filter(r => r.question_id === 'learning_sequence_fit'), 'position')
    const appWide = survey?.survey_version === 'follow-up/6'
    const noReference = !survey ? '未発行' : appWide ? 'アプリ全体'
      : survey.survey_version === 'follow-up/5' ? '対象外' : '版に設問なし'
    const noError = appWide ? '個別参照なし' : noBase
    const error = rows('errors').find(r => r.error_id === survey?.error_id)
    const diagnosis = rows('diagnoses')[0]
    const reflections = rows('reflections')
    const repairs = repairSummary(visits, events.filter(r => r.kind === 'practice'))
    const ratio = ({ total, met }) => !t.events ? missing : total ? met + '/' + total : noBase
    const preference = events.filter(e => e.kind === 'preference' && e.action === 'select')
    const matches = []
    const seen = new Set()
    visits.forEach((v, i) => {
      const same = r => r.visit_id === v.visit_id
      const attempts = events.filter(same)
      const tests = attempts.filter(e => e.kind === 'quiz')
      const times = rows('activity').filter(same)
      const next = inOrder && visits[i + 1]
      const wishes = preference.filter(same).map(e => {
        const result = !inOrder ? unknown : !next ? '次の履修なし' : paired(e.target, next.node_id)
        if (next) matches.push(result)
        return e.target + ' ' + result
      })
      history.push({
        参加者ID: id, 履修ID: v.visit_id, 履修順: v.visit_sequence || unknown, 単元: v.node_id,
        入口: v.entry, 表示ID: v.display_id, 区分: !inOrder ? unknown : seen.has(v.node_id) ? '再訪' : '初回',
        完了: v.completed, 教材版: v.material_version || absent, 問題版: v.question_set_version || absent,
        到達: t.visit_stages ? join(rows('visit_stages').filter(same).map(s => s.stage)) : unknown,
        初回得点: !t.events ? missing : tests[0]?.score ?? absent,
        再受験回数: !t.events ? missing : tests.length ? tests.length - 1 : noBase,
        実践回数: t.events ? attempts.filter(e => e.kind === 'practice').length : missing,
        計測秒: !t.activity ? missing : times.length ? times.reduce((sum, r) => sum + Number(r.seconds), 0) : absent,
        希望と直後の履修: t.events ? join(wishes) : missing,
      })
      seen.add(v.node_id)
    })
    const first = inOrder ? visits[0] : null
    const unavailable = inOrder ? absent : unknown
    const noDiagnosis = t.diagnoses ? absent : missing
    people.push({
      参加者ID: id, 票の版: survey?.survey_version ?? '未発行',
      状況: !survey ? '未発行' : survey.submitted === 'true' ? '提出済み' : '未提出',
      経験: diagnosis?.programming_experience ?? noDiagnosis, 理解: diagnosis?.rule_confidence ?? noDiagnosis,
      役割: diagnosis?.knowledge_concept ?? noDiagnosis, 開始: visits.length ? 'あり' : 'なし',
      教材版: [...new Set(visits.map(v => v.material_version).filter(Boolean))].join('、') || unknown,
      完了単元数: new Set(visits.filter(v => v.completed === 'true').map(v => v.node_id)).size,
      履修回数: visits.length, 記録上の最初の候補: initial, 初回単元: first?.node_id ?? unavailable,
      初回入口: first?.entry ?? unavailable, 開始単元の一致: [unknown, noBase].includes(initial) ? unknown : paired(initial, first?.node_id),
      発行時の開始候補: fixed?.node_id ?? noReference,
      発行時候補と実際の一致: fixed ? paired(fixed.node_id, first?.node_id) : noReference,
      発行時候補とログの一致: fixed ? paired(fixed.node_id, initial) : noReference,
      発行時の初回開始順: fixedOrder.length ? join(fixedOrder.map(r => r.node_id)) : noReference,
      候補なし表示: opportunitiesForPerson.filter(r => !r.開始可能数).length,
      単一候補表示: opportunitiesForPerson.filter(r => r.開始可能数 === 1).length,
      複数候補表示: choices.length, うち推薦経由開始あり: linked.length,
      うち最上位: linked.filter(r => r.選択順位 === r.最上位順位).length,
      うち複数順位: linked.filter(r => r.選択順位 === '複数順位').length,
      初回開始順: inOrder ? join(units) : unknown, 再訪数: visits.length - units.length,
      推薦経由: visits.filter(v => v.entry === 'recommendation').length, 一覧経由: visits.filter(v => v.entry === 'list').length,
      支援経由: visits.filter(v => v.entry === 'support').length,
      参照エラーID: error?.error_id ?? noError, 由来: error?.origin ?? noError, 参照履修: error?.visit_id ?? noError,
      参照単元: visits.find(v => v.visit_id === error?.visit_id)?.node_id ?? noError, 誤り: error?.error_code ?? noError,
      同一履修内修正: ratio(repairs.main), 直後の支援先: inOrder ? ratio(repairs.support) : unknown,
      重複: !t.events ? missing : inOrder ? repairs.overlaps : unknown,
      本文あり: !t.reflections ? missing : !reflections.length ? absent : reflections.filter(r => r.note.trim()).length,
      概念のみ: !t.reflections ? missing : !reflections.length ? absent : reflections.filter(r => !r.note.trim() && JSON.parse(r.concept_ids).length).length,
      希望一致: !t.events ? missing : !inOrder ? unknown : ratio({ total: matches.length, met: matches.filter(m => m === '一致').length }),
      ...responses(survey, rows('answers')),
    })
  }
  return { people, displays, history }
}

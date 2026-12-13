const versionFields = ['route_version', 'catalog_version', 'data_version']

export const answerStates = {
  answered: '数値回答',
  unanswered: '無回答',
  unseen: '未体験（旧版）',
  unsubmitted: '提出前',
  not_applicable: '対象外',
}

export function visitVersions(tables) {
  return {
    survey_version: values(tables.surveys, 'survey_version'),
    ...Object.fromEntries(versionFields.map(field => [field, values(tables.displays, field)])),
  }
}

export function groupRows(rows, keyFor) {
  const groups = new Map()
  for (const row of rows) {
    const key = keyFor(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return groups
}

function values(rows, field) {
  return [...new Set(rows.map(row => row[field]).filter(Boolean))].sort()
}

export function summarize(tables, filters) {
  const hasDisplayFilter = versionFields.some(field => filters[field])
  const matchingDisplays = new Set(tables.displays
    .filter(display => versionFields.every(field => !filters[field] || filters[field] === display[field]))
    .map(display => display.participant_id))
  const allSurveys = new Map(tables.surveys.map(survey => [survey.participant_id, survey]))
  const participants = tables.participants.map(row => row.participant_id).filter(id =>
    (!hasDisplayFilter || matchingDisplays.has(id)) &&
    (!filters.survey_version || allSurveys.get(id)?.survey_version === filters.survey_version))
  const selected = new Set(participants)
  const surveys = tables.surveys.filter(row => selected.has(row.participant_id))
  const errors = tables.errors.filter(row => selected.has(row.participant_id))
  const submitted = surveys.filter(row => row.submitted === 'true').length
  return {
    participants,
    issued: surveys.length,
    submitted,
    visits: tables.visits.filter(row => selected.has(row.participant_id)),
    errors,
    questions: summarizeQuestions(tables.questions, tables.answers.filter(row => selected.has(row.participant_id)), surveys, errors),
  }
}

// Separate each instrument before counting people. A learner may have seen both origins,
// but only the single error frozen on the ticket supplies their survey reference.
function supportGroups(surveys, errors, version) {
  const cohort = new Map(surveys.filter(s => s.survey_version === version).map(s => [s.participant_id, s]))
  const shown = new Map()
  const referenced = new Map()
  for (const e of errors) {
    const survey = cohort.get(e.participant_id)
    if (!survey) continue
    if (e.error_id === survey.error_id) referenced.set(e.participant_id, e.origin)
    for (const [id, flag] of [['error_explanation', e.explanation_shown], ['review_guidance', e.review_shown]]) {
      if (flag !== 'true') continue
      const key = id + '/' + e.origin
      if (!shown.has(key)) shown.set(key, new Set())
      shown.get(key).add(e.participant_id)
    }
  }
  return (question, rows) => {
    if (question.survey_version !== version
      || !['error_explanation', 'review_guidance'].includes(question.question_id)) return [{ question, rows }]
    const groups = groupRows(rows, r => referenced.get(r.participant_id) ?? 'none')
    return [['natural', '自発'], ['seeded', '教材由来'], ['none', '参照なし']]
      .filter(([origin]) => origin !== 'none' || groups.has(origin))
      .map(([origin, originLabel]) => ({
        question: { ...question, originLabel,
          displayed: origin === 'none' ? null : shown.get(question.question_id + '/' + origin)?.size ?? 0,
          referenced: origin === 'none' ? 0 : groups.get(origin)?.length ?? 0 },
        rows: groups.get(origin) ?? [],
      }))
  }
}

function summarizeQuestions(questions, answers, surveys, errors) {
  const support = new Map(['follow-up/4', 'follow-up/5'].map(version =>
    [version, supportGroups(surveys, errors, version)]))
  const split = (q, rows) => support.get(q.survey_version)?.(q, rows) ?? [{ question: q, rows }]
  const keyFor = row => JSON.stringify([row.survey_version, row.question_id])
  const answersByQuestion = groupRows(answers, keyFor)
  const versions = new Set(surveys.map(row => row.survey_version))
  return questions.filter(question => versions.has(question.survey_version))
    .sort((a, b) => a.survey_version.localeCompare(b.survey_version) || Number(a.position) - Number(b.position))
    .flatMap(question => split(question, answersByQuestion.get(keyFor(question)) ?? []))
    .map(({ question, rows }) => {
      const counts = Object.fromEntries(Object.keys(answerStates).map(state => [state, 0]))
      const scores = new Map()
      const numbers = []
      for (const row of rows) {
        counts[row.state]++
        if (row.state === 'answered') {
          const score = Number(row.score)
          numbers.push(score)
          scores.set(score, (scores.get(score) ?? 0) + 1)
        }
      }
      numbers.sort((a, b) => a - b)
      const middle = Math.floor(numbers.length / 2)
      return {
        ...question,
        counts,
        applicable: rows.length - counts.not_applicable,
        distribution: JSON.parse(question.scale).map(option => ({ ...option, count: scores.get(option.value) ?? 0 })),
        median: numbers.length ? (numbers[middle] + numbers[Math.floor((numbers.length - 1) / 2)]) / 2 : null,
        range: numbers.length ? [numbers[0], numbers.at(-1)] : null,
      }
    })
}

// D-063: index the complete participant history before filtering by unit or entry.
export function repairSummary(visits, attempts) {
  const visitKey = (id, visit) => JSON.stringify([id, visit])
  const byId = new Map()
  const next = new Map()
  const unavailable = new Set()
  for (const [id, history] of groupRows(visits ?? [], v => v.participant_id)) {
    history.sort((a, b) => Number(a.visit_sequence) - Number(b.visit_sequence))
    if (history.some((v, i) => Number(v.visit_sequence) !== i + 1)) {
      unavailable.add(id)
      continue
    }
    history.forEach((v, i) => {
      byId.set(visitKey(id, v.visit_id), v)
      next.set(visitKey(id, v.visit_id), history[i + 1])
    })
  }

  const checks = new Map()
  const checkKey = (id, visit, code) => JSON.stringify([id, visit, code])
  for (const event of attempts) {
    for (const [code, state] of Object.entries(JSON.parse(event.checks))) {
      const key = checkKey(event.participant_id, event.visit_id, code)
      if (!checks.has(key)) checks.set(key, [])
      checks.get(key).push({ event, code, state })
    }
  }

  function outcome(records, after) {
    const later = records?.filter(r => Number(r.event.event_sequence) > after)
    if (!later?.length) return '後続判定なし'
    if (later.some(r => r.state === 'corrected')) return '条件達成'
    return later.at(-1).state === 'indeterminate' ? '判定不能' : '再検出'
  }

  const details = []
  for (const records of checks.values()) {
    const first = records.find(r => r.state === 'detected')
    if (!first) continue
    const { event, code } = first
    const { participant_id: id, visit_id: visit, node_id: unit } = event
    const key = visitKey(id, visit)
    const source = byId.get(key)
    const following = next.get(key)
    const after = Number(event.event_sequence)
    const main = outcome(records, after)
    let support = source ? '対象外' : '照合不可'
    if (following?.entry === 'support' && following.node_id === unit) {
      support = outcome(checks.get(checkKey(id, following.visit_id, code)), after)
    }
    const overlap = main === '条件達成' && support === '条件達成'
    details.push({ id, visit, unit, code, source, following, main, support, overlap })
  }

  function totals(field, rows) {
    const count = state => rows.filter(row => row[field] === state).length
    return { total: rows.length, met: count('条件達成'), missing: count('後続判定なし'),
      unknown: count('判定不能'), repeated: count('再検出') }
  }
  const eligible = details.filter(row => !['対象外', '照合不可'].includes(row.support))
  return {
    details, main: totals('main', details), support: totals('support', eligible),
    overlaps: eligible.filter(row => row.overlap).length,
    unavailable: details.filter(row => row.support === '照合不可').length,
    ordered: !!visits && !unavailable.size,
  }
}

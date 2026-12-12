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
  const submitted = surveys.filter(row => row.submitted === 'true').length
  return {
    participants,
    issued: surveys.length,
    submitted,
    visits: tables.visits.filter(row => selected.has(row.participant_id)),
    errors: tables.errors.filter(row => selected.has(row.participant_id)),
    questions: summarizeQuestions(tables.questions, tables.answers.filter(row => selected.has(row.participant_id)), surveys),
  }
}

function summarizeQuestions(questions, answers, surveys) {
  const keyFor = row => JSON.stringify([row.survey_version, row.question_id])
  const answersByQuestion = groupRows(answers, keyFor)
  const versions = new Set(surveys.map(row => row.survey_version))
  return questions.filter(question => versions.has(question.survey_version))
    .sort((a, b) => a.survey_version.localeCompare(b.survey_version) || Number(a.position) - Number(b.position))
    .map(question => {
      const rows = answersByQuestion.get(keyFor(question)) ?? []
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

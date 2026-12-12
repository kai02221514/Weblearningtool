import { csvExports } from '../research-csv-schema.mjs'

const analysisVersions = csvExports.export.versions
const visibilityStates = new Set(['answered', 'unseen', 'unanswered', 'unsubmitted', 'not_applicable'])

function invalid(file, line, message) {
  throw new Error(`${file}${line == null ? '' : ` ${line}行目`} — ${message}`)
}

function csvRows(source, file) {
  const rows = []
  let row = []
  let field = ''
  let state = 'start'
  let line = 1
  let rowLine = 1

  const endField = () => {
    row.push(field)
    field = ''
    state = 'start'
  }

  const endRow = () => {
    endField()
    rows.push({ values: row, line: rowLine })
    row = []
  }

  // A BOM can be added by spreadsheet tools when the file is saved as UTF-8.
  for (let i = source.charCodeAt(0) === 0xfeff ? 1 : 0; i < source.length; i += 1) {
    const char = source[i]
    if (state === 'quoted') {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += char
          i += 1
        } else {
          state = 'closed'
        }
      } else {
        field += char
        if (char === '\n' || (char === '\r' && source[i + 1] !== '\n')) line += 1
      }
    } else if (char === ',') {
      endField()
    } else if (char === '\n' || char === '\r') {
      endRow()
      if (char === '\r' && source[i + 1] === '\n') i += 1
      line += 1
      rowLine = line
    } else if (char === '"' && state === 'start') {
      state = 'quoted'
    } else if (char === '"' || state === 'closed') {
      invalid(file, line, 'CSVの引用符が不正です。')
    } else {
      field += char
      state = 'plain'
    }
  }

  if (state === 'quoted') invalid(file, rowLine, '引用符が閉じていません。')
  if (row.length > 0 || state !== 'start') endRow()
  return rows
}

function readTable(files, table, fields) {
  const file = `${table}.csv`
  const source = files.get(file)
  if (typeof source !== 'string') invalid(file, null, '必要なCSVがありません。')
  const [header, ...rows] = csvRows(source, file)
  if (!header || header.values.length !== fields.length || header.values.some((field, index) => field !== fields[index])) {
    invalid(file, 1, 'ヘッダーがこの出力版と一致しません。')
  }
  return rows.map(({ values, line }) => {
    if (values.length !== fields.length) invalid(file, line, '列数がヘッダーと一致しません。')
    return { line, file, data: Object.fromEntries(fields.map((field, index) => [field, values[index]])) }
  })
}

function timestampIsValid(value) {
  const parts = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value)
  if (!parts || !Number.isFinite(Date.parse(value))) return false
  const midnight = new Date(`${parts[1]}T00:00:00Z`)
  return Number.isFinite(midnight.getTime()) && midnight.toISOString().slice(0, 10) === parts[1]
}

function check(record, condition, message) {
  if (!condition) invalid(record.file, record.line, message)
}

function makeIndex(records, ...fields) {
  const index = new Map()
  for (const record of records) {
    const values = fields.map(field => record.data[field])
    check(record, values.every(value => value.trim() !== ''), '照合キーが空欄です。')
    const key = JSON.stringify(values)
    check(record, !index.has(key), '照合キーが重複しています。')
    index.set(key, record)
  }
  return index
}

function reference(record, index, ...values) {
  const match = index.get(JSON.stringify(values))
  check(record, Boolean(match), '同じ出力内に対応する行がありません。参加者・版・IDをご確認ください。')
  return match
}

function positiveInteger(value) {
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
}

function booleanField(value) {
  return value === 'true' || value === 'false'
}

function readArray(record, field) {
  let value
  try {
    value = JSON.parse(record.data[field])
  } catch {
    invalid(record.file, record.line, `${field} が正しいJSONではありません。`)
  }
  check(record, Array.isArray(value), `${field} が配列ではありません。`)
  return value
}

function questionScale(record) {
  const scale = readArray(record, 'scale')
  const values = new Set()
  check(record, scale.length > 0, '尺度に選択肢がありません。')
  for (const option of scale) {
    check(record, option && Number.isFinite(option.value) && typeof option.label === 'string'
      && option.label.trim() !== '' && !values.has(option.value), '尺度の値またはラベルが不正です。')
    values.add(option.value)
  }
  return values
}

function inspectLearningRecords(tables, participants) {
  const displays = makeIndex(tables.displays, 'participant_id', 'display_id')
  const candidates = makeIndex(tables.candidates, 'participant_id', 'display_id', 'node_id')
  const visits = makeIndex(tables.visits, 'participant_id', 'visit_id')
  const stages = tables.visit_stages ?? []
  const errors = makeIndex(tables.errors, 'participant_id', 'error_id')
  makeIndex(tables.candidates, 'participant_id', 'display_id', 'position')
  const reached = makeIndex(stages, 'participant_id', 'visit_id', 'stage')
  const lastVisits = new Map()

  for (const record of [...tables.displays, ...tables.visits]) {
    reference(record, participants, record.data.participant_id)
  }
  for (const [records, column] of [[tables.displays, 'display_sequence'], [tables.visits, 'visit_sequence']]) {
    if (records[0]?.data[column] === undefined) continue
    makeIndex(records, 'participant_id', column)
    for (const record of records) check(record, positiveInteger(record.data[column]), '連番が正の整数ではありません。')
  }
  for (const record of tables.candidates) {
    const { participant_id, display_id, position, startable } = record.data
    reference(record, displays, participant_id, display_id)
    check(record, /^[1-3]$/.test(position) && booleanField(startable), '候補の表示順または開始可否が不正です。')
    check(record, readArray(record, 'reason_codes').every(code => typeof code === 'string' && code.trim() !== ''),
      '推薦理由コードが不正です。')
  }
  for (const record of tables.visits) {
    const { participant_id, display_id, node_id, entry, completed, visit_id, visit_sequence } = record.data
    check(record, node_id.trim() !== '' && ['recommendation', 'list', 'support'].includes(entry)
      && booleanField(completed) && (entry === 'recommendation') === (display_id !== ''), '履修の入口または完了状態が不正です。')
    if (display_id) reference(record, candidates, participant_id, display_id, node_id)
    // Match finish_survey_learning: each target uses the last eligible visit, regardless of CSV row order.
    if (visit_sequence === undefined) continue
    const language = node_id.split('-')[0]
    const targets = [`material_${language}`]
    if (reached.has(JSON.stringify([participant_id, visit_id, 'practice']))) targets.push(`practice_${language}`)
    if (reached.has(JSON.stringify([participant_id, visit_id, 'reflection']))) targets.push('reflection')
    for (const target of targets) {
      const key = JSON.stringify([participant_id, target])
      const last = lastVisits.get(key)
      if (!last || Number(visit_sequence) > Number(last.visit_sequence)) lastVisits.set(key, record.data)
    }
  }
  for (const record of stages) {
    const { participant_id, visit_id, stage } = record.data
    reference(record, visits, participant_id, visit_id)
    check(record, ['quiz', 'practice', 'reflection'].includes(stage), '履修の到達段階が不正です。')
  }
  for (const record of tables.errors) {
    const { participant_id, visit_id, error_code, origin, explanation_shown, review_shown } = record.data
    reference(record, visits, participant_id, visit_id)
    check(record, error_code.trim() !== '' && ['natural', 'seeded', 'unknown'].includes(origin)
      && booleanField(explanation_shown) && booleanField(review_shown), '実践エラーの記録が不正です。')
  }
  return { candidates, visits, errors, lastVisits }
}

function checkAnswerVisit(record, target, visits, lastVisits) {
  const { participant_id, survey_version, state, reference_visit_id } = record.data
  if (reference_visit_id === undefined) return // analysis/1 has no per-question visit column.
  if (reference_visit_id) reference(record, visits, participant_id, reference_visit_id)
  if (survey_version !== 'follow-up/1' && survey_version !== 'follow-up/2') return

  // References are fixed at issuance, including unanswered and unsubmitted questions.
  const needsVisit = survey_version === 'follow-up/2' && state !== 'not_applicable'
    && (target === 'reflection' || /^(material|practice)_(html|css|js)$/.test(target))
  if (!needsVisit) {
    check(record, !reference_visit_id, 'この設問の履修参照は空欄である必要があります。')
    return
  }
  check(record, reference_visit_id !== '', 'この設問に必要な履修参照がありません。')
  const last = lastVisits.get(JSON.stringify([participant_id, target]))
  check(record, reference_visit_id === last?.visit_id, '設問が対象とする最後の履修と履修参照が一致しません。')
}

function inspectSurveyRecords(tables, participants, { candidates, visits, errors, lastVisits }) {
  const surveys = makeIndex(tables.surveys, 'participant_id', 'survey_id')
  const questions = makeIndex(tables.questions, 'survey_version', 'question_id')
  makeIndex(tables.surveys, 'participant_id')
  makeIndex(tables.surveys, 'survey_id')
  makeIndex(tables.questions, 'survey_version', 'position')
  makeIndex(tables.answers, 'participant_id', 'survey_id', 'question_id')

  const scales = new Map()
  const questionsPerVersion = new Map()
  for (const record of tables.questions) {
    const { survey_version, position, question_text, target } = record.data
    check(record, positiveInteger(position) && question_text.trim() !== '' && target.trim() !== '', '設問の順序・文面・対象が不正です。')
    scales.set(record, questionScale(record))
    questionsPerVersion.set(survey_version, (questionsPerVersion.get(survey_version) ?? 0) + 1)
  }
  const answersPerSurvey = new Map()
  for (const record of tables.surveys) {
    const { participant_id, survey_version, display_id, node_id, visit_id, error_id, submitted } = record.data
    reference(record, participants, participant_id)
    check(record, booleanField(submitted) && questionsPerVersion.has(survey_version), '提出状態が不正か、評価票の設問定義がありません。')
    check(record, Boolean(display_id) === Boolean(node_id), '評価票の推薦表示と単元の参照が一致しません。')
    if (display_id) reference(record, candidates, participant_id, display_id, node_id)
    if (visit_id) {
      const visit = reference(record, visits, participant_id, visit_id).data
      check(record, visit.display_id === display_id && visit.node_id === node_id, '評価票と履修が同じ推薦を参照していません。')
    }
    if (error_id) reference(record, errors, participant_id, error_id)
  }

  for (const record of tables.answers) {
    const { participant_id, survey_id, survey_version, question_id, state, score } = record.data
    const survey = reference(record, surveys, participant_id, survey_id)
    check(record, survey.data.survey_version === survey_version, '回答と評価票の版が一致しません。')
    const question = reference(record, questions, survey_version, question_id)
    check(record, visibilityStates.has(state) && (state === 'not_applicable'
      || (state === 'unsubmitted') === (survey.data.submitted === 'false')), '回答と評価票の提出状態が一致しません。')
    checkAnswerVisit(record, question.data.target, visits, lastVisits)
    const validScore = state === 'answered'
      ? /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(score) && scales.get(question).has(Number(score))
      : score === ''
    check(record, validScore, '回答の数値が設問の尺度または回答状態と一致しません。')
    answersPerSurvey.set(survey, (answersPerSurvey.get(survey) ?? 0) + 1)
  }
  for (const record of tables.surveys) {
    check(record, answersPerSurvey.get(record) === questionsPerVersion.get(record.data.survey_version),
      '評価票の回答行が不足しています。未提出・対象外の設問にも状態行が必要です。')
  }
}

export function parseResearchDataset(files) {
  const manifest = readTable(files, 'manifest', analysisVersions['analysis/1'].manifest)
  if (manifest.length !== 1) invalid('manifest.csv', null, '出力情報が1件ではありません。')
  const { schema_version: version, exported_at: exportedAt } = manifest[0].data
  if (!Object.hasOwn(analysisVersions, version)) invalid('manifest.csv', 2, '対応する分析用出力版がありません。')
  if (!timestampIsValid(exportedAt)) invalid('manifest.csv', 2, '出力日時が不正です。')

  const layout = analysisVersions[version]
  const acceptedFiles = new Set(Object.keys(layout).map(table => `${table}.csv`))
  for (const name of files.keys()) {
    if (!acceptedFiles.has(name)) invalid('入力フォルダー', null, 'この出力版に含まれないファイルがあります。')
  }
  const tables = Object.fromEntries(Object.entries(layout).map(([table, fields]) => [
    table, table === 'manifest' ? manifest : readTable(files, table, fields),
  ]))
  const participants = makeIndex(tables.participants, 'participant_id')
  const learning = inspectLearningRecords(tables, participants)
  inspectSurveyRecords(tables, participants, learning)

  return { version, exportedAt, tables: Object.fromEntries(Object.entries(tables).map(([table, records]) => [
    table, records.map(record => record.data),
  ])) }
}

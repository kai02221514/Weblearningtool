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
  // The app-wide survey needs presence across all visits, never an individual anchor.
  const experiences = new Map(tables.participants.map(({ data }) => [data.participant_id, new Set()]))
  const firstNode = new Map()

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
    const reasons = readArray(record, 'reason_codes')
    check(record, reasons.every(code => typeof code === 'string' && code.trim() !== ''), '推薦理由コードが不正です。')
    if (startable === 'true') {
      const seen = experiences.get(participant_id)
      seen.add('recommendation')
      if (reasons.length) seen.add('reason')
    }
  }
  for (const record of tables.visits) {
    const { participant_id, display_id, node_id, entry, completed, visit_id, visit_sequence } = record.data
    check(record, node_id.trim() !== '' && ['recommendation', 'list', 'support'].includes(entry)
      && booleanField(completed) && (entry === 'recommendation') === (display_id !== ''), '履修の入口または完了状態が不正です。')
    if (display_id) reference(record, candidates, participant_id, display_id, node_id)
    const { list_display_id, recommendation_influence } = record.data
    if (list_display_id || recommendation_influence) {
      check(record, entry === 'list' && list_display_id && ['yes', 'no'].includes(recommendation_influence),
        '一覧からの選択理由と提示の記録が不正です。')
      const candidate = reference(record, candidates, participant_id, list_display_id, node_id)
      check(record, candidate.data.startable === 'true', '一覧から選んだ単元が開始可能な候補に含まれていません。')
    }
    // Visit order is unavailable on analysis/1.
    if (visit_sequence === undefined) continue
    const language = node_id.split('-')[0]
    const targets = [`material_${language}`]
    if (reached.has(JSON.stringify([participant_id, visit_id, 'practice']))) targets.push(`practice_${language}`)
    if (reached.has(JSON.stringify([participant_id, visit_id, 'reflection']))) targets.push('reflection')
    const seen = experiences.get(participant_id)
    seen.add('learning_started')
    if (entry === 'recommendation' && completed === 'true') seen.add('completed_recommendation')
    if (!firstNode.has(participant_id)) firstNode.set(participant_id, node_id)
    if (node_id !== firstNode.get(participant_id)) seen.add('first_visits')
    for (const target of targets) {
      seen.add(target)
      // Earlier forms need the last eligible visit regardless of CSV row order.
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
    if (origin !== 'unknown') {
      const seen = experiences.get(participant_id)
      if (explanation_shown === 'true') seen.add('explanation')
      if (review_shown === 'true') seen.add('review')
    }
  }
  return { candidates, visits, errors, lastVisits, experiences }
}

function checkAnswerVisit(record, target, visits, lastVisits) {
  const { participant_id, survey_version, state, reference_visit_id } = record.data
  if (reference_visit_id === undefined) return // analysis/1 has no per-question visit column.
  if (reference_visit_id) reference(record, visits, participant_id, reference_visit_id)
  const hasAnchors = ['follow-up/2', 'follow-up/3', 'follow-up/4', 'follow-up/5'].includes(survey_version)
  if (survey_version !== 'follow-up/1' && !hasAnchors) return

  // References are fixed at issuance, including unanswered and unsubmitted questions.
  const needsVisit = hasAnchors && state !== 'not_applicable'
    && (target === 'reflection' || /^(material|practice)_(html|css|js)$/.test(target))
  if (!needsVisit) {
    check(record, !reference_visit_id, 'この設問の履修参照は空欄である必要があります。')
    return
  }
  check(record, reference_visit_id !== '', 'この設問に必要な履修参照がありません。')
  const last = lastVisits.get(JSON.stringify([participant_id, target]))
  check(record, reference_visit_id === last?.visit_id, '設問が対象とする最後の履修と履修参照が一致しません。')
}

function inspectRouteReferences(tables, surveys, candidates, visits) {
  const refs = tables.route_references ?? []
  const start = 'initial_recommendation_fit'
  const sequence = 'learning_sequence_fit'
  makeIndex(refs, 'participant_id', 'survey_id', 'question_id', 'position')
  const byTicket = new Map()
  for (const record of refs) {
    const { participant_id, survey_id, question_id, position, node_id, display_id, visit_id } = record.data
    const ticket = reference(record, surveys, participant_id, survey_id)
    check(record, ticket.data.survey_version === 'follow-up/5' && [start, sequence].includes(question_id)
      && positiveInteger(position), '経路参照の票・設問・順序が不正です。')
    if (question_id === start) {
      const candidate = reference(record, candidates, participant_id, display_id, node_id).data
      check(record, !visit_id && position === '1' && candidate.startable === 'true'
        && !tables.candidates.some(({ data: c }) => c.participant_id === participant_id && c.display_id === display_id
          && c.startable === 'true' && +c.position < +candidate.position), '開始可能な最上位の候補と一致しません。')
    } else {
      const visit = reference(record, visits, participant_id, visit_id).data
      check(record, !display_id && visit.node_id === node_id, '初回履修と単元が一致しません。')
    }
    if (!byTicket.has(ticket)) byTicket.set(ticket, [])
    byTicket.get(ticket).push(record.data)
  }
  for (const ticket of tables.surveys.filter(r => r.data.survey_version === 'follow-up/5')) {
    const { participant_id, survey_id } = ticket.data
    const anchors = byTicket.get(ticket) ?? []
    const responses = tables.answers.filter(({ data: a }) => a.participant_id === participant_id && a.survey_id === survey_id)
    const ordered = tables.visits.map(r => r.data).filter(v => v.participant_id === participant_id)
      .sort((a, b) => +a.visit_sequence - +b.visit_sequence)
    const first = ordered.filter((v, i) => ordered.findIndex(other => other.node_id === v.node_id) === i)
    check(ticket, tables.route_references && ordered.every((v, i) => +v.visit_sequence === i + 1),
      '新版の参照明細または履修順が不足しています。')
    for (const id of [start, sequence]) {
      const answer = responses.find(r => r.data.question_id === id)?.data
      const selected = anchors.filter(r => r.question_id === id).sort((a, b) => +a.position - +b.position)
      check(ticket, answer && ['answered', 'unsubmitted', 'not_applicable'].includes(answer.state)
        && (answer.state !== 'not_applicable') === Boolean(selected.length), '追加設問の対象と参照が一致しません。')
      if (id === sequence) {
        check(ticket, selected.length === (first.length < 2 ? 0 : first.length)
          && selected.every((r, i) => +r.position === i + 1 && r.visit_id === first[i].visit_id),
        '発行時の順序と初回履修が一致しません。')
      }
    }
  }
}

function checkExperienceAnswer(record, target, seen) {
  const { state, reference_visit_id } = record.data
  check(record, reference_visit_id === '' && ['answered', 'unsubmitted', 'not_applicable'].includes(state),
    'アプリ全体の評価票に個別の履修参照または不正な回答状態があります。')
  const applicable = state !== 'not_applicable'
  // CSV has no assessment timestamp. A startable candidate is necessary, but
  // only the issuing database can tell whether it appeared after diagnosis.
  const matches = target === 'initial_recommendation'
    ? !applicable || seen.has('recommendation')
    : applicable === seen.has(target)
  check(record, matches, 'アプリ全体の設問の対象と学習記録が一致しません。')
}

function inspectSurveyRecords(tables, participants, { candidates, visits, errors, lastVisits, experiences }) {
  const surveys = makeIndex(tables.surveys, 'participant_id', 'survey_id')
  const questions = makeIndex(tables.questions, 'survey_version', 'question_id')
  makeIndex(tables.surveys, 'participant_id')
  makeIndex(tables.surveys, 'survey_id')
  makeIndex(tables.questions, 'survey_version', 'position')
  makeIndex(tables.answers, 'participant_id', 'survey_id', 'question_id')

  inspectRouteReferences(tables, surveys, candidates, visits)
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
    if (survey_version === 'follow-up/6') {
      check(record, !display_id && !node_id && !visit_id && !error_id, 'アプリ全体の評価票に個別の参照先があります。')
      check(record, questionsPerVersion.get(survey_version) === 20, 'アプリ全体の評価票には20問の設問定義が必要です。')
    }
    check(record, Boolean(display_id) === Boolean(node_id), '評価票の推薦表示と単元の参照が一致しません。')
    if (display_id) reference(record, candidates, participant_id, display_id, node_id)
    if (visit_id) {
      const visit = reference(record, visits, participant_id, visit_id).data
      check(record, visit.display_id === display_id && visit.node_id === node_id, '評価票と履修が同じ推薦を参照していません。')
    }
    if (error_id) {
      const error = reference(record, errors, participant_id, error_id).data
      if (['follow-up/4', 'follow-up/5'].includes(survey_version)) {
        check(record, ['natural', 'seeded'].includes(error.origin)
          && (error.explanation_shown === 'true' || error.review_shown === 'true'), '票が評価対象外のエラーを参照しています。')
      }
    }
  }

  for (const record of tables.answers) {
    const { participant_id, survey_id, survey_version, question_id, state, score } = record.data
    const survey = reference(record, surveys, participant_id, survey_id)
    check(record, survey.data.survey_version === survey_version, '回答と評価票の版が一致しません。')
    const question = reference(record, questions, survey_version, question_id)
    check(record, visibilityStates.has(state) && (state === 'not_applicable'
      || (state === 'unsubmitted') === (survey.data.submitted === 'false')), '回答と評価票の提出状態が一致しません。')
    if (['follow-up/4', 'follow-up/5'].includes(survey_version) && ['error_explanation', 'review_guidance'].includes(question_id)) {
      const errorId = survey.data.error_id
      const flag = question_id === 'error_explanation' ? 'explanation_shown' : 'review_shown'
      const shown = Boolean(errorId) && reference(record, errors, participant_id, errorId).data[flag] === 'true'
      check(record, shown === (state !== 'not_applicable'), 'エラー設問の対象と発行時の表示記録が一致しません。')
    }
    if (survey_version === 'follow-up/6') {
      checkExperienceAnswer(record, question.data.target, experiences.get(participant_id))
    } else {
      checkAnswerVisit(record, question.data.target, visits, lastVisits)
    }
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

function readManifest(files) {
  const manifest = readTable(files, 'manifest', analysisVersions['analysis/1'].manifest)
  if (manifest.length !== 1) invalid('manifest.csv', null, '出力情報が1件ではありません。')
  const { schema_version: version, exported_at: exportedAt } = manifest[0].data
  if (!timestampIsValid(exportedAt)) invalid('manifest.csv', 2, '出力日時が不正です。')

  return { version, exportedAt, manifest }
}

export function parseResearchDataset(files) {
  const { version, exportedAt, manifest } = readManifest(files)
  if (!Object.hasOwn(analysisVersions, version)) invalid('manifest.csv', 2, '対応する分析用出力版がありません。')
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

const metrics = csvExports['export-metrics'].versions['metrics/1']
const reflections = csvExports['export-reflections'].versions['reflections/1']
const layouts = { ...analysisVersions, 'metrics/1': metrics, 'reflections/1': reflections }
const knownFiles = new Set(Object.values(layouts).flatMap(layout => Object.keys(layout).map(key => key + '.csv')))

function inspectEvents(records) {
  makeIndex(records, 'participant_id', 'event_sequence')
  const occurrences = new Map()
  const sequence = new Map()
  for (const record of records.sort((a, b) => Number(a.data.event_sequence) - Number(b.data.event_sequence))) {
    const { participant_id, node_id, visit_id, kind, event_sequence, occurrence, checks,
      score, max_score, pass_score, passed, action, target } = record.data
    const key = JSON.stringify([participant_id, node_id, kind])
    sequence.set(participant_id, (sequence.get(participant_id) ?? 0) + 1)
    occurrences.set(key, (occurrences.get(key) ?? 0) + 1)
    check(record, event_sequence === String(sequence.get(participant_id)) && occurrence === String(occurrences.get(key)),
      '記録順または回数に欠落・重複があります。元の events.csv を選んでください。')
    check(record, kind === 'timer' ? !node_id && !visit_id : node_id.trim() && visit_id.trim(), '履修・単元が不正です。')
    const kinds = {
      quiz: ['score', 'max_score', 'pass_score', 'passed'], practice: ['checks'],
      hint: [], preference: ['action', 'target'], timer: ['action'],
    }
    check(record, Object.hasOwn(kinds, kind) && Object.values(kinds).flat()
      .every(field => !record.data[field] || kinds[kind].includes(field)), '記録の種類と内容が一致しません。')
    if (kind === 'quiz') {
      check(record, (score === '0' || positiveInteger(score)) && positiveInteger(max_score) && positiveInteger(pass_score)
        && +score <= +max_score && +pass_score <= +max_score && passed === String(+score >= +pass_score), '得点・合否が不正です。')
    } else if (kind === 'practice') {
      let results
      try { results = JSON.parse(checks) } catch { invalid(record.file, record.line, '実践判定のJSONが不正です。') }
      check(record, results && typeof results === 'object' && !Array.isArray(results) && Object.entries(results)
        .every(([id, state]) => id.trim() && ['detected', 'corrected', 'indeterminate'].includes(state)), '実践判定が不正です。')
    } else if (kind === 'preference') {
      check(record, action === 'select' ? target.trim() : ['keep', 'clear'].includes(action) && !target, '希望の指定が不正です。')
    } else if (kind === 'timer') {
      check(record, ['start', 'pause', 'resume', 'cancel', 'notice'].includes(action), 'タイマー操作が不正です。')
    }
  }
}

// File selection without a manifest is limited to independent supplemental tables.
export function parseBundle(files, folder) {
  const hasManifest = files.has('manifest.csv')
  const separate = files.has('reflections.csv') ? 'reflections/1' : 'metrics/1'
  if (!hasManifest && (folder || [...files.keys()].some(name => !Object.hasOwn(layouts[separate], name.slice(0, -4))))) {
    throw new Error('manifest.csv がありません。通常出力はフォルダーごと、追加記録は「CSVを選ぶ」からも読み込めます。')
  }
  const { version, exportedAt } = hasManifest ? readManifest(files) : { version: separate, exportedAt: null }
  if (Object.hasOwn(analysisVersions, version)) return parseResearchDataset(files)
  if (!Object.hasOwn(layouts, version)) throw new Error('manifest.csv の出力版に対応していません。')
  const layout = layouts[version]
  for (const name of files.keys()) {
    if (!Object.hasOwn(layout, name.slice(0, -4))) invalid(name, null, '別の出力が混在しています。フォルダーを分けてください。')
  }
  const tables = {}
  for (const [table, fields] of Object.entries(layout)) {
    if (table === 'manifest' || (!hasManifest && !files.has(table + '.csv'))) continue
    const rows = readTable(files, table, fields)
    if (table === 'events') inspectEvents(rows)
    if (table === 'diagnoses') {
      makeIndex(rows, 'participant_id')
      for (const row of rows) check(row, Object.values(row.data).every(value => value.trim()), '初回診断に空欄があります。')
    }
    if (table === 'comments') {
      makeIndex(rows, 'participant_id', 'survey_id')
      makeIndex(rows, 'survey_id')
    }
    if (table === 'activity') {
      makeIndex(rows, 'participant_id', 'visit_id', 'node_id', 'session_id')
      for (const row of rows) {
        const { seconds, measurement_version } = row.data
        check(row, measurement_version === 'active/1' && /^\d+(\.\d+)?$/.test(seconds)
          && Number.isSafeInteger(Math.round(Number(seconds) * 1000)), '計測版または秒数が不正です。')
      }
    }
    if (table === 'reflections') {
      makeIndex(rows, 'participant_id', 'node_id')
      for (const row of rows) check(row, readArray(row, 'concept_ids').every(id => typeof id === 'string'), '概念IDが不正です。')
    }
    tables[table] = rows.map(row => row.data)
  }
  return { version, exportedAt, tables }
}

export async function loadSelection(files, folder) {
  const directories = new Map()
  let total = 0
  let ignored = 0
  for (const file of files) {
    if (!knownFiles.has(file.name)) {
      ignored++
      continue
    }
    const key = folder ? file.webkitRelativePath.split('/').slice(0, -1).join('/') : ''
    if (!directories.has(key)) directories.set(key, new Map())
    const group = directories.get(key)
    if (group.has(file.name)) invalid(file.name, null, '同じ名前のCSVが複数あります。')
    group.set(file.name, file)
    total += file.size
    if (total > 16 * 1024 * 1024 || directories.size > 3) throw new Error('合計16 MiB以内で、出力の種類ごとに1フォルダーを選んでください。')
  }
  if (!directories.size) throw new Error('対応するCSVが見つかりません。管理コマンドの出力を選んでください。')
  const bundles = []
  for (const group of directories.values()) {
    const contents = new Map()
    for (const [name, file] of group) {
      try {
        contents.set(name, new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
      } catch { invalid(name, null, 'UTF-8のCSVを読み取れません。') }
    }
    const bundle = parseBundle(contents, folder)
    const family = bundle.version.split('/')[0]
    if (bundles.some(item => item.family === family)) throw new Error('同じ種類の出力が複数あります。最新のものだけを選んでください。')
    bundles.push({ ...bundle, family })
  }
  return { bundles, ignored }
}

export function combine(bundles) {
  const tables = Object.assign({}, ...bundles.map(bundle => bundle.tables))
  const ids = new Set(tables.participants?.map(row => row.participant_id))
  const visits = new Map(tables.visits?.map(row => [JSON.stringify([row.participant_id, row.visit_id]), row.node_id]))
  const submitted = new Map(tables.surveys?.filter(row => row.submitted === 'true').map(row => [row.participant_id, row.survey_id]))
  for (const name of ['diagnoses', 'events', 'activity', 'comments', 'reflections']) {
    for (const row of tables[name] ?? []) {
      const { participant_id: id, visit_id, node_id, survey_id } = row
      const key = JSON.stringify([id, visit_id])
      if (tables.participants && !ids.has(id) || visit_id && (tables.visits || visits.has(key)) && visits.get(key) !== node_id
        || survey_id && tables.surveys && submitted.get(id) !== survey_id) {
        invalid(name + '.csv', null, '参加者・履修・提出票が一致しません。同時期の最新出力を選んでください。')
      }
      if (visit_id) visits.set(key, node_id)
      ids.add(id)
    }
  }
  if (!tables.participants) tables.participants = Array.from(ids, participant_id => ({ participant_id }))
  return { bundles, tables }
}

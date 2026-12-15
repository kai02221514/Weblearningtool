import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { csvExports, writeExport } from '../research-csv-export.mjs'
import { parseResearchDataset, loadSelection } from './dataset.mjs'
import { analysisReports } from './analysis-export.mjs'
import { inspectionReport } from './insights.mjs'
import { reports, questionReport } from './reports.mjs'
import { summarize } from './summary.mjs'

const exportedAt = '2026-12-12T19:26:45.123456+00:00'
const questionText = 'HTMLの教材で、どこに「難しい」と感じましたか。\r\n見出し "と" 段落'
const scale = [{ value: 1, label: '易しかった' }, { value: 5, label: '難しかった' }]

function analysis(version = 'analysis/3') {
  const surveyVersion = version === 'analysis/1' ? 'follow-up/1' : 'follow-up/2'
  return {
    manifest: [{ schema_version: version, exported_at: exportedAt }],
    participants: [{ participant_id: 'participant-a' }, { participant_id: 'participant-b' }],
    displays: [{ participant_id: 'participant-a', display_id: 'display-a', route_version: 'route-spec/1.2',
      catalog_version: 'experiment-todo/v1', data_version: 'experiment-errors/v1', display_sequence: 1 }],
    candidates: [{ participant_id: 'participant-a', display_id: 'display-a', node_id: 'html-800', position: 1,
      startable: true, reason_codes: ['DIAGNOSIS_START'] }],
    visits: [{ participant_id: 'participant-a', visit_id: 'visit-a', node_id: 'html-800', entry: 'recommendation',
      display_id: 'display-a', completed: true, visit_sequence: 1,
      material_version: 'experiment-lessons/v1', question_set_version: 'quiz-html-800/v1.0' }],
    visit_stages: [{ participant_id: 'participant-a', visit_id: 'visit-a', stage: 'quiz' }],
    errors: [{ participant_id: 'participant-a', error_id: 'error-a', visit_id: 'visit-a',
      error_code: 'E_HTML_INVALID_NESTING', origin: 'natural', explanation_shown: true, review_shown: false }],
    surveys: [{ participant_id: 'participant-a', survey_id: 'survey-a', survey_version: surveyVersion,
      display_id: 'display-a', node_id: 'html-800', visit_id: 'visit-a', error_id: 'error-a', submitted: true },
    { participant_id: 'participant-b', survey_id: 'survey-b', survey_version: 'follow-up/1', submitted: false }],
    questions: [...new Set([surveyVersion, 'follow-up/1'])].map(survey_version => ({ survey_version,
      question_id: 'question-x', position: 1, question_text: questionText, target: 'material_html', scale,
      section: '教材・実践課題の難しさ' })),
    answers: [{ participant_id: 'participant-a', survey_id: 'survey-a', survey_version: surveyVersion,
      question_id: 'question-x', state: 'answered', score: 5, reference_visit_id: 'visit-a' },
    { participant_id: 'participant-b', survey_id: 'survey-b', survey_version: 'follow-up/1',
      question_id: 'question-x', state: 'unsubmitted' }],
  }
}

async function exportedFiles(dataset, spec = csvExports.export) {
  const temp = await mkdtemp(join(tmpdir(), 'research-viewer-'))
  try {
    const destination = join(temp, 'output')
    await writeExport(destination, dataset, spec)
    return new Map(await Promise.all((await readdir(destination)).map(async name => [
      name, await readFile(join(destination, name), 'utf8'),
    ])))
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

describe('parseResearchDataset', () => {
  it.each(['analysis/1', 'analysis/2', 'analysis/3'])('reads the real exporter format for %s', async version => {
    const files = await exportedFiles(analysis(version))
    const data = parseResearchDataset(files)
    expect(data.version).toBe(version)
    expect(data.exportedAt).toBe(exportedAt)
    expect(data.tables.manifest).toEqual([{ schema_version: version, exported_at: exportedAt }])
    expect(data.tables.questions[0]).toMatchObject({ question_text: questionText, scale: JSON.stringify(scale), position: '1' })
    expect(data.tables.answers[0]).toMatchObject({ state: 'answered', score: '5' })
    expect(data.tables.answers[1].score).toBe('')
    expect(data.tables.visits[0].completed).toBe('true')
    if (version === 'analysis/1') expect(data.tables.visit_stages).toBeUndefined()
    else expect(data.tables.visit_stages[0]).toMatchObject({ visit_id: 'visit-a', stage: 'quiz' })
    if (version === 'analysis/3') expect(data.tables.visits[0].material_version).toBe('experiment-lessons/v1')
    else expect(data.tables.visits[0].material_version).toBeUndefined()
  })

  it.each(['analysis/1', 'analysis/2', 'analysis/3'])('accepts an empty approved dataset for %s', async version => {
    const dataset = analysis(version)
    for (const table of Object.keys(dataset)) if (table !== 'manifest') dataset[table] = []
    expect(parseResearchDataset(await exportedFiles(dataset)).tables.participants).toEqual([])
  })

  it('accepts LF, a single UTF-8 BOM and a final line without a delimiter', async () => {
    const files = await exportedFiles(analysis())
    files.set('manifest.csv', '\ufeff' + files.get('manifest.csv').trimEnd().replaceAll('\r\n', '\n'))
    expect(parseResearchDataset(files).exportedAt).toBe(exportedAt)
  })

  it('rejects a missing table, unexpected CSV, duplicate headers and a non-analysis manifest', async () => {
    const files = await exportedFiles(analysis())
    const visits = files.get('visits.csv')
    files.delete('visits.csv')
    expect(() => parseResearchDataset(files)).toThrow('visits.csv')
    files.set('visits.csv', visits)
    files.set('reflections.csv', 'note\n')
    expect(() => parseResearchDataset(files)).toThrow('この出力版に含まれないファイル')
    files.delete('reflections.csv')
    files.set('visits.csv', visits.replace('node_id', 'visit_id'))
    expect(() => parseResearchDataset(files)).toThrow(/visits\.csv 1行目.*ヘッダー/)
    files.set('visits.csv', visits)
    files.set('manifest.csv', files.get('manifest.csv').replace('analysis/3', 'reflections/1'))
    expect(() => parseResearchDataset(files)).toThrow('対応する分析用出力版がありません')
  })

  it('rejects malformed CSV with a file and line', async () => {
    const files = await exportedFiles(analysis())
    files.set('participants.csv', 'participant_id\r\n"unterminated\r\n')
    expect(() => parseResearchDataset(files)).toThrow(/participants\.csv 2行目.*閉じていません/)
    files.set('participants.csv', 'participant_id\r\n"partial"continuation\r\n')
    expect(() => parseResearchDataset(files)).toThrow(/participants\.csv 2行目.*引用符/)
  })

  it('requires a valid ISO time from the manifest', async () => {
    const dataset = analysis()
    dataset.manifest[0].exported_at = '2026-02-30T00:00:00Z'
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/manifest\.csv 2行目.*出力日時が不正/)
  })

  it('rejects duplicate keys with source row', async () => {
    const dataset = analysis()
    dataset.participants.push(dataset.participants[0])
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/participants\.csv 4行目.*重複/)
  })

  it('rejects a cross-participant reference even if the foreign visit exists', async () => {
    const dataset = analysis()
    dataset.answers[1].reference_visit_id = 'visit-a'
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 3行目.*対応する行がありません/)
  })

  it.each([
    ['analysis/3', 'material_html', 'answered'],
    ['analysis/2', 'material_css', 'unanswered'],
    ['analysis/3', 'practice_js', 'unsubmitted'],
    ['analysis/2', 'reflection', 'unseen'],
  ])('requires the issued reference in %s for %s even when the state is %s', async (version, target, state) => {
    const dataset = analysis(version)
    dataset.questions[0].target = target
    dataset.surveys[0].submitted = state !== 'unsubmitted'
    Object.assign(dataset.answers[0], { state, score: state === 'answered' ? 5 : null, reference_visit_id: null })
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 2行目.*必要な履修参照/)
  })

  it('accepts a valid practice reference on an unsubmitted survey without visit edition fields', async () => {
    const dataset = analysis('analysis/2')
    dataset.questions[0].target = 'practice_html'
    dataset.visit_stages[0].stage = 'practice'
    dataset.surveys[0].submitted = false
    Object.assign(dataset.answers[0], { state: 'unsubmitted', score: null })
    expect(parseResearchDataset(await exportedFiles(dataset)).tables.answers[0].reference_visit_id).toBe('visit-a')
  })

  it.each([
    ['material_css', 'not_applicable'],
    ['recommendation', 'answered'],
    ['learning_started', 'answered'],
  ])('requires an empty visit column for %s in state %s', async (target, state) => {
    const dataset = analysis()
    dataset.questions[0].target = target
    Object.assign(dataset.answers[0], { state, score: state === 'answered' ? 5 : null })
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 2行目.*履修参照は空欄/)
    dataset.answers[0].reference_visit_id = null
    expect(parseResearchDataset(await exportedFiles(dataset)).tables.answers[0].reference_visit_id).toBe('')
  })

  it('keeps per-question references empty on a legacy survey in a current export', async () => {
    const dataset = analysis()
    dataset.questions[1].target = 'recommendation'
    dataset.visits.push({ participant_id: 'participant-b', visit_id: 'visit-b',
      node_id: 'html-810', entry: 'list', completed: false, visit_sequence: 1 })
    expect(parseResearchDataset(await exportedFiles(dataset)).tables.answers[1].reference_visit_id).toBe('')
    dataset.answers[1].reference_visit_id = 'visit-b'
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 3行目.*履修参照は空欄/)
  })

  it.each(['material_js', 'practice_html', 'reflection'])('rejects a visit without the language or stage for %s', async target => {
    const dataset = analysis()
    dataset.questions[0].target = target
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 2行目.*最後の履修/)
  })

  it('uses visit sequence to distinguish the last material, practice and reflection visits', async () => {
    const dataset = analysis()
    const participant_id = 'participant-a'
    dataset.visits.unshift({ participant_id, visit_id: 'newer', visit_sequence: 10,
      node_id: 'html-810', entry: 'list', completed: false })
    dataset.visit_stages.push({ participant_id, visit_id: 'visit-a', stage: 'practice' },
      { participant_id, visit_id: 'visit-a', stage: 'reflection' })
    const stale = await exportedFiles(dataset)
    expect(() => parseResearchDataset(stale)).toThrow(/answers\.csv 2行目.*最後の履修/)

    dataset.answers[0].reference_visit_id = 'newer'
    for (const [target, state] of [['practice_html', 'unanswered'], ['reflection', 'unseen']]) {
      dataset.questions.push({ ...dataset.questions[0], question_id: target, target, position: dataset.questions.length })
      dataset.answers.push({ ...dataset.answers[0], question_id: target, state, score: null, reference_visit_id: 'visit-a' })
    }
    const { answers } = parseResearchDataset(await exportedFiles(dataset)).tables
    expect(answers.map(row => row.reference_visit_id)).toEqual(['newer', '', 'visit-a', 'visit-a'])
  })

  it('rejects an answer for a different registered survey version', async () => {
    const dataset = analysis()
    dataset.answers[0].survey_version = 'follow-up/1'
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/answers\.csv 2行目.*評価票の版が一致しません/)
  })

  it('rejects a shortened CSV even if every remaining answer has valid references', async () => {
    const dataset = analysis()
    dataset.answers.pop()
    const files = await exportedFiles(dataset)
    expect(() => parseResearchDataset(files)).toThrow(/surveys\.csv 3行目.*回答行が不足/)
  })

  it('rejects duplicate scale entries, invalid state, and an answer outside its scale', async () => {
    const duplicateScale = analysis()
    duplicateScale.questions[0].scale = [scale[0], scale[0]]
    const duplicateFiles = await exportedFiles(duplicateScale)
    expect(() => parseResearchDataset(duplicateFiles)).toThrow(/questions\.csv 2行目.*尺度/)

    const invalidState = analysis()
    invalidState.answers[0].state = 'invalid'
    const stateFiles = await exportedFiles(invalidState)
    expect(() => parseResearchDataset(stateFiles)).toThrow(/answers\.csv 2行目.*提出状態/)

    const invalidScore = analysis()
    invalidScore.answers[0].score = 3
    const scoreFiles = await exportedFiles(invalidScore)
    expect(() => parseResearchDataset(scoreFiles)).toThrow(/answers\.csv 2行目.*数値/)
  })
})

it('研究者用コマンドの metrics/1 で空欄、改行、判定JSON、小数秒を読み込む', async () => {
  const participant_id = 'a'
  const visit = { participant_id, visit_id: 'v', node_id: 'css-811' }
  const output = await exportedFiles({
    manifest: [{ schema_version: 'metrics/1', exported_at: exportedAt }],
    diagnoses: [{ participant_id, programming_experience: 'no', rule_confidence: 'low', knowledge_concept: 'roles_unknown' }],
    events: [{ ...visit, event_sequence: 1, kind: 'quiz', occurrence: 1, score: 0, max_score: 3, pass_score: 2, passed: false },
      { ...visit, event_sequence: 2, kind: 'practice', occurrence: 1, checks: { E_EXP_CSS_DECLARATION_SEPARATOR: 'detected' } }],
    activity: [{ ...visit, session_id: 's', measurement_version: 'active/1', seconds: 0.125 }],
    comments: [{ participant_id, survey_id: 'form', feedback: questionText }, { participant_id: 'b', survey_id: 'empty', feedback: null }],
  }, csvExports['export-metrics'])
  const files = Array.from(output, ([name, csv]) => {
    const blob = new Blob([csv])
    return { name, size: blob.size, webkitRelativePath: 'metrics/' + name, arrayBuffer: () => blob.arrayBuffer() }
  })
  const { bundles: [{ tables }] } = await loadSelection(files, true)
  expect(tables.comments.map(row => row.feedback)).toEqual([questionText, ''])
  expect(tables.activity[0].seconds).toBe('0.125')
  expect(tables.events[0].score).toBe('0')
  expect(tables.events[1].checks).toContain('detected')
})

it('改訂版でも振り返りが参照する履修を検証し、別の履修を混ぜない', async () => {
  const data = analysis()
  for (const table of ['surveys', 'questions', 'answers']) data[table][0].survey_version = 'follow-up/3'
  data.questions[0].target = 'reflection'
  data.questions[0].question_id = data.answers[0].question_id = 'reflection_future_practice'
  data.visit_stages.push({ participant_id: 'participant-a', visit_id: 'visit-a', stage: 'reflection' })
  expect(parseResearchDataset(await exportedFiles(data)).tables.answers[0].reference_visit_id).toBe('visit-a')
  data.answers[0].reference_visit_id = ''
  const files = await exportedFiles(data)
  expect(() => parseResearchDataset(files)).toThrow('履修参照')
})

it('checks v4 support eligibility and the reference origin on the same participant', async () => {
  const data = analysis()
  for (const table of ['surveys', 'questions', 'answers']) data[table][0].survey_version = 'follow-up/4'
  Object.assign(data.questions[0], { question_id: 'error_explanation', target: 'explanation' })
  Object.assign(data.answers[0], { question_id: 'error_explanation', reference_visit_id: '' })
  data.errors[0].origin = 'seeded'
  expect(parseResearchDataset(await exportedFiles(data)).tables.surveys[0].error_id).toBe('error-a')
  data.errors[0].origin = 'unknown'
  const unknown = await exportedFiles(data)
  expect(() => parseResearchDataset(unknown)).toThrow(/対象外のエラー/)
  data.surveys[0].error_id = ''
  const missing = await exportedFiles(data)
  expect(() => parseResearchDataset(missing)).toThrow(/表示記録/)
})

function listAnalysis() {
  const data = analysis('analysis/5')
  data.surveys = []
  data.questions = []
  data.answers = []
  data.route_references = []
  data.visits.push({ ...data.visits[0], visit_sequence: 2, visit_id: 'repeat', entry: 'list', display_id: null,
    list_display_id: 'display-a', recommendation_influence: 'yes' })
  return data
}

it('analysis/5 の一覧経由の申告を往復し、旧出力では申告を補わない', async () => {
  const data = listAnalysis()
  data.visits.push({ ...data.visits[1], visit_sequence: 3, visit_id: 'third', recommendation_influence: 'no' })
  const files = await exportedFiles(data)
  expect(files.get('visits.csv').split('\r\n')[0]).toMatch(/,list_display_id,recommendation_influence$/)
  const visits = parseResearchDataset(files).tables.visits
  expect(visits.map(v => [v.entry, v.display_id, v.list_display_id, v.recommendation_influence])).toEqual([
    ['recommendation', 'display-a', '', ''], ['list', '', 'display-a', 'yes'], ['list', '', 'display-a', 'no'],
  ])
  data.manifest[0].schema_version = 'analysis/4'
  const old = parseResearchDataset(await exportedFiles(data)).tables.visits
  expect(old[1]).not.toHaveProperty('recommendation_influence')
  expect(old[1]).not.toHaveProperty('list_display_id')
})

it.each([
  ['不明な回答', { recommendation_influence: 'maybe' }], ['回答欠落', { recommendation_influence: '' }],
  ['提示欠落', { list_display_id: '' }], ['別人', { participant_id: 'participant-b' }],
  ['別単元', { node_id: 'js-910' }], ['支援', { entry: 'support' }],
  ['推薦欄', { entry: 'recommendation', display_id: 'display-a' }], ['前提待ち', {}],
])('一覧の選択理由の不正な照合を拒否する（%s）', async (name, change) => {
  const data = listAnalysis()
  Object.assign(data.visits[1], change)
  if (name === '前提待ち') data.candidates[0].startable = false
  const files = await exportedFiles(data)
  expect(() => parseResearchDataset(files)).toThrow(/visits\.csv 3行目/)
})

it('新版は開始候補と経路を本人の発行票に限って照合し、旧票と一緒に読める', async () => {
  const data = analysis('analysis/4')
  const start = 'initial_recommendation_fit'
  const sequence = 'learning_sequence_fit'
  const version = 'follow-up/5'
  for (const table of ['surveys', 'questions', 'answers']) data[table][0].survey_version = version
  Object.assign(data.questions[0], { question_id: start, target: 'initial_recommendation' })
  Object.assign(data.answers[0], { question_id: start, reference_visit_id: '' })
  data.questions.push({ ...data.questions[0], position: 2, question_id: sequence, target: 'first_visits' })
  data.answers.push({ ...data.answers[0], question_id: sequence })
  data.visits.push({ ...data.visits[0], visit_sequence: 2, visit_id: 'repeat', entry: 'list', display_id: '' },
    { ...data.visits[0], visit_sequence: 3, visit_id: 'b', node_id: 'css-811', entry: 'list', display_id: '' })
  const base = { participant_id: 'participant-a', survey_id: 'survey-a', position: 1, node_id: 'html-800' }
  data.route_references = [{ ...base, question_id: start, display_id: 'display-a' },
    { ...base, question_id: sequence, visit_id: 'visit-a' },
    { ...base, question_id: sequence, visit_id: 'b', node_id: 'css-811', position: 2 }]
  const { tables } = parseResearchDataset(await exportedFiles(data))
  expect(tables.route_references).toHaveLength(3)
  expect(tables.surveys).toHaveLength(2)
  data.route_references[1].visit_id = 'repeat'
  const repeated = await exportedFiles(data)
  expect(() => parseResearchDataset(repeated)).toThrow('初回履修')
  data.route_references[1].participant_id = 'participant-b'
  const foreign = await exportedFiles(data)
  expect(() => parseResearchDataset(foreign)).toThrow('対応する行')
  data.route_references = []
  const missing = await exportedFiles(data)
  expect(() => parseResearchDataset(missing)).toThrow('対象と参照')
})

function experienceDataset(mixed = false) {
  const data = analysis(mixed ? 'analysis/4' : 'analysis/3')
  const survey_version = 'follow-up/6'
  const ticket = { participant_id: 'participant-a', survey_id: 'survey-a', survey_version }
  const questions = [
    ['app_usability', 'learning_started'], ['initial_recommendation_fit', 'initial_recommendation'],
    ['next_clarity', 'recommendation'], ['reason_understanding', 'reason'],
    ['recommendation_acceptance', 'recommendation'], ['reason_acceptance', 'reason'],
    ['timing_fit', 'completed_recommendation'], ['learning_sequence_fit', 'first_visits'],
    ...['material', 'practice'].flatMap(kind => ['html', 'css', 'js'].map(language =>
      [kind + '_difficulty_' + language, kind + '_' + language])),
    ['error_explanation', 'explanation'], ['review_guidance', 'review'],
    ['reflection_understanding', 'reflection'], ['reflection_future_practice', 'reflection'],
    ['continuation_intent', 'learning_started'], ['learning_continuation_intent', 'learning_started'],
  ]
  data.surveys = [{ ...ticket, submitted: true }]
  data.questions = questions.map(([question_id, target], i) => ({
    survey_version, question_id, target, position: i + 1, question_text: question_id, scale,
  }))
  data.answers = questions.map(([question_id]) => ({ ...ticket, question_id, state: 'answered', score: 5 }))
  const { participant_id } = ticket
  for (const [i, node_id] of ['html-910', 'css-911', 'js-910'].entries()) {
    const visit_id = 'v' + i
    data.visits.push({ participant_id, visit_id, node_id, entry: 'list', completed: true, visit_sequence: i + 2 })
    data.visit_stages.push({ participant_id, visit_id, stage: 'practice' })
  }
  data.visit_stages.push({ participant_id, visit_id: 'v0', stage: 'reflection' })
  // The explanation and review were encountered on different visits.
  data.errors.push({ ...data.errors[0], error_id: 'review', visit_id: 'v1', origin: 'seeded',
    explanation_shown: false, review_shown: true })
  if (mixed) {
    const old = { participant_id: 'participant-b', survey_id: 'survey-b', survey_version: 'follow-up/5' }
    data.route_references = []
    data.surveys.push({ ...old, submitted: false })
    for (const question of data.questions.filter(q => ['initial_recommendation', 'first_visits', 'explanation'].includes(q.target))) {
      data.questions.push({ ...question, survey_version: old.survey_version })
      data.answers.push({ ...old, question_id: question.question_id, state: 'not_applicable' })
    }
  }
  return data
}

it.each([false, true])('アプリ全体の20問を個別参照なしで読み、支援の回答を由来や旧票と混ぜない（旧票あり %s）', async mixed => {
  const { tables } = parseResearchDataset(await exportedFiles(experienceDataset(mixed)))
  const list = reports(tables)
  const find = id => list.find(r => r.id === id)
  const refs = find('references').rows.filter(r => r[0] === 'participant-a')
  expect(refs).toHaveLength(20)
  for (const row of refs) {
    expect(row[6]).toBe('アプリ全体')
    expect([row[5], ...row.slice(7, 18)].every(value => value == null || value === '')).toBe(true)
  }
  const people = find('comparison')
  expect(people.rows[0][people.fields.indexOf('アプリの使いやすさ・点数')]).toBe('5')
  expect(people.rows[0][people.fields.indexOf('発行時の初回開始順')]).toBe('アプリ全体')
  expect(people.rows[0][people.fields.indexOf('参照エラーID')]).toBe('個別参照なし')
  expect(find('revised').rows[0].slice(1, 5)).toEqual(['5', '5', '5', '5'])
  const items = summarize(tables, {}).questions.filter(q => q.question_id === 'error_explanation')
  const app = items.filter(q => q.survey_version === 'follow-up/6')
  expect(app).toMatchObject([{ applicable: 1, counts: { answered: 1 }, median: 5 }])
  expect(app[0].originLabel).toBeUndefined()
  expect(questionReport(items).rows.filter(row => row[0] === 'follow-up/6')).toHaveLength(scale.length)
  if (mixed) expect(items.find(q => q.originLabel === '参照なし').counts.not_applicable).toBe(1)
})

it('analysis/5 で一覧「はい」と推薦欄を分け、未提出の新票も完了確認に含めて版別のCSVを作る', async () => {
  const data = experienceDataset(true)
  data.manifest[0].schema_version = 'analysis/5'
  Object.assign(data.visits[0], { entry: 'list', display_id: '', list_display_id: 'display-a', recommendation_influence: 'yes' })
  data.surveys[0].submitted = false
  for (const answer of data.answers.filter(a => a.survey_version === 'follow-up/6')) {
    answer.state = answer.question_id === 'timing_fit' ? 'not_applicable' : 'unsubmitted'
    answer.score = null
  }
  const { tables } = parseResearchDataset(await exportedFiles(data))
  const inspection = inspectionReport(tables)
  expect(Object.fromEntries(inspection.totals)).toMatchObject({ 完了確認: 2, 発行: 2, 提出: 0 })
  const files = analysisReports(tables)
  const participant = files.find(r => r.id === 'participants')
  expect(participant.rows[0][participant.fields.indexOf('推薦欄から')]).toBe(0)
  expect(participant.rows[0][participant.fields.indexOf('一覧・はい')]).toBe(1)
  const forms = files.filter(r => r.id.startsWith('survey-'))
  expect(forms.map(r => r.rows.map(row => row[1]))).toEqual([['follow-up/5'], ['follow-up/6']])
  const app = forms[1]
  expect(app.rows[0][app.fields.indexOf('Q7・状態')]).toBe('対象外')
  expect(app.rows[0][app.fields.indexOf('Q20・状態')]).toBe('提出前')
  expect(app.rows[0][app.fields.indexOf('Q20・点数')]).toBe('')
})

it('アプリ全体の票に推薦・エラー・履修・経路の個別参照や旧版の無回答を混入させない', async () => {
  for (const mutate of [
    data => { data.surveys[0].error_id = 'error-a' },
    data => Object.assign(data.surveys[0], { display_id: 'display-a', node_id: 'html-800' }),
    data => { data.answers[8].reference_visit_id = 'visit-a' },
    data => data.route_references.push({ ...data.answers[1], position: 1, display_id: 'display-a', node_id: 'html-800' }),
    data => Object.assign(data.answers[0], { state: 'unanswered', score: null }),
    data => { data.questions.splice(19, 1); data.answers.splice(19, 1) },
  ]) {
    const data = experienceDataset(true)
    mutate(data)
    const files = await exportedFiles(data)
    expect(() => parseResearchDataset(files)).toThrow(/アプリ全体|経路参照/)
  }
})

it('利用期間中の表示・選択・到達の有無で対象外と未提出を分ける', async () => {
  const data = experienceDataset()
  data.surveys[0].submitted = false
  data.candidates[0].reason_codes = []
  data.visits[0].completed = false
  data.errors[1].origin = 'unknown'
  data.visit_stages = data.visit_stages.filter(row => row.visit_id !== 'v1')
  for (const row of data.answers) Object.assign(row, { state: 'unsubmitted', score: null })
  const missing = await exportedFiles(data)
  expect(() => parseResearchDataset(missing)).toThrow('設問の対象と学習記録')
  const absent = ['reason_understanding', 'reason_acceptance', 'timing_fit', 'review_guidance', 'practice_difficulty_css']
  for (const row of data.answers) if (absent.includes(row.question_id)) row.state = 'not_applicable'
  const { tables } = parseResearchDataset(await exportedFiles(data))
  expect(tables.answers.filter(a => a.state === 'unsubmitted')).toHaveLength(15)
  expect(tables.answers.find(a => a.question_id === 'material_difficulty_css').state).toBe('unsubmitted')
})

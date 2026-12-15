import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { expect, it } from 'vitest'
import { tenStack } from '../ten-stack.mjs'
import { combine } from './dataset.mjs'
import { reports } from './reports.mjs'
import { fetchResearch, ViewerError } from './supabase.mjs'

const families = ['analysis', 'metrics', 'reflections']
const material = 'experiment-lessons/ten-v1'
const separator = 'E_EXP_CSS_DECLARATION_SEPARATOR'
// A valid route through the form branch first. Chapter 10 finishes while both CSS chapters remain.
const order = ['html-910', 'html-980', 'js-910', 'js-920', 'html-940', 'js-930', 'js-940', 'css-911', 'css-912']
const editorChecks = {
  'html-910': [], 'html-940': [], 'html-980': ['E_EXP_FORM_INPUT_NAME'],
  'css-911': [separator], 'js-910': ['E_EXP_JS_DOM_SELECTOR'],
  'js-920': ['E_EXP_JS_EVENT_BINDING', 'E_EXP_JS_PREVENT_DEFAULT'],
  'js-930': ['E_EXP_JS_FORMDATA_KEY', 'E_EXP_JS_HTML_OUTPUT'],
}

function loginDetails() {
  return { email: 'ten-api-' + randomUUID() + '@example.invalid', password: 'Synthetic-' + randomUUID() + '!' }
}

function makeClient(origin, key) {
  return createClient(origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => {
      if (new URL(url).origin !== origin) throw new Error('Unexpected test endpoint')
      return fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(15000) })
    } },
  })
}

// Do not print Supabase objects, credentials, notes or submitted answers on failure.
async function rpc(client, name, args = {}, expectedError) {
  const { error, data, status } = await client.rpc(name, args)
  if (expectedError ? error?.code !== expectedError : error) {
    throw new Error(name + ' unexpected result (HTTP ' + status + ')')
  }
  return data
}

async function session({ origin, key }, { login, id }, callback) {
  const client = makeClient(origin, key)
  const { data, error } = await client.auth.signInWithPassword(login)
  if (error || data.user?.id !== id) throw new Error('Synthetic sign-in failed')
  try {
    return await callback(client)
  } finally {
    await client.auth.signOut({ scope: 'local' })
  }
}

const displayName = '藤色のペンギン'

function postSignup({ origin, key }, login, researchConsent) {
  return fetch(origin + '/functions/v1/make-server-f3d88633/signup', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...login, displayName, researchConsent }),
  })
}

async function register(config, reflections, login = loginDetails()) {
  const researchConsent = reflections === undefined ? undefined
    : { version: 'follow-up-consent/6', reflections, catalog: 'experiment-ten/v1' }
  const response = await postSignup(config, login, researchConsent)
  expect(response.status).toBe(200)
  const { userId: id, emailConfirmationRequired } = await response.json()
  if (!/^[0-9a-f-]{36}$/.test(id) || emailConfirmationRequired !== false) throw new Error('Signup not confirmed')
  return { id, login, displayName, note: '一覧を消す行を見直す。' + randomUUID().slice(0, 8) }
}

async function saveNote(client, note) {
  const record = await rpc(client, 'complete_unit_with_metacognition', {
    p_node_id: 'js-940', p_version: 'metacognition/experiment-ten-v1',
    p_concept_ids: ['redraw'], p_note: note,
  })
  expect(record?.note === note).toBe(true)
}

async function course(client, { note }, revisitCss) {
  const { metrics_scope: p_scope, needs_initial_assessment } = await rpc(client, 'get_experiment_progress')
  expect(needs_initial_assessment).toBe(true)
  await rpc(client, 'answer_initial_assessment', {
    p_scope, p_programming_experience: 'yes', p_rule_confidence: 'partial', p_knowledge_concept: 'roles_correct',
  })
  const event = (p_kind, p_id, p_data) => rpc(client, 'log_experiment_survey_event', { p_kind, p_id, p_data })
  const metric = (p_visit, p_kind, p_data) => rpc(client, 'record_learning_metric', {
    p_id: randomUUID(), p_scope, p_visit, p_kind, p_data,
  })
  async function start(node_id, entry, display_id) {
    const visit = randomUUID()
    await event('start', visit, { node_id, entry, display_id,
      material_version: !revisitCss && ['css-912', 'js-940'].includes(node_id) ? 'experiment-lessons/ten-v2' : material,
      question_set_version: 'quiz-' + node_id + '/v1.0' })
    return visit
  }

  const display = randomUUID()
  await event('display', display, {
    catalog_version: 'experiment-ten/v1', route_version: 'route-spec/1.2', data_version: 'experiment-ten-errors/v1',
    candidates: [{ node_id: order[0], position: 1, startable: true, reasons: ['DIAGNOSIS_START'] }],
  })
  const finalPractice = {}
  for (const node of revisitCss ? [...order, 'css-911'] : order) {
    let visit = node === order[0] ? await start(node, 'recommendation', display) : await start(node, 'list')
    await event('stage', visit, { stage: 'quiz' })
    await metric(visit, 'quiz', { score: 2, passed: true, max_score: 3, pass_score: 2 })
    await event('stage', visit, { stage: 'practice' })
    if (node === 'css-911' && !revisitCss) {
      await metric(visit, 'practice', { [separator]: 'detected' })
      await event('error', randomUUID(), { visit_id: visit, origin: 'seeded', error_code: separator,
        explanation_shown: true, review_shown: true })
      visit = await start(node, 'support')
      await event('stage', visit, { stage: 'practice' })
    }
    if (editorChecks[node]) {
      await metric(visit, 'practice', Object.fromEntries(editorChecks[node].map(code => [code, 'corrected'])))
    }
    finalPractice[node.split('-')[0]] = visit
    await event('stage', visit, { stage: 'reflection' })
    if (node === 'js-940') await saveNote(client, note)
    await event('complete', visit, {})
    if (node === 'css-911' && !revisitCss) {
      await rpc(client, 'finish_experiment_learning', {}, 'PT409')
      expect((await rpc(client, 'get_experiment_progress')).survey_issued).toBe(false)
    }
  }
  const progress = await rpc(client, 'get_experiment_progress')
  expect(progress.completed_node_ids).toEqual([...order].sort())
  const form = await rpc(client, 'finish_experiment_learning')
  expect((await rpc(client, 'finish_experiment_learning')).id === form.id).toBe(true)
  expect(form.version).toBe('follow-up/5')
  expect(form.initial_node_id).toBe('html-910')
  expect(form.sequence_node_ids).toEqual(order)
  const practice = Object.fromEntries(form.questions.filter(q => q.id.startsWith('practice_difficulty_'))
    .map(q => [q.id, q.reference_node_id]))
  expect(practice).toEqual({ practice_difficulty_html: 'html-940', practice_difficulty_js: 'js-940',
    practice_difficulty_css: revisitCss ? 'css-911' : 'css-912' })
  const ratings = Object.fromEntries(form.questions.filter(q => q.available).map(q => [q.id, 4]))
  expect(Object.keys(ratings)).toHaveLength(revisitCss ? 17 : 19)
  if (!revisitCss) {
    expect(form.error_code).toBe(separator)
    expect(form.error_origin).toBe('seeded')
    await rpc(client, 'submit_experiment_survey', { p_id: form.id, p_answers: { next_clarity: 4 } }, '22023')
    await rpc(client, 'submit_experiment_survey', {
      p_id: form.id, p_answers: { ...ratings, _feedback: '合成コメント' },
    })
  }
  return { ticket: form.id, ratings, finalPractice }
}

function assertReports(tables, subject, expected, submitted) {
  const list = reports(tables)
  function rows(name) {
    const report = list.find(item => item.id === name)
    return report.rows.filter(row => row[0] === subject).map(row =>
      Object.fromEntries(report.fields.map((field, index) => [field, row[index]])))
  }
  const [person] = rows('comparison')
  expect(person['完了単元数']).toBe(9)
  expect(person['再訪数']).toBe(1)
  expect(person['発行時の初回開始順']).toBe(order.join(' → '))
  expect(person['状況']).toBe(submitted ? '提出済み' : '未提出')
  const format = submitted ? 'コード編集' : '選択式'
  expect(rows('units').filter(row => row['実践判定'] === format + '・判定収集なし')).toHaveLength(2)
  const refs = rows('references')
  for (const language of ['html', 'css', 'js']) {
    const row = refs.find(r => r['設問ID'] === 'practice_difficulty_' + language)
    const guided = language === 'js' && !submitted
    expect(row['参照内容']).toContain(guided ? '（選択式）' : '（コード編集）')
    expect(row['履修ID'] === expected.finalPractice[language]).toBe(true)
  }
  if (submitted) {
    const [repair] = rows('repairs')
    expect(repair['主判定']).toBe('後続判定なし')
    expect(repair['補足判定']).toBe('条件達成')
  }
  const metrics = tables.events.filter(event => event.participant_id === subject)
  expect(metrics.filter(e => e.kind === 'practice').length).toBe(8)
  expect(metrics.some(e => e.kind === 'practice' && !editorChecks[e.node_id])).toBe(false)
}

it.skipIf(!process.env.WLT_TEN_TEST_WORKDIR)('TEN-02: the private ten-chapter stack separates personal work, research consent and withdrawal', async () => {
  const { origin, key, adminKey, sql } = tenStack()
  if (sql('select count(*) from experiment_private.research_operators;') !== '0') {
    throw new Error('Expected no operator in the disposable test project')
  }
  const config = { origin, key }
  expect(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)).toBe(true)
  const anonymous = makeClient(origin, key)
  expect(await rpc(anonymous, 'experiment_catalog_version')).toBe('experiment-ten/v1')
  await rpc(anonymous, 'get_experiment_progress', {}, '42501')

  // An older open tab still sends /6 without the catalog. This valid legacy
  // shape reaches Auth but its insert must roll back on the ten-chapter DB.
  const login = loginDetails()
  const old = { version: 'follow-up-consent/6', reflections: true }
  const current = { ...old, catalog: 'experiment-ten/v1' }
  for (const invalid of [
    { ...current, version: 'follow-up-consent/5' }, { ...current, catalog: 'experiment-ten/v0' },
    { ...current, extra: true }, { ...old, other: true },
  ]) {
    expect((await postSignup(config, login, invalid)).status).toBe(400)
  }
  expect((await postSignup(config, login, old)).status).toBe(500)
  // Reusing the same address proves no account was left behind.
  const personal = await register(config, undefined, login)
  await session(config, personal, async client => {
    await rpc(client, 'get_experiment_progress', {}, '42501')
    await saveNote(client, personal.note)
  })
  expect(sql(`select count(*) from experiment_private.participants where user_id='${personal.id}';`)).toBe('0')

  const shared = await register(config, true)
  const basic = await register(config, false)
  const full = await session(config, shared, client => course(client, shared, false))
  const pending = await session(config, basic, client => course(client, basic, true))
  await session(config, shared, async client => {
    const restored = await rpc(client, 'get_experiment_survey')
    expect(restored.id === full.ticket).toBe(true)
    expect(Object.keys(restored.answers)).toHaveLength(19)
    expect((await rpc(client, 'get_experiment_progress')).survey_issued).toBe(true)
  })
  for (const family of families) {
    const status = await fetchResearch(config, { ...shared.login, families: [family] })
      .then(() => 200, error => error instanceof ViewerError ? error.status : 0)
    expect(status, family).toBe(403)
  }

  // The DB permits only one operator. Never replace a pre-existing grant.
  const operator = { id: randomUUID(), login: loginDetails() }
  const admin = makeClient(origin, adminKey).auth.admin
  const result = await admin.createUser({ ...operator.login, id: operator.id, email_confirm: true,
    user_metadata: { display_name: 'Synthetic' } })
  if (result.error || result.data.user?.id !== operator.id) throw new Error('Test operator setup failed')
  const read = () => fetchResearch(config, { ...operator.login, families })
  sql(`insert into experiment_private.research_operators(user_id) values ('${operator.id}');`)
  try {
    const bundles = await read()
    expect(bundles.map(b => b.family)).toEqual(families)
    expect(bundles[0].version).toBe('analysis/4')
    const { tables } = combine(bundles)
    // Other integration cases may be running on the same disposable stack.
    const owner = ticket => tables.surveys.find(row => row.survey_id === ticket)?.participant_id
    const subject = owner(full.ticket)
    const other = owner(pending.ticket)
    expect(!!subject && !!other && subject !== other).toBe(true)
    const output = JSON.stringify(bundles)
    for (const user of [personal, basic, shared, operator]) {
      expect([user.id, user.login.email, user.login.password].some(value => output.includes(value))).toBe(false)
    }
    expect([personal.displayName, personal.note, basic.note].some(value => output.includes(value))).toBe(false)
    expect(tables.reflections.some(row => row.participant_id === subject &&
      row.node_id === 'js-940' && row.note === shared.note)).toBe(true)
    expect(tables.reflections.some(row => row.participant_id === other)).toBe(false)
    expect(tables.comments.some(row => row.survey_id === full.ticket && row.feedback === '合成コメント')).toBe(true)
    expect(tables.comments.some(row => row.survey_id === pending.ticket)).toBe(false)
    expect(tables.answers.filter(r => r.survey_id === full.ticket && r.state === 'answered').length).toBe(19)
    expect(tables.answers.filter(r => r.survey_id === pending.ticket && r.state === 'unsubmitted').length).toBe(17)
    assertReports(tables, subject, full, true)
    assertReports(tables, other, pending, false)

    await session(config, basic, async client => {
      await rpc(client, 'withdraw_experiment_participant', { p_participant_id: subject }, '42501')
      await rpc(client, 'submit_experiment_survey', { p_id: pending.ticket, p_answers: pending.ratings })
    })
    await session(config, operator, client =>
      rpc(client, 'withdraw_experiment_participant', { p_participant_id: subject }))
    await session(config, shared, async client => {
      await rpc(client, 'get_experiment_progress', {}, '42501')
      const { data, error } = await client.from('unit_metacognition').select('node_id,note')
      expect(!error && data.length === 1 && data[0].node_id === 'js-940' && data[0].note === shared.note).toBe(true)
    })
    const remaining = await read()
    const exported = JSON.stringify(remaining)
    expect([subject, full.ticket, shared.note].some(value => exported.includes(value))).toBe(false)
    const after = combine(remaining).tables
    expect(after.participants.some(row => row.participant_id === other)).toBe(true)
    expect(after.answers.filter(r => r.survey_id === pending.ticket && r.state === 'answered').length).toBe(17)
    // Submitted forms include a row even when the optional text was left blank.
    const blank = after.comments.filter(row => row.survey_id === pending.ticket)
    expect(blank.length === 1 && !blank[0].feedback).toBe(true)
    expect(after.reflections.some(row => row.participant_id === other)).toBe(false)
  } finally {
    sql(`delete from experiment_private.research_operators where user_id='${operator.id}';`)
  }
}, 120000)

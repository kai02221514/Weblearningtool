import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { createClient } from '@supabase/supabase-js'
import { expect, it } from 'vitest'
import { tenStack } from '../ten-stack.mjs'
import { combine } from './dataset.mjs'
import { inspectionReport } from './insights.mjs'
import { analysisReports } from './analysis-export.mjs'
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

function fixture(id, login) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)
    || !/^ten-api-[0-9a-f-]{36}@example[.]invalid$/.test(login.email)) {
    throw new Error('Expected a synthetic test identity')
  }
  return { id, login, displayName, note: '一覧を消す行を見直す。' + randomUUID().slice(0, 8) }
}

// Preserve the pre-change personal, basic-consent and operator cases without
// enrolling them via the new participant form. generateLink sends no email.
async function existingAccount(admin) {
  const login = loginDetails()
  const invite = await admin.generateLink({
    type: 'invite', email: login.email, options: { data: { display_name: displayName } },
  })
  if (invite.error || invite.data.user?.email !== login.email) throw new Error('Test invitation failed')
  const account = fixture(invite.data.user.id, login)
  const result = await admin.updateUserById(account.id, { password: login.password, email_confirm: true })
  if (result.error || result.data.user?.id !== account.id) throw new Error('Test account setup failed')
  return account
}

async function saveNote(client, note) {
  const record = await rpc(client, 'complete_unit_with_metacognition', {
    p_node_id: 'js-940', p_version: 'metacognition/experiment-ten-v1',
    p_concept_ids: ['redraw'], p_note: note,
  })
  expect(record?.note === note).toBe(true)
}

async function checkDiagnosis(client, { origin, key }, p_scope, rule_confidence) {
  const { data } = await client.auth.getSession()
  if (!data.session?.access_token) throw new Error('Synthetic session missing')
  const url = origin + '/functions/v1/make-server-f3d88633/diagnosis'
  async function personal(answers, status = 200) {
    const response = await fetch(answers ? url : url + '?curriculum=experiment-v1', {
      method: answers ? 'PUT' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20000),
      headers: { apikey: key, Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: answers ? JSON.stringify({ answers }) : undefined,
    })
    expect(response.status).toBe(status)
    return response.json()
  }
  const answers = { programming_experience: 'yes', rule_confidence, knowledge_concept: 'roles_correct' }
  const args = { p_scope, p_programming_experience: 'yes', p_rule_confidence: rule_confidence, p_knowledge_concept: 'roles_correct' }
  const first = await personal(answers)
  expect(first.status).toBe('complete')
  expect(isDeepStrictEqual(first.diagnosis.answers, answers)).toBe(true)
  await rpc(client, 'answer_initial_assessment', args)

  // A retry must leave the original timestamps and both copies unchanged.
  expect(isDeepStrictEqual((await personal(answers)).diagnosis, first.diagnosis)).toBe(true)
  await rpc(client, 'answer_initial_assessment', args)
  const changed = { ...answers, programming_experience: 'no' }
  expect((await personal(changed, 409)).code).toBe('DIAGNOSIS_FIXED')
  await rpc(client, 'answer_initial_assessment', { ...args, p_programming_experience: 'no' }, 'PT409')
  expect(isDeepStrictEqual((await personal()).diagnosis, first.diagnosis)).toBe(true)
  const progress = await rpc(client, 'get_experiment_progress')
  expect(progress.needs_initial_assessment).toBe(false)
  expect(isDeepStrictEqual(progress.diagnosis, answers)).toBe(true)
  return answers
}

async function course(client, config, { note }, existingConsent) {
  const { metrics_scope: p_scope, needs_initial_assessment, list_recommendation_question } = await rpc(client, 'get_experiment_progress')
  expect(needs_initial_assessment).toBe(true)
  // The earlier participant revisited CSS and used the former exercises.
  const revisitCss = existingConsent
  expect(list_recommendation_question).toBe(!existingConsent)
  const diagnosis = await checkDiagnosis(client, config, p_scope, existingConsent ? 'confident' : 'partial')
  const event = (p_kind, p_id, p_data) => rpc(client, 'log_experiment_survey_event', { p_kind, p_id, p_data })
  const metric = (p_visit, p_kind, p_data) => rpc(client, 'record_learning_metric', {
    p_id: randomUUID(), p_scope, p_visit, p_kind, p_data,
  })
  async function start(node_id, entry, display_id, listAnswer) {
    const visit = randomUUID()
    await event('start', visit, { node_id, entry, display_id, ...listAnswer,
      material_version: !revisitCss && ['css-912', 'js-940'].includes(node_id) ? 'experiment-lessons/ten-v2' : material,
      question_set_version: 'quiz-' + node_id + '/v1.0' })
    return visit
  }

  const display = randomUUID()
  await event('display', display, {
    catalog_version: 'experiment-ten/v1', route_version: 'route-spec/1.2', data_version: 'experiment-ten-errors/v1',
    candidates: [{ node_id: order[0], position: 1, startable: true, reasons: ['DIAGNOSIS_START'] }],
  })
  const listAnswer = { list_display_id: randomUUID(), recommendation_influence: 'yes' }
  const finalPractice = {}
  for (const node of revisitCss ? [...order, 'css-911'] : order) {
    let visit
    if (node === order[0]) {
      visit = await start(node, 'recommendation', display)
    } else if (node === order[1]) {
      await event('display', listAnswer.list_display_id, {
        catalog_version: 'experiment-ten/v1', route_version: 'route-spec/1.2', data_version: 'experiment-ten-errors/v1',
        candidates: ['html-940', node].map((node_id, index) => ({
          node_id, position: index + 1, startable: true, reasons: ['NEXT_UNLOCKED'],
        })),
      })
      if (existingConsent) {
        // A valid candidate must not authorize collection for consent /6.
        await rpc(client, 'log_experiment_survey_event', {
          p_kind: 'start', p_id: randomUUID(), p_data: { node_id: node, entry: 'list', ...listAnswer,
            material_version: material, question_set_version: 'quiz-' + node + '/v1.0' },
        }, '42501')
        visit = await start(node, 'list')
      } else {
        visit = await start(node, 'list', undefined, listAnswer)
      }
    } else {
      visit = await start(node, 'list')
    }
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
  const ratings = Object.fromEntries(form.questions.filter(q => q.available).map(q => [q.id, 4]))
  if (existingConsent) {
    // An existing /6 participant still receives the original route survey.
    expect(form.version).toBe('follow-up/5')
    expect(form.initial_node_id).toBe('html-910')
    expect(form.sequence_node_ids).toEqual(order)
    const practice = Object.fromEntries(form.questions.filter(q => q.id.startsWith('practice_difficulty_'))
      .map(q => [q.id, q.reference_node_id]))
    expect(practice).toEqual({ practice_difficulty_html: 'html-940', practice_difficulty_js: 'js-940',
      practice_difficulty_css: 'css-911' })
    expect(Object.keys(ratings)).toHaveLength(17)
  } else {
    expect(form.version).toBe('follow-up/6')
    expect(Object.keys(ratings)).toHaveLength(20)
    expect(form.questions.every(q => !q.reference_node_id && !q.reference_material_version)).toBe(true)
    expect(form.initial_node_id ?? form.sequence_node_ids ?? form.recommendation_node_id ?? form.error_code).toBeNull()
    expect(form.error_origin).toBeUndefined()
    await rpc(client, 'submit_experiment_survey', { p_id: form.id, p_answers: { next_clarity: 4 } }, '22023')
    await rpc(client, 'submit_experiment_survey', {
      p_id: form.id, p_answers: { ...ratings, _feedback: '合成コメント' },
    })
  }
  return { ticket: form.id, ratings, finalPractice, diagnosis, listAnswer: existingConsent ? undefined : listAnswer }
}

function assertReports(tables, subject, expected, submitted) {
  const diagnoses = tables.diagnoses.filter(d => d.participant_id === subject)
  expect(isDeepStrictEqual(diagnoses, [{ participant_id: subject, ...expected.diagnosis }])).toBe(true)
  const list = reports(tables)
  function rows(name) {
    const report = list.find(item => item.id === name)
    return report.rows.filter(row => row[0] === subject).map(row =>
      Object.fromEntries(report.fields.map((field, index) => [field, row[index]])))
  }
  const linked = tables.visits.filter(v => v.participant_id === subject && (v.recommendation_influence || v.list_display_id))
  if (expected.listAnswer) {
    expect(linked.length === 1 && linked[0].entry === 'list' && !linked[0].display_id &&
      linked[0].node_id === order[1] && linked[0].list_display_id === expected.listAnswer.list_display_id &&
      linked[0].recommendation_influence === expected.listAnswer.recommendation_influence).toBe(true)
    const reported = rows('visits').find(r => r['履修ID'] === linked[0].visit_id)
    expect(reported['推薦が選択理由（本人申告）']).toBe('はい')
    expect(reported['一覧選択時の順位']).toBe('2')
  } else {
    expect(linked.length).toBe(0)
  }
  const [person] = rows('comparison')
  expect(person['完了単元数']).toBe(9)
  expect(person['再訪数']).toBe(1)
  expect(person['初回開始順']).toBe(order.join(' → '))
  expect(person['発行時の初回開始順']).toBe(submitted ? 'アプリ全体' : order.join(' → '))
  expect(person['状況']).toBe(submitted ? '提出済み' : '未提出')
  const format = submitted ? 'コード編集' : '選択式'
  expect(rows('units').filter(row => row['実践判定'] === format + '・判定収集なし')).toHaveLength(2)
  const refs = rows('references')
  for (const language of ['html', 'css', 'js']) {
    const row = refs.find(r => r['設問ID'] === 'practice_difficulty_' + language)
    if (submitted) {
      expect(row['参照内容']).toBe('アプリ全体')
      expect(row['履修ID']).toBeFalsy()
      continue
    }
    const guided = language === 'js'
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

  const login = loginDetails()
  const eight = { version: 'follow-up-consent/6', reflections: true }
  const previous = { ...eight, catalog: 'experiment-ten/v1' }
  const current = { ...previous, version: 'follow-up-consent/7', notice: 'ten-prior/v2' }
  for (const invalid of [
    previous, { ...previous, reflections: false }, { ...previous, notice: 'ten-prior/v1' },
    { ...current, version: 'follow-up-consent/5' }, { ...current, catalog: 'experiment-ten/v0' },
    { ...current, extra: true }, { ...eight, other: true },
    { ...current, reflections: false }, { ...current, notice: 'ten-prior/v0' },
  ]) {
    expect((await postSignup(config, login, invalid)).status).toBe(400)
  }
  // The shared Edge still accepts a personal or eight-unit request. Auth
  // must roll both back on the ten-chapter DB.
  for (const stale of [undefined, eight, { ...eight, reflections: false }]) {
    expect((await postSignup(config, login, stale)).status).toBe(500)
  }
  const direct = await anonymous.auth.signUp({ ...login, options: { data: { display_name: displayName } } })
  expect(!!direct.error && !direct.data.user && !direct.data.session).toBe(true)

  // Reusing the same address proves no failed signup left an account.
  const response = await postSignup(config, login, current)
  expect(response.status).toBe(200)
  const { userId, emailConfirmationRequired } = await response.json()
  expect(emailConfirmationRequired).toBe(false)
  const shared = fixture(userId, login)
  expect(sql(`select count(*) from experiment_private.participants p
    join auth.users u on u.id=p.user_id
    where u.id='${shared.id}' and u.email='${shared.login.email}' and p.withdrawn_at is null
      and p.consent_version='follow-up-consent/7' and p.reflection_consent_version='metacognition-consent/1'
      and p.consented_at=p.reflection_consented_at and not (u.raw_user_meta_data ? 'signup_research_consent');`)).toBe('1')

  const admin = makeClient(origin, adminKey).auth.admin
  const personal = await existingAccount(admin)
  await session(config, personal, async client => {
    await rpc(client, 'get_experiment_progress', {}, '42501')
    await saveNote(client, personal.note)
  })
  expect(sql(`select count(*) from experiment_private.participants where user_id='${personal.id}';`)).toBe('0')

  const basic = await existingAccount(admin)
  expect(sql(`insert into experiment_private.participants (user_id, consent_version, consented_at)
    select id, 'follow-up-consent/6', clock_timestamp() from auth.users
    where id='${basic.id}' and email='${basic.login.email}' and invited_at is not null
    returning reflection_consent_version is null and reflection_consented_at is null;`)).toBe('t')
  // Both users start in chapter 2 with distinct answers and independent sessions.
  const [full, pending] = await Promise.all([
    session(config, shared, client => course(client, config, shared, false)),
    session(config, basic, client => course(client, config, basic, true)),
  ])
  await session(config, shared, async client => {
    const restored = await rpc(client, 'get_experiment_survey')
    expect(restored.id === full.ticket).toBe(true)
    expect(Object.keys(restored.answers)).toHaveLength(20)
    expect((await rpc(client, 'get_experiment_progress')).survey_issued).toBe(true)
  })
  for (const family of families) {
    const status = await fetchResearch(config, { ...shared.login, families: [family] })
      .then(() => 200, error => error instanceof ViewerError ? error.status : 0)
    expect(status, family).toBe(403)
  }

  // The DB permits only one operator. Never replace a pre-existing grant.
  const operator = await existingAccount(admin)
  expect(sql(`select count(*) from experiment_private.participants where user_id='${operator.id}';`)).toBe('0')
  const read = () => fetchResearch(config, { ...operator.login, families })
  sql(`insert into experiment_private.research_operators(user_id) values ('${operator.id}');`)
  try {
    const bundles = await read()
    expect(bundles.map(b => b.family)).toEqual(families)
    expect(bundles[0].version).toBe('analysis/5')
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
    expect(tables.answers.filter(r => r.survey_id === full.ticket && r.state === 'answered').length).toBe(20)
    expect(tables.answers.filter(r => r.survey_id === pending.ticket && r.state === 'unsubmitted').length).toBe(17)
    assertReports(tables, subject, full, true)
    assertReports(tables, other, pending, false)
    const inspection = inspectionReport(tables)
    const archives = analysisReports(tables)
    for (const [id, version, count, status] of [
      [subject, 'follow-up/6', 20, '提出済み'], [other, 'follow-up/5', 19, '未提出'],
    ]) {
      const check = inspection.rows.find(row => row[0] === id)
      expect(check[inspection.fields.indexOf('完了確認')]).toBe('確認済み')
      expect(check[inspection.fields.indexOf('アンケート')]).toBe(status)
      const form = archives.find(r => r.title === 'アンケート横持ち（' + version + '）')
      expect(form.fields.filter(name => name.endsWith('・状態'))).toHaveLength(count)
      expect(form.rows.every(row => row[1] === version)).toBe(true)
      expect(form.rows.find(row => row[0] === id)[form.fields.indexOf('提出状況')]).toBe(status)
    }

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
    expect([subject, full.ticket, full.listAnswer.list_display_id, shared.note].some(value => exported.includes(value))).toBe(false)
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

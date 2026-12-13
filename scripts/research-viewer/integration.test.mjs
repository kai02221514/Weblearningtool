import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { expect, it } from 'vitest'
import { csvExports } from '../research-csv-schema.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { connection, fetchResearch, ViewerError } from './supabase.mjs'
import { summarize } from './summary.mjs'
import { questionReport, reports, scoringSheet, toCsv } from './reports.mjs'

// Opt in only on an empty, disposable stack with v3, v4 or v5 activated.
const workdir = process.env.WLT_VIEWER_TEST_WORKDIR
const families = ['analysis', 'metrics', 'reflections']

function command(program, args, input) {
  const result = spawnSync(program, args, { input, encoding: 'utf8', timeout: 15000 })
  // Neither CLI output nor the SQL supplied on stdin should reach test logs.
  if (result.status !== 0) throw new Error(`Local fixture setup failed (${program})`)
  return result.stdout.trim()
}

function isolatedStack() {
  const toml = readFileSync(join(workdir, 'supabase/config.toml'), 'utf8')
  const project = /^project_id\s*=\s*["'](wltprod-[a-zA-Z0-9_-]+)["']\s*(?:#.*)?$/m.exec(toml)?.[1]
  if (!project) throw new Error('A disposable wltprod- project is required')
  let local
  try {
    local = JSON.parse(command('supabase', ['status', '-o', 'json', '--workdir', workdir]))
    for (const address of [local.API_URL, local.DB_URL, local.REST_URL]) {
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(address).hostname)) throw new Error()
    }
  } catch {
    throw new Error('Expected a running loopback Supabase stack')
  }
  const config = connection({ RESEARCH_SUPABASE_URL: local.API_URL, RESEARCH_SUPABASE_PUBLISHABLE_KEY: local.PUBLISHABLE_KEY })
  const ports = command('docker', ['port', 'supabase_kong_' + project, '8000/tcp'])
  if (!config || !local.SERVICE_ROLE_KEY || !ports.split('\n').some(line => line.endsWith(':' + new URL(config.origin).port))) {
    throw new Error('The API does not match the disposable stack')
  }
  const sql = input => command('docker', ['exec', '-i', 'supabase_db_' + project, 'psql',
    '-XAtq', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], input)
  const version = sql(`select version from experiment_private.survey_versions where active
    and not exists (select from experiment_private.research_operators)
    and not exists (select from experiment_private.participants);`)
  if (!['follow-up/3', 'follow-up/4', 'follow-up/5'].includes(version)) {
    throw new Error('Activate follow-up/3, follow-up/4 or follow-up/5 in an empty disposable research database first')
  }
  return { config, sql, version, adminKey: local.SERVICE_ROLE_KEY }
}

function makeClient(origin, key) {
  return createClient(origin, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) }) },
  })
}

function csvFolder({ family, version, exportedAt, tables }) {
  const layout = Object.values(csvExports).find(spec => spec.versions[version]).versions[version]
  return Object.entries(layout).map(([table, fields]) => {
    const rows = table === 'manifest' ? [[version, exportedAt]] : tables[table].map(record => fields.map(key => record[key]))
    const name = table + '.csv'
    const file = new Blob([toCsv({ fields, rows })])
    return { name, webkitRelativePath: family + '/' + name, size: file.size, arrayBuffer: () => file.arrayBuffer() }
  })
}

async function completeCourse(client, version, onlyRecommendCss = false) {
  async function rpc(name, args = {}) {
    const { data, error, status } = await client.rpc(name, args)
    if (error) throw new Error(`${name} failed (HTTP ${status})`)
    return data
  }
  const event = (p_kind, p_id, p_data) => rpc('log_experiment_survey_event', { p_kind, p_id, p_data })
  const { metrics_scope } = await rpc('get_experiment_progress')
  await rpc('answer_initial_assessment', { p_scope: metrics_scope, p_programming_experience: 'no',
    p_rule_confidence: 'none', p_knowledge_concept: 'roles_unknown' })
  const metric = (p_visit, p_kind, p_data) => rpc('record_learning_metric', {
    p_scope: metrics_scope, p_id: randomUUID(), p_visit, p_kind, p_data,
  })
  for (const node_id of ['html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830']) {
    let visit = randomUUID()
    if (node_id === 'css-811' || (version !== 'follow-up/3' && !onlyRecommendCss && node_id === 'js-830')) {
      const display_id = randomUUID()
      await event('display', display_id, {
        route_version: 'route-spec/1.2', catalog_version: 'experiment-todo/v2', data_version: 'experiment-errors/v1',
        candidates: [{ node_id, position: 1, startable: true, reasons: ['NEXT_UNLOCKED'] }],
      })
      await event('start', visit, { node_id, entry: 'recommendation', display_id })
    } else {
      await event('start', visit, { node_id, entry: 'list' })
    }
    await event('stage', visit, { stage: 'quiz' })
    await metric(visit, 'quiz', { score: 3, passed: true, max_score: 3, pass_score: 2 })
    if (node_id !== 'html-800') await event('stage', visit, { stage: 'practice' })
    if (node_id === 'css-811') {
      await metric(visit, 'practice', { E_EXP_CSS_DECLARATION_SEPARATOR: 'detected' })
      await event('error', randomUUID(), { visit_id: visit, origin: version !== 'follow-up/3' ? 'seeded' : 'natural',
        error_code: 'E_EXP_CSS_DECLARATION_SEPARATOR', explanation_shown: true, review_shown: true })
      if (version !== 'follow-up/3') {
        visit = randomUUID()
        await event('start', visit, { node_id, entry: 'support' })
        await event('stage', visit, { stage: 'practice' })
      }
      await metric(visit, 'practice', { E_EXP_CSS_DECLARATION_SEPARATOR: 'corrected' })
    }
    await event('stage', visit, { stage: 'reflection' })
    if (node_id === 'css-811') {
      await rpc('complete_unit_with_metacognition', { p_node_id: node_id, p_version: 'metacognition/experiment-v1',
        p_concept_ids: ['declaration-separator'], p_note: '単元の合成メモ' })
    }
    await event('complete', visit, {})
  }
  const [form, retry] = await Promise.all([rpc('finish_experiment_learning'), rpc('finish_experiment_learning')])
  expect(retry).toEqual(form)
  expect(form.version).toBe(version)
  if (version !== 'follow-up/3') expect(form).toMatchObject({ error_origin: 'seeded', error_node_id: 'css-811' })
  if (version === 'follow-up/5') {
    expect(form.initial_node_id).toBe('css-811')
    expect(form.sequence_node_ids).toEqual(['html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830'])
    expect(form.recommendation_node_id).toBe(onlyRecommendCss ? 'css-811' : 'js-830')
    const incomplete = await client.rpc('submit_experiment_survey', { p_id: form.id, p_answers: { next_clarity: 4 } })
    expect(incomplete.error?.code).toBe('22023')
  }
  const ratings = Object.fromEntries(form.questions.filter(q => q.available).map(q => [q.id, 4]))
  if (onlyRecommendCss) {
    // The recommended visit remains incomplete when its support visit completes instead.
    expect(form.questions.filter(q => !q.available).map(q => q.id)).toEqual(['timing_fit'])
    expect(Object.keys(ratings)).toHaveLength(version === 'follow-up/5' ? 18 : 16)
    return form.id
  }
  expect(Object.keys(ratings).length).toBe(version === 'follow-up/5' ? 19 : 17)
  await rpc('submit_experiment_survey', { p_id: form.id, p_answers: { ...ratings, _feedback: '改訂票の合成回答' } })
  return form.id
}

it.skipIf(!workdir)('isolated Supabase returns all three exports only to the researcher', async () => {
  const { config, sql, adminKey, version } = isolatedStack()
  const consent = { 'follow-up/3': 'follow-up-consent/4', 'follow-up/4': 'follow-up-consent/5',
    'follow-up/5': 'follow-up-consent/6' }[version]
  // Only the researcher is provisioned manually. Learners use the signup Edge function.
  const admin = makeClient(config.origin, adminKey).auth.admin
  const created = []
  async function account() {
    const id = randomUUID()
    const login = { email: `viewer-${id}@example.invalid`, password: `Synthetic-${randomUUID()}!` }
    const { error, data } = await admin.createUser({ id, ...login, email_confirm: true, user_metadata: { display_name: 'Synthetic' } })
    if (error || data.user?.id !== id) throw new Error('Synthetic account creation failed')
    created.push(id)
    return { id, login }
  }
  async function register(reflections) {
    const login = { email: `signup-${randomUUID()}@example.invalid`, password: `Synthetic-${randomUUID()}!` }
    const response = await fetch(config.origin + '/functions/v1/make-server-f3d88633/signup', {
      method: 'POST', headers: { apikey: config.key, 'Content-Type': 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ ...login, displayName: '青いペンギン',
        researchConsent: { version: consent, reflections } }),
    })
    expect(response.status).toBe(200)
    const { userId: id, emailConfirmationRequired } = await response.json()
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
    created.push(id)
    expect(emailConfirmationRequired).toBe(false)
    expect(sql(`select consent_version,reflection_consent_version,metrics_scope is not null
      from experiment_private.participants where user_id='${id}'`))
      .toBe(`${consent}|${reflections ? 'metacognition-consent/1' : ''}|t`)
    return { id, login }
  }
  let cleanup
  try {
    const operator = await account()
    sql(`insert into experiment_private.research_operators(user_id) values ('${operator.id}');`)
    const basic = await register(false)
    const learner = await register(true)
    const client = makeClient(config.origin, config.key)
    const { error } = await client.auth.signInWithPassword(learner.login)
    if (error) throw new Error('Synthetic learner login failed')
    const ticket = await completeCourse(client, version)
    await client.auth.signOut({ scope: 'local' })
    if ((await client.auth.signInWithPassword(learner.login)).error) throw new Error('Synthetic re-login failed')
    const restored = await client.rpc('get_experiment_survey')
    expect(restored.data?.id).toBe(ticket)
    expect(Object.keys(restored.data.answers)).toHaveLength(version === 'follow-up/5' ? 19 : 17)
    await client.auth.signOut({ scope: 'local' })
    for (const family of families) {
      const status = await fetchResearch(config, { ...learner.login, families: [family] })
        .then(() => 200, err => err instanceof ViewerError ? err.status : 0)
      expect(status, family).toBe(403)
    }
    const bundles = await fetchResearch(config, { ...operator.login, families })
    expect(bundles.map(b => b.family)).toEqual(families)
    const { tables } = combine(bundles)
    for (const bundle of bundles) {
      expect((await loadSelection(csvFolder(bundle), true)).bundles).toEqual([bundle])
    }
    const imported = combine((await loadSelection(bundles.flatMap(csvFolder), true)).bundles)
    expect(imported.tables).toEqual(tables)
    expect(tables.participants.length).toBe(2)
    expect(tables.visits.filter(v => v.completed === 'true').length).toBe(8)
    expect(tables.answers.filter(r => r.survey_id === ticket && r.survey_version === version
      && r.state === 'answered' && r.score === '4').length).toBe(version === 'follow-up/5' ? 19 : 17)
    expect(tables.comments.some(r => r.survey_id === ticket && r.feedback === '改訂票の合成回答')).toBe(true)
    expect(tables.reflections.some(r => r.node_id === 'css-811' && r.note === '単元の合成メモ')).toBe(true)
    expect(tables.diagnoses.length).toBe(1)
    const list = reports(tables)
    const comparison = list.find(r => r.id === 'comparison')
    const person = comparison.rows.find(r => r[comparison.fields.indexOf('状況')] === '提出済み')
    expect(person[comparison.fields.indexOf('完了単元数')]).toBe(8)
    if (version === 'follow-up/5') {
      expect(bundles[0].version).toBe('analysis/4')
      expect(tables.route_references).toHaveLength(9)
      expect(person[comparison.fields.indexOf('発行時候補と実際の一致')]).toBe('不一致')
      expect(person[comparison.fields.indexOf('発行時の初回開始順')]).toBe(
        'html-800 → html-810 → html-840 → html-880 → css-811 → js-810 → js-820 → js-830')
      expect(person[comparison.fields.indexOf('再訪数')]).toBe(1)
      expect(person[comparison.fields.indexOf('開始位置・点数')]).toBe('4')
      expect(person[comparison.fields.indexOf('順序全体・点数')]).toBe('4')
      expect(toCsv(comparison)).not.toMatch(/合成回答|合成メモ/)
    } else {
      expect(person[comparison.fields.indexOf('開始位置・状態')]).toBe('版に設問なし')
    }
    const repairs = list.find(r => r.id === 'repairs')
    const references = list.find(r => r.id === 'references')
    const css = references.rows.find(row => row.at(-1) === 'practice_difficulty_css')
    expect(references.rows).toHaveLength(version === 'follow-up/5' ? 19 : 17)
    expect(scoringSheet(tables.reflections).rows).toHaveLength(1)
    expect(tables.events.filter(row => row.kind === 'quiz')).toHaveLength(8)
    if (version !== 'follow-up/3') {
      expect(repairs.rows[0].slice(3, 5)).toEqual(['後続判定なし', '条件達成'])
      expect(css.slice(7, 10)).toEqual(['別単元', '6', repairs.rows[0][8]])
      expect(css[15]).toBeUndefined()
    } else {
      expect(repairs.rows[0].slice(3, 5)).toEqual(['条件達成', '対象外'])
      expect(css[15]).toBe('3')
    }
    if (version !== 'follow-up/3') {
      const summary = summarize(tables, {}).questions.filter(q => q.question_id === 'error_explanation')
      expect(summary).toMatchObject([
        { originLabel: '自発', displayed: 0, referenced: 0, median: null },
        { originLabel: '教材由来', displayed: 1, referenced: 1, median: 4 },
      ])
      expect(toCsv(questionReport(summary))).toContain('"教材由来","1","1"')
    }
    const output = JSON.stringify(bundles)
    expect(output).not.toContain('青いペンギン')
    for (const user of [operator, basic, learner]) {
      expect([user.id, user.login.email, user.login.password].some(value => output.includes(value))).toBe(false)
    }
    const subject = tables.surveys.find(r => r.survey_id === ticket).participant_id
    const operatorClient = makeClient(config.origin, config.key)
    if ((await operatorClient.auth.signInWithPassword(operator.login)).error) throw new Error('Operator login failed')
    const withdrawal = await operatorClient.rpc('withdraw_experiment_participant', { p_participant_id: subject })
    expect(withdrawal.error).toBeNull()
    await operatorClient.auth.signOut({ scope: 'local' })
    const after = await fetchResearch(config, { ...operator.login, families })
    expect(JSON.stringify(after)).not.toContain(subject)
    expect(combine(after).tables.participants).toHaveLength(1)
    if (version !== 'follow-up/3') {
      if ((await client.auth.signInWithPassword(basic.login)).error) throw new Error('Synthetic learner login failed')
      const pending = await completeCourse(client, version, true)
      await client.auth.signOut({ scope: 'local' })
      const remaining = combine(await fetchResearch(config, { ...operator.login, families })).tables
      expect(remaining.answers.filter(r => r.survey_id === pending && r.state === 'unsubmitted')).toHaveLength(version === 'follow-up/5' ? 18 : 16)
      expect(remaining.reflections).toHaveLength(0)
    }
  } finally {
    cleanup = await Promise.allSettled(created.map(id => admin.deleteUser(id)))
  }
  expect(cleanup.every(result => result.status === 'fulfilled' && !result.value.error)).toBe(true)
}, 90000)

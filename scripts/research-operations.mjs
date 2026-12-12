import { createClient } from '@supabase/supabase-js'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const csvColumns = {
  participants: ['participant_id'],
  displays: ['participant_id', 'display_id', 'route_version', 'catalog_version', 'data_version'],
  candidates: ['participant_id', 'display_id', 'node_id', 'position', 'startable', 'reason_codes'],
  visits: ['participant_id', 'visit_id', 'node_id', 'entry', 'display_id', 'completed'],
  errors: ['participant_id', 'error_id', 'visit_id', 'error_code', 'origin', 'explanation_shown', 'review_shown'],
  surveys: ['participant_id', 'survey_id', 'survey_version', 'display_id', 'node_id', 'visit_id', 'error_id', 'submitted'],
  questions: ['survey_version', 'question_id', 'position', 'question_text', 'target', 'scale'],
  answers: ['participant_id', 'survey_id', 'survey_version', 'question_id', 'state', 'score'],
  manifest: ['schema_version', 'exported_at'],
}

const csvExports = {
  export: { rpc: 'export_experiment_analysis', version: 'analysis/1', columns: csvColumns },
  'export-reflections': {
    rpc: 'export_experiment_reflections',
    version: 'reflections/1',
    columns: {
      reflections: ['participant_id', 'node_id', 'version', 'concept_ids', 'note'],
      manifest: csvColumns.manifest,
    },
  },
}

function csvCell(value, column) {
  if (value == null) return ''
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const formulaStart = column === 'note' ? /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u : /^\s*[=+@-]/u
  const safe = typeof value === 'string' && formulaStart.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

async function writeExport(destination, dataset, { version, columns }) {
  if (dataset?.manifest?.[0]?.schema_version !== version
    || !Object.keys(columns).every(table => Array.isArray(dataset[table]))) {
    throw new Error('管理APIの出力形式が対応版と一致しません。')
  }
  await mkdir(destination, { mode: 0o700 })
  try {
    for (const [table, fields] of Object.entries(columns)) {
      const rows = dataset[table].map(row => fields.map(field => csvCell(row[field], field)).join(','))
      await writeFile(resolve(destination, table + '.csv'), [fields.join(','), ...rows].join('\r\n') + '\r\n', {
        mode: 0o600,
        flag: 'wx',
      })
    }
  } catch {
    await rm(destination, { recursive: true, force: true })
    throw new Error('CSVの保存に失敗しました。')
  }
}

async function readPassword() {
  if (!process.stdin.isTTY) {
    const chunks = []
    for await (const chunk of process.stdin) chunks.push(chunk)
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '')
  }
  // Discard readline's terminal echo while keeping normal line editing.
  const muted = new Writable({ write(_chunk, _encoding, done) { done() } })
  const prompt = createInterface({ input: process.stdin, output: muted, terminal: true })
  process.stderr.write('研究者アカウントのパスワード: ')
  try {
    return await prompt.question('')
  } finally {
    prompt.close()
    process.stderr.write('\n')
  }
}

function researchClient() {
  const api = new URL(process.env.RESEARCH_SUPABASE_URL ?? 'invalid:')
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(api.hostname)
  const key = process.env.RESEARCH_SUPABASE_PUBLISHABLE_KEY
  if ((api.protocol !== 'https:' && !(api.protocol === 'http:' && local))
    || api.username || api.password || api.search || api.hash || !key?.startsWith('sb_publishable_')) {
    throw new Error('研究用のSupabase URLと公開用キーを指定してください。')
  }
  return createClient(api.toString(), key, { auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  } })
}

async function run() {
  const [command, target, extra] = process.argv.slice(2)
  const exportSpec = Object.hasOwn(csvExports, command) ? csvExports[command] : null
  const validWithdrawal = command === 'withdraw-confirmed'
    && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(target ?? '')
  if (extra || !target || (!exportSpec && !validWithdrawal)) {
    throw new Error('使用方法: npm run research:operations -- export <新規ディレクトリ> / export-reflections <新規ディレクトリ> / withdraw-confirmed <仮名ID>')
  }
  const email = process.env.RESEARCH_OPERATOR_EMAIL?.trim()
  if (!email) throw new Error('研究者のログインメールを指定してください。')
  const client = researchClient()
  const password = await readPassword()
  if (!password) throw new Error('パスワードが入力されていません。')
  const auth = await client.auth.signInWithPassword({ email, password })
  if (auth.error) throw new Error('研究者アカウントの認証に失敗しました。')

  const result = exportSpec
    ? await client.rpc(exportSpec.rpc)
    : await client.rpc('withdraw_experiment_participant', { p_participant_id: target })
  if (result.error) throw new Error('研究データ管理の操作が失敗しました (HTTP ' + result.status + ')。')
  if (exportSpec) {
    await writeExport(resolve(target), result.data, exportSpec)
    console.log('内部分析用CSVを保存しました。')
  } else {
    console.log('研究データの読み書きを停止しました。停止時刻 ' + result.data)
  }
}

run().catch(error => {
  console.error(error.code ? '研究データ管理のコマンドを完了できませんでした (' + error.code + ')。' : error.message)
  process.exitCode = 1
})

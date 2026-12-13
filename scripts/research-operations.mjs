import { createClient } from '@supabase/supabase-js'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { csvExports, writeExport } from './research-csv-export.mjs'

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
    throw new Error('使用方法: npm run research:operations -- export <新規ディレクトリ> / export-reflections <新規ディレクトリ> / export-metrics <新規ディレクトリ> / withdraw-confirmed <仮名ID>')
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

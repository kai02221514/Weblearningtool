import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { csvExports, formatExport } from '../research-csv-export.mjs'
import { parseBundle, combine } from './dataset.mjs'

const sources = new Map([
  ['analysis', ['export', '通常出力']],
  ['metrics', ['export-metrics', '追加記録']],
  ['reflections', ['export-reflections', '単元の振り返り']],
])

export async function viewerConfig() {
  let local = {}
  try {
    local = parseEnv(await readFile(new URL('../../.env.local', import.meta.url), 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT') return null
  }
  return connection({ ...local, ...process.env })
}

export function connection(env) {
  const prefix = env.RESEARCH_SUPABASE_URL || env.RESEARCH_SUPABASE_PUBLISHABLE_KEY ? 'RESEARCH_' : 'VITE_'
  const key = env[prefix + 'SUPABASE_PUBLISHABLE_KEY']
  const url = env[prefix + 'SUPABASE_URL']
  if (!url || !URL.canParse(url) || !key?.startsWith('sb_publishable_')) return null
  const api = new URL(url)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(api.hostname)
  if ((api.protocol !== 'https:' && !(api.protocol === 'http:' && local))
    || api.username || api.password || api.search || api.hash || api.pathname !== '/') return null
  return { origin: api.origin, key }
}

export class ViewerError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export async function fetchResearch(config, input) {
  if (!config) throw new ViewerError(503, '接続先が未設定です。SupabaseのURLと公開用キーを確認し、閲覧サーバーを再起動してください。')
  const { email, password, families } = input ?? {}
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password
    || !Array.isArray(families) || !families.length || families.some(f => !sources.has(f))
    || new Set(families).size !== families.length) {
    throw new ViewerError(400, '研究者のメールアドレス、パスワード、取得対象を確認してください。')
  }
  // Each request has its own short-lived session. Never share a client across requests.
  const client = createClient(config.origin, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(30000) }),
    },
  })
  const auth = await client.auth.signInWithPassword({ email: email.trim(), password })
  if (auth.error || !auth.data.session) {
    if (auth.error?.status === 429) throw new ViewerError(429, '認証の回数制限に達しました。時間をおいてお試しください。')
    if (!auth.error?.status || auth.error.status >= 500) throw new ViewerError(502, 'Supabaseに接続できません。接続先とプロジェクトの稼働状態を確認してください。')
    throw new ViewerError(401, '認証できませんでした。研究者用のメールアドレスとパスワードを確認してください。')
  }
  try {
    const bundles = []
    for (const family of families) {
      const [command, label] = sources.get(family)
      const spec = csvExports[command]
      const { data, error, status } = await client.rpc(spec.rpc)
      if (error) {
        if (status === 401 || status === 403 || error.code === '42501') {
          throw new ViewerError(403, '研究者権限を確認できません。専用アカウントで再認証してください。')
        }
        if (status === 404) throw new ViewerError(502, label + 'の取得APIがありません。DBの適用版を確認するか、この項目を外してください。')
        throw new ViewerError(502, label + 'を取得できませんでした。接続先と稼働状態を確認してください。')
      }
      // Project only the approved columns and run the offline checks in memory.
      try {
        bundles.push({ ...parseBundle(formatExport(data, spec), true), family })
      } catch {
        throw new ViewerError(502, label + 'の形式または参照が不正です。出力版とDBの記録を確認してください。')
      }
    }
    try {
      combine(bundles)
    } catch {
      throw new ViewerError(409, '取得した記録の参加者・履修・提出票が一致しません。もう一度取得してください。')
    }
    return bundles
  } finally {
    await client.auth.signOut({ scope: 'local' }).catch(() => {})
  }
}

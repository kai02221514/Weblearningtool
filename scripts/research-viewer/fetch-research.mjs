import { createClient } from '@supabase/supabase-js'
import { csvExports } from '../research-csv-schema.mjs'
import { formatExport } from '../research-csv-format.mjs'
import { parseBundle, combine } from './dataset.mjs'

const sources = new Map([
  ['analysis', ['export', '通常出力']],
  ['metrics', ['export-metrics', '追加記録']],
  ['reflections', ['export-reflections', '単元の振り返り']],
])

export class ViewerError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export async function fetchResearch(config, input, signal) {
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
      fetch: (url, init) => {
        const endpoint = new URL(url)
        if (endpoint.origin !== config.origin) throw new Error('接続先が一致しません。')
        const timeout = AbortSignal.timeout(30000)
        const logout = endpoint.pathname === '/auth/v1/logout'
        return fetch(url, {
          ...init, redirect: 'error', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
          signal: signal && !logout ? AbortSignal.any([signal, timeout]) : timeout,
          keepalive: logout,
        })
      },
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

import { build } from 'vite'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export function releaseConfig(env) {
  const origin = env.VITE_SUPABASE_URL
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
  const loopback = env.WLT_LOCAL_REHEARSAL === '1' && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
  if ((!loopback && !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(origin))
    || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)
    || env.VITE_ENABLE_EXPERIMENT_SIGNUP === '1' || env.VITE_ENABLE_LOCAL_LEARNING_PROGRESS === '1') {
    throw new Error('配布用の接続先、公開用キー、参加受付または進捗設定を確認してください。')
  }
  const headers = {
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-Robots-Tag': 'noindex, nofollow',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  }
  const csp = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src " + origin
  // The learner's sandboxed srcdoc exercises inherit the parent document policy.
  const study = csp + "; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-src 'none'"
  const viewer = csp + "; script-src 'self'; style-src 'self'"
  return {
    version: 3,
    routes: [
      { src: '/research/?', dest: '/research/index.html', headers: { ...headers, 'Content-Security-Policy': viewer } },
      { src: '/research/(.*)', headers: { ...headers, 'Content-Security-Policy': viewer }, continue: true },
      { src: '/(index.html)?', headers: { ...headers, 'Content-Security-Policy': study }, continue: true },
      { handle: 'filesystem' },
    ],
  }
}

export function routeSurveyFlag(args) {
  return args.length === 2 && args[0] === '--open-signup' && args[1] === '--route-survey' ? '1' : '0'
}

export function signupFlag(args) {
  if (routeSurveyFlag(args) === '1') return '1'
  if (!args.length) return '0'
  if (args.length === 1 && args[0] === '--open-signup') return '1'
  throw new Error('受付を開始するときだけ --open-signup を指定してください。')
}

export async function prepareRelease(env, options) {
  const config = releaseConfig(env)
  const ten = options[0] === '--ten'
  const args = ten ? options.slice(1) : options
  if (ten && args.length && routeSurveyFlag(args) !== '1') throw new Error('10章版の受付には開始位置と順序の評価票が必要です。')
  const signup = signupFlag(args)
  if (ten) {
    const { requireTenCatalog } = await import('./research-viewer/hosted.mjs')
    await requireTenCatalog({ origin: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_PUBLISHABLE_KEY })
  }
  return { config, ten, signup, routeSurvey: ten ? '1' : routeSurveyFlag(args), mode: ten ? 'ten' : 'experiment' }
}

async function release() {
  const { config, ten, signup, routeSurvey, mode } = await prepareRelease(process.env, process.argv.slice(2))
  // Never inherit an ignored local project's DB, function, or registration flags.
  Object.assign(process.env, {
    VITE_ENABLE_ROUTE_SURVEY: routeSurvey,
    VITE_ENABLE_EXPERIMENT_SIGNUP: signup, VITE_ENABLE_LOCAL_LEARNING_PROGRESS: '0',
    VITE_SUPABASE_FUNCTION_NAME: 'make-server-f3d88633',
  })
  const output = resolve(ten ? 'dist/ten/.vercel/output' : 'dist/participant/.vercel/output')
  const outDir = resolve(output, 'static')
  const viewer = resolve('scripts/research-viewer')
  await mkdir(output, { recursive: true })
  if ((await readdir(output)).length) throw new Error('既存の配布物と混在させず、新しい作業ディレクトリで実行してください。')
  await build({ mode, build: { outDir } })
  await build({
    root: viewer, configFile: false, publicDir: false, envDir: false,
    base: '/research/', mode,
    resolve: { alias: { './transport.mjs': resolve(viewer, 'hosted.mjs') } },
    build: { outDir: resolve(outDir, 'research'), target: 'esnext' },
  })
  for (const name of await readdir(outDir, { recursive: true })) {
    if (['research', 'assets', 'research/assets'].includes(name)) continue
    if (!/^(research\/)?(index\.html|assets\/[\w-]+\.(css|js))$/.test(name)) throw new Error('配布対象外のファイルがあります。')
    const file = await readFile(resolve(outDir, name), 'utf8')
    if (/sb_secret_|\/api\/snapshot|SUPABASE_SERVICE_ROLE_KEY|\.env\.local/.test(file)) throw new Error('公開用バンドルに許可されない設定があります。')
  }
  await writeFile(resolve(output, 'config.json'), JSON.stringify(config))
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await release()

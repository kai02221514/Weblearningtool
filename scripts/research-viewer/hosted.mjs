import { acceptInvitation, takeInvitation } from './invitation.mjs'
import { fetchResearch, ViewerError } from './fetch-research.mjs'

const wrongEdition = '10章版の接続先を確認できません。公開設定を担当者に確認してください。'

// Also used from Node during a --ten release. Never send a session, password,
// invite token or cookies to identify the project. Refuse redirects and stale responses.
export async function requireTenCatalog({ origin, key }, signal) {
  try {
    const timeout = AbortSignal.timeout(10000)
    const response = await fetch(origin + '/rest/v1/rpc/experiment_catalog_version', {
      method: 'POST', cache: 'no-store', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_material_version: 'experiment-lessons/ten-v2' }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.ok && await response.json() === 'experiment-ten/v1' && !signal?.aborted) return
  } catch {
    // Never propagate server payloads or connection details to build or browser logs.
  }
  throw new ViewerError(503, wrongEdition)
}

const browser = typeof window !== 'undefined'
const ten = browser && import.meta.env.MODE === 'ten'
const config = browser ? {
  origin: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
} : undefined

async function openInvitation() {
  const invitation = takeInvitation()
  if (!invitation) return
  const controller = new AbortController()
  const cancel = () => controller.abort()
  window.addEventListener('pagehide', cancel)
  try {
    await requireTenCatalog(config, controller.signal)
    if (!controller.signal.aborted) acceptInvitation(config, window, invitation)
  } catch {
    if (!controller.signal.aborted) document.getElementById('status').textContent = wrongEdition
  } finally {
    window.removeEventListener('pagehide', cancel)
  }
}

if (ten) await openInvitation()
else if (browser) acceptInvitation(config)

export function destination() {
  return config.origin
}

// No proxy or privileged key on the hosting provider. The RPCs check the
// authenticated operator, fresh session, consent and withdrawal on every call.
export async function snapshot(input, signal) {
  try {
    if (ten) await requireTenCatalog(config, signal)
    return { bundles: await fetchResearch(config, input, signal) }
  } catch (error) {
    return { message: error instanceof ViewerError ? error.message : '取得に失敗しました。接続先をご確認ください。' }
  }
}

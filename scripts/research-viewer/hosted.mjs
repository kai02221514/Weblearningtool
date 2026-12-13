import { acceptInvitation } from './invitation.mjs'
import { fetchResearch, ViewerError } from './fetch-research.mjs'

const config = {
  origin: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
}

acceptInvitation(config)

export function destination() {
  return config.origin
}

// No proxy or privileged key on the hosting provider. The RPCs check the
// authenticated operator, fresh session, consent and withdrawal on every call.
export async function snapshot(input, signal) {
  try {
    return { bundles: await fetchResearch(config, input, signal) }
  } catch (error) {
    return { message: error instanceof ViewerError ? error.message : '取得に失敗しました。接続先をご確認ください。' }
  }
}

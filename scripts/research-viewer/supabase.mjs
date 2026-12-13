import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
export { fetchResearch, ViewerError } from './fetch-research.mjs'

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

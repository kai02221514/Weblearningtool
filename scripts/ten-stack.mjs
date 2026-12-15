// Only used by opt-in tests. Never accept application credentials or a hosted URL.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function command(program, args, input) {
  const result = spawnSync(program, args, { input, encoding: 'utf8', timeout: 15000 })
  // Status output contains secrets, SQL may contain synthetic identifiers.
  if (result.status !== 0) throw new Error(`Ten-chapter fixture unavailable (${program})`)
  return result.stdout.trim()
}

export function tenStack() {
  const workdir = process.env.WLT_TEN_TEST_WORKDIR
  if (!workdir) throw new Error('Select an isolated test project')
  const toml = readFileSync(join(workdir, 'supabase/config.toml'), 'utf8')
  const project = /^project_id\s*=\s*["'](wltprod-ten01c-[a-z0-9_-]+)["']\s*(?:#.*)?$/m.exec(toml)?.[1]
  if (!project) throw new Error('Expected a dedicated local ten-chapter project')
  let local
  try {
    local = JSON.parse(command('supabase', ['status', '-o', 'json', '--workdir', workdir]))
    for (const addr of [local.API_URL, local.DB_URL, local.REST_URL, local.FUNCTIONS_URL]) {
      const url = new URL(addr)
      if (url.hostname !== '127.0.0.1' || !url.port) throw new Error()
    }
  } catch {
    throw new Error('Expected a running loopback Supabase stack')
  }
  const api = new URL(local.API_URL)
  if (api.protocol !== 'http:' || !local.PUBLISHABLE_KEY?.startsWith('sb_publishable_') || !local.SERVICE_ROLE_KEY) {
    throw new Error('Expected local Supabase test credentials')
  }
  const db = 'supabase_db_' + project
  for (const [container, internal, port] of [
    ['supabase_kong_' + project, '8000/tcp', api.port],
    [db, '5432/tcp', new URL(local.DB_URL).port],
  ]) {
    if (command('docker', ['port', container, internal]) !== '127.0.0.1:' + port) {
      throw new Error('Expected a private binding to the designated test stack')
    }
  }
  const sql = input => command('docker', ['exec', '-i', db, 'psql',
    '-XAtq', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], input)
  if (sql(`select public.experiment_catalog_version(), version, required_consent_version
    from experiment_private.survey_versions where active;`) !== 'experiment-ten/v1|follow-up/5|follow-up-consent/6') {
    throw new Error('Expected the ten-chapter edition with the route survey')
  }
  // A previous run may leave synthetic accounts in this disposable project.
  // Refuse all other identities before signup or a researcher export.
  if (sql(`select exists (
    select from auth.users where coalesce(email, '') !~
      '^(ten-(api|ui)-[0-9a-f-]{36}|ten-(browser|viewer)-[a-z0-9]{16,}|kai28-synthetic-[12]-[0-9a-f-]{36})@example[.]invalid$'
  );`) !== 'f') throw new Error('Expected only synthetic test accounts')
  return { origin: api.origin, key: local.PUBLISHABLE_KEY, adminKey: local.SERVICE_ROLE_KEY, sql }
}

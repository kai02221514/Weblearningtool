import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

const workdir = process.env.PROFILE_API_TEST_SUPABASE_WORKDIR
const statusArgs = ['status', '-o', 'json', ...(workdir ? ['--workdir', workdir] : [])]
const local = JSON.parse(execFileSync('supabase', statusArgs, {
  encoding: 'utf8',
}))

const password = `Synthetic-${randomUUID()}!`
const functionBase = `${local.FUNCTIONS_URL}/make-server-f3d88633`

function loopbackUrl(value) {
  const url = new URL(value)
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'Use a loopback test stack')
  return url
}

for (const endpoint of [local.API_URL, local.FUNCTIONS_URL, local.REST_URL]) {
  loopbackUrl(endpoint)
}

async function jsonRequest(url, init = {}) {
  const response = await fetch(url, init)
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { response, body }
}

function publicHeaders(token) {
  return {
    apikey: local.PUBLISHABLE_KEY,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'Content-Type': 'application/json',
  }
}

function serviceHeaders() {
  return {
    apikey: local.SERVICE_ROLE_KEY,
    Authorization: `Bearer ${local.SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  }
}

async function signup(email, displayName, researchConsent) {
  return jsonRequest(`${functionBase}/signup`, {
    method: 'POST',
    headers: publicHeaders(),
    body: JSON.stringify({ email, password, displayName, researchConsent }),
  })
}

async function signin(email) {
  return jsonRequest(`${functionBase}/signin`, {
    method: 'POST',
    headers: publicHeaders(),
    body: JSON.stringify({ email, password }),
  })
}

async function listAuthUsers() {
  const { response, body } = await jsonRequest(`${local.API_URL}/auth/v1/admin/users?page=1&per_page=1000`, {
    headers: serviceHeaders(),
  })
  assert.equal(response.status, 200, `Auth user list failed: ${JSON.stringify(body)}`)
  return body.users
}

async function assertAuthEmailAbsent(email, message) {
  const users = await listAuthUsers()
  assert.equal(users.some(user => user.email === email), false, message)
}

async function deleteAuthUser(id) {
  const { response, body } = await jsonRequest(`${local.API_URL}/auth/v1/admin/users/${id}`, {
    method: 'DELETE',
    headers: serviceHeaders(),
  })
  assert.ok([200, 204].includes(response.status), `Auth cleanup failed: ${JSON.stringify(body)}`)
}

async function confirmSignupEmail(email) {
  const mailbox = loopbackUrl(local.MAILPIT_URL ?? local.INBUCKET_URL)
  const messageUrl = new URL('/view/latest.html', mailbox)
  messageUrl.searchParams.set('query', `to:${email}`)

  let mail
  for (let attempt = 0; attempt < 20; attempt += 1) {
    mail = await fetch(messageUrl)
    if (mail.ok) break
    assert.equal(mail.status, 404, 'Mailpit must return a message or an empty mailbox')
    await delay(250)
  }
  assert.equal(mail.status, 200, 'Signup must deliver a confirmation message')
  const message = await mail.text()
  const verifyLink = [...message.matchAll(/href="([^"]+)"/gi)]
    .map(([, href]) => href.replaceAll('&amp;', '&'))
    .find(href => href.includes('/auth/v1/verify?'))
  assert.ok(verifyLink, 'Signup email must contain a confirmation link')
  const confirmationUrl = loopbackUrl(verifyLink)
  assert.equal(confirmationUrl.port, new URL(local.API_URL).port)
  assert.equal(confirmationUrl.pathname, '/auth/v1/verify')
  assert.equal(confirmationUrl.searchParams.get('type'), 'signup')

  const response = await fetch(confirmationUrl, { redirect: 'manual' })
  assert.ok([302, 303].includes(response.status), 'Auth verification must redirect after confirmation')
}

function syntheticUserSql(userId, input, args = []) {
  const db = loopbackUrl(local.DB_URL)
  return execFileSync('psql', ['--no-psqlrc', '--quiet', '--tuples-only', '--no-align', '--set=ON_ERROR_STOP=1',
    `--set=user_id=${userId}`, ...args], {
    input,
    encoding: 'utf8',
    env: {
      ...process.env,
      PGHOST: db.hostname,
      PGPORT: db.port,
      PGDATABASE: db.pathname.slice(1),
      PGUSER: decodeURIComponent(db.username),
      PGPASSWORD: decodeURIComponent(db.password),
    },
  }).trim()
}

function setSyntheticParticipation(userId, consented) {
  syntheticUserSql(userId, `
    insert into experiment_private.participants (user_id, consent_version, consented_at)
    values (:'user_id'::uuid,
      case when :'consented'::boolean then 'synthetic-profile-test/1' end,
      case when :'consented'::boolean then statement_timestamp() end)
    on conflict (user_id) do update
      set consent_version = excluded.consent_version, consented_at = excluded.consented_at;
  `, [`--set=consented=${consented}`])
}

function assertLocalSessions(userId, count) {
  const counts = syntheticUserSql(userId, `
    select (select count(*) from auth.sessions where user_id = :'user_id'::uuid),
      (select count(*) from auth.refresh_tokens where user_id = :'user_id' and not revoked);
  `)
  assert.equal(counts, `${count}|${count}`, 'Only sessions handed off by successful sign-ins may remain')
}

async function experimentCall(token, rpc, payload = {}) {
  return jsonRequest(`${local.REST_URL}/rpc/${rpc}`, {
    method: 'POST',
    headers: publicHeaders(token),
    body: JSON.stringify(payload),
  })
}

async function testEmailConfirmation() {
  const email = `kai32-confirm-${randomUUID()}@example.invalid`
  const displayName = '確認後の合成利用者😀'
  const confirmationRequired = { success: true, emailConfirmationRequired: true }
  const diagnosis = { programming_experience: 'no', rule_confidence: 'none', knowledge_concept: 'unknown' }
  const diagnosisInput = Object.fromEntries(Object.entries(diagnosis).map(([field, value]) => [`p_${field}`, value]))

  try {
    const registration = await signup(email, `  ${displayName}  `)
    assert.equal(registration.response.status, 200, 'Signup with email verification must succeed')
    assert.deepEqual(registration.body, confirmationRequired, 'Pending registration must not return account details')

    const unconfirmed = await signin(email)
    assert.equal(unconfirmed.response.status, 401, 'Unconfirmed email must not sign in')
    assert.match(unconfirmed.body.error, /メールアドレスが未確認/)
    assert.equal(unconfirmed.body.accessToken, undefined)

    await confirmSignupEmail(email)
    const confirmed = await signin(email)
    assert.equal(confirmed.response.status, 200, 'Confirmed email must sign in')
    assert.equal(confirmed.body.displayName, displayName)
    const { accessToken, userId } = confirmed.body
    assert.ok(accessToken, 'Confirmed sign-in must return an access token')

    const duplicate = await signup(email, '重複で上書きしない')
    // GoTrue's duplicate response also depends on the phone confirmation setting.
    if (duplicate.response.status === 200) {
      assert.deepEqual(duplicate.body, confirmationRequired)
    } else {
      assert.equal(duplicate.response.status, 400)
      assert.deepEqual(duplicate.body, { error: 'すでに登録済みの場合はログインしてください' })
    }
    const sameAccount = (await listAuthUsers()).filter(user => user.email === email)
    assert.deepEqual(sameAccount.map(user => user.id), [userId], 'Duplicate signup must keep a single account')
    assert.equal(sameAccount[0].user_metadata?.display_name, undefined, 'Display name must stay out of Auth metadata')

    const profile = await jsonRequest(`${functionBase}/display-name`, { headers: publicHeaders(accessToken) })
    assert.equal(profile.response.status, 200)
    assert.equal(profile.body.profile.displayName, displayName, 'Duplicate signup must retain the original profile')

    async function assertProgressDenied() {
      const read = await experimentCall(accessToken, 'get_experiment_progress')
      const write = await experimentCall(accessToken, 'save_experiment_diagnosis', diagnosisInput)
      assert.equal(read.response.status, 403)
      assert.equal(write.response.status, 403)
    }

    await assertProgressDenied()
    setSyntheticParticipation(userId, false)
    await assertProgressDenied()
    setSyntheticParticipation(userId, true)

    const initialProgress = await experimentCall(accessToken, 'get_experiment_progress')
    assert.equal(initialProgress.response.status, 200)
    assert.deepEqual(initialProgress.body, { diagnosis: null, completed_node_ids: [] })
    const save = await experimentCall(accessToken, 'save_experiment_diagnosis', diagnosisInput)
    assert.ok([200, 204].includes(save.response.status))
    const completion = await experimentCall(accessToken, 'complete_experiment_unit', { p_node_id: 'html-000' })
    assert.ok([200, 204].includes(completion.response.status))

    const relogin = await signin(email)
    assert.equal(relogin.response.status, 200)
    const restoration = await experimentCall(relogin.body.accessToken, 'get_experiment_progress')
    assert.equal(restoration.response.status, 200)
    assert.deepEqual(restoration.body, { diagnosis, completed_node_ids: ['html-000'] })
  } finally {
    const synthetic = (await listAuthUsers()).find(user => user.email === email)
    if (synthetic) await deleteAuthUser(synthetic.id)
  }
}

if (process.argv.includes('--signin-errors-only')) {
  for (const body of ['{', 'null', '[]', '{"email":7,"password":9}', '{}', '{"email":"invalid-email","password":"synthetic"}']) {
    const invalid = await jsonRequest(`${functionBase}/signin`, {
      method: 'POST', headers: publicHeaders(), body,
    })
    assert.equal(invalid.response.status, 400, 'Invalid sign-in input must return 400')
    assert.equal(invalid.body.accessToken, undefined)
  }
  const credentials = await signin(`signin-absent-${randomUUID()}@example.invalid`)
  assert.equal(credentials.response.status, 401, 'Unknown synthetic credentials must return 401')
  assert.deepEqual(credentials.body, { error: 'メールアドレスまたはパスワードが正しくありません' })
  console.log('Profile API sign-in errors: PASS (invalid input and credentials)')
  process.exit(0)
}

if (process.argv.includes('--expect-signup-disabled')) {
  const email = `kai32-closed-${randomUUID()}@example.invalid`
  const direct = await jsonRequest(`${local.API_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: publicHeaders(),
    body: JSON.stringify({ email, password }),
  })
  assert.equal(direct.body?.error_code ?? direct.body?.code, 'signup_disabled', 'Auth signup must be disabled')

  const edge = await signup(email, '合成利用者')
  assert.equal(edge.response.status, 403, 'Edge signup must follow the Auth setting')
  await assertAuthEmailAbsent(email, 'closed signup must not leave an Auth user')
  console.log('Profile API closed signup: PASS (Auth and Edge Function)')
  process.exit(0)
}

if (process.argv.includes('--expect-email-confirmation')) {
  await testEmailConfirmation()
  console.log('Profile API email confirmation: PASS (Mailpit, duplicate signup, consent gate, progress restoration)')
  process.exit(0)
}

for (const [label, displayName] of [
  ['empty', ''],
  ['spaces', '   '],
  ['fifty-one', '名'.repeat(51)],
  ['newline', '合成\n利用者'],
  ['control', `合成${String.fromCharCode(0x7f)}利用者`],
  ['email', 'private@example.invalid'],
  ['fullwidth-email', '連絡先 private＠example．invalid'],
]) {
  const email = `kai32-invalid-${label}-${randomUUID()}@example.invalid`
  const result = await signup(email, displayName)
  assert.equal(result.response.status, 400, `${label} must fail before Auth creation`)
  await assertAuthEmailAbsent(email, `${label} must not leave an Auth user`)
}

for (const choice of [true, null, {}, { version: 'follow-up-consent/3', reflections: true },
  { version: 'follow-up-consent/4', reflections: 'false' },
  { version: 'follow-up-consent/4', reflections: true, user_id: randomUUID() }]) {
  const email = `invalid-consent-${randomUUID()}@example.invalid`
  const invalid = await signup(email, '合成ペンギン', choice)
  assert.equal(invalid.response.status, 400, 'Invalid consent must fail before Auth creation')
  await assertAuthEmailAbsent(email, 'invalid consent must not leave an Auth user')
}

const userA = {
  email: `kai32-a-${randomUUID()}@example.invalid`,
  displayName: '合成利用者A😀',
}
const userB = {
  email: `kai32-b-${randomUUID()}@example.invalid`,
  displayName: '合成利用者B',
}

let result = await signup(userA.email, `  ${userA.displayName}  `)
assert.equal(result.response.status, 200, `signup A failed: ${JSON.stringify(result.body)}`)
assert.equal(result.body.emailConfirmationRequired, false)
assert.equal(result.body.displayName, userA.displayName)
userA.id = result.body.userId
assertLocalSessions(userA.id, 0)

result = await signup(userB.email, userB.displayName)
assert.equal(result.response.status, 200, `signup B failed: ${JSON.stringify(result.body)}`)
assert.equal(result.body.emailConfirmationRequired, false)
userB.id = result.body.userId
assertLocalSessions(userB.id, 0)

const authUsers = await listAuthUsers()
const authA = authUsers.find(user => user.id === userA.id)
assert.ok(authA, 'Auth user A must exist')
assert.equal(authA.user_metadata?.display_name, undefined, 'display name must not persist in Auth metadata')
assert.equal(authA.user_metadata?.name, undefined, 'legacy name metadata must not be written')

result = await signin(userA.email)
assert.equal(result.response.status, 200, `signin A failed: ${JSON.stringify(result.body)}`)
assert.equal(result.body.displayName, userA.displayName)
const tokenA = result.body.accessToken
assert.equal((await experimentCall(tokenA, 'get_experiment_progress')).response.status, 403,
  'A signup without explicit consent must remain personal only')

result = await signin(userB.email)
assert.equal(result.response.status, 200, `signin B failed: ${JSON.stringify(result.body)}`)
assert.equal(result.body.displayName, userB.displayName)
const tokenB = result.body.accessToken
assertLocalSessions(userB.id, 1)

result = await jsonRequest(`${functionBase}/profile`, {
  method: 'POST',
  headers: publicHeaders(tokenA),
  body: JSON.stringify({
    age: 'legacy-age',
    occupation: 'legacy-occupation',
    pace: 'legacy-pace',
    level: 'legacy-level',
    levelScore: 1,
  }),
})
assert.equal(result.response.status, 404, 'legacy profile KV endpoint must stay removed')

result = await jsonRequest(`${functionBase}/display-name`)
assert.equal(result.response.status, 401, 'display-name API must reject missing bearer tokens')

result = await jsonRequest(`${functionBase}/display-name?userId=${userB.id}`, {
  headers: publicHeaders(tokenA),
})
assert.equal(result.response.status, 400, 'read API must reject request-supplied user IDs')

result = await jsonRequest(`${functionBase}/display-name`, { headers: publicHeaders(tokenA) })
assert.equal(result.response.status, 200)
assert.equal(result.body.profile.displayName, userA.displayName)
const createdAt = result.body.profile.createdAt
const firstUpdatedAt = result.body.profile.updatedAt

await new Promise(resolve => setTimeout(resolve, 20))
result = await jsonRequest(`${functionBase}/display-name`, {
  method: 'PUT',
  headers: publicHeaders(tokenA),
  body: JSON.stringify({ displayName: '  更新済み利用者A  ' }),
})
assert.equal(result.response.status, 200, `display-name update failed: ${JSON.stringify(result.body)}`)
assert.equal(result.body.profile.displayName, '更新済み利用者A')
assert.equal(result.body.profile.createdAt, createdAt)
assert.ok(Date.parse(result.body.profile.updatedAt) > Date.parse(firstUpdatedAt))

for (const accepted of ['名', '名'.repeat(50), 'Unicode😀利用者', '内部 空白', '内部\u00a0空白']) {
  result = await jsonRequest(`${functionBase}/display-name`, {
    method: 'PUT',
    headers: publicHeaders(tokenA),
    body: JSON.stringify({ displayName: accepted }),
  })
  assert.equal(result.response.status, 200, `accepted boundary failed: ${accepted.length}`)
  assert.equal(result.body.profile.displayName, accepted)
}

for (const rejected of ['   ', '名'.repeat(51), '合成\n利用者', `合成${String.fromCharCode(0x1f)}利用者`, `合成${String.fromCharCode(0x85)}利用者`]) {
  result = await jsonRequest(`${functionBase}/display-name`, {
    method: 'PUT',
    headers: publicHeaders(tokenA),
    body: JSON.stringify({ displayName: rejected }),
  })
  assert.equal(result.response.status, 400, 'invalid update must be rejected by the API')
}

for (const [label, whitespace] of [
  ['ASCII space', ' '],
  ['NBSP', '\u00a0'],
  ['IDEOGRAPHIC SPACE', '\u3000'],
  ['BOM', '\ufeff'],
]) {
  const normalized = `${label} 正規化済み`
  result = await jsonRequest(`${functionBase}/display-name`, {
    method: 'PUT',
    headers: publicHeaders(tokenA),
    body: JSON.stringify({ displayName: `${whitespace}${normalized}${whitespace}` }),
  })
  assert.equal(result.response.status, 200, `${label} must be trimmed by the Edge API`)
  assert.equal(result.body.profile.displayName, normalized)

  result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
    method: 'PATCH',
    headers: { ...publicHeaders(tokenA), Prefer: 'return=representation' },
    body: JSON.stringify({ display_name: `${whitespace}直接更新${whitespace}` }),
  })
  assert.equal(result.response.status, 400, `${label} must be rejected by direct Data API PATCH`)

  result = await signin(userA.email)
  assert.equal(result.response.status, 200, `signin must survive rejected ${label} PATCH`)
  assert.equal(result.body.displayName, normalized)
}

result = await jsonRequest(`${functionBase}/display-name`, {
  method: 'PUT',
  headers: publicHeaders(tokenA),
  body: JSON.stringify({ displayName: 'owner override', userId: userB.id }),
})
assert.equal(result.response.status, 400, 'update API must reject request-supplied owner IDs')

result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
  headers: publicHeaders(tokenB),
})
assert.equal(result.response.status, 200)
assert.deepEqual(result.body, [], 'user B must not read user A profile')

result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
  method: 'PATCH',
  headers: { ...publicHeaders(tokenB), Prefer: 'return=representation' },
  body: JSON.stringify({ display_name: '不正な他人更新' }),
})
assert.equal(result.response.status, 200)
assert.deepEqual(result.body, [], 'user B must not update user A profile')

result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
  method: 'PATCH',
  headers: publicHeaders(tokenA),
  body: JSON.stringify({ created_at: new Date(0).toISOString() }),
})
assert.ok([401, 403].includes(result.response.status), 'protected timestamp update must fail')

result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
  method: 'DELETE',
  headers: publicHeaders(tokenA),
})
assert.ok([401, 403].includes(result.response.status), 'authenticated profile delete must fail')

result = await jsonRequest(`${local.REST_URL}/profiles?select=*`, {
  headers: publicHeaders(),
})
assert.ok([401, 403].includes(result.response.status), 'anon profile read must fail')

result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userB.id}`, {
  method: 'DELETE',
  headers: serviceHeaders(),
})
assert.ok([200, 204].includes(result.response.status), 'synthetic profile deletion setup must succeed')
result = await signin(userB.email)
assert.equal(result.response.status, 409, 'profile-missing accounts must not sign in successfully')
assertLocalSessions(userB.id, 1)
assert.equal((await jsonRequest(`${local.API_URL}/auth/v1/user`, { headers: publicHeaders(tokenB) })).response.status,
  200, 'A failed sign-in must not sign out an existing session')

const triggerFailureEmail = `kai32-trigger-failure-${randomUUID()}@example.invalid`
result = await jsonRequest(`${local.API_URL}/auth/v1/admin/users`, {
  method: 'POST',
  headers: serviceHeaders(),
  body: JSON.stringify({
    email: triggerFailureEmail,
    password,
    email_confirm: true,
    user_metadata: { display_name: '   ' },
  }),
})
assert.notEqual(result.response.status, 200, 'profile trigger failure must abort Auth creation')
await assertAuthEmailAbsent(triggerFailureEmail, 'trigger failure must leave no Auth user')
result = await signup(triggerFailureEmail, '修正後の合成利用者')
assert.equal(result.response.status, 200, 'same email must succeed after the failure is corrected')
const retriedUserId = result.body.userId

await deleteAuthUser(userA.id)
result = await jsonRequest(`${local.REST_URL}/profiles?id=eq.${userA.id}`, {
  headers: serviceHeaders(),
})
assert.equal(result.response.status, 200)
assert.deepEqual(result.body, [], 'Auth deletion must cascade to profile')

await deleteAuthUser(userB.id)
await deleteAuthUser(retriedUserId)

console.log('Profile API integration: PASS (synthetic local users A/B)')

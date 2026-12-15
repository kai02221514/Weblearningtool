import { Hono } from "npm:hono@4.13.16";
import { cors } from "npm:hono@4.13.16/cors";
import { logger } from "npm:hono@4.13.16/logger";
import { createClient } from "npm:@supabase/supabase-js@2.109.0";
import { publicSigninFailure } from "../_shared/signin.ts";
import { revokeLocalSession } from "../_shared/sessionLogout.ts";
import {
  diagnosisVersionForAnswers,
  isCompatibleDiagnosisVersion,
  validateDiagnosisSaveRequest,
  validateStoredDiagnosis,
  type StoredDiagnosis,
} from "../_shared/diagnosis.ts";
import {
  isEmailNickname,
  validateDisplayNameRequest,
  validateStoredProfile,
  type Profile,
} from "../_shared/profile.ts";

const app = new Hono();
const FUNCTION_NAME = "make-server-f3d88633"

interface ServerConfig {
  supabaseUrl: string
  anonKey: string
}

class ServerConfigError extends Error {
  variables: string[]

  constructor(variables: string[]) {
    super(`Supabaseサーバー設定が不足しています: ${variables.join(", ")}`)
    this.variables = variables
  }
}

function readEnv(name: string): string {
  return Deno.env.get(name)?.trim() ?? ""
}

function getServerConfig(): ServerConfig {
  const supabaseUrl = readEnv("SUPABASE_URL")
  const anonKey = readEnv("SUPABASE_ANON_KEY")
  const missingVariables = [
    !supabaseUrl && "SUPABASE_URL",
    !anonKey && "SUPABASE_ANON_KEY",
  ].filter((value): value is string => Boolean(value))

  if (missingVariables.length > 0) {
    throw new ServerConfigError(missingVariables)
  }

  return { supabaseUrl, anonKey }
}

function createPublicClient(config: ServerConfig) {
  return createClient(config.supabaseUrl, config.anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  })
}

class SessionCleanupError extends Error {}

// Only a successful /signin response transfers ownership to the learner.
// Use the JWT issued to this request, never the caller's headers or a user ID.
async function closeTemporarySession(config: ServerConfig, accessToken: string) {
  if (!await revokeLocalSession(config.supabaseUrl, config.anonKey, accessToken)) {
    throw new SessionCleanupError()
  }
}

async function readPublicSignupSetting(config: ServerConfig): Promise<boolean | null> {
  try {
    const response = await fetch(new URL("/auth/v1/settings", config.supabaseUrl), {
      headers: { apikey: config.anonKey },
      signal: AbortSignal.timeout(3000),
    })
    if (!response.ok) return null

    const settings: { disable_signup?: unknown } | null = await response.json()
    return typeof settings?.disable_signup === "boolean" ? !settings.disable_signup : null
  } catch {
    return null
  }
}

function createUserClient(config: ServerConfig, accessToken: string) {
  return createClient(config.supabaseUrl, config.anonKey, {
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

function serverConfigErrorResponse(c: { json: (body: { error: string }, status: 500) => Response }, error: unknown) {
  if (error instanceof ServerConfigError) {
    return c.json({ error: error.message }, 500)
  }

  return null
}

function getBearerToken(authorization: string | undefined): string | null {
  if (!authorization) return null
  const match = authorization.match(/^Bearer\s+(\S+)$/i)
  return match?.[1] ?? null
}

function toStoredDiagnosis(row: Record<string, unknown>): StoredDiagnosis | null {
  return validateStoredDiagnosis({
    answers: {
      programming_experience: row.programming_experience,
      rule_confidence: row.rule_confidence,
      knowledge_concept: row.knowledge_concept,
    },
    diagnosisVersion: row.diagnosis_version,
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
  })
}

function toProfile(row: Record<string, unknown>): Profile | null {
  return validateStoredProfile({
    displayName: row.display_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  })
}

async function authenticateRequest(c: { req: { header: (name: string) => string | undefined } }) {
  const accessToken = getBearerToken(c.req.header("Authorization"))
  if (!accessToken) return null

  const config = getServerConfig()
  const publicClient = createPublicClient(config)
  const { data: { user }, error } = await publicClient.auth.getUser(accessToken)

  if (error || !user) return null

  return {
    user,
    userClient: createUserClient(config, accessToken),
  }
}

async function readOwnProfile(
  userClient: ReturnType<typeof createUserClient>,
  userId: string,
): Promise<{ profile: Profile | null; errorCode: string | null }> {
  const { data, error } = await userClient
    .from("profiles")
    .select("display_name, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle()

  if (error) {
    return { profile: null, errorCode: error.code ?? "unknown" }
  }

  const profile = data ? toProfile(data) : null
  return { profile, errorCode: data && !profile ? "invalid-profile" : null }
}

app.use("*", logger(console.log));

app.use(
  "/*",
  cors({
    origin: readEnv("APP_ALLOWED_ORIGIN") || "*",
    allowHeaders: ["authorization", "x-client-info", "apikey", "content-type"],
    allowMethods: ["POST", "PUT", "GET", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

app.get("/health", (c) => {
  return c.json({ status: "ok" });
});

// The ten-chapter signup requires the matching catalog, notice and both consents.
// Older eight-unit forms keep their original two-field payload.
function isSignupConsent(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || !("version" in value) || !("reflections" in value)) return false
  if ("catalog" in value || "notice" in value) {
    return Object.keys(value).length === 4 && value.version === "follow-up-consent/7"
      && value.reflections === true && "catalog" in value && value.catalog === "experiment-ten/v1"
      && "notice" in value && value.notice === "ten-prior/v2"
  }
  return Object.keys(value).length === 2 && typeof value.reflections === "boolean"
    && (value.version === "follow-up-consent/4" || value.version === "follow-up-consent/5" || value.version === "follow-up-consent/6")
}

app.post("/signup", async (c) => {
  try {
    const config = getServerConfig()
    const signupEnabled = await readPublicSignupSetting(config)
    if (signupEnabled === null) {
      return c.json({ error: "新規登録の受付状況を確認できません" }, 503)
    }
    if (!signupEnabled) {
      return c.json({ error: "新規アカウントの登録は受け付けていません" }, 403)
    }

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: "入力形式が正しくありません" }, 400)
    }

    if (
      typeof body !== "object"
      || body === null
      || Array.isArray(body)
      || Object.keys(body).some(key => !["email", "password", "displayName", "researchConsent"].includes(key))
      || typeof (body as Record<string, unknown>).email !== "string"
      || typeof (body as Record<string, unknown>).password !== "string"
    ) {
      return c.json({ error: "すべてのフィールドが必要です" }, 400);
    }

    const { email, password } = body as { email: string; password: string }
    const displayNameValidation = validateDisplayNameRequest({
      displayName: (body as Record<string, unknown>).displayName,
    })
    if (!email || !password || !displayNameValidation.success) {
      return c.json({ error: "ニックネーム、メールアドレス、パスワードを正しく入力してください" }, 400)
    }

    const displayName = displayNameValidation.displayName
    if (isEmailNickname(displayName)) {
      return c.json({ error: "ニックネームには本名やメールアドレスを使わないでください。" }, 400)
    }

    // Missing is the legacy, personal-only signup. Never coerce unchecked or stale input.
    const consent = (body as Record<string, unknown>).researchConsent
    const metadata: Record<string, unknown> = { display_name: displayName }
    if (consent !== undefined) {
      if (!isSignupConsent(consent)) {
        return c.json({ error: "研究参加の登録内容を確認できません。画面を再読み込みして、最新の説明をご確認ください。" }, 400)
      }
      metadata.signup_research_consent = consent
    }

    const publicClient = createPublicClient(config)
    const { data, error } = await publicClient.auth.signUp({
      email,
      password,
      options: { data: metadata },
    })

    if (error) {
      console.log(`サインアップエラー: ${error.code ?? "unknown"} (HTTP ${error.status ?? "unknown"})`)
      if (error.code === "signup_disabled" || error.code === "email_provider_disabled") {
        return c.json({ error: "新規アカウントの登録は受け付けていません" }, 403)
      }
      if (error.status === 429 || error.code === "over_email_send_rate_limit" || error.code === "over_request_rate_limit") {
        return c.json({ error: "登録が混み合っています。時間をおいてもう一度お試しください" }, 429)
      }
      if (error.code === "email_address_not_authorized") {
        return c.json({ error: "確認メールを送信できません。研究担当者にお問い合わせください" }, 503)
      }
      if (!error.status || error.status >= 500) {
        if (consent !== undefined) {
          return c.json({ error: "登録を完了できませんでした。画面を再読み込みし、最新の研究説明をご確認ください。" }, 500)
        }
        return c.json({ error: "アカウントを作成できませんでした。時間をおいてもう一度お試しください" }, 500)
      }
      if (error.code === "user_already_exists" || error.code === "email_exists") {
        return c.json({ error: "すでに登録済みの場合はログインしてください" }, 400)
      }
      if (error.code === "weak_password") {
        return c.json({ error: "パスワードが要件を満たしていません。より長く推測されにくいパスワードを入力してください" }, 400)
      }
      return c.json({ error: "メールアドレスとパスワードを確認してください" }, 400)
    }

    try {
      if (!data.user) {
        return c.json({ error: "ユーザー作成結果を確認できません" }, 500)
      }

      if (!data.session) {
        // Supabase may return an obfuscated user for a repeated signup.
        return c.json({ success: true, emailConfirmationRequired: true })
      }

      const userClient = createUserClient(config, data.session.access_token)
      const { profile, errorCode } = await readOwnProfile(userClient, data.user.id)
      if (!profile || profile.displayName !== displayName) {
        // Profile creation is part of the Auth insert transaction. A failed read
        // does not show that this request created an account that we can delete.
        console.log(`サインアップprofile検証エラー: ${errorCode ?? "missing-or-mismatched"}`)
        return c.json({ error: "必須プロフィールを確認できませんでした" }, 500)
      }

      if (consent !== undefined) {
        const { data: progress, error: progressError } = await userClient.rpc("get_experiment_progress")
        if (progressError || !progress?.metrics_scope || progress.needs_initial_assessment !== true) {
          return c.json({ error: "アカウントを作成しましたが、研究参加の登録を確認できません。診断前に研究担当者にご相談ください。" }, 503)
        }
      }

      return c.json({
        success: true,
        emailConfirmationRequired: false,
        userId: data.user.id,
        email: data.user.email,
        displayName: profile.displayName,
      })
    } finally {
      if (data.session) await closeTemporarySession(config, data.session.access_token)
    }
  } catch (error) {
    if (error instanceof SessionCleanupError) {
      console.log("サインアップ時の一時セッション終了に失敗")
      return c.json({ error: "登録時の一時セッション終了を確認できません。再登録せず、研究担当者にご相談ください。" }, 503)
    }
    const configResponse = serverConfigErrorResponse(c, error)
    if (configResponse) return configResponse

    console.log(`サインアップ処理エラー: ${error instanceof Error ? error.name : "unknown"}`);
    return c.json({ error: "サインアップに失敗しました" }, 500);
  }
});

app.post("/signin", async (c) => {
  try {
    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: "ログインの入力形式が正しくありません" }, 400)
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return c.json({ error: "ログインの入力形式が正しくありません" }, 400)
    }
    const { email, password } = body as Record<string, unknown>
    if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
      return c.json({ error: "メールアドレスとパスワードが必要です" }, 400)
    }
    const loginEmail = email.trim()
    if (!/^[^\s@]+@[^\s@]+$/.test(loginEmail)) {
      return c.json({ error: "メールアドレスの形式を確認してください" }, 400)
    }

    const config = getServerConfig()
    const publicClient = createPublicClient(config)
    const { data, error } = await publicClient.auth.signInWithPassword({ email: loginEmail, password })
    let handedOff = false
    try {
      if (error || !data.session || !data.user) {
        console.log(`サインインエラー: ${error?.code ?? "session not returned"}`)
        const failure = publicSigninFailure(error ?? undefined)
        return c.json({ error: failure.message }, failure.status)
      }

      const { profile, errorCode } = await readOwnProfile(
        createUserClient(config, data.session.access_token),
        data.user.id,
      )
      if (!profile) {
        console.log(`サインインprofile取得エラー: ${errorCode ?? "missing"}`)
        return c.json({ error: "必須プロフィールを確認できないためログインできません" }, errorCode ? 500 : 409)
      }

      const response = c.json({
        success: true,
        accessToken: data.session.access_token,
        userId: data.user.id,
        email: data.user.email,
        displayName: profile.displayName,
      });
      handedOff = true
      return response
    } finally {
      if (!handedOff && data.session) await closeTemporarySession(config, data.session.access_token)
    }
  } catch (error) {
    if (error instanceof SessionCleanupError) {
      console.log("サインイン時の一時セッション終了に失敗")
      return c.json({ error: "ログイン時の一時セッション終了を確認できません。研究担当者にご相談ください。" }, 503)
    }
    console.log(`サインイン処理エラー: ${error instanceof Error ? error.name : "unknown"}`);
    return c.json({ error: "サインインに失敗しました" }, 500);
  }
});

app.get("/display-name", async (c) => {
  try {
    if (Object.keys(c.req.query()).length > 0) {
      return c.json({ error: "表示名取得要求の形式が正しくありません" }, 400)
    }

    const authenticated = await authenticateRequest(c)
    if (!authenticated) {
      return c.json({ error: "Unauthorized" }, 401)
    }

    const { profile, errorCode } = await readOwnProfile(
      authenticated.userClient,
      authenticated.user.id,
    )
    if (errorCode) {
      console.log(`表示名取得DBエラー: ${errorCode}`)
      return c.json({ error: "表示名の取得に失敗しました" }, 500)
    }
    if (!profile) {
      return c.json({ error: "必須プロフィールが存在しません" }, 409)
    }

    return c.json({ profile })
  } catch (error) {
    const configResponse = serverConfigErrorResponse(c, error)
    if (configResponse) return configResponse

    console.log(`表示名取得処理エラー: ${error instanceof Error ? error.name : "unknown"}`)
    return c.json({ error: "表示名の取得に失敗しました" }, 500)
  }
});

app.put("/display-name", async (c) => {
  try {
    const authenticated = await authenticateRequest(c)
    if (!authenticated) {
      return c.json({ error: "Unauthorized" }, 401)
    }

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: "表示名の形式が正しくありません" }, 400)
    }

    const validation = validateDisplayNameRequest(body)
    if (!validation.success) {
      return c.json({ error: "ニックネームは改行・制御文字を含まない1〜50文字で入力してください" }, 400)
    }
    if (isEmailNickname(validation.displayName)) {
      return c.json({ error: "ニックネームには本名やメールアドレスを使わないでください。" }, 400)
    }

    const { data, error } = await authenticated.userClient
      .from("profiles")
      .update({ display_name: validation.displayName })
      .eq("id", authenticated.user.id)
      .select("display_name, created_at, updated_at")
      .maybeSingle()

    if (error) {
      console.log(`表示名更新DBエラー: ${error.code ?? "unknown"}`)
      return c.json({ error: "表示名の更新に失敗しました" }, 500)
    }

    const profile = data ? toProfile(data) : null
    if (!profile) {
      return c.json({ error: "必須プロフィールが存在しません" }, 409)
    }

    return c.json({ success: true, profile })
  } catch (error) {
    const configResponse = serverConfigErrorResponse(c, error)
    if (configResponse) return configResponse

    console.log(`表示名更新処理エラー: ${error instanceof Error ? error.name : "unknown"}`)
    return c.json({ error: "表示名の更新に失敗しました" }, 500)
  }
});

app.get("/diagnosis", async (c) => {
  try {
    const params = new URL(c.req.url).searchParams
    const experimentCurriculum = params.get("curriculum") === "experiment-v1"
    if (params.size !== (experimentCurriculum ? 1 : 0)) {
      return c.json({ error: "診断取得要求の形式が正しくありません" }, 400)
    }

    const authenticated = await authenticateRequest(c)
    if (!authenticated) {
      return c.json({ error: "Unauthorized" }, 401)
    }

    const { data, error } = await authenticated.userClient
      .from("user_diagnoses")
      .select("programming_experience, rule_confidence, knowledge_concept, diagnosis_version, completed_at, updated_at")
      .eq("user_id", authenticated.user.id)
      .maybeSingle()

    if (error) {
      console.log(`診断取得DBエラー: ${error.code ?? "unknown"}`)
      return c.json({ error: "診断状態の取得に失敗しました" }, 500)
    }

    if (!data) {
      return c.json({ status: "incomplete", reason: "missing" })
    }

    const diagnosis = toStoredDiagnosis(data)
    if (!diagnosis || !isCompatibleDiagnosisVersion(diagnosis.diagnosisVersion, experimentCurriculum)) {
      return c.json({ status: "incomplete", reason: "incompatible" })
    }

    return c.json({ status: "complete", diagnosis })
  } catch (error) {
    console.log(`診断取得処理エラー: ${error instanceof Error ? error.name : "unknown"}`)
    return c.json({ error: "診断状態の取得に失敗しました" }, 500)
  }
});

app.put("/diagnosis", async (c) => {
  try {
    const authenticated = await authenticateRequest(c)
    if (!authenticated) {
      return c.json({ error: "Unauthorized" }, 401)
    }

    let body: unknown
    try {
      body = await c.req.json()
    } catch {
      return c.json({ error: "診断回答の形式が正しくありません" }, 400)
    }

    const validation = validateDiagnosisSaveRequest(body)
    if (!validation.success) {
      return c.json({ error: "診断回答の形式が正しくありません" }, 400)
    }

    const { data, error } = await authenticated.userClient
      .from("user_diagnoses")
      .upsert({
        user_id: authenticated.user.id,
        programming_experience: validation.data.programming_experience,
        rule_confidence: validation.data.rule_confidence,
        knowledge_concept: validation.data.knowledge_concept,
        diagnosis_version: diagnosisVersionForAnswers(validation.data),
      }, { onConflict: "user_id" })
      .select("programming_experience, rule_confidence, knowledge_concept, diagnosis_version, completed_at, updated_at")
      .single()

    if (error) {
      if (error.code === "PT409" && error.message === "Diagnosis is already fixed") {
        return c.json({ code: "DIAGNOSIS_FIXED", error: "初回診断はすでに保存されています。" }, 409)
      }
      console.log(`診断保存DBエラー: ${error.code ?? "unknown"}`)
      return c.json({ error: "診断の保存に失敗しました" }, 500)
    }

    const diagnosis = toStoredDiagnosis(data)
    if (!diagnosis) {
      console.log("診断保存応答エラー: stored row did not satisfy the diagnosis contract")
      return c.json({ error: "診断の保存に失敗しました" }, 500)
    }

    return c.json({ success: true, status: "complete", diagnosis })
  } catch (error) {
    console.log(`診断保存処理エラー: ${error instanceof Error ? error.name : "unknown"}`)
    return c.json({ error: "診断の保存に失敗しました" }, 500)
  }
});

function normalizeFunctionRequest(request: Request): Request {
  const url = new URL(request.url)
  const prefixes = [
    `/functions/v1/${FUNCTION_NAME}`,
    `/${FUNCTION_NAME}`,
  ]

  for (const prefix of prefixes) {
    if (url.pathname === prefix) {
      url.pathname = "/"
      break
    }

    if (url.pathname.startsWith(`${prefix}/`)) {
      url.pathname = url.pathname.slice(prefix.length)
      break
    }
  }

  if (url.toString() === request.url) return request

  return new Request(url.toString(), {
    method: request.method,
    headers: request.headers,
    body: request.method === "GET" || request.method === "HEAD" ? null : request.body,
    redirect: request.redirect,
  })
}

Deno.serve((request) => app.fetch(normalizeFunctionRequest(request)));

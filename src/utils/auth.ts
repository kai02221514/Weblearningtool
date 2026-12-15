import { DiagnosisFixedError } from './diagnosisFixedError'
import { TEN_CATALOG_VERSION, TEN_CURRICULUM } from '../domain/tenCurriculum'
import { learnerFetch, type LearnerAccess } from './learnerSession'
import {
  SUPABASE_FUNCTION_URL,
  SUPABASE_PUBLISHABLE_KEY,
  validateSupabaseConfig,
} from '../config/supabase'
import {
  diagnosisVersionForAnswers,
  isCompatibleDiagnosisVersion,
  validateStoredDiagnosis,
  type DiagnosisAnswers,
  type DiagnosisReadResult,
  type StoredDiagnosis,
} from '../../supabase/functions/_shared/diagnosis'
import type { Profile } from '../../supabase/functions/_shared/profile'

export interface SignupData {
  email: string
  password: string
  displayName: string
  researchConsent?: {
    version: 'follow-up-consent/4' | 'follow-up-consent/5' | 'follow-up-consent/6'
    reflections: boolean
    notice?: never
  } | {
    version: 'follow-up-consent/7'
    reflections: true
    notice: 'ten-prior/v2'
  }
}

export interface SigninData {
  email: string
  password: string
}

type SignupResponse =
  | { success: true; emailConfirmationRequired: true }
  | { success: boolean; emailConfirmationRequired?: false; userId: string; email?: string; displayName: string }

interface SigninResponse {
  success: boolean
  accessToken: string
  userId: string
  email?: string
  displayName: string
}

interface ApiPayload {
  error?: unknown
  [key: string]: unknown
}

async function parseResponse(response: Response): Promise<ApiPayload> {
  const contentType = response.headers.get('content-type') ?? ''

  if (contentType.includes('application/json')) {
    try {
      const payload: unknown = await response.json()
      return isApiPayload(payload)
        ? payload
        : { error: `Supabase Edge Function returned HTTP ${response.status}` }
    } catch {
      return { error: `Supabase Edge Function returned invalid JSON with HTTP ${response.status}` }
    }
  }

  const text = await response.text()
  const isHtml = contentType.includes('text/html') || text.trim().startsWith('<')

  return {
    error: isHtml || !text
      ? `Supabase Edge Function returned HTTP ${response.status}`
      : text,
  }
}

function isApiPayload(payload: unknown): payload is ApiPayload {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload)
}

function getErrorMessage(payload: ApiPayload, fallback: string): string {
  return typeof payload.error === 'string' && payload.error
    ? payload.error
    : fallback
}

async function requestEdgeFunction<T>(
  path: string,
  init: RequestInit,
  fallbackError: string,
  accessToken?: LearnerAccess,
): Promise<T> {
  validateSupabaseConfig()

  let response: Response

  try {
    const url = `${SUPABASE_FUNCTION_URL}${path}`
    response = accessToken === undefined
      ? await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) })
      : await learnerFetch(accessToken, url, init)
  } catch {
    throw new Error(
      'Supabaseへ接続できません。接続先URL、ネットワーク、Edge Functionのデプロイ状態を確認してください。',
    )
  }

  const result = await parseResponse(response)

  if (response.status === 409 && path === '/diagnosis' && result.code === 'DIAGNOSIS_FIXED') {
    throw new DiagnosisFixedError()
  }
  if (!response.ok) {
    throw new Error(`${getErrorMessage(result, fallbackError)} (HTTP ${response.status})`)
  }

  return result as T
}

export async function signup(data: SignupData) {
  const ten = import.meta.env.VITE_LEARNING_CURRICULUM === TEN_CURRICULUM
  const consent = data.researchConsent
  if (ten && (consent?.notice !== 'ten-prior/v2' || consent.version !== 'follow-up-consent/7' || consent.reflections !== true)) {
    throw new Error('登録内容を確認できません。画面を再読み込みして、最新の研究説明をご確認ください。')
  }
  const payload = ten
    ? { ...data, researchConsent: { ...data.researchConsent, catalog: TEN_CATALOG_VERSION } }
    : data
  return requestEdgeFunction<SignupResponse>('/signup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(payload),
  }, 'サインアップに失敗しました')
}

export async function signin(data: SigninData) {
  return requestEdgeFunction<SigninResponse>('/signin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(data),
  }, 'サインインに失敗しました')
}

export async function getDisplayName(accessToken: LearnerAccess): Promise<Profile> {
  const result = await requestEdgeFunction<{ profile: Profile }>('/display-name', {
    method: 'GET',
    headers: authenticatedHeaders(),
  }, '表示名の取得に失敗しました', accessToken)

  return result.profile
}

export async function updateDisplayName(
  displayName: string,
  accessToken: LearnerAccess,
): Promise<Profile> {
  const result = await requestEdgeFunction<{ success: boolean; profile: Profile }>('/display-name', {
    method: 'PUT',
    headers: authenticatedHeaders(),
    body: JSON.stringify({ displayName }),
  }, '表示名の更新に失敗しました', accessToken)

  return result.profile
}

function authenticatedHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_PUBLISHABLE_KEY,
  }
}

export function buildDiagnosisSavePayload(answers: DiagnosisAnswers) {
  return {
    answers: {
      programming_experience: answers.programming_experience,
      rule_confidence: answers.rule_confidence,
      knowledge_concept: answers.knowledge_concept,
    },
  }
}

export async function getDiagnosis(accessToken: LearnerAccess, experimentCurriculum = false): Promise<DiagnosisReadResult> {
  const path = experimentCurriculum ? '/diagnosis?curriculum=experiment-v1' : '/diagnosis'
  const result = await requestEdgeFunction<DiagnosisReadResult>(path, {
    method: 'GET',
    headers: authenticatedHeaders(),
  }, '診断状態の取得に失敗しました', accessToken)
  if (result.status === 'incomplete') return result
  const diagnosis = validateStoredDiagnosis(result.diagnosis)
  if (!diagnosis || !isCompatibleDiagnosisVersion(diagnosis.diagnosisVersion, experimentCurriculum)) {
    return { status: 'incomplete', reason: 'incompatible' }
  }
  return { status: 'complete', diagnosis }
}

export async function saveDiagnosis(
  answers: DiagnosisAnswers,
  accessToken: LearnerAccess,
): Promise<StoredDiagnosis> {
  const result = await requestEdgeFunction<{
    success: boolean
    status: 'complete'
    diagnosis: StoredDiagnosis
  }>('/diagnosis', {
    method: 'PUT',
    headers: authenticatedHeaders(),
    body: JSON.stringify(buildDiagnosisSavePayload(answers)),
  }, '診断の保存に失敗しました', accessToken)

  const saved = validateStoredDiagnosis(result.diagnosis)
  if (!saved || saved.diagnosisVersion !== diagnosisVersionForAnswers(answers)
    || saved.answers.programming_experience !== answers.programming_experience
    || saved.answers.rule_confidence !== answers.rule_confidence
    || saved.answers.knowledge_concept !== answers.knowledge_concept) {
    throw new Error('保存した診断の版と回答を確認できませんでした。')
  }
  return saved
}

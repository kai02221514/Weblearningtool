import { validateDiagnosisAnswers, type DiagnosisAnswers } from '../../supabase/functions/_shared/diagnosis'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, validateSupabaseConfig } from '../config/supabase'
import { isMvpNodeId, type MvpNodeId } from '../domain/mvpScope'

export class ExperimentAccessError extends Error {
  constructor(status: 401 | 403) {
    super(status === 401
      ? 'ログインの有効期限が切れました。ログインし直してください。'
      : 'このアカウントでは研究用の学習を開始・再開できません。案内されたアカウントか確認し、利用できない場合は研究担当者にお問い合わせください。')
  }
}

export async function requestExperimentProgress(
  accessToken: string,
  operation: 'get_experiment_progress' | 'save_experiment_diagnosis' | 'complete_experiment_unit'
    | 'log_experiment_survey_event' | 'get_experiment_survey' | 'finish_experiment_learning' | 'submit_experiment_survey',
  message: string,
  body: Record<string, unknown> = {},
): Promise<Response> {
  validateSupabaseConfig()
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${operation}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new Error(message) })
  if (response.status === 401 || response.status === 403) {
    throw new ExperimentAccessError(response.status)
  }
  if (operation === 'log_experiment_survey_event' && response.status === 409) {
    const data = await response.json().catch(() => null)
    if (data?.code === 'PT409') throw new Error('学習は終了済みです。再ログインするとアンケートを開けます。')
  }
  if (!response.ok) throw new Error(message)
  return response
}

export async function loadExperimentProgress(accessToken: string): Promise<{
  diagnosis: DiagnosisAnswers | null
  completedNodeIds: MvpNodeId[]
}> {
  const message = '保存済みの診断と学習進捗を読み込めませんでした。'
  const response = await requestExperimentProgress(accessToken, 'get_experiment_progress', message)
  const data: unknown = await response.json().catch(() => { throw new Error(message) })
  if (!data || typeof data !== 'object' || !('diagnosis' in data) || !('completed_node_ids' in data)) {
    throw new Error(message)
  }
  if (!Array.isArray(data.completed_node_ids) || !data.completed_node_ids.every(isMvpNodeId)) {
    throw new Error(message)
  }
  if (data.diagnosis === null) {
    if (data.completed_node_ids.length > 0) throw new Error(message)
    return { diagnosis: null, completedNodeIds: [] }
  }
  const diagnosis = validateDiagnosisAnswers(data.diagnosis)
  if (!diagnosis.success) throw new Error(message)
  return { diagnosis: diagnosis.data, completedNodeIds: data.completed_node_ids }
}

export async function saveExperimentDiagnosis(answers: DiagnosisAnswers, accessToken: string): Promise<DiagnosisAnswers> {
  await requestExperimentProgress(accessToken, 'save_experiment_diagnosis', '診断を保存できませんでした。', {
    p_programming_experience: answers.programming_experience,
    p_rule_confidence: answers.rule_confidence,
    p_knowledge_concept: answers.knowledge_concept,
  })
  return answers
}

export async function completeExperimentUnit(accessToken: string, nodeId: MvpNodeId): Promise<void> {
  await requestExperimentProgress(
    accessToken, 'complete_experiment_unit', '単元の完了を保存できませんでした。もう一度お試しください。',
    { p_node_id: nodeId },
  )
}

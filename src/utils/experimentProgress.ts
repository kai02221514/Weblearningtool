import { DiagnosisFixedError } from './diagnosisFixedError'
import { learnerFetch, type LearnerAccess } from './learnerSession'
import { validateDiagnosisAnswers, type DiagnosisAnswers } from '../../supabase/functions/_shared/diagnosis'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, validateSupabaseConfig } from '../config/supabase'
import { isLearningNodeId, type LearningNodeId } from '../domain/mvpScope'

export class ExperimentAccessError extends Error {
  constructor(readonly status: 401 | 403) {
    super(status === 401
      ? 'ログインの有効期限が切れました。ログインし直してください。'
      : '研究記録へのアクセス権がありません。')
  }
}

export class ExperimentLearningEndedError extends Error {}

export async function requestExperimentProgress(
  accessToken: LearnerAccess,
  operation: 'answer_initial_assessment' | 'record_learning_metric' | 'get_experiment_progress' | 'save_experiment_diagnosis' | 'complete_experiment_unit'
    | 'log_experiment_survey_event' | 'get_experiment_survey' | 'finish_experiment_learning' | 'submit_experiment_survey',
  message: string,
  body: Record<string, unknown> = {},
): Promise<Response> {
  validateSupabaseConfig()
  const response = await learnerFetch(accessToken, `${SUPABASE_URL}/rest/v1/rpc/${operation}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(body),
    keepalive: operation === 'record_learning_metric',
  }).catch(() => { throw new Error(message) })
  if (response.status === 401 || response.status === 403) {
    throw new ExperimentAccessError(response.status)
  }
  if (['log_experiment_survey_event', 'save_experiment_diagnosis', 'answer_initial_assessment', 'record_learning_metric'].includes(operation) && response.status === 409) {
    const data = await response.json().catch(() => null)
    if (data?.code === 'PT409' && data.message === 'Diagnosis is already fixed') throw new DiagnosisFixedError()
    if (data?.code === 'PT409') throw new ExperimentLearningEndedError('学習は終了済みです。再ログインするとアンケートを開けます。')
  }
  if (!response.ok) throw new Error(message)
  return response
}

export async function loadExperimentProgress(accessToken: LearnerAccess): Promise<{
  diagnosis: DiagnosisAnswers | null
  completedNodeIds: LearningNodeId[]
  surveyIssued: boolean
  surveyStageTracking: boolean
  listRecommendationQuestion?: boolean
  metricsScope?: string
  needsInitialAssessment?: boolean
  introQuizFailed?: boolean
}> {
  const message = '保存済みの診断と学習進捗を読み込めませんでした。'
  const response = await requestExperimentProgress(accessToken, 'get_experiment_progress', message)
  const data: unknown = await response.json().catch(() => { throw new Error(message) })
  if (!data || typeof data !== 'object' || !('diagnosis' in data) || !('completed_node_ids' in data)) {
    throw new Error(message)
  }
  if (!Array.isArray(data.completed_node_ids) || !data.completed_node_ids.every(isLearningNodeId)) {
    throw new Error(message)
  }
  const surveyFeatures = {
    ...('list_recommendation_question' in data ? { listRecommendationQuestion: data.list_recommendation_question === true } : {}),
    ...('intro_quiz_failed' in data ? { introQuizFailed: data.intro_quiz_failed === true } : {}),
    ...('metrics_scope' in data && typeof data.metrics_scope === 'string' ? {
      metricsScope: data.metrics_scope,
      needsInitialAssessment: 'needs_initial_assessment' in data && data.needs_initial_assessment === true,
    } : {}),
    surveyIssued: 'survey_issued' in data && data.survey_issued === true,
    surveyStageTracking: 'survey_stage_tracking' in data && data.survey_stage_tracking === true,
  }
  if (data.diagnosis === null) {
    if (data.completed_node_ids.length > 0) throw new Error(message)
    return { diagnosis: null, completedNodeIds: [], ...surveyFeatures }
  }
  const diagnosis = validateDiagnosisAnswers(data.diagnosis)
  if (!diagnosis.success) throw new Error(message)
  return { diagnosis: diagnosis.data, completedNodeIds: data.completed_node_ids, ...surveyFeatures }
}

export async function saveExperimentDiagnosis(answers: DiagnosisAnswers, accessToken: LearnerAccess, scope?: string): Promise<DiagnosisAnswers> {
  await requestExperimentProgress(accessToken, scope ? 'answer_initial_assessment' : 'save_experiment_diagnosis', '診断を保存できませんでした。', {
    p_scope: scope,
    p_programming_experience: answers.programming_experience,
    p_rule_confidence: answers.rule_confidence,
    p_knowledge_concept: answers.knowledge_concept,
  })
  return answers
}

export async function completeExperimentUnit(accessToken: LearnerAccess, nodeId: LearningNodeId): Promise<void> {
  await requestExperimentProgress(
    accessToken, 'complete_experiment_unit', '単元の完了を保存できませんでした。もう一度お試しください。',
    { p_node_id: nodeId },
  )
}

import type { LearnerAccess } from './learnerSession'
import type { LearningNodeId } from '../domain/mvpScope'
import type { RecommendationReason } from '../domain/routeGeneration'
import type { PracticeErrorId } from '../features/learning/learningRecords'
import { requestExperimentProgress } from './experimentProgress'

export type SurveyAnswer = number | 'unseen' | 'unanswered'
export type SurveyAnswers = Record<string, SurveyAnswer>
export type SurveyLearningStage = 'quiz' | 'practice' | 'reflection'
export type RecommendationInfluence = 'yes' | 'no'

interface SurveyScaleOption {
  value: number
  label: string
}

export interface SurveyQuestion {
  id: string
  text: string
  available: boolean
  section?: string
  scale?: SurveyScaleOption[]
  reference_node_id?: LearningNodeId | null
  reference_material_version?: string
}

export interface ExperimentSurvey {
  id: string
  version: string
  questions: SurveyQuestion[]
  scale: SurveyScaleOption[]
  answers: Record<string, SurveyAnswer | 'not_applicable'> | null
  feedback_enabled?: boolean
  feedback?: string | null
  initial_node_id?: LearningNodeId | null
  sequence_node_ids?: LearningNodeId[]
  recommendation_node_id?: LearningNodeId | null
  error_code?: PracticeErrorId | null
  error_origin?: 'natural' | 'seeded'
  error_node_id?: LearningNodeId
}

export interface RecommendationDisplay {
  route_version: string
  catalog_version: string
  data_version: string
  candidates: {
    node_id: string
    position: number
    startable: boolean
    reasons: RecommendationReason['reasonCode'][]
  }[]
}

export interface PracticeErrorDisplay {
  id: string
  error_code: PracticeErrorId
  origin: 'seeded' | 'natural' | 'unknown'
  explanation_shown: boolean
  review_shown: boolean
}

export type TimerAction = 'start' | 'pause' | 'resume' | 'cancel' | 'notice'
export type LearningMetric =
  | { type: 'quiz'; values: { score: number; passed: boolean; max_score: number; pass_score: number } }
  | { type: 'practice'; values: Record<string, 'detected' | 'corrected' | 'indeterminate'> }
  | { type: 'preference'; values: { action: 'keep' | 'clear' } | { action: 'select'; target: string } }
  | { type: 'timer'; values: { action: TimerAction } }
  | { type: 'hint'; values: Record<string, never> }
  | { type: 'lease'; values: { session_id: string } }
  | { type: 'active'; values: { session_id: string; ms: number } }

type SurveyEvent =
  | { kind: 'metric'; id: string; scope: string; visitId: string | null; data: LearningMetric }
  | { kind: 'display'; id: string; data: RecommendationDisplay }
  | { kind: 'start'; id: string; data: {
    node_id: string
    entry: 'list' | 'recommendation' | 'support'
    display_id?: string
    list_display_id?: string
    recommendation_influence?: RecommendationInfluence
    material_version?: string
    question_set_version?: string
  } }
  | { kind: 'stage'; id: string; data: { stage: SurveyLearningStage } }
  | { kind: 'complete'; id: string; data: Record<string, never> }
  | { kind: 'error'; id: string; data: Omit<PracticeErrorDisplay, 'id'> & { visit_id: string } }

export async function logSurveyEvent(token: LearnerAccess, event: SurveyEvent): Promise<void> {
  if (event.kind === 'metric') {
    await requestExperimentProgress(token, 'record_learning_metric', '追加の学習記録を保存できませんでした。再試行してください。', {
      p_scope: event.scope, p_id: event.id, p_visit: event.visitId, p_kind: event.data.type, p_data: event.data.values,
    })
    return
  }
  await requestExperimentProgress(token, 'log_experiment_survey_event', '学習体験を保存できませんでした。再試行してください。', {
    p_kind: event.kind,
    p_id: event.id,
    p_data: event.data,
  })
}

// Flush in UI order. Keep the original event and ID if its response is lost.
export class SurveyEventQueue {
  private events: SurveyEvent[] = []
  private pending: Promise<void> | undefined

  constructor(private readonly token: LearnerAccess) {}

  enqueue(event: SurveyEvent): Promise<void> {
    this.events.push(event)
    return this.flush()
  }

  flush(): Promise<void> {
    this.pending ??= this.drain()
      .finally(() => { this.pending = undefined })
      .then(() => this.events.length > 0 ? this.flush() : undefined)
    return this.pending
  }

  private async drain(): Promise<void> {
    while (this.events.length > 0) {
      await logSurveyEvent(this.token, this.events[0])
      this.events.shift()
    }
  }
}

export async function loadExperimentSurvey(token: LearnerAccess): Promise<ExperimentSurvey | null> {
  const response = await requestExperimentProgress(token, 'get_experiment_survey', '保存済みのアンケートを読み込めませんでした。')
  return response.json()
}

export async function finishExperimentLearning(token: LearnerAccess): Promise<ExperimentSurvey> {
  const response = await requestExperimentProgress(token, 'finish_experiment_learning', '学習終了を保存できませんでした。再試行してください。')
  return response.json()
}

export async function submitExperimentSurvey(token: LearnerAccess, surveyId: string, answers: SurveyAnswers, feedback?: string): Promise<ExperimentSurvey> {
  const response = await requestExperimentProgress(token, 'submit_experiment_survey', '回答を保存できませんでした。再試行してください。', {
    p_id: surveyId,
    p_answers: feedback?.trim() ? { ...answers, _feedback: feedback.trim() } : answers,
  })
  return response.json()
}

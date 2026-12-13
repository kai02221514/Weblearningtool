import { learnerFetch, type LearnerAccess } from './learnerSession'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabase'
import { isLearningNodeId, type LearningNodeId } from '../domain/mvpScope'
import {
  isGoalAttainment,
  isPracticeErrorId,
  type LearningReflection,
  type PracticeErrorId,
  type PracticeReview,
  type ReflectionAnswers,
} from '../features/learning/learningRecords'

const restUrl = `${SUPABASE_URL}/rest/v1`

async function request(accessToken: LearnerAccess, path: string, message: string, body?: object) {
  try {
    const response = await learnerFetch(accessToken, `${restUrl}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) throw new Error()
    return response
  } catch {
    throw new Error(message)
  }
}

export async function loadLearningRecords(accessToken: LearnerAccess): Promise<{
  reflections: LearningReflection[]
  practiceReviews: PracticeReview[]
}> {
  const message = '学習記録を読み込めませんでした。もう一度お試しください。'
  try {
    const [reflectionResponse, practiceResponse] = await Promise.all([
      request(accessToken, 'user_learning_reflections?select=node_id,goal_attainment,difficulty,next_action,updated_at', message),
      request(accessToken, 'user_practice_reviews?select=node_id,error_ids', message),
    ])
    const reflections: unknown = await reflectionResponse.json()
    const practiceReviews: unknown = await practiceResponse.json()
    if (!Array.isArray(reflections) || !Array.isArray(practiceReviews)) throw new Error()
    return {
      reflections: reflections.map(row => {
        if (!row || !isLearningNodeId(row.node_id)
          || !(row.goal_attainment === null || isGoalAttainment(row.goal_attainment))
          || typeof row.difficulty !== 'string' || typeof row.next_action !== 'string'
          || typeof row.updated_at !== 'string' || !Number.isFinite(Date.parse(row.updated_at))) throw new Error()
        return {
          nodeId: row.node_id,
          goalAttainment: row.goal_attainment,
          difficulty: row.difficulty,
          nextAction: row.next_action,
          updatedAt: row.updated_at,
        }
      }),
      practiceReviews: practiceReviews.map(row => {
        if (!row || !isLearningNodeId(row.node_id)
          || !Array.isArray(row.error_ids) || !row.error_ids.every(isPracticeErrorId)) throw new Error()
        return { nodeId: row.node_id, errorIds: row.error_ids }
      }),
    }
  } catch {
    throw new Error(message)
  }
}

export async function savePracticeReview(accessToken: LearnerAccess, nodeId: LearningNodeId, errorIds: readonly PracticeErrorId[]) {
  await request(accessToken, 'rpc/save_practice_review', 'コードチェックを保存できませんでした。もう一度「条件を確認」を押してください。', {
    p_node_id: nodeId,
    p_error_ids: errorIds,
  })
}

export async function completeUnitWithReflection(accessToken: LearnerAccess, nodeId: LearningNodeId, answers: ReflectionAnswers) {
  await request(accessToken, 'rpc/complete_unit_with_reflection', '単元の完了と振り返りを保存できませんでした。入力を残したまま再試行できます。', {
    p_node_id: nodeId,
    p_goal_attainment: answers.goalAttainment,
    p_difficulty: answers.difficulty,
    p_next_action: answers.nextAction,
  })
}

import { learnerFetch, type LearnerAccess } from './learnerSession'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabase'
import { isLearningNodeId, type LearningNodeId } from '../domain/mvpScope'

const completionsUrl = `${SUPABASE_URL}/rest/v1/user_learning_completions`

export const learningProgressEnabled = import.meta.env.DEV
  && import.meta.env.VITE_ENABLE_LOCAL_LEARNING_PROGRESS === '1'
  && /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(SUPABASE_URL)

export async function loadCompletedNodes(accessToken: LearnerAccess): Promise<LearningNodeId[]> {
  const message = '保存済みの学習進捗を読み込めませんでした。時間をおいて、もう一度確認してください。'
  try {
    const response = await learnerFetch(accessToken, `${completionsUrl}?select=node_id`, { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } })
    if (!response.ok) throw new Error(message)
    const rows: unknown = await response.json()
    if (!Array.isArray(rows)) throw new Error(message)
    return rows.map(row => {
      const nodeId: unknown = row?.node_id
      if (typeof nodeId !== 'string' || !isLearningNodeId(nodeId)) throw new Error(message)
      return nodeId
    })
  } catch {
    throw new Error(message)
  }
}

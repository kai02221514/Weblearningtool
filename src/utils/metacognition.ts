import { learnerFetch, type LearnerAccess } from './learnerSession'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabase'
import { isLearningNodeId, type LearningNodeId } from '../domain/mvpScope'
import type { MetacognitionAnswers, MetacognitionRecord } from '../features/learning/metacognition'

async function request(accessToken: LearnerAccess, path: string, body?: object): Promise<unknown> {
  const message = body
    ? '単元の完了と振り返りを保存できませんでした。入力を残したまま再試行できます。'
    : '振り返りを読み込めませんでした。もう一度お試しください。'
  try {
    const response = await learnerFetch(accessToken, `${SUPABASE_URL}/rest/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) throw new Error()
    return await response.json()
  } catch {
    throw new Error(message)
  }
}

function parseRecord(data: unknown): MetacognitionRecord {
  if (!data || typeof data !== 'object' || !('node_id' in data) || typeof data.node_id !== 'string'
    || !isLearningNodeId(data.node_id) || !('version' in data) || typeof data.version !== 'string'
    || !('concept_ids' in data) || !Array.isArray(data.concept_ids)
    || !data.concept_ids.every(id => typeof id === 'string')
    || !('note' in data) || typeof data.note !== 'string'
    || !('updated_at' in data) || typeof data.updated_at !== 'string'
    || !Number.isFinite(Date.parse(data.updated_at))) {
    throw new Error('振り返りの保存内容を確認できませんでした。')
  }

  return {
    nodeId: data.node_id,
    version: data.version,
    conceptIds: data.concept_ids,
    note: data.note,
    updatedAt: data.updated_at,
  }
}

export async function loadMetacognition(accessToken: LearnerAccess): Promise<MetacognitionRecord[]> {
  const rows = await request(accessToken, 'unit_metacognition?select=node_id,version,concept_ids,note,updated_at')
  if (!Array.isArray(rows)) throw new Error('振り返りを読み込めませんでした。')
  return rows.map(parseRecord)
}

export async function completeUnitWithMetacognition(
  accessToken: LearnerAccess, nodeId: LearningNodeId, version: string, answers: MetacognitionAnswers,
): Promise<MetacognitionRecord | null> {
  const row = await request(accessToken, 'rpc/complete_unit_with_metacognition', {
    p_node_id: nodeId,
    p_version: version,
    p_concept_ids: answers.conceptIds,
    p_note: answers.note,
  })
  if (row === null) return null

  const record = parseRecord(row)
  if (record.nodeId !== nodeId) throw new Error('保存された振り返りの単元が一致しません。')
  return record
}

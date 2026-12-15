// Keep these categories aligned with reasonLabelsShort in routePresentation.ts.
// The export does not contain the evidence needed to reproduce learner-facing text.
const labels = new Map([
  ['IN_PROGRESS', '学習中'],
  ['ERROR_REMEDIATION', '実践課題の誤り'],
  ['QUIZ_FAILED', '確認テストの復習'],
  ['QUIZ_AUXILIARY_REVIEW', '確認テストの前提'],
  ['REFLECTION_FLAG', '振り返り'],
  ['NEXT_UNLOCKED', '教材の学習順'],
  ['DIAGNOSIS_START', '初回診断'],
  ['PREREQUISITE', '次の単元の前提'],
  ['REVIEW', '既習内容の復習'],
])

export function reasonLabels(candidate) {
  const raw = candidate.reason_codes
  const codes = Array.isArray(raw) ? raw : JSON.parse(raw || '[]')
  if (!codes.length) return ['理由の記録なし']
  return [...new Set(codes)].map(code => labels.get(code) ?? '未定義（' + code + '）')
}

// A match identifies the candidate that was on screen, including a list
// selection answered "no". It never changes which entry the learner used.
export function matchRecommendations({ candidates = [], visits = [] }) {
  const byCandidate = new Map()
  const byVisit = new Map()
  const available = new Map()
  const key = (row, id) => JSON.stringify([row.participant_id, id, row.node_id])
  for (const c of candidates) {
    byCandidate.set(c, [])
    if (c.startable !== 'true' || !c.participant_id || !c.display_id || !c.node_id) continue
    available.set(key(c, c.display_id), c)
  }
  for (const visit of visits) {
    const direct = visit.entry === 'recommendation' && !visit.list_display_id && !visit.recommendation_influence
    const list = visit.entry === 'list' && !visit.display_id && ['yes', 'no'].includes(visit.recommendation_influence)
    if (!direct && !list) continue
    const candidate = available.get(key(visit, direct ? visit.display_id : visit.list_display_id))
    if (!candidate) continue
    byCandidate.get(candidate).push(visit)
    byVisit.set(visit, candidate)
  }
  return { byCandidate, byVisit }
}

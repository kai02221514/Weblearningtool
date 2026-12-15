import { expect, it } from 'vitest'
import { matchRecommendations, reasonLabels } from './recommendation.mjs'

it('理由の区分は学習者向けの短いラベルを使い、重複をまとめて順序を保つ', () => {
  const reason_codes = ['DIAGNOSIS_START', 'NEXT_UNLOCKED', 'IN_PROGRESS', 'ERROR_REMEDIATION',
    'QUIZ_FAILED', 'QUIZ_AUXILIARY_REVIEW', 'REFLECTION_FLAG', 'PREREQUISITE', 'REVIEW', 'IN_PROGRESS']
  expect(reasonLabels({ reason_codes: JSON.stringify(reason_codes) })).toEqual([
    '初回診断', '教材の学習順', '学習中', '実践課題の誤り', '確認テストの復習',
    '確認テストの前提', '振り返り', '次の単元の前提', '既習内容の復習',
  ])
  expect(reasonLabels({ reason_codes: '[]' })).toEqual(['理由の記録なし'])
  expect(reasonLabels({ reason_codes: '["NEXT_UNLOCKED","NEW"]' })).toEqual(['教材の学習順', '未定義（NEW）'])
})

it('参加者・表示・単元・開始可否を照合し、一覧の回答と推薦欄を分けて元の行を参照する', () => {
  const candidate = { participant_id: 'A', display_id: 'D', node_id: 'html-910', startable: 'true' }
  const other = { ...candidate, participant_id: 'B' }
  const locked = { ...candidate, node_id: 'css-911', startable: 'false' }
  const direct = { ...candidate, entry: 'recommendation' }
  const yes = { ...direct, entry: 'list', display_id: '', list_display_id: 'D', recommendation_influence: 'yes' }
  const no = { ...yes, recommendation_influence: 'no' }
  const otherVisit = { ...no, participant_id: 'B' }
  const unlinked = [
    { ...direct, display_id: 'elsewhere' }, { ...direct, participant_id: 'C' }, { ...direct, node_id: locked.node_id },
    { ...yes, entry: 'support' }, { ...yes, list_display_id: '' }, { ...yes, recommendation_influence: '' },
    { ...yes, display_id: 'D' }, { ...yes, node_id: locked.node_id }, { ...direct, entry: 'list', display_id: '' },
  ]
  const { byCandidate, byVisit } = matchRecommendations({
    candidates: [candidate, other, locked], visits: [direct, yes, no, otherVisit, ...unlinked],
  })
  expect(byVisit.size).toBe(4)
  expect(byCandidate.get(candidate)).toEqual([direct, yes, no])
  expect(byCandidate.get(other)[0]).toBe(otherVisit)
  expect(byCandidate.get(locked)).toEqual([])
  expect(byVisit.get(direct)).toBe(candidate)
  expect(byVisit.get(no)).toBe(candidate)
  expect(byVisit.get(otherVisit)).toBe(other)
})

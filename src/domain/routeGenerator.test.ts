// describeでテストを分類し、itで実行するケースを定義し、expectで期待結果を検証する。
import { describe, expect, it } from 'vitest'

import { MVP_NODE_IDS, type MvpNodeId } from './mvpScope'
import {
  decideStartNode,
  getMvpRouteCatalog,
  type QuizResult,
  type RouteCatalog,
  type RouteGenerationInput,
} from './routeGeneration'
import { ROUTE_DATA_VERSION, routeGenerator } from './routeGenerator'

// 初学者はhtml-000から開始する診断結果を、各テストの共通条件として用意する。
const beginnerDiagnosis = decideStartNode({ programming_experience: 'no' })
// 一部経験者はhtml-000を習得仮定とし、html-010から開始する条件を用意する。
const experiencedDiagnosis = decideStartNode({
  programming_experience: 'yes',
  rule_confidence: 'partial',
  knowledge_concept: 'structure_style',
})

// 入力の一部だけを指定できる型。progressは、その内部の項目も個別に省略できる。
type InputOverrides = Partial<Omit<RouteGenerationInput, 'catalog' | 'progress'>> & {
  catalog?: RouteCatalog
  progress?: Partial<RouteGenerationInput['progress']>
}

// 各ケースで必要な条件だけを上書きし、省略された項目は共通の初期値で補う。
function inputFor(overrides: InputOverrides = {}): RouteGenerationInput {
  return {
    // ??はnullまたはundefinedのときに既定値を使う。カタログは通常のMVP定義を使う。
    catalog: overrides.catalog ?? getMvpRouteCatalog(),
    // undefinedは初学者の診断で補い、明示的なnullは「診断なし」としてそのまま渡す。
    diagnosis: overrides.diagnosis === undefined
      ? beginnerDiagnosis
      : overrides.diagnosis,
    // 完了済み・習得仮定・進行中を分ける。省略時は学習を始めていない状態とする。
    progress: {
      completedNodeIds: overrides.progress?.completedNodeIds ?? [],
      assumedNodeIds: overrides.progress?.assumedNodeIds ?? [],
      inProgressNodeId: overrides.progress?.inProgressNodeId ?? null,
    },
    // 学習履歴は既定で空とし、表示する推薦件数は3件とする。
    quizResults: overrides.quizResults ?? [],
    errorHistory: overrides.errorHistory ?? [],
    reflections: overrides.reflections ?? [],
    maxRecommendations: overrides.maxRecommendations ?? 3,
  }
}

// 前提ノードの挿入による影響を除き、推薦の優先順位だけを調べるためのテスト用定義。
// 元のカタログやノードを変更せず、コピーした各ノードの前提条件を空にする。
function emptyPrerequisiteCatalog(): RouteCatalog {
  const catalog = getMvpRouteCatalog()
  return {
    ...catalog,
    nodes: catalog.nodes.map(node => ({ ...node, prerequisites: [] })),
  }
}

// ノードの位置を0始まりで取得する。見つからない場合は-1が返る。
function routeIndex(route: readonly { nodeId: string }[], nodeId: MvpNodeId): number {
  return route.findIndex(item => item.nodeId === nodeId)
}

// 仕様書docs/architecture/route-generation.mdの§13にある代表例を確認する。
describe('routeGenerator representative scenarios', () => {
  it('§13.1 returns the full catalog route from html-000 for a complete beginner', () => {
    // 上書きなしの共通入力で、初学者のルートを生成する。
    const result = routeGenerator(inputFor())

    // 学習可能な状態となり、MVP全ノードが定義順に並ぶことを確認する。
    expect(result.status).toBe('active')
    expect(result.nextNodeId).toBe('html-000')
    expect(result.route.map(item => item.nodeId)).toEqual([...MVP_NODE_IDS])
    // 先頭3件から比較したい情報を取り出し、推薦理由と根拠の参照先を確認する。
    // ?.は理由が存在しない場合にundefinedを返すため、その欠落も期待値との差で検出できる。
    expect(result.route.slice(0, 3).map(item => ({
      nodeId: item.nodeId,
      reasonCode: item.reasons[0]?.reasonCode,
      evidenceKind: item.reasons[0]?.evidence.kind,
      evidenceRefId: item.reasons[0]?.evidence.refId,
    }))).toEqual([
      {
        nodeId: 'html-000',
        reasonCode: 'DIAGNOSIS_START',
        evidenceKind: 'diagnosis',
        evidenceRefId: 'DG-RULE-1',
      },
      {
        nodeId: 'html-010',
        reasonCode: 'NEXT_UNLOCKED',
        evidenceKind: 'catalog',
        evidenceRefId: 'html-010',
      },
      {
        nodeId: 'html-020',
        reasonCode: 'NEXT_UNLOCKED',
        evidenceKind: 'catalog',
        evidenceRefId: 'html-020',
      },
    ])
    // 全ルートを保持したうえで、表示対象の件数は既定の3件となる。
    expect(result.presentedCount).toBe(3)
  })

  it('§13.2 starts at html-010 and treats html-000 as assumed', () => {
    // 診断だけを経験者の条件へ切り替える。
    const result = routeGenerator(inputFor({ diagnosis: experiencedDiagnosis }))

    // 習得仮定のhtml-000を除外し、html-010からの順序と診断ルールの根拠を確認する。
    expect(result.route.map(item => item.nodeId)).toEqual(
      MVP_NODE_IDS.filter(nodeId => nodeId !== 'html-000')
    )
    expect(result.nextNodeId).toBe('html-010')
    expect(result.route.slice(0, 3).map(item => item.nodeId)).toEqual([
      'html-010',
      'html-020',
      'html-021',
    ])
    expect(result.route[0]?.reasons).toEqual([
      {
        reasonCode: 'DIAGNOSIS_START',
        evidence: { kind: 'diagnosis', refId: 'DG-RULE-3' },
      },
    ])
  })

  it('§13.3 orders remediation, failed quiz, auxiliary remediation, and all reasons', () => {
    // 完了履歴に、不合格テスト・未解消エラー・振り返りのつまずきを組み合わせる。
    const result = routeGenerator(inputFor({
      progress: {
        completedNodeIds: [
          'html-000',
          'html-010',
          'html-020',
          'html-021',
          'html-022',
        ],
      },
      quizResults: [{
        quizId: 'quiz-html-031',
        nodeId: 'html-031',
        passed: false,
        score: 33,
        attempt: 1,
        takenAt: '2026-01-02T00:00:00.000Z',
      }],
      errorHistory: [{
        errorId: 'E_HTML_INVALID_NESTING',
        occurrenceCount: 1,
        lastOccurredAt: '2026-01-03T00:00:00.000Z',
        resolved: false,
      }],
      reflections: [{
        nodeId: 'html-020',
        struggledNodeIds: ['html-021'],
        submittedAt: '2026-01-01T00:00:00.000Z',
      }],
    }))

    // エラー主推薦、テスト不合格、エラー補助推薦、新規学習の順に並ぶことを確認する。
    expect(result.route.slice(0, 4).map(item => item.nodeId)).toEqual([
      'html-021',
      'html-031',
      'html-040',
      'css-000',
    ])
    // html-021は完了済みでも復習対象になり、振り返りを含む複数の理由を保持する。
    expect(result.route[0]?.reasons.map(reason => reason.reasonCode)).toEqual([
      'ERROR_REMEDIATION',
      'REVIEW',
      'REFLECTION_FLAG',
    ])
    expect(result.route[1]?.reasons.map(reason => reason.reasonCode)).toEqual([
      'QUIZ_FAILED',
    ])
    expect(result.route[2]?.reasons.map(reason => reason.reasonCode)).toEqual([
      'ERROR_REMEDIATION',
    ])
  })
})

describe('KAI-36 auxiliary error review', () => {
  const nestingError = {
    errorId: 'E_HTML_INVALID_NESTING',
    occurrenceCount: 1,
    lastOccurredAt: '2026-09-01T00:00:00Z',
    resolved: false,
  }

  function reviewProgress(state: 'completed' | 'assumed') {
    return {
      completedNodeIds: MVP_NODE_IDS.filter(nodeId =>
        state === 'completed' || nodeId !== 'html-040'
      ),
      assumedNodeIds: state === 'assumed' ? ['html-040'] : [],
    }
  }

  // Case B is a synthetic public-input boundary, not an expanded diagnosis rule.
  it.each(['completed', 'assumed'] as const)(
    'cases A/B: includes %s html-040 with auxiliary error and review evidence',
    state => {
      const result = routeGenerator(inputFor({
        progress: reviewProgress(state),
        errorHistory: [nestingError],
      }))

      expect(result.route.map(item => item.nodeId)).toEqual(['html-021', 'html-040'])
      expect(result.status).toBe('active')
      expect(result.nextNodeId).toBe('html-021')
      expect(result.presentedCount).toBe(2)
      for (const [index, nodeId, priority, reviewState] of [
        [0, 'html-021', 1, 'completed'],
        [1, 'html-040', 2, state],
      ] as const) {
        expect(result.route[index]?.reasons).toEqual([
          {
            reasonCode: 'ERROR_REMEDIATION',
            evidence: {
              kind: 'error',
              refId: nestingError.errorId,
              detail: JSON.stringify({
                priority,
                occurrenceCount: 1,
                lastOccurredAt: nestingError.lastOccurredAt,
              }),
            },
          },
          {
            reasonCode: 'REVIEW',
            evidence: {
              kind: 'progress',
              refId: nodeId,
              detail: JSON.stringify({ state: reviewState }),
            },
          },
        ])
      }
    },
  )
  it.each(['completed', 'assumed'] as const)(
    'removes resolved auxiliary review and restores it on recurrence for %s nodes',
    state => {
      const progress = reviewProgress(state)
      const resolved = { ...nestingError, resolved: true }
      const recurrence = {
        ...nestingError,
        occurrenceCount: 2,
        lastOccurredAt: '2026-09-02T00:00:00Z',
      }
      expect(routeGenerator(inputFor({ progress, errorHistory: [resolved] })).route)
        .toEqual([])
      const result = routeGenerator(inputFor({
        progress,
        errorHistory: [resolved, recurrence],
      }))
      const reasons = result.route.find(item => item.nodeId === 'html-040')?.reasons
      expect(reasons?.map(reason => reason.reasonCode))
        .toEqual(['ERROR_REMEDIATION', 'REVIEW'])
      expect(JSON.parse(reasons?.[0]?.evidence.detail ?? '{}')).toEqual({
        priority: 2,
        occurrenceCount: 2,
        lastOccurredAt: recurrence.lastOccurredAt,
      })
    },
  )

  it('removes only the resolved error while another auxiliary error still causes review', () => {
    const closingError = { ...nestingError, errorId: 'E_HTML_MISSING_CLOSING_TAG' }
    const progress = { completedNodeIds: [...MVP_NODE_IDS] }
    const before = routeGenerator(inputFor({
      progress,
      errorHistory: [nestingError, closingError],
    })).route.find(item => item.nodeId === 'html-021')
    expect(before?.reasons.map(reason => reason.evidence.refId)).toEqual([
      nestingError.errorId, closingError.errorId, 'html-021',
    ])
    const after = routeGenerator(inputFor({
      progress,
      errorHistory: [{ ...nestingError, resolved: true }, closingError],
    }))
    const reasons = after.route.find(item => item.nodeId === 'html-021')?.reasons
    expect(reasons?.map(reason => [reason.reasonCode, reason.evidence.refId])).toEqual([
      ['ERROR_REMEDIATION', closingError.errorId],
      ['REVIEW', 'html-021'],
    ])
    expect(after.route.some(item => item.nodeId === 'html-040')).toBe(false)
  })

  it.each(['completed', 'assumed'] as const)(
    'releases error and quiz causes independently for %s auxiliary review',
    state => {
      const progress = reviewProgress(state)
      const failedQuiz = {
        quizId: 'quiz-html-040', nodeId: 'html-040', passed: false,
        score: 0, attempt: 1, takenAt: '2026-09-01T00:00:00Z',
      }
      const reasonsFor = (resolved: boolean, passed: boolean) =>
        routeGenerator(inputFor({
          progress,
          errorHistory: [{ ...nestingError, resolved }],
          quizResults: [{ ...failedQuiz, passed, score: passed ? 3 : 0 }],
        })).route.find(item => item.nodeId === 'html-040')?.reasons
          .map(reason => [reason.reasonCode, reason.evidence.refId])

      expect(reasonsFor(false, false)).toEqual([
        ['ERROR_REMEDIATION', nestingError.errorId],
        ['REVIEW', 'html-040'],
        ['QUIZ_FAILED', 'quiz-html-040'],
      ])
      expect(reasonsFor(true, false)).toEqual([
        ['REVIEW', 'html-040'], ['QUIZ_FAILED', 'quiz-html-040'],
      ])
      expect(reasonsFor(false, true)).toEqual([
        ['ERROR_REMEDIATION', nestingError.errorId], ['REVIEW', 'html-040'],
      ])
      expect(reasonsFor(true, true)).toBeUndefined()
    },
  )

  it.each(['auxiliary only', 'primary error', 'failed quiz'] as const)(
    'keeps prerequisite satisfaction separate from review: %s',
    cause => {
      // html-022 is an actual prerequisite of css-020 and its auxiliary error target.
      const result = routeGenerator(inputFor({
        progress: {
          completedNodeIds: MVP_NODE_IDS.filter(id => id !== 'html-022' && id !== 'css-020'),
          assumedNodeIds: ['html-022'],
          inProgressNodeId: 'css-020',
        },
        errorHistory: [
          { ...nestingError, errorId: 'E_CSS_SELECTOR_NO_MATCH' },
          ...(cause === 'primary error'
            ? [{ ...nestingError, errorId: 'E_HTML_MISSING_REQUIRED_ATTR' }]
            : []),
        ],
        quizResults: cause === 'failed quiz' ? [{
          quizId: 'quiz-html-022', nodeId: 'html-022', passed: false,
          score: 0, attempt: 1, takenAt: nestingError.lastOccurredAt,
        }] : [],
      }))
      expect(result.route.map(item => item.nodeId)).toEqual(
        cause === 'auxiliary only' ? ['css-020', 'html-022'] : ['html-022', 'css-020']
      )
      expect(result.effectiveAssumedNodeIds).toEqual(cause === 'auxiliary only' ? ['html-022'] : [])
      const reasons = result.route.find(item => item.nodeId === 'html-022')?.reasons
      expect(reasons).toContainEqual({
        reasonCode: 'REVIEW',
        evidence: { kind: 'progress', refId: 'html-022', detail: '{"state":"assumed"}' },
      })
      expect(reasons?.filter(reason => reason.reasonCode === 'PREREQUISITE')).toEqual(
        cause === 'auxiliary only' ? [] : [{
          reasonCode: 'PREREQUISITE',
          evidence: { kind: 'catalog', refId: 'html-022' },
          prerequisiteFor: 'css-020',
        }]
      )
    },
  )

  it.each([
    ['recency', '2026-09-02T00:00:00Z', 1, ['html-040', 'html-022']],
    ['repetition', nestingError.lastOccurredAt, 3, ['html-040', 'html-022']],
    ['catalog order', nestingError.lastOccurredAt, 2, ['html-022', 'html-040']],
  ] as const)('orders auxiliary review ties by %s', (_label, lastOccurredAt, occurrenceCount, expected) => {
    const result = routeGenerator(inputFor({
      progress: {
        completedNodeIds: MVP_NODE_IDS.filter(id => id !== 'html-040'),
        assumedNodeIds: ['html-040'],
      },
      errorHistory: [
        { ...nestingError, lastOccurredAt, occurrenceCount },
        { ...nestingError, errorId: 'E_CSS_SELECTOR_NO_MATCH', occurrenceCount: 2 },
      ],
    }))
    expect(result.route.slice(2).map(item => item.nodeId)).toEqual(expected)
    expect(new Set(result.route.slice(0, 2).map(item => item.nodeId)))
      .toEqual(new Set(['html-021', 'css-020']))
  })

  it('preserves prerequisites, merged reasons, determinism, and input immutability with auxiliary review', () => {
    const input = inputFor({
      progress: { completedNodeIds: ['html-040'], assumedNodeIds: ['html-022'] },
      errorHistory: [nestingError, { ...nestingError, errorId: 'E_CSS_SELECTOR_NO_MATCH' }],
      quizResults: [{
        quizId: 'quiz-html-040', nodeId: 'html-040', passed: false,
        score: 0, attempt: 1, takenAt: nestingError.lastOccurredAt,
      }, {
        quizId: 'quiz-html-031', nodeId: 'html-031', passed: true,
        score: 3, attempt: 1, takenAt: nestingError.lastOccurredAt,
      }],
      reflections: [{
        nodeId: 'html-040', struggledNodeIds: ['html-040'], submittedAt: nestingError.lastOccurredAt,
      }, {
        nodeId: 'html-022', struggledNodeIds: ['html-022'], submittedAt: '2026-08-01T00:00:00Z',
      }],
    })
    const snapshot = structuredClone(input)
    const result = routeGenerator(input)
    expect(result.status).toBe('active')
    expect(routeGenerator(input)).toEqual(result)
    expect(routeGenerator({
      ...input,
      errorHistory: [...input.errorHistory].reverse(),
      quizResults: [...input.quizResults].reverse(),
      reflections: [...input.reflections].reverse(),
    })).toEqual(result)
    expect(input).toEqual(snapshot)
    const ids = result.route.map(item => item.nodeId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every(id => new Set<string>(MVP_NODE_IDS).has(id))).toBe(true)
    expect(result.route.map(item => item.order)).toEqual(ids.map((_, index) => index + 1))
    expect(result.route.find(item => item.nodeId === 'html-040')?.reasons
      .map(reason => reason.reasonCode))
      .toEqual(['ERROR_REMEDIATION', 'REVIEW', 'QUIZ_FAILED', 'REFLECTION_FLAG'])
    const satisfied = new Set(['html-040', 'html-022'])
    for (const item of result.route) {
      const node = input.catalog.nodes.find(node => node.nodeId === item.nodeId)
      expect(node?.prerequisites.every(id => satisfied.has(id))).toBe(true)
      satisfied.add(item.nodeId)
    }
    expect(result.route.find(item => item.nodeId === 'html-020')?.reasons).toContainEqual({
      reasonCode: 'PREREQUISITE',
      evidence: { kind: 'catalog', refId: 'html-020' },
      prerequisiteFor: 'html-040',
    })
  })
})

// 同一入力での再現性と、推薦候補の並べ方を確認する。
describe('routeGenerator priority and deterministic ordering', () => {
  it('returns every field identically across repeated execution', () => {
    // 同じ未解消エラーを含む入力を2回使用し、結果の全フィールドを比較する。
    const input = inputFor({
      errorHistory: [{
        errorId: 'E_HTML_INVALID_NESTING',
        occurrenceCount: 2,
        lastOccurredAt: '2026-01-03T00:00:00.000Z',
        resolved: false,
      }],
    })

    expect(routeGenerator(input)).toEqual(routeGenerator(input))
  })

  it('does not depend on input array or catalog array order', () => {
    // 複数の学習履歴を用意し、配列の並びだけを変えた入力と比較する。
    const catalog = getMvpRouteCatalog()
    const progress = {
      completedNodeIds: ['html-000', 'html-010', 'html-020'],
      assumedNodeIds: [] as string[],
      inProgressNodeId: null,
    }
    const quizResults = [
      {
        quizId: 'quiz-html-031',
        nodeId: 'html-031',
        passed: false,
        score: 40,
        attempt: 1,
        takenAt: '2026-02-01T00:00:00.000Z',
      },
      {
        quizId: 'quiz-html-040',
        nodeId: 'html-040',
        passed: false,
        score: 50,
        attempt: 2,
        takenAt: '2026-02-02T00:00:00.000Z',
      },
    ]
    const errorHistory = [
      {
        errorId: 'E_HTML_HEADING_STRUCTURE',
        occurrenceCount: 1,
        lastOccurredAt: '2026-02-03T00:00:00.000Z',
        resolved: false,
      },
      {
        errorId: 'E_HTML_MISSING_REQUIRED_ATTR',
        occurrenceCount: 2,
        lastOccurredAt: '2026-02-04T00:00:00.000Z',
        resolved: false,
      },
    ]
    const reflections = [
      {
        nodeId: 'html-020',
        struggledNodeIds: ['html-040', 'html-031'],
        submittedAt: '2026-02-05T00:00:00.000Z',
      },
      {
        nodeId: 'html-010',
        struggledNodeIds: ['html-020'],
        submittedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    // 元の配列順で生成する入力。
    const forward = inputFor({
      catalog,
      progress,
      quizResults,
      errorHistory,
      reflections,
    })
    // コピーしてからreverseすることで元の配列を保ち、前提条件も含めて順序を反転する。
    const reversed = inputFor({
      catalog: {
        ...catalog,
        nodes: [...catalog.nodes].reverse().map(node => ({
          ...node,
          prerequisites: [...node.prerequisites].reverse(),
        })),
      },
      progress: {
        ...progress,
        completedNodeIds: [...progress.completedNodeIds].reverse(),
      },
      quizResults: [...quizResults].reverse(),
      errorHistory: [...errorHistory].reverse(),
      reflections: [...reflections].reverse(),
    })

    // 入力の配列順ではなく、規則に基づいて同じ結果が生成されることを確認する。
    expect(routeGenerator(reversed)).toEqual(routeGenerator(forward))
  })

  it.each(['uncompleted', 'completed', 'assumed'] as const)(
    'applies P1 through P6 in their fixed relative order with %s auxiliary target',
    state => {
      // 前提条件を取り除いたテスト用カタログで、補助先の状態ごとに6段階の優先順位を確認する。
      const result = routeGenerator(inputFor({
        catalog: emptyPrerequisiteCatalog(),
        progress: {
          inProgressNodeId: 'css-060',
          completedNodeIds: state === 'completed' ? ['html-040'] : [],
          assumedNodeIds: state === 'assumed' ? ['html-040'] : [],
        },
        quizResults: [{
          quizId: 'quiz-css-011',
          nodeId: 'css-011',
          passed: false,
          score: 50,
          attempt: 1,
          takenAt: '2026-01-02T00:00:00.000Z',
        }],
        errorHistory: [{
          errorId: 'E_HTML_INVALID_NESTING',
          occurrenceCount: 1,
          lastOccurredAt: '2026-01-03T00:00:00.000Z',
          resolved: false,
        }],
        reflections: [{
          nodeId: 'html-020',
          struggledNodeIds: ['html-022'],
          submittedAt: '2026-01-01T00:00:00.000Z',
        }],
      }))

      // P1進行中 → P2エラー主推薦 → P3不合格 → P4エラー補助推薦 → P5振り返り → P6新規学習。
      expect(result.route.slice(0, 6).map(item => item.nodeId)).toEqual([
        'css-060',
        'html-021',
        'css-011',
        'html-040',
        'html-022',
        'html-000',
      ])
    },
  )

  it('breaks same-priority ties by recency, repetition, then MVP catalog order', () => {
    // 同じ優先度のエラーに、発生日時と回数の異なる履歴を与える。
    const result = routeGenerator(inputFor({
      catalog: emptyPrerequisiteCatalog(),
      errorHistory: [
        {
          errorId: 'E_HTML_HEADING_STRUCTURE',
          occurrenceCount: 1,
          lastOccurredAt: '2026-02-03T00:00:00.000Z',
          resolved: false,
        },
        {
          errorId: 'E_CSS_SYNTAX_MISSING_SEMICOLON',
          occurrenceCount: 4,
          lastOccurredAt: '2026-02-02T00:00:00.000Z',
          resolved: false,
        },
        {
          errorId: 'E_HTML_MISSING_REQUIRED_ATTR',
          occurrenceCount: 2,
          lastOccurredAt: '2026-02-02T00:00:00.000Z',
          resolved: false,
        },
        {
          errorId: 'E_LAYOUT_BOX_MODEL_MISUNDERSTANDING',
          occurrenceCount: 2,
          lastOccurredAt: '2026-02-02T00:00:00.000Z',
          resolved: false,
        },
      ],
    }))

    // 新しい証拠を優先し、同日時なら回数の多いもの、さらに同回数ならMVP定義順とする。
    expect(result.route.slice(0, 4).map(item => item.nodeId)).toEqual([
      'html-031',
      'css-011',
      'html-022',
      'css-060',
    ])
  })
})

// 前提関係、復習の扱い、ルート全体で守るべき条件を確認する。
describe('routeGenerator prerequisites, review, and invariants', () => {
  it('recursively inserts unmet prerequisites before a candidate with prerequisiteFor', () => {
    // css-020へ接続するエラーを与え、未学習の前提ノードが先に挿入されるか調べる。
    const result = routeGenerator(inputFor({
      errorHistory: [{
        errorId: 'E_CSS_SELECTOR_NO_MATCH',
        occurrenceCount: 1,
        lastOccurredAt: '2026-03-01T00:00:00.000Z',
        resolved: false,
      }],
    }))
    // 直接の前提だけでなく、その前提へ到達するために必要なノードも列挙する。
    const targetIndex = routeIndex(result.route, 'css-020')
    const expectedPrerequisites: MvpNodeId[] = [
      'html-000',
      'html-010',
      'html-020',
      'html-022',
      'css-000',
      'css-010',
      'css-011',
    ]

    // 対象の存在を確認し、各前提が対象より前にあり、挿入先を示す理由を持つか検証する。
    expect(targetIndex).toBeGreaterThan(-1)
    for (const nodeId of expectedPrerequisites) {
      const prerequisiteIndex = routeIndex(result.route, nodeId)
      expect(prerequisiteIndex).toBeGreaterThanOrEqual(0)
      expect(prerequisiteIndex).toBeLessThan(targetIndex)
      expect(result.route[prerequisiteIndex]?.reasons).toContainEqual({
        reasonCode: 'PREREQUISITE',
        evidence: { kind: 'catalog', refId: nodeId },
        prerequisiteFor: 'css-020',
      })
    }
  })

  it('deduplicates a node while retaining error, quiz, reflection, and review reasons', () => {
    // 完了済みの同一ノードに、エラー・不合格・つまずきの複数原因を集中させる。
    const result = routeGenerator(inputFor({
      progress: { completedNodeIds: ['html-021'] },
      quizResults: [{
        quizId: 'quiz-html-021',
        nodeId: 'html-021',
        passed: false,
        score: 50,
        attempt: 2,
        takenAt: '2026-03-02T00:00:00.000Z',
      }],
      errorHistory: [{
        errorId: 'E_HTML_INVALID_NESTING',
        occurrenceCount: 2,
        lastOccurredAt: '2026-03-03T00:00:00.000Z',
        resolved: false,
      }],
      reflections: [{
        nodeId: 'html-021',
        struggledNodeIds: ['html-021'],
        submittedAt: '2026-03-01T00:00:00.000Z',
      }],
    }))
    // ノード自体は1件にまとめ、推薦につながった理由はすべて残すことを確認する。
    const entries = result.route.filter(item => item.nodeId === 'html-021')

    expect(entries).toHaveLength(1)
    expect(entries[0]?.reasons.map(reason => reason.reasonCode)).toEqual([
      'ERROR_REMEDIATION',
      'REVIEW',
      'QUIZ_FAILED',
      'REFLECTION_FLAG',
    ])
  })

  it('refutes an assumed node without mutating the diagnosis input', () => {
    // ルート生成前の診断内容を深くコピーし、生成処理による書き換えがないか比較できるようにする。
    const diagnosisBefore = structuredClone(experiencedDiagnosis)
    // 習得仮定のhtml-000で不合格になった条件を与え、復習対象へ戻ることを確認する。
    const input = inputFor({
      diagnosis: experiencedDiagnosis,
      quizResults: [{
        quizId: 'quiz-html-000',
        nodeId: 'html-000',
        passed: false,
        score: 0,
        attempt: 1,
        takenAt: '2026-03-01T00:00:00.000Z',
      }],
    })
    const result = routeGenerator(input)
    const html000 = result.route.find(item => item.nodeId === 'html-000')

    expect(html000?.reasons.map(reason => reason.reasonCode)).toEqual([
      'REVIEW',
      'QUIZ_FAILED',
    ])
    expect(experiencedDiagnosis).toEqual(diagnosisBefore)
  })

  it('keeps review until each active cause is resolved independently', () => {
    // 完了済みノードに、テスト不合格と未解消エラーという独立した復習原因を用意する。
    const progress = { completedNodeIds: ['html-021'] }
    const failedQuiz = {
      quizId: 'quiz-html-021',
      nodeId: 'html-021',
      passed: false,
      score: 50,
      attempt: 1,
      takenAt: '2026-03-01T00:00:00.000Z',
    }
    const activeError = {
      errorId: 'E_HTML_INVALID_NESTING',
      occurrenceCount: 1,
      lastOccurredAt: '2026-03-02T00:00:00.000Z',
      resolved: false,
    }
    // 両方の原因が残る状態。
    const bothActive = routeGenerator(inputFor({
      progress,
      quizResults: [failedQuiz],
      errorHistory: [activeError],
    }))
    // エラーだけを解消しても、テスト不合格が残るため復習は継続する。
    const quizStillActive = routeGenerator(inputFor({
      progress,
      quizResults: [failedQuiz],
      errorHistory: [{ ...activeError, resolved: true }],
    }))
    // テストも合格に変え、すべての原因が解消された状態。
    const bothResolved = routeGenerator(inputFor({
      progress,
      quizResults: [{ ...failedQuiz, passed: true }],
      errorHistory: [{ ...activeError, resolved: true }],
    }))

    // 原因が残る間はルートに含まれ、両方を解消したときだけ除外されることを確認する。
    expect(bothActive.route.some(item => item.nodeId === 'html-021')).toBe(true)
    expect(quizStillActive.route.find(item => item.nodeId === 'html-021')?.reasons
      .map(reason => reason.reasonCode)).toEqual(['REVIEW', 'QUIZ_FAILED'])
    expect(bothResolved.route.some(item => item.nodeId === 'html-021')).toBe(false)
  })

  it('includes every unmet prerequisite before its dependent route item', () => {
    // 完了・習得仮定がない状態で、後半のノードに接続するエラーを与える。
    const input = inputFor({
      progress: {
        completedNodeIds: [],
        assumedNodeIds: [],
      },
      errorHistory: [{
        errorId: 'E_LAYOUT_BOX_MODEL_MISUNDERSTANDING',
        occurrenceCount: 1,
        lastOccurredAt: '2026-03-01T00:00:00.000Z',
        resolved: false,
      }],
    })
    const result = routeGenerator(input)
    const routeNodeIds = result.route.map(item => item.nodeId)
    // SetでMVP内かを判定し、Mapで各ノードの前提条件をIDから参照する。
    const knownNodeIds = new Set<string>(MVP_NODE_IDS)
    const catalog = new Map(input.catalog.nodes.map(node => [node.nodeId, node]))

    // MVP外のIDがないこと、重複がないこと、orderが1からの連番であることを確認する。
    expect(routeNodeIds.every(nodeId => knownNodeIds.has(nodeId))).toBe(true)
    expect(new Set(routeNodeIds).size).toBe(routeNodeIds.length)
    expect(result.route.map(item => item.order)).toEqual(
      result.route.map((_, index) => index + 1)
    )
    // ルート内の全ノードについて、各前提ノードが存在し、必ず先に並んでいるか検証する。
    for (const item of result.route) {
      const dependentIndex = routeNodeIds.findIndex(
        nodeId => nodeId === item.nodeId
      )
      const prerequisites = catalog.get(item.nodeId)?.prerequisites ?? []
      for (const prerequisiteId of prerequisites) {
        const prerequisiteIndex = routeNodeIds.findIndex(
          nodeId => nodeId === prerequisiteId
        )
        expect(prerequisiteIndex).toBeGreaterThanOrEqual(0)
        expect(prerequisiteIndex).toBeLessThan(dependentIndex)
      }
    }
  })
})

// 不明なID、不正なカタログ、診断欠損、学習完了時の返り値を確認する。
describe('routeGenerator missing input and error handling', () => {
  it('ignores unknown IDs and returns deterministic UNKNOWN_ID warnings', () => {
    // 進捗・テスト・エラー・振り返りの各入力へ、存在しないIDを混ぜる。
    const result = routeGenerator(inputFor({
      progress: {
        completedNodeIds: ['html-999'],
        inProgressNodeId: 'css-999',
      },
      quizResults: [{
        quizId: 'quiz-html-999',
        nodeId: 'html-998',
        passed: false,
        score: 0,
        attempt: 1,
        takenAt: '2026-04-01T00:00:00.000Z',
      }],
      errorHistory: [{
        errorId: 'E_UNKNOWN',
        occurrenceCount: 1,
        lastOccurredAt: '2026-04-01T00:00:00.000Z',
        resolved: false,
      }],
      reflections: [{
        nodeId: 'html-997',
        struggledNodeIds: ['html-996'],
        submittedAt: '2026-04-01T00:00:00.000Z',
      }],
    }))
    // 不明なIDごとの警告を文字列順に並べ、返却順も再現可能であることを確認する。
    const expectedWarnings = [
      'UNKNOWN_ID:html-999',
      'UNKNOWN_ID:css-999',
      'UNKNOWN_ID:quiz-html-999',
      'UNKNOWN_ID:html-998',
      'UNKNOWN_ID:E_UNKNOWN',
      'UNKNOWN_ID:html-997',
      'UNKNOWN_ID:html-996',
    ].sort((left, right) => left.localeCompare(right))

    // 不明なIDは推薦に使わず、通常の初学者ルートと警告を返す。
    expect(result.status).toBe('active')
    expect(result.route.map(item => item.nodeId)).toEqual([...MVP_NODE_IDS])
    expect(result.warnings).toEqual(expectedWarnings)
  })

  // it.eachで、循環・参照切れ・MVP外の前提という3種類の不正カタログを同じ検証に通す。
  it.each([
    ['cycle', (catalog: RouteCatalog) => ({
      ...catalog,
      nodes: catalog.nodes.map(node => node.nodeId === 'html-000'
        ? { ...node, prerequisites: ['css-060'] }
        : node),
    })],
    ['broken reference', (catalog: RouteCatalog) => ({
      ...catalog,
      nodes: catalog.nodes.filter(node => node.nodeId !== 'css-060'),
    })],
    ['non-MVP prerequisite', (catalog: RouteCatalog) => ({
      ...catalog,
      nodes: catalog.nodes.map(node => node.nodeId === 'html-010'
        ? { ...node, prerequisites: ['future-001'] }
        : node),
    })],
  ])('returns no partial route for a catalog %s', (_label, mutateCatalog) => {
    // 各行の関数でカタログを不正な状態にし、途中までのルートも返さないことを確認する。
    const result = routeGenerator(inputFor({
      catalog: mutateCatalog(getMvpRouteCatalog()),
    }))

    // 不正なカタログでは生成を失敗とし、ルート・次ノード・表示件数を空にする。
    expect(result.status).toBe('error')
    expect(result.nextNodeId).toBeNull()
    expect(result.route).toEqual([])
    expect(result.presentedCount).toBe(0)
    expect(result.warnings).toEqual(['CATALOG_INVALID'])
  })

  it('returns insufficient-input and the full html-000 route without diagnosis or progress', () => {
    // 診断を明示的に欠損させる。進捗もないため入力不足として初学者ルートを返す。
    const result = routeGenerator(inputFor({ diagnosis: null }))

    expect(result.status).toBe('insufficient-input')
    expect(result.nextNodeId).toBe('html-000')
    expect(result.route.map(item => item.nodeId)).toEqual([...MVP_NODE_IDS])
    expect(result.warnings).toEqual(['DIAGNOSIS_MISSING'])
  })

  it('generates normally with a warning when diagnosis is missing but progress exists', () => {
    // 診断がなくても完了履歴があれば、警告を残しつつ次の未完了ノードから生成する。
    const result = routeGenerator(inputFor({
      diagnosis: null,
      progress: { completedNodeIds: ['html-000'] },
    }))

    expect(result.status).toBe('active')
    expect(result.nextNodeId).toBe('html-010')
    expect(result.warnings).toEqual(['DIAGNOSIS_MISSING'])
  })

  it('returns completed with an empty route when all nodes are complete without review causes', () => {
    // 全ノード完了かつ復習原因なしでは、学習完了となり次の推薦は存在しない。
    const result = routeGenerator(inputFor({
      progress: { completedNodeIds: [...MVP_NODE_IDS] },
    }))

    expect(result.status).toBe('completed')
    expect(result.nextNodeId).toBeNull()
    expect(result.route).toEqual([])
    expect(result.presentedCount).toBe(0)
  })
})

// 利用側へ返す全ルート、表示件数、版情報、構造化理由の形式を確認する。
describe('routeGenerator output contract', () => {
  it('keeps the full route while limiting presentedCount', () => {
    // 表示件数の上限を2件にしても、返却する全ルートは12ノードを保持する。
    const result = routeGenerator(inputFor({ maxRecommendations: 2 }))

    expect(result.route).toHaveLength(MVP_NODE_IDS.length)
    expect(result.presentedCount).toBe(2)
  })

  // 表示上限の境界値1件・12件を、同じ検証で確認する。as constで値を固定した型にする。
  it.each([
    [1, 1],
    [12, 12],
  ] as const)(
    'applies the maxRecommendations boundary %i without truncating the route',
    (maxRecommendations, expectedPresentedCount) => {
      const result = routeGenerator(inputFor({ maxRecommendations }))

      expect(result.route).toHaveLength(MVP_NODE_IDS.length)
      expect(result.presentedCount).toBe(expectedPresentedCount)
    },
  )

  it('returns deterministic specification, catalog, and reference-data versions', () => {
    // 仕様・カタログ・参照データの版を確認し、時刻や実行IDが生成結果に含まれないことも調べる。
    const result = routeGenerator(inputFor())

    expect(result.specVersion).toBe('route-spec/1.2')
    expect(result.catalogVersion).toBe('1.0.0')
    expect(result.dataVersion).toBe('1.1.0')
    expect(result.dataVersion).toBe(ROUTE_DATA_VERSION)
    expect(result).not.toHaveProperty('generatedAt')
    expect(result).not.toHaveProperty('routeId')
  })

  it('gives every route item at least one structured, traceable reason', () => {
    // エラー由来の推薦を含むルートで、全項目の理由と根拠の構造を検証する。
    const result = routeGenerator(inputFor({
      errorHistory: [{
        errorId: 'E_HTML_INVALID_NESTING',
        occurrenceCount: 1,
        lastOccurredAt: '2026-05-01T00:00:00.000Z',
        resolved: false,
      }],
    }))

    // 各項目には1つ以上の理由があり、理由コード・根拠の種類・参照IDが空でないことを確認する。
    for (const item of result.route) {
      expect(item.reasons.length).toBeGreaterThan(0)
      for (const reason of item.reasons) {
        expect(reason.reasonCode.length).toBeGreaterThan(0)
        expect(reason.evidence.kind.length).toBeGreaterThan(0)
        expect(reason.evidence.refId.length).toBeGreaterThan(0)
      }
    }
  })
})

describe('D-036 P4 auxiliary quiz signals', () => {
  const failed: QuizResult = {
    quizId: 'quiz-html-021',
    nodeId: 'html-021',
    passed: false,
    score: 33,
    attempt: 2,
    takenAt: '2026-12-03T05:00:00Z',
    auxiliaryReview: {
      questionSetVersion: 'quiz-html-021/v0.1',
      incorrectPrerequisites: [
        { nodeId: 'html-020', questionId: 'html-021-q3' },
        { nodeId: 'html-020', questionId: 'html-021-q2' },
      ],
    },
  }

  it('keeps an assumed prerequisite satisfied while reinserting it for review', () => {
    const result = routeGenerator(inputFor({
      progress: { completedNodeIds: ['html-000', 'html-010'], assumedNodeIds: ['html-020'] },
      quizResults: [failed],
    }))
    expect(result.route.slice(0, 2).map(item => item.nodeId)).toEqual(['html-021', 'html-020'])
    const reasons = result.route[1].reasons
    expect(reasons.find(reason => reason.reasonCode === 'REVIEW')?.evidence.detail).toBe('{"state":"assumed"}')
    expect(reasons).not.toContainEqual(expect.objectContaining({ reasonCode: 'PREREQUISITE' }))
  })

  it('emits unmet prerequisites first and preserves deterministic output for equivalent evidence', () => {
    const input = inputFor({ quizResults: [failed] })
    const result = routeGenerator(input)
    expect(result.route.slice(0, 4).map(item => item.nodeId)).toEqual([
      'html-000', 'html-010', 'html-020', 'html-021',
    ])
    expect(result.route[2].reasons.map(reason => reason.reasonCode))
      .toEqual(['QUIZ_AUXILIARY_REVIEW', 'PREREQUISITE'])

    const { questionSetVersion, incorrectPrerequisites } = failed.auxiliaryReview!
    const reordered = { ...failed, auxiliaryReview: {
      questionSetVersion, incorrectPrerequisites: [...incorrectPrerequisites].reverse().concat(incorrectPrerequisites),
    } }
    expect(routeGenerator({ ...input, quizResults: [reordered, failed] })).toEqual(result)
    expect(routeGenerator({ ...input, quizResults: [failed, reordered] })).toEqual(result)
    expect(routeGenerator(input)).toEqual(result)
  })

  it('clears the quiz auxiliary reason without removing the same node’s independent error reason', () => {
    const input = inputFor({
      progress: { completedNodeIds: [...MVP_NODE_IDS] },
      quizResults: [failed],
      errorHistory: [{
        errorId: 'E_HTML_MISSING_CLOSING_TAG',
        occurrenceCount: 1,
        lastOccurredAt: failed.takenAt,
        resolved: false,
      }],
    })
    const reasonCodes = (result: ReturnType<typeof routeGenerator>) =>
      result.route.find(item => item.nodeId === 'html-020')?.reasons.map(reason => reason.reasonCode)
    expect(reasonCodes(routeGenerator(input))).toEqual(['ERROR_REMEDIATION', 'REVIEW', 'QUIZ_AUXILIARY_REVIEW'])
    const passed = { ...failed, passed: true, attempt: 3, takenAt: '2026-12-03T05:01:00Z' }
    expect(reasonCodes(routeGenerator({ ...input, quizResults: [failed, passed] })))
      .toEqual(['ERROR_REMEDIATION', 'REVIEW'])
  })

  it.each([
    ['2026-12-03T05:01:00Z', 1, ['html-021', 'html-040', 'html-020']],
    ['2026-12-03T05:00:00Z', 3, ['html-021', 'html-040', 'html-020']],
    ['2026-12-03T05:00:00Z', 2, ['html-021', 'html-020', 'html-040']],
  ] as const)('orders P4 by timestamp %s, count %s, then catalog order', (lastOccurredAt, occurrenceCount, order) => {
    const result = routeGenerator(inputFor({
      progress: { completedNodeIds: [...MVP_NODE_IDS] },
      quizResults: [failed],
      errorHistory: [{ errorId: 'E_HTML_INVALID_NESTING', occurrenceCount, lastOccurredAt, resolved: false }],
    }))
    expect(result.route.map(item => item.nodeId)).toEqual(order)
  })
})

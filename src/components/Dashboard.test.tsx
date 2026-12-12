import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { MVP_NODE_IDS } from '../domain/mvpScope'
import type { RouteGenerationResult } from '../domain/routeGeneration'
import {
  applyDiagnosis,
  completeRouteNode,
  createInitialRouteRuntimeState,
  recordConceptReflection,
  startRouteNode,
} from '../features/route/routeRuntime'
import { Dashboard } from './Dashboard'

function renderDashboard(
  routeResult: RouteGenerationResult,
  completedNodeIds: string[] = [],
  notice: 'diagnosis-saved' | 'diagnosis-restored' | 'unit-completed' | null = null,
  inProgressNodeId: string | null = null,
) {
  return renderToStaticMarkup(
    <Dashboard
      onStartLearning={() => undefined}
      onViewReflections={() => undefined}
      onTakeSurvey={() => undefined}
      onReturnToLogin={() => undefined}
      userData={{ displayName: 'テスト利用者' }}
      progress={{
        completedNodeIds,
        assumedNodeIds: [],
        inProgressNodeId,
        totalNodes: MVP_NODE_IDS.length,
        currentStreak: 0,
        totalHours: 0,
        quizScores: [],
        reflections: [],
      }}
      routeResult={routeResult}
      notice={notice}
    />,
  )
}

describe('Dashboard route rendering', () => {
  it('shows text-only header actions and keeps progress without duplicating quiz statistics', () => {
    const html = renderDashboard(createInitialRouteRuntimeState().result)
    const actions = html.match(/dashboard-header-actions[^>]*>(.*?)<\/div>/)?.[1]

    expect(actions).toContain('診断に回答・再回答')
    expect(actions).toContain('学習記録')
    expect(actions).toContain('ログイン画面へ戻る')
    expect(actions).not.toContain('<svg')
    expect(html).not.toContain('このセッションの確認テスト')
    expect(html).toContain('data-testid="dashboard-session-progress"')
    expect(html.indexOf('data-testid="route-recommendation-panel"'))
      .toBeLessThan(html.indexOf('data-testid="dashboard-session-progress"'))
  })
  it('renders generated top-three names, Japanese reasons, evidence, status, and warnings', () => {
    const result = createInitialRouteRuntimeState().result
    const html = renderDashboard(result)

    expect(html).toContain('data-testid="route-status"')
    expect(html).toContain('診断・進捗入力がまだないため')
    expect(html).toContain('診断が未回答')
    expect(html.match(/data-testid="route-recommendation-(?!panel|list)[^"]+"/g))
      .toHaveLength(3)
    expect(html).toContain('オリエンテーション:HTMLとは何か')
    expect(html).toContain('HTML基本骨格(doctype / html / head / body)')
    expect(html).toContain('要素とタグ:開始/終了タグ、空要素')
    expect(html).toContain('診断の回答をまだ確認できないため、HTMLの基礎から案内します。')
    expect(html).toContain('先に学ぶ単元')
    expect(html).toContain('おすすめの理由')
    expect(html).not.toContain('DIAGNOSIS_START / evidence:')
    expect(html).not.toContain('今週の目標')
    expect(html).not.toContain('連続学習日数')
    expect(html).not.toContain('総学習時間')
  })

  it('shows a locked candidate’s true reason beside its separate prerequisites', () => {
    const html = renderDashboard(createInitialRouteRuntimeState().result)
    const card = html.match(/data-testid="route-recommendation-html-010".*?(?=<li[^>]+data-testid="route-recommendation-html-020")/)?.[0]

    expect(card).toContain('「オリエンテーション:HTMLとは何か」で学ぶ内容を土台にする単元です。')
    expect(card).toContain('前提単元の完了待ち')
    expect(card).toContain('オリエンテーション:HTMLとは何か')
    expect(card).not.toContain('この単元を始める')
  })

  it('shows the selected concept as the main reason and puts supporting text in a closed disclosure', () => {
    const completed = ['html-000', 'html-010', 'html-020', 'html-021'].reduce(
      completeRouteNode,
      applyDiagnosis(createInitialRouteRuntimeState(), { programming_experience: 'no' }),
    )
    const state = recordConceptReflection(completed, 'html-021', ['inner-first'], '2026-12-12T01:00:00Z')
    const html = renderDashboard(state.result, state.progress.completedNodeIds)

    expect(html).toMatch(/data-testid="primary-recommendation-reason"[^>]*>[^<]*内側の要素から先に閉じる/)
    expect(html).toMatch(/<details class="recommendation-details"><summary>ほかの理由（1件）[^<]*<span[^>]*>既習内容の復習<\/span><\/summary>/)
    expect(html).toContain('この単元を復習する')
    const started = startRouteNode(state, 'html-021')
    expect(renderDashboard(started.result, started.progress.completedNodeIds, null, 'html-021'))
      .toContain('この単元を開く')
  })

  it('renders active, completed, and error states from route results', () => {
    const active = applyDiagnosis(createInitialRouteRuntimeState(), {
      programming_experience: 'no',
    })
    const completed = MVP_NODE_IDS.reduce(
      (state, nodeId) => completeRouteNode(state, nodeId),
      active,
    )
    const error: RouteGenerationResult = {
      ...active.result,
      status: 'error',
      nextNodeId: null,
      route: [],
      presentedCount: 0,
      warnings: ['CATALOG_INVALID'],
    }

    expect(renderDashboard(active.result)).toContain('現在の入力に基づく推薦です。')
    expect(renderDashboard(completed.result, completed.progress.completedNodeIds))
      .toContain('MVPの12単元をすべて完了しました。')
    const errorHtml = renderDashboard(error)
    expect(errorHtml).toContain('推薦の生成中にエラーが発生しました。')
    expect(errorHtml).toContain('学習カタログを確認できないため')
  })

  it('distinguishes saved diagnosis, restored diagnosis, and session-only progress', () => {
    const result = applyDiagnosis(createInitialRouteRuntimeState(), {
      programming_experience: 'yes',
      rule_confidence: 'confident',
      knowledge_concept: 'structure_style',
    }).result

    expect(renderDashboard(result, [], 'diagnosis-saved'))
      .toContain('診断を保存し、回答から推薦ルートを作成しました。')
    const restored = renderDashboard(result, [], 'diagnosis-restored')
    expect(restored).toContain('保存済み診断を読み込み、その回答から推薦ルートを再生成しました。')
    expect(restored).toContain('学習進捗はこのセッションから始まります。')
    expect(restored).not.toContain('ルート履歴を復元')
  })
})

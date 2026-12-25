import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import type { RecommendationDisplay, RecommendationInfluence } from '../utils/experimentSurvey'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from './ui/alert-dialog'
import { Button, buttonVariants } from './ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Progress } from './ui/progress'
import { Badge } from './ui/badge'
import { Avatar, AvatarFallback } from './ui/avatar'
import { BreakTimer } from './BreakTimer'
import { 
  BookOpen, 
  CheckCircle, 
  TrendingUp, 
  PlayCircle,
  AlertCircle,
  ArrowRight,
  Lightbulb,
  Lock,
  X,
} from 'lucide-react'
import { TEN_CATALOG_VERSION, TEN_INTRO_ID, TEN_NODE_IDS, isTenNodeId } from '../domain/tenCurriculum'
import { EXPERIMENT_INTRO_ID } from '../domain/experimentCurriculum'
import { getMvpLearningNodes, type LearningNode } from '../domain/mvpScope'
import type { RouteGenerationResult } from '../domain/routeGeneration'
import { getUnmetPrerequisites, isSubmissionNode, SUBMISSION_NODE_IDS } from '../features/route/submissionScope'
import {
  formatRouteWarning,
  getPresentedRecommendations,
  getRouteStatusMessage,
} from '../features/route/routePresentation'
import './recommendation-cards.css'

interface DashboardProps {
  onStartLearning: (module: string) => void
  onRecommendationStart?: (nodeId: string) => void
  onRecommendationDisplay?: (display: RecommendationDisplay) => void
  listRecommendationQuestion?: {
    displayId: string
    onAnswer: (nodeId: string, answer: RecommendationInfluence) => void
  }
  onFinishLearning?: () => void
  onViewSurvey?: () => void
  surveySubmitted?: boolean
  surveyBusy?: boolean
  startingRecommendationNodeId?: string
  surveyError?: string
  onViewReflections?: () => void
  onTakeSurvey?: () => void
  onReturnToLogin: () => void
  onReturnWithoutSaving?: () => void
  userData: { displayName?: string } | null
  progress: {
    completedNodeIds: string[]
    totalNodes: number
    currentStreak: number
    totalHours: number
    quizScores: number[]
    reflections: unknown[]
    assumedNodeIds: string[]
    inProgressNodeId: string | null
  }
  routeResult: RouteGenerationResult
  notice: 'diagnosis-saved' | 'diagnosis-restored' | 'unit-completed' | null
  submissionMode?: boolean
  persistentProgress?: boolean
  preview?: boolean
  nodes?: readonly LearningNode[]
  resumePanel?: ReactNode
}

const defaultNodes = getMvpLearningNodes()

function ListUnitStart({ title, label, current, busy, error, onStart, onAnswer }: {
  title: string
  label: string
  current: boolean
  busy: boolean
  error?: string
  onStart: () => void
  onAnswer?: (answer: RecommendationInfluence) => void
}) {
  const [answer, setAnswer] = useState<RecommendationInfluence>()
  const variant = current ? 'default' : 'outline'
  if (!onAnswer) return <Button onClick={onStart} disabled={busy} variant={variant}>{label}</Button>

  const submit = (choice: RecommendationInfluence) => {
    setAnswer(choice)
    onAnswer(choice)
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger type="button" className={buttonVariants({ variant })} disabled={busy}>
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent className="list-recommendation-question" onEscapeKeyDown={event => {
        if (busy) event.preventDefault()
      }}>
        <AlertDialogHeader>
          <div className="flex items-center justify-between gap-2">
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogCancel disabled={busy} aria-label="閉じて一覧に戻る" className="border-0 p-2">
              <X aria-hidden="true" />
            </AlertDialogCancel>
          </div>
          <AlertDialogDescription>
            この単元を選んだのは、おすすめに表示されていたからですか？
          </AlertDialogDescription>
        </AlertDialogHeader>
        <p className="text-center text-sm text-muted-foreground">
          どちらでも教材を開けます。回答は研究用に記録します。
        </p>
        {answer ? <>
          {busy ? <p role="status">単元を開いています…</p> : <>
            <p role="alert">{error}</p>
            <Button onClick={() => onAnswer(answer)}>もう一度開く</Button>
          </>}
        </> :
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => submit('yes')}>はい</Button>
            <Button variant="outline" onClick={() => submit('no')}>いいえ</Button>
          </div>
        }
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function Dashboard({
  onStartLearning,
  onRecommendationStart = onStartLearning,
  onRecommendationDisplay,
  listRecommendationQuestion,
  onFinishLearning,
  onViewSurvey,
  surveySubmitted = false,
  surveyBusy = false,
  startingRecommendationNodeId,
  surveyError,
  onViewReflections,
  onTakeSurvey,
  onReturnToLogin,
  onReturnWithoutSaving,
  userData,
  progress,
  routeResult,
  notice,
  submissionMode = false,
  persistentProgress = false,
  preview = false,
  nodes: learningNodesArray = defaultNodes,
  resumePanel,
}: DashboardProps) {
  const displayTitle = (node: LearningNode) => isTenNodeId(node.id)
    ? '第' + (TEN_NODE_IDS.indexOf(node.id) + 1) + '章　' + node.title : node.title
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-green-100 text-green-800 border-green-200'
      case 'current': return 'bg-blue-100 text-blue-800 border-blue-200'
      default: return 'bg-gray-100 text-gray-800 border-gray-200'
    }
  }

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'beginner': return 'text-green-600'
      case 'intermediate': return 'text-yellow-600'
      case 'advanced': return 'text-red-600'
      default: return 'text-gray-600'
    }
  }

  const { completedNodeIds } = progress
  const { effectiveAssumedNodeIds } = routeResult
  const skippedCount = submissionMode ? 0 : effectiveAssumedNodeIds.filter(id => !completedNodeIds.includes(id)).length
  const overallProgress = completedNodeIds.length / Math.max(1, progress.totalNodes - skippedCount) * 100
  const prerequisiteProgress = useMemo(
    () => ({ completedNodeIds, effectiveAssumedNodeIds }),
    [completedNodeIds, effectiveAssumedNodeIds],
  )

  // 前提条件のチェック
  const checkPrerequisites = (nodeId: string) => {
    const node = learningNodesArray.find(n => n.id === nodeId)
    if (!node) return { met: true, unmetNodes: [] }
    
    const unmetNodes = getUnmetPrerequisites(nodeId, prerequisiteProgress)
    
    return {
      met: unmetNodes.length === 0,
      unmetNodes: unmetNodes.map(id => 
        learningNodesArray.find(n => n.id === id)?.title || id
      )
    }
  }

  const recommendations = useMemo(() => getPresentedRecommendations(routeResult, submissionMode ? isSubmissionNode : undefined)
    .map(recommendation => ({
      ...recommendation,
      missing: getUnmetPrerequisites(recommendation.node.id, prerequisiteProgress),
    })), [routeResult, submissionMode, prerequisiteProgress])
  useLayoutEffect(() => {
    onRecommendationDisplay?.({
      route_version: routeResult.specVersion,
      catalog_version: routeResult.catalogVersion,
      data_version: routeResult.dataVersion,
      candidates: recommendations.map(({ node, reasons, missing }, index) => ({
        node_id: node.id,
        position: index + 1,
        startable: missing.length === 0,
        reasons: missing.length === 0 ? [...new Set(reasons.map(reason => reason.reasonCode))] : [],
      })),
    })
  }, [onRecommendationDisplay, recommendations, routeResult])
  const visibleNodes = submissionMode ? learningNodesArray.filter(node => isSubmissionNode(node.id)) : learningNodesArray
  const submissionComplete = submissionMode && SUBMISSION_NODE_IDS.every(id => progress.completedNodeIds.includes(id))
  const mvpComplete = !submissionMode && visibleNodes.every(node => progress.completedNodeIds.includes(node.id))
  const highlightSurvey = !surveySubmitted && Boolean(onFinishLearning || onViewSurvey)
  const showRouteKeys = !highlightSurvey && recommendations.some(item => !item.missing.length)
  useEffect(() => {
    if (!showRouteKeys || surveyBusy) return
    const start = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing || event.keyCode === 229 || event.defaultPrevented ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^[1-3]$/.test(event.key)) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="textbox"]')) return
      if (document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')) return
      const choice = recommendations[Number(event.key) - 1]
      if (!choice || choice.missing.length > 0) return
      event.preventDefault()
      onRecommendationStart(choice.node.id)
    }
    window.addEventListener('keydown', start)
    return () => window.removeEventListener('keydown', start)
  }, [showRouteKeys, surveyBusy, recommendations, onRecommendationStart])
  const completionMessage = submissionComplete ? '提出版のHTML基礎4単元をすべて完了しました。'
    : mvpComplete ? learningNodesArray === defaultNodes
      ? 'MVPの12単元をすべて完了しました。'
      : `実験教材の${visibleNodes.length}単元をすべて完了しました。`
      : null
  const routeStatusMessage = routeResult.status === 'error'
    ? getRouteStatusMessage(routeResult.status)
    : completionMessage ?? (submissionMode && recommendations.length === 0
        ? 'この範囲で新しい推薦はありません。習得を仮定した単元は一覧から受講できます。'
        : getRouteStatusMessage(routeResult.status))

  return (
    <div className="min-h-screen bg-gray-50">
      {/* ヘッダー */}
      <div className="bg-white border-b">
        <div className="max-w-7xl mx-auto px-4 py-6">
          <div className="dashboard-header-layout flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <Avatar className="w-12 h-12">
                <AvatarFallback className="text-lg">
                  {userData?.displayName?.charAt(0) || 'U'}
                </AvatarFallback>
              </Avatar>
              <div>
                <h1 className="text-2xl">おかえりなさい、{userData?.displayName || 'ユーザー'}さん！</h1>
                <p className="text-muted-foreground">
                  {learningNodesArray === defaultNodes ? '今日も学習を続けましょう' : '実験教材 · ToDoと投稿フォーム'}
                </p>
              </div>
            </div>
            <div className="dashboard-header-actions flex flex-wrap gap-2">
              {onTakeSurvey && (
                <Button onClick={onTakeSurvey} disabled={surveyBusy} variant="outline">
                  診断に回答・再回答
                </Button>
              )}
              {!submissionMode && onViewReflections && (
                <Button onClick={onViewReflections} disabled={surveyBusy} variant="outline">
                  学習記録
                </Button>
              )}
              {surveySubmitted && onViewSurvey && (
                <Button onClick={onViewSurvey} variant="outline">学習後アンケート</Button>
              )}
              <Button onClick={onReturnToLogin} disabled={surveyBusy} variant="ghost">
                {preview ? '試読をやり直す' : onReturnWithoutSaving ? '保存を再試行してログイン画面へ戻る' : 'ログイン画面へ戻る'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-4xl mx-auto px-4 py-8">
        {surveyError && <p role="alert" className="mb-4 text-sm text-red-800">{surveyError}</p>}
        {onReturnWithoutSaving && (
          <div className="mb-4 space-y-2">
            <p className="text-sm">未送信の学習記録があります。保存を再試行できます。</p>
            <Button onClick={onReturnWithoutSaving} variant="outline">
              未送信の記録を保存せずログイン画面へ戻る
            </Button>
          </div>
        )}
        {surveyBusy && <p role="status" className="mb-4 text-sm">学習体験を保存しています…</p>}
        {highlightSurvey && (
          <section className="dashboard-survey" aria-labelledby="survey-next">
            <h2 id="survey-next"><CheckCircle aria-hidden="true" />{completionMessage ?? (
              onViewSurvey && routeResult.catalogVersion === TEN_CATALOG_VERSION
                ? '学習後アンケートの回答を再開できます。' : '今回の学習対象をすべて完了しました。'
            )}</h2>
            <p>次は学習後アンケートです。復習をしなくても回答できます。</p>
            {onViewSurvey ? (
              <Button onClick={onViewSurvey} disabled={surveyBusy}>アンケートの回答に戻る</Button>
            ) : (
              <AlertDialog>
                <AlertDialogTrigger type="button" className={buttonVariants()} disabled={surveyBusy}>
                  学習を終えてアンケートへ
                </AlertDialogTrigger>
                <AlertDialogContent className="survey-confirmation">
                  <AlertDialogHeader>
                    <AlertDialogTitle>今回の学習を終了してアンケートへ進みますか？</AlertDialogTitle>
                    <AlertDialogDescription>
                      終了すると、今回の学習体験について回答する項目が確定します。
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter className="survey-confirmation-actions">
                    <AlertDialogCancel>学習を続ける</AlertDialogCancel>
                    <AlertDialogAction onClick={onFinishLearning}>終了してアンケートへ</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </section>
        )}
        {!highlightSurvey && notice && (
          <div
            className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
            role="status"
            aria-live="polite"
            data-testid="dashboard-notice"
          >
            {notice === 'diagnosis-saved' && (preview ? '回答から学習ルートを作成しました。' : '診断を保存し、回答から推薦ルートを作成しました。')}
            {notice === 'diagnosis-restored' && (persistentProgress
              ? '保存済みの診断と完了状況を読み込み、続きの単元を表示しています。'
              : '保存済み診断を読み込み、その回答から推薦ルートを再生成しました。学習進捗はこのセッションから始まります。')}
            {notice === 'unit-completed' && 'このセッションで単元を完了し、現在の進捗から推薦ルートを更新しました。'}
          </div>
        )}
        {!submissionMode && <BreakTimer />}
        <div className="flex flex-col gap-6">
          {/* 学習モジュール */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="w-5 h-5" />
                {highlightSurvey ? '単元の復習（任意）' : '次に学ぶ単元'}
              </CardTitle>
              <CardDescription>
                {highlightSurvey ? 'もう一度確認したい単元があれば、ここから開けます。' : '診断の回答と今の学習状況をもとに、次の単元を案内します。'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {resumePanel}

              {/* routeGeneratorが返した生成順を保つ上位3件 */}
              <section
                className={highlightSurvey ? 'recommendation-panel optional-review' : 'recommendation-panel'}
                hidden={highlightSurvey && !recommendations.length && !routeResult.warnings.length && routeResult.status !== 'error'}
                aria-labelledby="recommendation-heading"
                data-testid="route-recommendation-panel"
              >
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <Lightbulb className="w-5 h-5 text-blue-600" />
                  <h3 id="recommendation-heading" className="font-semibold text-blue-900">{highlightSurvey ? '復習のおすすめ' : '現在のおすすめルート'}</h3>
                  {recommendations.length > 0 && <Badge variant="outline" className="bg-white text-blue-700 border-blue-300">
                    上位{recommendations.length}件
                  </Badge>}
                  {showRouteKeys && <span className="text-sm text-muted-foreground">ボタンの数字キーでも単元を開けます</span>}
                </div>

                {(!highlightSurvey || routeResult.status === 'error') && <p data-testid="route-status" className={`text-sm mb-3 ${
                  routeResult.status === 'error' ? 'text-red-800' :
                  routeResult.status === 'completed' ? 'text-green-800' :
                  routeResult.status === 'insufficient-input' ? 'text-amber-800' :
                  'text-muted-foreground'
                }`}>
                  {routeStatusMessage}
                </p>}

                {routeResult.warnings.length > 0 && (
                  <div className="space-y-1 mb-3" role="status" data-testid="route-warnings">
                    {routeResult.warnings.map(warning => (
                      <div key={warning} className="flex items-start gap-2 text-sm text-amber-800">
                        <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                        <span>{formatRouteWarning(warning)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {recommendations.length > 0 && (
                  <ol className="recommendation-list" role="list" data-testid="route-recommendation-list">
                    {recommendations.map((recommendation, index) => {
                      const { node, reasons, missing } = recommendation
                      const mainReason = reasons.find(reason => reason.reasonCode !== 'REVIEW') ?? reasons[0]
                      const supportingReasons = reasons.filter(reason => reason !== mainReason)
                      const supportingLabels = [...new Set(supportingReasons.map(reason => reason.label))]
                      const isStarting = startingRecommendationNodeId === node.id
                      const isReview = completedNodeIds.includes(node.id) || reasons.some(reason => reason.reasonCode === 'REVIEW')
                      const action = progress.inProgressNodeId === node.id ? 'この単元を開く'
                        : isReview ? 'この単元を復習する' : 'この単元を始める'
                      return (
                        <li
                          key={node.id}
                          data-testid={`route-recommendation-${node.id}`}
                          className="recommendation-card"
                        >
                          <div className="recommendation-card-heading">
                            <span className="recommendation-rank">{submissionMode ? index + 1 : recommendation.order}番目</span>
                            <h4>{displayTitle(node)}</h4>
                          </div>
                          <div className="recommendation-card-layout">
                            <div className="recommendation-reasons">
                              <p className="recommendation-label">おすすめの理由</p>
                              <p className="recommendation-main-reason" data-testid="primary-recommendation-reason">
                                {mainReason.message}
                              </p>
                              {supportingReasons.length > 0 && (
                                <details className="recommendation-details">
                                  <summary>
                                    ほかの理由（{supportingReasons.length}件）
                                    {supportingLabels.map(label => (
                                      <span key={label} className="recommendation-reason-label">{label}</span>
                                    ))}
                                  </summary>
                                  <ul>
                                    {supportingReasons.map((reason, reasonIndex) => (
                                      <li key={`${reason.reasonCode}:${reason.evidenceRefId}:${reasonIndex}`}>{reason.message}</li>
                                    ))}
                                  </ul>
                                </details>
                              )}
                            </div>
                            {missing.length === 0 ? (
                              <div className="recommendation-availability">
                                <p className="recommendation-label">
                                  <CheckCircle aria-hidden="true" />
                                  今すぐ学べます
                                </p>
                                <Button
                                  className="recommendation-action"
                                  aria-keyshortcuts={showRouteKeys ? String(index + 1) : undefined}
                                  onClick={() => onRecommendationStart(node.id)}
                                  disabled={surveyBusy}
                                  aria-busy={isStarting}
                                  variant={!highlightSurvey && index === 0 ? 'default' : 'outline'}
                                >
                                  {showRouteKeys && <kbd aria-hidden="true">{index + 1}</kbd>}
                                  {isStarting ? '単元を開いています…' : action}
                                  <ArrowRight aria-hidden="true" />
                                </Button>
                              </div>
                            ) : (
                              <div className="recommendation-availability recommendation-availability-waiting" data-testid="route-prerequisite">
                                <p className="recommendation-label">
                                  <Lock aria-hidden="true" />
                                  前提単元の完了待ち
                                </p>
                                <p>先に学ぶ単元</p>
                                <ul>
                                  {missing.map(id => (
                                    <li key={id}>{learningNodesArray.find(lesson => lesson.id === id)?.title ?? id}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </section>

              <h3 className="mb-3 text-lg font-medium">すべての単元</h3>
              {(() => {
                const displayNodes = visibleNodes.map(node => {
                  const isCompleted = (progress.completedNodeIds || []).includes(node.id)
                  const prereqCheck = checkPrerequisites(node.id)
                  const status = !prereqCheck.met ? 'locked'
                    : isCompleted ? 'completed'
                                : node.id === progress.inProgressNodeId ? 'current' : 'available'
                  const question = recommendations.some(item => item.node.id === node.id && !item.missing.length)
                    ? listRecommendationQuestion : undefined
                  return { node, status, prereqCheck, question }
                })

                return displayNodes.map(({ node, status, prereqCheck, question }) => (
                  <div
                    key={node.id}
                    data-testid={`learning-node-${node.id}`}
                    className="dashboard-node-layout flex flex-col items-start justify-between gap-3 p-4 border rounded-lg"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                        {status === 'completed' ? (
                          <CheckCircle className="w-5 h-5 text-green-600" />
                        ) : status === 'current' ? (
                          <PlayCircle className="w-5 h-5 text-blue-600" />
                        ) : (
                          <BookOpen className="w-5 h-5 text-gray-400" />
                        )}
                      </div>
                      <div>
                        <h3 className="font-medium">{displayTitle(node)}</h3>
                        <p className="text-sm text-muted-foreground">{node.summary}</p>
                        {!prereqCheck.met && (
                          <p className="text-xs text-muted-foreground">前提単元: {prereqCheck.unmetNodes.join('、')}</p>
                        )}
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className={getStatusColor(status)}>
                            {status === 'completed' ? '完了' :
                             status === 'current' ? '学習中' :
                             status === 'locked' ? 'ロック中' : '利用可能'}
                          </Badge>
                          {(node.id === EXPERIMENT_INTRO_ID || node.id === TEN_INTRO_ID) && status === 'available' && effectiveAssumedNodeIds.includes(node.id) && (
                            <span className="text-xs text-muted-foreground">診断でスキップしました。ここからいつでも学べます。</span>
                          )}
                          <Badge variant="outline" className="text-xs">
                            {node.type === 'concept' ? '概念' : 'スキル'}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    {status !== 'locked' && <ListUnitStart
                      key={question?.displayId}
                      title={displayTitle(node)}
                      label={status === 'completed' ? '復習する' : status === 'current' ? '教材から開く' : '開始'}
                      current={status === 'current'}
                      busy={surveyBusy}
                      error={surveyError}
                      onStart={() => onStartLearning(node.id)}
                      onAnswer={question ? answer => question.onAnswer(node.id, answer) : undefined}
                    />}
                  </div>
                ))
              })()}
            </CardContent>
          </Card>

          {/* 全体進捗 */}
          <Card
            data-testid="dashboard-session-progress"
            data-completed-count={progress.completedNodeIds.length}
            data-quiz-count={progress.quizScores.length}
            data-reflection-count={progress.reflections.length}
            data-in-progress-node-id={progress.inProgressNodeId ?? ''}
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5" />
                学習進捗
              </CardTitle>
              <CardDescription>
                {persistentProgress
                  ? '完了した単元は保存され、次回ログイン時に復元されます。'
                  : 'ブラウザを閉じるまでの、このセッション内の進捗です'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm">{skippedCount ? '学習対象の進捗（診断スキップを除く）' : '全体の進捗'}</span>
                <span className="text-sm">{Math.round(overallProgress)}%</span>
              </div>
              <Progress value={overallProgress} className="w-full" />
              <div className="grid grid-cols-2 gap-4 pt-4">
                <div className="text-center">
                  <div className="text-2xl mb-1">{progress.completedNodeIds.length}</div>
                  <div className="text-sm text-muted-foreground">
                    {routeResult.catalogVersion === TEN_CATALOG_VERSION ? '完了した単元' : '完了ノード'}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-2xl mb-1">{progress.quizScores.length}</div>
                  <div className="text-sm text-muted-foreground">このセッションのテスト回数</div>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </main>
    </div>
  )
}

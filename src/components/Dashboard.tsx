import { useLayoutEffect, useMemo } from 'react'
import type { RecommendationDisplay } from '../utils/experimentSurvey'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from './ui/alert-dialog'
import { Button } from './ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Progress } from './ui/progress'
import { Badge } from './ui/badge'
import { Avatar, AvatarFallback } from './ui/avatar'
import { 
  BookOpen, 
  CheckCircle, 
  TrendingUp, 
  Target,
  PlayCircle,
  AlertCircle,
  ArrowRight,
  Lightbulb,
  LogOut,
} from 'lucide-react'
import { getMvpLearningNodes, type LearningNode } from '../domain/mvpScope'
import type { RouteGenerationResult } from '../domain/routeGeneration'
import { getUnmetPrerequisites, isSubmissionNode, SUBMISSION_NODE_IDS } from '../features/route/submissionScope'
import {
  formatRouteWarning,
  getPresentedRecommendations,
  getRouteStatusMessage,
} from '../features/route/routePresentation'

interface DashboardProps {
  onStartLearning: (module: string) => void
  onRecommendationStart?: (nodeId: string) => void
  onRecommendationDisplay?: (display: RecommendationDisplay) => void
  onFinishLearning?: () => void
  onViewSurvey?: () => void
  surveyBusy?: boolean
  startingRecommendationNodeId?: string
  surveyError?: string
  onViewCompletion: () => void
  onViewReflections?: () => void
  onTakeSurvey: () => void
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
  nodes?: readonly LearningNode[]
}

const defaultNodes = getMvpLearningNodes()

export function Dashboard({
  onStartLearning,
  onRecommendationStart = onStartLearning,
  onRecommendationDisplay,
  onFinishLearning,
  onViewSurvey,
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
  nodes: learningNodesArray = defaultNodes,
}: DashboardProps) {
  const overallProgress = (progress.completedNodeIds.length / progress.totalNodes) * 100
  const averageQuizScore = progress.quizScores.length > 0 
    ? Math.round(progress.quizScores.reduce((a, b) => a + b, 0) / progress.quizScores.length)
    : 0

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

  // 前提条件のチェック
  const checkPrerequisites = (nodeId: string) => {
    const node = learningNodesArray.find(n => n.id === nodeId)
    if (!node) return { met: true, unmetNodes: [] }
    
    const unmetNodes = getUnmetPrerequisites(nodeId, progress)
    
    return {
      met: unmetNodes.length === 0,
      unmetNodes: unmetNodes.map(id => 
        learningNodesArray.find(n => n.id === id)?.title || id
      )
    }
  }

  const { completedNodeIds, assumedNodeIds } = progress
  const recommendations = useMemo(() => getPresentedRecommendations(routeResult, submissionMode ? isSubmissionNode : undefined)
    .map(recommendation => ({
      ...recommendation,
      missing: getUnmetPrerequisites(recommendation.node.id, { completedNodeIds, assumedNodeIds }),
    })), [routeResult, submissionMode, completedNodeIds, assumedNodeIds])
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
              <Button onClick={onTakeSurvey} disabled={surveyBusy} variant="outline">
                <Target className="w-4 h-4 mr-2" />
                診断に回答・再回答
              </Button>
              {!submissionMode && onViewReflections && (
                <Button onClick={onViewReflections} disabled={surveyBusy} variant="outline">
                  <BookOpen className="w-4 h-4 mr-2" />
                  学習記録
                </Button>
              )}
              {onViewSurvey && (
                <Button onClick={onViewSurvey} variant="outline">学習後アンケート</Button>
              )}
              {onFinishLearning && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" disabled={surveyBusy}>学習を終了する</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>今回の学習を終了しますか？</AlertDialogTitle>
                      <AlertDialogDescription>学習を終了し、今回の学習体験についてまとめて回答します。再ログインすると、アンケートの画面から再開できます。</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>学習に戻る</AlertDialogCancel>
                      <AlertDialogAction onClick={onFinishLearning}>終了してアンケートへ</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              <Button onClick={onReturnToLogin} disabled={surveyBusy} variant="ghost">
                <LogOut className="w-4 h-4 mr-2" />
                {onReturnWithoutSaving ? '保存を再試行してログイン画面へ戻る' : 'ログイン画面へ戻る'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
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
        {notice && (
          <div
            className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900"
            role="status"
            aria-live="polite"
            data-testid="dashboard-notice"
          >
            {notice === 'diagnosis-saved' && '診断を保存し、回答から推薦ルートを作成しました。'}
            {notice === 'diagnosis-restored' && (persistentProgress
              ? '保存済みの診断と完了状況を読み込み、続きの単元を表示しています。'
              : '保存済み診断を読み込み、その回答から推薦ルートを再生成しました。学習進捗はこのセッションから始まります。')}
            {notice === 'unit-completed' && 'このセッションで単元を完了し、現在の進捗から推薦ルートを更新しました。'}
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* メインコンテンツ */}
          <div className="dashboard-main-column lg:col-span-2 flex flex-col gap-6">
            {/* 全体進捗 */}
            <Card
              className="dashboard-session-progress"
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
                  <span className="text-sm">全体の進捗</span>
                  <span className="text-sm">{Math.round(overallProgress)}%</span>
                </div>
                <Progress value={overallProgress} className="w-full" />
                <div className="grid grid-cols-2 gap-4 pt-4">
                  <div className="text-center">
                    <div className="text-2xl mb-1">{progress.completedNodeIds.length}</div>
                    <div className="text-sm text-muted-foreground">完了ノード</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl mb-1">{progress.quizScores.length}</div>
                    <div className="text-sm text-muted-foreground">このセッションのテスト回数</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 学習モジュール */}
            <Card className="dashboard-recommendations">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5" />
                  次に学ぶ単元
                </CardTitle>
                <CardDescription>
                  診断の回答と今の学習状況をもとに、次の単元を案内します。
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* routeGeneratorが返した生成順を保つ上位3件 */}
                <div
                  className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-green-50 border-2 border-blue-200 rounded-lg"
                  data-testid="route-recommendation-panel"
                >
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <Lightbulb className="w-5 h-5 text-blue-600" />
                    <h3 className="font-semibold text-blue-900">現在のおすすめルート</h3>
                    {recommendations.length > 0 && <Badge variant="outline" className="bg-white text-blue-700 border-blue-300">
                      上位{recommendations.length}件
                    </Badge>}
                  </div>

                  <p data-testid="route-status" className={`text-sm mb-3 ${
                    routeResult.status === 'error' ? 'text-red-800' :
                    routeResult.status === 'completed' ? 'text-green-800' :
                    routeResult.status === 'insufficient-input' ? 'text-amber-800' :
                    'text-muted-foreground'
                  }`}>
                    {routeStatusMessage}
                  </p>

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
                    <div className="space-y-3" data-testid="route-recommendation-list">
                      {recommendations.map((recommendation, index) => {
                        const prerequisite = {
                          met: recommendation.missing.length === 0,
                          unmetNodes: recommendation.missing.map(id => learningNodesArray.find(node => node.id === id)?.title ?? id),
                        }
                        const isStarting = startingRecommendationNodeId === recommendation.node.id
                        return (
                        <div
                          key={recommendation.node.id}
                          data-testid={`route-recommendation-${recommendation.node.id}`}
                          className={`p-3 bg-white rounded-lg border-2 ${
                            index === 0 ? 'border-blue-400 shadow-md' : 'border-gray-200'
                          }`}
                        >
                          <div className="dashboard-node-layout flex flex-col items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 mb-2">
                                <Badge className="bg-blue-600 text-white">{submissionMode ? index + 1 : recommendation.order}番目</Badge>
                                <h4 className="font-medium">{recommendation.node.title}</h4>
                              </div>
                              <div className="space-y-2">
                                {recommendation.reasons.map(reason => (
                                  <div key={`${reason.reasonCode}:${reason.evidenceKind}:${reason.evidenceRefId}`} className="text-sm">
                                    {prerequisite.met && <p>{reason.message}</p>}
                                  </div>
                                ))}
                              </div>
                            </div>
                            {prerequisite.met ? (
                              <Button
                                onClick={() => onRecommendationStart(recommendation.node.id)}
                                disabled={surveyBusy}
                                aria-busy={isStarting}
                                size={index === 0 ? 'lg' : 'sm'}
                                variant={index === 0 ? 'default' : 'outline'}
                              >
                                {index === 0 && <ArrowRight className="w-4 h-4 mr-1" />}
                                {isStarting ? '単元を開いています…' : 'この単元を始める'}
                              </Button>
                            ) : (
                              <p className="text-sm text-muted-foreground" data-testid="route-prerequisite">
                                先に学ぶ単元: {prerequisite.unmetNodes.join('、')}
                              </p>
                            )}
                          </div>
                        </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <h3 className="mb-3 text-lg font-medium">すべての単元</h3>
                {(() => {
                  const displayNodes = visibleNodes.map(node => {
                    const isCompleted = (progress.completedNodeIds || []).includes(node.id)
                    const prereqCheck = checkPrerequisites(node.id)
                    const status = !prereqCheck.met ? 'locked'
                      : isCompleted ? 'completed'
                                  : node.id === progress.inProgressNodeId ? 'current' : 'available'
                    return { node, status, prereqCheck }
                  })
                  
                  return displayNodes.map(({ node, status, prereqCheck }) => (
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
                          <h3 className="font-medium">{node.title}</h3>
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
                            <Badge variant="outline" className="text-xs">
                              {node.type === 'concept' ? '概念' : 'スキル'}
                            </Badge>
                          </div>
                        </div>
                      </div>
                      {status !== 'locked' && <Button
                        onClick={() => onStartLearning(node.id)}
                        disabled={surveyBusy}
                        variant={status === 'current' ? 'default' : 'outline'}
                      >
                        {status === 'completed' ? '復習する' :
                         status === 'current' ? '続ける' : 
                         '開始'}
                      </Button>}
                    </div>
                  ))
                })()}
              </CardContent>
            </Card>
          </div>

          {/* サイドバー */}
          <div className="space-y-6">
            {/* 最近の成績 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  このセッションの確認テスト
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm">平均スコア</span>
                    <span className="text-lg">{averageQuizScore}点</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm">最高スコア</span>
                    <span className="text-lg">{Math.max(...progress.quizScores, 0)}点</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm">テスト回数</span>
                    <span className="text-lg">{progress.quizScores.length}回</span>
                  </div>
                </div>
                <p className="mt-4 text-xs text-muted-foreground">
                  この結果は再ログイン後には復元されません。
                </p>
              </CardContent>
            </Card>

          </div>
        </div>
      </div>
    </div>
  )
}

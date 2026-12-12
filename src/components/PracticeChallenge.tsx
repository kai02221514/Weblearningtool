import { checkCssDeclarationSeparator, CSS_MISSING_SEMICOLON_ERROR_ID } from '../features/practice/cssDeclarationCheck'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Play, CheckCircle, AlertTriangle, Home, ArrowRight, RefreshCw, Lightbulb, Square, XCircle, BookOpen } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Separator } from './ui/separator'
import { getPracticeErrorMapping, getPracticeErrorMappings, SRK_LABELS, type PracticeErrorId } from '../features/learning/learningRecords'
import {
  getMvpLearningNodes,
  isMvpNodeId,
} from '../domain/mvpScope'
import { getPilotPracticeChallenge } from '../features/practice/pilotPracticeChallenges'
import { evaluatePracticeCode, hasImageWithoutAlt, hasInvalidListChild } from '../features/practice/evaluatePractice'
import { isSubmissionNode } from '../features/route/submissionScope'
import { canCompletePractice } from '../features/practice/practiceCompletionGate'
import { checkSubmissionNesting, hasCrossedSubmissionTags, SUBMISSION_NESTING_ERROR_ID, type SubmissionNestingCheck } from '../features/practice/submissionNesting'
import type {
  PracticeChallengeDefinition,
  PracticeEvaluationResult,
} from '../features/practice/types'
import { PracticeCodeEditor, PracticeRelatedResources, PracticeWorkspace } from './PracticeWorkspace'
import type { PracticeErrorDisplay } from '../utils/experimentSurvey'

const mvpLearningNodes = getMvpLearningNodes()
const CSS_SEPARATOR_HINT = '次のCSS宣言の前に区切りの `;` が必要です。'

interface PracticeChallengeProps {
  nodeId: string
  onComplete: () => void
  onDashboard: () => void
  onStartLearning?: (nodeId: string) => void
  canStartLearning?: (nodeId: string) => boolean
  completionLabel?: string
  includeReflection?: boolean
  persistReview?: boolean
  onRecordReview?: (errorIds: readonly PracticeErrorId[]) => Promise<void>
  onErrorCheck?: (errorId: string, check: SubmissionNestingCheck) => void
  onErrorDisplay?: (event: PracticeErrorDisplay) => void
  surveyError?: string
  initialCode?: string
  draftCode?: string
  onDraftChange?: (code: string) => void
}

interface ErrorItem {
  errorId?: PracticeErrorId
  surveyErrorCode?: PracticeErrorId
  line?: number
  message: string
  relatedNodeIds?: string[]  // 関連する学習ノードのIDリスト
}

type SkillError = ErrorItem
type RuleError = ErrorItem & { example?: string }
type KnowledgeError = ErrorItem

export function PracticeChallenge({
  nodeId,
  onComplete,
  onDashboard,
  onStartLearning,
  canStartLearning,
  completionLabel,
  includeReflection,
  onErrorCheck,
  onErrorDisplay,
  surveyError,
  onRecordReview,
  persistReview,
  initialCode,
  draftCode,
  onDraftChange,
}: PracticeChallengeProps) {
  const challenge = getPilotPracticeChallenge(nodeId)

  if (!challenge) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="mx-auto max-w-2xl px-4 py-12">
          <Card>
            <CardHeader>
              <CardTitle>このノードの実践課題は未対応です</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                実践課題を開けませんでした。学習一覧へ戻ってください。
              </p>
              <Button onClick={onDashboard} variant="outline">
                <Home className="mr-2 h-4 w-4" />
                ダッシュボードへ戻る
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <SupportedPracticeChallenge
      challenge={challenge}
      initialCode={initialCode}
      draftCode={draftCode}
      onDraftChange={onDraftChange}
      onComplete={onComplete}
      onDashboard={onDashboard}
      onStartLearning={onStartLearning}
      canStartLearning={canStartLearning}
      completionLabel={completionLabel}
      includeReflection={includeReflection}
      onErrorCheck={onErrorCheck}
      onErrorDisplay={onErrorDisplay}
      surveyError={surveyError}
      onRecordReview={onRecordReview}
      persistReview={persistReview}
    />
  )
}

interface SupportedPracticeChallengeProps {
  challenge: PracticeChallengeDefinition
  onComplete: () => void
  onDashboard: () => void
  onStartLearning?: (nodeId: string) => void
  canStartLearning?: (nodeId: string) => boolean
  completionLabel?: string
  includeReflection?: boolean
  persistReview?: boolean
  onRecordReview?: (errorIds: readonly PracticeErrorId[]) => Promise<void>
  onErrorCheck?: (errorId: string, check: SubmissionNestingCheck) => void
  onErrorDisplay?: (event: PracticeErrorDisplay) => void
  surveyError?: string
  initialCode?: string
  draftCode?: string
  onDraftChange?: (code: string) => void
}

function SupportedPracticeChallenge({
  challenge,
  onComplete,
  onDashboard,
  onStartLearning,
  canStartLearning,
  completionLabel = '実践課題を完了して振り返りへ',
  includeReflection = true,
  onErrorCheck,
  onErrorDisplay,
  surveyError,
  onRecordReview,
  persistReview,
  initialCode,
  draftCode,
  onDraftChange,
}: SupportedPracticeChallengeProps) {
  const startingCode = initialCode ?? challenge.initialCode
  const requiresPreviewConfirmation = challenge.completionConditions.every(condition => condition.mode === 'display-only')
  const [code, setCode] = useState(draftCode ?? startingCode)
  const [feedback, setFeedback] = useState<{type: 'success' | 'warning' | 'error', message: string} | null>(null)
  const [evaluation, setEvaluation] = useState<PracticeEvaluationResult | null>(null)
  const [confirmedDisplayConditionIds, setConfirmedDisplayConditionIds] = useState<string[]>([])
  const [srkTab, setSrkTab] = useState('overview')
  const [visibleHints, setVisibleHints] = useState(2)

  const currentChallengeNodeId = challenge.nodeId
  const learningNodesArray = canStartLearning
    ? mvpLearningNodes.filter(node => canStartLearning(node.id))
    : mvpLearningNodes
  const currentNode = mvpLearningNodes.find(node => node.id === currentChallengeNodeId)
  const resourceNodes = mvpLearningNodes.filter(node =>
    currentNode?.prerequisites.includes(node.id) && (includeReflection || isSubmissionNode(node.id)),
  )

  const cssSeparatorStatus = useMemo(() => (
    challenge.nodeId === 'css-011' ? checkCssDeclarationSeparator(code) : undefined
  ), [challenge.nodeId, code])

  const { skillErrors, ruleErrors, knowledgeErrors, detectedErrorIds } = useMemo(() => {
    const lines = code.split('\n')
    const lowercaseCode = code.toLowerCase()
    let inStyle = false
    const skills: SkillError[] = []
    const rules: RuleError[] = []
    const knowledge: KnowledgeError[] = []

    // Skill エラー検出
    lines.forEach((line, index) => {
      // 閉じタグの欠落チェック
      const openTags = line.match(/<([a-z][a-z0-9]*)\b[^>]*>/gi) || []

      openTags.forEach(tag => {
        const tagName = tag.match(/<([a-z][a-z0-9]*)/i)?.[1]
        if (tagName && !['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'].includes(tagName.toLowerCase())) {
          const closeTag = `</${tagName}>`
          if (!lowercaseCode.includes(closeTag.toLowerCase())) {
            // E_HTML_MISSING_CLOSING_TAG に対応
            const errorMapping = getPracticeErrorMapping('E_HTML_MISSING_CLOSING_TAG')
            const relatedNodeIds = errorMapping?.nodeRefs?.map(ref => ref.nodeId) || []
            skills.push({
              line: index + 1,
              errorId: 'E_HTML_MISSING_CLOSING_TAG',
              message: `\`<${tagName}>\` タグが閉じられていません。`,
              relatedNodeIds
            })
          }
        }
      })

      // CSS宣言ブロック内で後続の宣言がある場合だけ区切りを確認する
      const lowerLine = line.toLowerCase()
      const opensStyle = lowerLine.lastIndexOf('<style>')
      const closesStyle = lowerLine.lastIndexOf('</style>')
      if (opensStyle >= 0 || closesStyle >= 0) inStyle = opensStyle > closesStyle
      if (inStyle && /^\s*[\w-]+\s*:[^;{}]+$/.test(line)
        && /^\s*[\w-]+\s*:/.test(lines[index + 1] ?? '')) {
        skills.push({
          errorId: CSS_MISSING_SEMICOLON_ERROR_ID,
          line: index + 1,
          surveyErrorCode: CSS_MISSING_SEMICOLON_ERROR_ID,
          message: CSS_SEPARATOR_HINT,
          relatedNodeIds: getPracticeErrorMapping(CSS_MISSING_SEMICOLON_ERROR_ID)?.nodeRefs.map(ref => ref.nodeId),
        })
      }

    })

    // Rule エラー検出
    if (hasInvalidListChild(code)) {
      rules.push({
        errorId: 'E_HTML_INVALID_NESTING',
        message: 'リストの項目は `<li>` で囲みます。項目をリストの直下に置いてください。',
        example: '<ul>\n  <li>項目1</li>\n  <li>項目2</li>\n</ul>',
        relatedNodeIds: getPracticeErrorMapping('E_HTML_INVALID_NESTING')?.nodeRefs.map(ref => ref.nodeId),
      })
    }

    const crossedNesting = onErrorCheck && currentChallengeNodeId === 'html-021'
      ? hasCrossedSubmissionTags(code)
      : /<p(?:\s[^>]*)?>[\s\S]*?<strong(?:\s[^>]*)?>[\s\S]*?<\/p>[\s\S]*?<\/strong>/i.test(code)
    if (crossedNesting) {
      const errorMapping = getPracticeErrorMapping('E_HTML_INVALID_NESTING')
      rules.push({
        errorId: 'E_HTML_INVALID_NESTING',
        surveyErrorCode: SUBMISSION_NESTING_ERROR_ID,
        message: '`<p>` と `<strong>` の終了タグが交差しています。内側の `<strong>` から閉じてください。',
        example: '<p><strong>重要</strong>なお知らせです。</p>',
        relatedNodeIds: errorMapping?.nodeRefs.map(ref => ref.nodeId) ?? [],
      })
    }

    if (/<style>[^<]*\b(?:color|font-size)\s*=/i.test(code)) {
      skills.push({
        message: 'CSSのプロパティと値は `=` ではなく `:` で区切ります。',
        relatedNodeIds: ['css-011'],
      })
    }

    // 基本構造チェック
    if (!/<!doctype\s+html\s*>/i.test(code)) {
      rules.push({
        message: '`<!DOCTYPE html>` 宣言がありません。HTMLファイルの先頭に追加してください。'
      })
    }
    if (!/<html(?:\s[^>]*)?>/i.test(code) || !/<\/html>/i.test(code)) {
      rules.push({
        message: '`<html>` タグが不足しています。'
      })
    }
    if (!/<head\b[^>]*>/i.test(code) || !/<\/head\s*>/i.test(code)) {
      rules.push({
        message: '`<head>` セクションが必要です。'
      })
    }
    if (!/<body(?:\s[^>]*)?>/i.test(code) || !/<\/body>/i.test(code)) {
      rules.push({
        message: '`<body>` セクションが必要です。'
      })
    }

    // Knowledge エラー検出
    // 本文要素に文字色や文字サイズを直接属性として書いたパターンだけ検出する。
    const textTags = code.match(/<(?:p|div|h[1-6]|span)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi) ?? []
    if (textTags.some(tag => /\s(?:color|font-size)\s*=/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""')))) {
      knowledge.push({
        errorId: 'E_HTML_CSS_ROLE_CONFUSION',
        message: '文字色や文字サイズはCSSで指定します。HTMLのタグは内容と構造を表すために使います。',
        relatedNodeIds: getPracticeErrorMapping('E_HTML_CSS_ROLE_CONFUSION')?.nodeRefs.map(ref => ref.nodeId),
      })
    }

    // h1タグの複数使用チェック
    const h1Count = (code.match(/<h1[^>]*>/gi) || []).length
    if (h1Count > 1) {
      // E_HTML_HEADING_STRUCTURE に対応
      const errorMapping = getPracticeErrorMapping('E_HTML_HEADING_STRUCTURE')
      const relatedNodeIds = errorMapping?.nodeRefs?.map(ref => ref.nodeId) || []
      knowledge.push({
        errorId: 'E_HTML_HEADING_STRUCTURE',
        message: `このページには \`<h1>\` が${h1Count}つあります。ページの主題となる見出しは1つにするのが望ましいです。`,
        relatedNodeIds
      })
    }

    // 見出しの階層チェック
    const hasH1 = code.includes('<h1')
    const hasH3 = code.includes('<h3')
    if (hasH3 && !hasH1) {
      // E_HTML_HEADING_STRUCTURE に対応
      const errorMapping = getPracticeErrorMapping('E_HTML_HEADING_STRUCTURE')
      const relatedNodeIds = errorMapping?.nodeRefs?.map(ref => ref.nodeId) || []
      knowledge.push({
        errorId: 'E_HTML_HEADING_STRUCTURE',
        message: 'h3タグを使う前に、h1タグから順番に使用することが推奨されます。',
        relatedNodeIds
      })
    }

    // alt属性のチェック
    if (hasImageWithoutAlt(code)) {
      // E_HTML_MISSING_REQUIRED_ATTR に対応
      const errorMapping = getPracticeErrorMapping('E_HTML_MISSING_REQUIRED_ATTR')
      const relatedNodeIds = errorMapping?.nodeRefs?.map(ref => ref.nodeId) || []
      knowledge.push({
        errorId: 'E_HTML_MISSING_REQUIRED_ATTR',
        message: '画像タグ（img）には、アクセシビリティのためalt属性を追加することが推奨されます。',
        relatedNodeIds
      })
    }

    const skillErrors = skills.slice(0, 3)
    const ruleErrors = rules.slice(0, 3)
    const knowledgeErrors = knowledge.slice(0, 3)
    const detectedErrorIds = [...new Set(
      [...skillErrors, ...ruleErrors, ...knowledgeErrors].flatMap(error => error.errorId ?? [])
    )]
    if (cssSeparatorStatus === 'detected') {
      const separatorHint: ErrorItem = skills.find(error => error.errorId === CSS_MISSING_SEMICOLON_ERROR_ID) ?? {
        errorId: CSS_MISSING_SEMICOLON_ERROR_ID,
        surveyErrorCode: CSS_MISSING_SEMICOLON_ERROR_ID,
        message: CSS_SEPARATOR_HINT,
        relatedNodeIds: getPracticeErrorMapping(CSS_MISSING_SEMICOLON_ERROR_ID)?.nodeRefs.map(ref => ref.nodeId),
      }
      // Keep the existing review payload and put the confirmed hint within the overview limit.
      const visibleSkillErrors = [
        separatorHint,
        ...skills.filter(error => error.errorId !== CSS_MISSING_SEMICOLON_ERROR_ID),
      ].slice(0, 3)
      return { skillErrors: visibleSkillErrors, ruleErrors, knowledgeErrors, detectedErrorIds }
    }
    return { skillErrors, ruleErrors, knowledgeErrors, detectedErrorIds }
  }, [code, cssSeparatorStatus, currentChallengeNodeId, onErrorCheck])

  const [reviewSave, setReviewSave] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const pendingReviewSave = useRef<symbol | null>(null)
  const runCode = useCallback(() => {
    if (pendingReviewSave.current !== null) return
    // 目視課題のひな形は未完成なので、空欄・空白の変更だけでは確認に進めない。
    const withoutWhitespace = (value: string) => value.replace(/\s/g, '')
    if (requiresPreviewConfirmation && (
      !code.trim() || withoutWhitespace(code) === withoutWhitespace(startingCode)
    )) {
      setEvaluation(null)
      setFeedback({ type: 'warning', message: 'ひな形のコードを課題の指示に沿って編集してから、もう一度確認してください。' })
      return
    }

    const result = evaluatePracticeCode(challenge.nodeId, code)
    if (challenge.nodeId === 'html-021') {
      onErrorCheck?.(SUBMISSION_NESTING_ERROR_ID, checkSubmissionNesting(code, result))
    }
    if (cssSeparatorStatus) {
      onErrorCheck?.(CSS_MISSING_SEMICOLON_ERROR_ID, cssSeparatorStatus)
    }
    const failedConditions = result.conditionResults.filter(condition => condition.passed === false)

    setEvaluation(result)
    if (onRecordReview) {
      const attempt = Symbol()
      pendingReviewSave.current = attempt
      setReviewSave('saving')
      const reviewErrorIds = cssSeparatorStatus === 'detected' && !detectedErrorIds.includes(CSS_MISSING_SEMICOLON_ERROR_ID)
        ? [...detectedErrorIds, CSS_MISSING_SEMICOLON_ERROR_ID]
        : detectedErrorIds
      const finishReviewSave = (status: 'saved' | 'failed') => {
        if (pendingReviewSave.current !== attempt) return
        pendingReviewSave.current = null
        setReviewSave(status)
      }
      void onRecordReview(reviewErrorIds).then(
        () => finishReviewSave('saved'),
        () => finishReviewSave('failed'),
      )
    }

    if (!result.conditionResults.some(condition => condition.mode === 'limited-automatic')) {
      setFeedback({ type: 'warning', message: result.note })
    } else if (result.automaticChecksPassed) {
      setFeedback({
        type: 'success',
        message: '限定自動判定の条件を満たしました。表示確認の条件はプレビューで確認してください。'
      })
    } else {
      setFeedback({
        type: 'warning',
        message: `未達成: ${failedConditions.map(condition => condition.label).join('、')}`
      })
    }
  }, [challenge.nodeId, code, cssSeparatorStatus, detectedErrorIds, onErrorCheck, onRecordReview, requiresPreviewConfirmation, startingCode])

  // キーボードショートカット: Ctrl/Cmd+Enter でコード実行
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Enter または Cmd+Enter でコード実行
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        runCode()
        e.preventDefault()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [runCode])

  const updateCode = (nextCode: string) => {
    // 保存応答は、そのとき確認したコードの状態にだけ反映する。
    pendingReviewSave.current = null
    setReviewSave('idle')
    setCode(nextCode)
    onDraftChange?.(nextCode)
    setFeedback(null)
    setEvaluation(null)
    setConfirmedDisplayConditionIds([])
  }

  const resetCode = () => updateCode(startingCode)

  const reviewUnconfirmed = Boolean(persistReview) && (reviewSave === 'saving' || reviewSave === 'failed')
  const completionAllowed = !reviewUnconfirmed
    && canCompletePractice(evaluation, confirmedDisplayConditionIds)

  // ページ内リンクの解決先をアプリのURLからプレビュー文書へ切り替える。
  const previewDocument = challenge.nodeId === 'html-022'
    ? code.replace(/^\s*(?:<!doctype\s+html\s*>\s*)?/i, '$&<base href="about:srcdoc">')
    : code

  // エラーに基づく推奨ノードの取得
  const recommendations = getPracticeErrorMappings(detectedErrorIds)

  const recommendNodeIds = [
    ...new Set(
      recommendations.flatMap(r =>
        (r?.nodeRefs || [])
          .filter(ref => ref.priority === 1 && isMvpNodeId(ref.nodeId))
          .map(ref => ref.nodeId)
      )
    ),
  ]
  const relatedNodeIds = [
    ...new Set(
      recommendations.flatMap(r =>
        (r?.nodeRefs || [])
          .filter(ref => ref.priority > 1 && isMvpNodeId(ref.nodeId))
          .map(ref => ref.nodeId)
      )
    ),
  ]

  const errorCode = challenge.nodeId === 'html-021' ? SUBMISSION_NESTING_ERROR_ID
    : challenge.nodeId === 'css-011' ? CSS_MISSING_SEMICOLON_ERROR_ID : undefined
  const observedCheck = onErrorDisplay && errorCode === SUBMISSION_NESTING_ERROR_ID
    ? checkSubmissionNesting(code) : cssSeparatorStatus
  const baseline = useRef(draftCode ?? startingCode)
  const establishedCorrection = useRef(false)
  const occurrence = useRef<PracticeErrorDisplay | null>(null)
  const shownErrors = srkTab === 'overview' ? [...skillErrors.slice(0, 2), ...ruleErrors.slice(0, 2)]
    : srkTab === 'skill' ? skillErrors : srkTab === 'rule' ? ruleErrors : []
  const shownExplanation = errorCode && shownErrors.find(item => item.surveyErrorCode === errorCode)
  const explanationShown = Boolean(shownExplanation)
  const inlineReview = shownExplanation && learningNodesArray.some(node => node.id === shownExplanation.relatedNodeIds?.[0])
  const errorReviewNodes = recommendations.find(mapping => mapping.errorId === errorCode)?.nodeRefs
  const isVisibleReview = (nodeId: string) => learningNodesArray.some(node => node.id === nodeId)
  const shownRecommendedNodeIds = recommendNodeIds.slice(0, 3).filter(isVisibleReview)
  const shownRelatedNodeIds = relatedNodeIds.filter(id => !recommendNodeIds.includes(id)).slice(0, 2).filter(isVisibleReview)
  const reviewShown = Boolean(onStartLearning && (inlineReview || errorReviewNodes?.some(ref =>
    shownRecommendedNodeIds.includes(ref.nodeId) || shownRelatedNodeIds.includes(ref.nodeId)
  )))

  useEffect(() => {
    if (!onErrorDisplay || !errorCode) return
    if (observedCheck === 'corrected') {
      establishedCorrection.current = true
      occurrence.current = null
    }
    if (observedCheck !== 'detected') return

    const previous = occurrence.current
    if (previous && (previous.explanation_shown || !explanationShown) && (previous.review_shown || !reviewShown)) return
    const origin = establishedCorrection.current ? 'natural'
      : errorCode === SUBMISSION_NESTING_ERROR_ID && baseline.current === startingCode ? 'seeded'
      : 'unknown'
    const event: PracticeErrorDisplay = {
      id: previous?.id ?? crypto.randomUUID(),
      error_code: errorCode,
      origin,
      explanation_shown: Boolean(previous?.explanation_shown || explanationShown),
      review_shown: Boolean(previous?.review_shown || reviewShown),
    }
    occurrence.current = event
    onErrorDisplay(event)
  }, [errorCode, explanationShown, observedCheck, onErrorDisplay, reviewShown, startingCode])

  return (
    <PracticeWorkspace
      title={challenge.title}
      includeReflection={includeReflection}
      navigation={(
        <Button type="button" variant="outline" size="sm" onClick={onDashboard}>
          <Home className="mr-2 h-4 w-4" />
          {reviewUnconfirmed ? '保存を確認せず学習一覧へ戻る' : (
            includeReflection ? '学習一覧へ戻る' : '推薦を確認する'
          )}
        </Button>
      )}
      brief={(
        <Card className="practice-panel">
          <CardHeader className="pb-2">
            <h2>課題内容</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{challenge.description}</p>

            <div className="rounded border bg-blue-50 p-2">
              <h4 className="mb-1 text-xs">学習目標</h4>
              <p className="text-sm text-muted-foreground">{challenge.learningObjective}</p>
            </div>

            <div>
              <h4 className="text-sm mb-2">取り組むこと</h4>
              <ul className="list-disc space-y-1.5 pl-5 text-sm">
                {challenge.requirements.map(requirement => (
                  <li key={requirement}>{requirement}</li>
                ))}
              </ul>
            </div>

            <details className="text-sm">
              <summary className="cursor-pointer">回答の目安とよくある間違い</summary>
              <div className="mt-2 space-y-2 text-muted-foreground">
                <ul className="list-disc space-y-1 pl-4">
                  {challenge.acceptedSolutionConditions.map(condition => (
                    <li key={condition}>{condition}</li>
                  ))}
                </ul>
                {challenge.expectedErrors.map(error => (
                  <div key={`${error.label}-${error.errorId ?? 'unsupported'}`} className="rounded border bg-gray-50 p-2">
                    <div>{error.label}</div>
                  </div>
                ))}
              </div>
            </details>

            <Separator className="my-2" />

            <div>
              <div className="flex items-center gap-2 mb-2">
                <Lightbulb className="w-3.5 h-3.5 text-primary" />
                <h4 className="text-xs">ヒント</h4>
              </div>
              <ul className="space-y-1.5">
                {challenge.hints.slice(0, visibleHints).map((hint, index) => (
                  <li key={index} className="text-sm text-muted-foreground">
                    • {hint}
                  </li>
                ))}
              </ul>
              {visibleHints < challenge.hints.length && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => setVisibleHints(visibleHints + 1)}
                >
                  ヒントをもう一つ見る
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      editor={(
        <Card className="practice-panel">
          <CardHeader>
            <h2>コードエディタ</h2>
            <div className="practice-actions">
              <Button size="sm" onClick={runCode} disabled={reviewSave === 'saving'}>
                <Play className="mr-1 h-4 w-4" />
                条件を確認
              </Button>
              <Button variant="outline" size="sm" onClick={resetCode}>
                <RefreshCw className="mr-1 h-4 w-4" />
                初期状態へ戻す
              </Button>
            </div>
          </CardHeader>
          {feedback && (
            <div
              className={`mx-3 mb-2 rounded border p-2 text-xs ${
                feedback.type === 'success'
                  ? 'border-green-200 bg-green-50 text-green-800'
                  : feedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
              role="status"
            >
              {feedback.message}
            </div>
          )}
          <CardContent>
            <PracticeCodeEditor
              label="index.html"
              code={code}
              onChange={updateCode}
              placeholder="HTMLコードをここに入力..."
            />
          </CardContent>
        </Card>
      )}
      preview={(
        <Card className="practice-panel">
          <CardHeader><h2>プレビュー</h2></CardHeader>
          <CardContent>
            <iframe
              srcDoc={previewDocument}
              className="practice-preview-frame"
              title="Code Preview"
              sandbox="allow-same-origin"
            />
          </CardContent>
        </Card>
      )}
      codeCheck={(
        <div className="practice-body">
          <Card className="practice-panel">
            <CardHeader className="pb-2">
              <h2>コードのチェック</h2>
              <p className="text-xs text-muted-foreground">
                {Object.values(SRK_LABELS).join(' ／ ')}。コード上の手がかりから修正候補を示します。
              </p>
              {surveyError && <p role="alert" className="text-xs text-red-800">{surveyError}</p>}
              {reviewSave === 'saving' && <p role="status" className="text-xs">チェック結果を保存しています…</p>}
              {persistReview && reviewSave === 'saved' && <p role="status" className="text-xs">最後に確認したチェック結果を保存しました。</p>}
              {reviewSave === 'failed' && (
                <p role="alert" className="text-xs text-red-800">
                  チェック結果を保存できませんでした。もう一度「条件を確認」を押してください。
                </p>
              )}
            </CardHeader>
            <CardContent className="py-2">
              <Tabs className="practice-diagnostic-tabs" value={srkTab} onValueChange={setSrkTab}>
                <TabsList className="grid w-full grid-cols-4 mb-2 h-8">
                  <TabsTrigger value="overview" className="text-xs py-1">概要</TabsTrigger>
                  <TabsTrigger value="skill" className="text-xs py-1">Skill</TabsTrigger>
                  <TabsTrigger value="rule" className="text-xs py-1">Rule</TabsTrigger>
                  <TabsTrigger value="knowledge" className="text-xs py-1">Knowledge</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="space-y-2 mt-2">
                  <p className="text-xs text-muted-foreground">
                    現在のエラー：Skill {skillErrors.length}件 / Rule {ruleErrors.length}件 / Knowledge {knowledgeErrors.length}件
                  </p>
                  {(skillErrors.length === 0 && ruleErrors.length === 0 && knowledgeErrors.length === 0) ? (
                    <div className="text-center py-4 text-xs text-muted-foreground">
                      このチェックでは修正候補は見つかりませんでした。完了条件も確認してください。
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {skillErrors.slice(0, 2).map((error, index) => (
                        <div key={index} className="p-2 bg-red-50 rounded border">
                          <div className="flex items-start gap-2 mb-1">
                            <Badge variant="destructive" className="text-xs py-0 h-4">Skill</Badge>
                            <span className="text-sm flex-1">{error.message}</span>
                          </div>
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (
                            (() => {
                              const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                              return relatedNode ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-sm mt-1"
                                  disabled={reviewUnconfirmed}
                                  onClick={() => onStartLearning(error.relatedNodeIds![0])}
                                >
                                  <BookOpen className="w-3 h-3 mr-1" />
                                  {relatedNode.title}
                                </Button>
                              ) : null
                            })()
                          )}
                        </div>
                      ))}
                      {ruleErrors.slice(0, 2).map((error, index) => (
                        <div key={index} className="p-2 bg-orange-50 rounded border">
                          <div className="flex items-start gap-2 mb-1">
                            <Badge variant="outline" className="text-xs border-orange-300 text-orange-700 py-0 h-4">Rule</Badge>
                            <span className="text-sm flex-1">{error.message}</span>
                          </div>
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (
                            (() => {
                              const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                              return relatedNode ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-sm mt-1"
                                  disabled={reviewUnconfirmed}
                                  onClick={() => onStartLearning(error.relatedNodeIds![0])}
                                >
                                  <BookOpen className="w-3 h-3 mr-1" />
                                  {relatedNode.title}
                                </Button>
                              ) : null
                            })()
                          )}
                        </div>
                      ))}
                      {knowledgeErrors.slice(0, 2).map((error, index) => (
                        <div key={index} className="p-2 bg-blue-50 rounded border">
                          <div className="flex items-start gap-2 mb-1">
                            <Badge variant="outline" className="text-xs border-blue-300 text-blue-700 py-0 h-4">Knowledge</Badge>
                            <span className="text-sm flex-1">{error.message}</span>
                          </div>
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (
                            (() => {
                              const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                              return relatedNode ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-sm mt-1"
                                  disabled={reviewUnconfirmed}
                                  onClick={() => onStartLearning(error.relatedNodeIds![0])}
                                >
                                  <BookOpen className="w-3 h-3 mr-1" />
                                  {relatedNode.title}
                                </Button>
                              ) : null
                            })()
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="skill" className="space-y-2 mt-2">
                  <h3 className="text-sm">Skill（タイピングや記号の抜けなど）</h3>
                  {skillErrors.length === 0 ? (
                    <div className="text-center py-4 text-xs text-muted-foreground">
                      Skillエラーは検出されませんでした！
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {skillErrors.map((error, index) => (
                        <div key={index} className="p-2 border rounded-lg bg-red-50">
                          {error.line && (
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant="secondary" className="text-xs py-0 h-4">Line {error.line}</Badge>
                            </div>
                          )}
                          <p className="text-sm mb-2">{error.message}</p>
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (() => {
                            const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                            if (!relatedNode) return null
                            return (
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-sm"
                                disabled={reviewUnconfirmed}
                                onClick={() => onStartLearning(error.relatedNodeIds![0])}
                              >
                                <BookOpen className="w-3 h-3 mr-1" />
                                {relatedNode.title}
                              </Button>
                            )
                          })()}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="rule" className="space-y-2 mt-2">
                  <h3 className="text-sm">Rule（HTML/CSSの記述ルール）</h3>
                  {ruleErrors.length === 0 ? (
                    <div className="text-center py-4 text-xs text-muted-foreground">
                      Ruleエラーは検出されませんでした！
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {ruleErrors.map((error, index) => (
                        <div key={index} className="p-2 border rounded-lg bg-orange-50">
                          {error.line && (
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant="secondary" className="text-xs py-0 h-4">Line {error.line}</Badge>
                            </div>
                          )}
                          <p className="text-sm mb-1.5">{error.message}</p>
                          {error.example && (
                            <div className="bg-white p-1.5 rounded border text-xs font-mono mt-1.5 mb-2">
                              {error.example.split('\n').map((line, i) => (
                                <div key={i} className={line.startsWith('  ') ? 'pl-4' : ''}>{line.replace(/^  /, '')}</div>
                              ))}
                            </div>
                          )}
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (() => {
                            const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                            if (!relatedNode) return null
                            return (
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-sm"
                                disabled={reviewUnconfirmed}
                                onClick={() => onStartLearning(error.relatedNodeIds![0])}
                              >
                                <BookOpen className="w-3 h-3 mr-1" />
                                {relatedNode.title}
                              </Button>
                            )
                          })()}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="knowledge" className="space-y-2 mt-2">
                  <h3 className="text-sm">Knowledge（概念や意味づけ）</h3>
                  {knowledgeErrors.length === 0 ? (
                    <div className="text-center py-4 text-xs text-muted-foreground">
                      Knowledgeエラーは検出されませんでした！
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {knowledgeErrors.map((error, index) => (
                        <div key={index} className="p-2 border rounded-lg bg-blue-50">
                          {error.line && (
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant="secondary" className="text-xs py-0 h-4">Line {error.line}</Badge>
                            </div>
                          )}
                          <p className="text-sm mb-2">{error.message}</p>
                          {error.relatedNodeIds && error.relatedNodeIds.length > 0 && onStartLearning && (() => {
                            const relatedNode = learningNodesArray.find(n => n.id === error.relatedNodeIds![0])
                            if (!relatedNode) return null
                            return (
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-sm"
                                disabled={reviewUnconfirmed}
                                onClick={() => onStartLearning(error.relatedNodeIds![0])}
                              >
                                <BookOpen className="w-3 h-3 mr-1" />
                                {relatedNode.title}
                              </Button>
                            )
                          })()}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
          {recommendations.length > 0 && (
            <Card className="practice-panel border-2 border-orange-200 bg-orange-50/30">
              <CardHeader className="pb-2">
                <h2 className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-600" />
                  次のおすすめ（エラー検出）
                </h2>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* 発生したエラー一覧 */}
                <div>
                  <h3 className="text-sm mb-2">検出されたエラー</h3>
                  <div className="space-y-1">
                    {recommendations.slice(0, 3).map((rec, index) => (
                      <div key={index} className="flex items-start gap-2 p-1.5 bg-white rounded border">
                        <Badge
                          variant="outline"
                          className={`text-xs py-0 h-4 flex-shrink-0 ${
                            rec?.srk === 'knowledge' ? 'border-blue-300 text-blue-700' :
                            rec?.srk === 'rule' ? 'border-orange-300 text-orange-700' :
                            'border-red-300 text-red-700'
                          }`}
                        >
                          {rec?.srk?.toUpperCase()}
                        </Badge>
                        <span className="text-xs">{rec?.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 次にやるべき復習（recommendNodeIds） */}
                {onStartLearning && shownRecommendedNodeIds.length > 0 && (
                  <div>
                    <h3 className="text-sm mb-2 flex items-center gap-1">
                      <ArrowRight className="w-3 h-3 text-red-600" />
                      次にやるべき復習（優先）
                    </h3>
                    <div className="space-y-1.5">
                      {shownRecommendedNodeIds.map((nodeId, index) => {
                        const node = learningNodesArray.find(n => n.id === nodeId)
                        if (!node) return null
                        return (
                          <Button
                            key={index}
                            variant="outline"
                            data-recommend-node-id={nodeId}
                            className="h-auto w-full justify-between whitespace-normal border-red-300 p-2 text-left"
                            disabled={reviewUnconfirmed}
                            onClick={() => onStartLearning(nodeId)}
                          >
                            <span>{node.title}</span>
                            <ArrowRight className="w-3 h-3 text-gray-400" />
                          </Button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* 関連単元（relatedNodeIds） */}
                {onStartLearning && shownRelatedNodeIds.length > 0 && (
                  <div>
                    <h3 className="text-sm mb-2 flex items-center gap-1">
                      <BookOpen className="w-3 h-3 text-blue-600" />
                      関連単元（任意）
                    </h3>
                    <div className="space-y-1.5">
                      {shownRelatedNodeIds.map((nodeId, index) => {
                        const node = learningNodesArray.find(n => n.id === nodeId)
                        if (!node) return null
                        return (
                          <Button
                            key={index}
                            variant="outline"
                            className="h-auto w-full justify-between whitespace-normal p-2 text-left"
                            disabled={reviewUnconfirmed}
                            onClick={() => onStartLearning(nodeId)}
                          >
                            <span>{node.title}</span>
                            <ArrowRight className="w-3 h-3 text-gray-400" />
                          </Button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
      completion={(
        <Card className="practice-panel">
          <CardHeader className="pb-2"><h2>完了条件</h2></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              コードを編集したら「条件を確認」を押し、プレビューで確認できた項目にチェックを入れます。
            </p>
            <ul className="space-y-2">
              {challenge.completionConditions.map(condition => {
                const passed = evaluation?.conditionResults.find(item => item.id === condition.id)?.passed
                if (condition.mode === 'display-only') {
                  return (
                    <li key={condition.id}>
                      <label className="practice-condition cursor-pointer text-sm">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 flex-shrink-0"
                          aria-label={`プレビューを目視確認: ${condition.label}`}
                          checked={confirmedDisplayConditionIds.includes(condition.id)}
                          disabled={!evaluation?.automaticChecksPassed}
                          onChange={event => {
                            const checked = event.target.checked
                            setConfirmedDisplayConditionIds(current => checked
                              ? [...current, condition.id]
                              : current.filter(id => id !== condition.id))
                          }}
                        />
                        <span>{condition.label}</span>
                      </label>
                    </li>
                  )
                }

                return (
                  <li key={condition.id} className="flex items-start gap-2 text-sm">
                    {passed === true ? <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                      : passed === false ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                      : <Square className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />}
                    <span>
                      {condition.label}
                      <span className="sr-only">
                        {passed === true ? '（確認済み）' : passed === false ? '（未達成）' : '（未確認）'}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
            {reviewUnconfirmed && (
              <p className="mb-2 text-sm text-muted-foreground">
                {reviewSave === 'failed'
                  ? '条件をもう一度確認して、チェック結果を保存してから進んでください。'
                  : 'チェック結果の保存が終わると、次へ進めます。'}
              </p>
            )}
            <Button onClick={onComplete} className="w-full" size="lg" disabled={!completionAllowed}>
              {completionLabel}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      )}
      resources={(
        <PracticeRelatedResources
          nodes={resourceNodes}
          onStartLearning={onStartLearning}
          canStartLearning={canStartLearning}
          navigationPending={reviewUnconfirmed}
        />
      )}
    />
  )
}

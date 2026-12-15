import { endLearnerAccess, LearnerSession, type LearnerAccess } from './utils/learnerSession'
import { LearnerReauthentication } from './components/LearnerReauthentication'
import { trackLearningActivity } from './utils/learningActivity'
import { tenReviewSection } from './features/route/tenReviewSection'
import { getReflectionOptions } from './features/route/reflectionOptions'
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Auth } from './components/Auth'
import { SignupSurvey } from './components/SignupSurvey'
import { LearningModule } from './components/LearningModule'
import { LearningReview } from './components/LearningReview'
import { Quiz } from './components/Quiz'
import { PracticeChallenge } from './components/PracticeChallenge'
import { ExperimentPractice } from './components/ExperimentPractice'
import { EXPERIMENT_CURRICULUM, experimentLearningNodes, isExperimentNodeId } from './domain/experimentCurriculum'
import { TEN_CURRICULUM, TEN_NODE_IDS, isIntroWithoutPractice, isTenNodeId, isLocalPractice, tenMaterialVersion, tenLearningNodes } from './domain/tenCurriculum'
import { TenLesson, TenPractice, TenReflectionPrompt } from './features/expanded/TenLesson'
import { chapters } from './features/expanded/model'
import { TenReviewDialog } from './components/TenReviewDialog'
import { getExperimentPracticeChallenge } from './features/practice/experimentPracticeChallenges'
import { Dashboard } from './components/Dashboard'
import { BreakTimerProvider } from './components/BreakTimer'
import { LearningResumePanel } from './components/LearningResumePanel'
import { PostLearningSurvey } from './components/PostLearningSurvey'
import { LearningReflections } from './components/LearningReflections'
import { LearningReflectionForm } from './components/LearningReflectionForm'
import { getMvpLearningNodes, isLearningNodeId, type LearningNode } from './domain/mvpScope'
import { getQuizAttemptState, type QuizAttemptResult } from './features/quiz/attempts'
import { resolveQuizByNodeId } from './features/quiz/quizUiModel'
import { resolveLearningMaterialWithVersion } from './features/material/pilotMaterials'
import {
  activeReflectionTargets,
  applyDiagnosis,
  completeRouteNode,
  completedRequiredUnits,
  createInitialRouteRuntimeState,
  pickRouteDiagnosisAnswers,
  recordConceptReflection,
  recordQuizAttempt,
  recordPracticeErrorCheck,
  recordRouteReflection,
  startRouteNode,
} from './features/route/routeRuntime'
import { canStartSubmissionNode, getUnmetPrerequisites, SUBMISSION_NODE_IDS } from './features/route/submissionScope'
import type { SubmissionNestingCheck } from './features/practice/submissionNesting'
import { isDiagnosisForCurriculum, type DiagnosisAnswers } from '../supabase/functions/_shared/diagnosis'
import { getDiagnosis, saveDiagnosis } from './utils/auth'
import {
  completeExperimentUnit, ExperimentAccessError, ExperimentLearningEndedError,
  loadExperimentProgress, saveExperimentDiagnosis,
} from './utils/experimentProgress'
import {
  finishExperimentLearning, loadExperimentSurvey, logSurveyEvent, submitExperimentSurvey, SurveyEventQueue,
  type LearningMetric, type TimerAction, type ExperimentSurvey, type PracticeErrorDisplay, type RecommendationDisplay, type RecommendationInfluence, type SurveyAnswers, type SurveyLearningStage,
} from './utils/experimentSurvey'
import { learningProgressEnabled, loadCompletedNodes } from './utils/learningProgress'
import {
  readLearningCheckpoint, removeLearningCheckpoint, writeLearningCheckpoint,
  type LearningCheckpoint, type LearningResumeStage,
} from './utils/learningResume'
import { completeUnitWithReflection, loadLearningRecords, savePracticeReview } from './utils/learningRecords'
import { hasReflection, type LearningReflection, type PracticeErrorId, type PracticeReview, type ReflectionAnswers } from './features/learning/learningRecords'
import {
  TEN_METACOGNITION_VERSION, EXPERIMENT_METACOGNITION_VERSION, METACOGNITION_VERSION, type MetacognitionAnswers, type MetacognitionRecord,
} from './features/learning/metacognition'
import { completeUnitWithMetacognition, loadMetacognition } from './utils/metacognition'
import { getPilotPracticeChallenge } from './features/practice/pilotPracticeChallenges'
import { Alert, AlertDescription } from './components/ui/alert'
import { Button } from './components/ui/button'

const legacyNodes = getMvpLearningNodes()

function isResearchAccessDenied(error: unknown): boolean {
  return error instanceof ExperimentAccessError && error.status === 403
}

type Phase = 'auth' | 'diagnosis-loading' | 'diagnosis-error' | 'survey' | 'dashboard' | 'learning' | 'quiz' | 'practice' | 'reflection' | 'reflections' | 'post-learning-survey'

interface UserData {
  displayName: string
  email: string
  userId: string
  accessToken?: LearnerAccess
  age?: string
  occupation?: string
  pace?: string
  level?: 'beginner' | 'intermediate' | 'advanced'
  levelScore?: number
}

interface Progress {
  completedNodeIds: string[]
  totalNodes: number
  currentStreak: number
  totalHours: number
  currentNodeId: string
  currentNodeName: string
  reflections: LearningReflection[]
  practiceReviews: PracticeReview[]
}

type DashboardNotice = 'diagnosis-saved' | 'diagnosis-restored' | 'unit-completed' | null
type LearningEntry = 'list' | 'recommendation' | 'support'
type ListRecommendationAnswer = { list_display_id: string; recommendation_influence: RecommendationInfluence }
type SurveyOperation =
  | { kind: 'start'; nodeId: string; entry: LearningEntry }
  | { kind: 'finish' }
  | { kind: 'logout' }
type ResearchSaveStatus = 'pending' | 'retrying' | 'saved'

const COMPLETION_RESEARCH_SAVE_ERROR = '振り返りは保存しました。未送信の研究記録は次の学習操作で再試行します。'

const createInitialProgress = (nodes: readonly LearningNode[]): Progress => ({
  completedNodeIds: [],
  totalNodes: nodes.length,
  currentStreak: 0,
  totalHours: 0,
  currentNodeId: nodes[0].id,
  currentNodeName: nodes[0].title,
  reflections: [],
  practiceReviews: [],
})

export default function App({
  submissionMode = false,
  experimentMode = false,
  experimentSurveyEnabled = false,
  experimentSignupEnabled = false,
  curriculum,
}: {
  submissionMode?: boolean
  experimentMode?: boolean
  experimentSurveyEnabled?: boolean
  experimentSignupEnabled?: boolean
  curriculum?: typeof EXPERIMENT_CURRICULUM | typeof TEN_CURRICULUM
}) {
  const activeCurriculum = submissionMode ? undefined : curriculum
  const ten = activeCurriculum === TEN_CURRICULUM
  const experimentCurriculum = ten || activeCurriculum === EXPERIMENT_CURRICULUM
  const learningNodes = ten ? tenLearningNodes : experimentCurriculum ? experimentLearningNodes : legacyNodes
  const reflectionVersion = ten ? TEN_METACOGNITION_VERSION
    : experimentCurriculum ? EXPERIMENT_METACOGNITION_VERSION : METACOGNITION_VERSION
  const [review, setReview] = useState<{ number: number; section: string } | null>(null)
  const [startSection, setStartSection] = useState<string>()
  const previousIntroFailure = useRef(false)
  // Only the separate Vite preview entry opts out of authentication and persistence.
  const preview = import.meta.env.DEV && ten && !experimentMode
  const [phase, setPhase] = useState<Phase>(preview ? 'survey' : 'auth')
  const [resumeCheckpoint, setResumeCheckpoint] = useState<(LearningCheckpoint & { currentSession: boolean }) | null>(null)
  const [userData, setUserData] = useState<UserData | null>(preview
    ? { userId: '', displayName: '教材プレビュー', email: '' } : null)
  const [routeState, setRouteState] = useState(() => createInitialRouteRuntimeState(activeCurriculum))
  const [quizAttemptHistory, setQuizAttemptHistory] = useState<readonly QuizAttemptResult[]>([])
  const [diagnosisError, setDiagnosisError] = useState<{ message: string; canRetry: boolean } | null>(null)
  const [needsNewDiagnosis, setNeedsNewDiagnosis] = useState(false)
  const [savedDiagnosisAnswers, setSavedDiagnosisAnswers] = useState<DiagnosisAnswers | null>(null)
  const [pendingDiagnosis, setPendingDiagnosis] = useState<{
    answers: DiagnosisAnswers
    target: 'personal' | 'research' | 'both'
  } | null>(null)
  const [dashboardNotice, setDashboardNotice] = useState<DashboardNotice>(null)
  const [evaluationSurvey, setEvaluationSurvey] = useState<ExperimentSurvey | null>(null)
  const [metricsScope, setMetricsScope] = useState<string>()
  const [feedback, setFeedback] = useState('')
  const activitySession = useRef({ id: '', lastInteraction: 0 })
  const [surveyDraftAnswers, setSurveyDraftAnswers] = useState<SurveyAnswers>({})
  const [surveyError, setSurveyError] = useState('')
  const [surveyOperation, setSurveyOperation] = useState<SurveyOperation | null>(null)
  const [completionResearchSave, setCompletionResearchSave] = useState<{
    visitId: string
    status: ResearchSaveStatus
  } | null>(null)
  const completionResearchRetry = useRef<SurveyEventQueue | null>(null)
  const [logoutSaveFailed, setLogoutSaveFailed] = useState(false)
  const surveyTransition = useRef(false)
  const surveyEvents = useRef<SurveyEventQueue | null>(null)
  const [recommendationDisplayId, setRecommendationDisplayId] = useState<string | null>(null)
  const [listRecommendationQuestion, setListRecommendationQuestion] = useState(false)
  const surveyVisit = useRef<{ id: string; nodeId: string; stages: Set<SurveyLearningStage> } | null>(null)
  const surveyStageTracking = useRef(false)
  const pendingVisit = useRef<{ key: string; id: string } | null>(null)
  const [researchActive, setResearchActive] = useState(false)
  const [metacognition, setMetacognition] = useState<MetacognitionRecord[]>([])
  const studyMode = experimentMode && !submissionMode
  const fixedDiagnosis = ten && studyMode
  const surveyReady = (fixedDiagnosis && evaluationSurvey !== null) || completedRequiredUnits(routeState)
  const evaluateExperience = studyMode && experimentSurveyEnabled && researchActive && !evaluationSurvey
  const [progress, setProgress] = useState<Progress>(() => createInitialProgress(learningNodes))
  const [returnPracticeId, setReturnPracticeId] = useState<string | null>(null)
  const practiceDrafts = useRef<Record<string, string>>({})
  const activeSession = useRef<LearnerAccess | null>(null)
  const [logoutStatus, setLogoutStatus] = useState<'pending' | 'unconfirmed' | null>(null)
  const [reauthenticate, setReauthenticate] = useState(false)
  useLayoutEffect(() => () => {
    if (activeSession.current instanceof LearnerSession) activeSession.current.close()
    activeSession.current = null
  }, [])
  const pendingPracticeReviews = useRef(new Map<string, Promise<void>>())
  const persistLocalRecords = !preview && learningProgressEnabled && !submissionMode && !experimentMode
  const persistProgress = studyMode || persistLocalRecords

  useLayoutEffect(() => {
    // Reset the scroll before the newly mounted screen can be seen or clicked.
    const viewport = document.scrollingElement ?? document.documentElement
    viewport.scrollTop = 0
  }, [phase, progress.currentNodeId])

  const quizScores = quizAttemptHistory
    .map(attempt => Math.round((attempt.score / attempt.maxScore) * 100))
  const prerequisiteProgress = {
    completedNodeIds: routeState.progress.completedNodeIds,
    effectiveAssumedNodeIds: routeState.result.effectiveAssumedNodeIds,
  }
  const canStartLearning = (nodeId: string) => submissionMode
    ? canStartSubmissionNode(nodeId, prerequisiteProgress)
    : learningNodes.some(node => node.id === nodeId) && getUnmetPrerequisites(nodeId, prerequisiteProgress).length === 0

  const clearResearchAccess = useCallback(() => {
    setReturnPracticeId(null)
    setResearchActive(false)
    setMetricsScope(undefined)
    activitySession.current = { id: '', lastInteraction: 0 }
    setFeedback('')
    setEvaluationSurvey(null)
    setSurveyDraftAnswers({})
    surveyEvents.current = null
    setCompletionResearchSave(null)
    setRecommendationDisplayId(null)
    setListRecommendationQuestion(false)
    pendingVisit.current = null
    surveyVisit.current = null
    surveyStageTracking.current = false
    setSurveyError('')
  }, [])

  const resumeScope = (userId: string, personalContinuation = evaluationSurvey !== null) => ({
    userId, catalogVersion: routeState.result.catalogVersion, personalContinuation,
  })

  const rememberLearningStage = (nodeId: string, stage: LearningResumeStage) => {
    if (submissionMode || !userData?.userId || routeState.progress.completedNodeIds.includes(nodeId)) return
    writeLearningCheckpoint(resumeScope(userData.userId), { nodeId, stage })
    setResumeCheckpoint({ nodeId, stage, currentSession: true })
  }

  const clearResumeCheckpoint = (nodeId?: string) => {
    if (!submissionMode && userData?.userId) removeLearningCheckpoint(resumeScope(userData.userId), nodeId)
    setResumeCheckpoint(previous => nodeId && previous?.nodeId !== nodeId ? previous : null)
  }

  const resolveDiagnosis = async (accessToken: LearnerAccess, userId: string) => {
    setDiagnosisError(null)
    setPhase('diagnosis-loading')

    try {
      let studyProgress: Awaited<ReturnType<typeof loadExperimentProgress>> | null = null
      let survey: ExperimentSurvey | null = null
      let studyUnavailable = false
      if (studyMode) {
        try {
          if (experimentSurveyEnabled) survey = await loadExperimentSurvey(accessToken)
          studyProgress = await loadExperimentProgress(accessToken)
        } catch (error) {
          if (error instanceof ExperimentAccessError && error.status === 401) throw error
          studyUnavailable = !isResearchAccessDenied(error)
          survey = null
        }
      }
      const [personal, ownCompleted, records, reflections] = await Promise.all([
        experimentCurriculum ? getDiagnosis(accessToken, true) : getDiagnosis(accessToken),
        persistProgress ? loadCompletedNodes(accessToken) : Promise.resolve([]),
        persistLocalRecords ? loadLearningRecords(accessToken) : Promise.resolve(null),
        persistProgress ? loadMetacognition(accessToken) : Promise.resolve([]),
      ])
      if (activeSession.current !== accessToken) return

      const personalAnswers = personal.status === 'complete'
        && isDiagnosisForCurriculum(personal.diagnosis.answers, experimentCurriculum)
        ? personal.diagnosis.answers : null
      // Before accepting answers, check whether a fixed research copy already exists.
      if (experimentCurriculum && experimentSurveyEnabled && studyUnavailable
        && (fixedDiagnosis ? !personalAnswers : personal.status === 'incomplete' && personal.reason === 'missing')) {
        throw new Error('研究への参加状況を確認できませんでした。初回診断の前にもう一度確認してください。')
      }

      const scope = experimentCurriculum && experimentSurveyEnabled ? studyProgress?.metricsScope : undefined
      const studyAnswers = studyProgress?.diagnosis
        && isDiagnosisForCurriculum(studyProgress.diagnosis, experimentCurriculum)
        ? studyProgress.diagnosis : null
      // A build without the survey UI never loads the ticket itself.
      let surveyIssued = survey !== null || studyProgress?.surveyIssued === true
      const requireInitial = scope && studyProgress?.needsInitialAssessment && !(fixedDiagnosis && surveyIssued)
      const ownDiagnosis = requireInitial ? null : personalAnswers
      const studyDiagnosis = requireInitial ? null : studyAnswers
      const differentAnswers = personalAnswers && (
        studyAnswers?.programming_experience !== personalAnswers.programming_experience ||
        studyAnswers?.rule_confidence !== personalAnswers.rule_confidence ||
        studyAnswers?.knowledge_concept !== personalAnswers.knowledge_concept
      )
      if (fixedDiagnosis && !surveyIssued && studyAnswers && differentAnswers) {
        setDiagnosisError({
          message: '保存済みの初回診断と研究用の記録が一致しません。研究担当者にご連絡ください。',
          canRetry: false,
        })
        setPhase('diagnosis-error')
        return
      }
      if (studyProgress && ownDiagnosis && !surveyIssued && differentAnswers) {
        try {
          await saveExperimentDiagnosis(ownDiagnosis, accessToken)
        } catch (error) {
          if (error instanceof ExperimentAccessError && error.status === 401) throw error
          if (error instanceof ExperimentLearningEndedError) {
            // Another session finished learning after the progress read.
            surveyIssued = true
          } else if (fixedDiagnosis && !isResearchAccessDenied(error)) {
            throw error
          } else {
            studyUnavailable = !isResearchAccessDenied(error)
            studyProgress = null
          }
        }
        if (activeSession.current !== accessToken) return
      }

      // A partial save in the ten-chapter edition can only be retried with the same answers.
      const diagnosis = ownDiagnosis ?? (personal.status === 'incomplete' && personal.reason === 'missing' && studyProgress
        ? studyDiagnosis : null)
      if (fixedDiagnosis && !diagnosis) {
        if (personalAnswers) setPendingDiagnosis({ answers: personalAnswers, target: 'research' })
        else if (studyAnswers) setPendingDiagnosis({ answers: studyAnswers, target: requireInitial ? 'both' : 'personal' })
      }
      setNeedsNewDiagnosis(experimentCurriculum && !diagnosis
        && (personal.status === 'complete' || personal.reason === 'incompatible' || Boolean(studyProgress?.diagnosis)))
      const activeNodeIds = new Set(learningNodes.map(node => node.id))
      const completed = [...new Set([...ownCompleted, ...(studyProgress?.completedNodeIds ?? [])])]
        .filter(id => activeNodeIds.has(id))
      if (!submissionMode) {
        const scope = resumeScope(userId, survey !== null)
        if (survey) removeLearningCheckpoint(resumeScope(userId, false))
        const checkpoint = readLearningCheckpoint(scope)
        if (checkpoint && activeNodeIds.has(checkpoint.nodeId) && !completed.includes(checkpoint.nodeId)
          && !(isIntroWithoutPractice(checkpoint.nodeId) && checkpoint.stage === 'practice')) {
          setResumeCheckpoint({ ...checkpoint, currentSession: false })
        } else if (checkpoint) {
          removeLearningCheckpoint(scope, checkpoint.nodeId)
        }
      }
      const researchOpen = studyProgress !== null && !surveyIssued
      setResearchActive(researchOpen)
      setListRecommendationQuestion(ten && researchOpen && studyProgress.listRecommendationQuestion === true)
      setMetricsScope(researchOpen ? scope : undefined)
      setSurveyError(studyUnavailable
        ? '研究用の記録を確認できませんでした。学習は続けられます。再ログインすると研究への参加状況を再確認できます。'
        : '')
      setEvaluationSurvey(survey)
      surveyStageTracking.current = studyProgress?.surveyStageTracking === true
      surveyEvents.current = researchOpen && experimentSurveyEnabled
        ? new SurveyEventQueue(accessToken)
        : null
      setMetacognition(reflections.filter(record => activeNodeIds.has(record.nodeId)))
      setProgress(previous => ({ ...previous, completedNodeIds: completed, ...records }))
      const restored = completed.reduce(completeRouteNode, createInitialRouteRuntimeState(activeCurriculum))
      previousIntroFailure.current = ten && studyProgress?.introQuizFailed === true
      const nextRoute = diagnosis ? applyDiagnosis(restored, diagnosis, previousIntroFailure.current) : restored
      setRouteState(nextRoute)
      if (diagnosis) {
        setSavedDiagnosisAnswers(diagnosis)
        setDashboardNotice('diagnosis-restored')
      }
      setPhase(survey && (fixedDiagnosis || completedRequiredUnits(nextRoute)) ? 'post-learning-survey' : diagnosis ? 'dashboard' : 'survey')
    } catch (error: unknown) {
      if (activeSession.current !== accessToken) return
      setDiagnosisError({
        message: error instanceof Error ? error.message : '診断状態の取得に失敗しました',
        canRetry: !(error instanceof ExperimentAccessError) && !(error instanceof Error && error.name === 'DiagnosisFixedError'),
      })
      setPhase('diagnosis-error')
    }
  }

  const handleSigninSuccess = async (email: string, displayName: string, token: string, userId: string) => {
    const accessToken = submissionMode ? token : LearnerSession.start(token, userId, setReauthenticate)
    activeSession.current = accessToken
    setUserData({ email, displayName, userId, accessToken })
    await resolveDiagnosis(accessToken, userId)
  }

  const saveCurrentDiagnosis = async (answers: DiagnosisAnswers, accessToken: LearnerAccess) => {
    const submitted = pendingDiagnosis?.answers ?? answers
    const saved = pendingDiagnosis?.target === 'research' ? submitted : (await saveDiagnosis(submitted, accessToken)).answers
    if (activeSession.current !== accessToken) throw new Error('ログインし直してください。')
    if (researchActive && !evaluationSurvey && pendingDiagnosis?.target !== 'personal') {
      if (fixedDiagnosis) setPendingDiagnosis({ answers: saved, target: 'research' })
      try {
        await saveExperimentDiagnosis(saved, accessToken, metricsScope)
      } catch (error) {
        if (error instanceof ExperimentAccessError && error.status === 401) throw error
        if (error instanceof Error && error.name === 'DiagnosisFixedError') throw error
        if (activeSession.current === accessToken) {
          const unavailable = !isResearchAccessDenied(error) && !(error instanceof ExperimentLearningEndedError)
          if (unavailable && fixedDiagnosis) {
            throw new Error('研究用の初回診断の保存を確認できませんでした。保存済みの回答を再送してください。')
          }
          if (unavailable && metricsScope && !savedDiagnosisAnswers) {
            throw new Error('研究用の初回診断の保存を確認できませんでした。回答はそのままでもう一度保存してください。')
          }
          clearResearchAccess()
          if (unavailable) {
            setSurveyError('診断回答は保存しました。研究用の診断を更新できなかったため、再ログインすると参加状況を確認できます。')
          }
        }
      }
    }
    if (activeSession.current !== accessToken) throw new Error('ログインし直してください。')
    return saved
  }

  const handleSurveyComplete = (answers: DiagnosisAnswers) => {
    setPendingDiagnosis(null)
    setNeedsNewDiagnosis(false)
    setSavedDiagnosisAnswers(answers)
    setRouteState(prev => applyDiagnosis(prev, pickRouteDiagnosisAnswers(answers), previousIntroFailure.current))
    setDashboardNotice('diagnosis-saved')
    setPhase('dashboard')
  }

  const openLearningUnit = (nodeId: string, stage: LearningResumeStage = 'learning') => {
    const node = learningNodes.find(item => item.id === nodeId)
    if (!node) return
    if (!canStartLearning(node.id)) return

    setProgress(prev => ({
      ...prev,
      currentNodeId: node.id,
      currentNodeName: node.title,
    }))
    setRouteState(prev => startRouteNode(prev, node.id))
    setDashboardNotice(null)
    rememberLearningStage(node.id, stage)
    setPhase(stage)
  }

  const reportSurveyLogError = useCallback((error: unknown, session: LearnerAccess | null) => {
    if (activeSession.current !== session) return
    if (isResearchAccessDenied(error)) clearResearchAccess()
    else setSurveyError(error instanceof Error ? error.message : '学習体験を保存できませんでした。')
  }, [clearResearchAccess])

  useLayoutEffect(() => {
    if (!evaluateExperience || !surveyStageTracking.current
      || (phase !== 'quiz' && phase !== 'practice' && phase !== 'reflection')) return
    const visit = surveyVisit.current
    const queue = surveyEvents.current
    const session = activeSession.current
    if (!visit || !queue || !session || visit.nodeId !== progress.currentNodeId || visit.stages.has(phase)) return

    // The queue retains this event on failure. Re-entering the same screen must not enqueue a duplicate.
    visit.stages.add(phase)
    void queue.enqueue({ kind: 'stage', id: visit.id, data: { stage: phase } })
      .catch(error => reportSurveyLogError(error, session))
  }, [evaluateExperience, phase, progress.currentNodeId, reportSurveyLogError])

  const recordMetric = useCallback((data: LearningMetric, visitId = surveyVisit.current?.id) => {
    const session = activeSession.current
    const queue = surveyEvents.current
    if (!metricsScope || !evaluateExperience || !session || !queue || (data.type !== 'timer' && !visitId)) return
    void queue.enqueue({
      kind: 'metric', scope: metricsScope, id: crypto.randomUUID(),
      visitId: data.type === 'timer' ? null : visitId ?? null, data,
    }).catch(error => reportSurveyLogError(error, session))
  }, [metricsScope, evaluateExperience, reportSurveyLogError])

  const recordTimer = useCallback((action: TimerAction) => {
    recordMetric({ type: 'timer', values: { action } })
  }, [recordMetric])

  useLayoutEffect(() => {
    if (reauthenticate || !metricsScope || !evaluateExperience || !['learning', 'quiz', 'practice'].includes(phase)) return
    const visit = surveyVisit.current
    if (visit?.nodeId !== progress.currentNodeId) return
    return trackLearningActivity(activitySession.current, data => recordMetric(data, visit.id))
  }, [reauthenticate, metricsScope, evaluateExperience, phase, progress.currentNodeId, recordMetric])

  const recordRecommendationDisplay = useCallback((display: RecommendationDisplay) => {
    const queue = surveyEvents.current
    const session = activeSession.current
    const id = display.candidates.length > 0 ? crypto.randomUUID() : null
    setRecommendationDisplayId(id)
    if (!queue || !id) return
    void queue.enqueue({ kind: 'display', id, data: display })
      .catch(error => reportSurveyLogError(error, session))
  }, [reportSurveyLogError])

  const recordErrorDisplay = useCallback(({ id, ...data }: PracticeErrorDisplay) => {
    const visitId = surveyVisit.current?.id
    const session = activeSession.current
    if (!visitId) return
    void surveyEvents.current?.enqueue({ kind: 'error', id, data: { ...data, visit_id: visitId } })
      .catch(error => reportSurveyLogError(error, session))
  }, [reportSurveyLogError])

  const withSurveyEvents = async (
    action: SurveyOperation,
    operation: (session: LearnerAccess) => Promise<void>,
    onFailure?: () => void,
  ) => {
    const session = activeSession.current
    if (!session || surveyTransition.current) return
    surveyTransition.current = true
    setSurveyOperation(action)
    setSurveyError('')
    setLogoutSaveFailed(false)
    try {
      await surveyEvents.current?.flush()
      if (activeSession.current === session) await operation(session)
    } catch (error) {
      if (activeSession.current !== session) return
      reportSurveyLogError(error, session)
      if (isResearchAccessDenied(error)) {
        if (action.kind === 'start') openLearningUnit(action.nodeId)
        if (action.kind === 'logout') handleReturnToLogin()
      } else onFailure?.()
    } finally {
      surveyTransition.current = false
      setSurveyOperation(null)
    }
  }

  const handleStartLearning = (nodeId: string, source: LearningEntry | ListRecommendationAnswer = 'list', errorReview = false, section?: string) => {
    const entry = typeof source === 'string' ? source : 'list'
    const listAnswer = typeof source === 'object' ? source : undefined
    const samePractice = errorReview && phase === 'practice' && nodeId === progress.currentNodeId
    const enterLesson = () => {
      setStartSection(section ?? (ten && entry === 'recommendation' ? tenReviewSection(nodeId, routeState) : undefined))
      setReturnPracticeId(samePractice ? nodeId : null)
      openLearningUnit(nodeId)
    }
    if (!evaluateExperience) {
      enterLesson()
      return
    }
    if (!isLearningNodeId(nodeId) || !canStartLearning(nodeId)) return
    const displayId = entry === 'recommendation' ? recommendationDisplayId : undefined
    if (displayId === null) return
    void withSurveyEvents({ kind: 'start', nodeId, entry }, async session => {
      const materialVersion = isTenNodeId(nodeId) ? tenMaterialVersion(nodeId) : resolveLearningMaterialWithVersion(nodeId)?.version
      const questionSetVersion = resolveQuizByNodeId(nodeId)?.questionSetVersion
      const key = JSON.stringify([nodeId, source, displayId, materialVersion, questionSetVersion])
      const visit = pendingVisit.current?.key === key ? pendingVisit.current : { key, id: crypto.randomUUID() }
      pendingVisit.current = visit
      await logSurveyEvent(session, { kind: 'start', id: visit.id, data: {
        node_id: nodeId, entry, display_id: displayId, ...listAnswer,
        material_version: materialVersion, question_set_version: questionSetVersion,
      } })
      if (activeSession.current !== session) return
      pendingVisit.current = null
      surveyVisit.current = { id: visit.id, nodeId, stages: new Set() }
      enterLesson()
    })
  }

  const handleFinishLearning = () => {
    void withSurveyEvents({ kind: 'finish' }, async session => {
      const survey = await finishExperimentLearning(session)
      if (activeSession.current !== session) return
      surveyVisit.current = null
      clearResumeCheckpoint()
      setEvaluationSurvey(survey)
      setPhase('post-learning-survey')
    })
  }

  const advanceLearningStage = (stage: LearningResumeStage) => {
    rememberLearningStage(progress.currentNodeId, stage)
    setPhase(stage)
  }

  const handleLearningComplete = () => {
    setReturnPracticeId(null)
    advanceLearningStage('quiz')
  }

  const reviewedQuiz = phase === 'learning' && returnPracticeId === progress.currentNodeId
    ? resolveQuizByNodeId(returnPracticeId) : null
  const returnToPractice = reviewedQuiz && getQuizAttemptState(quizAttemptHistory, reviewedQuiz).latestAttempt?.passed
    ? () => {
      // Stay in the support visit. Do not replay the quiz or create a third visit.
      setReturnPracticeId(null)
      advanceLearningStage('practice')
    } : undefined

  const handleQuizComplete = () => advanceLearningStage(
    isIntroWithoutPractice(progress.currentNodeId) ? 'reflection' : 'practice',
  )

  const handleQuizAttemptFinalized = (attempt: QuizAttemptResult) => {
    if (attempt.nodeId === TEN_NODE_IDS[0]) previousIntroFailure.current = !attempt.passed
    recordMetric({ type: 'quiz', values: {
      score: attempt.score, max_score: attempt.maxScore, pass_score: attempt.passScore, passed: attempt.passed,
    } })
    if (!attempt.passed) rememberLearningStage(progress.currentNodeId, 'quiz')
    setQuizAttemptHistory(prev => prev.some(item => item.attemptId === attempt.attemptId)
      ? prev
      : [...prev, attempt])
    setRouteState(prev => recordQuizAttempt(prev, attempt))
  }

  const handlePracticeComplete = () => {
    if (submissionMode) {
      completeCurrentUnit()
      setPhase('dashboard')
      return
    }
    advanceLearningStage('reflection')
  }

  const handleErrorCheck = (errorId: string, check: SubmissionNestingCheck) => {
    const checkedAt = new Date().toISOString()
    setRouteState(prev => recordPracticeErrorCheck(prev, errorId, check, checkedAt))
  }

  const completeCurrentUnit = (
    reflectionData?: LearningReflection,
    selection?: readonly string[],
    freshConceptIds?: readonly string[],
  ) => {
    setProgress(prev => ({
      ...prev,
      completedNodeIds: prev.completedNodeIds.includes(prev.currentNodeId)
        ? prev.completedNodeIds
        : [...prev.completedNodeIds, prev.currentNodeId],
      reflections: reflectionData
        ? [...prev.reflections.filter(record => record.nodeId !== reflectionData.nodeId), reflectionData]
        : prev.reflections,
    }))
    const submittedAt = new Date().toISOString()
    setRouteState(prev => {
      const nodeId = progress.currentNodeId
      const updated = recordRouteReflection(completeRouteNode(prev, nodeId), nodeId, selection, submittedAt)
      return freshConceptIds === undefined ? updated : recordConceptReflection(updated, nodeId, freshConceptIds, submittedAt)
    })
    clearResumeCheckpoint(progress.currentNodeId)
    setDashboardNotice('unit-completed')
  }

  const confirmCurrentUnit = async (
    answers: ReflectionAnswers,
    selection?: readonly string[],
    reflection?: MetacognitionAnswers,
    freshConceptIds?: readonly string[],
  ) => {
    const nodeId = progress.currentNodeId
    if (!isLearningNodeId(nodeId)) throw new Error('この単元の学習記録を保存できませんでした。')
    setCompletionResearchSave(null)
    let saved: MetacognitionRecord | null = null
    if (persistProgress) {
      const accessToken = userData?.accessToken
      if (!accessToken) throw new Error('学習記録を保存できませんでした。ログインし直してください。')
      if (reflection) {
        saved = await completeUnitWithMetacognition(accessToken, nodeId, reflectionVersion, reflection)
      }
      if (!reflection || (persistLocalRecords && !experimentCurriculum && hasReflection(answers))) {
        await completeUnitWithReflection(accessToken, nodeId, answers)
      }
      if (activeSession.current !== accessToken) return
      if (researchActive && !evaluationSurvey) {
        const visit = surveyVisit.current
        const queue = surveyEvents.current
        try {
          if (evaluateExperience) {
            if (visit?.nodeId === nodeId && queue) {
              if (metricsScope && getReflectionOptions(nodeId,
                routeState.progress.completedNodeIds, routeState.progress.assumedNodeIds).length) {
                recordMetric({ type: 'preference', values: selection === undefined
                  ? { action: 'keep' } : selection.length ? { action: 'select', target: selection[0] } : { action: 'clear' } })
              }
              surveyVisit.current = null
              await queue.enqueue({ kind: 'complete', id: visit.id, data: {} })
            }
          } else {
            await completeExperimentUnit(accessToken, nodeId)
          }
        } catch (error) {
          if (activeSession.current === accessToken) {
            if (isResearchAccessDenied(error)) clearResearchAccess()
            else if (evaluateExperience && visit && queue && surveyEvents.current === queue) {
              setCompletionResearchSave({ visitId: visit.id, status: 'pending' })
              setSurveyError(COMPLETION_RESEARCH_SAVE_ERROR)
            } else if (!evaluateExperience) {
              setSurveyError('振り返りは保存しました。研究用の完了記録を送信できませんでした。')
            }
          }
        }
      }
      if (activeSession.current !== accessToken) return
    } else if (reflection && (reflection.conceptIds.length > 0 || reflection.note)) {
      saved = { ...reflection, nodeId, version: reflectionVersion, updatedAt: new Date().toISOString() }
    }
    if (saved) {
      const record = saved
      setMetacognition(previous => [...previous.filter(item => item.nodeId !== nodeId), record])
    }
    completeCurrentUnit(!experimentMode && !experimentCurriculum && hasReflection(answers)
      ? { ...answers, nodeId, updatedAt: new Date().toISOString() }
      : undefined, selection, freshConceptIds)
  }

  const retryCompletionResearchSave = async () => {
    const session = activeSession.current
    const queue = surveyEvents.current
    const save = completionResearchSave
    if (!session || !queue || save?.status !== 'pending' || completionResearchRetry.current === queue) return

    completionResearchRetry.current = queue
    const setStatus = (status: ResearchSaveStatus) => {
      setCompletionResearchSave(current => current?.visitId === save.visitId ? { ...current, status } : current)
    }
    setStatus('retrying')
    try {
      // The queue retains the original completion and its visit ID after a failed request.
      await queue.flush()
      if (activeSession.current === session && surveyEvents.current === queue) {
        setStatus('saved')
        setSurveyError(current => current === COMPLETION_RESEARCH_SAVE_ERROR ? '' : current)
      }
    } catch (error) {
      if (activeSession.current === session && surveyEvents.current === queue) {
        if (isResearchAccessDenied(error)) clearResearchAccess()
        else setStatus('pending')
      }
    } finally {
      if (completionResearchRetry.current === queue) completionResearchRetry.current = null
    }
  }

  const recordPracticeReview = async (errorIds: readonly PracticeErrorId[]) => {
    const nodeId = progress.currentNodeId
    const session = userData?.accessToken
    if (!isLearningNodeId(nodeId)) return
    if (persistLocalRecords) {
      if (!session || !userData) throw new Error('ログインし直してください。')

      // 学習一覧を経由して課題を開き直しても、同じ本人・単元の保存順を保つ。
      const key = `${userData.userId}:${nodeId}`
      const previousSave = pendingPracticeReviews.current.get(key) ?? Promise.resolve()
      const pendingSave = previousSave.catch(() => undefined).then(() => {
        if (activeSession.current !== session) throw new Error('ログインし直してください。')
        return savePracticeReview(session, nodeId, errorIds)
      })
      pendingPracticeReviews.current.set(key, pendingSave)
      try {
        await pendingSave
      } finally {
        if (pendingPracticeReviews.current.get(key) === pendingSave) {
          pendingPracticeReviews.current.delete(key)
        }
      }
    }
    if (activeSession.current === session) {
      setProgress(previous => ({
        ...previous,
        practiceReviews: [...previous.practiceReviews.filter(record => record.nodeId !== nodeId), { nodeId, errorIds }],
      }))
    }
  }

  const handleReturnToLogin = () => {
    const session = activeSession.current
    if (!session) return
    // Lock the screen and discard local state even if Auth is unreachable.
    activeSession.current = null
    setLogoutStatus('pending')
    void endLearnerAccess(session).then(confirmed => {
      setLogoutStatus(confirmed ? null : 'unconfirmed')
    })
    setReauthenticate(false)
    clearResearchAccess()
    setMetacognition([])
    setLogoutSaveFailed(false)
    setUserData(null)
    setResumeCheckpoint(null)
    setRouteState(createInitialRouteRuntimeState(activeCurriculum))
    setQuizAttemptHistory([])
    setReturnPracticeId(null)
    practiceDrafts.current = {}
    previousIntroFailure.current = false
    setReview(null)
    setStartSection(undefined)
    setDiagnosisError(null)
    setDashboardNotice(null)
    setSavedDiagnosisAnswers(null)
    setPendingDiagnosis(null)
    setProgress(createInitialProgress(learningNodes))
    setPhase('auth')
  }

  const handleDashboard = () => {
    setReview(null)
    setStartSection(undefined)
    setReturnPracticeId(null)
    setPhase(savedDiagnosisAnswers ? 'dashboard' : 'survey')
  }

  const handleReturnToLearning = () => advanceLearningStage('learning')

  const handleViewReflections = () => {
    setPhase('reflections')
  }

  const handleTakeSurvey = () => {
    setPhase('survey')
  }

  const resumeNode = resumeCheckpoint && !routeState.progress.completedNodeIds.includes(resumeCheckpoint.nodeId)
    ? learningNodes.find(node => node.id === resumeCheckpoint.nodeId)
    : undefined
  const canResumeCurrentStage = resumeCheckpoint?.currentSession && progress.currentNodeId === resumeNode?.id
  const resumeMissing = resumeNode ? getUnmetPrerequisites(resumeNode.id, prerequisiteProgress)
    .map(id => learningNodes.find(node => node.id === id)?.title ?? id) : []

  const handleResumeLearning = () => {
    if (!resumeNode || !resumeCheckpoint || !canStartLearning(resumeNode.id) || surveyTransition.current) return
    if (canResumeCurrentStage) openLearningUnit(resumeNode.id, resumeCheckpoint.stage)
    else handleStartLearning(resumeNode.id)
  }

  const chapter = ten && isTenNodeId(progress.currentNodeId)
    ? chapters[TEN_NODE_IDS.indexOf(progress.currentNodeId)] : undefined
  const reviewSection = (section: string, number: number) => {
    const target = TEN_NODE_IDS[number - 1]
    if (!target || !canStartLearning(target) || surveyTransition.current || reauthenticate) return
    setReview({ section, number })
  }

  // レンダリング
  let page: ReactNode
  switch (phase) {
    case 'auth': {
      if (logoutStatus === 'pending') {
        return <div className="min-h-screen flex items-center justify-center" role="status">ログアウトしています…</div>
      }
      const participantSignup = experimentMode && experimentSignupEnabled && !submissionMode
      return <Auth
        onSigninSuccess={handleSigninSuccess}
        logoutUnconfirmed={logoutStatus === 'unconfirmed'}
        allowSignup={!experimentMode || participantSignup}
        participantSignup={participantSignup}
      />
    }

    case 'diagnosis-loading':
      page = (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="space-y-2 text-center" role="status" aria-live="polite">
            <p className="text-lg font-medium">保存済み診断を確認しています...</p>
            <p className="text-sm text-muted-foreground">確認後、学習一覧へ進みます。</p>
          </div>
        </div>
      )
      break

    case 'diagnosis-error':
      page = (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="max-w-md w-full space-y-4">
            <Alert variant="destructive" role="alert" aria-live="assertive">
              <AlertDescription>{diagnosisError?.message}</AlertDescription>
            </Alert>
            {diagnosisError?.canRetry && (
              <Button
                className="w-full"
                onClick={() => {
                  if (userData?.accessToken) void resolveDiagnosis(userData.accessToken, userData.userId)
                }}
              >
                もう一度確認する
              </Button>
            )}
            <Button className="w-full" variant="outline" onClick={handleReturnToLogin}>
              ログイン画面へ戻る
            </Button>
          </div>
        </div>
      )
      break

    case 'survey':
      page = (
        <SignupSurvey
          preview={preview}
          experimentCurriculum={experimentCurriculum}
          needsNewDiagnosis={needsNewDiagnosis}
          newConsentPeriod={Boolean(metricsScope && !savedDiagnosisAnswers && pendingDiagnosis?.target !== 'personal')}
          onComplete={handleSurveyComplete}
          userName={userData?.displayName || 'ユーザー'}
          accessToken={userData?.accessToken || ''}
          saveAnswers={preview ? async answers => answers : studyMode ? saveCurrentDiagnosis : undefined}
          fixedDiagnosis={fixedDiagnosis}
          initialAnswers={pendingDiagnosis?.answers ?? savedDiagnosisAnswers ?? undefined}
          onCancel={!fixedDiagnosis && savedDiagnosisAnswers ? handleDashboard : undefined}
          onReturnToLogin={experimentMode && !savedDiagnosisAnswers ? handleReturnToLogin : undefined}
        />
      )
      break
      
    case 'dashboard':
      page = (
        <Dashboard
          preview={preview}
          onStartLearning={handleStartLearning}
          resumePanel={resumeNode && resumeCheckpoint && (
            <LearningResumePanel
              title={resumeNode.title}
              stage={resumeCheckpoint.stage}
              restartFromMaterial={!canResumeCurrentStage}
              missingPrerequisites={resumeMissing}
              disabled={surveyOperation !== null}
              onResume={handleResumeLearning}
            />
          )}
          onRecommendationStart={evaluateExperience || ten ? nodeId => handleStartLearning(nodeId, 'recommendation') : undefined}
          onRecommendationDisplay={evaluateExperience ? recordRecommendationDisplay : undefined}
          listRecommendationQuestion={evaluateExperience && listRecommendationQuestion && recommendationDisplayId ? {
            displayId: recommendationDisplayId,
            onAnswer: (nodeId, answer) => handleStartLearning(nodeId, {
              list_display_id: recommendationDisplayId, recommendation_influence: answer,
            }),
          } : undefined}
          onFinishLearning={surveyReady && evaluateExperience ? handleFinishLearning : undefined}
          surveySubmitted={evaluationSurvey?.answers != null}
          onViewSurvey={surveyReady && evaluationSurvey ? () => setPhase('post-learning-survey') : undefined}
          surveyBusy={surveyOperation !== null}
          startingRecommendationNodeId={surveyOperation?.kind === 'start' && surveyOperation.entry === 'recommendation'
            ? surveyOperation.nodeId
            : undefined}
          surveyError={surveyError}
          onViewReflections={handleViewReflections}
          onTakeSurvey={fixedDiagnosis ? undefined : handleTakeSurvey}
          onReturnToLogin={preview ? () => window.location.reload() : evaluateExperience ? () => {
            void withSurveyEvents({ kind: 'logout' }, async () => handleReturnToLogin(), () => setLogoutSaveFailed(true))
          } : handleReturnToLogin}
          onReturnWithoutSaving={logoutSaveFailed ? handleReturnToLogin : undefined}
          userData={userData}
          nodes={learningNodes}
          progress={{
            ...progress,
            quizScores,
            totalNodes: submissionMode ? SUBMISSION_NODE_IDS.length : progress.totalNodes,
            completedNodeIds: routeState.progress.completedNodeIds,
            assumedNodeIds: routeState.progress.assumedNodeIds,
            inProgressNodeId: routeState.progress.inProgressNodeId,
          }}
          routeResult={routeState.result}
          notice={dashboardNotice}
          submissionMode={submissionMode}
          persistentProgress={persistProgress}
        />
      )
      break
      
    case 'learning':
      page = chapter ? (
        <TenLesson key={progress.currentNodeId} number={chapter.number} section={startSection}
          onComplete={handleLearningComplete} onDashboard={handleDashboard}
          canStartLearning={canStartLearning} onReview={reviewSection}
          onReturnToPractice={returnToPractice} />
      ) : (
        <LearningModule
          key={progress.currentNodeId}
          onComplete={handleLearningComplete}
          onReturnToPractice={returnToPractice}
          onDashboard={handleDashboard}
          currentNodeId={progress.currentNodeId}
          currentNodeName={progress.currentNodeName}
          includeReflection={!submissionMode}
        />
      )
      break
      
    case 'quiz':
      page = (
        <Quiz
          nodeId={progress.currentNodeId}
          nodeName={progress.currentNodeName}
          onComplete={handleQuizComplete}
          onAttemptFinalized={handleQuizAttemptFinalized}
          attemptHistory={quizAttemptHistory}
          includeReflection={!submissionMode}
          onDashboard={handleDashboard}
          onReturnToLearning={handleReturnToLearning}
        />
      )
      break
      
    case 'practice': {
      const experimentChallenge = experimentCurriculum ? getExperimentPracticeChallenge(progress.currentNodeId) : undefined
      const localPractice = chapter && isLocalPractice(progress.currentNodeId)
      page = chapter ? (
        <TenPractice key={progress.currentNodeId} number={chapter.number}
          onPracticeCheck={localPractice ? undefined : checks => recordMetric({ type: 'practice',
            values: Object.fromEntries(checks.map(check => [check.errorId, check.status])),
          })}
          onHint={localPractice ? undefined : () => recordMetric({ type: 'hint', values: {} })}
          draftCode={practiceDrafts.current[progress.currentNodeId]}
          navigationPending={surveyOperation?.kind === 'start'}
          surveyError={surveyError}
          onDraftChange={code => { practiceDrafts.current[progress.currentNodeId] = code }}
          onComplete={handlePracticeComplete}
          onDashboard={handleDashboard}
          onExample={reviewSection}
          onReview={(section, number) => {
            if (localPractice) reviewSection(section, number)
            else handleStartLearning(TEN_NODE_IDS[number - 1], 'support', true, section)
          }}
          canStartLearning={canStartLearning}
          onErrorCheck={handleErrorCheck}
          onErrorDisplay={evaluateExperience ? recordErrorDisplay : undefined}
        />
      ) : experimentChallenge ? (
        <ExperimentPractice
          key={progress.currentNodeId}
          challenge={experimentChallenge}
          onPracticeCheck={checks => recordMetric({ type: 'practice',
            values: Object.fromEntries(checks.map(check => [check.errorId, check.status])),
          })}
          onHint={() => recordMetric({ type: 'hint', values: {} })}
          draftCode={practiceDrafts.current[progress.currentNodeId]}
          navigationPending={surveyOperation?.kind === 'start' && surveyOperation.entry === 'support'}
          surveyError={surveyError}
          onDraftChange={code => { practiceDrafts.current[progress.currentNodeId] = code }}
          onComplete={handlePracticeComplete}
          onDashboard={handleDashboard}
          onErrorReview={nodeId => handleStartLearning(nodeId, 'support', true)}
          onStartLearning={nodeId => handleStartLearning(nodeId, 'support')}
          canStartLearning={canStartLearning}
          onErrorCheck={handleErrorCheck}
          onErrorDisplay={evaluateExperience ? recordErrorDisplay : undefined}
        />
      ) : (
        <PracticeChallenge
          key={progress.currentNodeId}
          nodeId={progress.currentNodeId}
          onComplete={handlePracticeComplete}
          onDashboard={handleDashboard}
          onStartLearning={nodeId => handleStartLearning(nodeId, 'support')}
          canStartLearning={canStartLearning}
          onErrorDisplay={evaluateExperience ? recordErrorDisplay : undefined}
          surveyError={surveyError}
          draftCode={practiceDrafts.current[progress.currentNodeId]}
          onDraftChange={code => { practiceDrafts.current[progress.currentNodeId] = code }}
          completionLabel={submissionMode ? '実践課題を完了して学習一覧へ' : undefined}
          includeReflection={!submissionMode}
          onErrorCheck={handleErrorCheck}
          onRecordReview={submissionMode ? undefined : recordPracticeReview}
          persistReview={persistLocalRecords}
        />
      )
      break
    }
      
    case 'reflection':
      page = (
        <LearningReflectionForm
          key={progress.currentNodeId}
          onComplete={confirmCurrentUnit}
          researchSaveStatus={completionResearchSave?.status}
          onRetryResearchSave={retryCompletionResearchSave}
          surveyNext={surveyReady && (evaluateExperience || evaluationSurvey?.answers === null)}
          previousRecommendations={activeReflectionTargets(routeState)
            .filter(id => id !== progress.currentNodeId)
            .map(id => learningNodes.find(node => node.id === id)?.title ?? id)}
          recommendationOptions={getReflectionOptions(
            progress.currentNodeId, routeState.progress.completedNodeIds, routeState.progress.assumedNodeIds,
          )}
          persistentProgress={persistProgress}
          showPersonalReflection={!experimentMode && !experimentCurriculum}
          metacognition={isLearningNodeId(progress.currentNodeId) ? {
            nodeId: progress.currentNodeId,
            saved: metacognition.find(record => record.nodeId === progress.currentNodeId),
          } : undefined}
          onDashboard={handleDashboard}
          currentNodeName={progress.currentNodeName}
          prompt={chapter && <TenReflectionPrompt number={chapter.number} onReview={reviewSection}
            canStartLearning={canStartLearning} />}
          learningObjective={chapter ? chapter.goal : isIntroWithoutPractice(progress.currentNodeId)
            ? '一つの画面を見て、HTML・CSS・JavaScriptがそれぞれ担当することを説明できます。'
            : (isExperimentNodeId(progress.currentNodeId)
              ? getExperimentPracticeChallenge(progress.currentNodeId)
              : getPilotPracticeChallenge(progress.currentNodeId)
            )?.learningObjective ?? progress.currentNodeName}
          savedReflection={progress.reflections.find(record => record.nodeId === progress.currentNodeId)}
        />
      )
      break
      
    case 'post-learning-survey':
      if (!evaluationSurvey || !surveyReady) return null
      page = (
        <PostLearningSurvey
          key={evaluationSurvey.id}
          survey={evaluationSurvey}
          draftAnswers={surveyDraftAnswers}
          draftFeedback={feedback}
          onFeedbackChange={setFeedback}
          onDraftChange={setSurveyDraftAnswers}
          onLogout={handleReturnToLogin}
          onDashboard={handleDashboard}
          onSubmit={async (answers, comment) => {
            const token = activeSession.current
            if (!token) throw new Error('ログインし直してください。')
            try {
              const saved = await submitExperimentSurvey(token, evaluationSurvey.id, answers, comment)
              if (activeSession.current === token) {
                setEvaluationSurvey(saved)
                setFeedback('')
                setSurveyDraftAnswers({})
              }
            } catch (error) {
              if (!isResearchAccessDenied(error)) throw error
              if (activeSession.current === token) {
                clearResearchAccess()
                handleDashboard()
              }
            }
          }}
        />
      )
      break

    case 'reflections':
      page = (
        <LearningReflections
          nodes={learningNodes}
          onDashboard={handleDashboard}
          reflections={progress.reflections}
          metacognition={metacognition}
          practiceReviews={progress.practiceReviews}
          onStartLearning={handleStartLearning}
          canStartLearning={canStartLearning}
        />
      )
      break
      
    default:
      return <div>エラー: 不明なフェーズです</div>
  }

  if (phase === 'quiz' || phase === 'practice' || phase === 'reflection') {
    page = (
      <LearningReview
        key={phase + progress.currentNodeId}
        nodeId={progress.currentNodeId}
        nodeName={progress.currentNodeName}
        attempts={quizAttemptHistory}
        code={practiceDrafts.current[progress.currentNodeId]}
        locked={reauthenticate || surveyOperation !== null}
      >
        {page}
      </LearningReview>
    )
  }
  if (submissionMode || !userData) return page
  return (
    <BreakTimerProvider key={userData.userId} onUsage={metricsScope && evaluateExperience ? recordTimer : undefined}>
      {page}
      {review && chapter && !reauthenticate && (
        <TenReviewDialog {...review} onClose={() => setReview(null)}
          returnLabel={phase === 'reflection' ? '振り返りに戻る' : phase === 'practice' ? '実践課題に戻る' : '教材に戻る'} />
      )}
      {reauthenticate && userData.accessToken instanceof LearnerSession && (
        <LearnerReauthentication session={userData.accessToken} email={userData.email} onLogout={handleReturnToLogin} />
      )}
    </BreakTimerProvider>
  )
}

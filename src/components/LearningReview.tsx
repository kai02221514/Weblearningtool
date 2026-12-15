import { isTenNodeId, TEN_NODE_IDS } from '../domain/tenCurriculum'
import { TenLesson, TenPracticeSummary } from '../features/expanded/TenLesson'
import type { ReactNode } from 'react'
import { getQuizAttemptState, type QuizAttemptResult } from '../features/quiz/attempts'
import { resolveQuizByNodeId } from '../features/quiz/quizUiModel'
import { getExperimentPracticeChallenge } from '../features/practice/experimentPracticeChallenges'
import { getPilotPracticeChallenge } from '../features/practice/pilotPracticeChallenges'
import { LearningReviewContext } from './LearningFlowProgress'
import { LearningModule } from './LearningModule'
import { QuizAnswers } from './QuizAnswers'
import { PracticeEditSteps, PracticePreviewSteps } from './ExperimentPracticeSteps'

// Keep the live form mounted. A review has no access to progression, grading,
// preview execution or research event callbacks.
export function LearningReview({
  children, nodeId, nodeName, attempts, code, locked,
}: {
  children: ReactNode
  nodeId: string
  nodeName: string
  attempts: readonly QuizAttemptResult[]
  code?: string
  locked: boolean
}) {
  return (
    <LearningReviewContext.Provider value={locked ? null : (step, close, returnLabel) => {
      const chapter = isTenNodeId(nodeId) ? TEN_NODE_IDS.indexOf(nodeId) + 1 : 0
      if (chapter && step === 'learning') return <TenLesson number={chapter}
        reviewReturnLabel={returnLabel} onComplete={close} onDashboard={close} />
      if (chapter && step === 'practice') return <TenPracticeSummary number={chapter} code={code} />
      if (step === 'learning') {
        return <LearningModule currentNodeId={nodeId} currentNodeName={nodeName}
          reviewReturnLabel={returnLabel} onComplete={close} onDashboard={close} />
      }
      if (step === 'quiz') {
        const quiz = resolveQuizByNodeId(nodeId)
        const attempt = quiz && getQuizAttemptState(attempts, quiz).latestAttempt
        if (!quiz || !attempt?.passed) return <p>この単元の採点結果はありません。</p>
        return <>
          <h3>合格時の回答と解説（{attempt.score} / {attempt.maxScore}）</h3>
          <QuizAnswers quiz={quiz} attempt={attempt} />
        </>
      }
      const challenge = getExperimentPracticeChallenge(nodeId) ?? getPilotPracticeChallenge(nodeId)
      if (!challenge) return <p>この単元に実践課題はありません。</p>
      return <>
        <h3>{challenge.learningObjective}</h3>
        {'editSteps' in challenge ? (
          <>
            <p>{challenge.description}</p>
            <PracticeEditSteps challenge={challenge} />
            <h3>プレビューで確かめること</h3>
            <PracticePreviewSteps challenge={challenge} />
          </>
        ) : (
          <ul className="practice-bullets">
            {challenge.requirements.map(item => <li key={item}>{item}</li>)}
          </ul>
        )}
        <h3>完了時のコード</h3>
        <pre tabIndex={0} aria-label="完了時のコード"><code>{code ?? challenge.initialCode}</code></pre>
      </>
    }}>
      {children}
    </LearningReviewContext.Provider>
  )
}

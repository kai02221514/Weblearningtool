import { ArrowRight, BookOpen } from 'lucide-react'
import type { LearningResumeStage } from '../utils/learningResume'
import { Button } from './ui/button'

const stageLabels: Record<LearningResumeStage, string> = {
  learning: '教材',
  quiz: '確認テスト',
  practice: '実践課題',
  reflection: '振り返り',
}

interface LearningResumePanelProps {
  title: string
  stage: LearningResumeStage
  restartFromMaterial: boolean
  missingPrerequisites: readonly string[]
  disabled?: boolean
  onResume: () => void
}

export function LearningResumePanel({
  title, stage, restartFromMaterial, missingPrerequisites, disabled, onResume,
}: LearningResumePanelProps) {
  return (
    <section className="mb-6 rounded-lg border bg-card p-4" aria-labelledby="learning-resume-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 id="learning-resume-heading" className="flex items-center gap-2 font-semibold">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            学習を再開
          </h3>
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">前回の中断位置：{stageLabels[stage]}</p>
        </div>
        {missingPrerequisites.length === 0 && (
          <Button onClick={onResume} disabled={disabled}>
            {restartFromMaterial ? '教材から再開' : '続きから再開'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {missingPrerequisites.length > 0 ? (
        <p className="mt-3 text-sm">
          前提単元を完了すると再開できます。{missingPrerequisites.join('、')}
        </p>
      ) : restartFromMaterial && (
        <p className="mt-3 text-sm text-muted-foreground">
          このブラウザーに記録した中断位置です。前回の入力や合否は引き継がれません。
        </p>
      )}
    </section>
  )
}

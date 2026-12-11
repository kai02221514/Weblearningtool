import { ArrowLeft } from 'lucide-react'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { getMvpLearningNodes } from '../domain/mvpScope'
import {
  GOAL_ATTAINMENT,
  getPracticeErrorMappings,
  SRK_LABELS,
  type LearningReflection,
  type PracticeReview,
} from '../features/learning/learningRecords'

const nodes = getMvpLearningNodes()

interface LearningReflectionsProps {
  onDashboard: () => void
  onStartLearning: (nodeId: string) => void
  canStartLearning: (nodeId: string) => boolean
  reflections: LearningReflection[]
  practiceReviews: PracticeReview[]
}

export function LearningReflections({
  onDashboard,
  onStartLearning,
  canStartLearning,
  reflections,
  practiceReviews,
}: LearningReflectionsProps) {
  const recordedNodes = nodes.filter(node => reflections.some(record => record.nodeId === node.id)
    || practiceReviews.some(record => record.nodeId === node.id))

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <Button onClick={onDashboard} variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" /> 学習一覧へ戻る
        </Button>
        <h1 className="text-2xl">学習記録</h1>
        {recordedNodes.length === 0 && (
          <p>学習記録はまだありません。実践課題のチェック結果や、単元終了時に入力した振り返りをここで確認できます。</p>
        )}
        {recordedNodes.map(node => {
          const reflection = reflections.find(record => record.nodeId === node.id)
          const practice = practiceReviews.find(record => record.nodeId === node.id)
          return (
            <Card key={node.id}>
              <CardHeader><CardTitle>{node.title}</CardTitle></CardHeader>
              <CardContent className="space-y-5">
                {reflection && (
                  <section className="space-y-2">
                    <h2 className="font-medium">振り返り</h2>
                    <p className="text-sm text-muted-foreground">{new Date(reflection.updatedAt).toLocaleDateString('ja-JP')}</p>
                    <dl className="space-y-2">
                      {reflection.goalAttainment && (
                        <div><dt className="font-medium">目標の達成度</dt><dd>{GOAL_ATTAINMENT[reflection.goalAttainment]}</dd></div>
                      )}
                      {reflection.difficulty && (
                        <div><dt className="font-medium">つまずきと原因</dt><dd className="whitespace-pre-wrap break-words">{reflection.difficulty}</dd></div>
                      )}
                      {reflection.nextAction && (
                        <div><dt className="font-medium">次に試すこと・行動計画</dt><dd className="whitespace-pre-wrap break-words">{reflection.nextAction}</dd></div>
                      )}
                    </dl>
                  </section>
                )}
                {practice && (
                  <section className="space-y-2">
                    <h2 className="font-medium">最後に確認したコードチェック</h2>
                    {practice.errorIds.length === 0 ? (
                      <p>記録対象の修正候補は検出されませんでした。</p>
                    ) : (
                      <ul className="space-y-3">
                        {getPracticeErrorMappings(practice.errorIds).map(mapping => (
                          <li key={mapping.id} className="space-y-1">
                            <p>{SRK_LABELS[mapping.srk]} ／ {mapping.label}</p>
                            {mapping.nodeRefs.map(ref => {
                              const target = nodes.find(item => item.id === ref.nodeId)
                              if (!target) return null
                              return canStartLearning(target.id) ? (
                                <Button key={target.id} variant="outline" size="sm" className="mr-2"
                                  onClick={() => onStartLearning(target.id)}>
                                  {target.title} を復習
                                </Button>
                              ) : (
                                <p key={target.id} className="text-sm text-muted-foreground">
                                  関連単元「{target.title}」は前提単元の完了後に開けます。
                                </p>
                              )
                            })}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

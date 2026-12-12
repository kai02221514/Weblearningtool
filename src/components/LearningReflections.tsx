import { ArrowLeft } from 'lucide-react'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { getMvpLearningNodes, type LearningNode } from '../domain/mvpScope'
import {
  GOAL_ATTAINMENT,
  getPracticeErrorMappings,
  SRK_LABELS,
  type LearningReflection,
  type PracticeReview,
} from '../features/learning/learningRecords'
import {
  METACOGNITION_CONCEPTS,
  METACOGNITION_NONE,
  METACOGNITION_NONE_LABEL,
  type MetacognitionRecord,
} from '../features/learning/metacognition'

const defaultNodes = getMvpLearningNodes()

interface LearningReflectionsProps {
  nodes?: readonly LearningNode[]
  onDashboard: () => void
  onStartLearning: (nodeId: string) => void
  canStartLearning: (nodeId: string) => boolean
  reflections: LearningReflection[]
  practiceReviews: PracticeReview[]
  metacognition?: readonly MetacognitionRecord[]
}

export function LearningReflections({
  nodes = defaultNodes,
  onDashboard,
  onStartLearning,
  canStartLearning,
  reflections,
  practiceReviews,
  metacognition = [],
}: LearningReflectionsProps) {
  const recordedNodes = nodes.filter(node => reflections.some(record => record.nodeId === node.id)
    || practiceReviews.some(record => record.nodeId === node.id)
    || metacognition.some(record => record.nodeId === node.id))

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
          const selfAssessment = metacognition.find(record => record.nodeId === node.id)
          return (
            <Card key={node.id}>
              <CardHeader><h2 className="font-medium">{node.title}</h2></CardHeader>
              <CardContent className="space-y-5">
                {selfAssessment && (
                  <section className="space-y-3">
                    <h3 className="font-medium">学習の振り返り</h3>
                    <p className="text-sm text-muted-foreground">
                      {new Date(selfAssessment.updatedAt).toLocaleDateString('ja-JP')}
                    </p>
                    <div className="space-y-1">
                      <h4 className="font-medium">つまずいた概念</h4>
                      {selfAssessment.conceptIds.includes(METACOGNITION_NONE) ? (
                        <p>{METACOGNITION_NONE_LABEL}</p>
                      ) : selfAssessment.conceptIds.length > 0 ? (
                        <ul className="list-disc space-y-1 pl-5">
                          {selfAssessment.conceptIds.map(id => (
                            <li key={id}>{METACOGNITION_CONCEPTS[selfAssessment.nodeId].find(concept => concept.id === id)?.label
                              ?? '以前の版で選択した項目'}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">未回答</p>
                      )}
                    </div>
                    {selfAssessment.note && (
                      <div>
                        <h4 className="font-medium">学習メモ</h4>
                        <p className="whitespace-pre-wrap break-words">{selfAssessment.note}</p>
                      </div>
                    )}
                    {canStartLearning(node.id) && (
                      <Button variant="outline" aria-label={`この単元を復習する（${node.title}）`}
                        onClick={() => onStartLearning(node.id)}>
                        この単元を復習する
                      </Button>
                    )}
                  </section>
                )}
                {reflection && (
                  <section className="space-y-2">
                    <h3 className="font-medium">振り返り</h3>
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
                    <h3 className="font-medium">最後に確認したコードチェック</h3>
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

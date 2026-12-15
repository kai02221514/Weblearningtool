import { ArrowLeft } from 'lucide-react'
import { Button } from './ui/button'
import { getMvpLearningNodes, type LearningNode } from '../domain/mvpScope'
import { isTenNodeId } from '../domain/tenCurriculum'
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
import './learning-records.css'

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

function RecordDate({ value }: { value: string }) {
  return (
    <div className="learning-records-date">
      <span>更新日</span>
      <time dateTime={value}>{new Date(value).toLocaleDateString('ja-JP')}</time>
    </div>
  )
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
  const ten = nodes.some(node => isTenNodeId(node.id))
  const visibleRecords = nodes.map(node => ({
    node,
    reflection: reflections.find(record => record.nodeId === node.id),
    practice: practiceReviews.find(record => record.nodeId === node.id),
    selfAssessment: metacognition.find(record => record.nodeId === node.id),
  })).filter(record => record.reflection || record.practice || record.selfAssessment)

  return (
    <main className="learning-records">
      <div className="learning-records-container">
        <header className="learning-records-page-header">
          <Button onClick={onDashboard} variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" /> 学習一覧へ戻る
          </Button>
          <div>
            <h1>学習記録</h1>
            <p>{ten
              ? '単元ごとに、振り返りで選んだ概念と学習メモを確認できます。'
              : '単元ごとに振り返りと実践課題のチェック結果を確認できます。'}</p>
          </div>
        </header>

        {visibleRecords.length === 0 && (
          <section className="learning-records-empty" aria-labelledby="learning-records-empty-title">
            <h2 id="learning-records-empty-title">学習記録はまだありません</h2>
            <p>{ten
              ? '振り返りでつまずいた概念を選ぶか学習メモを入力すると、単元の完了後にここで見返せます。'
              : '実践課題をチェックしたり、単元の最後に振り返りを入力したりすると、ここから見返せます。'}</p>
          </section>
        )}

        <div className="learning-records-list">
          {visibleRecords.map(({ node, reflection, practice, selfAssessment }) => {
            const titleId = `learning-records-${node.id}-title`
            const mappings = practice ? getPracticeErrorMappings(practice.errorIds, practice.nodeId) : []
            return (
              <article key={node.id} className="learning-records-unit" aria-labelledby={titleId}>
                <header className="learning-records-unit-header">
                  <h2 id={titleId}>{node.title}</h2>
                  {selfAssessment && canStartLearning(node.id) && (
                    <Button variant="outline" size="sm" aria-label={`この単元を復習する（${node.title}）`}
                      onClick={() => onStartLearning(node.id)}>
                      この単元を復習する
                    </Button>
                  )}
                </header>

                {selfAssessment && (
                  <section className="learning-records-section" aria-labelledby={`${titleId}-self`}>
                    <div className="learning-records-section-heading">
                      <h3 id={`${titleId}-self`}>学習の振り返り</h3>
                      <RecordDate value={selfAssessment.updatedAt} />
                    </div>
                    <div>
                      <h4>つまずいた概念</h4>
                      {selfAssessment.conceptIds.includes(METACOGNITION_NONE) ? (
                        <p className="learning-records-secondary">{METACOGNITION_NONE_LABEL}</p>
                      ) : selfAssessment.conceptIds.length > 0 ? (
                        <ul aria-label="つまずいた概念" role="list" className="learning-records-chips">
                          {selfAssessment.conceptIds.map(id => (
                            <li key={id}>{METACOGNITION_CONCEPTS[selfAssessment.nodeId].find(concept => concept.id === id)?.label
                              ?? '以前の版で選択した項目'}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="learning-records-secondary">未回答</p>
                      )}
                    </div>
                    {selfAssessment.note && (
                      <div className="learning-records-note">
                        <h4>学習メモ</h4>
                        <p>{selfAssessment.note}</p>
                      </div>
                    )}
                  </section>
                )}

                {reflection && (
                  <section className="learning-records-section" aria-labelledby={`${titleId}-reflection`}>
                    <div className="learning-records-section-heading">
                      <h3 id={`${titleId}-reflection`}>達成度と次の行動</h3>
                      <RecordDate value={reflection.updatedAt} />
                    </div>
                    <dl className="learning-records-fields">
                      {reflection.goalAttainment && (
                        <div><dt>目標の達成度</dt><dd>{GOAL_ATTAINMENT[reflection.goalAttainment]}</dd></div>
                      )}
                      {reflection.difficulty && (
                        <div><dt>つまずきと原因</dt><dd>{reflection.difficulty}</dd></div>
                      )}
                      {reflection.nextAction && (
                        <div><dt>次に試すこと・行動計画</dt><dd>{reflection.nextAction}</dd></div>
                      )}
                    </dl>
                  </section>
                )}

                {practice && (
                  <section className="learning-records-section" aria-labelledby={`${titleId}-practice`}>
                    <h3 id={`${titleId}-practice`}>最後に確認したコードチェック</h3>
                    {mappings.length > 0 ? (
                      <ul role="list" className="learning-records-checks">
                        {mappings.map(mapping => (
                          <li key={mapping.id}>
                            <p className="learning-records-secondary">{SRK_LABELS[mapping.srk]}</p>
                            <p className="learning-records-error-label">{mapping.label}</p>
                            <div className="learning-records-check-actions">
                              {mapping.nodeRefs.map(ref => {
                                const target = nodes.find(item => item.id === ref.nodeId)
                                if (!target) return null
                                return canStartLearning(target.id) ? (
                                  <Button key={target.id} variant="outline" size="sm" onClick={() => onStartLearning(target.id)}>
                                    {target.title} を復習
                                  </Button>
                                ) : (
                                  <p key={target.id} className="learning-records-secondary">
                                    関連単元「{target.title}」は前提単元の完了後に開けます。
                                  </p>
                                )
                              })}
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="learning-records-secondary">
                        {practice.errorIds.length === 0 ? '記録対象の修正候補は検出されませんでした。' : 'この記録の修正候補を表示できません。'}
                      </p>
                    )}
                  </section>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </main>
  )
}

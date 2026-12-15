import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react'
import { ArrowLeft, ArrowRight, Home } from 'lucide-react'
import { ExperimentPractice } from '../../components/ExperimentPractice'
import { PracticeEditSteps, PracticePreviewSteps } from '../../components/ExperimentPracticeSteps'
import { LearningFlowProgress } from '../../components/LearningFlowProgress'
import { MaterialSection } from '../../components/LearningModule'
import { Button } from '../../components/ui/button'
import { isExperimentNodeId } from '../../domain/experimentCurriculum'
import { TEN_NODE_IDS, tenLearningNodes, tenPracticeKind, toTenNodeId } from '../../domain/tenCurriculum'
import { chapters, pages } from './model'
import { chapterPractice, practiceExamples, practiceReview } from './practice'
import { pauses, reflections } from './reflections'
import { FocusedPractice, FocusedPracticeSummary } from './FocusedPractice'
import { Lab, type Draft } from './Lab'
import { CssRepair } from './CssRepair'
import { ReadingCheck, readingChecks } from './ReadingCheck'
import { projects, Transfer } from './Transfer'
import './course.css'
import './tenLesson.css'

type Review = (section: string, targetNumber: number) => void
type Access = { number: number; canStartLearning?: (nodeId: string) => boolean }

// Only resolve authored reading keys. A hash, quiz ID or chapter number never starts a visit.
function reviewLinks({ number, canStartLearning }: Access, onReview?: Review) {
  function target(id: string) {
    const page = pages.find(item => item.id === id && item.reading)
    if (!page || !onReview) return
    const chapter = page.chapter.number
    if (canStartLearning ? !canStartLearning(TEN_NODE_IDS[chapter - 1]) : chapter !== number) return
    return page
  }
  function review(id: string) {
    const page = target(id)
    if (page) onReview?.(page.id, page.chapter.number)
  }
  return { review, canReview: (id: string) => !!target(id) }
}

type LessonProps = Access & {
  section?: string
  onComplete: () => void
  onDashboard: () => void
  onReturnToPractice?: () => void
  onReturnToQuiz?: () => void
  onReview?: Review
  reviewReturnLabel?: string
}

export function TenLesson(props: LessonProps) {
  return <ChapterReading key={props.number + '/' + (props.section ?? '')} {...props} />
}

function ChapterReading({
  number, section, onComplete, onDashboard, onReturnToPractice, onReturnToQuiz,
  canStartLearning, onReview, reviewReturnLabel,
}: LessonProps) {
  const chapter = chapters[number - 1]
  const { sections, title, goal, sources } = chapter
  const [position, setPosition] = useState(() => Math.max(0, sections.findIndex(s => s.id === section || s.key === section)))
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [back, setBack] = useState<number>()
  const heading = useRef<HTMLHeadingElement>(null)
  const start = useRef<HTMLDivElement>(null)
  const current = sections[position]
  const { id, topic, lesson } = current
  const next = sections[position + 1]
  const draft = drafts[id]
  const inDialog = !!reviewReturnLabel
  const Container = inDialog ? 'div' : 'main'

  function focusReading() {
    heading.current?.focus({ preventScroll: true })
    start.current?.scrollIntoView?.({ block: 'start' })
  }
  useLayoutEffect(focusReading, [position])

  function move(index: number) {
    if (!sections[index]) return
    setBack(undefined)
    setPosition(index)
  }
  const links = reviewLinks({ number, canStartLearning: inDialog || !onReview ? undefined : canStartLearning },
    (target, destination) => {
      if (destination !== number) {
        onReview?.(target, destination)
        return
      }
      const index = sections.findIndex(item => item.id === target)
      if (index === position) return focusReading()
      setBack(back ?? position)
      setPosition(index)
    })
  function save(value: Draft) {
    setDrafts(previous => ({ ...previous, [id]: value }))
  }
  const returnToStep = !inDialog && (onReturnToPractice || onReturnToQuiz) && (
    <Button type="button" onClick={onReturnToPractice ?? onReturnToQuiz}>
      {onReturnToPractice ? '元の実践課題に戻る' : '確認テストに戻る'}
    </Button>
  )

  return <div className="expanded-course" ref={start}>
    <Container className={'course ten-reading' + (inDialog ? ' ten-review' : '')}>
      {!inDialog && <>
        <nav className="ten-controls" aria-label="教材の移動">
          <Button type="button" variant="outline" onClick={onDashboard}><Home />ダッシュボード</Button>
          {next && returnToStep}
        </nav>
        <LearningFlowProgress currentStep="learning" nodeId={TEN_NODE_IDS[number - 1]} />
      </>}
      <header>
        <h1 ref={heading} tabIndex={-1}>第{number}章 {title}</h1>
        {position === 0 && <p className="chapter-goal"><strong>この章の目標</strong>{goal}</p>}
        <label className="ten-section-picker">
          <span aria-live="polite">節を選ぶ（{position + 1} / {sections.length}）</span>
          <select value={position} onChange={event => move(Number(event.currentTarget.value))}>
            {chapter.groups.map(group => <optgroup key={group.name} label={group.name}>
              {group.sections.map(item => <option key={item.id} value={sections.indexOf(item)}>{item.title}</option>)}
            </optgroup>)}
          </select>
        </label>
        {back !== undefined && <Button type="button" variant="outline" onClick={() => move(back)}>元の練習に戻る</Button>}
      </header>
      <div key={id}>
        <MaterialSection sources={sources} section={current.section} />
        {readingChecks[id] && <ReadingCheck item={readingChecks[id]} draft={draft} save={save} review={links.review} />}
        {id === '5.7' && <CssRepair draft={draft} save={save} {...links} />}
        {lesson && <Lab lesson={lesson} draft={draft ?? { input: '' }} onReread={focusReading}
          save={patch => save({ input: '', ...draft, ...patch })} {...links} />}
      </div>
      {next && topic !== next.topic && <aside className="course-pause">
        <strong>ここまでの振り返り</strong>
        <p>{pauses[id]}</p>
      </aside>}
      <nav className="ten-controls" aria-label="節の移動">
        {position > 0 && <Button type="button" variant="outline" onClick={() => move(position - 1)}><ArrowLeft />前へ</Button>}
        {next && <Button type="button" onClick={() => move(position + 1)}>次へ {next.title}<ArrowRight /></Button>}
        {inDialog ? <Button type="button" variant="outline" onClick={onComplete}>{reviewReturnLabel}</Button>
          : !next && (returnToStep || <Button type="button" onClick={onComplete}>教材を完了して確認テストへ<ArrowRight /></Button>)}
      </nav>
    </Container>
  </div>
}

type PracticeProps = Access & Pick<ComponentProps<typeof ExperimentPractice>,
  'draftCode' | 'onDraftChange' | 'navigationPending' | 'surveyError' | 'onDashboard' | 'onComplete' |
  'onErrorCheck' | 'onPracticeCheck' | 'onErrorDisplay' | 'onHint'
> & {
  onReview: Review
  onExample?: Review
}

function GuidedPractice({ number, draftCode, onDraftChange, onDashboard, onComplete,
  onReview, canStartLearning, navigationPending, surveyError }: PracticeProps) {
  const [draft, setDraft] = useState<Draft>({ input: draftCode ?? '' })
  return <div className="expanded-course">
    <header className="ten-guided-header">
      <Button type="button" variant="outline" disabled={navigationPending} onClick={onDashboard}>学習一覧へ戻る</Button>
      <LearningFlowProgress currentStep="practice" nodeId={TEN_NODE_IDS[number - 1]} disabled={navigationPending} />
      {surveyError && <p role="alert">{surveyError}</p>}
    </header>
    <FocusedPractice number={number} draft={draft} onComplete={onComplete}
      {...reviewLinks({ number, canStartLearning }, onReview)}
      save={patch => {
        setDraft(previous => ({ ...previous, ...patch }))
        if (patch.input !== undefined) onDraftChange(patch.input)
      }} />
  </div>
}

export function TenPractice(props: PracticeProps) {
  const { number, onReview, onExample, canStartLearning } = props
  if (tenPracticeKind(number) === 'none') return null
  const challenge = chapterPractice(number)
  if (!challenge) return <GuidedPractice key={number} {...props} />

  const { review } = reviewLinks(props, onReview)
  const node = tenLearningNodes[number - 1]
  const sample = chapters[number - 1].sections.find(item => item.id === practiceExamples[challenge.nodeId])
  // The checker recognises v13 source IDs. The route and review callbacks only see the new chapter IDs.
  function accessible(id: string) {
    const target = isExperimentNodeId(id) ? toTenNodeId(id) : id
    return canStartLearning ? canStartLearning(target) : target === node.id
  }
  return <ExperimentPractice key={number} challenge={challenge}
    draftCode={props.draftCode} onDraftChange={props.onDraftChange} onDashboard={props.onDashboard}
    onComplete={props.onComplete} navigationPending={props.navigationPending} surveyError={props.surveyError}
    onErrorCheck={props.onErrorCheck} onPracticeCheck={props.onPracticeCheck}
    onErrorDisplay={props.onErrorDisplay} onHint={props.onHint}
    example={sample && onExample && accessible(node.id) ? { label: sample.title.split('　')[0] + 'で書き方を確認',
      open: () => onExample(sample.id, number) } : undefined}
    resourceNodes={tenLearningNodes.filter(item => node.prerequisites.includes(item.id))}
    canStartLearning={accessible}
    onStartLearning={id => {
      const target = chapters.find(item => TEN_NODE_IDS[item.number - 1] === id)
      if (target) review(practiceReview(target.node.id, number))
    }}
    onErrorReview={review}
    reviewTarget={(source, error) => {
      const id = practiceReview(source, number, error)
      const target = pages.find(item => item.id === id)!
      return { id, label: target.title.split('　')[0] + 'を復習する' }
    }} />
}

export function TenPracticeSummary({ number, code }: { number: number; code?: string }) {
  if (tenPracticeKind(number) === 'none') return null
  const challenge = chapterPractice(number)
  if (!challenge) return <FocusedPracticeSummary number={number} code={code} />
  return <>
    <h3>{challenge.title}</h3>
    <p>{challenge.description}</p>
    <PracticeEditSteps challenge={challenge} />
    <h3>プレビューで確かめること</h3>
    <PracticePreviewSteps challenge={challenge} />
    {code && <>
      <h3>完了時のコード</h3>
      <pre tabIndex={0} aria-label="完了時のコード"><code>{code}</code></pre>
    </>}
  </>
}

type PromptProps = Access & { onReview: Review }

export function TenReflectionPrompt(props: PromptProps) {
  return <ChapterReflection key={props.number} {...props} />
}

function ChapterReflection({ number, onReview, canStartLearning }: PromptProps) {
  const reflection = reflections[number]
  const section = chapters[number - 1].sections.find(item => item.id === reflection.review)!
  const project = projects.find(item => item.chapter === number)
  const [value, save] = useState<string>()
  const links = reviewLinks({ number, canStartLearning }, onReview)
  return <div className="expanded-course">
    <section className="course ten-reflection">
      <h2>自分の言葉で説明してみよう</h2>
      <p>{reflection.question}</p>
      <details className="material-details">
        <summary>説明の例を読む</summary>
        <p>{reflection.answer}</p>
      </details>
      <Button type="button" variant="outline" onClick={() => links.review(section.id)}>復習する {section.title}</Button>
      {project && <Transfer project={project} value={value} save={save} {...links} />}
    </section>
  </div>
}

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { EXPERIMENT_INTRO_ID, isExperimentNodeId } from '../domain/experimentCurriculum'
import {
  ArrowRight,
  BookOpen,
  FileText,
  Home,
  Play,
} from 'lucide-react'

import {
  resolveLearningMaterial,
} from '../features/material/pilotMaterials'
import {
  getLearningShortcutAction,
  isInteractiveLearningShortcutTarget,
} from '../features/material/learningKeyboard'
import type {
  LearningMaterialBlock,
  LearningMaterialSection,
} from '../features/material/types'
import { Alert, AlertDescription } from './ui/alert'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader, CardTitle } from './ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { exampleSources, resolveExample } from '../features/material/exampleSources'
import { Comparison, LearningExample, StaticHtmlExample } from './LearningExample'
import { MaterialCode, MaterialText } from './MaterialText'
import { LearningFlowProgress } from './LearningFlowProgress'
import './learning-material.css'

interface LearningModuleProps {
  onComplete: () => void
  onReturnToPractice?: () => void
  onDashboard: () => void
  currentNodeId: string
  currentNodeName: string
  includeReflection?: boolean
  reviewReturnLabel?: string
}

type LearningFormat = 'slides' | 'text'

function isLearningFormat(value: string): value is LearningFormat {
  return value === 'slides' || value === 'text'
}

function MaterialBlock({ block }: { block: Exclude<LearningMaterialBlock, { kind: 'example' | 'exampleRef' | 'comparison' }> }) {

  if (block.kind === 'paragraph') {
    if (block.summary) return (
      <details className="material-details">
        <summary>{block.summary}</summary>
        <p><MaterialText>{block.content}</MaterialText></p>
      </details>
    )
    return <p className="leading-7 text-muted-foreground"><MaterialText>{block.content}</MaterialText></p>
  }

  if (block.kind === 'code') {
    if (block.previewLabel) return <StaticHtmlExample html={block.content} label={block.previewLabel} />
    const language = { html: 'HTML', css: 'CSS', javascript: 'JavaScript' }[block.language]
    return <MaterialCode language={language} excerpt>{block.content}</MaterialCode>
  }

  if (block.kind === 'list') {
    const List = block.ordered ? 'ol' : 'ul'
    return (
      <List className="text-muted-foreground">
        {block.items.map(item => <li key={item}><MaterialText>{item}</MaterialText></li>)}
      </List>
    )
  }

  return (
    <div className="material-block-table overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr>
            {block.headers.map(header => (
              <th key={header} className="border bg-slate-50 px-3 py-2 font-medium">
                <MaterialText>{header}</MaterialText>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={`${rowIndex}-${row.join('-')}`}>
              {row.map((cell, cellIndex) => (
                <td key={`${cellIndex}-${cell}`} className="border px-3 py-2 align-top">
                  <MaterialText>{cell}</MaterialText>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MaterialSection({ section, anchor, sources }: {
  section: LearningMaterialSection
  anchor?: string
  sources: ReturnType<typeof exampleSources>
}) {
  const examples = section.blocks.filter(block => block.kind === 'example' || block.kind === 'exampleRef')
  const comparisonId = section.sectionId + '-comparison'
  const hasComparison = section.blocks.some(block => block.kind === 'comparison')

  function renderBlock(block: LearningMaterialBlock, index: number) {
    if (block.kind === 'comparison') return <Comparison key={index} block={block} id={comparisonId} />
    if (block.kind !== 'example' && block.kind !== 'exampleRef') return <MaterialBlock key={index} block={block} />
    const example = block.kind === 'exampleRef' ? resolveExample(sources, block) : block
    const sectionNumber = section.title.split('　')[0]
    const position = examples.length > 1 ? '（' + (examples.indexOf(block) + 1) + '）' : ''
    return <LearningExample key={index} id={section.sectionId + '-example-' + index}
      example={example} sectionLabel={sectionNumber + position} />
  }

  function showExample(event: MouseEvent<HTMLButtonElement>) {
    const example = document.getElementById(event.currentTarget.getAttribute('aria-controls')!)
    example?.focus({ preventScroll: true })
    example?.scrollIntoView?.({ block: 'start' })
  }

  return (
    <section id={anchor} tabIndex={anchor ? -1 : undefined} className="material-section" data-material-section={section.sectionId}>
      <h2 tabIndex={-1}>{section.title}</h2>
      {(examples.length > 0 || hasComparison) && (
        <div className="material-example-links">
          {examples.map((block, index) => (
            <button type="button" key={index} onClick={showExample}
              aria-controls={section.sectionId + '-example-' + section.blocks.indexOf(block)}>
              見本{block.exampleNumber}へ{examples.length > 1 && examples.some(other =>
                other !== block && other.exampleNumber === block.exampleNumber) && `（${index + 1}）`}
            </button>
          ))}
          {hasComparison && (
            <button type="button" onClick={showExample} aria-controls={comparisonId}>
              比較を試す
            </button>
          )}
        </div>
      )}
      {section.blocks.map(renderBlock)}
      {section.answer && (
        <details className="material-details">
          <summary>答えと理由を読む</summary>
          <div className="material-section">
            {section.answer.map(renderBlock)}
          </div>
        </details>
      )}
    </section>
  )
}

function readingIndex(sections: HTMLElement[]) {
  const viewport = sections[0].closest('.learning-review-body')?.getBoundingClientRect()
  const top = viewport?.top ?? 0
  const bottom = viewport?.bottom ?? window.innerHeight
  const bounds = sections.map(section => section.getBoundingClientRect())
  const focused = sections.findIndex(section => section.contains(document.activeElement))
  if (focused !== -1) {
    const rect = bounds[focused]
    if (!rect.height || (rect.top < bottom && rect.bottom > top)) return focused
  }
  // Manual scrolling can leave focus on a previous heading or on the page.
  // Before the text starts, the first key should still go to the first heading.
  if (bounds[0].top > top) return -1
  const visible = bounds.map(rect => Math.min(rect.bottom, bottom) - Math.max(rect.top, top))
  const largest = Math.max(...visible)
  return largest > 0 ? visible.indexOf(largest) : -1
}

export function LearningModule({
  onComplete,
  onReturnToPractice,
  onDashboard,
  currentNodeId,
  currentNodeName,
  includeReflection,
  reviewReturnLabel,
}: LearningModuleProps) {
  const material = resolveLearningMaterial(currentNodeId)
  const experimentLesson = isExperimentNodeId(currentNodeId)
  const [activeTab, setActiveTab] = useState<LearningFormat>(experimentLesson ? 'text' : 'slides')
  const [slideIndex, setSlideIndex] = useState(0)
  const slideControls = useRef<HTMLDivElement>(null)
  const textPanel = useRef<HTMLDivElement>(null)
  const formatChange = useRef(false)
  const destination = reviewReturnLabel ?? '確認テストへ'
  const nextLabel = reviewReturnLabel ?? '教材を完了して確認テストへ'

  const practiceReturn = onReturnToPractice && (
    <Button type="button" onClick={onReturnToPractice} className="my-3">
      元の実践課題に戻る
      <ArrowRight className="ml-2 h-4 w-4" />
    </Button>
  )

  const focusSlides = () => {
    slideControls.current?.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true })
  }

  const turnPage = (event: MouseEvent<HTMLButtonElement>, direction: -1 | 1) => {
    // Leave keyboard-activated buttons focused so Enter still performs their native action.
    if (event.detail > 0) focusSlides()
    setSlideIndex(slideIndex + direction)
  }

  useLayoutEffect(() => {
    if (!formatChange.current) return
    formatChange.current = false
    const panel = (activeTab === 'text' ? textPanel : slideControls).current?.closest<HTMLElement>('[role="tabpanel"]')
    panel?.focus({ preventScroll: true })
    panel?.closest('[data-slot="tabs"]')?.scrollIntoView?.({ block: 'start' })
  }, [activeTab])

  useLayoutEffect(() => {
    const controls = slideControls.current
    if (controls && controls.getBoundingClientRect().top < 0) {
      controls.scrollIntoView({ block: 'start' })
    }
  }, [slideIndex])

  useEffect(() => {
    if (!material) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        isInteractiveLearningShortcutTarget(event.target) ||
        document.querySelector('dialog[open], [role="dialog"]:not(.learning-review), [role="alertdialog"]')) return

      if (event.key === '1' || event.key === '2') {
        const format = event.key === '1' ? 'slides' : 'text'
        formatChange.current = format !== activeTab
        setActiveTab(format)
        event.preventDefault()
        return
      }

      if (activeTab === 'text') {
        if (!['ArrowLeft', 'ArrowRight', 'Enter'].includes(event.key)) return
        const sections = Array.from(textPanel.current?.querySelectorAll<HTMLElement>('[data-material-section]') ?? [])
        if (!sections.length) return
        const current = readingIndex(sections)
        if (event.key === 'Enter' && current === sections.length - 1) {
          onComplete()
        } else {
          const index = Math.max(0, Math.min(sections.length - 1, current + (event.key === 'ArrowLeft' ? -1 : 1)))
          sections[index].querySelector('h2')?.focus({ preventScroll: true })
          sections[index].scrollIntoView?.({ block: 'start' })
        }
        event.preventDefault()
        return
      }

      const action = getLearningShortcutAction({
        key: event.key,
        slideIndex,
        sectionCount: material.sections.length,
        isInteractiveTarget: false,
      })

      if (action === 'previous') {
        setSlideIndex(current => Math.max(0, current - 1))
        event.preventDefault()
        return
      }

      if (action === 'next') {
        setSlideIndex(current => Math.min(material.sections.length - 1, current + 1))
        event.preventDefault()
        return
      }

      if (action === 'complete') {
        onComplete()
        event.preventDefault()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeTab, material, onComplete, slideIndex])

  if (!material) {
    return (
      <div className="min-h-screen bg-gray-50">
        <header className="border-b bg-white">
          <div className="mx-auto flex max-w-4xl items-center gap-4 px-4 py-4">
            <Button onClick={onDashboard} variant="outline" size="sm">
              <Home className="mr-2 h-4 w-4" />
              ダッシュボード
            </Button>
            <div>
              <h1 className="text-xl">{currentNodeName}</h1>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-8">
          <Alert>
            <BookOpen className="h-4 w-4" />
            <AlertDescription>
              この単元の教材を開けませんでした。学習一覧へ戻ってください。
            </AlertDescription>
          </Alert>
        </main>
      </div>
    )
  }

  const sources = exampleSources(material)
  const currentSection = material.sections[slideIndex]
  const hints = material.sections.flatMap(section => section.troubleshooting
    ? [{ sectionId: section.sectionId, title: section.title, ...section.troubleshooting }]
    : [])

  return (
    <div className={reviewReturnLabel ? 'material-review' : 'min-h-screen bg-gray-50'} data-experiment-lesson={experimentLesson || undefined}>
      {!reviewReturnLabel && <header className="border-b bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <div className="learning-header-layout flex gap-4">
            <Button onClick={onDashboard} variant="outline" size="sm">
              <Home className="mr-2 h-4 w-4" />
              ダッシュボード
            </Button>
            <div className="learning-header-copy">
              <h1 className="text-xl">{material.title}</h1>
            </div>
          </div>
        </div>
      </header>}

      <main className={reviewReturnLabel ? undefined : 'mx-auto max-w-4xl px-4 py-8'}>
        {!reviewReturnLabel && <div className="mb-6">
          <LearningFlowProgress currentStep="learning" nodeId={currentNodeId} includeReflection={includeReflection} />
        </div>}
        {practiceReturn}
        <Card>
          {!experimentLesson && (
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                {material.title}
              </CardTitle>
            </CardHeader>
          )}
          <CardContent>
            <Tabs
              value={activeTab}
              onValueChange={value => {
                if (isLearningFormat(value)) setActiveTab(value)
              }}
            >
              <TabsList className="material-formats grid w-full grid-cols-2">
                <TabsTrigger value="slides" aria-keyshortcuts="1" className="flex items-center gap-2" onClick={focusSlides}>
                  <Play className="h-4 w-4" />
                  スライド形式
                  <kbd aria-hidden="true">1</kbd>
                </TabsTrigger>
                <TabsTrigger value="text" aria-keyshortcuts="2" className="flex items-center gap-2" onClick={() => textPanel.current?.closest<HTMLElement>('[role="tabpanel"]')?.focus({ preventScroll: true })}>
                  <FileText className="h-4 w-4" />
                  テキスト形式
                  <kbd aria-hidden="true">2</kbd>
                </TabsTrigger>
              </TabsList>
              <p className="learning-key-guide">
                <span><kbd>1</kbd> <kbd>2</kbd> 形式を切り替え</span>
                <span><kbd>←</kbd> <kbd>→</kbd> {activeTab === 'slides' ? 'ページ' : '見出し'}を移動</span>
                <span><kbd>Enter</kbd> 次へ（最後は{destination}）</span>
              </p>
              {experimentLesson && (
                <p className="material-example-guide">
                  {currentNodeId === EXPERIMENT_INTRO_ID
                    ? 'まずは見本の「追加」を押してみましょう。コードを書くのは次の単元からです。'
                    : 'コードと「表示・動作」の枠を見比べてみましょう。見本は操作できます。コードの編集は実践課題で行います。'}
                  {activeTab === 'slides' && 'スライドを移ると見本は初めの状態に戻ります。'}
                </p>
              )}

              <TabsContent value="slides" className="material-slides mt-6" aria-keyshortcuts="ArrowLeft ArrowRight Enter">
                <Card>
                  <CardHeader>
                    <div ref={slideControls} className="material-slide-controls flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm text-muted-foreground">教材のページ</span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={event => turnPage(event, -1)}
                          disabled={slideIndex === 0}
                        >
                          前へ
                        </Button>
                        <span className="text-sm text-muted-foreground" aria-live="polite">
                          {slideIndex + 1} / {material.sections.length}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={event => turnPage(event, 1)}
                          disabled={slideIndex === material.sections.length - 1}
                        >
                          次へ
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <MaterialSection sources={sources} key={currentSection.sectionId} section={currentSection} />
                    {slideIndex === material.sections.length - 1 && (
                      <div className="text-center">
                        <Button onClick={onComplete}>
                          {nextLabel}
                          <ArrowRight className="ml-2 h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="text" className="mt-6" aria-keyshortcuts="ArrowLeft ArrowRight Enter">
                <div ref={textPanel} className="material-text" style={{ '--lesson-rows': material.sections.length + 1 } as CSSProperties}>
                  {experimentLesson && (
                    <nav className="material-text-nav" aria-label="教材の目次">
                      <p>この単元の内容</p>
                      <ul>
                        {material.sections.map(section => (
                          <li key={section.sectionId}><a href={`#material-${section.sectionId}`}>{section.title}</a></li>
                        ))}
                      </ul>
                      {hints.length > 0 && (
                        <details className="material-details">
                          <summary>つまずいたときの早見表</summary>
                          <dl>
                            {hints.map(({ sectionId, title, symptom, hint }) => (
                              <div key={sectionId}>
                                <dt>{symptom}</dt>
                                <dd><MaterialText>{hint}</MaterialText> <a href={`#material-${sectionId}`}>{title}</a></dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}
                    </nav>
                  )}
                  {material.sections.map(section => (
                    <MaterialSection sources={sources} key={section.sectionId} section={section} anchor={`material-${section.sectionId}`} />
                  ))}
                  <div className="text-center">
                    <Button onClick={onComplete}>
                      {nextLabel}
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </TabsContent>
            </Tabs>
            {material.references?.length ? (
              <details className="mt-5 text-sm">
                <summary className="cursor-pointer">出典・さらに読む</summary>
                <ul className="mt-2 list-disc space-y-1 pl-6">
                  {material.references.map(reference => (
                    <li key={reference.url}>
                      <a className="text-blue-700 underline" href={reference.url} target="_blank" rel="noreferrer">
                        {reference.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </CardContent>
        </Card>
        {practiceReturn}
      </main>
    </div>
  )
}

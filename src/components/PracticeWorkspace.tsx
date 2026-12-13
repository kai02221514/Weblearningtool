import { useId, useRef, type ReactNode } from 'react'
import type { LearningNode } from '../domain/mvpScope'
import { LearningFlowProgress } from './LearningFlowProgress'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Textarea } from './ui/textarea'
import './practice-workspace.css'

interface WorkspaceProps {
  title: string
  navigation: ReactNode
  brief: ReactNode
  editor: ReactNode
  preview: ReactNode
  codeCheck: ReactNode
  completion: ReactNode
  resources: ReactNode
  includeReflection?: boolean
}

export function PracticeWorkspace({
  title, navigation, brief, editor, preview, codeCheck, completion, resources, includeReflection = true,
}: WorkspaceProps) {
  const editorPanel = useRef<HTMLDivElement>(null)
  const previewPanel = useRef<HTMLDivElement>(null)

  function goToPanel(panel: HTMLDivElement | null, target: 'textarea' | 'h2') {
    panel?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true })
    panel?.scrollIntoView?.({ block: 'start' })
  }

  return (
    <main className="practice-page min-h-screen bg-gray-50">
      <header className="practice-page-header">
        <div className="practice-content">
          <div className="practice-title-row">
            {navigation}
            <h1>{title}</h1>
          </div>
          <LearningFlowProgress currentStep="practice" includeReflection={includeReflection} />
        </div>
      </header>
      <div className="practice-content practice-body">
        {brief}
        <div className="practice-workspace">
          <nav className="practice-jumps" aria-label="実践画面内の移動">
            <Button type="button" variant="outline" onClick={() => goToPanel(editorPanel.current, 'textarea')}>
              コードを編集
            </Button>
            <Button type="button" variant="outline" onClick={() => goToPanel(previewPanel.current, 'h2')}>
              プレビューへ
            </Button>
          </nav>
          <div ref={editorPanel}>{editor}</div>
          <div ref={previewPanel}>{preview}</div>
          {codeCheck}
          {completion}
        </div>
        {resources}
      </div>
    </main>
  )
}

interface EditorProps {
  id?: string
  label: string
  code: string
  onChange: (value: string) => void
  placeholder?: string
  readOnly?: boolean
}

export function PracticeCodeEditor({ id, label, code, onChange, placeholder, readOnly }: EditorProps) {
  const generatedId = useId()
  const editorId = id ?? generatedId
  const gutter = useRef<HTMLDivElement>(null)
  const lineNumbers = code.split('\n').map((_, index) => index + 1).join('\n')

  return (
    <div>
      <label htmlFor={editorId} className="practice-editor-label">{label}</label>
      <div className="practice-editor">
        <div ref={gutter} aria-hidden="true" className="practice-line-numbers">
          <pre>{lineNumbers}</pre>
        </div>
        <Textarea
          id={editorId}
          value={code}
          readOnly={readOnly}
          onChange={event => onChange(event.target.value)}
          onScroll={event => {
            if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop
          }}
          spellCheck={false}
          wrap="off"
          placeholder={placeholder}
          className="practice-source"
        />
      </div>
    </div>
  )
}

interface ResourcesProps {
  emptyMessage?: string
  nodes: readonly LearningNode[]
  onStartLearning?: (nodeId: string) => void
  canStartLearning?: (nodeId: string) => boolean
  navigationPending?: boolean
}

export function PracticeRelatedResources({
  nodes, onStartLearning, canStartLearning, navigationPending,
  emptyMessage = 'この課題には前提単元がありません。',
}: ResourcesProps) {
  const headingId = useId()
  return (
    <Card className="practice-panel" role="region" aria-labelledby={headingId}>
      <CardHeader><h2 id={headingId}>関連リソース</h2></CardHeader>
      <CardContent className="practice-resource-list">
        {nodes.length === 0 ? (
          <p className="text-muted-foreground">{emptyMessage}</p>
        ) : nodes.map(node => (
          <details key={node.id} className="practice-resource">
            <summary>{node.title}</summary>
            <p className="text-muted-foreground">{node.summary}</p>
            {onStartLearning && (
              canStartLearning && !canStartLearning(node.id) ? (
                <p className="text-muted-foreground">前提単元を完了すると開けます。</p>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={navigationPending}
                  onClick={() => onStartLearning(node.id)}
                >
                  この単元を復習する
                </Button>
              )
            )}
          </details>
        ))}
      </CardContent>
    </Card>
  )
}

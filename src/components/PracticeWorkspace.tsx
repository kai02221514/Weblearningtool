import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Keyboard } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import type { LearningNode } from '../domain/mvpScope'
import { LearningFlowProgress } from './LearningFlowProgress'
import { Button, buttonVariants } from './ui/button'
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
  onCheck?: () => void
  onRunPreview?: () => void
}

function goToPanel(panel: HTMLDivElement | null, selector: string) {
  const target = panel?.querySelector<HTMLElement>(selector)
  target?.focus({ preventScroll: true })
  target?.scrollIntoView?.({ block: 'nearest' })
}

const completionTarget = 'input[type="checkbox"]:enabled:not(:checked), button:enabled'

export function PracticeWorkspace({
  title, navigation, brief, editor, preview, codeCheck, completion, resources, includeReflection = true,
  onCheck, onRunPreview,
}: WorkspaceProps) {
  const [textSize, setTextSize] = useState('standard')
  const workspace = useRef<HTMLElement>(null)
  const editorPanel = useRef<HTMLDivElement>(null)
  const previewPanel = useRef<HTMLDivElement>(null)
  const checkPanel = useRef<HTMLDivElement>(null)
  const completionPanel = useRef<HTMLDivElement>(null)

  function goToCompletion() {
    const panel = completionPanel.current
    goToPanel(panel, panel?.querySelector(completionTarget) ? completionTarget : 'h2')
  }

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 || event.altKey ||
        document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')) return
      const target = event.target
      if (target instanceof Element && target !== document.body && !workspace.current?.contains(target)) return

      const inEditor = target instanceof HTMLTextAreaElement && editorPanel.current?.contains(target)
      if (!inEditor && target instanceof Element &&
        target.closest('input:not([type="checkbox"]), textarea, select, [contenteditable], [role="textbox"]')) return

      if (event.key === 'Enter' && event.ctrlKey !== event.metaKey) {
        const action = event.shiftKey ? onRunPreview : onCheck
        if (!action) return
        event.preventDefault()
        action()
        goToPanel(event.shiftKey ? previewPanel.current : checkPanel.current, 'h2')
        return
      }

      // Digits in the source must always be inserted, never interpreted as navigation.
      if (inEditor || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.key === '1') goToPanel(editorPanel.current, 'textarea')
      else if (event.key === '2') goToPanel(previewPanel.current, 'h2')
      else if (event.key === '3') goToCompletion()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onCheck, onRunPreview])

  return (
    <main ref={workspace} className="practice-page" data-text-size={textSize}>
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
        <nav className="practice-jumps learning-key-guide" aria-label="実践画面内の移動">
          <span>コード欄の外で数字キー</span>
          <Button type="button" variant="outline" aria-keyshortcuts="1" onClick={() => goToPanel(editorPanel.current, 'textarea')}>
            <kbd aria-hidden="true">1</kbd>コードを編集
          </Button>
          <Button type="button" variant="outline" aria-keyshortcuts="2" onClick={() => goToPanel(previewPanel.current, 'h2')}>
            <kbd aria-hidden="true">2</kbd>プレビューへ
          </Button>
          <Button type="button" variant="outline" aria-keyshortcuts="3" onClick={goToCompletion}>
            <kbd aria-hidden="true">3</kbd>完了条件へ
          </Button>
          <div className="practice-tools">
            <label>
              文字サイズ
              <select value={textSize} onChange={event => setTextSize(event.target.value)}>
                <option value="small">小</option>
                <option value="standard">標準</option>
                <option value="large">大</option>
              </select>
            </label>
            <Popover>
              <PopoverTrigger type="button" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                <Keyboard aria-hidden="true" />キー操作
              </PopoverTrigger>
              <PopoverContent align="end" aria-label="実践課題のキー操作" className="practice-key-help">
                <strong>コードを編集するとき</strong>
                <PracticeEditorShortcuts manualPreview={Boolean(onRunPreview)} />
                <strong>完了条件を確かめるとき</strong>
                <PracticeCompletionShortcuts />
              </PopoverContent>
            </Popover>
          </div>
        </nav>
        <div className="practice-workspace">
          <div className="practice-instructions">
            {brief}
            {resources}
          </div>
          <div className="practice-coding">
            <div ref={editorPanel} className="practice-edit">{editor}</div>
            <div ref={checkPanel} className="practice-check">{codeCheck}</div>
          </div>
          <div className="practice-result">
            <div ref={previewPanel} className="practice-output">{preview}</div>
            <div ref={completionPanel} className="practice-finish">{completion}</div>
          </div>
        </div>
      </div>
    </main>
  )
}

function PracticeEditorShortcuts({ manualPreview = false }: { manualPreview?: boolean }) {
  return (
    <div className="learning-key-guide">
      <span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> 条件を確認</span>
      {manualPreview && <span><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Enter</kbd> プレビューを実行</span>}
      <span><kbd>Shift</kbd> + <kbd>Tab</kbd> コード欄から出る</span>
      <span>Mac は Ctrl の代わりに <kbd>⌘</kbd> も使えます</span>
    </div>
  )
}

function PracticeCompletionShortcuts() {
  return (
    <div className="learning-key-guide">
      <span><kbd>Space</kbd> 目視確認にチェック</span>
      <span><kbd>Tab</kbd> 次の項目へ</span>
      <span>完了ボタンで <kbd>Enter</kbd> 次へ</span>
    </div>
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
    <div className="practice-editor-field">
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

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle, RotateCcw } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { EXPERIMENT_INTRO_ID } from '../domain/experimentCurriculum'
import './learning-navigation.css'

const steps = [
  { id: 'learning', label: '教材' },
  { id: 'quiz', label: '確認テスト' },
  { id: 'practice', label: '実践課題' },
  { id: 'reflection', label: '振り返り' },
] as const

export type LearningFlowStep = typeof steps[number]['id']
type ReviewStep = Exclude<LearningFlowStep, 'reflection'>
export const LearningReviewContext = createContext<(
  (step: ReviewStep, close: () => void, returnLabel: string) => ReactNode
) | null>(null)

export function LearningFlowProgress({
  currentStep, nodeId, includeReflection = true, disabled = false,
}: { currentStep: LearningFlowStep; nodeId?: string; includeReflection?: boolean; disabled?: boolean }) {
  const visibleSteps = steps.filter(step =>
    (step.id !== 'reflection' || includeReflection)
    && (step.id !== 'practice' || nodeId !== EXPERIMENT_INTRO_ID),
  )
  const currentIndex = visibleSteps.findIndex(step => step.id === currentStep)
  const renderReview = useContext(LearningReviewContext)
  const enabled = !disabled && !!renderReview && currentIndex > 0
  const [reviewIndex, setReviewIndex] = useState<number | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const reviewBody = useRef<HTMLDivElement>(null)
  const review = enabled && reviewIndex !== null ? visibleSteps[reviewIndex] : null
  const currentLabel = visibleSteps[currentIndex]?.label
  const returnLabel = currentLabel + 'に戻る'

  const open = useCallback((index: number) => {
    if (reviewIndex === null && document.activeElement instanceof HTMLElement) {
      returnFocus.current = document.activeElement
    }
    setReviewIndex(index)
  }, [reviewIndex])

  const close = () => setReviewIndex(null)

  useEffect(() => {
    if (!enabled) return
    const move = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
        event.isComposing || event.keyCode === 229 || event.defaultPrevented ||
        (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
      const target = event.target
      if (target instanceof Element && target.closest('textarea, input:not([type="checkbox"]):not([type="radio"]), select, [contenteditable], [role="textbox"], pre')) return
      if (document.querySelector('[role="alertdialog"], [role="dialog"]:not(.learning-review), dialog[open]')) return
      const index = (reviewIndex ?? currentIndex) + (event.key === 'ArrowLeft' ? -1 : 1)
      if (index < 0 || index > currentIndex) return
      event.preventDefault()
      if (index === currentIndex) close()
      else open(index)
    }
    window.addEventListener('keydown', move)
    return () => window.removeEventListener('keydown', move)
  }, [currentIndex, enabled, reviewIndex, open])

  useEffect(() => {
    if (reviewBody.current) {
      reviewBody.current.scrollTop = 0
      reviewBody.current.focus({ preventScroll: true })
    }
  }, [reviewIndex])

  return (
    <nav aria-label="単元の学習段階" className="learning-flow rounded-lg border bg-white p-3">
      <ol className="learning-flow-steps grid grid-cols-2 gap-2">
        {visibleSteps.map((step, index) => {
          const completed = index < currentIndex
          const current = index === currentIndex
          const label = <>
            <span className="learning-step-number">
              {completed ? <CheckCircle size={16} aria-hidden="true" /> : index + 1}
            </span>
            {step.label}
          </>
          return (
            <li key={step.id} aria-current={current ? 'step' : undefined}>
              {enabled && completed ? (
                <button type="button" className="learning-step reviewable" onClick={() => open(index)}
                  aria-label={step.label + 'を見返す'} aria-haspopup="dialog"
                  aria-keyshortcuts={index === currentIndex - 1 ? 'Shift+ArrowLeft' : undefined}>
                  {label}<RotateCcw size={14} aria-hidden="true" />
                </button>
              ) : (
                <span className={'learning-step ' + (current ? 'current' : completed ? 'completed' : '')}>
                  {label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {enabled && (
        <p className="learning-key-guide">
          <span>完了したステップを選ぶと、入力を残したまま見返せます。</span>
          <span><kbd>Shift</kbd> + <kbd>←</kbd> 前のステップ</span>
        </p>
      )}
      {review && review.id !== 'reflection' && renderReview && (
        <Dialog.Root open onOpenChange={value => { if (!value) close() }}>
          <Dialog.Portal>
            <Dialog.Overlay className="learning-review-shade" />
            <Dialog.Content className="learning-review"
              onEscapeKeyDown={event => { if (event.isComposing || event.keyCode === 229) event.preventDefault() }}
              onOpenAutoFocus={event => { event.preventDefault(); reviewBody.current?.focus() }}
              onCloseAutoFocus={event => {
                event.preventDefault()
                if (!document.querySelector('[role="alertdialog"]')) returnFocus.current?.focus({ preventScroll: true })
              }}>
              <div className="learning-review-bar">
                <Dialog.Title>{review.label}を見返す</Dialog.Title>
                <Dialog.Close type="button" className="learning-return">{returnLabel} <kbd aria-hidden="true">Esc</kbd></Dialog.Close>
                <Dialog.Description className="learning-key-guide">
                  {currentIndex === 1 ? '回答はそのまま残ります。' : visibleSteps.slice(0, currentIndex).map((step, index) => (
                    <button type="button" key={step.id} aria-pressed={index === reviewIndex}
                      onClick={() => open(index)}>{step.label}</button>
                  ))}
                  {currentIndex > 1 && <span><kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd> ステップ移動</span>}
                </Dialog.Description>
              </div>
              <div className="learning-review-body" ref={reviewBody} tabIndex={-1}>
                {renderReview(review.id, close, returnLabel)}
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </nav>
  )
}

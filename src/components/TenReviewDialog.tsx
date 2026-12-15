import * as Dialog from '@radix-ui/react-dialog'
import { useState } from 'react'
import { chapterQuestions } from '../features/expanded/chapterQuestions'
import { chapters } from '../features/expanded/model'
import { TenLesson } from '../features/expanded/TenLesson'
import { Button } from './ui/button'

export function TenReviewDialog({ number, section, returnLabel, onClose }: {
  number: number
  section: string
  returnLabel: string
  onClose: () => void
}) {
  return <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
    <Dialog.Portal>
      <Dialog.Overlay className="learning-review-shade" />
      <Dialog.Content className="learning-review" aria-describedby={undefined}>
        <div className="learning-review-bar">
          <Dialog.Title>第{number}章を復習する</Dialog.Title>
          <Dialog.Close type="button" className="learning-return">{returnLabel}</Dialog.Close>
        </div>
        <div className="learning-review-body">
          <TenLesson number={number} section={section} reviewReturnLabel={returnLabel}
            onDashboard={onClose} onComplete={onClose} />
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}

export function TenQuizReview({ number, index }: { number: number; index: number }) {
  const [open, setOpen] = useState(false)
  const section = chapterQuestions[number][index].review
  const target = chapters[number - 1].sections.find(item => item.id === section)
  if (!target) return null
  return <>
    <Button type="button" variant="outline" className="h-auto whitespace-normal"
      onClick={() => setOpen(true)}>復習する {target.title}</Button>
    {open && <TenReviewDialog number={number} section={section}
      returnLabel="解説に戻る" onClose={() => setOpen(false)} />}
  </>
}

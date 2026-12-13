import type { ExperimentPracticeChallengeDefinition } from '../features/practice/experimentPracticeChallenges'
import { MaterialText } from './MaterialText'
import { Button } from './ui/button'

interface StepsProps {
  challenge: ExperimentPracticeChallengeDefinition
}

export function PracticeEditSteps({ challenge, editor }: StepsProps & {
  editor?: { code: string; focus: (start: number, end: number) => void }
}) {
  return (
    <ol className="practice-steps" aria-label="ひな形で編集する場所">
      {challenge.editSteps.map(({ target, action, cursor }) => {
        // Recompute from the live draft. Never jump to an obsolete or ambiguous line.
        const start = editor ? editor.code.indexOf(target) : -1
        const end = start + target.length
        return (
          <li key={target}>
            {editor && start >= 0 && start === editor.code.lastIndexOf(target) && (
              <Button type="button" variant="outline" size="sm" className="practice-edit-jump"
                onClick={() => editor.focus(cursor === 'after' ? end : start, cursor ? end : start)}>
                {editor.code.slice(0, start).split('\n').length}行目へ
              </Button>
            )}
            <code className="material-inline-code">{target}</code>{' '}
            <MaterialText>{action}</MaterialText>
          </li>
        )
      })}
    </ol>
  )
}

export function PracticePreviewSteps({ challenge }: StepsProps) {
  return (
    <ol className="practice-steps" aria-label="プレビューで確かめること">
      {challenge.previewSteps.map(step => <li key={step}><MaterialText>{step}</MaterialText></li>)}
    </ol>
  )
}

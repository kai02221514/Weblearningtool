import type { QuizChoice } from '../features/quiz/types'
import { MaterialText } from './MaterialText'
import './quiz-content.css'

// The experiment puts its example on the lines after the question.
// Older quizzes wrap that same example in a Markdown code fence.
export function QuizPrompt({ prompt }: { prompt: string }) {
  const [question, ...lines] = prompt.split('\n')
  const source = lines.join('\n').replace(/^\n```(?:html|css)\n([\s\S]+)\n```$/, '$1')
  return (
    <>
      <MaterialText>{question}</MaterialText>
      {source && <pre className="quiz-source"><code>{source}</code></pre>}
    </>
  )
}

export function QuizChoiceText({ choice }: { choice: QuizChoice }) {
  if (choice.presentation === 'text') return choice.label
  return <code className={choice.label.includes('\n') ? 'quiz-source' : 'quiz-inline-code'}>{choice.label}</code>
}

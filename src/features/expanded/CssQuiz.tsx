import { useLayoutEffect, useRef, useState } from 'react'
import { MaterialText } from '../../components/MaterialText'
import { QuizChoiceText, QuizPrompt } from '../../components/QuizContent'
import { resolveExperimentQuiz } from '../quiz/experimentQuizCatalog'
import {
  createEmptyQuizAnswerState, getQuizQuestionAnswer, gradeQuizUiAnswerState,
  isQuizReadyToSubmit, setQuizQuestionAnswer, type QuizUiAnswerState,
} from '../quiz/quizUiModel'
import type { QuizDefinition, SingleChoiceQuestion } from '../quiz/types'
import { pages } from './model'

const items = [
  {
    review: 'select',
    prompt: '次のHTMLに `.news { color: navy; }` を適用すると、どの文字が紺色になりますか？\n<p id="news">休館日</p>\n<p class="news">新着図書</p>',
    answers: ['「休館日」だけ', '「新着図書」だけ', '「休館日」と「新着図書」の両方'],
    key: 1,
    why: '`.news` の先頭のドットは、クラス名で要素を選ぶ印です。`class="news"` が付いた「新着図書」だけが紺色になります。`id="news"` の「休館日」を選ぶには `#news` を使います。',
  },
  {
    review: 'width',
    prompt: '次のCSSを適用した `<div class="card">` の幅は、左右の枠線を含めて何pxですか？\n.card {\n  box-sizing: content-box;\n  width: 80px;\n  padding: 8px;\n  border: 2px solid navy;\n}',
    answers: ['80px', '96px', '100px'],
    key: 2,
    why: '`content-box` を指定すると、`width` は内容の幅を表します。内容の幅80pxに、左右の内側の余白（8pxずつ）と枠線（2pxずつ）を足すと、全体の幅は 80 + 16 + 4 = 100px です。',
  },
  {
    review: 'flex',
    prompt: '二つのボタンを横に並べます。`gap: 12px` で空きができるのはどこですか？\n<div class="row">\n  <button>戻る</button>\n  <button>次へ</button>\n</div>\n<style>\n  .row { display: flex; gap: 12px; }\n</style>',
    answers: ['「戻る」と「次へ」の間', '「戻る」の左と「次へ」の右', '各ボタンの文字と枠線の間'],
    key: 0,
    why: '`gap` は隣り合う要素の間に空きを作ります。ここでは二つのボタンの間だけが12px空きます。ボタンの文字と枠線の間を広げるには、ボタンに `padding` を指定します。',
  },
] as const

// Use the existing scoring contract without changing the published questions.
const base = resolveExperimentQuiz('css-811')!
const quiz: QuizDefinition = {
  ...base,
  questionSetVersion: 'quiz-css-811/v2.0',
  sourceDocumentPath: 'src/features/expanded/CssQuiz.tsx',
  questions: items.map(({ review, prompt, answers, key, why }): SingleChoiceQuestion => ({
    nodeId: base.nodeId, questionId: 'expanded-css-' + review, type: 'single-choice', difficulty: '基礎',
    prompt, explanation: why, sourceReference: 'expanded.html#' + review,
    choices: answers.map((label, i) => ({ label, id: 'choice-' + i, presentation: 'text' as const })),
    correctChoiceId: 'choice-' + key, correctAnswer: answers[key], acceptedAnswers: [],
    mainReviewNodeId: base.nodeId, relatedPrerequisiteNodeIds: [], researchMetadata: { notes: [] },
  })),
}

export type CssQuizDraft = { answers: QuizUiAnswerState; graded: boolean }
const initial: CssQuizDraft = { answers: createEmptyQuizAnswerState(quiz), graded: false }

export function CssQuiz({ onComplete, onDashboard, review, draft, onDraft }: {
  onComplete: () => void
  onDashboard: () => void
  review: (target: string) => void
  draft?: CssQuizDraft
  onDraft?: (draft: CssQuizDraft) => void
}) {
  const [local, setLocal] = useState(initial)
  const { answers, graded } = draft ?? local
  const save = onDraft ?? setLocal
  const result = graded ? gradeQuizUiAnswerState(quiz, answers) : undefined
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { heading.current?.focus() }, [graded])

  return <main className="course lab">
    <h1 id="course-heading" ref={heading} tabIndex={-1}>第5章 CSSの確認テスト</h1>
    {result
      ? <p role="status">{result.maxScore}問中{result.score}問正解。{result.passed ? '合格です。' : '解説を読んで、もう一度挑戦しましょう。'}</p>
      : <p>各問で答えを一つ選んでください。{quiz.maxScore}問中{quiz.passScore}問以上の正解で合格です。</p>}
    {quiz.questions.map((question, index) => {
      const answer = getQuizQuestionAnswer(answers, question)
      const target = items[index].review
      return <section key={question.questionId}>
        <h2>第{index + 1}問</h2>
        <div id={question.questionId}><QuizPrompt prompt={question.prompt} /></div>
        <div role="radiogroup" aria-labelledby={question.questionId}>
          {question.choices.map(choice => <label className="lab-choice" key={choice.id}>
            <input type="radio" name={question.questionId} disabled={graded}
              checked={answer?.type === 'single-choice' && answer.choiceId === choice.id}
              onChange={() => save({ answers: setQuizQuestionAnswer(answers, question, choice.id), graded: false })} />
            <QuizChoiceText choice={choice} />
          </label>)}
        </div>
        {result && <>
          <p><strong>{result.questionResults[index].isCorrect ? '正解です。' : '正解は' + question.correctAnswer + 'です。'}</strong></p>
          <p><MaterialText>{question.explanation}</MaterialText></p>
          <button type="button" onClick={() => review(target)}>復習する · {pages.find(p => p.id === target)?.title}</button>
        </>}
      </section>
    })}
    <div className="lab-actions">
      <button type="button" onClick={onDashboard}>目次に戻る</button>
      {result
        ? result.passed
          ? <button className="solid" type="button" onClick={onComplete}>実践課題へ進む</button>
          : <button className="solid" type="button" onClick={() => save(initial)}>もう一度解く</button>
        : <button className="solid" type="button" disabled={!isQuizReadyToSubmit(quiz, answers)}
          onClick={() => save({ answers, graded: true })}>結果を見る</button>}
    </div>
  </main>
}

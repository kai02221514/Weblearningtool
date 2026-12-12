import { expect, it } from 'vitest'
import { EXPERIMENT_NODE_IDS, type ExperimentNodeId } from '../../domain/experimentCurriculum'
import { gradeQuizQuestion, gradeQuizSubmission } from './grading'
import { resolveQuizByNodeId } from './quizUiModel'

// Answers from the lesson audit, independent of choice IDs and display order.
const answers: Record<ExperimentNodeId, [string, string, string]> = {
  'html-800': ['「消す」と書いたボタンを置く', 'CSS', '押すと一覧に入力した用事が増える'],
  'html-810': ['一行目が見出し、二行目が段落', '用事メモ', '<p><strong>本</strong>を返す</p>'],
  'html-840': ['ul', '</li> と </ul> の間', '<ol> と </ol>'],
  'html-880': ['memo-text', 'day', 'type="submit" のボタンだけ'],
  'css-811': ['.memo', 'セミコロン（;）', '「追加」ボタンだけ'],
  'js-810': ['"#memo-text"', 'field.value', '探した時点で条件に合う要素がない'],
  'js-820': ['フォームの submit', 'showHint', '同じページにとどまり、3回になる'],
  'js-830': ['data.get("plan")', '本␣を返す', 'item.textContent = text;'],
}

it('versions the two revised introductory quizzes independently of the six unchanged units', () => {
  expect(EXPERIMENT_NODE_IDS.map(id => resolveQuizByNodeId(id)?.questionSetVersion)).toEqual([
    'quiz-html-800/v1.2', 'quiz-html-810/v1.2', 'quiz-html-840/v1.1', 'quiz-html-880/v1.1',
    'quiz-css-811/v1.1', 'quiz-js-810/v1.1', 'quiz-js-820/v1.1', 'quiz-js-830/v1.1',
  ])
})

it('lets the learner answer the introductory quiz without recognizing HTML tags', () => {
  const questions = resolveQuizByNodeId('html-800')!.questions
  expect(JSON.stringify(questions)).not.toMatch(/<\/?[a-z]|見出し|段落|タグ/)
})

it.each(EXPERIMENT_NODE_IDS)('%s grades only the lesson answer and keeps the two-of-three threshold', nodeId => {
  const quiz = resolveQuizByNodeId(nodeId)!
  expect(quiz.questions).toHaveLength(3)

  const selections = quiz.questions.map((question, index) => {
    expect(question.questionId).toBe(`${nodeId}-q${index + 1}`)
    expect(question.type).toBe('single-choice')
    expect(question.choices).toHaveLength(3)
    expect(new Set(question.choices.map(choice => choice.label)).size).toBe(3)
    const expected = answers[nodeId][index]
    expect(question.correctAnswer).toBe(expected)
    const submission = (choiceId: string) => ({ type: 'single-choice' as const, questionId: question.questionId, choiceId })
    for (const choice of question.choices) {
      expect(gradeQuizQuestion(question, submission(choice.id)).isCorrect).toBe(choice.label === expected)
    }
    const correct = question.choices.findIndex(choice => choice.label === expected)
    expect(correct).toBeGreaterThanOrEqual(0)
    return {
      correct,
      right: submission(question.choices[correct].id),
      wrong: submission(question.choices[(correct + 1) % 3].id),
    }
  })

  // Repeating a single position must not suffice to pass any unit.
  expect(new Set(selections.map(selection => selection.correct)).size).toBe(3)
  for (const score of [1, 2, 3]) {
    const submission = selections.map(({ right, wrong }, index) => index < score ? right : wrong)
    expect(gradeQuizSubmission(quiz, { quizId: quiz.quizId, answers: submission }))
      .toMatchObject({ score, passed: score >= 2, maxScore: 3, passScore: 2, questionSetVersion: quiz.questionSetVersion })
  }
})

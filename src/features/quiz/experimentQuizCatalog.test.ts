import { expect, it } from 'vitest'
import { EXPERIMENT_NODE_IDS, type ExperimentNodeId } from '../../domain/experimentCurriculum'
import { gradeQuizQuestion, gradeQuizSubmission } from './grading'
import { resolveQuizByNodeId } from './quizUiModel'

// Answers from the lesson audit, independent of choice IDs and display order.
const answers: Record<ExperimentNodeId, [string, string, string]> = {
  'html-800': ['<p> と </p> の間', 'CSS', '押したときに用事を一覧に加える'],
  'html-810': ['body の中', '用事メモ', '<p><strong>本</strong>を返す</p>'],
  'html-840': ['ul', '</li> と </ul> の間', '<ol> と </ol>'],
  'html-880': ['memo-text', 'day', 'type="submit" のボタンだけ'],
  'css-811': ['.memo', 'セミコロン（;）', '「追加」ボタンだけ'],
  'js-810': ['"#memo-text"', 'field.value', '探した時点で条件に合う要素がない'],
  'js-820': ['フォームの submit', 'showHint', '同じページにとどまり、3回になる'],
  'js-830': ['data.get("plan")', '本␣を返す', 'item.textContent = text;'],
}

it.each(EXPERIMENT_NODE_IDS)('%s grades only the lesson answer and keeps the two-of-three threshold', nodeId => {
  const quiz = resolveQuizByNodeId(nodeId)!
  expect(quiz.questionSetVersion).toBe(`quiz-${nodeId}/v1.1`)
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

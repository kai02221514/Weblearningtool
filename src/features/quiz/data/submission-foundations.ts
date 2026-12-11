import type { MvpNodeId } from '../../../domain/mvpScope'
import type { QuizDefinition, SingleChoiceQuestion } from '../types'

const sourceDocumentPath = 'docs/content/pilot-quiz-prototype.md'

export function choiceQuestion(
  nodeId: MvpNodeId,
  number: number,
  prompt: string,
  labels: readonly [string, string, string],
  correctIndex: 0 | 1 | 2,
  explanation: string,
  relatedPrerequisiteNodeIds: readonly MvpNodeId[],
  reviewNote = 'D-032の提出版。研究者本人が提示された内容を確認済み。',
): SingleChoiceQuestion {
  const questionId = `${nodeId}-q${number}`
  const choices = labels.map((label, index) => ({
    id: `choice-${index + 1}`,
    label,
    presentation: 'text' as const,
  }))

  return {
    questionId,
    nodeId,
    sourceReference: `${sourceDocumentPath}#${questionId}`,
    type: 'single-choice',
    difficulty: '基礎',
    prompt,
    choices,
    correctChoiceId: choices[correctIndex].id,
    correctAnswer: labels[correctIndex],
    acceptedAnswers: [],
    explanation,
    mainReviewNodeId: nodeId,
    relatedPrerequisiteNodeIds,
    researchMetadata: { notes: [reviewNote] },
  }
}

export const html000Quiz = {
  quizId: 'quiz-html-000',
  nodeId: 'html-000',
  questionSetVersion: 'quiz-html-000/v0.1',
  passScore: 2,
  maxScore: 3,
  sourceDocumentPath,
  questions: [
    choiceQuestion('html-000', 1, '文書の構造や意味を表すのはどれですか。',
      ['HTML', 'CSS', 'JavaScript'], 0,
      'HTMLは見出しや段落など、文書の構造と意味を表します。', []),
    choiceQuestion('html-000', 2, '見出しの文字色を指定するのはどれですか。',
      ['HTML', 'CSS', 'JavaScript'], 1,
      'CSSは色や文字サイズなど、見た目を指定するために使います。', []),
    choiceQuestion('html-000', 3, 'ボタンを押したときに表示内容を切り替える処理を書くのはどれですか。',
      ['HTML', 'CSS', 'JavaScript'], 2,
      'JavaScriptは操作に応じて表示を切り替える処理などに使えます。', []),
  ],
} satisfies QuizDefinition

export const html020Quiz = {
  quizId: 'quiz-html-020',
  nodeId: 'html-020',
  questionSetVersion: 'quiz-html-020/v0.1',
  passScore: 2,
  maxScore: 3,
  sourceDocumentPath,
  questions: [
    choiceQuestion('html-020', 1, '<p>こんにちは</p>の中で、内容に当たる部分はどれですか。',
      ['<p>', 'こんにちは', '</p>'], 1,
      '開始タグと終了タグの間にある「こんにちは」が内容です。', ['html-010']),
    choiceQuestion('html-020', 2, '段落の開始タグ<p>に対応する終了タグはどれですか。',
      ['<p>', '<hr>', '</p>'], 2,
      '終了タグはタグ名の前に斜線が付くため、段落は</p>で閉じます。', ['html-010']),
    choiceQuestion('html-020', 3, '話題の区切りを表すhr要素の書き方はどれですか。',
      ['<hr>', '<hr></hr>', '</hr>'], 0,
      'hrは内容や終了タグを持たないvoid要素で、<hr>だけを書きます。', ['html-010']),
  ],
} satisfies QuizDefinition

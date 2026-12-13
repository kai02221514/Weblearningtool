// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DiagnosisAnswers, StoredDiagnosis } from '../supabase/functions/_shared/diagnosis'
import App from './App'
import { resolvePilotQuizByNodeId } from './features/quiz/quizUiModel'
import { getDiagnosis, saveDiagnosis, signin, signup } from './utils/auth'
import { loadCompletedNodes } from './utils/learningProgress'
import { savePracticeReview } from './utils/learningRecords'

vi.mock('../supabase/functions/_shared/sessionLogout', () => ({ revokeLocalSession: async () => true }))

vi.mock('./utils/metacognition', () => ({
  loadMetacognition: vi.fn(async () => []),
  completeUnitWithMetacognition: vi.fn(async () => null),
}))

vi.mock('./utils/experimentProgress', async importOriginal => {
  const actual = await importOriginal<typeof import('./utils/experimentProgress')>()
  return {
    ...actual,
    loadExperimentProgress: vi.fn(async () => { throw new actual.ExperimentAccessError(403) }),
  }
})

const persistence = vi.hoisted(() => ({ enabled: false }))

vi.mock('./utils/learningProgress', () => ({
  get learningProgressEnabled() { return persistence.enabled },
  loadCompletedNodes: vi.fn(async () => []),
}))

vi.mock('./utils/learningRecords', async importOriginal => ({
  ...await importOriginal<typeof import('./utils/learningRecords')>(),
  loadLearningRecords: vi.fn(async () => ({ practiceReviews: [], reflections: [] })),
  savePracticeReview: vi.fn(),
}))

vi.mock('./components/ui/select', async () => {
  const React = await import('react')

  function SelectTrigger() {
    return null
  }

  function SelectContent() {
    return null
  }

  function SelectItem() {
    return null
  }

  function SelectValue() {
    return null
  }

  function Select({ children, value, onValueChange }: any) {
    const directChildren = React.Children.toArray(children)
    const trigger = directChildren.find(
      child => React.isValidElement(child) && child.type === SelectTrigger,
    ) as React.ReactElement<any> | undefined
    const content = directChildren.find(
      child => React.isValidElement(child) && child.type === SelectContent,
    ) as React.ReactElement<any> | undefined
    const items = React.Children.toArray(content?.props.children).filter(
      item => React.isValidElement(item) && item.type === SelectItem,
    ) as React.ReactElement<any>[]

    return (
      <select
        id={trigger?.props.id}
        value={value}
        onChange={event => onValueChange(event.target.value)}
      >
        <option value="">選択してください</option>
        {items.map(item => (
          <option key={item.props.value} value={item.props.value}>
            {item.props.children}
          </option>
        ))}
      </select>
    )
  }

  return { Select, SelectContent, SelectItem, SelectTrigger, SelectValue }
})

vi.mock('./utils/auth', async importOriginal => {
  const actual = await importOriginal<typeof import('./utils/auth')>()
  return {
    ...actual,
    getDiagnosis: vi.fn(),
    saveDiagnosis: vi.fn(),
    signin: vi.fn(),
    signup: vi.fn(),
  }
})

const mockedGetDiagnosis = vi.mocked(getDiagnosis)
const mockedSaveDiagnosis = vi.mocked(saveDiagnosis)
const mockedSignin = vi.mocked(signin)
const mockedSignup = vi.mocked(signup)

const beginnerAnswers: DiagnosisAnswers = {
  programming_experience: 'no',
  rule_confidence: 'none',
  knowledge_concept: 'unknown',
}

const experiencedAnswers: DiagnosisAnswers = {
  programming_experience: 'yes',
  rule_confidence: 'confident',
  knowledge_concept: 'structure_style',
}

function storedDiagnosis(answers: DiagnosisAnswers): StoredDiagnosis {
  return {
    answers,
    diagnosisVersion: 'diagnosis-k/v1',
    completedAt: '2026-09-06T00:00:00.000Z',
    updatedAt: '2026-09-06T00:00:00.000Z',
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

async function signIn(submissionMode = false) {
  const user = userEvent.setup()
  render(<App submissionMode={submissionMode} />)
  await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
  await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
  await user.click(screen.getByRole('button', { name: 'ログインする' }))
  return user
}

async function selectSurveyAnswer(
  user: ReturnType<typeof userEvent.setup>,
  question: string,
  answer: string,
) {
  const trigger = screen.getByRole('combobox', { name: question })
  await user.selectOptions(trigger, within(trigger).getByRole('option', { name: answer }))
  expect((trigger as HTMLSelectElement).selectedOptions[0]?.textContent).toBe(answer)
}

async function answerVisibleSurvey(user: ReturnType<typeof userEvent.setup>) {
  await selectSurveyAnswer(user, 'プログラミングを行ったことはありますか？', 'いいえ')
  await selectSurveyAnswer(user, 'HTML/CSSのルール理解', 'ほとんど分からない')
  await selectSurveyAnswer(user, 'HTML/CSSの概念理解', 'よく分からない')
}

function expectDashboardAbsent() {
  expect(screen.queryByText('現在のおすすめルート')).toBeNull()
}

function expectSurveyAnswersRetained() {
  const expectedAnswers = [
    ['プログラミングを行ったことはありますか？', 'no'],
    ['HTML/CSSのルール理解', 'none'],
    ['HTML/CSSの概念理解', 'unknown'],
  ] as const

  for (const [question, value] of expectedAnswers) {
    expect((screen.getByRole('combobox', { name: question }) as HTMLSelectElement).value)
      .toBe(value)
  }
}

function expectExperiencedRoute() {
  const recommendation = screen.getByTestId('route-recommendation-html-010')
  expect(within(recommendation).getByText('HTML基本骨格(doctype / html / head / body)')).not.toBeNull()
  expect(within(recommendation).getByTestId('primary-recommendation-reason').textContent)
    .toContain('経験とHTML・CSSの理解についての回答')
  expect(recommendation.textContent).not.toContain('DG-RULE-3')
}

async function openHtml010Practice(
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.click(screen.getByRole('button', { name: 'この単元を始める' }))

  expect(screen.getByRole('navigation', { name: '単元の学習段階' }).textContent)
    .toContain('教材')
  expect(screen.getByRole('tab', { name: 'スライド形式', selected: true })).not.toBeNull()
  expect(screen.getByRole('heading', { name: '3.1 最小のHTML文書' })).not.toBeNull()
  await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
  await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

  await user.click(screen.getByLabelText(/<body>/))
  await user.click(screen.getByRole('button', { name: '次の問題' }))
  await user.click(screen.getByRole('radio', {
    name: /^1\. <!DOCTYPE html>/,
  }))
  await user.click(screen.getByRole('button', { name: '次の問題' }))
  await user.type(screen.getByPlaceholderText('回答を入力'), 'body')
  await user.click(screen.getByRole('button', { name: '結果を見る' }))

  expect(await screen.findByText('合格おめでとうございます！')).not.toBeNull()
  await user.click(screen.getByRole('button', { name: '合格済み：実践課題へ進む' }))
}

async function completeHtml010CycleToConfirmation(
  user: ReturnType<typeof userEvent.setup>,
) {
  await openHtml010Practice(user)
  const practiceCode = `<!DOCTYPE html>\n<html>\n  <head><title>自己紹介</title></head>\n  <body><p>こんにちは</p></body>\n</html>`
  fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
    target: { value: practiceCode },
  })
  await user.click(screen.getByRole('button', { name: '条件を確認' }))
  await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
  await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))

  expect(screen.getByRole('navigation', { name: '単元の学習段階' }).textContent)
    .toContain('振り返り')
  await user.click(screen.getByRole('radio', { name: 'ヒントや例を見ながらできた' }))
  await user.type(screen.getByLabelText('どこで、なぜつまずきましたか？'), '合成した振り返り')
  await user.type(screen.getByLabelText('次に試すこと・行動計画'), '次は字下げを確認する')
  await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
}

describe('authenticated diagnosis flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockedSignin.mockResolvedValue({
      success: true,
      accessToken: 'synthetic-access-token',
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'synthetic@example.invalid',
      displayName: '合成利用者',
    })
  })

  afterEach(() => {
    persistence.enabled = false
    cleanup()
  })

  it('replaces an incompatible diagnosis, skips only the introduction and preserves earlier completions', async () => {
    mockedGetDiagnosis.mockResolvedValueOnce({ status: 'incomplete', reason: 'incompatible' })
    vi.mocked(loadCompletedNodes).mockResolvedValueOnce(['html-810'])
    const answers = { programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct' } as const
    mockedSaveDiagnosis.mockResolvedValueOnce({ ...storedDiagnosis(answers), diagnosisVersion: 'diagnosis-k/v2' })
    const user = userEvent.setup()
    render(<App curriculum="experiment-v1" experimentMode />)
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'ログインする' }))
    expect(await screen.findByText(/もう一度3問/)).toBeTruthy()
    expect(mockedGetDiagnosis).toHaveBeenCalledWith('synthetic-access-token', true)
    expectDashboardAbsent()
    await selectSurveyAnswer(user, 'プログラミングを行ったことはありますか？', 'はい')
    await selectSurveyAnswer(user, 'HTMLのタグやCSSの指定の書き方を、どのくらい理解していますか？', '一部は理解している')
    await selectSurveyAnswer(user, 'HTML・CSS・JavaScriptの役割', 'CSS → JavaScript → HTML')
    await user.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
    expect(mockedSaveDiagnosis).toHaveBeenCalledWith(answers, 'synthetic-access-token')
    expect(await screen.findByTestId('route-recommendation-html-840')).toBeTruthy()
    expect(screen.getByTestId('learning-node-html-800').textContent).toContain('診断でスキップ')
    expect(within(screen.getByTestId('learning-node-html-810')).getByText('完了')).toBeTruthy()
  })

  it('turns a newly selected concept into a recommendation after unit completion', async () => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'complete', diagnosis: storedDiagnosis(experiencedAnswers) })
    const user = await signIn()
    await screen.findByTestId('route-recommendation-html-010')
    await openHtml010Practice(user)
    fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
      target: { value: '<!DOCTYPE html><html><head><title>例</title></head><body><p>本文</p></body></html>' },
    })
    await user.click(screen.getByRole('button', { name: '条件を確認' }))
    await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
    await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
    await user.click(screen.getByRole('checkbox', { name: 'headにはページ情報、bodyには画面に表示する内容を書く' }))
    await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
    await user.click(screen.getByRole('button', { name: '学習一覧で次の推薦を見る' }))
    const candidate = screen.getByTestId('route-recommendation-html-010')
    expect(within(candidate).getByText(/振り返りで選んだ「headにはページ情報/)).toBeTruthy()
    expect(screen.getByTestId('dashboard-session-progress').getAttribute('data-completed-count')).toBe('1')

    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'ログインする' }))
    expect((await screen.findByTestId('route-recommendation-html-010')).textContent).not.toContain('振り返りで選んだ')
  })

  it.each([false, true])('saves the newest practice check after reopening the unit (earlier save fails: %s)', async olderFails => {
    persistence.enabled = true
    mockedGetDiagnosis.mockResolvedValue({ status: 'complete', diagnosis: storedDiagnosis(experiencedAnswers) })
    const older = deferred<void>()
    const newer = deferred<void>()
    const save = vi.mocked(savePracticeReview)
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(newer.promise)
    const user = await signIn()
    await screen.findByTestId('route-recommendation-html-010')
    await openHtml010Practice(user)

    const valid = '<!DOCTYPE html><html><head><title>自己紹介</title></head><body><p>こんにちは</p></body></html>'
    const checkCode = async (code: string) => {
      fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), { target: { value: code } })
      await user.click(screen.getByRole('button', { name: '条件を確認' }))
    }
    await checkCode(valid.replace('</body>', ''))
    expect(save).toHaveBeenNthCalledWith(1, 'synthetic-access-token', 'html-010', ['E_HTML_MISSING_CLOSING_TAG'])
    await user.click(screen.getByRole('button', { name: '保存を確認せず学習一覧へ戻る' }))

    const unit = await screen.findByTestId('learning-node-html-010')
    await user.click(within(unit).getByRole('button', { name: '教材から開く' }))
    await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
    await user.click(screen.getByRole('button', { name: '合格済み：実践課題へ進む' }))
    await checkCode(valid)
    expect(screen.getByText('チェック結果を保存しています…')).toBeTruthy()
    expect(save).toHaveBeenCalledTimes(1)

    await act(async () => {
      if (olderFails) older.reject(new Error('Synthetic review save failure'))
      else older.resolve(undefined)
    })
    expect(save).toHaveBeenNthCalledWith(2, 'synthetic-access-token', 'html-010', [])
    expect(screen.getByText('チェック結果を保存しています…')).toBeTruthy()
    await act(async () => newer.resolve(undefined))
    expect(await screen.findByText('最後に確認したチェック結果を保存しました。')).toBeTruthy()
  })

  it('reviews a passed quiz and the completed code without losing a practice or reflection draft', async () => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'complete', diagnosis: storedDiagnosis(experiencedAnswers) })
    const user = await signIn()
    await screen.findByTestId('route-recommendation-html-010')
    await openHtml010Practice(user)
    const editor = screen.getByPlaceholderText('HTMLコードをここに入力...')
    const code = '<!DOCTYPE html><html><head><title>自己紹介</title></head><body><p>編集中</p></body></html>'
    fireEvent.change(editor, { target: { value: code } })
    expect(fireEvent.keyDown(editor, { key: 'ArrowLeft', shiftKey: true })).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: '確認テストを見返す' }))
    const review = within(await screen.findByRole('dialog'))
    expect(review.getByText(/合格時の回答と解説/)).toBeTruthy()
    expect(review.getAllByText(/あなたの回答/)).toHaveLength(3)
    expect(review.queryByRole('button', { name: /受験/ })).toBeNull()
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(review.getByRole('tab', { name: 'スライド形式' })).toBeTruthy()
    await user.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByDisplayValue(code)).toBe(editor)
    await user.click(screen.getByRole('button', { name: '条件を確認' }))
    await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
    await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
    const draft = screen.getByLabelText('どこで、なぜつまずきましたか？')
    await user.type(draft, '見出しの区別')
    await user.click(screen.getByRole('button', { name: '実践課題を見返す' }))
    const snapshot = within(await screen.findByRole('dialog'))
    expect(snapshot.getByLabelText('完了時のコード').textContent).toBe(code)
    expect(snapshot.queryByRole('button', { name: '条件を確認' })).toBeNull()
    await user.click(snapshot.getByRole('button', { name: '振り返りに戻る' }))
    expect(screen.getByDisplayValue('見出しの区別')).toBe(draft)
  })

  it('reopens a practice draft from the learning list without retaking a passed quiz', async () => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'complete', diagnosis: storedDiagnosis(experiencedAnswers) })
    const user = await signIn()
    await screen.findByTestId('route-recommendation-html-010')
    await openHtml010Practice(user)
    const draft = '<!DOCTYPE html><html><head><title>途中</title></head><body><p>編集中</p></body></html>'
    fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), { target: { value: draft } })

    await user.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
    const unit = await screen.findByTestId('learning-node-html-010')
    await user.click(within(unit).getByRole('button', { name: '教材から開く' }))
    await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
    await user.click(screen.getByRole('button', { name: '合格済み：実践課題へ進む' }))
    expect((screen.getByPlaceholderText('HTMLコードをここに入力...') as HTMLTextAreaElement).value).toBe(draft)
  })

  it.each([true, false])('applies nesting review during the first four units (submission mode: %s)', async (submissionMode) => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'complete', diagnosis: storedDiagnosis(beginnerAnswers) })
    const user = await signIn(submissionMode)
    await screen.findByTestId('route-recommendation-html-000')
    const lockedRecommendation = within(screen.getByTestId('route-recommendation-html-010'))
    expect(lockedRecommendation.getByTestId('route-prerequisite').textContent).toContain('HTMLとは何か')
    expect(lockedRecommendation.queryByRole('button')).toBeNull()

    const units = [
      ['html-000', '<h1>自己紹介</h1><p>こんにちは</p>'],
      ['html-010', '<p>こんにちは</p>'],
      ['html-020', '<p>お知らせ</p><hr><p>次の話題です。</p>'],
      ['html-021', '<p><strong>重要</strong>なお知らせです。</p>'],
    ] as const
    for (const [nodeId, body] of units) {
      const recommendation = await screen.findByTestId(`route-recommendation-${nodeId}`)
      await user.click(within(recommendation).getByRole('button', { name: 'この単元を始める' }))
      await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
      await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

      const quiz = resolvePilotQuizByNodeId(nodeId)
      if (!quiz) throw new Error(`Missing quiz for ${nodeId}`)
      for (const [index, question] of quiz.questions.entries()) {
        if (question.type === 'single-choice') {
          const choiceIndex = question.choices.findIndex(choice => choice.id === question.correctChoiceId)
          await user.click(screen.getAllByRole('radio')[choiceIndex])
        } else {
          fireEvent.change(screen.getByPlaceholderText('回答を入力'), { target: { value: question.correctAnswer } })
        }
        await user.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
      }
      await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
      if (nodeId === 'html-021') {
        await user.click(screen.getByRole('button', { name: '条件を確認' }))
        await user.click(screen.getByRole('button', { name: submissionMode ? '推薦を確認する' : '学習一覧へ戻る' }))
        const review = await screen.findByTestId('route-recommendation-html-021')
        expect(review.textContent).not.toContain('ERROR_REMEDIATION')
        expect(review.textContent).toContain('内側の要素から閉じる順序')
        expect(review.textContent).not.toContain('html-040')
        if (submissionMode) {
          expect(screen.queryByTestId('route-recommendation-html-040')).toBeNull()
        } else {
          expect(review.textContent).toContain('候補の「リスト基礎')
        }

        await user.click(within(review).getByRole('button', { name: 'この単元を開く' }))
        await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
        await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
        await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
      }
      fireEvent.change(screen.getByPlaceholderText('HTMLコードをここに入力...'), {
        target: { value: `<!DOCTYPE html><html><head><title>確認</title></head><body>${body}</body></html>` },
      })
      await user.click(screen.getByRole('button', { name: '条件を確認' }))
      await user.click(screen.getByRole('checkbox', { name: /プレビューを目視確認/ }))
      if (submissionMode) {
        await user.click(screen.getByRole('button', { name: '実践課題を完了して学習一覧へ' }))
      } else {
        await user.click(screen.getByRole('button', { name: '実践課題を完了して振り返りへ' }))
        if (nodeId === 'html-020') {
          await user.click(screen.getByRole('checkbox', { name: '入れ子構造(DOMツリーの基礎)' }))
        }
        await user.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
        await user.click(await screen.findByRole('button', { name: '学習一覧で次の推薦を見る' }))
        if (nodeId === 'html-020') {
          expect(screen.getByTestId('route-recommendation-html-021').textContent).toContain('振り返り')
        }
      }
    }

    expect(screen.getByTestId('dashboard-session-progress').getAttribute('data-completed-count')).toBe('4')
    expect(screen.getByTestId('dashboard-session-progress').getAttribute('data-quiz-count')).toBe('4')
    expect(screen.queryByText(/内側の要素から閉じる順序を復習/)).toBeNull()
    if (submissionMode) {
      expect(screen.getByTestId('route-status').textContent).toContain('提出版のHTML基礎4単元をすべて完了しました')
      expect(screen.queryByTestId('route-recommendation-html-040')).toBeNull()
      expect(screen.queryByTestId('route-recommendation-css-000')).toBeNull()
    } else {
      const attributeUnit = within(screen.getByTestId('learning-node-html-022'))
      await user.click(attributeUnit.getByRole('button', { name: '開始' }))
      await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
      await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))
      for (const [index, choice] of [0, 2, 1].entries()) {
        await user.click(screen.getAllByRole('radio')[choice])
        await user.click(screen.getByRole('button', { name: index === 2 ? '結果を見る' : '次の問題' }))
      }
      await user.click(await screen.findByRole('button', { name: '合格済み：実践課題へ進む' }))
      const confirm = screen.getByRole('checkbox', { name: /プレビューを目視確認/ }) as HTMLInputElement
      const editor = screen.getByPlaceholderText('HTMLコードをここに入力...') as HTMLTextAreaElement
      const starter = editor.value
      await user.click(screen.getByRole('button', { name: '条件を確認' }))
      expect(confirm.disabled).toBe(true)
      fireEvent.change(editor, { target: { value: starter + '\n  ' } })
      await user.click(screen.getByRole('button', { name: '条件を確認' }))
      expect(confirm.disabled).toBe(true)
      fireEvent.change(editor, { target: { value: starter.replace('#intro', '#contact') } })
      await user.click(screen.getByRole('button', { name: '条件を確認' }))
      expect(confirm.disabled).toBe(false)
    }
  }, 15_000)

  it('keeps the email after account creation and clearly returns to login', async () => {
    const creation = deferred<Awaited<ReturnType<typeof signup>>>()
    mockedSignup.mockReturnValue(creation.promise)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '新規アカウントを作成する' }))
    await user.type(screen.getByLabelText('ニックネーム'), '  合成利用者  ')
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'アカウントを作成する' }))

    expect((screen.getByRole('button', {
      name: 'アカウントを作成しています...',
    }) as HTMLButtonElement).disabled).toBe(true)
    creation.resolve({
      success: true,
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'synthetic@example.invalid',
      displayName: '合成利用者',
    })

    expect(await screen.findByRole('heading', { name: 'ログイン' })).not.toBeNull()
    expect(screen.getByText('アカウントを作成しました。ログインしてください。')).not.toBeNull()
    expect((screen.getByLabelText('メールアドレス') as HTMLInputElement).value)
      .toBe('synthetic@example.invalid')
    expect((screen.getByLabelText('パスワード') as HTMLInputElement).value).toBe('')
    expect(mockedSignup).toHaveBeenCalledWith({
      email: 'synthetic@example.invalid',
      password: 'synthetic-password',
      displayName: '合成利用者',
    })
  })

  it('offers account creation in participant mode only when enabled', async () => {
    const user = userEvent.setup()
    const view = render(<App experimentMode />)

    expect(screen.queryByRole('button', { name: '新規アカウントを作成する' })).toBeNull()

    view.rerender(<App experimentMode experimentSignupEnabled />)
    mockedSignup.mockResolvedValue({ success: true, emailConfirmationRequired: true })
    await user.click(screen.getByRole('button', { name: '新規アカウントを作成する' }))
    await user.type(screen.getByLabelText('ニックネーム'), '合成参加者')
    await user.type(screen.getByLabelText('メールアドレス'), 'participant@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'test-password')
    await user.click(screen.getByRole('button', { name: 'アカウントを作成する' }))

    expect(await screen.findByText(/確認メールのリンクを開いたあと/)).not.toBeNull()
    expect((screen.getByLabelText('メールアドレス') as HTMLInputElement).value)
      .toBe('participant@example.invalid')
    expect((screen.getByLabelText('パスワード') as HTMLInputElement).value).toBe('')
    expect(mockedSignup).toHaveBeenCalledWith({
      email: 'participant@example.invalid', password: 'test-password', displayName: '合成参加者',
    })
    expect(mockedSignin).not.toHaveBeenCalled()
  })

  it.each([true, false])('handles automatic sign-in after signup without email confirmation (success: %s)', async success => {
    const user = userEvent.setup()
    mockedSignup.mockResolvedValue({
      success: true, emailConfirmationRequired: false, userId: 'synthetic-user',
      displayName: '合成参加者', email: 'participant@example.invalid',
    })
    const signinResult = deferred<Awaited<ReturnType<typeof signin>>>()
    mockedSignin.mockReturnValueOnce(signinResult.promise)
    render(<App experimentMode experimentSignupEnabled />)

    await user.click(screen.getByRole('button', { name: '新規アカウントを作成する' }))
    await user.type(screen.getByLabelText('ニックネーム'), '合成参加者')
    await user.type(screen.getByLabelText('メールアドレス'), 'participant@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'test-password')
    await user.click(screen.getByRole('button', { name: 'アカウントを作成する' }))

    expect((await screen.findByRole<HTMLButtonElement>('button', {
      name: '作成したアカウントでログインしています…',
    })).disabled).toBe(true)
    expect(screen.getByRole('heading', { name: 'アカウント作成' })).toBeTruthy()
    expect(screen.queryByText(/アカウントを作成しました。.*ログインしてください/)).toBeNull()
    expect(mockedSignin).toHaveBeenCalledWith({
      email: 'participant@example.invalid', password: 'test-password',
    })

    if (success) {
      mockedGetDiagnosis.mockResolvedValueOnce({ status: 'incomplete', reason: 'missing' })
      await act(async () => signinResult.resolve({
        success: true, accessToken: 'synthetic-access-token', userId: 'synthetic-user',
        email: 'participant@example.invalid', displayName: '合成参加者',
      }))
      expect(await screen.findByRole('heading', { name: '初回診断（必須）' })).toBeTruthy()
    } else {
      await act(async () => signinResult.reject(new Error('ログインを確認できませんでした。')))
      expect(await screen.findByRole('heading', { name: 'ログイン' })).toBeTruthy()
      expect(screen.getByText(/アカウントを作成しました。.*ログインしてください/)).toBeTruthy()
      expect(screen.getByLabelText<HTMLInputElement>('メールアドレス').value).toBe('participant@example.invalid')
      expect(screen.getByLabelText<HTMLInputElement>('パスワード').value).toBe('')
    }
  })

  it('returns to manual sign-in after email confirmation and clears the token fragment', () => {
    window.history.replaceState(null, '', '/?source=test#type=signup&access_token=synthetic')
    try {
      render(<App experimentMode experimentSignupEnabled />)
      expect(screen.getByText('メールアドレスを確認しました。ログインしてください。')).not.toBeNull()
      expect(window.location.hash).toBe('')
      expect(window.location.search).toBe('?source=test')
      expect(mockedSignin).not.toHaveBeenCalled()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  })

  it('rejects a whitespace-only display name before signup', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '新規アカウントを作成する' }))
    await user.type(screen.getByLabelText('ニックネーム'), '   ')
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'アカウントを作成する' }))

    expect((await screen.findByRole('alert')).textContent)
      .toContain('ニックネームは改行・制御文字を含まない1〜50文字')
    expect(mockedSignup).not.toHaveBeenCalled()
  })

  it('keeps Dashboard hidden while loading and sends a missing diagnosis to Survey', async () => {
    const diagnosis = deferred<Awaited<ReturnType<typeof getDiagnosis>>>()
    mockedGetDiagnosis.mockReturnValue(diagnosis.promise)

    await signIn()

    expect(await screen.findByText('保存済み診断を確認しています...')).not.toBeNull()
    expectDashboardAbsent()

    diagnosis.resolve({ status: 'incomplete', reason: 'missing' })

    expect(await screen.findByRole('heading', { name: '初回診断（必須）' })).not.toBeNull()
    expectDashboardAbsent()
  })

  it('sends an incompatible diagnosis to Survey without showing Dashboard', async () => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'incomplete', reason: 'incompatible' })

    await signIn()

    expect(await screen.findByRole('heading', { name: '初回診断（必須）' })).not.toBeNull()
    expectDashboardAbsent()
  })

  it('shows a retryable retrieval error and restores a compatible diagnosis on retry', async () => {
    mockedGetDiagnosis
      .mockRejectedValueOnce(new Error('診断状態を取得できませんでした'))
      .mockResolvedValueOnce({ status: 'complete', diagnosis: storedDiagnosis(experiencedAnswers) })

    const user = await signIn()

    expect(await screen.findByText('診断状態を取得できませんでした')).not.toBeNull()
    expectDashboardAbsent()

    await user.click(screen.getByRole('button', { name: 'もう一度確認する' }))

    expect(await screen.findByText('現在のおすすめルート')).not.toBeNull()
    expect(screen.getByTestId('dashboard-notice').textContent)
      .toContain('保存済み診断を読み込み、その回答から推薦ルートを再生成しました')
    expectExperiencedRoute()
    expect(mockedGetDiagnosis).toHaveBeenCalledTimes(2)
    expect(mockedGetDiagnosis).toHaveBeenNthCalledWith(2, 'synthetic-access-token')
    await user.click(screen.getByRole('button', { name: '診断に回答・再回答' }))
    expect(screen.getByRole('heading', { name: '診断に再回答する' })).not.toBeNull()
    expect(screen.getByRole('combobox', { name: 'プログラミングを行ったことはありますか？' }).textContent)
      .toContain('はい')
    expect((screen.getByRole('combobox', { name: 'HTML/CSSのルール理解' }) as HTMLButtonElement).textContent)
      .not.toContain('自信の度合いを選択してください')
    expect((screen.getByRole('combobox', { name: 'HTML/CSSの概念理解' }) as HTMLButtonElement).textContent)
      .not.toContain('考え方として最も近いものを選択してください')
    await user.click(screen.getByRole('button', { name: '変更せず学習一覧へ戻る' }))
    expectExperiencedRoute()
    expect(mockedSaveDiagnosis).not.toHaveBeenCalled()
  })

  it('clears populated learning state on return and restores only diagnosis after login', async () => {
    mockedGetDiagnosis.mockResolvedValue({
      status: 'complete',
      diagnosis: storedDiagnosis(experiencedAnswers),
    })

    const user = await signIn()

    expect(await screen.findByText('現在のおすすめルート')).not.toBeNull()
    expectExperiencedRoute()

    await completeHtml010CycleToConfirmation(user)
    expect(await screen.findByRole('heading', { name: /HTML基本骨格.*を完了しました/ })).not.toBeNull()
    await user.click(screen.getByRole('button', { name: '学習一覧で次の推薦を見る' }))

    const populatedProgress = screen.getByTestId('dashboard-session-progress')
    expect(populatedProgress.getAttribute('data-completed-count')).toBe('1')
    expect(populatedProgress.getAttribute('data-quiz-count')).toBe('1')
    expect(populatedProgress.getAttribute('data-reflection-count')).toBe('1')
    expect(populatedProgress.getAttribute('data-in-progress-node-id')).toBe('')
    expect(screen.getByTestId('dashboard-notice').textContent)
      .toContain('このセッションで単元を完了し、現在の進捗から推薦ルートを更新しました')
    expect(screen.queryByTestId('route-recommendation-html-010')).toBeNull()

    const nextRecommendation = screen.getByTestId('route-recommendation-html-020')
    await user.click(within(nextRecommendation).getByRole('button', { name: 'この単元を始める' }))
    await user.click(screen.getByRole('button', { name: 'ダッシュボード' }))
    expect(screen.getByTestId('dashboard-session-progress').getAttribute('data-in-progress-node-id'))
      .toBe('html-020')

    await user.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    expect(await screen.findByRole('heading', { name: 'ログイン' })).not.toBeNull()
    await user.type(screen.getByLabelText('メールアドレス'), 'synthetic@example.invalid')
    await user.type(screen.getByLabelText('パスワード'), 'synthetic-password')
    await user.click(screen.getByRole('button', { name: 'ログインする' }))

    expect(await screen.findByText('現在のおすすめルート')).not.toBeNull()
    expect(screen.queryByRole('heading', { name: '初回診断（必須）' })).toBeNull()
    expectExperiencedRoute()

    const restoredProgress = screen.getByTestId('dashboard-session-progress')
    expect(restoredProgress.getAttribute('data-completed-count')).toBe('0')
    expect(restoredProgress.getAttribute('data-quiz-count')).toBe('0')
    expect(restoredProgress.getAttribute('data-reflection-count')).toBe('0')
    expect(restoredProgress.getAttribute('data-in-progress-node-id')).toBe('')
    expect(screen.getByTestId('dashboard-notice').textContent)
      .toContain('保存済み診断を読み込み、その回答から推薦ルートを再生成しました')
    expect(screen.getByTestId('dashboard-notice').textContent).not.toContain('単元を完了')
    expect(mockedGetDiagnosis).toHaveBeenCalledTimes(2)

    const restoredRecommendation = screen.getByTestId('route-recommendation-html-010')
    await user.click(within(restoredRecommendation).getByRole('button', {
      name: 'この単元を始める',
    }))
    await user.click(screen.getByRole('tab', { name: 'テキスト形式' }))
    await user.click(screen.getByRole('button', { name: '教材を完了して確認テストへ' }))

    expect(screen.queryByText('合格おめでとうございます！')).toBeNull()
    expect(screen.queryByRole('button', { name: '合格済み：実践課題へ進む' })).toBeNull()
    expect(screen.getByRole('heading', { name: '問題 1' })).not.toBeNull()
    expect(screen.getByText('問題 1 / 3')).not.toBeNull()
    expect(screen.getByText('1回目の受験')).not.toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(screen.getAllByRole('radio').every(radio => !(radio as HTMLInputElement).checked))
      .toBe(true)

    await user.click(screen.getByLabelText(/<body>/))
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.click(screen.getByRole('radio', { name: /^1\. <!DOCTYPE html>/ }))
    await user.click(screen.getByRole('button', { name: '次の問題' }))
    await user.type(screen.getByPlaceholderText('回答を入力'), 'body')
    await user.click(screen.getByRole('button', { name: '結果を見る' }))

    expect(await screen.findByText('合格おめでとうございます！')).not.toBeNull()
    expect(screen.getByText('1回目の受験')).not.toBeNull()
  })

  it('retains answers after save failure and enters Dashboard only with saved response answers', async () => {
    mockedGetDiagnosis.mockResolvedValue({ status: 'incomplete', reason: 'missing' })
    mockedSaveDiagnosis
      .mockRejectedValueOnce(new Error('診断の保存に失敗しました'))
      .mockResolvedValueOnce(storedDiagnosis(experiencedAnswers))

    const user = await signIn()
    await screen.findByRole('heading', { name: '初回診断（必須）' })
    await answerVisibleSurvey(user)
    await user.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))

    expect(await screen.findByText('診断の保存に失敗しました')).not.toBeNull()
    expectDashboardAbsent()
    expectSurveyAnswersRetained()

    await user.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))

    expect(await screen.findByText('現在のおすすめルート')).not.toBeNull()
    expect(screen.getByTestId('dashboard-notice').textContent)
      .toContain('診断を保存し、回答から推薦ルートを作成しました')
    expectExperiencedRoute()
    expect(mockedSaveDiagnosis).toHaveBeenCalledTimes(2)
    expect(mockedSaveDiagnosis).toHaveBeenNthCalledWith(
      1,
      beginnerAnswers,
      'synthetic-access-token',
    )
    expect(mockedSaveDiagnosis).toHaveBeenNthCalledWith(
      2,
      beginnerAnswers,
      'synthetic-access-token',
    )
  })

  it('completes the html-010 four-stage learning cycle and confirms the unit before Dashboard', async () => {
    mockedGetDiagnosis.mockResolvedValue({
      status: 'complete',
      diagnosis: storedDiagnosis(experiencedAnswers),
    })

    const user = await signIn()
    await screen.findByText('現在のおすすめルート')
    await completeHtml010CycleToConfirmation(user)
    expect(await screen.findByRole('heading', { name: /HTML基本骨格.*を完了しました/ })).not.toBeNull()
    expect(screen.getByText(/今回のセッションに単元の完了と、入力した振り返りを記録しました/)).not.toBeNull()
    await user.click(screen.getByRole('button', { name: '学習一覧で次の推薦を見る' }))

    expect(await screen.findByTestId('dashboard-notice')).not.toBeNull()
    expect(screen.getByTestId('dashboard-notice').textContent)
      .toContain('このセッションで単元を完了し、現在の進捗から推薦ルートを更新しました')
    await user.click(screen.getByRole('button', { name: '学習記録' }))
    expect(screen.getByRole('heading', { name: '学習記録' })).toBeTruthy()
    expect(screen.getByText('ヒントや例を見ながらできた')).toBeTruthy()
    expect(screen.getByText('合成した振り返り')).toBeTruthy()
    expect(screen.getByText('次は字下げを確認する')).toBeTruthy()
  })
})

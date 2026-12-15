// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, configure, fireEvent, getConfig, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const original = getConfig()
afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  configure(original)
  vi.unstubAllEnvs()
})

const finishName = '学習を終えてアンケートへ'

async function registerParticipant(start: 'intro' | 'chapter-two') {
  const { tenStack } = await import('../scripts/ten-stack.mjs')
  const { origin, key, sql } = tenStack()
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('TEN-02 requires the isolated loopback API')
  vi.stubEnv('VITE_SUPABASE_URL', origin)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', key)
  vi.stubEnv('VITE_SUPABASE_FUNCTION_NAME', 'make-server-f3d88633')
  vi.stubEnv('VITE_LEARNING_CURRICULUM', 'experiment-ten')
  vi.stubEnv('VITE_ENABLE_EXPERIMENT_PROGRESS', '1')
  vi.stubEnv('VITE_ENABLE_EXPERIMENT_SIGNUP', '1')
  vi.stubEnv('VITE_ENABLE_EXPERIMENT_SURVEY', '1')
  vi.stubEnv('VITE_ENABLE_ROUTE_SURVEY', '1')
  vi.stubEnv('VITE_ENABLE_LOCAL_LEARNING_PROGRESS', '0')

  // All modules that read Vite settings load after the isolated stack check.
  const { default: App } = await import('./App')
  const { TenEditionGate } = await import('./components/TenEditionGate')
  const { TEN_CURRICULUM, TEN_NODE_IDS } = await import('./domain/tenCurriculum')
  const { visitOrder } = await import('./App.ten.steps')
  const user = userEvent.setup()
  const email = 'ten-ui-' + crypto.randomUUID() + '@example.invalid'
  const password = 'Synthetic-' + crypto.randomUUID() + '!'

  // DOM dumps can include credentials, drafts and selected ratings. Report only
  // the screen being exercised and an HTTP status, even on an async timeout.
  const context = { step: 'edition gate' }
  configure({
    asyncUtilTimeout: 20_000,
    getElementError: () => {
      const status = document.querySelector('[role="alert"]')?.textContent?.match(/HTTP \d{3}/)?.[0]
      return new Error(['TEN-02', context.step, status].filter(Boolean).join(' / '))
    },
  })

  function enterCredentials() {
    fireEvent.change(screen.getByLabelText('メールアドレス'), { target: { value: email } })
    fireEvent.change(screen.getByLabelText('パスワード'), { target: { value: password } })
  }

  async function logout() {
    fireEvent.click(screen.getByRole('button', { name: 'ログイン画面へ戻る' }))
    await screen.findByRole('button', { name: 'ログインする' })
    expect(!!screen.queryByText(/ログアウトを確認できません/)).toBe(false)
  }

  async function loginAgain() {
    await logout()
    // A fresh root and empty browser storage rule out a client-only restoration.
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
    mount()
    await screen.findByRole('button', { name: 'ログインする' })
    enterCredentials()
    fireEvent.click(screen.getByRole('button', { name: 'ログインする' }))
  }

  function mount() {
    render(<TenEditionGate>
      <App curriculum={TEN_CURRICULUM} experimentMode experimentSurveyEnabled experimentSignupEnabled />
    </TenEditionGate>)
  }

  async function checkProgress(count: number) {
    const progress = await screen.findByTestId('dashboard-session-progress')
    expect(progress.dataset.completedCount).toBe(String(count))
    expect(!!screen.queryByRole('button', { name: finishName })).toBe(count === 10)
    for (const number of visitOrder.slice(0, count)) {
      const row = within(screen.getByTestId('learning-node-' + TEN_NODE_IDS[number - 1]))
      expect(!!row.queryByRole('button', { name: '復習する' })).toBe(true)
    }
  }

  mount()
  fireEvent.click(await screen.findByRole('button', { name: '新規アカウントを作成する' }))
  context.step = 'signup and automatic signin'
  screen.getByText(/アプリの使用感について.*選択式で最大20問/)
  screen.getByText('実践課題での取り組み')
  expect(screen.queryByText(/実践課題を開いたこと|判定した回数|修正の履歴|復習案内が表示された記録/)).toBeNull()
  screen.getByText(/学習後アンケート.*回答.*自由記述/)
  expect(screen.queryByText(/分野ごとに最後に取り組んだ課題/)).toBeNull()
  fireEvent.change(screen.getByLabelText('ニックネーム'), { target: { value: '合成参加者' } })
  enterCredentials()
  expect(screen.queryByRole('checkbox')).toBeNull()
  screen.getByText(/アカウントを作成すると同時に/)
  fireEvent.click(screen.getByRole('button', { name: 'アカウントを作成する' }))
  await screen.findByRole('heading', { name: '初回診断（必須）' })
  screen.getByText(/研究参加後の初回診断/)

  context.step = 'initial diagnosis'
  const fields = screen.getAllByRole('combobox')
  expect(fields.length).toBe(3)
  // Use Radix Select's built-in keyboard search on the actual controls.
  const keys = start === 'chapter-two' ? ['は', '一', 'C'] : ['は', 'ほ', '分']
  for (const [index, key] of keys.entries()) fireEvent.keyDown(fields[index], { key })
  fireEvent.click(screen.getByRole('button', { name: '診断を保存して推薦を見る' }))
  await checkProgress(0)
  // Only return per-visit counts and the known seeded error state, never a
  // credential, raw answer, code sample or note.
  function savedVisits() {
    if (!/^ten-ui-[0-9a-f-]{36}@example\.invalid$/.test(email)) throw new Error('Expected generated test identity')
    return sql(`select v.node_id, v.entry,
        count(*) filter (where m.kind='quiz'), count(*) filter (where m.kind='practice'),
        max(m.payload->>'E_EXP_CSS_DECLARATION_SEPARATOR')
      from experiment_private.survey_visits v join auth.users u on v.user_id=u.id
      left join experiment_private.learning_metrics m on m.user_id=v.user_id and m.visit_id=v.id
      where u.email='${email}' group by v.node_id, v.entry, v.visit_order order by v.visit_order;`).split('\n')
  }
  function introStages() {
    if (!/^ten-ui-[0-9a-f-]{36}@example\.invalid$/.test(email)) throw new Error('Expected generated test identity')
    return sql(`select string_agg(s.stage, ',' order by s.stage)
      from experiment_private.survey_visits v join auth.users u on v.user_id=u.id
      join experiment_private.survey_visit_stages s on s.user_id=v.user_id and s.visit_id=v.id
      where u.email='${email}' and v.node_id='html-900';`)
  }
  function savedListChoices() {
    if (!/^ten-ui-[0-9a-f-]{36}@example\.invalid$/.test(email)) throw new Error('Expected generated test identity')
    return sql(`select v.node_id, v.recommendation_influence
      from experiment_private.survey_visits v join auth.users u on v.user_id=u.id
      join experiment_private.survey_candidates c
        on c.user_id=v.user_id and c.node_id=v.node_id and c.display_id=v.list_display_id and c.startable
      where u.email='${email}' and v.entry='list' and v.display_id is null
      order by v.visit_order;`).split('\n')
  }
  return { user, TEN_NODE_IDS, logout, loginAgain, context, checkProgress, savedVisits, introStages, savedListChoices }
}

it.skipIf(!process.env.WLT_TEN_TEST_WORKDIR)(
  'TEN-02 registers a consenting learner, restores both branches and submits the issued survey over the local API',
  async () => {
    const { user, TEN_NODE_IDS, context, checkProgress, loginAgain, logout, savedVisits, introStages, savedListChoices } = await registerParticipant('intro')
    const { chapters } = await import('./features/expanded/model')
    const { passQuiz, completePractice, visitOrder } = await import('./App.ten.steps')
    const memo = '確認用 ' + crypto.randomUUID()
    const listChoices: string[] = []

    for (const [index, number] of visitOrder.entries()) {
      context.step = 'chapter ' + number + ' / reading and quiz'
      const source = number === 1 ? 'route-recommendation-' : 'learning-node-'
      const id = TEN_NODE_IDS[number - 1]
      const ask = number !== 1 && !!screen.queryByTestId('route-recommendation-' + id)
      const row = within(screen.getByTestId(source + id))
      fireEvent.click(row.getByRole('button'))
      if (ask) {
        context.step = 'chapter ' + number + ' / recommendation from list'
        const question = within(screen.getByRole('alertdialog'))
        fireEvent.click(question.getByRole('button', { name: number === 2 ? 'はい' : 'いいえ' }))
        listChoices.push(id + (number === 2 ? '|yes' : '|no'))
      }
      await passQuiz(number, user)

      context.step = 'chapter ' + number + ' / after quiz'
      if (number === 5) {
        // The seeded CSS error opens a support visit. Returning to the same
        // editor must neither repeat the quiz nor add another first visit.
        fireEvent.click(screen.getByRole('button', { name: '条件を確認' }))
        screen.getByText('CSS宣言の区切りの欠落')
        fireEvent.click(screen.getByRole('button', { name: '5.3を復習する' }))
        const picker = await screen.findByRole<HTMLSelectElement>('combobox', { name: /節を選ぶ/ })
        expect(picker.selectedOptions[0].textContent).toContain('5.3')
        fireEvent.click(screen.getByRole('button', { name: '元の実践課題に戻る' }))
      }
      completePractice(number)

      context.step = 'chapter ' + number + ' / reflection and completion'
      if (number === 1) {
        fireEvent.click(screen.getByRole('checkbox', { name: /CSSでボタンの色や余白/ }))
        fireEvent.change(screen.getByLabelText('学習メモ（任意）'), { target: { value: memo } })
      }
      fireEvent.click(screen.getByRole('button', { name: '振り返りを確定して単元を完了する' }))
      const back = await screen.findByRole('button', { name: /ホームでアンケートの案内を見る|学習一覧で次の推薦を見る/ })
      expect(!!screen.queryByText(/研究用の学習記録が未送信/)).toBe(false)
      fireEvent.click(back)
      await checkProgress(index + 1)

      if (number === 10) {
        context.step = 'restore after chapter 10 with both CSS units outstanding'
        await loginAgain()
        await checkProgress(8)
        screen.getByText(/保存済みの診断と完了状況を読み込み/)
        fireEvent.click(screen.getByRole('button', { name: '学習記録' }))
        const intro = within(screen.getByRole('article', { name: chapters[0].title }))
        intro.getByText(/CSSでボタンの色や余白/)
        expect(!!intro.queryByText(memo)).toBe(true)
        fireEvent.click(screen.getByRole('button', { name: '学習一覧へ戻る' }))
      }
    }

    context.step = 'issue the app-wide survey'
    fireEvent.click(screen.getByRole('button', { name: finishName }))
    fireEvent.click(await screen.findByRole('button', { name: '終了してアンケートへ' }))
    await screen.findByRole('heading', { name: '学習後アンケート' })
    screen.getByText('学習お疲れさまでした。')
    screen.getByRole('group', { name: '全体を通して、このアプリで学習を進めやすかった。' })
    expect(screen.queryByRole('list', { name: '各単元を初めて開いた順番' })).toBeNull()
    expect(screen.queryByText(/最後に開いた|振り返る単元|CSS宣言の区切りの欠落/)).toBeNull()
    const questions = screen.getAllByRole('group')
    expect(questions.map(group => group.querySelector('input')?.name)).toEqual([
      'app_usability', 'initial_recommendation_fit', 'next_clarity', 'reason_understanding',
      'recommendation_acceptance', 'reason_acceptance', 'timing_fit', 'learning_sequence_fit',
      'material_difficulty_html', 'material_difficulty_css', 'material_difficulty_js',
      'practice_difficulty_html', 'practice_difficulty_css', 'practice_difficulty_js',
      'error_explanation', 'review_guidance', 'reflection_understanding', 'reflection_future_practice',
      'continuation_intent', 'learning_continuation_intent',
    ])
    expect(screen.getAllByRole('radio', { name: 'ちょうどよかった' })).toHaveLength(6)

    context.step = 'submit survey'
    const feedback = 'アンケート確認用 ' + crypto.randomUUID()
    fireEvent.change(screen.getByRole('textbox', { name: 'ご意見・ご感想（任意）' }), { target: { value: feedback } })
    const save = screen.getByRole<HTMLButtonElement>('button', { name: '回答を保存する' })
    expect(save.disabled).toBe(true)
    for (const question of questions) fireEvent.click(within(question).getAllByRole('radio')[2])
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await screen.findByText('回答を保存しました。')

    context.step = 'restore submitted survey'
    await loginAgain()
    await screen.findByText('回答を保存しました。')
    expect(screen.getAllByRole('radio', { checked: true }).length).toBe(20)
    expect(!!screen.queryByText(feedback)).toBe(true)
    expect(!!screen.queryByRole('button', { name: '回答を保存する' })).toBe(false)
    await logout()

    expect(introStages()).toBe('quiz,reflection')
    expect(listChoices).toContain('html-910|yes')
    expect(listChoices).toContain('html-980|no')
    expect(savedListChoices()).toEqual(listChoices)
    // node | entry | quizzes | editor checks | CSS separator state
    expect(savedVisits()).toEqual([
      'html-900|recommendation|1|0|', 'html-910|list|1|1|', 'html-980|list|1|1|',
      'js-910|list|1|1|', 'js-920|list|1|1|', 'html-940|list|1|1|',
      'js-930|list|1|1|', 'js-940|list|1|0|', 'css-911|list|1|1|detected',
      'css-911|support|0|1|corrected', 'css-912|list|1|0|',
    ])
  }, 180_000,
)

it.skipIf(!process.env.WLT_TEN_TEST_WORKDIR)(
  'TEN-02 revokes the introduction exemption after an optional failed test, including on a fresh login',
  async () => {
    const { user, context, loginAgain, logout, checkProgress } = await registerParticipant('chapter-two')
    const { submitQuiz } = await import('./App.ten.steps')
    const firstRecommendation = () => screen.getByTestId('route-recommendation-list')
      .firstElementChild?.getAttribute('data-testid')
    const chapterTwoAvailable = () => !!within(screen.getByTestId('learning-node-html-910')).queryByRole('button')

    context.step = 'chapter 2 recommended with an optional introduction'
    expect(firstRecommendation()).toBe('route-recommendation-html-910')
    expect(chapterTwoAvailable()).toBe(true)
    const intro = within(screen.getByTestId('learning-node-html-900'))
    intro.getByText(/診断でスキップしました/)
    fireEvent.click(intro.getByRole('button'))

    context.step = 'optional introduction quiz below the pass threshold'
    await submitQuiz(1, user, 1)
    screen.getByRole('heading', { name: 'もう少し復習が必要です' })
    screen.getByText('1 / 3')
    fireEvent.click(screen.getByRole('button', { name: 'ダッシュボード' }))
    await checkProgress(0)
    expect(chapterTwoAvailable()).toBe(false)

    context.step = 'require the introduction again after signin'
    await loginAgain()
    await checkProgress(0)
    expect(firstRecommendation()).toBe('route-recommendation-html-900')
    expect(!!screen.queryByText(/診断でスキップしました/)).toBe(false)
    expect(chapterTwoAvailable()).toBe(false)
    expect(screen.getByTestId('dashboard-session-progress').dataset.quizCount).toBe('0')
    await logout()
  }, 90_000,
)

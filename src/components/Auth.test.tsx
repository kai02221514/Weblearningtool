// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { signin, signup } from '../utils/auth'
import { Auth } from './Auth'

vi.mock('../utils/auth', () => ({ signin: vi.fn(), signup: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.resetAllMocks()
})

const account = { displayName: '合成利用者', email: 'learner@example.invalid', password: 'synthetic-password' }
const create = () => screen.getByRole('button', { name: '新規アカウントを作成する' })
const submit = () => screen.getByRole('button', { name: 'アカウントを作成する' })
const consent = () => screen.getByRole<HTMLInputElement>('checkbox', { name: /研究参加に同意/ })
const reflections = () => screen.queryByRole<HTMLInputElement>('checkbox', { name: /学習メモの研究利用/ })

async function openSignup() {
  const user = userEvent.setup()
  const onSuccess = vi.fn()
  render(<Auth onSigninSuccess={onSuccess} participantSignup />)
  expect(screen.queryByRole('checkbox')).toBeNull()
  await user.click(create())
  await user.type(screen.getByLabelText('ニックネーム'), account.displayName)
  await user.type(screen.getByLabelText('メールアドレス'), account.email)
  await user.type(screen.getByLabelText('パスワード'), account.password)
  return { user, onSuccess }
}

it('keeps the ordinary signup form free of research choices', async () => {
  render(<Auth onSigninSuccess={vi.fn()} />)
  await userEvent.setup().click(create())
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.getByText(/本名を使わず/)).not.toBeNull()
})

it('suggests a nickname without using the email or changing consent', async () => {
  const { user } = await openSignup()
  await user.click(screen.getByRole('button', { name: 'おまかせで入力' }))
  const nickname = screen.getByLabelText<HTMLInputElement>('ニックネーム').value
  expect(nickname).toMatch(/の.+\d+$/)
  expect(nickname).not.toContain('learner')
  expect(consent().checked).toBe(false)
  expect(signup).not.toHaveBeenCalled()
})

it('asks for a non-identifying nickname and blocks an email address before sending signup', async () => {
  const { user } = await openSignup()
  const nickname = screen.getByLabelText('ニックネーム')
  expect(nickname.getAttribute('aria-describedby')).toBe(screen.getByText(/本名を使わず/).id)
  await user.clear(nickname)
  await user.type(nickname, '  LEARNER@EXAMPLE.INVALID  ')
  await user.click(submit())
  expect(screen.getByRole('alert').textContent).toContain('メールアドレスはニックネームに使えません')
  expect(signup).not.toHaveBeenCalled()
})

it.each(['none', 'study', 'both'])('submits only the chosen signup consent (%s)', async choice => {
  vi.mocked(signup).mockResolvedValue({ success: true, displayName: account.displayName, userId: 'synthetic' })
  vi.mocked(signin).mockResolvedValue({ success: true, displayName: account.displayName, userId: 'synthetic', accessToken: 'session' })
  const { user, onSuccess } = await openSignup()
  expect(consent().checked).toBe(false)
  expect(reflections()).toBeNull()
  if (choice !== 'none') {
    await user.click(consent())
    expect(reflections()?.checked).toBe(false)
    expect(screen.getByRole('status').textContent).toContain('初回診断から')
    if (choice === 'both') await user.click(reflections()!)
  }
  await user.click(submit())
  expect(signup).toHaveBeenCalledWith(choice === 'none' ? account : {
    ...account,
    researchConsent: { version: 'follow-up-consent/4', reflections: choice === 'both' },
  })
  expect(signin).toHaveBeenCalledWith({ email: account.email, password: account.password })
  expect(onSuccess).toHaveBeenCalledWith(account.email, account.displayName, 'session', 'synthetic')
})

it('drops additional consent when deselecting participation and clears both when switching forms', async () => {
  const { user } = await openSignup()
  await user.click(consent())
  await user.click(reflections()!)
  await user.click(consent())
  expect(reflections()).toBeNull()
  await user.click(consent())
  expect(reflections()?.checked).toBe(false)
  await user.click(screen.getByRole('button', { name: 'ログイン画面へ切り替える' }))
  await user.click(create())
  expect(consent().checked).toBe(false)
  expect(reflections()).toBeNull()
})

it('never retries a failed research signup as a personal-only account', async () => {
  vi.mocked(signup).mockRejectedValue(new Error('登録に失敗しました'))
  const { user, onSuccess } = await openSignup()
  await user.click(consent())
  await user.click(submit())
  expect(screen.getByRole('alert').textContent).toContain('登録に失敗しました')
  expect(signup).toHaveBeenCalledTimes(1)
  expect(signin).not.toHaveBeenCalled()
  expect(onSuccess).not.toHaveBeenCalled()
})

it('focuses the first field when switching forms by keyboard without selecting consent', async () => {
  const user = userEvent.setup()
  render(<Auth onSigninSuccess={vi.fn()} participantSignup />)
  create().focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByLabelText('ニックネーム'))
  expect(consent().checked).toBe(false)
  await user.tab()
  expect(document.activeElement).toBe(screen.getByLabelText('メールアドレス'))
  screen.getByRole('button', { name: 'ログイン画面へ切り替える' }).focus()
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByLabelText('メールアドレス'))
})

it('keeps submitted signup values locked during the request and editable after an error', async () => {
  let fail!: (error: Error) => void
  vi.mocked(signup).mockImplementation(() => new Promise<never>((_, reject) => { fail = reject }))
  const { user } = await openSignup()
  await user.click(submit())
  const fields = ['ニックネーム', 'メールアドレス', 'パスワード'].map(label => screen.getByLabelText<HTMLInputElement>(label))
  expect(fields.every(field => field.disabled)).toBe(true)
  fail(new Error('再試行してください'))
  const alert = await screen.findByRole('alert')
  expect(document.activeElement).toBe(alert)
  expect(fields.every(field => !field.disabled)).toBe(true)
  expect(fields.map(field => field.value)).toEqual([account.displayName, account.email, account.password])
  expect(consent().checked).toBe(false)
})

it('requests v5 only for explicit participation in the new survey build', async () => {
  vi.stubEnv('VITE_ENABLE_SUPPORT_SURVEY', '1')
  vi.mocked(signup).mockResolvedValue({ success: true, emailConfirmationRequired: true })
  const { user } = await openSignup()
  expect(screen.getByText(/課題のひな形に含まれる誤り/)).toBeTruthy()
  expect(consent().checked).toBe(false)
  await user.click(consent())
  expect(reflections()?.checked).toBe(false)
  await user.click(submit())
  expect(signup).toHaveBeenCalledWith({ ...account, researchConsent: { version: 'follow-up-consent/5', reflections: false } })
})

it('explains the optional 19-item form and uses consent 6 only after opt-in', async () => {
  vi.stubEnv('VITE_ENABLE_ROUTE_SURVEY', '1')
  vi.mocked(signup).mockResolvedValue({ success: true, emailConfirmationRequired: true })
  const { user } = await openSignup()
  expect(screen.getByText(/最大19問/)).toBeTruthy()
  expect(screen.queryByText(/最大20問/)).toBeNull()
  expect(screen.getByText(/課題のひな形に含まれる誤り/)).toBeTruthy()
  expect(consent().checked).toBe(false)
  await user.click(consent())
  await user.click(submit())
  expect(signup).toHaveBeenCalledWith({ ...account, researchConsent: { version: 'follow-up-consent/6', reflections: false } })
})

it('shows the ten-chapter notice in full and submits both consents only on account creation', async () => {
  vi.stubEnv('VITE_LEARNING_CURRICULUM', 'experiment-ten')
  vi.stubEnv('VITE_ENABLE_ROUTE_SURVEY', '1')
  vi.mocked(signup).mockResolvedValue({ success: true, displayName: account.displayName, userId: 'synthetic' })
  vi.mocked(signin).mockResolvedValue({ success: true, displayName: account.displayName, userId: 'synthetic', accessToken: 'session' })
  const { user, onSuccess } = await openSignup()
  expect(screen.getByText(/学習後アンケートへの回答に事前に同意した方専用/)).toBeTruthy()
  const notice = screen.getByRole('region', { name: '研究でのデータの取り扱い' })
  expect(notice.querySelector('details')).toBeNull()
  expect(notice.textContent).toContain('一覧からおすすめの単元を開くとき')
  expect(notice.textContent).toContain('「はい」「いいえ」の回答を記録')
  const outline = screen.getByRole('heading', { name: '学習後アンケートで何に回答するか' }).nextElementSibling
  expect(outline?.children).toHaveLength(1)
  expect(outline?.textContent).toBe('学習後に、アプリの使用感についてお答えください。質問は選択式で最大20問です。表示されたすべての質問に回答してから提出してください。自由記述は任意です。')
  expect([...notice.querySelectorAll('h3')].map(heading => heading.textContent)).toEqual([
    'どのように収集するか', 'どのようなデータを収集するか', 'どのように活用するか',
    'どのように管理するか', '学習後アンケートで何に回答するか',
  ])
  expect(notice.textContent).not.toMatch(/第6・10章|選択式の実践課題|判定した回数|修正の履歴|参加は任意です|同意の撤回|以後の分析用データ/)
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.queryByText(/参加しなくても学習/)).toBeNull()
  for (const text of ['自動でサーバーに保存', '初回診断の回答', '実践課題での取り組み', '振り返りで選んだ概念', '任意で記入した学習メモ',
    'コードは収集しません', 'アンケートの回答は提出時に保存', '学習後アンケートの回答と、任意で記入した自由記述', '復習案内', '研究用ID', 'この研究のためだけに使用']) {
    expect(notice.textContent).toContain(text)
  }
  await user.keyboard('{Enter}')
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: '研究でのデータの取り扱い' }))
  await user.tab()
  expect(document.activeElement).toBe(submit())
  const agreement = screen.getByText(/アカウントを作成すると同時に/)
  expect(agreement.textContent).toContain('学習後アンケートへの回答に同意したものとします')
  expect(submit().getAttribute('aria-describedby')).toBe(agreement.id)
  expect(agreement.compareDocumentPosition(submit()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(signup).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(signup).toHaveBeenCalledExactlyOnceWith({
    ...account, researchConsent: { version: 'follow-up-consent/7', reflections: true, notice: 'ten-prior/v2' },
  })
  expect(onSuccess).toHaveBeenCalledOnce()
})

it('does not retry as a personal account or carry the notice into login', async () => {
  vi.stubEnv('VITE_LEARNING_CURRICULUM', 'experiment-ten')
  vi.mocked(signup).mockRejectedValue(new Error('登録に失敗しました'))
  const { user } = await openSignup()
  await user.click(submit())
  expect(screen.getByRole('alert').textContent).toContain('登録に失敗しました')
  expect(signup).toHaveBeenCalledOnce()
  expect(signin).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'ログイン画面へ切り替える' }))
  expect(screen.queryByText(/アカウントを作成すると同時に/)).toBeNull()
  expect(screen.getByRole('button', { name: 'ログインする' }).hasAttribute('aria-describedby')).toBe(false)
})

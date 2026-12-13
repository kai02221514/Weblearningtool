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
  expect(screen.getByText(/課題のひな形に含まれる誤り/)).toBeTruthy()
  expect(consent().checked).toBe(false)
  await user.click(consent())
  await user.click(submit())
  expect(signup).toHaveBeenCalledWith({ ...account, researchConsent: { version: 'follow-up-consent/6', reflections: false } })
})

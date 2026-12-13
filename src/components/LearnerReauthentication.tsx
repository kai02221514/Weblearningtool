import { useRef, useState, type FormEvent } from 'react'
import { signin } from '../utils/auth'
import type { LearnerSession } from '../utils/learnerSession'
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from './ui/alert-dialog'
import { Button } from './ui/button'
import './learner-reauthentication.css'

export function LearnerReauthentication({ session, email, onLogout }: {
  session: LearnerSession
  email: string
  onLogout: () => void
}) {
  const password = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [discard, setDiscard] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !password.current?.value) return
    setBusy(true)
    setError('')
    try {
      const request = signin({ email, password: password.current.value })
      password.current.value = ''
      const result = await request
      if (!result.success || !session.resume(result)) setError('同じアカウントでのログインを確認できませんでした。')
    } catch {
      setError('再ログインできませんでした。パスワードと通信状況を確認し、もう一度お試しください。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AlertDialog open>
      <AlertDialogContent className="learner-reauthentication" onEscapeKeyDown={event => event.preventDefault()}
        onOpenAutoFocus={event => { event.preventDefault(); password.current?.focus() }}>
        <AlertDialogTitle>学習を続けるには再ログインしてください</AlertDialogTitle>
        <AlertDialogDescription>
          ログインの有効期限を延長します。この画面でパスワードを再入力すると、入力中の内容を残して続けられます。
        </AlertDialogDescription>
        <form onSubmit={submit} className="grid gap-4">
          <label htmlFor="renew-password">パスワード</label>
          <input id="renew-password" ref={password} type="password" autoComplete="current-password" required disabled={busy} />
          {error && <p role="alert" className="text-red-600">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? '確認しています…' : '再ログインして続ける'}</Button>
          {discard && <p role="alert">ログイン画面に戻ると、未保存の回答や記録が失われます。</p>}
          <Button variant="outline" type="button" disabled={busy} onClick={() => discard ? onLogout() : setDiscard(true)}>
            {discard ? '未保存の内容を破棄してログアウト' : 'ログイン画面へ戻る'}
          </Button>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}

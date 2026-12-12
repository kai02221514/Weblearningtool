import { useLayoutEffect, useState } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Card, CardContent, CardDescription, CardHeader } from './ui/card'
import { Alert, AlertDescription } from './ui/alert'
import { Lock, Mail, User, AlertCircle } from 'lucide-react'
import { signup, signin } from '../utils/auth'
import {
  DISPLAY_NAME_MAX_LENGTH,
  validateDisplayName,
} from '../../supabase/functions/_shared/profile'

interface AuthProps {
  onSigninSuccess: (email: string, displayName: string, accessToken: string, userId: string) => Promise<void>
  allowSignup?: boolean
  participantSignup?: boolean
}

function returnedFromSignupConfirmation(): boolean {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  return fragment.get('type') === 'signup' && fragment.has('access_token')
}

export function Auth({ onSigninSuccess, allowSignup = true, participantSignup = false }: AuthProps) {
  const [isSignup, setIsSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState('')
  const [signupConfirmed] = useState(returnedFromSignupConfirmation)
  const [notice, setNotice] = useState(signupConfirmed
    ? 'メールアドレスを確認しました。ログインしてください。'
    : '')
  const [submissionStatus, setSubmissionStatus] = useState<'pending' | 'automatic-signin' | null>(null)
  const isLoading = submissionStatus !== null
  const accountNameLabel = participantSignup ? 'ユーザネーム' : '表示名（ニックネーム可）'
  const signupDescription = participantSignup
    ? '学習用のアカウントを作成してください。'
    : 'プログラミング学習を始めましょう'


  useLayoutEffect(() => {
    if (!signupConfirmed) return

    // The confirmation redirect may carry credentials that this app does not use.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [signupConfirmed])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setSubmissionStatus('pending')
    const address = email.trim()

    const returnToLogin = (message: string) => {
      setIsSignup(false)
      setEmail(address)
      setPassword('')
      setNotice(message)
    }

    try {
      if (isSignup) {
        // バリデーション
        if (!displayName || !address || !password) {
          setError('すべてのフィールドを入力してください')
          return
        }
        if (password.length < 6) {
          setError('パスワードは6文字以上で入力してください')
          return
        }

        const displayNameValidation = validateDisplayName(displayName)
        if (!displayNameValidation.success) {
          setError(`${participantSignup ? 'ユーザネーム' : '表示名'}は改行・制御文字を含まない1〜50文字で入力してください`)
          return
        }

        // サインアップ処理
        const result = await signup({
          email: address,
          password,
          displayName: displayNameValidation.displayName,
        })
        if (participantSignup && !result.emailConfirmationRequired) {
          setSubmissionStatus('automatic-signin')
          try {
            const session = await signin({ email: address, password })
            await onSigninSuccess(address, session.displayName, session.accessToken, session.userId)
          } catch (error) {
            returnToLogin('アカウントを作成しました。入力したメールアドレスとパスワードでログインしてください。')
            throw error
          }
          return
        }
        returnToLogin(result.emailConfirmationRequired
          ? '入力したメールアドレスの受信箱を確認してください。確認メールのリンクを開いたあと、ログインしてください。'
          : 'アカウントを作成しました。ログインしてください。')
      } else {
        // サインイン処理
        if (!address || !password) {
          setError('メールアドレスとパスワードを入力してください')
          return
        }

        const result = await signin({ email: address, password })
        await onSigninSuccess(address, result.displayName, result.accessToken, result.userId)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'エラーが発生しました。もう一度お試しください。')
    } finally {
      setSubmissionStatus(null)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <Card className="shadow-xl">
          <CardHeader className="text-center pb-4">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
              {isSignup ? <User className="w-8 h-8 text-primary" /> : <Lock className="w-8 h-8 text-primary" />}
            </div>
            <h1 className="text-2xl">{isSignup ? 'アカウント作成' : 'ログイン'}</h1>
            {(isSignup || !allowSignup) && (
              <CardDescription>
                {isSignup ? signupDescription : '研究担当者から案内されたアカウントでログインしてください。'}
              </CardDescription>
            )}
          </CardHeader>
          
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive" role="alert" aria-live="assertive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {notice && (
                <Alert role="status" aria-live="polite">
                  <AlertDescription>{notice}</AlertDescription>
                </Alert>
              )}

              {isSignup && (
                <div className="space-y-2">
                  <Label htmlFor="display-name">{accountNameLabel}</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="display-name"
                      autoComplete="nickname"
                      aria-describedby={participantSignup ? 'display-name-help' : undefined}
                      type="text"
                      placeholder="学習者ニックネーム"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="pl-10"
                      required
                      maxLength={DISPLAY_NAME_MAX_LENGTH}
                    />
                  </div>
                  {participantSignup && (
                    <p id="display-name-help" className="text-sm text-muted-foreground">
                      学習画面に表示される名前です。ニックネームも使えます。
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">メールアドレス</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    autoComplete={isSignup ? 'email' : 'username'}
                    type="email"
                    placeholder="example@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">パスワード</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    type="password"
                    placeholder={isSignup ? '6文字以上' : 'パスワード'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <Button 
                type="submit" 
                className="w-full" 
                size="lg"
                disabled={isLoading}
              >
                {submissionStatus === 'automatic-signin' ? '作成したアカウントでログインしています…' : isLoading
                  ? (isSignup ? 'アカウントを作成しています...' : 'ログインしています...')
                  : (isSignup ? 'アカウントを作成する' : 'ログインする')}
              </Button>
            </form>

            {allowSignup && <div className="mt-6 text-center">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => {
                  setIsSignup(!isSignup)
                  setPassword('')
                  setError('')
                  setNotice('')
                }}
                className="text-sm text-primary enabled:hover:underline disabled:opacity-50"
              >
                {isSignup 
                  ? 'ログイン画面へ切り替える'
                  : '新規アカウントを作成する'}
              </button>
            </div>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

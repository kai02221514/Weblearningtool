import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'
import { Card, CardContent, CardDescription, CardHeader } from './ui/card'
import { Alert, AlertDescription } from './ui/alert'
import { Lock, Mail, User, AlertCircle } from 'lucide-react'
import { signup, signin } from '../utils/auth'
import { TEN_CURRICULUM } from '../domain/tenCurriculum'
import {
  DISPLAY_NAME_MAX_LENGTH,
  isEmailNickname,
  validateDisplayName,
} from '../../supabase/functions/_shared/profile'

interface AuthProps {
  onSigninSuccess: (email: string, displayName: string, accessToken: string, userId: string) => Promise<void>
  allowSignup?: boolean
  participantSignup?: boolean
  logoutUnconfirmed?: boolean
}

type Participation = 'none' | 'study' | 'study-with-reflections'

function suggestNickname() {
  const colors = ['みどり', 'そら色', 'むらさき', 'オレンジ', 'きいろ']
  const animals = ['ペンギン', 'カワウソ', 'コアラ', 'パンダ', 'リス', 'イルカ']
  const [color, animal, number] = crypto.getRandomValues(new Uint16Array(3))
  return colors[color % colors.length] + 'の' + animals[animal % animals.length] + (number % 1000)
}

function consentVersion() {
  if (import.meta.env.VITE_ENABLE_ROUTE_SURVEY === '1') return 'follow-up-consent/6'
  return import.meta.env.VITE_ENABLE_SUPPORT_SURVEY === '1' ? 'follow-up-consent/5' : 'follow-up-consent/4'
}

function SignupConsent({ ten, choice, onChange, disabled }: {
  ten: boolean
  choice: Participation
  onChange: (choice: Participation) => void
  disabled: boolean
}) {
  const outline = (
    <div className="space-y-1">
      {ten && <h3 className="font-semibold text-green-800">学習後アンケートで何に回答するか</h3>}
      <div className="space-y-2">
        {import.meta.env.VITE_LEARNING_CURRICULUM === 'experiment-ten' && (
          <p>全10章です。初回診断の結果によっては第2章から始められます。第2章以降には実践課題があり、学習後に分野ごとに最後に取り組んだ課題の難しさを伺います。</p>
        )}
        {ten ? (
          <p>学習後に、最初のおすすめや実際の学習順、つまずいたときの支援についてお答えください。質問は選択式で最大19問です。表示されたすべての質問に回答してから提出してください。自由記述は任意です。</p>
        ) : consentVersion() === 'follow-up-consent/6' && (
          <p>学習後のアンケートは選択式で最大19問です。最初のおすすめと、各単元を初めて開いた順番を記録から表示して伺います。提出は任意です。提出する場合は表示された選択式の全問にお答えください。</p>
        )}
      </div>
    </div>
  )
  const records = (
    <div className="space-y-1">
      {ten && <h3 className="font-semibold text-green-800">どのようなデータを収集するか</h3>}
      <div className="space-y-2">
        <div>
          <ul className="space-y-2 pl-4" style={{ listStyleType: 'disc' }}>
            {ten ? <li>初回診断の回答、おすすめの単元、実際に学習した順番と進み具合、関連単元の希望と選択</li>
              : <li>初回診断の回答、推薦された単元、学習の進み具合、関連単元の希望と選択</li>}
            {ten && <li>一覧からおすすめの単元を開くときは、おすすめに表示されたことが選択の理由かどうかを伺い、「はい」「いいえ」の回答を記録します。</li>}
            <li>確認テストの得点・合否・受験回数</li>
            {import.meta.env.VITE_LEARNING_CURRICULUM === 'experiment-ten' ? (
              <li>実践課題での取り組み</li>
            ) : <li>実践課題の判定回数とエラーの検出・修正の履歴</li>}
            <li>単元ごとの学習時間、ヒントや休憩タイマーの利用状況</li>
            {ten && <li>振り返りで選んだ概念と、任意で記入した学習メモの内容</li>}
            {ten ? <li>学習後アンケートの回答と、任意で記入した自由記述</li>
              : <li>学習後アンケートを提出した場合は、その回答と任意の自由記述</li>}
          </ul>
        </div>
        {ten && <p>入力したコードは収集しません。学習メモや自由記述には、名前や連絡先などの個人情報を書かないでください。</p>}
      </div>
    </div>
  )

  if (ten) {
    return (
      <section aria-labelledby="study-title"
        className="space-y-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-relaxed">
        <h2 id="study-title" tabIndex={-1} className="text-base font-semibold">研究でのデータの取り扱い</h2>
        <div>
          <h3 className="font-semibold text-green-800">どのように収集するか</h3>
          <p>初回診断から、アプリが回答や学習の進み具合を自動でサーバーに保存します。振り返りは各単元の完了時に、アンケートの回答は提出時に保存します。</p>
        </div>
        {records}
        <div>
          <h3 className="font-semibold text-green-800">どのように活用するか</h3>
          <p>学習記録とアンケートの回答を照らし合わせ、おすすめの学習順やエラーの説明、復習案内が役立ったかを調べます。学習メモからは次の学習計画の具体性を確認します。学習時間は負担や計測状況の確認にだけ使います。</p>
        </div>
        <div className="space-y-1">
          <h3 className="font-semibold text-green-800">どのように管理するか</h3>
          <p>研究担当者は、メールアドレスやニックネームの代わりに、参加者ごとの研究用IDで記録をまとめます。データはこの研究のためだけに使用します。</p>
        </div>
        {outline}
        <p id="study-agreement" className="border-t border-green-200 pt-3 font-semibold text-green-800">
          アカウントを作成すると同時に、研究への参加、振り返りを含む上記データの研究利用、学習後アンケートへの回答に同意したものとします。
        </p>
      </section>
    )
  }

  return (
    <fieldset className="min-w-0 rounded-xl border border-green-200 bg-green-50 p-3 text-sm" disabled={disabled}>
      <legend className="font-medium">研究への参加（任意）</legend>
      <div className="space-y-3">
        <p id="study-purpose">学習の順序やつまずいたときの支援が役立つかを調べます。参加しなくても学習できます。</p>
        {outline}
        <details className="space-y-2">
          <summary className="cursor-pointer font-medium text-green-800">研究に使うデータと同意の撤回について</summary>
          <p>研究者は参加者ごとに割り当てたIDを使って、次の記録を分析します。</p>
          {records}
          {consentVersion() !== 'follow-up-consent/4' && (
            <p>学習後に、実践中に表示されたエラーの説明や復習案内について伺います。課題のひな形に含まれる誤りへの案内も対象です。</p>
          )}
          <p>入力したコードは収集しません。自由記述やメモに個人情報を書かないでください。</p>
          <p>同意を撤回したいときは、事前に受け取った研究の説明に沿って研究担当者にお知らせください。</p>
        </details>
        <label className="flex cursor-pointer items-start gap-2 font-medium">
          <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={choice !== 'none'}
            aria-describedby="study-purpose study-choice"
            onChange={event => onChange(event.target.checked ? 'study' : 'none')} />
          研究の説明を確認し、研究参加に同意します
        </label>
        {choice !== 'none' && (
          <label className="flex cursor-pointer items-start gap-2 border-t pt-2">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={choice === 'study-with-reflections'}
              onChange={event => onChange(event.target.checked ? 'study-with-reflections' : 'study')} />
            単元ごとの振り返りで選んだ概念と学習メモの研究利用にも同意します（任意）
          </label>
        )}
        <p id="study-choice" role="status" className="text-green-800">
          {choice === 'none'
            ? 'チェックしない場合は、学習用アカウントのみ作成します。'
            : 'アカウント作成と同時に研究参加が登録され、初回診断から研究用の記録が始まります。'}
        </p>
      </div>
    </fieldset>
  )
}

function returnedFromSignupConfirmation(): boolean {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  return fragment.get('type') === 'signup' && fragment.has('access_token')
}

export function Auth({ onSigninSuccess, allowSignup = true, participantSignup = false, logoutUnconfirmed = false }: AuthProps) {
  const [isSignup, setIsSignup] = useState(false)
  const tenSignup = isSignup && participantSignup && import.meta.env.VITE_LEARNING_CURRICULUM === TEN_CURRICULUM
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [participation, setParticipation] = useState<Participation>('none')
  const [error, setError] = useState(logoutUnconfirmed
    ? 'この画面のログイン情報は消去しましたが、サーバー側のログアウトを確認できませんでした。共有端末ではこのタブを閉じてください。'
    : '')
  const [signupConfirmed] = useState(returnedFromSignupConfirmation)
  const [notice, setNotice] = useState(signupConfirmed
    ? 'メールアドレスを確認しました。ログインしてください。'
    : '')
  const [submissionStatus, setSubmissionStatus] = useState<'pending' | 'automatic-signin' | null>(null)
  const isLoading = submissionStatus !== null
  const switchingForms = useRef(false)
  useLayoutEffect(() => {
    if (!switchingForms.current) return
    switchingForms.current = false
    document.getElementById(isSignup ? 'display-name' : 'email')?.focus()
  }, [isSignup])

  useLayoutEffect(() => {
    if (error) document.getElementById('auth-error')?.focus()
  }, [error])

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
      setParticipation('none')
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
          setError('ニックネームは改行・制御文字を含まない1〜50文字で入力してください')
          return
        }
        if (isEmailNickname(displayNameValidation.displayName)) {
          setError('メールアドレスはニックネームに使えません。個人を特定できない別の名前を入力してください。')
          return
        }

        // サインアップ処理
        const result = await signup({
          email: address,
          password,
          displayName: displayNameValidation.displayName,
          ...(tenSignup ? {
            researchConsent: { version: 'follow-up-consent/6', reflections: true, notice: 'ten-prior/v1' },
          } : participantSignup && participation !== 'none' && {
            researchConsent: {
              version: consentVersion(),
              reflections: participation === 'study-with-reflections',
            },
          }),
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
      <div className={tenSignup ? "max-w-2xl w-full" : "max-w-md w-full"}>
        <Card className="shadow-xl">
          <CardHeader className="text-center pb-4">
            {!isSignup && (
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
                <Lock className="w-8 h-8 text-primary" />
              </div>
            )}
            <h1 className="text-2xl">{isSignup ? 'アカウント作成' : 'ログイン'}</h1>
            {tenSignup && (
              <p className="text-sm text-left leading-relaxed" id="study-eligibility">
                この画面は、研究への参加、振り返りで選んだ概念と学習メモの研究利用、学習後アンケートへの回答に事前に同意した方専用です。
              </p>
            )}
            {((isSignup && !participantSignup) || !allowSignup) && (
              <CardDescription>
                {isSignup ? 'プログラミング学習を始めましょう' : '研究担当者から案内されたアカウントでログインしてください。'}
              </CardDescription>
            )}
          </CardHeader>
          
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4" onKeyDown={event => {
              // Enter in a field should take the learner to the notice before they submit.
              if (tenSignup && event.key === 'Enter' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) {
                event.preventDefault()
                document.getElementById('study-title')?.focus()
              }
            }}>
              {error && (
                <Alert id="auth-error" tabIndex={-1} variant="destructive" role="alert" aria-live="assertive">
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
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="display-name">ニックネーム</Label>
                    <button type="button" className="text-sm text-green-800 underline" disabled={isLoading}
                      onClick={() => setDisplayName(suggestNickname())}>
                      おまかせで入力
                    </button>
                  </div>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="display-name"
                      disabled={isLoading}
                      autoComplete="nickname"
                      aria-describedby={tenSignup ? 'study-eligibility display-name-help' : 'display-name-help'}
                      type="text"
                      placeholder="例：みどりのペンギン"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="pl-10"
                      required
                      maxLength={DISPLAY_NAME_MAX_LENGTH}
                    />
                  </div>
                  <p id="display-name-help" className="text-sm text-muted-foreground">
                    本名を使わず、個人を特定できないニックネームを入力してください。
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">メールアドレス</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    disabled={isLoading}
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
                    disabled={isLoading}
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

              {isSignup && participantSignup && (
                <SignupConsent ten={tenSignup} choice={participation} onChange={setParticipation} disabled={isLoading} />
              )}

              <Button
                type="submit"
                aria-describedby={tenSignup ? 'study-agreement' : undefined}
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
                  switchingForms.current = true
                  setIsSignup(!isSignup)
                  setParticipation('none')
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

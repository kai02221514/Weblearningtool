export function publicSigninFailure(error?: { code?: string; status?: number }): {
  status: 400 | 401 | 429 | 503
  message: string
} {
  if (error?.code === 'email_not_confirmed') {
    return { status: 401, message: 'メールアドレスが未確認です。登録時の確認メールを開いてから、もう一度ログインしてください。' }
  }
  if (error?.status === 429 || error?.code === 'over_request_rate_limit' || error?.code === 'over_email_send_rate_limit') {
    return { status: 429, message: 'ログイン試行が混み合っています。時間をおいてもう一度お試しください' }
  }
  if (!error?.status || error.status === 408 || error.status >= 500) {
    return { status: 503, message: '現在ログインを完了できません。時間をおいてもう一度お試しください' }
  }
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') {
    return { status: 400, message: 'メールアドレスとパスワードの入力を確認してください' }
  }
  return { status: 401, message: 'メールアドレスまたはパスワードが正しくありません' }
}

// Remove the fragment before any asynchronous edition check. Only the invite
// token is needed while waiting, never the refresh token or the complete URL.
export function takeInvitation(win = window) {
  if (!win.location.hash) return
  const params = new URLSearchParams(win.location.hash.slice(1))
  if (!params.has('access_token') && !params.has('error')) return
  win.history.replaceState(null, '', win.location.pathname)
  return { token: params.get('type') === 'invite' ? params.get('access_token') : null }
}

export function acceptInvitation(config, win = window, invitation = takeInvitation(win)) {
  if (!invitation) return
  const element = id => win.document.getElementById(id)
  const invalid = '招待リンクが無効か、期限が切れています。新しい招待を依頼してください。'
  let token = invitation.token
  if (!token) {
    element('status').textContent = invalid
    return
  }
  const dialog = element('invitation')
  const form = element('activate')
  const message = element('invite-message')
  const button = element('activate-button')
  const request = (path, method, body) => fetch(config.origin + '/auth/v1/' + path, {
    method, cache: 'no-store', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { apikey: config.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body, signal: AbortSignal.timeout(15000), keepalive: method === 'POST',
  })
  function close() {
    if (!token) return
    void request('logout?scope=local', 'POST').catch(() => {})
    token = ''
    form.reset()
    form.onsubmit = null
    dialog.close()
    win.removeEventListener('pagehide', close)
  }
  win.addEventListener('pagehide', close)
  dialog.oncancel = close
  element('invite-cancel').onclick = close
  dialog.showModal()
  form.onsubmit = async event => {
    event.preventDefault()
    if (button.disabled || !token) return
    const first = element('new-password')
    if (first.value !== element('confirm-password').value) {
      message.textContent = 'パスワードが一致しません。'
      return
    }
    message.textContent = '招待を確認しています…'
    button.disabled = true
    try {
      const response = await request('user', 'GET')
      const user = response.ok && await response.json()
      if (!token) return
      if (!user.invited_at || !user.email_confirmed_at ||
        user.email?.toLowerCase() !== element('invite-email').value.trim().toLowerCase()) {
        message.textContent = '招待されたメールアドレスとリンクの有効期限をご確認ください。'
        return
      }
      const result = await request('user', 'PUT', JSON.stringify({ password: first.value }))
      if (!token) return
      if (!result.ok) {
        message.textContent = result.status === 401 ? invalid : '設定できませんでした。別のパスワードでお試しください。'
        return
      }
      close()
      element('status').textContent = 'パスワードを設定しました。「Supabaseから取得」で再認証してください。'
      element('connect').focus()
    } catch {
      message.textContent = '接続を確認し、再度お試しください。'
    } finally {
      button.disabled = false
    }
  }
}

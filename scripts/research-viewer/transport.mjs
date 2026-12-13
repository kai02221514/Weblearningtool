// Loopback-only viewer. The release build substitutes hosted.mjs.
export async function destination() {
  const response = await fetch('/api/connection', { cache: 'no-store' })
  return (await response.json()).origin
}

export async function snapshot(input, signal) {
  const response = await fetch('/api/snapshot', {
    method: 'POST', cache: 'no-store', credentials: 'omit', signal,
    headers: { 'Content-Type': 'application/json', 'X-Research-Viewer': '1' },
    body: JSON.stringify(input),
  })
  const result = await response.json()
  return response.ok ? result : { message: result.message }
}

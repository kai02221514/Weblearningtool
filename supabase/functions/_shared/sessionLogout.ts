// The learner app has an access token, not an SDK-managed session. Always name
// the scope explicitly: Supabase's default signs out the entire account.
export async function revokeLocalSession(
  origin: string,
  publishableKey: string,
  accessToken: string,
): Promise<boolean> {
  if (!origin || !publishableKey || !accessToken) return false
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(new URL('/auth/v1/logout?scope=local', origin).href, {
        method: 'POST',
        headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}` },
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        keepalive: true,
        signal: AbortSignal.timeout(4000),
      })
      if (response.ok) return true
      // Don't treat an invalid or expired credential as confirmed revocation.
      if (response.status < 500) return false
    } catch {
      // Retry a transport failure once. No credentials or response bodies in logs.
    }
  }
  return false
}

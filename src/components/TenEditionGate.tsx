import { useEffect, useState, type ReactNode } from 'react'
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, validateSupabaseConfig } from '../config/supabase'
import { TEN_CATALOG_VERSION, TEN_EDITOR_MATERIAL } from '../domain/tenCurriculum'

async function checkEdition(signal: AbortSignal) {
  validateSupabaseConfig()
  const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/experiment_catalog_version', {
    method: 'POST', cache: 'no-store', signal,
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_material_version: TEN_EDITOR_MATERIAL }),
  })
  return response.ok && (await response.json()) === TEN_CATALOG_VERSION
}

// Check before showing either login or self-registration, including for personal study.
export function TenEditionGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState<boolean>()
  useEffect(() => {
    const controller = new AbortController()
    void checkEdition(controller.signal).catch(() => false).then(accepted => {
      if (!controller.signal.aborted) setReady(accepted)
    })
    return () => controller.abort()
  }, [])
  if (ready === undefined) return <p role="status">教材の版を確認しています。</p>
  if (!ready) return <main className="p-6"><p role="alert">10章版の接続先を確認できません。実験担当者に連絡してください。</p></main>
  return children
}

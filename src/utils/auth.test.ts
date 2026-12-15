import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildDiagnosisSavePayload, getDiagnosis, saveDiagnosis, signup } from './auth'
import { loadExperimentProgress, saveExperimentDiagnosis } from './experimentProgress'

vi.mock('../config/supabase', () => ({
  SUPABASE_FUNCTION_URL: 'https://synthetic.invalid/edge',
  SUPABASE_URL: 'https://synthetic.invalid',
  SUPABASE_PUBLISHABLE_KEY: 'synthetic',
  validateSupabaseConfig: vi.fn(),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('research signup identifies the consent screen', () => {
  const profile = { displayName: '合成ユーザー', email: 'example@example.invalid', password: 'synthetic' }

  it.each(['experiment-v1', 'experiment-ten'])('keeps personal signups free of consent in %s', async edition => {
    vi.stubEnv('VITE_LEARNING_CURRICULUM', edition)
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json({ success: true }))
    vi.stubGlobal('fetch', fetch)
    await signup(profile)
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual(profile)
  })

  it.each([
    ['experiment-v1', true], ['experiment-v1', false], ['experiment-ten', true], ['experiment-ten', false],
  ] as const)('preserves the reflection choice in %s (%s)', async (edition, reflections) => {
    vi.stubEnv('VITE_LEARNING_CURRICULUM', edition)
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json({ success: true }))
    vi.stubGlobal('fetch', fetch)
    const researchConsent = { version: 'follow-up-consent/6', reflections } as const
    await signup({ ...profile, researchConsent })
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      ...profile,
      researchConsent: edition === 'experiment-ten'
        ? { version: 'follow-up-consent/6', reflections, catalog: 'experiment-ten/v1' }
        : { version: 'follow-up-consent/6', reflections },
    })
  })
})

describe('diagnosis API payload', () => {
  it('contains only the three K-group answers', () => {
    const source = {
      programming_experience: 'yes' as const,
      rule_confidence: 'partial' as const,
      knowledge_concept: 'somewhat' as const,
      level: 'advanced',
      levelScore: 999,
      background: 'synthetic',
    }

    expect(buildDiagnosisSavePayload(source)).toEqual({
      answers: {
        programming_experience: 'yes',
        rule_confidence: 'partial',
        knowledge_concept: 'somewhat',
      },
    })
  })
})

describe('curriculum-specific diagnosis restoration', () => {
  const answers = {
    programming_experience: 'yes', rule_confidence: 'partial', knowledge_concept: 'roles_correct',
  } as const
  const diagnosis = {
    answers, diagnosisVersion: 'diagnosis-k/v2',
    completedAt: '2026-12-13T00:00:00Z', updatedAt: '2026-12-13T00:00:00Z',
  }

  it('requests the appropriate curriculum and rejects mismatched replies', async () => {
    const fetch = vi.fn(async () => Response.json({ status: 'complete', diagnosis }))
    vi.stubGlobal('fetch', fetch)
    expect(await getDiagnosis('token')).toEqual({ status: 'incomplete', reason: 'incompatible' })
    expect(fetch).toHaveBeenLastCalledWith('https://synthetic.invalid/edge/diagnosis', expect.any(Object))
    expect(await getDiagnosis('token', true)).toEqual({ status: 'complete', diagnosis })
    expect(fetch).toHaveBeenLastCalledWith('https://synthetic.invalid/edge/diagnosis?curriculum=experiment-v1', expect.any(Object))
    await expect(saveDiagnosis({ ...answers, knowledge_concept: 'unknown' }, 'token')).rejects.toThrow(/版と回答/)
    await expect(saveDiagnosis({ ...answers, knowledge_concept: 'roles_unknown' }, 'token')).rejects.toThrow(/版と回答/)
  })

  it('uses only three answers in both stores and preserves study completion and survey state', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({ success: true, status: 'complete', diagnosis }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({
        diagnosis: answers, completed_node_ids: ['html-810'], survey_issued: true,
      }))
    vi.stubGlobal('fetch', fetch)
    expect(await saveDiagnosis(answers, 'token')).toEqual(diagnosis)
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({ answers })
    await saveExperimentDiagnosis(answers, 'token')
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
      p_programming_experience: 'yes', p_rule_confidence: 'partial', p_knowledge_concept: 'roles_correct',
    })
    expect(await loadExperimentProgress('token')).toEqual({
      diagnosis: answers, completedNodeIds: ['html-810'], surveyIssued: true, surveyStageTracking: false,
    })
  })
})

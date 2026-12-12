import { describe, expect, it } from 'vitest'
import {
  CURRENT_DIAGNOSIS_VERSION,
  EXPERIMENT_DIAGNOSIS_VERSION,
  EXPERIMENT_KNOWLEDGE_CONCEPT_VALUES,
  KNOWLEDGE_CONCEPT_VALUES,
  diagnosisVersionForAnswers,
  isCompatibleDiagnosisVersion,
  isDiagnosisForCurriculum,
  validateDiagnosisAnswers,
  validateDiagnosisSaveRequest,
  validateStoredDiagnosis,
} from '../../supabase/functions/_shared/diagnosis'

const answers = {
  programming_experience: 'yes',
  rule_confidence: 'partial',
  knowledge_concept: 'somewhat',
}

describe('diagnosis contract', () => {
  it('accepts exactly the three valid K-group answers', () => {
    expect(validateDiagnosisAnswers(answers)).toEqual({ success: true, data: answers })
    expect(validateDiagnosisSaveRequest({ answers })).toEqual({ success: true, data: answers })
  })

  it.each([
    {},
    null,
    [],
    { ...answers, programming_experience: 'maybe' },
    { ...answers, rule_confidence: 'high' },
    { ...answers, knowledge_concept: 'expert' },
    { ...answers, programming_experience: null },
    { ...answers, rule_confidence: 1 },
    { ...answers, extra: 'not-persisted' },
  ])('rejects missing, unknown, null, coerced, array, and extra values: %j', candidate => {
    expect(validateDiagnosisAnswers(candidate)).toEqual({ success: false })
  })

  it.each([
    { answers, userId: 'other-user' },
    { answers, diagnosisVersion: CURRENT_DIAGNOSIS_VERSION },
    { answers, completedAt: '2026-09-05T00:00:00.000Z' },
    answers,
  ])('rejects extra or malformed save request fields: %j', request => {
    expect(validateDiagnosisSaveRequest(request)).toEqual({ success: false })
  })

  it('requires the version of the selected curriculum', () => {
    expect(isCompatibleDiagnosisVersion(CURRENT_DIAGNOSIS_VERSION)).toBe(true)
    expect(isCompatibleDiagnosisVersion(EXPERIMENT_DIAGNOSIS_VERSION)).toBe(false)
    expect(isCompatibleDiagnosisVersion(EXPERIMENT_DIAGNOSIS_VERSION, true)).toBe(true)
    expect(isCompatibleDiagnosisVersion(CURRENT_DIAGNOSIS_VERSION, true)).toBe(false)
    expect(isCompatibleDiagnosisVersion('diagnosis-k/v0')).toBe(false)
    expect(isCompatibleDiagnosisVersion('')).toBe(false)
  })

  it.each([...KNOWLEDGE_CONCEPT_VALUES, ...EXPERIMENT_KNOWLEDGE_CONCEPT_VALUES])(
    'derives the version of %s and rejects a mismatched stored record', knowledge_concept => {
      const candidate = { ...answers, knowledge_concept }
      const result = validateDiagnosisSaveRequest({ answers: candidate })
      expect(result).toEqual({ success: true, data: candidate })
      if (!result.success) throw new Error('Invalid diagnosis')
      const experiment = knowledge_concept.startsWith('roles_')
      const expected = experiment ? 'diagnosis-k/v2' : 'diagnosis-k/v1'
      expect(diagnosisVersionForAnswers(result.data)).toBe(expected)
      expect(isDiagnosisForCurriculum(result.data, experiment)).toBe(true)
      expect(isDiagnosisForCurriculum(result.data, !experiment)).toBe(false)
      const stored = {
        answers: candidate, diagnosisVersion: expected,
        completedAt: '2026-12-13T00:00:00Z', updatedAt: '2026-12-13T00:00:00Z',
      }
      expect(validateStoredDiagnosis(stored)).toEqual(stored)
      expect(validateStoredDiagnosis({ ...stored, diagnosisVersion: experiment ? 'diagnosis-k/v1' : 'diagnosis-k/v2' }))
        .toBeNull()
    },
  )

  it('accepts a complete compatible stored record and rejects invalid records', () => {
    const stored = {
      answers,
      diagnosisVersion: CURRENT_DIAGNOSIS_VERSION,
      completedAt: '2026-09-05T00:00:00.000Z',
      updatedAt: '2026-09-05T00:00:00.000Z',
    }

    expect(validateStoredDiagnosis(stored)).toEqual(stored)
    expect(validateStoredDiagnosis({ ...stored, diagnosisVersion: 'diagnosis-k/v0' })).toBeNull()
    expect(validateStoredDiagnosis({ ...stored, updatedAt: 'not-a-date' })).toBeNull()
    expect(validateStoredDiagnosis({ ...stored, updatedAt: '09/05/2026' })).toBeNull()
    expect(validateStoredDiagnosis({ ...stored, answers: { ...answers, rule_confidence: null } })).toBeNull()
  })
})

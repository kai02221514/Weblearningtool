import { evaluatePracticeCode } from './evaluatePractice'
import type { PracticeEvaluationResult } from './types'

export const SUBMISSION_NESTING_ERROR_ID = 'E_HTML_INVALID_NESTING'
export type SubmissionNestingCheck = 'detected' | 'corrected' | 'indeterminate'

// 発生の検出はhtml-021の既存ひな形内のpとstrongの1組に限定する。
const exercisePage = /^\s*<!doctype\s+html>\s*<html>\s*<head>\s*<title>[^<]*<\/title>\s*<\/head>\s*<body>([\s\S]*?)<\/body>\s*<\/html>\s*$/i
const crossedTags = /^\s*<p>\s*<strong>[^<]*<\/p>\s*<\/strong>\s*$/i

export function hasCrossedSubmissionTags(code: string): boolean {
  const body = exercisePage.exec(code)?.[1]
  return body !== undefined && crossedTags.test(body)
}

export function checkSubmissionNesting(code: string, evaluation?: PracticeEvaluationResult): SubmissionNestingCheck {
  if (hasCrossedSubmissionTags(code)) return 'detected'

  const { conditionResults } = evaluation ?? evaluatePracticeCode('html-021', code)
  if (conditionResults.some(condition => condition.id === 'closing-order' && condition.passed === true)) {
    return 'corrected'
  }
  return 'indeterminate'
}

export const SUBMISSION_NESTING_ERROR_ID = 'E_HTML_INVALID_NESTING'
export type SubmissionNestingCheck = 'detected' | 'corrected' | 'indeterminate'

// 契約はhtml-021の既存ひな形内のpとstrongの1組に限定する。
const exercisePage = /^\s*<!doctype\s+html>\s*<html>\s*<head>\s*<title>[^<]*<\/title>\s*<\/head>\s*<body>([\s\S]*?)<\/body>\s*<\/html>\s*$/i
const crossedTags = /^\s*<p>\s*<strong>[^<]*<\/p>\s*<\/strong>\s*$/i
const nestedTags = /^\s*<p>\s*<strong>[^<]*<\/strong>[^<]*<\/p>\s*$/i

export function checkSubmissionNesting(code: string): SubmissionNestingCheck {
  const body = exercisePage.exec(code)?.[1]
  if (body === undefined) return 'indeterminate'
  if (crossedTags.test(body)) return 'detected'
  if (nestedTags.test(body)) return 'corrected'
  return 'indeterminate'
}

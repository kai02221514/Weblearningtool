import { describe, expect, it } from 'vitest'
import { checkCssDeclarationSeparator, CSS_MISSING_SEMICOLON_ERROR_ID } from './cssDeclarationCheck'
import { createInitialRouteRuntimeState, recordPracticeErrorCheck } from '../route/routeRuntime'

describe('limited CSS declaration separator check', () => {
  it.each([
    ['p { color: blue font-size: 20px; }', 'detected'],
    ['p { font-size: 20px color: blue }', 'detected'],
    ['p { color: blue; font-size: 20px }', 'corrected'],
    ['p { color: blue; }', 'indeterminate'],
    ['p { color: red font-size: 20px; }', 'indeterminate'],
    ['p { color: blue font-size: 20px; } p { color: green }', 'indeterminate'],
    ['p { color: blue /* separator */ font-size: 20px; }', 'indeterminate'],
  ] as const)('%s is %s', (rule, result) => {
    expect(checkCssDeclarationSeparator(`<html><head><style>${rule}</style></head><body></body></html>`)).toBe(result)
  })

  it.each([
    '<textarea><style>p { color: blue font-size: 20px; }</style></textarea>',
    '<p title="<style>p { color: blue font-size: 20px; }</style>">例</p>',
  ])('does not recognise markup-like text as a stylesheet: %s', example => {
    expect(checkCssDeclarationSeparator(`<html><head></head><body>${example}</body></html>`))
      .toBe('indeterminate')
  })

  it('changes only the detected CSS reason and rejects duplicate, stale and invalid checks', () => {
    const initial = createInitialRouteRuntimeState()
    const at = '2026-12-02T01:00:00.000Z'
    const later = '2026-12-02T01:01:00.000Z'
    const again = '2026-12-02T01:02:00.000Z'
    const withNesting = recordPracticeErrorCheck(initial, 'E_HTML_INVALID_NESTING', 'detected', at)
    const detect = (state: typeof initial, time: string) =>
      recordPracticeErrorCheck(state, CSS_MISSING_SEMICOLON_ERROR_ID, 'detected', time)
    const active = detect(withNesting, at)

    expect(active.result.route.find(node => node.nodeId === 'css-011')?.reasons)
      .toEqual(expect.arrayContaining([expect.objectContaining({ reasonCode: 'ERROR_REMEDIATION' })]))
    expect(detect(active, later)).toBe(active)
    expect(detect(active, 'invalid')).toBe(active)
    expect(recordPracticeErrorCheck(active, 'unknown', 'detected', later)).toBe(active)

    const corrected = recordPracticeErrorCheck(active, CSS_MISSING_SEMICOLON_ERROR_ID, 'corrected', later)
    expect(corrected.errorHistory).toEqual([
      withNesting.errorHistory[0],
      expect.objectContaining({ errorId: CSS_MISSING_SEMICOLON_ERROR_ID, occurrenceCount: 1, resolved: true }),
    ])
    expect(detect(corrected, at)).toBe(corrected)
    expect(detect(corrected, again).errorHistory[1]).toMatchObject({
      occurrenceCount: 2, lastOccurredAt: again, resolved: false,
    })
  })
})

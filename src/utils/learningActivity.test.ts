// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { trackLearningActivity } from './learningActivity'
import type { LearningMetric } from './experimentSurvey'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

it('limits idle time, excludes hidden periods, rotates after 30 minutes and never serializes inputs', () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const events: LearningMetric[] = []
  const session = { id: '', lastInteraction: 0 }
  const stop = trackLearningActivity(session, metric => events.push(metric))
  const total = () => events.reduce((sum, item) => sum + (item.type === 'active' ? item.values.ms : 0), 0)
  const first = session.id
  vi.advanceTimersByTime(200_000)
  expect(total()).toBe(180_000)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'private-key' }))
  vi.advanceTimersByTime(4200)
  hidden.mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(total()).toBe(184_200)
  vi.advanceTimersByTime(1800_000)
  document.dispatchEvent(new Event('input'))
  expect(total()).toBe(184_200)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(session.id).not.toBe(first)
  vi.advanceTimersByTime(1200)
  stop()
  vi.advanceTimersByTime(30_000)
  expect(total()).toBe(185_400)
  expect(JSON.stringify(events)).not.toContain('private-key')
})

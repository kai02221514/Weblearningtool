import { describe, expect, it } from 'vitest'
import { summarize, visitVersions } from './summary.mjs'

const people = ['learner-a', 'learner-b', 'learner-c', 'learner-d', 'learner-e', 'learner-f']
const active = 'follow-up/2'
const archived = 'follow-up/1'

function question(survey_version, label) {
  return {
    survey_version, question_id: 'difficulty', position: '1', question_text: '難しさ',
    scale: JSON.stringify([{ value: 2, label: 'やや易しい' }, { value: 3, label }, { value: 4, label: 'やや難しい' }]),
  }
}

function fixture() {
  return {
    participants: people.map(participant_id => ({ participant_id })),
    displays: [
      { participant_id: 'learner-a', route_version: 'route/a', catalog_version: 'catalog/a', data_version: 'errors/a' },
      { participant_id: 'learner-a', route_version: 'route/b', catalog_version: 'catalog/b', data_version: 'errors/a' },
      { participant_id: 'learner-b', route_version: 'route/a', catalog_version: 'catalog/b', data_version: 'errors/a' },
    ],
    visits: [{ participant_id: 'learner-a', completed: 'true' }],
    errors: [{ participant_id: 'learner-a' }],
    questions: [question(active, 'ちょうどよい'), question(archived, 'どちらでもない')],
    surveys: people.slice(0, 5).map((participant_id, index) => ({
      participant_id, survey_version: index === 4 ? archived : active, submitted: String(index !== 2),
    })),
    answers: [['answered', '2'], ['answered', '3'], ['unsubmitted', ''], ['not_applicable', ''], ['unseen', '']]
      .map(([state, score], index) => ({
        participant_id: people[index], survey_version: index === 4 ? archived : active, question_id: 'difficulty', state, score,
      })),
  }
}

describe('research viewer summaries', () => {
  it('counts submission and eligibility states separately and keeps edition scales distinct', () => {
    const view = summarize(fixture(), {})
    expect({ total: view.participants.length, issued: view.issued, submitted: view.submitted })
      .toEqual({ total: 6, issued: 5, submitted: 4 })
    expect(view.questions).toHaveLength(2)
    expect(view.questions[0]).toMatchObject({
      survey_version: archived, applicable: 1, median: null, counts: { unseen: 1, answered: 0 },
    })
    expect(view.questions[1]).toMatchObject({
      survey_version: active, applicable: 3, median: 2.5, range: [2, 3],
      counts: { answered: 2, unsubmitted: 1, not_applicable: 1 },
      distribution: [{ value: 2, count: 1 }, { value: 3, count: 1, label: 'ちょうどよい' }, { value: 4, count: 0 }],
    })
  })

  it('requires all display filters to match the same recorded display', () => {
    const data = fixture()
    expect(visitVersions(data).route_version).toEqual(['route/a', 'route/b'])
    expect(summarize(data, { route_version: 'route/a', catalog_version: 'catalog/b' }).participants).toEqual(['learner-b'])
    expect(summarize(data, { survey_version: archived, route_version: 'route/a' }).participants).toEqual([])
  })
})

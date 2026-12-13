import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { csvExports, writeExport } from './research-csv-export.mjs'

let directory

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'learning-export-'))
})
afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

function analysis(version) {
  return {
    manifest: [{ schema_version: version, exported_at: '2026-12-12T00:00:00Z' }],
    participants: [{ participant_id: 'participant-test', user_id: 'private-auth-id' }],
    displays: [],
    candidates: [],
    visits: [],
    errors: [],
    surveys: [],
    questions: [],
    answers: [],
  }
}

describe('research CSV version compatibility', () => {
  it('continues to write the original headers for an analysis/1 server', async () => {
    const destination = join(directory, 'legacy')
    await writeExport(destination, analysis('analysis/1'), csvExports.export)
    expect(await readdir(destination)).not.toContain('visit_stages.csv')
    expect(await readFile(join(destination, 'answers.csv'), 'utf8'))
      .toBe('participant_id,survey_id,survey_version,question_id,state,score\r\n')
    expect(await readFile(join(destination, 'displays.csv'), 'utf8'))
      .toBe('participant_id,display_id,route_version,catalog_version,data_version\r\n')
    expect(await readFile(join(destination, 'visits.csv'), 'utf8'))
      .toBe('participant_id,visit_id,node_id,entry,display_id,completed\r\n')
    expect(await readFile(join(destination, 'participants.csv'), 'utf8'))
      .toBe('participant_id\r\n"participant-test"\r\n')
    expect((await stat(destination)).mode & 0o077).toBe(0)
    expect((await stat(join(destination, 'answers.csv'))).mode & 0o077).toBe(0)
  })

  it('writes stages, per-question scale and fixed visit anchors for analysis/2', async () => {
    const destination = join(directory, 'revised')
    const bundle = {
      ...analysis('analysis/2'),
      displays: [{
        participant_id: 'participant-test', display_id: 'display-test', route_version: 'route-spec/1.2',
        catalog_version: 'experiment-todo/v1', data_version: 'experiment-errors/v1', display_sequence: 2,
      }],
      visits: [{
        participant_id: 'participant-test', visit_id: 'visit-practice', node_id: 'js-820',
        entry: 'recommendation', display_id: 'display-test', completed: true, visit_sequence: 1,
      }],
      visit_stages: [{ participant_id: 'participant-test', visit_id: 'visit-practice', stage: 'practice', internal: 'discard' }],
      questions: [{
        survey_version: 'follow-up/2',
        question_id: 'practice_difficulty_js',
        position: 1,
        question_text: '難しさ',
        target: 'practice_js',
        section: '教材・実践課題の難しさ',
        scale: [{ value: 3, label: 'ちょうどよかった' }],
      }],
      answers: [{
        participant_id: 'participant-test',
        survey_id: 'survey-test',
        survey_version: 'follow-up/2',
        question_id: 'practice_difficulty_js',
        state: 'answered',
        score: 3,
        reference_visit_id: 'visit-practice',
      }],
    }
    await writeExport(destination, bundle, csvExports.export)
    expect(await readFile(join(destination, 'displays.csv'), 'utf8'))
      .toBe('participant_id,display_id,route_version,catalog_version,data_version,display_sequence\r\n'
        + '"participant-test","display-test","route-spec/1.2","experiment-todo/v1","experiment-errors/v1","2"\r\n')
    expect(await readFile(join(destination, 'visits.csv'), 'utf8'))
      .toBe('participant_id,visit_id,node_id,entry,display_id,completed,visit_sequence\r\n'
        + '"participant-test","visit-practice","js-820","recommendation","display-test","true","1"\r\n')
    expect(await readFile(join(destination, 'visit_stages.csv'), 'utf8'))
      .toBe('participant_id,visit_id,stage\r\n"participant-test","visit-practice","practice"\r\n')
    expect(await readFile(join(destination, 'questions.csv'), 'utf8'))
      .toContain('"[{""value"":3,""label"":""ちょうどよかった""}]","教材・実践課題の難しさ"')
    expect(await readFile(join(destination, 'answers.csv'), 'utf8'))
      .toBe('participant_id,survey_id,survey_version,question_id,state,score,reference_visit_id\r\n'
        + '"participant-test","survey-test","follow-up/2","practice_difficulty_js","answered","3","visit-practice"\r\n')
    expect(await readFile(join(destination, 'manifest.csv'), 'utf8')).toContain('"analysis/2"')
  })

  it('writes the edition metadata for actual visits and leaves older visits without inferred editions', async () => {
    const destination = join(directory, 'editions')
    const bundle = {
      ...analysis('analysis/3'),
      visit_stages: [],
      visits: [{
        participant_id: 'participant-test', visit_id: 'visit-latest', node_id: 'js-820',
        entry: 'list', display_id: null, completed: false, visit_sequence: 1,
        material_version: 'experiment-lessons/v2', question_set_version: 'quiz-js-820/v1.0',
      }, {
        participant_id: 'participant-test', visit_id: 'visit-legacy', node_id: 'js-820',
        entry: 'list', display_id: null, completed: false, visit_sequence: 2,
        material_version: null, question_set_version: null,
      }],
    }
    await writeExport(destination, bundle, csvExports.export)
    expect(await readFile(join(destination, 'visits.csv'), 'utf8'))
      .toBe('participant_id,visit_id,node_id,entry,display_id,completed,visit_sequence,material_version,question_set_version\r\n'
        + '"participant-test","visit-latest","js-820","list",,"false","1","experiment-lessons/v2","quiz-js-820/v1.0"\r\n'
        + '"participant-test","visit-legacy","js-820","list",,"false","2",,\r\n')
    expect(await readFile(join(destination, 'manifest.csv'), 'utf8')).toContain('"analysis/3"')
  })

  it('leaves no partial directory for an unsupported or incomplete bundle', async () => {
    const destination = join(directory, 'invalid')
    for (const version of ['analysis/2', 'analysis/3', 'analysis/4', 'reflections/1']) {
      await expect(writeExport(destination, analysis(version), csvExports.export))
        .rejects.toThrow('管理APIの出力形式が対応版と一致しません。')
    }
    expect(await readdir(directory)).toEqual([])
  })

  it('leaves reflections separately consented and preserves protection for spreadsheet formulas', async () => {
    const destination = join(directory, 'reflections')
    const reflections = {
      manifest: [{ schema_version: 'reflections/1', exported_at: '2026-12-12T00:00:00Z' }],
      reflections: [{ participant_id: 'participant-test', node_id: 'js-820', version: 'metacognition/experiment-v1',
        concept_ids: ['callback'], note: '\t＝テスト' }],
    }
    await writeExport(destination, reflections, csvExports['export-reflections'])
    expect((await readdir(destination)).sort()).toEqual(['manifest.csv', 'reflections.csv'])
    expect(await readFile(join(destination, 'reflections.csv'), 'utf8')).toContain('"\'\t＝テスト"')
  })
})

it('exports only pseudonymous extended columns and protects multiline feedback against spreadsheet formulas', async () => {
  const target = join(directory, 'metrics')
  await writeExport(target, {
    manifest: [{ schema_version: 'metrics/1' }],
    diagnoses: [], activity: [],
    events: [{ participant_id: 'learner', user_id: 'private-id', checks: { css: 'detected' } }],
    comments: [{ participant_id: 'learner', survey_id: 'ticket', feedback: '＝1+1\n"感想"' }],
  }, csvExports['export-metrics'])
  const events = await readFile(join(target, 'events.csv'), 'utf8')
  expect(events).not.toContain('private-id')
  expect(events).toContain('""css"":""detected""')
  expect(await readFile(join(target, 'comments.csv'), 'utf8')).toContain(`"'＝1+1\n""感想"""`)
})

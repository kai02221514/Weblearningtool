import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const analysisV1Columns = {
  participants: ['participant_id'],
  displays: ['participant_id', 'display_id', 'route_version', 'catalog_version', 'data_version'],
  candidates: ['participant_id', 'display_id', 'node_id', 'position', 'startable', 'reason_codes'],
  visits: ['participant_id', 'visit_id', 'node_id', 'entry', 'display_id', 'completed'],
  errors: ['participant_id', 'error_id', 'visit_id', 'error_code', 'origin', 'explanation_shown', 'review_shown'],
  surveys: ['participant_id', 'survey_id', 'survey_version', 'display_id', 'node_id', 'visit_id', 'error_id', 'submitted'],
  questions: ['survey_version', 'question_id', 'position', 'question_text', 'target', 'scale'],
  answers: ['participant_id', 'survey_id', 'survey_version', 'question_id', 'state', 'score'],
  manifest: ['schema_version', 'exported_at'],
}

const analysisV2Columns = {
  ...analysisV1Columns,
  displays: [...analysisV1Columns.displays, 'display_sequence'],
  visits: [...analysisV1Columns.visits, 'visit_sequence'],
  visit_stages: ['participant_id', 'visit_id', 'stage'],
  questions: [...analysisV1Columns.questions, 'section'],
  answers: [...analysisV1Columns.answers, 'reference_visit_id'],
}

const analysisV3Columns = {
  ...analysisV2Columns,
  visits: [...analysisV2Columns.visits, 'material_version', 'question_set_version'],
}

export const csvExports = {
  export: {
    rpc: 'export_experiment_analysis',
    versions: { 'analysis/1': analysisV1Columns, 'analysis/2': analysisV2Columns, 'analysis/3': analysisV3Columns },
  },
  'export-reflections': {
    rpc: 'export_experiment_reflections',
    versions: {
      'reflections/1': {
        reflections: ['participant_id', 'node_id', 'version', 'concept_ids', 'note'],
        manifest: analysisV1Columns.manifest,
      },
    },
  },
}

function csvCell(value, column) {
  if (value == null) return ''
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const formulaStart = column === 'note' ? /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u : /^\s*[=+@-]/u
  const safe = typeof value === 'string' && formulaStart.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export async function writeExport(destination, dataset, { versions }) {
  const version = dataset?.manifest?.[0]?.schema_version
  const columns = Object.hasOwn(versions, version) ? versions[version] : undefined
  if (!columns || dataset.manifest.length !== 1
    || !Object.keys(columns).every(table => Array.isArray(dataset[table]))) {
    throw new Error('管理APIの出力形式が対応版と一致しません。')
  }
  await mkdir(destination, { mode: 0o700 })
  try {
    // The manifest is written last so its presence marks a complete export.
    const { manifest, ...tables } = columns
    for (const [table, fields] of [...Object.entries(tables), ['manifest', manifest]]) {
      const rows = dataset[table].map(row => fields.map(field => csvCell(row[field], field)).join(','))
      await writeFile(resolve(destination, table + '.csv'), [fields.join(','), ...rows].join('\r\n') + '\r\n', {
        mode: 0o600,
        flag: 'wx',
      })
    }
  } catch {
    await rm(destination, { recursive: true, force: true })
    throw new Error('CSVの保存に失敗しました。')
  }
}

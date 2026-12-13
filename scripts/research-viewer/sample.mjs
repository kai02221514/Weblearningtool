import { csvExports } from '../research-csv-schema.mjs'
import { toCsv } from './reports.mjs'

// The demo goes through the same CSV reader and checks as a folder import.
export function sampleFiles() {
  const files = []
  function folder(command, version, tables) {
    const layout = csvExports[command].versions[version]
    for (const [table, fields] of Object.entries(layout)) {
      const rows = table === 'manifest' ? [[version, '2026-12-13T09:00:00+09:00']] : tables[table] ?? []
      const name = table + '.csv'
      const blob = new Blob([toCsv({ fields, rows })])
      files.push({ name, size: blob.size, webkitRelativePath: command + '/' + name, arrayBuffer: () => blob.arrayBuffer() })
    }
  }
  const a = 'DEMO-01'
  const b = 'DEMO-02'
  const c = 'DEMO-03'
  const css = 'css-811'
  const form = 'html-880'
  const js = 'js-810'
  const code = 'E_EXP_CSS_DECLARATION_SEPARATOR'
  const scale = JSON.stringify(['易しい', 'やや易しい', 'ちょうどよかった', 'やや難しい', '難しい']
    .map((label, i) => ({ label, value: i + 1 })))
  folder('export', 'analysis/3', {
    participants: [[a], [b], [c]],
    displays: [[a, 'D1', 'demo', 'demo', 'demo', 1]],
    candidates: [[a, 'D1', css, 1, true, '["DIAGNOSIS_START"]']],
    visits: [[a, 'V1', css, 'recommendation', 'D1', true, 1, 'demo', 'demo'],
      [a, 'V2', form, 'list', '', true, 2, 'demo', 'demo'], [a, 'V3', js, 'list', '', true, 3, 'demo', 'demo'],
      [b, 'V4', css, 'list', '', true, 1, 'demo', 'demo'], [c, 'V5', css, 'list', '', false, 1, 'demo', 'demo']],
    visit_stages: [[a, 'V1', 'quiz'], [a, 'V1', 'practice'], [a, 'V2', 'reflection'], [b, 'V4', 'quiz']],
    errors: [[a, 'E1', 'V1', code, 'natural', true, true]],
    surveys: [[a, 'S1', 'follow-up/2', 'D1', css, 'V1', 'E1', true], [b, 'S2', 'follow-up/2', '', '', '', '', false]],
    questions: [['follow-up/2', 'Q1', 1, 'CSSの教材の難しさはどうでしたか？', 'material_css', scale, '教材の難しさ']],
    answers: [[a, 'S1', 'follow-up/2', 'Q1', 'answered', 3, 'V1'], [b, 'S2', 'follow-up/2', 'Q1', 'unsubmitted', '', 'V4']],
  })
  folder('export-metrics', 'metrics/1', {
    diagnoses: [[a, 'no', 'partial', 'roles_correct'], [b, 'yes', 'confident', 'roles_correct'], [c, 'no', 'low', 'roles_unknown']],
    events: [[a, 1, '', '', 'timer', 1, '', '', '', '', '', 'start', ''],
      [a, 2, 'V1', css, 'quiz', 1, 1, 3, 2, false, '', '', ''], [a, 3, 'V1', css, 'quiz', 2, 3, 3, 2, true, '', '', ''],
      [a, 4, 'V1', css, 'practice', 1, '', '', '', '', JSON.stringify({ [code]: 'detected' }), '', ''],
      [a, 5, 'V1', css, 'hint', 1, '', '', '', '', '', '', ''],
      [a, 6, 'V1', css, 'practice', 2, '', '', '', '', JSON.stringify({ [code]: 'corrected' }), '', ''],
      [a, 7, 'V2', form, 'preference', 1, '', '', '', '', '', 'select', js],
      [a, 8, '', '', 'timer', 2, '', '', '', '', '', 'notice', ''],
      [b, 1, 'V4', css, 'quiz', 1, 2, 3, 2, true, '', '', '']],
    activity: [[a, 'V1', css, 'T1', 'active/1', 231.5], [a, 'V2', form, 'T1', 'active/1', 310],
      [b, 'V4', css, 'T2', 'active/1', 189], [c, 'V5', css, 'T3', 'active/1', 65]],
    comments: [[a, 'S1', 'ヒントを見て、区切り文字の間違いに気づけました。']],
  })
  return files
}

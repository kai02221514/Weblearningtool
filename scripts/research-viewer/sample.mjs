import { csvExports } from '../research-csv-schema.mjs'
import { toCsv } from './reports.mjs'

// The demo goes through the same CSV reader and checks as a folder import.
export function sampleFiles(route = false) {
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
  // Show a subset of both versions to demonstrate the comparison report.
  const version = route ? 'follow-up/5' : 'follow-up/4'
  const agreement = JSON.stringify(['全くそう思わない', 'あまりそう思わない', 'どちらともいえない', 'ややそう思う', 'とてもそう思う']
    .map((label, i) => ({ label, value: i + 1 })))
  const cssQuestion = position => ['material_difficulty_css', position, 'CSSの教材の難しさはどうでしたか？', 'material_css', scale, '教材の難しさ']
  const recommendation = '推薦について'
  const reflection = '振り返り・今後の学習'
  const listAnswers = { V2: ['D2', 'yes'], V4: ['D4', 'no'] }
  folder('export', route ? 'analysis/5' : 'analysis/3', {
    route_references: [[a, 'S1', 'initial_recommendation_fit', 1, css, 'D1', ''],
      [a, 'S1', 'learning_sequence_fit', 1, css, '', 'V1'], [a, 'S1', 'learning_sequence_fit', 2, form, '', 'V2'],
      [a, 'S1', 'learning_sequence_fit', 3, js, '', 'V3']],
    participants: [[a], [b], [c]],
    displays: [[a, 'D1', 'demo', 'demo', 'demo', 1],
      ...(route ? [[a, 'D2', 'demo', 'demo', 'demo', 2], [a, 'D3', 'demo', 'demo', 'demo', 3],
        [b, 'D4', 'demo', 'demo', 'demo', 1]] : [])],
    candidates: [[a, 'D1', css, 1, true, '["DIAGNOSIS_START"]'],
      ...(route ? [[a, 'D1', form, 2, true, '["NEXT_UNLOCKED"]'], [a, 'D1', js, 3, false, '[]'],
        [a, 'D2', form, 1, true, '["PREREQUISITE","NEXT_UNLOCKED"]'], [a, 'D3', 'html-840', 1, true, '["NEXT_UNLOCKED"]'], [a, 'D3', js, 2, true, '["REFLECTION_FLAG"]'],
        [b, 'D4', css, 1, true, '["DIAGNOSIS_START"]']] : [])],
    visits: [[a, 'V1', css, 'recommendation', 'D1', true, 1, 'demo', 'demo'],
      [a, 'V2', form, 'list', '', true, 2, 'demo', 'demo'], [a, 'V3', js, route ? 'recommendation' : 'list', route ? 'D3' : '', true, 3, 'demo', 'demo'],
      ...(route ? [[a, 'V6', css, 'support', '', false, 4, 'demo', 'demo']] : []),
      [b, 'V4', css, 'list', '', true, 1, 'demo', 'demo'], [c, 'V5', css, 'list', '', false, 1, 'demo', 'demo']]
      .map(row => route ? row.concat(listAnswers[row[1]] ?? ['', '']) : row),
    visit_stages: [[a, 'V1', 'quiz'], [a, 'V1', 'practice'], [a, 'V2', 'reflection'], [b, 'V4', 'quiz']],
    errors: [[a, 'E1', 'V1', code, 'seeded', true, true]],
    surveys: [[a, 'S1', version, route ? 'D3' : 'D1', route ? js : css, route ? 'V3' : 'V1', 'E1', true], [b, 'S2', 'follow-up/2', '', '', '', '', false]],
    questions: [
      ...(route ? [
        [version, 'initial_recommendation_fit', 18, '学習を始める前の知識や経験を考えると、最初におすすめされた『○○』は、学習の出発点として自分に合っていましたか。', 'initial_recommendation', agreement, '学習の出発点と順番'],
        [version, 'learning_sequence_fit', 19, '今回、各単元を初めて学んだ順番は、自分の理解の進み方に合っていましたか。', 'first_visits', agreement, '学習の出発点と順番'],
      ] : []),
      ['follow-up/2', ...cssQuestion(8)],
      [version, 'reason_acceptance', 4, '表示された理由を読んで、この単元が今の自分に勧められたことに納得できましたか。', 'reason', agreement, recommendation],
      [version, 'timing_fit', 5, 'それまでに学んだ内容を考えると、この単元をこの時点で学ぶのは、自分に合っていましたか。', 'completed_recommendation', agreement, recommendation],
      [version, 'error_explanation', 6, 'エラーの説明を見て、原因が分かりましたか。', 'explanation', agreement, 'エラー支援'],
      [version, 'review_guidance', 7, 'エラー後の復習案内を見て、次に何を見直せばよいかが分かりましたか。', 'review', agreement, 'エラー支援'],
      [version, ...cssQuestion(9)],
      [version, 'reflection_future_practice', 15, '振り返りは、今後練習したいことや、もう一度確認したいことを決める手がかりになりましたか。', 'reflection', agreement, reflection],
      [version, 'learning_continuation_intent', 17, '今回の学習を終えた今、これからもプログラミングの学習を続けたいと思いますか。', 'learning_started', agreement, reflection],
    ],
    answers: [
      ...(route ? [[a, 'S1', version, 'initial_recommendation_fit', 'answered', 4, ''],
        [a, 'S1', version, 'learning_sequence_fit', 'answered', 3, '']] : []),
      [a, 'S1', version, 'reason_acceptance', 'answered', 4, ''],
      [a, 'S1', version, 'timing_fit', 'answered', 3, ''],
      [a, 'S1', version, 'error_explanation', 'answered', 4, ''],
      [a, 'S1', version, 'review_guidance', 'answered', 3, ''],
      [a, 'S1', version, 'material_difficulty_css', 'answered', 3, route ? 'V6' : 'V1'],
      [a, 'S1', version, 'reflection_future_practice', 'answered', 2, 'V2'],
      [a, 'S1', version, 'learning_continuation_intent', 'answered', 5, ''],
      [b, 'S2', 'follow-up/2', 'material_difficulty_css', 'unsubmitted', '', 'V4'],
    ],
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

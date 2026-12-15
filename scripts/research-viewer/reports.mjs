import { comparison } from './comparison.mjs'
import { answerStates, groupRows, summarize, repairSummary } from './summary.mjs'

const revisedItems = new Map([
  ['reason_acceptance', '理由への納得'],
  ['timing_fit', '学習時点の適合'],
  ['reflection_future_practice', '今後の練習・復習'],
  ['learning_continuation_intent', '学習継続意欲'],
])

const revisedVersions = new Set(['follow-up/3', 'follow-up/4', 'follow-up/5', 'follow-up/6'])

// Only the revised surveys require completion before issuance.
export function isRevisedSurvey(row) {
  return revisedVersions.has(row?.survey_version)
}

export function isRevisedItem(question) {
  return isRevisedSurvey(question) && revisedItems.has(question.question_id)
}

export const units = new Map(Object.entries({
  'html-800': '3言語の役割', 'html-810': '見出しと段落', 'html-840': '一覧',
  'html-880': 'フォーム', 'css-811': '色と余白', 'js-810': '入力の表示',
  'js-820': 'イベント処理', 'js-830': '一覧への追加',
  'html-900': '第1章 三言語の役割', 'html-910': '第2章 文章の構成',
  'html-940': '第3章 一覧と分類', 'html-980': '第4章 フォーム',
  'css-911': '第5章 見た目と幅', 'css-912': '第6章 レイアウト',
  'js-910': '第7章 表示の変更', 'js-920': '第8章 イベントと関数',
  'js-930': '第9章 入力処理', 'js-940': '第10章 配列と一覧',
}))
const localPractice = new Set(['css-912', 'js-940'])
export function usesCurrentTenMaterial(visit) {
  return visit.material_version === (localPractice.has(visit.node_id)
    ? 'experiment-lessons/ten-v2' : 'experiment-lessons/ten-v1')
}

function practiceFormat(visit) {
  if (visit.material_version === 'experiment-lessons/ten-v1') {
    return visit.node_id === 'html-900' || localPractice.has(visit.node_id) ? '選択式' : 'コード編集'
  }
  if (visit.material_version === 'experiment-lessons/ten-v2' && localPractice.has(visit.node_id)) return 'コード編集'
}
const names = {
  yes: 'あり', no: 'なし', confident: '概ね理解している', partial: '一部は理解している',
  low: 'あまり自信がない', none: 'ほとんど分からない', roles_correct: 'CSS → JavaScript → HTML（正解）',
  roles_unknown: '分からない', roles_swap_html_css: 'HTML → JavaScript → CSS', roles_swap_css_js: 'JavaScript → CSS → HTML',
  start: '開始', pause: '一時停止', resume: '再開', cancel: '取消', notice: '休憩通知',
  select: '希望を指定', keep: '前回の希望を維持', clear: '希望を解除',
  recommendation: '推薦', list: '単元一覧', support: 'エラー支援',
  quiz: '確認テスト', practice: '実践', reflection: '振り返り',
  natural: '自発', seeded: '教材由来', unknown: '由来不明',
}
export const label = key => Object.hasOwn(names, key) ? names[key] : key
const influence = new Map([['yes', 'はい'], ['no', 'いいえ']])
export const influenceLabel = answer => influence.get(answer) ?? ''
const unit = id => units.has(id) ? id + ' ' + units.get(id) : id
const flag = value => value === 'true' ? 'あり' : 'なし'
const by = field => (a, b) => a.participant_id.localeCompare(b.participant_id) || Number(a[field]) - Number(b[field])
const key = (row, field) => JSON.stringify([row.participant_id, row[field]])
const duration = rows => rows.length ? rows.reduce((sum, row) => sum + Math.round(+row.seconds * 1000), 0) / 1000 : ''
const pass = rows => rows.length ? rows.filter(row => row.passed === 'true').length : ''
const surveyState = row => !row ? '未発行' : row.submitted === 'true' ? '提出済み' : '未提出'

// The list answer belongs to one visit, independent of direct recommendation clicks.
function listChoices(t) {
  if (!t.visits?.some(v => v.recommendation_influence !== undefined)) return { fields: [], values: () => [] }
  const fields = ['推薦が選択理由（本人申告）', '一覧選択時の提示順', '一覧選択時の順位', '一覧選択時の表示ID']
  const choices = new Map()
  const displays = new Map(t.displays.map(d => [key(d, 'display_id'), d.display_sequence]))
  const candidates = groupRows(t.candidates, c => key(c, 'display_id'))
  for (const v of t.visits) {
    if (v.entry !== 'list' || !v.list_display_id) continue
    const display = key(v, 'list_display_id')
    const rank = candidates.get(display)?.find(c => c.node_id === v.node_id && c.startable === 'true')?.position
    choices.set(key(v, 'visit_id'), [influenceLabel(v.recommendation_influence), displays.get(display), rank, v.list_display_id])
  }
  const empty = fields.map(() => '')
  return { fields, values: (id, visit) => choices.get(JSON.stringify([id, visit])) ?? empty }
}

export function scope(tables, filters, participant, excluded = new Set()) {
  const normalized = { ...tables, displays: tables.displays ?? [], surveys: tables.surveys ?? [], visits: [], errors: [], questions: [], answers: [] }
  const ids = summarize(normalized, filters).participants.filter(id => !excluded.has(id)).sort()
  const selected = new Set(ids.filter(id => !participant || id === participant))
  const rows = Object.fromEntries(Object.entries(tables).map(([name, list]) =>
    [name, list.filter(row => !('participant_id' in row) || selected.has(row.participant_id))]))
  return { ids, rows }
}

function practiceLabels(attempts) {
  const pending = new Set()
  return attempts.map(row => {
    const results = Object.entries(JSON.parse(row.checks)).map(([code, state]) => {
      const id = JSON.stringify([row.participant_id, row.visit_id, code])
      let status = '判定不能'
      if (state === 'detected') {
        status = '検出'
        pending.add(id)
      }
      if (state === 'corrected') status = pending.delete(id) ? '検出後に修正' : '条件を満たす'
      return code + '　' + status
    })
    return [row.participant_id, unit(row.node_id), row.occurrence, results.join('\n') || '対象エラーなし',
      row.event_sequence, row.visit_id]
  })
}

// Only use anchors frozen when the survey was issued. A unit may have multiple visits.
function referenceRows(t, questions, questionKey, errors, visits, quizzes, activity) {
  const surveys = new Map(t.surveys.map(s => [key(s, 'survey_id'), s]))
  const tests = groupRows(quizzes, r => key(r, 'visit_id'))
  const times = groupRows(activity, r => key(r, 'visit_id'))
  const rankKey = r => JSON.stringify([r.participant_id, r.display_id, r.node_id])
  const ranks = new Map(t.candidates.map(r => [rankKey(r), r.position]))
  return t.answers.map(answer => {
    const survey = surveys.get(key(answer, 'survey_id'))
    const question = questions.get(questionKey(answer))
    const target = question.target
    const applicable = !['not_applicable', 'unseen'].includes(answer.state)
    const recommendation = applicable && ['recommendation', 'reason', 'completed_recommendation'].includes(target)
    const error = applicable && ['explanation', 'review'].includes(target)
      ? errors.get(key(survey, 'error_id')) : undefined
    const anchor = recommendation ? survey.visit_id : error?.visit_id || answer.reference_visit_id
    const visitKey = JSON.stringify([answer.participant_id, anchor])
    const visit = applicable && anchor ? visits.get(visitKey) : undefined
    const refs = (t.route_references ?? []).filter(r => r.participant_id === answer.participant_id &&
      r.survey_id === answer.survey_id && r.question_id === answer.question_id).sort((a, b) => +a.position - +b.position)
    const initial = refs.find(r => r.display_id)
    const node = initial?.node_id ?? (recommendation ? survey.node_id : visit?.node_id)
    let context = '参照記録なし'
    if (!applicable) context = answerStates[answer.state]
    else if (answer.survey_version === 'follow-up/6') context = 'アプリ全体'
    else if (initial) context = '初回診断後の推薦'
    else if (target === 'first_visits') context = refs.map(r => unit(r.node_id)).join(' → ')
    else if (target === 'learning_started') context = '学習全体'
    else if (recommendation && node) context = visit ? '推薦から開始' : '候補表示のみ'
    else if (error) context = label(error.origin) + 'のエラー'
    else if (visit) context = label(visit.entry)
    const format = visit && target?.startsWith('practice_') && practiceFormat(visit)
    if (format) context += '（' + format + '）'
    let comparison = ''
    if (node && survey.node_id && !recommendation) {
      if (node !== survey.node_id) comparison = '別単元'
      else if (!visit || !survey.visit_id) comparison = '同一単元・履修比較不可'
      else comparison = survey.visit_id === anchor ? '同一履修' : '同一単元・別履修'
    }
    const attempts = visit && tests.get(visitKey)
    const seconds = visit ? duration(times.get(visitKey) ?? []) : ''
    return [answer.participant_id, question.position, question.question_text, answerStates[answer.state], answer.score,
      unit(node), context, comparison, visit?.visit_sequence, visit?.visit_id,
      initial?.display_id ?? (recommendation ? survey.display_id : ''),
      initial || recommendation ? ranks.get(rankKey(initial ?? survey)) : '',
      error?.error_code, error && flag(error.explanation_shown), error && flag(error.review_shown),
      attempts?.[0]?.score, visit && t.events ? attempts?.length ?? 0 : '', seconds,
      answer.survey_version, answer.survey_id, answer.question_id]
  })
}

export function reports(t) {
  const result = []
  const add = (id, title, note, fields, rows) => result.push({ id, title, note, fields: ['参加者ID', ...fields], rows })
  const events = [...(t.events ?? [])].sort(by('event_sequence'))
  const quizzes = events.filter(e => e.kind === 'quiz')
  const attempts = events.filter(e => e.kind === 'practice')
  const hints = events.filter(e => e.kind === 'hint')
  const visits = [...(t.visits ?? [])].sort(by('visit_sequence'))
  const activity = t.activity ?? []
  const personal = rows => {
    const groups = groupRows(rows, row => row.participant_id)
    return id => groups.get(id) ?? []
  }
  const quizFor = personal(quizzes)
  const attemptsFor = personal(attempts)
  const visitsFor = personal(visits)
  const secondsFor = personal(activity)
  const surveys = personal(t.surveys ?? [])
  const count = list => list.length || ''
  const columns = [
    ['完了した履修', t.visits, id => visitsFor(id).filter(v => v.completed === 'true').length],
    ['受験回数', t.events, id => count(quizFor(id))],
    ['合格回数', t.events, id => pass(quizFor(id))],
    ['実践判定', t.events, id => count(attemptsFor(id))],
    ['学習秒数', t.activity, id => duration(secondsFor(id))],
    ['アンケート', t.surveys, id => surveyState(surveys(id)[0])],
    ...[['初回診断', t.diagnoses], ['自由記述', t.comments?.filter(row => row.feedback)], ['振り返り', t.reflections]]
      .map(([title, list]) => {
        const group = personal(list ?? [])
        return [title, list, id => group(id).length ? 'あり' : '']
      }),
  ].filter(([, loaded]) => loaded)
  add('overview', '参加者一覧', '参加者IDを選ぶと個別の結果に絞り込めます。通常出力があれば学習ルート比較図を開きます。「—」は該当する記録がない項目です。',
    columns.map(([title]) => title), t.participants.map(({ participant_id: id }) => [id, ...columns.map(([, , get]) => get(id))]))

  const { people, displays, history } = comparison(t)
  const choices = listChoices(t)
  for (const row of history) {
    const values = choices.values(row.参加者ID, row.履修ID)
    choices.fields.forEach((name, i) => { row[name] = values[i] })
  }
  if (t.visits) add('route-map', '学習ルート比較',
    '参加者IDを選ぶと、推薦された候補と実際に開いた単元を図で比較できます。',
    ['推薦の表示回数', '履修回数', '再訪数', '推薦経由', '一覧経由', '支援経由'],
    people.map(p => [p.参加者ID, p.候補なし表示 + p.単一候補表示 + p.複数候補表示,
      p.履修回数, p.再訪数, p.推薦経由, p.一覧経由, p.支援経由]))
  function addRecords(id, title, note, records) {
    if (!records.length) return
    const fields = Object.keys(records[0])
    add(id, title, note, fields.slice(1), records.map(record => fields.map(field => record[field])))
  }
  addRecords('comparison', '参加者別の比較',
    '1人1行。参加者IDから履修明細を確認できます。/5は発行時の開始位置と順序、/6は利用全体を評価します。修正の主集計と補足は合算しません。希望一致の分母は直後の履修がある明示的な選択です。', people)
  addRecords('route-displays', '推薦の選択機会',
    '1表示1行。開始可能な候補のうち、推薦欄から直接開いた記録を集計します。紐付けがなくても拒否を意味しません。一覧での回答は「初回と再訪の明細」で確認できます。', displays)
  addRecords('route-history', '初回と再訪の明細',
    '1履修1行。表示順と履修順は独立です。初回得点と計測時間はこの履修の記録だけを使います。', history)
  if (t.route_references?.length) add('route-references', '発行時の学習経路',
    '/5の追加2問に提示した単元です。開始位置は表示、初回開始順は履修を参照します。',
    ['評価票ID', '設問ID', '順番', '単元', '表示ID', '履修ID'],
    t.route_references.map(r => [r.participant_id, r.survey_id, r.question_id, r.position, unit(r.node_id), r.display_id, r.visit_id]))

  if (t.events || t.activity || t.visits) {
    const groups = groupRows([...visits, ...quizzes, ...attempts, ...hints, ...activity], row => key(row, 'node_id'))
    const pastIntroPractice = new Set((t.visit_stages ?? []).filter(r => r.stage === 'practice')
      .map(r => key(r, 'visit_id')))
    add('units', '単元別の結果', '同じ参加者・単元の再履修を含めて集計します。学習時間は負担・計測品質の確認用です。',
      ['単元', '完了履修', '受験回数', '合格回数', '実践判定', 'ヒント', '学習秒数'],
      Array.from(groups.values(), rows => {
        const tests = rows.filter(r => r.kind === 'quiz')
        const study = rows.filter(r => 'completed' in r)
        const intro = rows[0].node_id === 'html-900'
        const local = localPractice.has(rows[0].node_id)
        const formats = [...new Set(study.map(practiceFormat).filter(Boolean))]
        let practice = count(rows.filter(r => r.kind === 'practice'))
        if (local) practice = (formats.length ? formats.join('・') + '・' : '') + '判定収集なし'
        if (intro) practice = study.some(v => pastIntroPractice.has(key(v, 'visit_id'))) ? '選択式・判定収集なし' : '実践なし'
        return [rows[0].participant_id, unit(rows[0].node_id), study.length ? study.filter(r => r.completed === 'true').length : '',
          count(tests), pass(tests), practice,
          intro || local ? '' : count(rows.filter(r => r.kind === 'hint')),
          duration(rows.filter(r => 'seconds' in r))]
      }))
  }
  if (t.diagnoses) add('diagnoses', '初回診断', '同意後の最初の回答です。言語の順は、文字色の指定・追加時の処理・一覧の構造を表します。',
    ['経験', 'HTML/CSSの理解', '3言語の役割'], t.diagnoses.map(r =>
      [r.participant_id, label(r.programming_experience), label(r.rule_confidence), label(r.knowledge_concept)]))

  if (t.displays) {
    const candidates = groupRows(t.candidates, row => key(row, 'display_id'))
    add('recommendations', '推薦と候補', '「履修と到達」の表示IDと照らし合わせて、実際に開始した候補を確認できます。',
      ['表示順', '順位', '単元', '開始可否', '理由コード', '表示ID', 'ルート版', '教材版', 'エラー版'],
      [...t.displays].sort(by('display_sequence')).flatMap(r =>
        (candidates.get(key(r, 'display_id')) ?? [{}]).sort(by('position')).map(c => [
          r.participant_id, r.display_sequence, c.position, unit(c.node_id), c.node_id ? c.startable === 'true' ? '可' : '前提待ち' : '',
          c.reason_codes && JSON.parse(c.reason_codes).join('、'), r.display_id, r.route_version, r.catalog_version, r.data_version,
        ])))
    const stages = groupRows(t.visit_stages ?? [], r => key(r, 'visit_id'))
    const note = choices.fields.length ? '選択理由は単元一覧から開いたときの本人申告です。空欄には記録対象外の履修や旧版を含みます。'
      : '到達記録のない旧版を含みます。空欄から未実施とは判断できません。'
    add('visits', '履修と到達', note,
      ['履修順', '単元', '入口', '状態', '到達段階', '履修ID', '表示ID', '教材版', '問題集合版', ...choices.fields],
      visits.map(v => [v.participant_id, v.visit_sequence, unit(v.node_id), label(v.entry), v.completed === 'true' ? '完了' : '未完了',
        stages.get(key(v, 'visit_id'))?.map(r => label(r.stage)).join('、'), v.visit_id, v.display_id, v.material_version, v.question_set_version,
        ...choices.values(v.participant_id, v.visit_id)]))
  }
  if (t.events) {
    add('quiz', '確認テスト', '受験ごとの結果です。回数は参加者・単元ごとの通算です。',
      ['単元', '何回目', '得点', '満点', '合格点', '合否', '記録順', '履修ID'],
      quizzes.map(r => [r.participant_id, unit(r.node_id), r.occurrence, r.score, r.max_score, r.pass_score,
        r.passed === 'true' ? '合格' : '不合格', r.event_sequence, r.visit_id]))
    add('practice', '実践判定・修正', '1行が1回の判定です。同じ履修で同じエラーを検出し、その後に条件を満たしたときだけ「検出後に修正」と示します。',
      ['単元', '何回目', 'エラー別の判定', '記録順', '履修ID'], practiceLabels(attempts))
  }
  if (t.visits || t.events) {
    const result = repairSummary(t.visits, attempts)
    const { main, support, overlaps, unavailable, ordered } = result
    const counts = x => '後続判定なし ' + x.missing + '件、判定不能 ' + x.unknown + '件、再検出 ' + x.repeated + '件'
    const primary = main.total ? main.met + '/' + main.total + '件（' + counts(main) + '）' : '対象なし'
    const extra = support.met + '/' + support.total + '件（主集計との重複 ' + overlaps + '件、' + counts(support) + '）'
    const supplement = !ordered && !support.total ? '照合不可。履修順を含む通常出力が必要です。'
      : (support.total ? extra : '対象なし') + (unavailable ? '。ほかに履修順を照合できない検出 ' + unavailable + '件' : '')
    const note = t.events
      ? '主集計｜同じ履修内で修正 ' + primary + '\n補足｜直後の同じ単元の支援先で条件達成 ' + supplement
        + '\n参加者・履修・誤りコードごとに1件。両欄は合算しません。支援の効果や特定のリンクの利用は判定できません。'
      : '照合不可。実践判定を含む追加記録が必要です。'
    add('repairs', '修正と直後の復習', note,
      ['単元', 'エラーコード', '主判定', '補足判定', '両方で達成', '履修ID', '履修順', '直後の履修ID', '直後の履修順', '直後の単元', '直後の入口'],
      result.details.map(r => [r.id, unit(r.unit), r.code, r.main, r.support, r.overlap ? 'あり' : '',
        r.visit, r.source?.visit_sequence, r.following?.visit_id, r.following?.visit_sequence,
        unit(r.following?.node_id), label(r.following?.entry)]))
  }
  if (t.errors) add('errors', 'エラー支援', '説明や復習が表示された記録です。判定の経過は「実践判定・修正」で確認できます。',
    ['エラーコード', '発生区分', '説明表示', '復習表示', '履修ID', 'エラーID'], t.errors.map(r => [r.participant_id,
      r.error_code, label(r.origin), flag(r.explanation_shown), flag(r.review_shown), r.visit_id, r.error_id]))
  if (t.activity) add('activity', '学習時間', 'セッション別の計測値です。単元別の合計は「単元別の結果」で確認できます。未記録は0秒に含めません。',
    ['単元', '秒数', '履修ID', 'セッションID', '計測版'], activity.map(r => [r.participant_id, unit(r.node_id),
      r.seconds, r.visit_id, r.session_id, r.measurement_version]))
  if (t.events) {
    const next = new Map()
    visits.forEach((v, i) => {
      if (v.visit_sequence && v.participant_id === visits[i + 1]?.participant_id) next.set(key(v, 'visit_id'), visits[i + 1])
    })
    add('preference', '関連単元の希望', '通常出力の履修順がある場合に、直後の履修を併記します。希望と履修の一致は推薦の効果を示しません。',
      ['単元', '操作', '希望した単元', '次の履修', '入口', '記録順', '履修ID', '次の履修ID'],
      events.filter(e => e.kind === 'preference').map(r => {
        const v = next.get(key(r, 'visit_id'))
        return [r.participant_id, unit(r.node_id), label(r.action), unit(r.target), unit(v?.node_id), label(v?.entry), r.event_sequence, r.visit_id, v?.visit_id]
      }))
    add('hint', 'ヒント', 'ヒントを開いた記録です。読了の有無は分かりません。', ['単元', '何回目', '記録順', '履修ID'],
      hints.map(r => [r.participant_id, unit(r.node_id), r.occurrence, r.event_sequence, r.visit_id]))
    add('timer', '休憩タイマー', '通知後に休憩したかどうかは記録していません。', ['操作', '操作順', '記録順'],
      events.filter(e => e.kind === 'timer').map(r => [r.participant_id, label(r.action), r.occurrence, r.event_sequence]))
  }
  if (t.surveys) {
    const errors = new Map(t.errors.map(e => [key(e, 'error_id'), e]))
    add('surveys', 'アンケート発行', '/6はアプリ全体の評価のため、個別の参照先は空欄です。', ['提出状況', '版', '評価票ID', '推薦表示ID', '推薦単元', '推薦履修ID', 'エラーID', '発生履修ID', '参照したエラーの由来'],
      t.surveys.map(r => [r.participant_id, surveyState(r), r.survey_version, r.survey_id, r.display_id, unit(r.node_id),
        r.visit_id, r.error_id, errors.get(key(r, 'error_id'))?.visit_id, label(errors.get(key(r, 'error_id'))?.origin)]))
    const questionKey = r => JSON.stringify([r.survey_version, r.question_id])
    const questions = new Map(t.questions.map(q => [questionKey(q), q]))
    const visitsById = new Map(visits.map(v => [key(v, 'visit_id'), v]))
    add('answers', 'アンケート回答', '版と設問ごとに集計します。エラー支援は/6では利用全体、/4・/5ではエラーの由来別に表示します。由来別の表示人数は重複します。未提出・未体験・無回答・対象外は区別します。',
      ['設問', '状態', '点数', '回答', '版', '設問ID', '評価票ID', '参照履修ID', '区分', '設問順'], t.answers.map(r => {
        const question = questions.get(questionKey(r))
        const answer = r.score && JSON.parse(question.scale).find(o => o.value === +r.score)?.label
        return [r.participant_id, question.question_text, answerStates[r.state], r.score, answer,
          r.survey_version, r.question_id, r.survey_id, r.reference_visit_id, question.section, question.position]
      }))
    add('references', 'アンケートの参照先',
      '/6はアプリ全体への回答です。旧票の「推薦との比較」は同じ票の推薦を基準にし、得点と時間は参照した履修だけの値を示します。未記録・未読込は空欄です。',
      ['設問順', '設問', '状態', '点数', '対象単元', '参照内容', '推薦との比較', '履修順', '履修ID', '表示ID', '順位',
        'エラーコード', '説明表示', '復習表示', '初回得点', '受験回数', '学習秒数', '版', '評価票ID', '設問ID'],
      referenceRows(t, questions, questionKey, errors, visitsById, quizzes, activity))
    const revised = t.surveys.filter(isRevisedSurvey)
    if (revised.length) {
      const bySurvey = groupRows(t.answers.filter(isRevisedItem), r => r.survey_id)
      add('revised', '改訂4項目', '参加者1人につき1行です。/6では推薦単元と振り返り単元は空欄です。各項目は1〜5点で、対象外・提出前は点数に含めません。下の設問別集計で文面と選択肢を確認できます。',
        [...revisedItems.values(), '推薦単元', '振り返り単元', '版', '評価票ID'],
        revised.map(s => {
          const responses = new Map((bySurvey.get(s.survey_id) ?? []).map(r => [r.question_id, r]))
          const scores = Array.from(revisedItems.keys(), id => {
            const r = responses.get(id)
            if (!r) return '記録なし'
            return r.state === 'answered' ? r.score : answerStates[r.state]
          })
          const ref = responses.get('reflection_future_practice')?.reference_visit_id
          const visit = ref && visitsById.get(key({ participant_id: s.participant_id, visit_id: ref }, 'visit_id'))
          return [s.participant_id, ...scores, unit(s.node_id), unit(visit?.node_id), s.survey_version, s.survey_id]
        }))
    }
  }
  if (t.comments) {
    const versions = t.surveys && new Map(t.surveys.map(s => [s.survey_id, s.survey_version]))
    add('comments', '自由記述', '提出済みアンケートの任意回答です。原文や保存したCSVは外部に共有しないでください。',
      ['記入状況', '回答原文', '評価票ID', ...(versions ? ['版'] : [])],
      t.comments.map(r => [r.participant_id, r.feedback ? '記入あり' : '記入なし', r.feedback, r.survey_id,
        ...(versions ? [versions.get(r.survey_id)] : [])]))
  }
  if (t.reflections) add('reflections', '単元の振り返り', '別途同意を得た単元メモです。アンケートの自由記述とは別に扱います。',
    ['単元', '概念ID', 'メモ', '定義版'], t.reflections.map(r => [r.participant_id, unit(r.node_id), JSON.parse(r.concept_ids).join('、'), r.note, r.version]))
  return result
}

export function scoringSheet(reflections) {
  const notes = reflections.filter(r => r.note.trim())
  const people = new Set(notes.map(r => r.participant_id)).size
  const note = reflections.length
    ? '採点対象 ' + people + '人・' + notes.length + '件 ／ 本文なし ' + (reflections.length - notes.length) + '件'
    : '振り返りの記録なし'
  return {
    id: 'reflection-scoring', note,
    fields: ['参加者ID', '単元ID', '定義版', '評価値', '判断根拠'],
    rows: notes.map(r => [r.participant_id, r.node_id, r.version, '', '']),
  }
}

export function toCsv({ fields, rows }) {
  function cell(value) {
    const text = String(value ?? '')
    const safe = /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + [fields, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function questionReport(questions) {
  const support = questions.some(q => q.originLabel)
  return {
    id: 'distribution',
    fields: ['アンケート版', '設問ID', '設問', '区分', '対象人数', '数値回答人数', '未体験', '無回答', '未提出', '対象外',
      '中央値', '最小値', '最大値', '選択肢の値', '選択肢', '選択人数',
      ...(support ? ['エラーの由来', '発行者中の支援表示人数', 'エラー参照人数'] : [])],
    rows: questions.flatMap(q => q.distribution.map(option => [
      q.survey_version, q.question_id, q.question_text, q.section, q.applicable, q.counts.answered, q.counts.unseen,
      q.counts.unanswered, q.counts.unsubmitted, q.counts.not_applicable, q.median, q.range?.[0], q.range?.[1],
      option.value, option.label, option.count, ...(support ? [q.originLabel, q.displayed, q.referenced] : []),
    ])),
  }
}

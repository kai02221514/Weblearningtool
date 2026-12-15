import { comparison } from './comparison.mjs'
import { influenceLabel, label, toCsv, units } from './reports.mjs'
import { matchRecommendations, reasonLabels } from './recommendation.mjs'
import { answerStates, groupRows } from './summary.mjs'

const participant = ['参加者ID', '研究用の仮名ID。各表の照合には必ずこの列も使用する。', r => r.participant_id]
const unit = ['単元ID', '教材の単元を示すID。', r => r.node_id]
const unitTitle = ['単元名', '単元IDに対応する短い名称。名称のない版では空欄。', r => units.get(r.node_id)]
const surveyVersion = ['評価票版', '同じ設問IDでも版が違う場合は混ぜない。', r => r.survey_version]
const surveyStatus = s => !s ? '未発行' : s.submitted === 'true' ? '提出済み' : '未提出'
const displayKey = r => JSON.stringify([r.participant_id, r.display_id])
const visitKey = r => JSON.stringify([r.participant_id, r.visit_id])
const ticketKey = r => JSON.stringify([r.participant_id, r.survey_version, r.survey_id])
const perPerson = rows => groupRows(rows ?? [], r => r.participant_id)
const ordered = field => (a, b) => a.participant_id.localeCompare(b.participant_id)
  || Number(a[field] || 0) - Number(b[field] || 0)

function participantReport(t, people, add) {
  const diagnosis = perPerson(t.diagnoses)
  const tickets = perPerson(t.surveys)
  const visits = perPerson(t.visits)
  const events = perPerson(t.events)
  const activity = perPerson(t.activity)
  const stats = new Map(people.map(p => [p.参加者ID, p]))
  const source = t.participants.map(({ participant_id: id }) => {
    const entries = visits.get(id) ?? []
    const ticket = tickets.get(id)?.[0]
    const tests = events.get(id)?.filter(e => e.kind === 'quiz')
    const times = activity.get(id)
    return {
      participant_id: id, person: stats.get(id), diagnosis: diagnosis.get(id)?.[0], ticket, survey_version: ticket?.survey_version,
      choices: entries.filter(v => v.entry === 'list' && influenceLabel(v.recommendation_influence)),
      tests, seconds: times?.length ? times.reduce((sum, r) => sum + Math.round(Number(r.seconds) * 1000), 0) / 1000 : '',
    }
  })
  const answers = value => r => r.choices.length ? r.choices.filter(v => v.recommendation_influence === value).length : ''
  add('participants', '参加者別', [
    participant,
    ['経験', '初回診断のプログラミング経験。', r => label(r.diagnosis?.programming_experience)],
    ['理解', '初回診断のHTML・CSSの理解。', r => label(r.diagnosis?.rule_confidence)],
    ['役割', '初回診断の3言語の役割に対する回答。', r => label(r.diagnosis?.knowledge_concept)],
    ['最初の推薦候補', '初めて開始可能な候補が出た提示での最上位単元ID。', r => r.person?.記録上の最初の候補],
    ['初回単元', '最初の履修で開いた単元ID。', r => r.person?.初回単元],
    ['初回開始順', '各単元を初めて開いた順。再訪は含まない。', r => r.person?.初回開始順],
    ['履修回数', '単元を開いた回数。再訪を含む。', r => r.person?.履修回数],
    ['完了単元数', '完了した異なる単元の数。', r => r.person?.完了単元数],
    ['再訪数', '同じ単元を2回目以降に開いた回数。', r => r.person?.再訪数],
    ['推薦欄から', '推薦欄から直接開いた回数。', r => r.person?.推薦経由],
    ['一覧から', '一覧から開いた回数。選択理由の記録がない履修も含む。', r => r.person?.一覧経由],
    ['一覧・はい', '一覧から開き、推薦が選択理由だと答えた回数。回答記録がない人は空欄。', answers('yes')],
    ['一覧・いいえ', '一覧から開き、推薦が選択理由ではないと答えた回数。回答記録がない人は空欄。', answers('no')],
    ['支援から', 'エラー支援から開いた回数。', r => r.person?.支援経由],
    ['受験回数', '確認テストの受験記録数。', r => r.tests?.length || ''],
    ['合格回数', '確認テストに合格した回数。受験記録がなければ空欄。', r => r.tests?.length ? r.tests.filter(e => e.passed === 'true').length : ''],
    ['計測秒', '学習時間の記録がある区間の合計秒数。負担と計測品質の確認用。', r => r.seconds],
    surveyVersion,
    ['提出状況', '未発行・未提出・提出済み。通常出力がない場合は未読込。', r => t.surveys ? surveyStatus(r.ticket) : '未読込'],
  ], source)
}

function learningReports(t, history, add) {
  const { byCandidate, byVisit } = matchRecommendations(t)
  const stages = groupRows(t.visit_stages ?? [], visitKey)
  const details = new Map(history.map(r => [visitKey({ participant_id: r.参加者ID, visit_id: r.履修ID }), r]))
  const displays = new Map((t.displays ?? []).map(d => [displayKey(d), d]))
  const position = ['順位', '提示内での順位。前提待ちの候補も含む。', c => c.position]
  const reasons = ['推薦理由', '保存済みの理由コードに対応する分類。複数の場合は読点区切り。', c => reasonLabels(c).join('、')]
  const sequence = ['提示順', '参加者内での提示の連番。履修順とは別。', c => displays.get(displayKey(c))?.display_sequence]
  const linked = ([name, description, get]) => [name, description, v => byVisit.has(v) ? get(byVisit.get(v)) : '']
  const detail = (name, format = value => value) => v => format(details.get(visitKey(v))?.[name])
  add('visits', '履修別', [
    participant,
    ['履修ID', 'この単元を開いた1回の記録。', v => v.visit_id],
    ['履修順', '参加者内での履修の連番。', v => v.visit_sequence],
    unit, unitTitle,
    ['区分', '初回または再訪。履修順が不明なら照合不可。', detail('区分')],
    ['入口', '実際に開いた経路。本人の回答で変更しない。', v => label(v.entry)],
    ['推薦欄の表示ID', '推薦欄から直接開いた場合の提示。', v => v.display_id],
    ['一覧選択時の表示ID', '一覧で選択理由を尋ねた時点の提示。', v => v.list_display_id],
    ['推薦が選択理由（本人申告）', '一覧での回答。空欄から選択理由は推定しない。', v => influenceLabel(v.recommendation_influence)],
    linked(sequence), linked(position), linked(reasons),
    ['完了', '当該履修に完了記録があるか。', v => v.completed === 'true' ? '完了' : '未完了'],
    ['到達', '履修中に表示された段階。旧版などで記録がない場合もある。', v => stages.get(visitKey(v))?.map(s => label(s.stage)).join('、')],
    ['初回得点', '当該履修で最初に受けた確認テストの得点。', detail('初回得点')],
    ['再受験回数', '当該履修で2回目以降に受けた回数。', detail('再受験回数')],
    ['実践判定回数', '当該履修の実践判定の記録数。収集対象外や未記録は空欄。', detail('実践回数', count => count || '')],
    ['計測秒', '当該履修で計測された学習秒数。未記録を0秒に含めない。', detail('計測秒')],
    ['教材版', '開いた教材の版。', v => v.material_version],
    ['問題集合版', '当該単元に設定された問題の版。受験の有無は示さない。', v => v.question_set_version],
  ], [...(t.visits ?? [])].sort(ordered('visit_sequence')))

  const candidates = groupRows(t.candidates ?? [], displayKey)
  const rows = [...displays.values()].sort(ordered('display_sequence')).flatMap(d =>
    (candidates.get(displayKey(d)) ?? []).sort(ordered('position')))
  const count = predicate => c => byCandidate.get(c).filter(predicate).length || ''
  add('candidates', '提示候補別', [
    participant,
    ['表示ID', '1回の提示を表すID。単元IDと合わせて履修に照合する。', c => c.display_id],
    sequence, position, unit, unitTitle,
    ['開始可否', 'この提示時点で開けたか。', c => c.startable === 'true' ? '可' : '前提待ち'],
    ['開始可能数', '同じ提示で開始できた候補数。提示内で共通のため合算しない。',
      c => candidates.get(displayKey(c)).filter(item => item.startable === 'true').length],
    ['理由コード', '元データの理由コードの配列。', c => c.reason_codes],
    reasons,
    ['選択記録', '対応する履修の有無。紐付けなしは拒否を意味しない。', c =>
      c.startable !== 'true' ? '前提待ち' : byCandidate.get(c).length ? 'あり' : '紐付けなし'],
    ['推薦欄から', '推薦欄から直接開いた履修数。対応する記録がない場合は空欄。', count(v => v.entry === 'recommendation')],
    ['一覧・はい', '一覧で「はい」と答えた履修数。対応する記録がない場合は空欄。', count(v => v.recommendation_influence === 'yes')],
    ['一覧・いいえ', '一覧で「いいえ」と答えた履修数。対応する記録がない場合は空欄。', count(v => v.recommendation_influence === 'no')],
    ['履修ID', 'この候補に対応するすべての履修ID。複数の場合は読点区切り。', c => byCandidate.get(c).map(v => v.visit_id).join('、')],
    ['ルート版', '提示時の推薦規則の版。', c => displays.get(displayKey(c)).route_version],
    ['カタログ版', '提示時の単元構成の版。', c => displays.get(displayKey(c)).catalog_version],
    ['データ版', '推薦で参照したデータの版。', c => displays.get(displayKey(c)).data_version],
  ], rows)
}

function surveyReports(t, add) {
  const byTicket = groupRows(t.answers ?? [], ticketKey)
  const origins = new Map((t.errors ?? []).map(e => [JSON.stringify([e.participant_id, e.error_id]), e.origin]))
  const versions = groupRows(t.surveys ?? [], s => s.survey_version)
  let index = 0
  for (const version of [...versions.keys()].sort()) {
    const questions = t.questions.filter(q => q.survey_version === version).sort((a, b) => +a.position - +b.position)
    const columns = questions.flatMap(q => {
      const name = 'Q' + q.position
      const description = q.question_id + '　' + q.question_text
      const scale = JSON.parse(q.scale).map(o => o.value + ' ' + o.label).join('、')
      const get = s => s.responses.get(q.question_id)
      return [
        [name + '・状態', description + '　' + Object.values(answerStates).join('、'), s => answerStates[get(s)?.state] ?? '記録なし'],
        [name + '・点数', description + '　' + scale, s => get(s)?.state === 'answered' ? get(s).score : ''],
      ]
    })
    add('survey-' + ++index, 'アンケート横持ち（' + version + '）', [
      participant, surveyVersion,
      ['評価票ID', '発行された評価票のID。', r => r.survey_id],
      ['提出状況', '提出前の票も1行とし、点数は空欄。', surveyStatus],
      ['参照エラーID', '評価票の発行時に固定したエラーの識別子。参加者IDと合わせて照合する。', s => s.error_id],
      ['参照したエラーの由来', '評価票 /4・/5 の支援設問は自発と教材由来を分ける。参照なしは空欄。',
        s => label(origins.get(JSON.stringify([s.participant_id, s.error_id])))],
      ...columns,
    ], versions.get(version).map(s => ({
      ...s, responses: new Map((byTicket.get(ticketKey(s)) ?? []).map(a => [a.question_id, a])),
    })))
  }
}

export function analysisReports(t, conditions = {}) {
  const result = []
  const dictionary = []
  function add(id, title, columns, source) {
    const fields = columns.map(([name]) => name)
    const rows = source.map(r => columns.map(([, , get]) => get(r) ?? ''))
    result.push({ id, title, fields, rows })
    for (const [name, meaning] of columns) dictionary.push([title, name, meaning])
  }
  const { people, history } = comparison(t)
  participantReport(t, people, add)
  learningReports(t, history, add)
  surveyReports(t, add)
  result.push({
    id: 'conditions', title: '絞り込み条件', fields: ['項目', '条件'],
    rows: Object.entries(conditions).filter(([name]) => !/除外.*ID|ID.*除外/i.test(name)),
  })
  result.push({ id: 'dictionary', title: '列説明書', fields: ['表', '列名', '説明'], rows: dictionary })
  return result
}

// The viewer runs directly in the browser. A small, uncompressed ZIP keeps
// these internal CSVs on the device and avoids any dependency on a server.
const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  for (let i = 0; i < 8; i++) byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0)
  return byte
})

export function csvArchive(reports) {
  const encoder = new TextEncoder()
  const files = [], directory = []
  let offset = 0, directorySize = 0
  if (reports.length >= 0xffff) throw new Error('CSVの数が多すぎます。')
  for (const [i, report] of reports.entries()) {
    const title = report.title.replace(/[\\/:*?"<>|]/g, '_')
    const name = encoder.encode(String(i + 1).padStart(2, '0') + '_' + title + '.csv')
    const data = encoder.encode(toCsv(report))
    const size = data.byteLength
    directorySize += 46 + name.length
    if (name.length > 0xffff || offset + 30 + name.length + size + directorySize >= 0xffffffff) {
      throw new Error('ZIPの上限を超えます。対象を絞り込んでください。')
    }
    let crc = 0xffffffff
    for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(12, 0x21, true) // earliest valid DOS date
    local.setUint32(14, ~crc, true)
    local.setUint32(18, size, true)
    local.setUint32(22, size, true)
    local.setUint16(26, name.length, true)
    files.push(local, name, data)
    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(4, 20, true)
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4))
    central.setUint32(42, offset, true)
    directory.push(central, name)
    offset += 30 + name.length + size
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, reports.length, true)
  end.setUint16(10, reports.length, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)
  return new Blob([...files, ...directory, end], { type: 'application/zip' })
}
